"""Esquemas de entrada (validación con Pydantic). FastAPI los muestra en /docs."""
from datetime import date

from pydantic import BaseModel, EmailStr, Field, field_validator

CATEGORIAS = ["Cafetería", "Panadería", "Peluquería", "Restaurante", "Otro"]


class _Base(BaseModel):
    model_config = {"str_strip_whitespace": True}


# ---------- Autenticación ----------
class Login(_Base):
    correo: EmailStr
    clave: str = Field(min_length=1)
    rol: str = Field(pattern="^(cliente|negocio|admin)$")
    recordar: bool = False
    codigo_2fa: str | None = None


class RegistroCliente(_Base):
    nombre: str = Field(min_length=2, max_length=120)
    correo: EmailStr
    clave: str = Field(min_length=8, max_length=100)
    nacimiento: date | None = None

    @field_validator("clave")
    @classmethod
    def clave_con_numero(cls, v: str) -> str:
        if not any(c.isdigit() for c in v):
            raise ValueError("La contraseña debe tener al menos un número.")
        return v


class RegistroNegocio(RegistroCliente):
    negocio: str = Field(min_length=2, max_length=120)
    categoria: str
    direccion: str = Field(default="", max_length=200)
    telefono: str = Field(default="", max_length=40)
    plan: str = "Gratuito"

    @field_validator("categoria")
    @classmethod
    def categoria_valida(cls, v: str) -> str:
        if v not in CATEGORIAS:
            raise ValueError("Categoría no válida.")
        return v


class Recuperar(_Base):
    correo: EmailStr


# ---------- Cliente ----------
class RegistrarSello(_Base):
    codigo: str = Field(min_length=1, max_length=20)


class PerfilCliente(_Base):
    nombre: str = Field(min_length=2, max_length=120)
    correo: EmailStr
    nacimiento: date | None = None


class PreferenciasNotif(_Base):
    notif_promociones: bool
    notif_recompensas: bool
    notif_vencer: bool


class CambioClave(_Base):
    actual: str
    nueva: str = Field(min_length=8, max_length=100)


# ---------- Negocio ----------
class Reglas(_Base):
    meta_sellos: int = Field(ge=3, le=20)
    recompensa: str = Field(min_length=2, max_length=120)
    vigencia_dias: int = Field(ge=1, le=365)
    sellos_por_dia: int = Field(ge=1, le=3)
    sello_bienvenida: bool = False


class PromocionEntrada(_Base):
    titulo: str = Field(min_length=3, max_length=60)
    descripcion: str = Field(default="", max_length=600)
    inicio: date
    fin: date
    imagen_url: str | None = None
    imagen_alt: str = Field(default="", max_length=200)
    destacada: bool = False


class PerfilNegocio(_Base):
    nombre: str = Field(min_length=2, max_length=120)
    categoria: str
    direccion: str = Field(default="", max_length=200)
    telefono: str = Field(default="", max_length=40)
    horario: str = Field(default="", max_length=120)
    imagen_url: str | None = None
    imagen_alt: str = Field(default="", max_length=200)

    @field_validator("categoria")
    @classmethod
    def categoria_valida(cls, v: str) -> str:
        if v not in CATEGORIAS:
            raise ValueError("Categoría no válida.")
        return v


class SolicitudPlan(_Base):
    plan_id: int


# ---------- Administración ----------
class NegocioAdmin(PerfilNegocio):
    plan_id: int
    estado: str = Field(pattern="^(pendiente|activo|suspendido|rechazado)$")


class Rechazo(_Base):
    motivo: str = Field(min_length=3, max_length=120)
    mensaje: str = Field(default="", max_length=1000)


class PlanEntrada(_Base):
    nombre: str = Field(min_length=2, max_length=60)
    precio: int = Field(ge=0)
    max_clientes: int | None = Field(default=None, ge=1)
    max_promociones: int | None = Field(default=None, ge=0)
    permite_destacar: bool = False
    descripcion: str = Field(default="", max_length=300)
    etiqueta: str = Field(default="", max_length=40)
    activo: bool = True


# ---------- Soporte ----------
class NuevaIncidencia(_Base):
    nombre: str = Field(min_length=2, max_length=160)
    correo: EmailStr
    asunto: str = Field(min_length=3, max_length=160)
    mensaje: str = Field(min_length=5, max_length=2000)


class MensajeEntrada(_Base):
    texto: str = Field(min_length=1, max_length=2000)
    interno: bool = False


class IncidenciaCambio(_Base):
    prioridad: str | None = Field(default=None, pattern="^(alta|media|baja)$")
    estado: str | None = Field(default=None, pattern="^(abierta|resuelta)$")


class ReporteSellos(_Base):
    """Reporte de un cliente: un negocio dejó de entregar sellos virtuales."""
    negocio_id: int
    ultimo_sello: date | None = None
    comentario: str = Field(min_length=5, max_length=1000)
