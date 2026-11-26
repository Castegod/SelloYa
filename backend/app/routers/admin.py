"""Panel de administración: indicadores, negocios (CRUD), planes (CRUD), suscripciones e incidencias."""
from collections import Counter
from datetime import date, datetime, timedelta

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session

from ..database import obtener_bd
from ..models import Incidencia, MensajeIncidencia, Negocio, Plan, Sello, Usuario
from ..schemas import IncidenciaCambio, MensajeEntrada, NegocioAdmin, PlanEntrada, Rechazo
from ..seguridad import solo_admin
from ..utilidades import ahora, hoy, iso, negocio_dict, plan_dict

router = APIRouter(prefix="/api/admin", tags=["Panel de administración"])

MESES = ["Ene", "Feb", "Mar", "Abr", "May", "Jun", "Jul", "Ago", "Sep", "Oct", "Nov", "Dic"]


def _negocio(bd: Session, negocio_id: int) -> Negocio:
    negocio = bd.get(Negocio, negocio_id)
    if not negocio:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "No encontramos ese negocio.")
    return negocio


def _incidencia_dict(i: Incidencia, con_mensajes: bool = False) -> dict:
    datos = {"id": i.id, "reporto": i.reporto, "correo": i.correo, "asunto": i.asunto, "prioridad": i.prioridad,
             "estado": i.estado, "asignada_a": i.asignada_a, "canal": i.canal, "creada": iso(i.creada),
             "resuelta": iso(i.resuelta),
             "negocio": {"id": i.negocio.id, "nombre": i.negocio.nombre, "plan": i.negocio.plan.nombre,
                         "estado": i.negocio.estado} if i.negocio else None}
    if con_mensajes:
        datos["mensajes"] = [{"id": m.id, "autor": m.autor, "es_equipo": m.es_equipo, "interno": m.interno,
                              "texto": m.texto, "fecha": iso(m.fecha)} for m in i.mensajes]
    return datos


