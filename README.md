# SelloYa — tarjetas de sellos digitales para negocios de barrio

SelloYa reemplaza la tarjeta de sellos de cartón. El cliente suma sellos escaneando el código del negocio y canjea recompensas desde el celular. El negocio administra su programa de fidelización y el equipo de SelloYa aprueba negocios, planes y soporte.

- **Frontend:** HTML, CSS y JavaScript sin librerías (diseño responsive para escritorio y celular).
- **Backend:** API REST en **Python con FastAPI**.
- **Base de datos:** **SQLite** con SQLAlchemy (archivo `backend/selloya.db`, se crea solo).
- **Diseño:** [prototipo en Figma](https://www.figma.com/design/YXXG1wEH96ylzkvK21Jpvm/SelloYA.fig).

## Estructura del repositorio

```
SelloYa/
├── backend/                 API REST (Python)
│   ├── app/
│   │   ├── main.py          Punto de entrada: crea la app, CORS, registra rutas y sirve el frontend
│   │   ├── database.py      Conexión a SQLite
│   │   ├── models.py        Tablas (usuarios, sesiones, negocios, tarjetas, sellos, recompensas…)
│   │   ├── schemas.py       Validación de los datos que llegan (Pydantic)
│   │   ├── seguridad.py     Contraseñas cifradas y sesiones con token
│   │   ├── seed.py          Datos de ejemplo
│   │   └── routers/         Endpoints por módulo: auth, cliente, negocio, admin, público
│   └── requirements.txt
├── frontend/                Sitio web
│   ├── index.html, ayuda.html
│   ├── acceso/              Inicio de sesión, registro, recuperar contraseña
│   ├── cliente/             Portal del cliente
│   ├── negocio/             Portal del negocio
│   ├── admin/               Panel de administración
│   ├── js/api.js            Conexión con el API (fetch, sesión, protección de páginas)
│   ├── js/vistas-*.js       Lógica de cada página (lee y envía datos al API)
│   ├── app.js               Interacciones de la interfaz y ajustes de accesibilidad
│   └── styles.css
└── docs/                    Prototipo, flujo de ramas y guion del video
```

## Cómo ejecutarlo

Necesitas **Python 3.10 o más reciente**.

```bash
cd backend
python -m venv venv
# Windows:
venv\Scripts\activate
# macOS / Linux:
source venv/bin/activate

pip install -r requirements.txt
uvicorn app.main:app --reload
```

Después abre:

| Dirección | Qué es |
|---|---|
| http://127.0.0.1:8000 | El sitio completo (FastAPI también sirve el frontend) |
| http://127.0.0.1:8000/docs | Documentación interactiva del API (Swagger): permite probar cada endpoint |

La primera vez se crea `backend/selloya.db` con datos de ejemplo. Para **reiniciar la base de datos**, detén el servidor, borra `backend/selloya.db` y vuelve a iniciarlo (o ejecuta `python -m app.seed` desde `backend/`).

> Si prefieres abrir el frontend con Live Server (puerto 5500), deja el backend encendido: el frontend llama automáticamente a `http://127.0.0.1:8000`.

## Cuentas de prueba

Todas usan la contraseña **`contrasena1`**.

| Rol | Correo | Entrar por |
|---|---|---|
| Cliente | laura.gomez@correo.com | Iniciar sesión › Soy cliente |
| Negocio (Café La Esquina, plan Gratuito) | hola@cafelaesquina.co | Iniciar sesión › Tengo un negocio |
| Negocio (Panadería El Trigal, plan Negocio) | hola@eltrigal.co | Iniciar sesión › Tengo un negocio |
| Administradora | v.ruiz@selloya.co | Acceso para administradores (el código de verificación debe tener 6 dígitos, por ejemplo 482913) |

Códigos de negocio para registrar sellos: `CAFE-4821`, `PANT-1180`, `PELU-0602`. El formulario trae `CAFE-4812` (con un error a propósito) para mostrar la validación y la sugerencia «¿Quisiste decir…?».

## Manejo de sesiones

1. `POST /api/auth/login` verifica el correo y la contraseña (cifrada con PBKDF2-SHA256) y crea una fila en la tabla **`sesiones`** con un token aleatorio y su fecha de vencimiento (8 horas, o 30 días con «Recordarme»).
2. El navegador guarda el token (`sessionStorage`, o `localStorage` con «Recordarme») y lo envía en cada petición: `Authorization: Bearer <token>`.
3. Cada endpoint protegido valida el token y el **rol** (cliente, negocio o admin). Si no hay sesión, responde 401 y el frontend lleva a la página de inicio de sesión; si el rol no corresponde, responde 403.
4. `POST /api/auth/logout` borra la fila de la sesión: el token deja de servir.

Además, un negocio no puede entrar hasta que un administrador lo apruebe, y uno suspendido pierde el acceso.

## Reportes de sellos

Desde **Mis tarjetas › Reportar sellos** (o desde el botón «Reportar sellos» en el detalle de una tarjeta) el cliente puede avisar de que un negocio dejó de entregar sellos virtuales. El formulario permite elegir el negocio, la fecha del último sello y escribir un comentario.

El API guarda el aviso como una incidencia con canal «Reporte de sellos» y prioridad alta, que aparece en **Panel de administración › Soporte** para su revisión. Solo se permite un reporte abierto por cliente y negocio; al resolverlo desde el panel, el cliente ve el cambio en **Mis reportes**.

## CRUD por módulo

| Módulo | Crear | Leer | Actualizar | Eliminar |
|---|---|---|---|---|
| Usuarios (cliente) | Crear cuenta | Mi perfil | Datos, contraseña, notificaciones | Eliminar mi cuenta |
| Promociones (negocio) | Nueva promoción (con imagen) | Lista y detalle | Editar | Eliminar |
| Reglas del programa (negocio) | — | Ver reglas | Meta, recompensa, vigencia, límite diario | — |
| Negocios (admin) | Registro de negocio | Lista con filtros y detalle | Editar, aprobar, rechazar, suspender, reactivar, activar plan | Eliminar |
| Planes (admin) | Nuevo plan | Lista con número de negocios | Editar | Eliminar (si nadie lo usa) |
| Incidencias (admin) | Formulario del Centro de ayuda | Lista y conversación | Responder, nota interna, prioridad, resolver o reabrir | Endpoint `DELETE` |
| Sellos, recompensas y canjes | Registrar sello, solicitar canje | Tarjetas, historial | Confirmar entrega (la tarjeta vuelve a 0) | Cancelar canje |

## Endpoints principales

La lista completa está en **/docs**. Resumen:

| Método | Ruta | Para qué |
|---|---|---|
| POST | `/api/auth/registro` · `/api/auth/registro-negocio` | Crear cuenta de cliente o solicitud de negocio |
| POST | `/api/auth/login` · `/api/auth/logout` | Iniciar y cerrar sesión |
| GET | `/api/auth/yo` | Usuario actual y contadores del menú |
| GET | `/api/cliente/tarjetas` · `/api/cliente/tarjetas/{id}` | Tarjetas de sellos |
| POST | `/api/cliente/sellos` | Registrar un sello con el código del negocio |
| GET / POST / DELETE | `/api/cliente/recompensas` · `/recompensas/{id}/canje` · `/canjes/{id}` | Recompensas y canjes |
| GET / POST | `/api/cliente/promociones` · `/notificaciones` · `/historial` · `/perfil` | Resto del portal del cliente |
| GET / POST | `/api/cliente/reportes-sellos` | Reportar que un negocio dejó de entregar sellos virtuales y consultar mis reportes |
| GET | `/api/negocio/resumen` · `/api/negocio/estadisticas` | Indicadores del negocio |
| GET / PUT | `/api/negocio/reglas` · `/api/negocio/perfil` | Reglas y perfil |
| GET / POST / PUT / DELETE | `/api/negocio/promociones` | CRUD de promociones |
| POST | `/api/negocio/imagenes` | Subir imagen (JPG o PNG, máx. 2 MB) |
| GET / POST | `/api/negocio/canjes` · `/canjes/{id}/entrega` | Canjes pendientes y entrega |
| GET / POST | `/api/negocio/codigo` · `/codigo/regenerar` | Código del QR |
| GET / POST / DELETE | `/api/negocio/plan` | Plan actual y solicitud de cambio |
| GET | `/api/admin/indicadores` | Indicadores de la plataforma |
| GET / PUT / DELETE | `/api/admin/negocios/{id}` (+ `/aprobar`, `/rechazar`, `/suspender`, `/reactivar`, `/activar-plan`) | Gestión de negocios |
| GET / POST / PUT / DELETE | `/api/admin/planes` | CRUD de planes |
| GET / POST / PATCH / DELETE | `/api/admin/incidencias` | Soporte |
| GET / POST | `/api/planes` · `/api/incidencias` | Públicos |

## Cómo ver la comunicación frontend ↔ backend

- **Terminal del backend:** cada llamada aparece como `[API] POST /api/cliente/sellos -> 201 (12 ms)`.
- **Navegador:** en DevTools (F12) › pestaña **Red / Network** (filtro Fetch/XHR) se ven la solicitud, la respuesta JSON y el código de estado. En la pestaña **Consola**, `js/api.js` registra cada llamada con sus datos.
- **Base de datos:** abre `backend/selloya.db` con [DB Browser for SQLite](https://sqlitebrowser.org/) o con la extensión «SQLite Viewer» de VS Code para ver las tablas `usuarios`, `sesiones`, `sellos`, `promociones`, etc.

## Accesibilidad

- Navegación con teclado, enlace «Saltar al contenido», textos alternativos y etiquetas en todos los campos.
- Mensajes de error y de confirmación con `role="alert"` / `role="status"` para lectores de pantalla.
- Ajustes en **Mi perfil › Accesibilidad**: texto más grande, alto contraste y reducir animaciones.
- Revisado con axe-core en escritorio y en celular sin errores. Para la evaluación con **WAVE** usa la [extensión de WAVE](https://wave.webaim.org/extension/) en Chrome o Firefox con la sesión iniciada: la página web de WAVE no puede abrir `localhost` ni las páginas que piden inicio de sesión.

## Control de versiones

El flujo de ramas (Git Flow simplificado con `main`, `develop` y ramas `feature/*`) está en [`docs/control-de-versiones.md`](docs/control-de-versiones.md).
