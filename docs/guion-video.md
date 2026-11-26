# Guion del video (máximo 5 minutos)

**Antes de grabar:** borra `backend/selloya.db` para empezar con los datos de ejemplo, inicia el backend (`uvicorn app.main:app --reload`) y ten abiertos:

1. La terminal del backend, visible.
2. El navegador en http://127.0.0.1:8000 con DevTools (F12) en la pestaña **Red / Network**, filtro **Fetch/XHR**.
3. DB Browser for SQLite (o la extensión SQLite Viewer de VS Code) con `backend/selloya.db`.
4. GitHub con el repositorio abierto.

| Tiempo | Qué mostrar | Qué decir (idea) |
|---|---|---|
| 0:00 – 0:20 | Página de inicio | Qué es SelloYa y las tecnologías: HTML/CSS/JS, API REST en Python con FastAPI y SQLite. |
| 0:20 – 1:10 | GitHub: pestaña **Branches** e **Insights › Network**; un Pull Request ya fusionado | **Control de versiones:** `main` estable, `develop` de integración y ramas `feature/*`. Cada funcionalidad entra por Pull Request. Mostrar `git log --oneline --graph --all`. |
| 1:10 – 1:40 | http://127.0.0.1:8000/docs | **Backend:** endpoints agrupados por módulo. Probar `GET /api/planes` con «Try it out». |
| 1:40 – 2:30 | Iniciar sesión como **Laura** (cliente). Mostrar Network: `POST /api/auth/login` con su respuesta (token) y luego `GET /api/auth/yo` con el encabezado `Authorization: Bearer …` | **Sesiones:** el servidor crea el token y lo guarda en la tabla `sesiones`; el navegador lo envía en cada llamada. Mostrar la fila nueva en la tabla `sesiones`. |
| 2:30 – 3:20 | Registrar sello con `CAFE-4812` (error y sugerencia) y luego con la sugerencia. Mostrar en Network `POST /api/cliente/sellos` → 404 y luego 201, y en la terminal las líneas `[API]` | **Comunicación frontend ↔ backend:** solicitud, respuesta JSON y código de estado. Mostrar en la BD la fila nueva en `sellos` y el contador en `tarjetas`. |
| 3:20 – 4:10 | Entrar como **Café La Esquina**: crear una promoción con fecha futura, editarla y eliminarla; confirmar la entrega del canje de Marta R. | **CRUD:** cada acción llama a `POST`, `PUT` y `DELETE` en `/api/negocio/promociones`. Mostrar la tabla `promociones` antes y después. |
| 4:10 – 4:45 | Entrar como **administradora** (`v.ruiz@selloya.co`): aprobar «Panadería La Espiga», crear y borrar un plan, responder la incidencia | **Panel de administración:** aprobar cambia `estado` a `activo` en la tabla `negocios` (mostrarlo). |
| 4:45 – 5:00 | Vista celular (DevTools › modo dispositivo) y **Cerrar sesión** | Diseño responsive y cierre de sesión: el token se borra de la tabla `sesiones`. |

**Consejo:** graben cada parte por separado y únanlas. Si se pasan de 5 minutos, recorten la parte de `/docs`.
