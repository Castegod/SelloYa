"""Portal del negocio: resumen, reglas, promociones (CRUD), canjes, código QR, estadísticas, perfil y plan."""
import secrets
from collections import Counter
from datetime import datetime, timedelta
from pathlib import Path

from fastapi import APIRouter, Depends, File, HTTPException, UploadFile, status
from sqlalchemy.orm import Session

from ..database import obtener_bd
from ..models import Negocio, Plan, Promocion, Recompensa, Sello, Tarjeta
from ..schemas import PerfilNegocio, PromocionEntrada, Reglas, SolicitudPlan
from ..seguridad import negocio_actual
from ..utilidades import (ahora, estado_promocion, hoy, iso, negocio_dict, nombre_corto, notificar,
                          nuevo_codigo_negocio, promocion_dict, promociones_activas)

router = APIRouter(prefix="/api/negocio", tags=["Portal del negocio"])

CARPETA_SUBIDAS = Path(__file__).resolve().parents[2] / "uploads"
DIAS = ["Lun", "Mar", "Mié", "Jue", "Vie", "Sáb", "Dom"]


def _sellos_negocio(bd: Session, negocio: Negocio, desde: datetime | None = None):
    consulta = bd.query(Sello).join(Tarjeta).filter(Tarjeta.negocio_id == negocio.id)
    if desde:
        consulta = consulta.filter(Sello.fecha >= desde)
    return consulta


def _recompensas_negocio(bd: Session, negocio: Negocio):
    return bd.query(Recompensa).join(Tarjeta).filter(Tarjeta.negocio_id == negocio.id)


def _canje_dict(r: Recompensa) -> dict:
    cliente = r.tarjeta.cliente
    return {"id": r.id, "codigo": r.codigo_canje, "descripcion": r.descripcion, "estado": r.estado,
            "solicitada": iso(r.solicitada), "entregada": iso(r.entregada),
            "cliente": {"nombre": nombre_corto(cliente.nombre), "avatar_url": cliente.avatar_url}}


def _variacion(actual: int, anterior: int) -> int | None:
    if anterior == 0:
        return None
    return round((actual - anterior) * 100 / anterior)


# ---------- Resumen ----------
@router.get("/resumen", summary="Indicadores de la semana para la página de inicio del negocio")
def resumen(negocio: Negocio = Depends(negocio_actual), bd: Session = Depends(obtener_bd)):
    inicio_mes = datetime.combine(hoy().replace(day=1), datetime.min.time())
    inicio_mes_pasado = (inicio_mes - timedelta(days=1)).replace(day=1)
    sellos_mes = _sellos_negocio(bd, negocio, inicio_mes).count()
    sellos_mes_pasado = _sellos_negocio(bd, negocio, inicio_mes_pasado).filter(Sello.fecha < inicio_mes).count()
    canjeadas = _recompensas_negocio(bd, negocio).filter(Recompensa.estado == "canjeada")
    pendientes = (_recompensas_negocio(bd, negocio).filter(Recompensa.estado == "solicitada")
                  .order_by(Recompensa.solicitada).all())

    # Sellos por día (últimos 7 días)
    hace_7 = datetime.combine(hoy() - timedelta(days=6), datetime.min.time())
    por_dia = Counter(s.fecha.date() for s in _sellos_negocio(bd, negocio, hace_7))
    grafico = []
    for i in range(6, -1, -1):
        dia = hoy() - timedelta(days=i)
        grafico.append({"etiqueta": "Hoy" if i == 0 else DIAS[dia.weekday()], "valor": por_dia.get(dia, 0)})

    ultimos = _sellos_negocio(bd, negocio).order_by(Sello.fecha.desc()).limit(6).all()
    tabla = []
    for s in ultimos:
        t = s.tarjeta
        lista = any(r.estado in ("disponible", "solicitada") for r in t.recompensas)
        tabla.append({"cliente": nombre_corto(t.cliente.nombre), "avatar_url": t.cliente.avatar_url,
                      "fecha": iso(s.fecha), "progreso": f"{s.numero} de {s.meta}",
                      "estado": "recompensa" if (lista and s.numero >= s.meta) else "progreso"})

    plan = negocio.plan
    return {
        "negocio": negocio_dict(negocio, completo=True),
        "indicadores": {
            "clientes": len(negocio.tarjetas),
            "clientes_nuevos_mes": sum(1 for t in negocio.tarjetas if t.creada >= inicio_mes),
            "sellos_mes": sellos_mes, "variacion_sellos": _variacion(sellos_mes, sellos_mes_pasado),
            "canjeadas": canjeadas.count(),
            "canjeadas_mes": canjeadas.filter(Recompensa.entregada >= inicio_mes).count(),
            "promociones_activas": len(promociones_activas(negocio)),
        },
        "canjes_pendientes": [_canje_dict(r) for r in pendientes],
        "sellos_por_dia": grafico,
        "ultimos_sellos": tabla,
        "plan": {"nombre": plan.nombre, "max_clientes": plan.max_clientes, "clientes": len(negocio.tarjetas),
                 "max_promociones": plan.max_promociones},
    }