def _sumar_mes(d: date, meses: int) -> date:
    total = d.year * 12 + d.month - 1 + meses
    return date(total // 12, total % 12 + 1, 1)


# ---------- Indicadores ----------
@router.get("/indicadores", summary="Indicadores generales de la plataforma")
def indicadores(admin: Usuario = Depends(solo_admin), bd: Session = Depends(obtener_bd)):
    negocios = bd.query(Negocio).all()
    activos = [n for n in negocios if n.estado == "activo"]
    inicio_mes = datetime.combine(hoy().replace(day=1), datetime.min.time())
    clientes = bd.query(Usuario).filter_by(rol="cliente")
    clientes_total = clientes.count()
    clientes_mes = clientes.filter(Usuario.creado >= inicio_mes).count()

    # Sellos por mes (últimos 6 meses)
    primer_mes = _sumar_mes(hoy().replace(day=1), -5)
    sellos = bd.query(Sello.fecha).filter(Sello.fecha >= datetime.combine(primer_mes, datetime.min.time())).all()
    por_mes = Counter((f.year, f.month) for (f,) in sellos)
    grafico = []
    for i in range(6):
        m = _sumar_mes(primer_mes, i)
        grafico.append({"etiqueta": MESES[m.month - 1], "valor": por_mes.get((m.year, m.month), 0)})

    planes = bd.query(Plan).order_by(Plan.precio).all()
    por_plan = [{"plan": p.nombre, "negocios": sum(1 for n in activos if n.plan_id == p.id)} for p in planes]

    pendientes = sorted([n for n in negocios if n.estado == "pendiente"], key=lambda n: n.creado, reverse=True)
    cambios_plan = [n for n in negocios if n.plan_solicitado_id and n.estado == "activo"]
    abiertas = bd.query(Incidencia).filter_by(estado="abierta").order_by(Incidencia.creada.desc()).all()
    atencion = (
        [{"tipo": "solicitud", "id": n.id, "titulo": f"{n.nombre} — solicitud de registro", "fecha": iso(n.creado),
          "detalle": f"Plan {(n.plan_solicitado or n.plan).nombre}"} for n in pendientes]
        + [{"tipo": "plan", "id": n.id, "titulo": f"{n.nombre} — pidió cambiar al plan {n.plan_solicitado.nombre}",
            "fecha": None, "detalle": f"Plan actual: {n.plan.nombre}"} for n in cambios_plan]
        + [{"tipo": "incidencia", "id": i.id, "titulo": f"{i.reporto} — incidencia abierta", "fecha": iso(i.creada),
            "detalle": f"«{i.asunto}» · prioridad {i.prioridad}"} for i in abiertas]
    )
    return {
        "negocios_activos": len(activos),
        "negocios_activos_mes": sum(1 for n in activos if n.creado >= inicio_mes),
        "pendientes": len(pendientes),
        "clientes": clientes_total, "clientes_mes": clientes_mes,
        "mrr": sum(n.plan.precio for n in activos),
        "sellos_por_mes": grafico, "por_plan": por_plan, "atencion": atencion,
    }


# ---------- Negocios (CRUD) ----------
@router.get("/negocios", summary="Listar negocios (filtro opcional por estado)")
def listar_negocios(estado: str | None = None, q: str = "", admin: Usuario = Depends(solo_admin),
                    bd: Session = Depends(obtener_bd)):
    consulta = bd.query(Negocio).order_by(Negocio.creado.desc())
    todos = consulta.all()
    conteo = Counter(n.estado for n in todos)
    lista = [n for n in todos if (not estado or n.estado == estado) and (not q or q.lower() in n.nombre.lower())]
    return {"negocios": [negocio_dict(n, completo=True) for n in lista],
            "conteo": {"todos": len(todos), **{k: conteo.get(k, 0) for k in ("pendiente", "activo", "suspendido", "rechazado")}}}


@router.get("/negocios/{negocio_id}", summary="Ver un negocio o solicitud")
def ver_negocio(negocio_id: int, admin: Usuario = Depends(solo_admin), bd: Session = Depends(obtener_bd)):
    return negocio_dict(_negocio(bd, negocio_id), completo=True)


@router.put("/negocios/{negocio_id}", summary="Editar un negocio")
def editar_negocio(negocio_id: int, datos: NegocioAdmin, admin: Usuario = Depends(solo_admin),
                   bd: Session = Depends(obtener_bd)):
    negocio = _negocio(bd, negocio_id)
    if not bd.get(Plan, datos.plan_id):
        raise HTTPException(status.HTTP_400_BAD_REQUEST, "Ese plan no existe.")
    for campo, valor in datos.model_dump().items():
        if campo == "imagen_url" and not valor:
            continue
        setattr(negocio, campo, valor)
    if negocio.plan_solicitado_id == negocio.plan_id:
        negocio.plan_solicitado_id = None
    bd.commit()
    return negocio_dict(negocio, completo=True)


@router.post("/negocios/{negocio_id}/aprobar", summary="Aprobar una solicitud de registro")
def aprobar(negocio_id: int, admin: Usuario = Depends(solo_admin), bd: Session = Depends(obtener_bd)):
    negocio = _negocio(bd, negocio_id)
    if negocio.estado == "activo":
        raise HTTPException(status.HTTP_409_CONFLICT, "Este negocio ya está activo.")
    negocio.estado = "activo"
    negocio.motivo_rechazo = None
    if negocio.plan_solicitado_id:  # al aprobar se activa el plan que pidió
        negocio.plan_id = negocio.plan_solicitado_id
        negocio.plan_solicitado_id = None
        negocio.plan_desde = hoy()
    bd.commit()
    return {"mensaje": f"{negocio.nombre} fue aprobado y ya puede usar SelloYa.", "negocio": negocio_dict(negocio, True)}


@router.post("/negocios/{negocio_id}/rechazar", summary="Rechazar una solicitud de registro")
def rechazar(negocio_id: int, datos: Rechazo, admin: Usuario = Depends(solo_admin), bd: Session = Depends(obtener_bd)):
    negocio = _negocio(bd, negocio_id)
    negocio.estado = "rechazado"
    negocio.motivo_rechazo = f"{datos.motivo}. {datos.mensaje}".strip()
    bd.commit()
    return {"mensaje": f"Enviamos el motivo del rechazo a {negocio.nombre}."}


@router.post("/negocios/{negocio_id}/suspender", summary="Suspender un negocio")
def suspender(negocio_id: int, admin: Usuario = Depends(solo_admin), bd: Session = Depends(obtener_bd)):
    negocio = _negocio(bd, negocio_id)
    negocio.estado = "suspendido"
    bd.commit()
    return {"mensaje": f"{negocio.nombre} quedó suspendido."}


@router.post("/negocios/{negocio_id}/reactivar", summary="Reactivar un negocio suspendido")
def reactivar(negocio_id: int, admin: Usuario = Depends(solo_admin), bd: Session = Depends(obtener_bd)):
    negocio = _negocio(bd, negocio_id)
    negocio.estado = "activo"
    bd.commit()
    return {"mensaje": f"{negocio.nombre} está activo de nuevo."}


@router.post("/negocios/{negocio_id}/activar-plan", summary="Activar el plan que solicitó el negocio")
def activar_plan(negocio_id: int, admin: Usuario = Depends(solo_admin), bd: Session = Depends(obtener_bd)):
    negocio = _negocio(bd, negocio_id)
    if not negocio.plan_solicitado_id:
        raise HTTPException(status.HTTP_409_CONFLICT, "Este negocio no tiene un cambio de plan pendiente.")
    negocio.plan_id = negocio.plan_solicitado_id
    negocio.plan_solicitado_id = None
    negocio.plan_desde = hoy()
    bd.commit()
    return {"mensaje": f"{negocio.nombre} ahora tiene el plan {negocio.plan.nombre}."}


@router.delete("/negocios/{negocio_id}", summary="Eliminar un negocio y su cuenta")
def eliminar_negocio(negocio_id: int, admin: Usuario = Depends(solo_admin), bd: Session = Depends(obtener_bd)):
    negocio = _negocio(bd, negocio_id)
    nombre = negocio.nombre
    propietario = negocio.propietario
    bd.query(Incidencia).filter_by(negocio_id=negocio.id).update({"negocio_id": None})
    bd.delete(negocio)
    bd.flush()
    bd.delete(propietario)
    bd.commit()
    return {"mensaje": f"Eliminaste {nombre} y todos sus datos."}


# ---------- Planes (CRUD) ----------
@router.get("/planes", summary="Listar planes con cantidad de negocios")
def listar_planes(admin: Usuario = Depends(solo_admin), bd: Session = Depends(obtener_bd)):
    planes = bd.query(Plan).order_by(Plan.precio).all()
    negocios = bd.query(Negocio).filter(Negocio.estado.in_(["activo", "suspendido"])).all()
    return [{**plan_dict(p), "negocios": sum(1 for n in negocios if n.plan_id == p.id)} for p in planes]


@router.post("/planes", status_code=201, summary="Crear un plan")
def crear_plan(datos: PlanEntrada, admin: Usuario = Depends(solo_admin), bd: Session = Depends(obtener_bd)):
    if bd.query(Plan).filter_by(nombre=datos.nombre).first():
        raise HTTPException(status.HTTP_409_CONFLICT, "Ya existe un plan con ese nombre.")
    plan = Plan(**datos.model_dump())
    bd.add(plan)
    bd.commit()
    return plan_dict(plan)


@router.put("/planes/{plan_id}", summary="Editar un plan")
def editar_plan(plan_id: int, datos: PlanEntrada, admin: Usuario = Depends(solo_admin), bd: Session = Depends(obtener_bd)):
    plan = bd.get(Plan, plan_id)
    if not plan:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "No encontramos ese plan.")
    repetido = bd.query(Plan).filter(Plan.nombre == datos.nombre, Plan.id != plan_id).first()
    if repetido:
        raise HTTPException(status.HTTP_409_CONFLICT, "Ya existe un plan con ese nombre.")
    for campo, valor in datos.model_dump().items():
        setattr(plan, campo, valor)
    bd.commit()
    return plan_dict(plan)


