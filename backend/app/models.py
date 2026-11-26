"""Tablas de la base de datos (modelos de SQLAlchemy)."""
from datetime import date, datetime

from sqlalchemy import Boolean, Date, DateTime, ForeignKey, Integer, String, Text, UniqueConstraint
from sqlalchemy.orm import Mapped, mapped_column, relationship

from .database import Base


class Usuario(Base):
    __tablename__ = "usuarios"

    id: Mapped[int] = mapped_column(primary_key=True)
    nombre: Mapped[str] = mapped_column(String(120))
    correo: Mapped[str] = mapped_column(String(160), unique=True, index=True)
    clave_hash: Mapped[str] = mapped_column(String(200))
    rol: Mapped[str] = mapped_column(String(20))  # cliente | negocio | admin
    nacimiento: Mapped[date | None] = mapped_column(Date, nullable=True)
    avatar_url: Mapped[str | None] = mapped_column(String(400), nullable=True)
    activo: Mapped[bool] = mapped_column(Boolean, default=True)
    creado: Mapped[datetime] = mapped_column(DateTime, default=datetime.now)
    # Preferencias de notificaciones (perfil del cliente)
    notif_promociones: Mapped[bool] = mapped_column(Boolean, default=True)
    notif_recompensas: Mapped[bool] = mapped_column(Boolean, default=True)
    notif_vencer: Mapped[bool] = mapped_column(Boolean, default=False)

    sesiones: Mapped[list["Sesion"]] = relationship(back_populates="usuario", cascade="all, delete-orphan")
    tarjetas: Mapped[list["Tarjeta"]] = relationship(back_populates="cliente", cascade="all, delete-orphan")
    notificaciones: Mapped[list["Notificacion"]] = relationship(back_populates="usuario", cascade="all, delete-orphan")
    negocio: Mapped["Negocio | None"] = relationship(back_populates="propietario", uselist=False)


class Sesion(Base):
    """Sesión iniciada: el token que el navegador envía en cada petición."""
    __tablename__ = "sesiones"

    token: Mapped[str] = mapped_column(String(80), primary_key=True)
    usuario_id: Mapped[int] = mapped_column(ForeignKey("usuarios.id"))
    creada: Mapped[datetime] = mapped_column(DateTime, default=datetime.now)
    expira: Mapped[datetime] = mapped_column(DateTime)
    recordar: Mapped[bool] = mapped_column(Boolean, default=False)

    usuario: Mapped[Usuario] = relationship(back_populates="sesiones")


class Plan(Base):
    __tablename__ = "planes"

    id: Mapped[int] = mapped_column(primary_key=True)
    nombre: Mapped[str] = mapped_column(String(60), unique=True)
    precio: Mapped[int] = mapped_column(Integer, default=0)  # pesos colombianos al mes
    max_clientes: Mapped[int | None] = mapped_column(Integer, nullable=True)  # None = ilimitado
    max_promociones: Mapped[int | None] = mapped_column(Integer, nullable=True)
    permite_destacar: Mapped[bool] = mapped_column(Boolean, default=False)
    descripcion: Mapped[str] = mapped_column(String(300), default="")
    etiqueta: Mapped[str] = mapped_column(String(40), default="")
    activo: Mapped[bool] = mapped_column(Boolean, default=True)