# ---------- Reglas ----------
@router.get("/reglas", summary="Ver las reglas del programa de sellos")
def ver_reglas(negocio: Negocio = Depends(negocio_actual)):
    return {"nombre": negocio.nombre, "categoria": negocio.categoria, "meta_sellos": negocio.meta_sellos,
            "recompensa": negocio.recompensa, "vigencia_dias": negocio.vigencia_dias,
            "sellos_por_dia": negocio.sellos_por_dia, "sello_bienvenida": negocio.sello_bienvenida}


@router.put("/reglas", summary="Guardar las reglas del programa de sellos")
def guardar_reglas(datos: Reglas, negocio: Negocio = Depends(negocio_actual), bd: Session = Depends(obtener_bd)):
    for campo, valor in datos.model_dump().items():
        setattr(negocio, campo, valor)
    bd.commit()
    return ver_reglas(negocio)


# ---------- Promociones (CRUD) ----------
def _mi_promocion(bd: Session, negocio: Negocio, promo_id: int) -> Promocion:
    promo = bd.get(Promocion, promo_id)
    if not promo or promo.negocio_id != negocio.id:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "No encontramos esa promoción.")
    return promo


def _validar_promocion(negocio: Negocio, datos: PromocionEntrada, excluir_id: int | None = None) -> None:
    if datos.fin < datos.inicio:
        raise HTTPException(status.HTTP_400_BAD_REQUEST, "La fecha de fin no puede ser anterior a la de inicio.")
    if datos.imagen_url and not datos.imagen_alt:
        raise HTTPException(status.HTTP_400_BAD_REQUEST, "Escribe el texto alternativo de la imagen.")
    if datos.destacada and not negocio.plan.permite_destacar:
        raise HTTPException(status.HTTP_403_FORBIDDEN, f"Tu plan {negocio.plan.nombre} no permite destacar promociones.")
    limite = negocio.plan.max_promociones
    sera_activa = datos.inicio <= hoy() <= datos.fin
    if limite is not None and sera_activa:
        activas = [p for p in promociones_activas(negocio) if p.id != excluir_id]
        if len(activas) >= limite:
            raise HTTPException(status.HTTP_409_CONFLICT,
                                f"Tu plan {negocio.plan.nombre} permite {limite} promoción activa. "
                                "Programa esta para más adelante o mejora tu plan.")


@router.get("/promociones", summary="Listar mis promociones")
def listar_promociones(negocio: Negocio = Depends(negocio_actual)):
    orden = {"activa": 0, "programada": 1, "vencida": 2}
    promos = sorted(negocio.promociones, key=lambda p: (orden[estado_promocion(p)], p.inicio))
    return {"promociones": [promocion_dict(p) for p in promos],
            "plan": {"nombre": negocio.plan.nombre, "max_promociones": negocio.plan.max_promociones,
                     "permite_destacar": negocio.plan.permite_destacar}}


@router.get("/promociones/{promo_id}", summary="Ver una promoción")
def ver_promocion(promo_id: int, negocio: Negocio = Depends(negocio_actual), bd: Session = Depends(obtener_bd)):
    return promocion_dict(_mi_promocion(bd, negocio, promo_id))


@router.post("/promociones", status_code=201, summary="Crear una promoción")
def crear_promocion(datos: PromocionEntrada, negocio: Negocio = Depends(negocio_actual), bd: Session = Depends(obtener_bd)):
    _validar_promocion(negocio, datos)
    promo = Promocion(negocio_id=negocio.id, **datos.model_dump())
    bd.add(promo)
    bd.flush()
    avisados = 0
    if estado_promocion(promo) == "activa":
        for t in negocio.tarjetas:
            notificar(bd, t.cliente, "promocion", f"{negocio.nombre} publicó: {promo.titulo}",
                      f"Hasta el {promo.fin.strftime('%d/%m/%Y')}", "promociones.html")
            avisados += 1
    bd.commit()
    bd.refresh(promo)
    return {"promocion": promocion_dict(promo), "clientes_notificados": avisados}


@router.put("/promociones/{promo_id}", summary="Editar una promoción")
def editar_promocion(promo_id: int, datos: PromocionEntrada, negocio: Negocio = Depends(negocio_actual),
                     bd: Session = Depends(obtener_bd)):
    promo = _mi_promocion(bd, negocio, promo_id)
    _validar_promocion(negocio, datos, excluir_id=promo.id)
    for campo, valor in datos.model_dump().items():
        setattr(promo, campo, valor)
    bd.commit()
    return {"promocion": promocion_dict(promo), "clientes_notificados": 0}


