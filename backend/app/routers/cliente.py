"""Portal del cliente: tarjetas, sellos, recompensas, canjes, promociones, notificaciones, historial y perfil."""
import difflib
from datetime import datetime, timedelta

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy import func
from sqlalchemy.orm import Session

from ..database import obtener_bd
from ..models import Incidencia, MensajeIncidencia, Negocio, Notificacion, Promocion, Recompensa, Sello, Tarjeta, Usuario
from ..schemas import CambioClave, PerfilCliente, PreferenciasNotif, RegistrarSello, ReporteSellos
from ..seguridad import cifrar_clave, solo_cliente, verificar_clave
from ..utilidades import (actualizar_vencidas, ahora, estado_promocion, hoy, iso, notificar, nuevo_codigo_canje,
                          promocion_dict, recompensa_dict, resumen_usuario, tarjeta_dict)

router = APIRouter(prefix="/api/cliente", tags=["Portal del cliente"])

CANAL_REPORTE_SELLOS = "Reporte de sellos"


def _mi_tarjeta(bd: Session, usuario: Usuario, tarjeta_id: int) -> Tarjeta:
    tarjeta = bd.get(Tarjeta, tarjeta_id)
    if not tarjeta or tarjeta.cliente_id != usuario.id:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "No encontramos esa tarjeta.")
    return tarjeta


def _mi_recompensa(bd: Session, usuario: Usuario, recompensa_id: int) -> Recompensa:
    recompensa = bd.get(Recompensa, recompensa_id)
    if not recompensa or recompensa.tarjeta.cliente_id != usuario.id:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "No encontramos esa recompensa.")
    return recompensa


# ---------- Tarjetas ----------
@router.get("/tarjetas", summary="Mis tarjetas de sellos")
def listar_tarjetas(usuario: Usuario = Depends(solo_cliente), bd: Session = Depends(obtener_bd)):
    actualizar_vencidas(bd)
    tarjetas = [t for t in usuario.tarjetas if t.negocio.estado == "activo"]
    tarjetas.sort(key=lambda t: max((s.fecha for s in t.registros), default=t.creada), reverse=True)
    return [tarjeta_dict(t) for t in tarjetas]


@router.get("/tarjetas/{tarjeta_id}", summary="Detalle de una tarjeta")
def ver_tarjeta(tarjeta_id: int, usuario: Usuario = Depends(solo_cliente), bd: Session = Depends(obtener_bd)):
    tarjeta = _mi_tarjeta(bd, usuario, tarjeta_id)
    datos = tarjeta_dict(tarjeta)
    visitas = sorted(tarjeta.registros, key=lambda s: s.fecha, reverse=True)[:5]
    datos["visitas"] = [{"fecha": iso(s.fecha), "numero": s.numero, "meta": s.meta, "bienvenida": s.bienvenida} for s in visitas]
    datos["promociones"] = [promocion_dict(p) for p in tarjeta.negocio.promociones if estado_promocion(p) == "activa"]
    return datos