class Negocio(Base):
    __tablename__ = "negocios"

    id: Mapped[int] = mapped_column(primary_key=True)
    propietario_id: Mapped[int] = mapped_column(ForeignKey("usuarios.id"))
    nombre: Mapped[str] = mapped_column(String(120))
    categoria: Mapped[str] = mapped_column(String(40))
    direccion: Mapped[str] = mapped_column(String(200), default="")
    telefono: Mapped[str] = mapped_column(String(40), default="")
    horario: Mapped[str] = mapped_column(String(120), default="")
    imagen_url: Mapped[str | None] = mapped_column(String(400), nullable=True)
    imagen_alt: Mapped[str] = mapped_column(String(200), default="")
    codigo: Mapped[str] = mapped_column(String(20), unique=True, index=True)
    codigo_actualizado: Mapped[datetime] = mapped_column(DateTime, default=datetime.now)
    estado: Mapped[str] = mapped_column(String(20), default="pendiente")  # pendiente | activo | suspendido | rechazado
    motivo_rechazo: Mapped[str | None] = mapped_column(Text, nullable=True)
    plan_id: Mapped[int] = mapped_column(ForeignKey("planes.id"))
    plan_solicitado_id: Mapped[int | None] = mapped_column(ForeignKey("planes.id"), nullable=True)
    plan_desde: Mapped[date] = mapped_column(Date, default=date.today)
    creado: Mapped[datetime] = mapped_column(DateTime, default=datetime.now)
    # Reglas del programa de fidelización
    meta_sellos: Mapped[int] = mapped_column(Integer, default=10)
    recompensa: Mapped[str] = mapped_column(String(120), default="Producto gratis")
    vigencia_dias: Mapped[int] = mapped_column(Integer, default=30)
    sellos_por_dia: Mapped[int] = mapped_column(Integer, default=1)
    sello_bienvenida: Mapped[bool] = mapped_column(Boolean, default=False)

    propietario: Mapped[Usuario] = relationship(back_populates="negocio")
    plan: Mapped[Plan] = relationship(foreign_keys=[plan_id])
    plan_solicitado: Mapped[Plan | None] = relationship(foreign_keys=[plan_solicitado_id])
    tarjetas: Mapped[list["Tarjeta"]] = relationship(back_populates="negocio", cascade="all, delete-orphan")
    promociones: Mapped[list["Promocion"]] = relationship(back_populates="negocio", cascade="all, delete-orphan")


class Tarjeta(Base):
    """Tarjeta de sellos de un cliente en un negocio."""
    __tablename__ = "tarjetas"
    __table_args__ = (UniqueConstraint("cliente_id", "negocio_id"),)

    id: Mapped[int] = mapped_column(primary_key=True)
    cliente_id: Mapped[int] = mapped_column(ForeignKey("usuarios.id"))
    negocio_id: Mapped[int] = mapped_column(ForeignKey("negocios.id"))
    sellos: Mapped[int] = mapped_column(Integer, default=0)
    creada: Mapped[datetime] = mapped_column(DateTime, default=datetime.now)

    cliente: Mapped[Usuario] = relationship(back_populates="tarjetas")
    negocio: Mapped[Negocio] = relationship(back_populates="tarjetas")
    registros: Mapped[list["Sello"]] = relationship(back_populates="tarjeta", cascade="all, delete-orphan")
    recompensas: Mapped[list["Recompensa"]] = relationship(back_populates="tarjeta", cascade="all, delete-orphan")


class Sello(Base):
    """Cada sello registrado (sirve para el historial y las estadísticas)."""
    __tablename__ = "sellos"

    id: Mapped[int] = mapped_column(primary_key=True)
    tarjeta_id: Mapped[int] = mapped_column(ForeignKey("tarjetas.id"))
    fecha: Mapped[datetime] = mapped_column(DateTime, default=datetime.now, index=True)
    numero: Mapped[int] = mapped_column(Integer)  # «sello 7 de 10»
    meta: Mapped[int] = mapped_column(Integer)
    bienvenida: Mapped[bool] = mapped_column(Boolean, default=False)

    tarjeta: Mapped[Tarjeta] = relationship(back_populates="registros")


class Recompensa(Base):
    """Recompensa ganada al completar una tarjeta; también guarda el canje."""
    __tablename__ = "recompensas"

    id: Mapped[int] = mapped_column(primary_key=True)
    tarjeta_id: Mapped[int] = mapped_column(ForeignKey("tarjetas.id"))
    descripcion: Mapped[str] = mapped_column(String(120))
    meta: Mapped[int] = mapped_column(Integer)
    ganada: Mapped[datetime] = mapped_column(DateTime, default=datetime.now)
    vence: Mapped[date] = mapped_column(Date)
    estado: Mapped[str] = mapped_column(String(20), default="disponible")  # disponible | solicitada | canjeada | vencida
    codigo_canje: Mapped[str | None] = mapped_column(String(20), nullable=True, index=True)
    solicitada: Mapped[datetime | None] = mapped_column(DateTime, nullable=True)
    entregada: Mapped[datetime | None] = mapped_column(DateTime, nullable=True)

    tarjeta: Mapped[Tarjeta] = relationship(back_populates="recompensas")


