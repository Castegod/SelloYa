"""Funciones de apoyo compartidas por los routers (formato de respuestas y reglas de negocio)."""
import random
import re
import unicodedata
from datetime import date, datetime

from sqlalchemy.orm import Session

from .models import Negocio, Notificacion, Promocion, Recompensa, Tarjeta, Usuario


def hoy() -> date:
    return date.today()


def iso(valor):
    return valor.isoformat() if valor else None


def nombre_corto(nombre: str) -> str:
    """«Marta Rodríguez» -> «Marta R.» (para no mostrar nombres completos al negocio)."""
    partes = nombre.split()
    return f"{partes[0]} {partes[1][0]}." if len(partes) > 1 else nombre


def iniciales(nombre: str) -> str:
    return "".join(p[0] for p in nombre.split()[:2]).upper()


def _sin_tildes(texto: str) -> str:
    return "".join(c for c in unicodedata.normalize("NFD", texto) if unicodedata.category(c) != "Mn")


def nuevo_codigo_negocio(bd: Session, nombre: str) -> str:
    """Código corto para el QR, por ejemplo CAFE-4821."""
    letras = re.sub(r"[^A-Z]", "", _sin_tildes(nombre).upper())[:4].ljust(4, "X")
    while True:
        codigo = f"{letras}-{random.randint(1000, 9999)}"
        if not bd.query(Negocio).filter_by(codigo=codigo).first():
            return codigo


def nuevo_codigo_canje(bd: Session) -> str:
    while True:
        codigo = f"CJ-{random.randint(1000, 9999)}"
        if not bd.query(Recompensa).filter_by(codigo_canje=codigo).first():
            return codigo


def estado_promocion(p: Promocion) -> str:
    if p.fin < hoy():
        return "vencida"
    if p.inicio > hoy():
        return "programada"
    return "activa"


def promociones_activas(negocio: Negocio) -> list[Promocion]:
    return [p for p in negocio.promociones if estado_promocion(p) == "activa"]


def actualizar_vencidas(bd: Session) -> None:
    """Marca como vencidas las recompensas disponibles cuya fecha ya pasó."""
    bd.query(Recompensa).filter(Recompensa.estado == "disponible", Recompensa.vence < hoy()).update({"estado": "vencida"})
    bd.commit()


def notificar(bd: Session, usuario: Usuario, tipo: str, titulo: str, detalle: str = "", enlace: str = "") -> None:
    preferencias = {"promocion": usuario.notif_promociones, "recompensa": usuario.notif_recompensas}
    if not preferencias.get(tipo, True):
        return
    bd.add(Notificacion(usuario_id=usuario.id, tipo=tipo, titulo=titulo, detalle=detalle, enlace=enlace))


# ---------- Formato de respuestas ----------
def plan_dict(plan) -> dict | None:
    if not plan:
        return None
    return {
        "id": plan.id, "nombre": plan.nombre, "precio": plan.precio, "max_clientes": plan.max_clientes,
        "max_promociones": plan.max_promociones, "permite_destacar": plan.permite_destacar,
        "descripcion": plan.descripcion, "etiqueta": plan.etiqueta, "activo": plan.activo,
    }


def negocio_dict(n: Negocio, completo: bool = False) -> dict:
    datos = {
        "id": n.id, "nombre": n.nombre, "categoria": n.categoria, "direccion": n.direccion,
        "horario": n.horario, "imagen_url": n.imagen_url, "imagen_alt": n.imagen_alt,
        "meta_sellos": n.meta_sellos, "recompensa": n.recompensa, "vigencia_dias": n.vigencia_dias,
    }
    if completo:
        datos.update({
            "telefono": n.telefono, "codigo": n.codigo, "codigo_actualizado": iso(n.codigo_actualizado),
            "estado": n.estado, "motivo_rechazo": n.motivo_rechazo, "creado": iso(n.creado),
            "plan": plan_dict(n.plan), "plan_solicitado": plan_dict(n.plan_solicitado), "plan_desde": iso(n.plan_desde),
            "sellos_por_dia": n.sellos_por_dia, "sello_bienvenida": n.sello_bienvenida,
            "responsable": n.propietario.nombre, "correo": n.propietario.correo,
            "clientes": len(n.tarjetas), "promociones_activas": len(promociones_activas(n)),
        })
    return datos


def promocion_dict(p: Promocion) -> dict:
    return {
        "id": p.id, "titulo": p.titulo, "descripcion": p.descripcion, "inicio": iso(p.inicio), "fin": iso(p.fin),
        "imagen_url": p.imagen_url, "imagen_alt": p.imagen_alt, "destacada": p.destacada, "vistas": p.vistas,
        "estado": estado_promocion(p),
        "negocio": {"id": p.negocio.id, "nombre": p.negocio.nombre, "categoria": p.negocio.categoria},
    }


def recompensa_dict(r: Recompensa) -> dict:
    return {
        "id": r.id, "descripcion": r.descripcion, "meta": r.meta, "ganada": iso(r.ganada), "vence": iso(r.vence),
        "dias_para_vencer": (r.vence - hoy()).days, "estado": r.estado, "codigo_canje": r.codigo_canje,
        "solicitada": iso(r.solicitada), "entregada": iso(r.entregada),
        "tarjeta_id": r.tarjeta_id, "negocio": negocio_dict(r.tarjeta.negocio),
    }


def tarjeta_dict(t: Tarjeta) -> dict:
    n = t.negocio
    pendiente = next((r for r in t.recompensas if r.estado in ("disponible", "solicitada")), None)
    meta = pendiente.meta if pendiente else n.meta_sellos
    return {
        "id": t.id, "sellos": t.sellos, "meta": meta, "faltan": max(meta - t.sellos, 0),
        "completa": t.sellos >= meta, "creada": iso(t.creada),
        "recompensa_pendiente": recompensa_dict(pendiente) if pendiente else None,
        "negocio": negocio_dict(n),
    }


def resumen_usuario(u: Usuario) -> dict:
    datos = {
        "id": u.id, "nombre": u.nombre, "correo": u.correo, "rol": u.rol, "iniciales": iniciales(u.nombre),
        "avatar_url": u.avatar_url, "nacimiento": iso(u.nacimiento),
        "notif_promociones": u.notif_promociones, "notif_recompensas": u.notif_recompensas, "notif_vencer": u.notif_vencer,
    }
    if u.rol == "negocio" and u.negocio:
        datos["negocio"] = {"id": u.negocio.id, "nombre": u.negocio.nombre, "estado": u.negocio.estado,
                            "plan": u.negocio.plan.nombre, "imagen_url": u.negocio.imagen_url}
    return datos


def ahora() -> datetime:
    return datetime.now()