# ---------- Registrar sello ----------
@router.post("/sellos", status_code=201, summary="Registrar un sello con el código del negocio")
def registrar_sello(datos: RegistrarSello, usuario: Usuario = Depends(solo_cliente), bd: Session = Depends(obtener_bd)):
    codigo = datos.codigo.strip().upper()
    negocio = bd.query(Negocio).filter_by(codigo=codigo, estado="activo").first()
    if not negocio:
        codigos = {n.codigo: n.nombre for n in bd.query(Negocio).filter_by(estado="activo")}
        parecido = difflib.get_close_matches(codigo, codigos.keys(), n=1, cutoff=0.7)
        detalle = {"mensaje": f"No encontramos {codigo}. Los códigos tienen 4 letras y 4 números; revisa el aviso en caja."}
        if parecido:
            detalle["sugerencia"] = {"codigo": parecido[0], "negocio": codigos[parecido[0]]}
        raise HTTPException(status.HTTP_404_NOT_FOUND, detalle)

    tarjeta = bd.query(Tarjeta).filter_by(cliente_id=usuario.id, negocio_id=negocio.id).first()
    nueva = tarjeta is None
    if nueva:
        limite = negocio.plan.max_clientes
        if limite is not None and len(negocio.tarjetas) >= limite:
            raise HTTPException(status.HTTP_409_CONFLICT,
                                {"mensaje": f"{negocio.nombre} alcanzó el límite de clientes de su plan. Avísale en caja."})
        tarjeta = Tarjeta(cliente_id=usuario.id, negocio_id=negocio.id, sellos=0)
        bd.add(tarjeta)
        bd.flush()

    pendiente = next((r for r in tarjeta.recompensas if r.estado in ("disponible", "solicitada")), None)
    if pendiente:
        raise HTTPException(status.HTTP_409_CONFLICT,
                            {"mensaje": f"Ya completaste tu tarjeta en {negocio.nombre}. Canjea tu {pendiente.descripcion.lower()} para empezar otra."})

    inicio_dia = datetime.combine(hoy(), datetime.min.time())
    sellos_hoy = (bd.query(Sello).filter(Sello.tarjeta_id == tarjeta.id, Sello.fecha >= inicio_dia,
                                         Sello.bienvenida.is_(False)).count())
    if sellos_hoy >= negocio.sellos_por_dia:
        plural = "sello" if negocio.sellos_por_dia == 1 else "sellos"
        raise HTTPException(status.HTTP_409_CONFLICT,
                            {"mensaje": f"Hoy ya registraste {negocio.sellos_por_dia} {plural} en {negocio.nombre}. Vuelve mañana."})

    sumados = 0
    if nueva and negocio.sello_bienvenida:
        tarjeta.sellos += 1
        sumados += 1
        bd.add(Sello(tarjeta_id=tarjeta.id, numero=tarjeta.sellos, meta=negocio.meta_sellos, bienvenida=True))
    tarjeta.sellos += 1
    sumados += 1
    bd.add(Sello(tarjeta_id=tarjeta.id, numero=tarjeta.sellos, meta=negocio.meta_sellos))
    notificar(bd, usuario, "sello", f"Sumaste un sello en {negocio.nombre}",
              f"Sello {min(tarjeta.sellos, negocio.meta_sellos)} de {negocio.meta_sellos}", "historial.html")

    desbloqueada = None
    if tarjeta.sellos >= negocio.meta_sellos:
        tarjeta.sellos = negocio.meta_sellos
        desbloqueada = Recompensa(tarjeta_id=tarjeta.id, descripcion=negocio.recompensa, meta=negocio.meta_sellos,
                                  vence=hoy() + timedelta(days=negocio.vigencia_dias))
        bd.add(desbloqueada)
        notificar(bd, usuario, "recompensa", f"Tu {negocio.recompensa.lower()} está listo",
                  negocio.nombre, "recompensas.html")
    bd.commit()
    bd.refresh(tarjeta)
    return {"tarjeta": tarjeta_dict(tarjeta), "nueva_tarjeta": nueva, "sellos_sumados": sumados,
            "recompensa_desbloqueada": recompensa_dict(desbloqueada) if desbloqueada else None}


