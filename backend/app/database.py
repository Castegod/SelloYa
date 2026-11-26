"""Conexión a la base de datos SQLite con SQLAlchemy."""
from pathlib import Path

from sqlalchemy import create_engine
from sqlalchemy.orm import DeclarativeBase, sessionmaker

# El archivo selloya.db queda dentro de la carpeta backend/
RUTA_BD = Path(__file__).resolve().parent.parent / "selloya.db"
URL_BD = f"sqlite:///{RUTA_BD}"

engine = create_engine(URL_BD, connect_args={"check_same_thread": False})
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