class Promocion(Base):
    __tablename__ = "promociones"

    id: Mapped[int] = mapped_column(primary_key=True)
    negocio_id: Mapped[int] = mapped_column(ForeignKey("negocios.id"))
    titulo: Mapped[str] = mapped_column(String(60))
    descripcion: Mapped[str] = mapped_column(Text, default="")
    inicio: Mapped[date] = mapped_column(Date)
    fin: Mapped[date] = mapped_column(Date)
    imagen_url: Mapped[str | None] = mapped_column(String(400), nullable=True)
    imagen_alt: Mapped[str] = mapped_column(String(200), default="")
    destacada: Mapped[bool] = mapped_column(Boolean, default=False)
    vistas: Mapped[int] = mapped_column(Integer, default=0)
    creada: Mapped[datetime] = mapped_column(DateTime, default=datetime.now)

    negocio: Mapped[Negocio] = relationship(back_populates="promociones")


class Notificacion(Base):
    __tablename__ = "notificaciones"

    id: Mapped[int] = mapped_column(primary_key=True)
    usuario_id: Mapped[int] = mapped_column(ForeignKey("usuarios.id"))
    tipo: Mapped[str] = mapped_column(String(20))  # promocion | recompensa | sello
    titulo: Mapped[str] = mapped_column(String(200))
    detalle: Mapped[str] = mapped_column(String(200), default="")
    enlace: Mapped[str] = mapped_column(String(200), default="")
    leida: Mapped[bool] = mapped_column(Boolean, default=False)
    fecha: Mapped[datetime] = mapped_column(DateTime, default=datetime.now)

    usuario: Mapped[Usuario] = relationship(back_populates="notificaciones")


class Incidencia(Base):
    """Mensajes de soporte que llegan desde el Centro de ayuda."""
    __tablename__ = "incidencias"

    id: Mapped[int] = mapped_column(primary_key=True)
    usuario_id: Mapped[int | None] = mapped_column(ForeignKey("usuarios.id"), nullable=True)
    negocio_id: Mapped[int | None] = mapped_column(ForeignKey("negocios.id"), nullable=True)
    reporto: Mapped[str] = mapped_column(String(160))
    correo: Mapped[str] = mapped_column(String(160), default="")
    asunto: Mapped[str] = mapped_column(String(160))
    prioridad: Mapped[str] = mapped_column(String(10), default="media")  # alta | media | baja
    estado: Mapped[str] = mapped_column(String(20), default="abierta")  # abierta | resuelta
    asignada_a: Mapped[str] = mapped_column(String(120), default="")
    canal: Mapped[str] = mapped_column(String(60), default="Formulario de ayuda")
    creada: Mapped[datetime] = mapped_column(DateTime, default=datetime.now)
    resuelta: Mapped[datetime | None] = mapped_column(DateTime, nullable=True)

    negocio: Mapped[Negocio | None] = relationship()
    mensajes: Mapped[list["MensajeIncidencia"]] = relationship(
        back_populates="incidencia", cascade="all, delete-orphan", order_by="MensajeIncidencia.fecha"
    )


class MensajeIncidencia(Base):
    __tablename__ = "mensajes_incidencia"

    id: Mapped[int] = mapped_column(primary_key=True)
    incidencia_id: Mapped[int] = mapped_column(ForeignKey("incidencias.id"))
    autor: Mapped[str] = mapped_column(String(120))
    es_equipo: Mapped[bool] = mapped_column(Boolean, default=False)  # respuesta del equipo SelloYa
    interno: Mapped[bool] = mapped_column(Boolean, default=False)  # nota interna (no la ve el usuario)
    texto: Mapped[str] = mapped_column(Text)
    fecha: Mapped[datetime] = mapped_column(DateTime, default=datetime.now)

    incidencia: Mapped[Incidencia] = relationship(back_populates="mensajes")