# ---------- Reportes de sellos ----------
@router.post("/reportes-sellos", status_code=201, summary="Reportar que un negocio dejó de entregar sellos")
def reportar_sellos(datos: ReporteSellos, usuario: Usuario = Depends(solo_cliente), bd: Session = Depends(obtener_bd)):
    negocio = bd.get(Negocio, datos.negocio_id)
    tarjeta = bd.query(Tarjeta).filter_by(cliente_id=usuario.id, negocio_id=datos.negocio_id).first()
    if not negocio or not tarjeta:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "No encontramos una tarjeta tuya en ese negocio.")

    abierto = (bd.query(Incidencia)
               .filter(Incidencia.usuario_id == usuario.id, Incidencia.negocio_id == negocio.id,
                       Incidencia.canal == CANAL_REPORTE_SELLOS, Incidencia.estado == "abierta")
               .first())
    if abierto:
        raise HTTPException(status.HTTP_409_CONFLICT,
                            f"Ya reportaste a {negocio.nombre}. Estamos revisando tu reporte.")

    texto = datos.comentario.strip()
    if datos.ultimo_sello:
        texto += f"\nÚltimo sello recibido: {datos.ultimo_sello.strftime('%d/%m/%Y')}."
    incidencia = Incidencia(
        usuario_id=usuario.id, negocio_id=negocio.id, reporto=usuario.nombre, correo=usuario.correo,
        asunto=f"{negocio.nombre} dejó de entregar sellos virtuales", prioridad="alta", estado="abierta",
        canal=CANAL_REPORTE_SELLOS,
    )
    bd.add(incidencia)
    bd.flush()
    bd.add(MensajeIncidencia(incidencia_id=incidencia.id, autor=usuario.nombre, texto=texto))
    bd.commit()
    return {"id": incidencia.id, "estado": incidencia.estado, "creada": iso(incidencia.creada),
            "mensaje": "Gracias por avisar. Tu reporte quedó en revisión."}


@router.get("/reportes-sellos", summary="Mis reportes de negocios que dejaron de entregar sellos")
def mis_reportes_sellos(usuario: Usuario = Depends(solo_cliente), bd: Session = Depends(obtener_bd)):
    reportes = (bd.query(Incidencia)
                .filter(Incidencia.usuario_id == usuario.id, Incidencia.canal == CANAL_REPORTE_SELLOS)
                .order_by(Incidencia.creada.desc()).limit(20).all())
    return [{"id": r.id, "negocio_id": r.negocio_id,
             "negocio": r.negocio.nombre if r.negocio else "Negocio eliminado", "estado": r.estado,
             "creada": iso(r.creada),
             "comentario": r.mensajes[0].texto if r.mensajes else ""} for r in reportes]


# ---------- Recompensas y canjes ----------
@router.get("/recompensas", summary="Recompensas disponibles, en progreso y canjeadas")
def listar_recompensas(usuario: Usuario = Depends(solo_cliente), bd: Session = Depends(obtener_bd)):
    actualizar_vencidas(bd)
    todas = (bd.query(Recompensa).join(Tarjeta).filter(Tarjeta.cliente_id == usuario.id)
             .order_by(Recompensa.ganada.desc()).all())
    disponibles = [recompensa_dict(r) for r in todas if r.estado in ("disponible", "solicitada")]
    canjeadas = [recompensa_dict(r) for r in todas if r.estado in ("canjeada", "vencida")]
    canjeadas.sort(key=lambda r: r["entregada"] or r["vence"], reverse=True)
    progreso = [tarjeta_dict(t) for t in usuario.tarjetas
                if t.negocio.estado == "activo" and not any(r.estado in ("disponible", "solicitada") for r in t.recompensas)]
    return {"disponibles": disponibles, "en_progreso": progreso, "canjeadas": canjeadas[:10],
            "total_canjeadas": sum(1 for r in todas if r.estado == "canjeada")}


@router.post("/recompensas/{recompensa_id}/canje", summary="Solicitar el canje de una recompensa")
def solicitar_canje(recompensa_id: int, usuario: Usuario = Depends(solo_cliente), bd: Session = Depends(obtener_bd)):
    recompensa = _mi_recompensa(bd, usuario, recompensa_id)
    if recompensa.estado == "solicitada":
        return recompensa_dict(recompensa)
    if recompensa.estado != "disponible":
        raise HTTPException(status.HTTP_409_CONFLICT, f"Esta recompensa ya está {recompensa.estado}.")
    if recompensa.vence < hoy():
        recompensa.estado = "vencida"
        bd.commit()
        raise HTTPException(status.HTTP_409_CONFLICT, "Esta recompensa ya venció.")
    recompensa.estado = "solicitada"
    recompensa.codigo_canje = nuevo_codigo_canje(bd)
    recompensa.solicitada = ahora()
    bd.commit()
    return recompensa_dict(recompensa)


