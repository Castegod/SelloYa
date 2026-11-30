# Guion del video de presentación (máximo 5 minutos)

El video **debe** contener estas cinco evidencias:

1. **Control de versiones:** ramas, merges e historial de commits.
2. **Comunicación Frontend ↔ Backend:** cómo el navegador llama al API y recibe la respuesta.
3. **Ejecución visible de llamadas al API:** solicitudes, respuestas y flujo (DevTools, terminal y `/docs`).
4. **Almacenamiento de datos en la Base de Datos:** tablas y cambios reales.
5. **Navegación del sitio:** páginas públicas y portales por rol.

## Antes de grabar

Tendrás abiertas estas cuatro ventanas:

1. Terminal con el backend encendido (`uvicorn app.main:app --reload` desde `backend/`), de forma que se vean las líneas `[API]`.
2. Navegador en `http://127.0.0.1:8000` con **DevTools (F12) › Network**, filtro **Fetch/XHR**.
3. DB Browser for SQLite (o la extensión SQLite Viewer de VS Code) con `backend/selloya.db`.
4. GitHub en `https://github.com/Castegod/SelloYa`.

Al final muestra también la versión pública: `https://selloya-castegod.onrender.com`.

> Si grabas solo desde Render no verás la terminal ni el archivo SQLite; por eso conviene grabar las pruebas en local y dedicar el último plano a la URL desplegada.

## Cuentas y códigos

| Rol | Correo | Código / dato |
|---|---|---|
| Cliente | `laura.gomez@correo.com` | Contraseña `contrasena1` |
| Negocio | `hola@cafelaesquina.co` | Contraseña `contrasena1` |
| Administradora | `v.ruiz@selloya.co` | Contraseña `contrasena1`, código `482913` |

Códigos de sello: `CAFE-4821`, `PANT-1180`, `PELU-0602`. El formulario trae `CAFE-4812` (error a propósito) para mostrar la sugerencia «¿Quisiste decir…?».

## Guion

| Tiempo | Tema obligatorio | Qué mostrar en pantalla | Qué decir (idea) |
|---|---|---|---|
| 0:00–0:20 | Intro | Diapositiva 1 y la URL pública | «SelloYa reemplaza la tarjeta de cartón por una tarjeta digital con QR. Está terminada y desplegada». |
| 0:20–0:55 | **1. Control de versiones** | GitHub › **Branches** e **Insights › Network**; luego terminal con `git log --oneline --graph --all` | «`main` quedó estable. Creamos `fix/correcciones` y `feature/nuevas-funcionalidades`, las pusheamos y las integramos en `main` con merge. Cada commit es verificable: `62a6358`, `4296ab1`, `8e38505`, `104eec6` y `345ada9`». |
| 0:55–1:35 | **5. Navegación del sitio** + **2. Frontend ↔ Backend** | Inicio → registrar cuenta de prueba → iniciar sesión como Laura → menú lateral. En DevTools, `POST /api/auth/registro` y `GET /api/auth/yo` | «La web tiene áreas pública, cliente, negocio y administración. Todo pasa por `js/api.js`: el navegador envía `fetch` con `Authorization: Bearer <token>` y el API devuelve JSON. Sin token hay 401 y te lleva al login; con rol incorrecto hay 403». |
| 1:35–2:20 | **3. Llamadas al API visibles** | Registrar sello con `CAFE-4812` (404 + sugerencia) y con `CAFE-4821` (201). Mostrar Network, la terminal y `/docs` | «Aquí se ve la solicitud, la respuesta y el código de estado. El terminal imprime `[API] POST /api/cliente/sellos -> 201`. Con `/docs` cualquier endpoint se prueba desde el navegador». |
| 2:20–3:00 | **4. Base de datos** | DB Browser: abrir `sesiones` (fila del login) y `sellos` (fila nueva). Después mostrar el panel de Render con `selloya-db` | «En local usamos SQLite: el archivo se crea solo y aquí está la fila nueva. En producción Render inyecta `DATABASE_URL` y usamos PostgreSQL. Comprobamos la persistencia: creé un reporte, hice redeploy y el dato seguía ahí». |
| 3:00–3:45 | Flujo completo (reportes) | Cliente › **Reportar sellos**; luego admin › **Soporte**, responder y resolver; volver a **Mis reportes** | «La nueva funcionalidad: el cliente avisa si un negocio dejó de entregar sellos; se crea una incidencia de prioridad alta, el admin la resuelve y el cliente ve el cambio. No se permiten reportes duplicados: devuelve 409». |
| 3:45–4:25 | Negocio | Código QR, crear/editar/eliminar una promoción y confirmar un canje | «El negocio gestiona su programa: QR, reglas, promociones con imagen y entrega de recompensas. Cada acción es un `POST`, `PUT` o `DELETE` real». |
| 4:25–4:50 | Admin | Aprobar «Panadería La Espiga», crear y borrar un plan | «El panel aprueba negocios y gestiona planes; el cambio de estado se ve en la tabla `negocios`». |
| 4:50–5:00 | Cierre | Diapositiva 9 con la URL pública y la vista móvil | «Sitio responsive, accesibilidad AA y API documentada. La versión pública está en `selloya-castegod.onrender.com`». |

## Checklist de evidencias

- [ ] GitHub con las dos ramas y el merge en `main`.
- [ ] DevTools mostrando `Authorization: Bearer …` en una petición.
- [ ] Un `201` y un `404` visibles en Network.
- [ ] Línea `[API] … -> 201` en la terminal.
- [ ] Fila nueva en `sesiones` y en `sellos` dentro de la BD.
- [ ] Navegación por los cuatro portales y el bloqueo por rol.
- [ ] URL pública funcionando al final.

## Después de grabar

- Borra la cuenta de prueba, el reporte y la promoción que creaste.
- Si grabaste en local, puedes detener el servidor, borrar `backend/selloya.db` y volver a iniciarlo para recuperar los datos semilla.
- Si creaste datos en la versión pública, elimínalos desde el panel o desde **Mi perfil › Eliminar mi cuenta**.
- Si te pasas de 5 minutos, recorta primero la parte de `/docs` y luego el registro; no recortes las cinco evidencias obligatorias.

La presentación en PowerPoint está en `docs/SelloYa_Presentacion.pptx` y sus notas del ponente contienen estas mismas indicaciones diapositiva por diapositiva.
