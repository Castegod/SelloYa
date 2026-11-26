"""Contraseñas cifradas y manejo de sesiones con token.

Flujo de sesión:
1. El usuario inicia sesión (POST /api/auth/login) y el servidor crea una fila en la tabla
   «sesiones» con un token aleatorio y una fecha de vencimiento.
2. El navegador guarda el token y lo envía en cada petición:  Authorization: Bearer <token>
3. Cada endpoint protegido busca el token en la tabla; si no existe o venció, responde 401.
4. Al cerrar sesión (POST /api/auth/logout) se borra la fila: el token deja de servir.
"""
import hashlib
import hmac
import secrets
from datetime import datetime, timedelta

from fastapi import Depends, Header, HTTPException, status
from sqlalchemy.orm import Session

from .database import obtener_bd
from .models import Negocio, Sesion, Usuario

ITERACIONES = 200_000
DURACION_NORMAL = timedelta(hours=8)
DURACION_RECORDAR = timedelta(days=30)


# ---------- Contraseñas (PBKDF2-SHA256 con sal) ----------
def cifrar_clave(clave: str) -> str:
    sal = secrets.token_hex(16)
    resumen = hashlib.pbkdf2_hmac("sha256", clave.encode(), sal.encode(), ITERACIONES).hex()
    return f"pbkdf2${ITERACIONES}${sal}${resumen}"


def verificar_clave(clave: str, guardada: str) -> bool:
    try:
        _, iteraciones, sal, resumen = guardada.split("$")
    except ValueError:
        return False
    calculado = hashlib.pbkdf2_hmac("sha256", clave.encode(), sal.encode(), int(iteraciones)).hex()
    return hmac.compare_digest(calculado, resumen)


# ---------- Sesiones ----------
def crear_sesion(bd: Session, usuario: Usuario, recordar: bool) -> Sesion:
    ahora = datetime.now()
    # Limpieza: borra las sesiones vencidas de este usuario
    bd.query(Sesion).filter(Sesion.usuario_id == usuario.id, Sesion.expira < ahora).delete()
    sesion = Sesion(
        token=secrets.token_urlsafe(32),
        usuario_id=usuario.id,
        creada=ahora,
        expira=ahora + (DURACION_RECORDAR if recordar else DURACION_NORMAL),
        recordar=recordar,
    )
    bd.add(sesion)
    bd.commit()
    return sesion


def _leer_token(authorization: str | None) -> str | None:
    if authorization and authorization.lower().startswith("bearer "):
        return authorization[7:].strip()
    return None


def sesion_actual(authorization: str | None = Header(default=None), bd: Session = Depends(obtener_bd)) -> Sesion:
    token = _leer_token(authorization)
    if not token:
        raise HTTPException(status.HTTP_401_UNAUTHORIZED, "Debes iniciar sesión.")
    sesion = bd.get(Sesion, token)
    if not sesion or sesion.expira < datetime.now():
        if sesion:
            bd.delete(sesion)
            bd.commit()
        raise HTTPException(status.HTTP_401_UNAUTHORIZED, "Tu sesión venció. Inicia sesión de nuevo.")
    if not sesion.usuario.activo:
        raise HTTPException(status.HTTP_403_FORBIDDEN, "Tu cuenta está desactivada.")
    return sesion


def usuario_actual(sesion: Sesion = Depends(sesion_actual)) -> Usuario:
    return sesion.usuario


def usuario_opcional(authorization: str | None = Header(default=None), bd: Session = Depends(obtener_bd)) -> Usuario | None:
    token = _leer_token(authorization)
    if not token:
        return None
    sesion = bd.get(Sesion, token)
    if not sesion or sesion.expira < datetime.now():
        return None
    return sesion.usuario


def requiere_rol(*roles: str):
    """Crea una dependencia que solo deja pasar a los usuarios con alguno de esos roles."""
    def dependencia(usuario: Usuario = Depends(usuario_actual)) -> Usuario:
        if usuario.rol not in roles:
            raise HTTPException(status.HTTP_403_FORBIDDEN, "No tienes permiso para ver esta sección.")
        return usuario
    return dependencia


solo_cliente = requiere_rol("cliente")
solo_admin = requiere_rol("admin")


def negocio_actual(usuario: Usuario = Depends(requiere_rol("negocio"))) -> Negocio:
    negocio = usuario.negocio
    if not negocio:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Tu cuenta no tiene un negocio asociado.")
    if negocio.estado != "activo":
        raise HTTPException(status.HTTP_403_FORBIDDEN, f"Tu negocio está {negocio.estado}. Escríbenos desde el Centro de ayuda.")
    return negocio