@router.delete("/promociones/{promo_id}", summary="Eliminar una promoción")
def eliminar_promocion(promo_id: int, negocio: Negocio = Depends(negocio_actual), bd: Session = Depends(obtener_bd)):
    promo = _mi_promocion(bd, negocio, promo_id)
    bd.delete(promo)
    bd.commit()
    return {"mensaje": f"Eliminaste la promoción «{promo.titulo}»."}


@router.post("/imagenes", status_code=201, summary="Subir una imagen (JPG o PNG, máx. 2 MB)")
async def subir_imagen(archivo: UploadFile = File(...), negocio: Negocio = Depends(negocio_actual)):
    extensiones = {"image/jpeg": ".jpg", "image/png": ".png"}
    if archivo.content_type not in extensiones:
        raise HTTPException(status.HTTP_400_BAD_REQUEST, "Solo se aceptan imágenes JPG o PNG.")
    contenido = await archivo.read()
    if len(contenido) > 2 * 1024 * 1024:
        raise HTTPException(status.HTTP_400_BAD_REQUEST, "La imagen pesa más de 2 MB.")
    CARPETA_SUBIDAS.mkdir(exist_ok=True)
    nombre = f"n{negocio.id}-{secrets.token_hex(6)}{extensiones[archivo.content_type]}"
    (CARPETA_SUBIDAS / nombre).write_bytes(contenido)
    return {"url": f"/uploads/{nombre}", "nombre": archivo.filename, "bytes": len(contenido)}


# ---------- Canjes ----------
@router.get("/canjes", summary="Canjes pendientes y entregados")
def listar_canjes(q: str = "", negocio: Negocio = Depends(negocio_actual), bd: Session = Depends(obtener_bd)):
    pendientes = (_recompensas_negocio(bd, negocio).filter(Recompensa.estado == "solicitada")
                  .order_by(Recompensa.solicitada.desc()).all())
    entregados = (_recompensas_negocio(bd, negocio).filter(Recompensa.estado == "canjeada")
                  .order_by(Recompensa.entregada.desc()).limit(15).all())
    texto = q.strip().lower()

    def coincide(r: Recompensa) -> bool:
        return not texto or texto in (r.codigo_canje or "").lower() or texto in r.tarjeta.cliente.nombre.lower()

    return {"pendientes": [_canje_dict(r) for r in pendientes if coincide(r)],
            "entregados": [_canje_dict(r) for r in entregados if coincide(r)]}


@router.post("/canjes/{recompensa_id}/entrega", summary="Confirmar la entrega de una recompensa")
def confirmar_entrega(recompensa_id: int, negocio: Negocio = Depends(negocio_actual), bd: Session = Depends(obtener_bd)):
    recompensa = bd.get(Recompensa, recompensa_id)
    if not recompensa or recompensa.tarjeta.negocio_id != negocio.id:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "No encontramos ese canje.")
    if recompensa.estado != "solicitada":
        raise HTTPException(status.HTTP_409_CONFLICT, "Este canje no está pendiente de entrega.")
    recompensa.estado = "canjeada"
    recompensa.entregada = ahora()
    recompensa.tarjeta.sellos = 0  # La tarjeta empieza un nuevo ciclo
    cliente = recompensa.tarjeta.cliente
    notificar(bd, cliente, "recompensa", f"Recibiste tu {recompensa.descripcion.lower()}",
              f"{negocio.nombre} · tu tarjeta empezó un nuevo ciclo", "historial.html")
    bd.commit()
    return {"mensaje": f"Entrega confirmada. La tarjeta de {nombre_corto(cliente.nombre)} volvió a 0 sellos.",
            "canje": _canje_dict(recompensa)}


# ---------- Código QR ----------
@router.get("/codigo", summary="Código del negocio para el QR")
def ver_codigo(negocio: Negocio = Depends(negocio_actual)):
    return {"nombre": negocio.nombre, "codigo": negocio.codigo, "actualizado": iso(negocio.codigo_actualizado)}


@router.post("/codigo/regenerar", summary="Generar un código nuevo (el anterior deja de funcionar)")
def regenerar_codigo(negocio: Negocio = Depends(negocio_actual), bd: Session = Depends(obtener_bd)):
    negocio.codigo = nuevo_codigo_negocio(bd, negocio.nombre)
    negocio.codigo_actualizado = ahora()
    bd.commit()
    return ver_codigo(negocio)


