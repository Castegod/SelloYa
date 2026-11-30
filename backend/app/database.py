"""Conexión a la base de datos: PostgreSQL en producción, SQLite en desarrollo."""
import os
from pathlib import Path

from sqlalchemy import create_engine
from sqlalchemy.orm import DeclarativeBase, sessionmaker

# En local se mantiene el archivo selloya.db dentro de backend/.
RUTA_BD = Path(__file__).resolve().parent.parent / "selloya.db"
URL_LOCAL = f"sqlite:///{RUTA_BD}"


def url_sqlalchemy(url: str) -> str:
    """Render entrega postgres://; SQLAlchemy 2 necesita postgresql+psycopg://."""
    return "postgresql+psycopg://" + url[len("postgres://"):] if url.startswith("postgres://") else url


URL_CONFIGURADA = os.getenv("DATABASE_URL", "").strip()
URL_BD = url_sqlalchemy(URL_CONFIGURADA) if URL_CONFIGURADA else URL_LOCAL

# pool_pre_ping evita conexiones muertas tras reinicios de la BD administrada.
OPCIONES = {"pool_pre_ping": True}
if URL_BD.startswith("sqlite:"):
    OPCIONES["connect_args"] = {"check_same_thread": False}

engine = create_engine(URL_BD, **OPCIONES)
SesionLocal = sessionmaker(bind=engine, autoflush=False, expire_on_commit=False)


class Base(DeclarativeBase):
    pass


def obtener_bd():
    """Dependencia de FastAPI: abre una sesión de BD por petición y la cierra al final."""
    bd = SesionLocal()
    try:
        yield bd
    finally:
        bd.close()
