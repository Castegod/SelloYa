"""SelloYa API — punto de entrada de FastAPI.

Ejecutar desde la carpeta backend/:
    uvicorn app.main:app --reload
Luego abrir:
    http://127.0.0.1:8000          -> el sitio (frontend)
    http://127.0.0.1:8000/docs     -> documentación interactiva del API (Swagger)
"""
import time
from contextlib import asynccontextmanager
from pathlib import Path

from fastapi import FastAPI, Request
from fastapi.exceptions import RequestValidationError
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from fastapi.staticfiles import StaticFiles

from .database import Base, SesionLocal, engine
from .models import Usuario
from .routers import admin, auth, cliente, negocio, publico
from .seed import cargar_datos_iniciales

RAIZ = Path(__file__).resolve().parents[2]
CARPETA_FRONTEND = RAIZ / "frontend"
CARPETA_SUBIDAS = RAIZ / "backend" / "uploads"

@asynccontextmanager
async def al_iniciar(app: FastAPI):
    """Crea las tablas y, si la base está vacía, carga los datos de ejemplo."""
    Base.metadata.create_all(engine)
    with SesionLocal() as bd:
        if bd.query(Usuario).count() == 0:
            cargar_datos_iniciales(bd)
            print("[BD] Base de datos creada con datos de ejemplo.")
    yield


app = FastAPI(
    lifespan=al_iniciar,
    title="SelloYa API",
    description="API REST de SelloYa: tarjetas de sellos digitales para negocios de barrio.",
    version="1.0.0",
)

# Permite llamar al API desde otro puerto (por ejemplo Live Server en el 5500)
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.middleware("http")
async def registrar_peticiones(request: Request, call_next):
    """Muestra en la terminal cada llamada al API (útil para el video)."""
    inicio = time.perf_counter()
    respuesta = await call_next(request)
    if request.url.path.startswith("/api"):
        ms = (time.perf_counter() - inicio) * 1000
        print(f"[API] {request.method:6} {request.url.path} -> {respuesta.status_code} ({ms:.0f} ms)")
    respuesta.headers["X-Tiempo-Respuesta"] = f"{(time.perf_counter() - inicio) * 1000:.0f}ms"
    return respuesta


TRADUCCIONES = {
    "missing": "es obligatorio",
    "string_too_short": "es muy corto",
    "string_too_long": "es muy largo",
    "value_error": "no es válido",
    "greater_than_equal": "es muy bajo",
    "less_than_equal": "es muy alto",
    "int_parsing": "debe ser un número",
    "date_from_datetime_parsing": "no es una fecha válida",
    "date_parsing": "no es una fecha válida",
    "string_pattern_mismatch": "no es válido",
}
CAMPOS = {"correo": "El correo", "clave": "La contraseña", "nombre": "El nombre", "titulo": "El título",
          "negocio": "El nombre del negocio", "codigo": "El código", "inicio": "La fecha de inicio",
          "fin": "La fecha de fin", "meta_sellos": "Los sellos necesarios", "recompensa": "La recompensa",
          "asunto": "El asunto", "mensaje": "El mensaje", "precio": "El precio", "nueva": "La nueva contraseña"}


@app.exception_handler(RequestValidationError)
async def errores_de_validacion(request: Request, exc: RequestValidationError):
    """Convierte los errores de validación en un mensaje claro en español."""
    error = exc.errors()[0]
    campo = str(error["loc"][-1])
    if error["type"] == "value_error" and "email" in str(error.get("msg", "")).lower():
        texto = "El correo no tiene un formato válido."
    elif error["type"] == "value_error":
        texto = str(error.get("msg", "")).replace("Value error, ", "")
    else:
        texto = f"{CAMPOS.get(campo, 'El campo ' + campo)} {TRADUCCIONES.get(error['type'], 'no es válido')}."
    return JSONResponse(status_code=422, content={"detail": texto, "campo": campo})


for modulo in (publico, auth, cliente, negocio, admin):
    app.include_router(modulo.router)

CARPETA_SUBIDAS.mkdir(exist_ok=True)
app.mount("/uploads", StaticFiles(directory=CARPETA_SUBIDAS), name="uploads")
# El frontend se sirve en la raíz: http://127.0.0.1:8000/
app.mount("/", StaticFiles(directory=CARPETA_FRONTEND, html=True), name="frontend")