# ---------- Estadísticas ----------
@router.get("/estadisticas", summary="Estadísticas de los últimos 30 días")
def estadisticas(negocio: Negocio = Depends(negocio_actual), bd: Session = Depends(obtener_bd)):
    hace_30 = datetime.combine(hoy() - timedelta(days=29), datetime.min.time())
    hace_60 = hace_30 - timedelta(days=30)
    sellos_30 = _sellos_negocio(bd, negocio, hace_30).filter(Sello.bienvenida.is_(False)).all()
    sellos_prev = (_sellos_negocio(bd, negocio, hace_60).filter(Sello.fecha < hace_30, Sello.bienvenida.is_(False)).count())

    por_cliente = Counter(s.tarjeta_id for s in sellos_30)
    recurrentes = round(100 * sum(1 for c in por_cliente.values() if c >= 2) / len(por_cliente)) if por_cliente else 0
    ganadas = _recompensas_negocio(bd, negocio).count()
    canjeadas = _recompensas_negocio(bd, negocio).filter(Recompensa.estado == "canjeada").all()
    tasa = round(100 * len(canjeadas) / ganadas) if ganadas else 0
    nuevos = sum(1 for t in negocio.tarjetas if t.creada >= hace_30)
    nuevos_prev = sum(1 for t in negocio.tarjetas if hace_60 <= t.creada < hace_30)

    # Sellos por semana (6 semanas) y por hora del día
    semanas = []
    for i in range(5, -1, -1):
        fin = datetime.combine(hoy() + timedelta(days=1), datetime.min.time()) - timedelta(weeks=i)
        inicio = fin - timedelta(weeks=1)
        semanas.append({"etiqueta": f"S{6 - i}", "valor": _sellos_negocio(bd, negocio, inicio).filter(Sello.fecha < fin).count()})
    horas = Counter(s.fecha.hour for s in sellos_30)
    por_hora = [{"etiqueta": str(h if h <= 12 else h - 12), "valor": horas.get(h, 0)} for h in range(7, 20)]
    top = Counter(r.descripcion for r in canjeadas).most_common(4)
    return {
        "indicadores": {"visitas": len(sellos_30), "variacion_visitas": _variacion(len(sellos_30), sellos_prev),
                        "recurrentes": recurrentes, "tasa_canje": tasa, "nuevos": nuevos,
                        "variacion_nuevos": nuevos - nuevos_prev},
        "por_semana": semanas, "por_hora": por_hora,
        "top_recompensas": [{"descripcion": d, "total": c} for d, c in top],
        "plan": negocio.plan.nombre,
    }


# ---------- Perfil ----------
@router.get("/perfil", summary="Ver el perfil del negocio")
def ver_perfil(negocio: Negocio = Depends(negocio_actual)):
    return negocio_dict(negocio, completo=True)


@router.put("/perfil", summary="Actualizar el perfil del negocio")
def actualizar_perfil(datos: PerfilNegocio, negocio: Negocio = Depends(negocio_actual), bd: Session = Depends(obtener_bd)):
    for campo, valor in datos.model_dump().items():
        if campo == "imagen_url" and not valor:
            continue
        setattr(negocio, campo, valor)
    bd.commit()
    return negocio_dict(negocio, completo=True)


# ---------- Plan ----------
@router.get("/plan", summary="Plan actual, uso y planes disponibles")
def ver_plan(negocio: Negocio = Depends(negocio_actual), bd: Session = Depends(obtener_bd)):
    from ..utilidades import plan_dict
    planes = bd.query(Plan).filter_by(activo=True).order_by(Plan.precio).all()
    return {"actual": plan_dict(negocio.plan), "solicitado": plan_dict(negocio.plan_solicitado),
            "uso": {"clientes": len(negocio.tarjetas), "promociones_activas": len(promociones_activas(negocio))},
            "planes": [plan_dict(p) for p in planes]}


@router.post("/plan", summary="Solicitar un cambio de plan")
def solicitar_plan(datos: SolicitudPlan, negocio: Negocio = Depends(negocio_actual), bd: Session = Depends(obtener_bd)):
    plan = bd.get(Plan, datos.plan_id)
    if not plan or not plan.activo:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Ese plan no existe.")
    if plan.id == negocio.plan_id:
        raise HTTPException(status.HTTP_409_CONFLICT, "Ya tienes ese plan.")
    negocio.plan_solicitado_id = plan.id
    bd.commit()
    return {"mensaje": f"Solicitud enviada. Te contactaremos en 24 horas para activar el plan {plan.nombre}."}


@router.delete("/plan/solicitud", summary="Cancelar la solicitud de cambio de plan")
def cancelar_solicitud_plan(negocio: Negocio = Depends(negocio_actual), bd: Session = Depends(obtener_bd)):
    negocio.plan_solicitado_id = None
    bd.commit()
    return {"mensaje": "Cancelaste la solicitud de cambio de plan."}
