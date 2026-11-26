"""Registro, inicio y cierre de sesión."""
from datetime import date

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy import func
from sqlalchemy.orm import Session

from ..database import obtener_bd
from ..models import Negocio, Notificacion, Plan, Recompensa, Sesion, Tarjeta, Usuario, Incidencia
from ..schemas import Login, Recuperar, RegistroCliente, RegistroNegocio
from ..seguridad import cifrar_clave, crear_sesion, sesion_actual, verificar_clave
from ..utilidades import nuevo_codigo_negocio, resumen_usuario

router = APIRouter(prefix="/api/auth", tags=["Autenticación y sesiones"])


def _correo_libre(bd: Session, correo: str) -> None:
    if bd.query(Usuario).filter(func.lower(Usuario.correo) == correo.lower()).first():
        raise HTTPException(status.HTTP_409_CONFLICT, "Ya existe una cuenta con ese correo.")


@router.post("/registro", status_code=201, summary="Crear cuenta de cliente")
def registrar_cliente(datos: RegistroCliente, bd: Session = Depends(obtener_bd)):
    _correo_libre(bd, datos.correo)
    usuario = Usuario(nombre=datos.nombre, correo=datos.correo.lower(), clave_hash=cifrar_clave(datos.clave),
                      rol="cliente", nacimiento=datos.nacimiento)
    bd.add(usuario)
    bd.commit()
    sesion = crear_sesion(bd, usuario, recordar=False)
    return {"token": sesion.token, "expira": sesion.expira.isoformat(), "usuario": resumen_usuario(usuario)}


@router.post("/registro-negocio", status_code=201, summary="Solicitar el registro de un negocio")
def registrar_negocio(datos: RegistroNegocio, bd: Session = Depends(obtener_bd)):
    """Crea la cuenta del dueño y el negocio en estado «pendiente». Un administrador debe aprobarlo."""
    _correo_libre(bd, datos.correo)
    plan = bd.query(Plan).filter_by(nombre=datos.plan, activo=True).first() or bd.query(Plan).filter_by(nombre="Gratuito").first()
    gratuito = bd.query(Plan).filter_by(nombre="Gratuito").first()
    usuario = Usuario(nombre=datos.nombre, correo=datos.correo.lower(), clave_hash=cifrar_clave(datos.clave),
                      rol="negocio", nacimiento=datos.nacimiento)
    bd.add(usuario)
    bd.flush()
    negocio = Negocio(
        propietario_id=usuario.id, nombre=datos.negocio, categoria=datos.categoria, direccion=datos.direccion,
        telefono=datos.telefono, codigo=nuevo_codigo_negocio(bd, datos.negocio), estado="pendiente",
        plan_id=gratuito.id, plan_solicitado_id=plan.id if plan.id != gratuito.id else None,
        recompensa="Producto gratis",
    )
    bd.add(negocio)
    bd.commit()
    return {"mensaje": "Solicitud enviada. Te avisaremos por correo cuando el equipo de SelloYa la revise.",
            "negocio": {"id": negocio.id, "nombre": negocio.nombre, "estado": negocio.estado}}


@router.post("/login", summary="Iniciar sesión")
def iniciar_sesion(datos: Login, bd: Session = Depends(obtener_bd)):
    usuario = bd.query(Usuario).filter(func.lower(Usuario.correo) == datos.correo.lower()).first()
    if not usuario or not verificar_clave(datos.clave, usuario.clave_hash):
        raise HTTPException(status.HTTP_401_UNAUTHORIZED, "Correo o contraseña incorrectos.")
    if usuario.rol != datos.rol:
        nombres = {"cliente": "cliente", "negocio": "negocio", "admin": "administrador"}
        raise HTTPException(status.HTTP_403_FORBIDDEN,
                            f"Esta cuenta es de {nombres[usuario.rol]}. Entra por la opción correcta.")
    if not usuario.activo:
        raise HTTPException(status.HTTP_403_FORBIDDEN, "Tu cuenta está desactivada.")
    if usuario.rol == "admin" and datos.codigo_2fa is not None and not (datos.codigo_2fa.isdigit() and len(datos.codigo_2fa) == 6):
        raise HTTPException(status.HTTP_401_UNAUTHORIZED, "El código de verificación debe tener 6 dígitos.")
    if usuario.rol == "negocio" and usuario.negocio and usuario.negocio.estado != "activo":
        mensajes = {
            "pendiente": "Tu negocio sigue en revisión. Te avisaremos cuando el equipo de SelloYa lo apruebe.",
            "rechazado": f"Tu solicitud fue rechazada: {usuario.negocio.motivo_rechazo or 'sin motivo'}.",
            "suspendido": "Tu negocio está suspendido. Escríbenos desde el Centro de ayuda.",
        }
        raise HTTPException(status.HTTP_403_FORBIDDEN, mensajes.get(usuario.negocio.estado, "Tu negocio no está activo."))
    sesion = crear_sesion(bd, usuario, datos.recordar)
    return {"token": sesion.token, "expira": sesion.expira.isoformat(), "usuario": resumen_usuario(usuario)}


@router.post("/logout", summary="Cerrar sesión (borra el token)")
def cerrar_sesion(sesion: Sesion = Depends(sesion_actual), bd: Session = Depends(obtener_bd)):
    bd.delete(sesion)
    bd.commit()
    return {"mensaje": "Sesión cerrada."}


@router.get("/yo", summary="Datos del usuario con sesión iniciada y contadores del menú")
def quien_soy(sesion: Sesion = Depends(sesion_actual), bd: Session = Depends(obtener_bd)):
    u = sesion.usuario
    datos = resumen_usuario(u)
    contadores = {}
    if u.rol == "cliente":
        contadores["notificaciones"] = bd.query(Notificacion).filter_by(usuario_id=u.id, leida=False).count()
        contadores["recompensas"] = (bd.query(Recompensa).join(Tarjeta)
                                     .filter(Tarjeta.cliente_id == u.id, Recompensa.estado == "disponible",
                                             Recompensa.vence >= date.today()).count())
    elif u.rol == "negocio" and u.negocio:
        contadores["canjes"] = (bd.query(Recompensa).join(Tarjeta)
                                .filter(Tarjeta.negocio_id == u.negocio.id, Recompensa.estado == "solicitada").count())
    elif u.rol == "admin":
        contadores["negocios"] = bd.query(Negocio).filter_by(estado="pendiente").count()
        contadores["soporte"] = bd.query(Incidencia).filter_by(estado="abierta").count()
    datos["contadores"] = contadores
    datos["sesion"] = {"creada": sesion.creada.isoformat(), "expira": sesion.expira.isoformat(), "recordar": sesion.recordar}
    return datos


@router.post("/recuperar", summary="Solicitar enlace para recuperar la contraseña (simulado)")
def recuperar(datos: Recuperar):
    # Por seguridad la respuesta es la misma exista o no el correo. El envío del correo es simulado.
    return {"mensaje": f"Si {datos.correo} tiene una cuenta, enviamos un enlace para crear una nueva contraseña."}