@router.get("/canjes/{recompensa_id}", summary="Ver un canje en curso")
def ver_canje(recompensa_id: int, usuario: Usuario = Depends(solo_cliente), bd: Session = Depends(obtener_bd)):
    return recompensa_dict(_mi_recompensa(bd, usuario, recompensa_id))


@router.delete("/canjes/{recompensa_id}", summary="Cancelar la solicitud de canje")
def cancelar_canje(recompensa_id: int, usuario: Usuario = Depends(solo_cliente), bd: Session = Depends(obtener_bd)):
    recompensa = _mi_recompensa(bd, usuario, recompensa_id)
    if recompensa.estado != "solicitada":
        raise HTTPException(status.HTTP_409_CONFLICT, "Este canje no se puede cancelar.")
    recompensa.estado = "disponible"
    recompensa.codigo_canje = None
    recompensa.solicitada = None
    bd.commit()
    return {"mensaje": "Cancelaste la solicitud de canje. Tu recompensa sigue disponible."}


# ---------- Promociones ----------
@router.get("/promociones", summary="Promociones vigentes de mis negocios")
def listar_promociones(usuario: Usuario = Depends(solo_cliente), bd: Session = Depends(obtener_bd)):
    ids = [t.negocio_id for t in usuario.tarjetas if t.negocio.estado == "activo"]
    promos = (bd.query(Promocion).filter(Promocion.negocio_id.in_(ids), Promocion.inicio <= hoy(), Promocion.fin >= hoy())
              .order_by(Promocion.destacada.desc(), Promocion.fin).all())
    for p in promos:
        p.vistas += 1
    bd.commit()
    return [promocion_dict(p) for p in promos]


# ---------- Notificaciones ----------
@router.get("/notificaciones", summary="Mis notificaciones")
def listar_notificaciones(usuario: Usuario = Depends(solo_cliente), bd: Session = Depends(obtener_bd)):
    notifs = (bd.query(Notificacion).filter_by(usuario_id=usuario.id)
              .order_by(Notificacion.fecha.desc()).limit(40).all())
    return [{"id": n.id, "tipo": n.tipo, "titulo": n.titulo, "detalle": n.detalle, "enlace": n.enlace,
             "leida": n.leida, "fecha": iso(n.fecha)} for n in notifs]


@router.put("/notificaciones/leidas", summary="Marcar todas como leídas")
def marcar_leidas(usuario: Usuario = Depends(solo_cliente), bd: Session = Depends(obtener_bd)):
    total = bd.query(Notificacion).filter_by(usuario_id=usuario.id, leida=False).update({"leida": True})
    bd.commit()
    return {"actualizadas": total}


@router.put("/notificaciones/{notif_id}/leida", summary="Marcar una notificación como leída")
def marcar_leida(notif_id: int, usuario: Usuario = Depends(solo_cliente), bd: Session = Depends(obtener_bd)):
    notif = bd.get(Notificacion, notif_id)
    if not notif or notif.usuario_id != usuario.id:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "No encontramos esa notificación.")
    notif.leida = True
    bd.commit()
    return {"id": notif.id, "leida": True}


@router.delete("/notificaciones/{notif_id}", summary="Eliminar una notificación")
def borrar_notificacion(notif_id: int, usuario: Usuario = Depends(solo_cliente), bd: Session = Depends(obtener_bd)):
    notif = bd.get(Notificacion, notif_id)
    if not notif or notif.usuario_id != usuario.id:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "No encontramos esa notificación.")
    bd.delete(notif)
    bd.commit()
    return {"mensaje": "Notificación eliminada."}


