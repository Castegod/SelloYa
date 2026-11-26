"""Endpoints públicos (no requieren sesión): planes y formulario de soporte."""
from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session

from ..database import obtener_bd
from ..models import Incidencia, MensajeIncidencia, Plan, Usuario
from ..schemas import NuevaIncidencia
from ..seguridad import usuario_opcional
from ..utilidades import plan_dict

router = APIRouter(prefix="/api", tags=["Público"])


@router.get("/salud", summary="Comprobar que el API está funcionando")
def salud():
    return {"estado": "ok", "servicio": "SelloYa API"}


@router.get("/planes", summary="Planes disponibles")
def planes(bd: Session = Depends(obtener_bd)):
    return [plan_dict(p) for p in bd.query(Plan).filter_by(activo=True).order_by(Plan.precio)]


@router.post("/incidencias", status_code=201, summary="Enviar un mensaje a soporte")
def crear_incidencia(datos: NuevaIncidencia, usuario: Usuario | None = Depends(usuario_opcional),
                     bd: Session = Depends(obtener_bd)):
    negocio = usuario.negocio if usuario and usuario.rol == "negocio" else None
    reporto = negocio.nombre if negocio else (f"{datos.nombre} (cliente)" if usuario and usuario.rol == "cliente" else datos.nombre)
    incidencia = Incidencia(usuario_id=usuario.id if usuario else None, negocio_id=negocio.id if negocio else None,
                            reporto=reporto, correo=datos.correo, asunto=datos.asunto,
                            prioridad="alta" if negocio else "media")
    bd.add(incidencia)
    bd.flush()
    bd.add(MensajeIncidencia(incidencia_id=incidencia.id, autor=datos.nombre, texto=datos.mensaje))
    bd.commit()
    return {"mensaje": f"Recibimos tu mensaje (#{incidencia.id}). Te respondemos en menos de un día hábil.",
            "id": incidencia.id}