@router.delete("/planes/{plan_id}", summary="Eliminar un plan sin negocios")
def eliminar_plan(plan_id: int, admin: Usuario = Depends(solo_admin), bd: Session = Depends(obtener_bd)):
    plan = bd.get(Plan, plan_id)
    if not plan:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "No encontramos ese plan.")
    en_uso = bd.query(Negocio).filter((Negocio.plan_id == plan_id) | (Negocio.plan_solicitado_id == plan_id)).count()
    if en_uso:
        raise HTTPException(status.HTTP_409_CONFLICT, f"No puedes eliminarlo: {en_uso} negocio(s) lo usan o lo pidieron.")
    bd.delete(plan)
    bd.commit()
    return {"mensaje": f"Eliminaste el plan {plan.nombre}."}


@router.get("/suscripciones", summary="Suscripciones de los negocios")
def suscripciones(admin: Usuario = Depends(solo_admin), bd: Session = Depends(obtener_bd)):
    negocios = (bd.query(Negocio).filter(Negocio.estado.in_(["activo", "suspendido"]))
                .order_by(Negocio.plan_desde.desc()).all())
    filas = []
    for n in negocios:
        proximo = None
        if n.plan.precio > 0:
            proximo = n.plan_desde
            while proximo <= hoy():
                proximo = _sumar_mes(proximo, 1).replace(day=min(n.plan_desde.day, 28))
        estado = "suspendida" if n.estado == "suspendido" else ("por_cambiar" if n.plan_solicitado_id else "activa")
        filas.append({"negocio_id": n.id, "negocio": n.nombre, "plan": n.plan.nombre, "desde": iso(n.plan_desde),
                      "proximo_cobro": iso(proximo), "estado": estado,
                      "plan_solicitado": n.plan_solicitado.nombre if n.plan_solicitado else None})
    return filas