# ---------- Historial ----------
@router.get("/historial", summary="Historial de sellos y canjes")
def historial(usuario: Usuario = Depends(solo_cliente), bd: Session = Depends(obtener_bd)):
    movimientos = []
    conteo_por_negocio: dict[str, int] = {}
    inicio_mes = hoy().replace(day=1)
    inicio_mes_pasado = (inicio_mes - timedelta(days=1)).replace(day=1)
    este_mes = mes_pasado = 0
    for t in usuario.tarjetas:
        for s in t.registros:
            movimientos.append({"fecha": iso(s.fecha), "negocio": t.negocio.nombre, "negocio_id": t.negocio_id,
                                "tipo": "sello", "movimiento": "Sello de bienvenida" if s.bienvenida else "Sello registrado",
                                "progreso": f"{s.numero} de {s.meta}"})
            conteo_por_negocio[t.negocio.nombre] = conteo_por_negocio.get(t.negocio.nombre, 0) + 1
            if s.fecha.date() >= inicio_mes:
                este_mes += 1
            elif s.fecha.date() >= inicio_mes_pasado:
                mes_pasado += 1
        for r in t.recompensas:
            if r.estado == "canjeada" and r.entregada:
                movimientos.append({"fecha": iso(r.entregada), "negocio": t.negocio.nombre, "negocio_id": t.negocio_id,
                                    "tipo": "canje", "movimiento": f"Recompensa canjeada: {r.descripcion}",
                                    "progreso": f"{r.meta} de {r.meta}"})
    movimientos.sort(key=lambda m: m["fecha"], reverse=True)
    canjeadas = sum(1 for m in movimientos if m["tipo"] == "canje")
    favorito = max(conteo_por_negocio, key=conteo_por_negocio.get) if conteo_por_negocio else None
    return {"movimientos": movimientos[:100],
            "resumen": {"sellos_mes": este_mes, "sellos_mes_pasado": mes_pasado,
                        "recompensas_canjeadas": canjeadas, "negocio_favorito": favorito},
            "negocios": sorted(conteo_por_negocio.keys())}


# ---------- Perfil ----------
@router.get("/perfil", summary="Ver mi perfil")
def ver_perfil(usuario: Usuario = Depends(solo_cliente)):
    return resumen_usuario(usuario)


@router.put("/perfil", summary="Actualizar mi perfil")
def actualizar_perfil(datos: PerfilCliente, usuario: Usuario = Depends(solo_cliente), bd: Session = Depends(obtener_bd)):
    otro = (bd.query(Usuario).filter(func.lower(Usuario.correo) == datos.correo.lower(), Usuario.id != usuario.id).first())
    if otro:
        raise HTTPException(status.HTTP_409_CONFLICT, "Ese correo ya lo usa otra cuenta.")
    usuario.nombre = datos.nombre
    usuario.correo = datos.correo.lower()
    usuario.nacimiento = datos.nacimiento
    bd.commit()
    return resumen_usuario(usuario)


@router.put("/perfil/notificaciones", summary="Preferencias de notificaciones")
def actualizar_preferencias(datos: PreferenciasNotif, usuario: Usuario = Depends(solo_cliente), bd: Session = Depends(obtener_bd)):
    usuario.notif_promociones = datos.notif_promociones
    usuario.notif_recompensas = datos.notif_recompensas
    usuario.notif_vencer = datos.notif_vencer
    bd.commit()
    return resumen_usuario(usuario)


@router.put("/perfil/clave", summary="Cambiar mi contraseña")
def cambiar_clave(datos: CambioClave, usuario: Usuario = Depends(solo_cliente), bd: Session = Depends(obtener_bd)):
    if not verificar_clave(datos.actual, usuario.clave_hash):
        raise HTTPException(status.HTTP_400_BAD_REQUEST, "La contraseña actual no es correcta.")
    if not any(c.isdigit() for c in datos.nueva):
        raise HTTPException(status.HTTP_400_BAD_REQUEST, "La nueva contraseña debe tener al menos un número.")
    usuario.clave_hash = cifrar_clave(datos.nueva)
    bd.commit()
    return {"mensaje": "Contraseña actualizada."}


@router.delete("/perfil", summary="Eliminar mi cuenta y todos mis datos")
def eliminar_cuenta(usuario: Usuario = Depends(solo_cliente), bd: Session = Depends(obtener_bd)):
    bd.query(Incidencia).filter_by(usuario_id=usuario.id).update({"usuario_id": None})
    bd.delete(usuario)
    bd.commit()
    return {"mensaje": "Tu cuenta fue eliminada."}