# ---------- Incidencias ----------
@router.get("/incidencias", summary="Listar incidencias de soporte")
def listar_incidencias(admin: Usuario = Depends(solo_admin), bd: Session = Depends(obtener_bd)):
    todas = bd.query(Incidencia).order_by(Incidencia.estado, Incidencia.creada.desc()).all()
    inicio_mes = datetime.combine(hoy().replace(day=1), datetime.min.time())
    tiempos = []
    for i in todas:
        respuesta = next((m for m in i.mensajes if m.es_equipo and not m.interno), None)
        if respuesta:
            tiempos.append((respuesta.fecha - i.creada).total_seconds())
    return {
        "incidencias": [_incidencia_dict(i) for i in todas],
        "resumen": {"abiertas": sum(1 for i in todas if i.estado == "abierta"),
                    "resueltas_mes": sum(1 for i in todas if i.resuelta and i.resuelta >= inicio_mes),
                    "tiempo_medio_minutos": round(sum(tiempos) / len(tiempos) / 60) if tiempos else None},
    }


def _incidencia(bd: Session, incidencia_id: int) -> Incidencia:
    incidencia = bd.get(Incidencia, incidencia_id)
    if not incidencia:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "No encontramos esa incidencia.")
    return incidencia


@router.get("/incidencias/{incidencia_id}", summary="Ver una incidencia con su conversación")
def ver_incidencia(incidencia_id: int, admin: Usuario = Depends(solo_admin), bd: Session = Depends(obtener_bd)):
    return _incidencia_dict(_incidencia(bd, incidencia_id), con_mensajes=True)


@router.post("/incidencias/{incidencia_id}/mensajes", status_code=201, summary="Responder o dejar una nota interna")
def responder_incidencia(incidencia_id: int, datos: MensajeEntrada, admin: Usuario = Depends(solo_admin),
                         bd: Session = Depends(obtener_bd)):
    incidencia = _incidencia(bd, incidencia_id)
    bd.add(MensajeIncidencia(incidencia_id=incidencia.id, autor="Nota interna" if datos.interno else admin.nombre,
                             es_equipo=True, interno=datos.interno, texto=datos.texto))
    if not incidencia.asignada_a:
        incidencia.asignada_a = admin.nombre
    bd.commit()
    bd.refresh(incidencia)
    destino = incidencia.reporto
    return {"mensaje": "Nota guardada." if datos.interno else f"Respuesta enviada a {destino}.",
            "incidencia": _incidencia_dict(incidencia, con_mensajes=True)}


@router.patch("/incidencias/{incidencia_id}", summary="Cambiar estado o prioridad de una incidencia")
def cambiar_incidencia(incidencia_id: int, datos: IncidenciaCambio, admin: Usuario = Depends(solo_admin),
                       bd: Session = Depends(obtener_bd)):
    incidencia = _incidencia(bd, incidencia_id)
    if datos.prioridad:
        incidencia.prioridad = datos.prioridad
    if datos.estado:
        incidencia.estado = datos.estado
        incidencia.resuelta = ahora() if datos.estado == "resuelta" else None
    bd.commit()
    texto = f"La incidencia #{incidencia.id} quedó marcada como {incidencia.estado}."
    return {"mensaje": texto, "incidencia": _incidencia_dict(incidencia, con_mensajes=True)}


@router.delete("/incidencias/{incidencia_id}", summary="Eliminar una incidencia")
def eliminar_incidencia(incidencia_id: int, admin: Usuario = Depends(solo_admin), bd: Session = Depends(obtener_bd)):
    incidencia = _incidencia(bd, incidencia_id)
    bd.delete(incidencia)
    bd.commit()
    return {"mensaje": f"Eliminaste la incidencia #{incidencia_id}."}
