# Control de versiones de SelloYa

Usamos un **Git Flow simplificado** con tres tipos de ramas:

| Rama | Para qué sirve | Quién escribe en ella |
|---|---|---|
| `main` | Versión estable que se entrega. Solo recibe cambios desde `develop` por Pull Request. | Nadie directamente |
| `develop` | Integración: aquí se juntan las funcionalidades terminadas. | Pull Requests desde `feature/*` |
| `feature/<nombre>` | Una rama por funcionalidad (frontend, backend, integración…). Sale de `develop` y vuelve a `develop`. | Cada integrante |

```
main     ●──────────────────────────────────────────●  v1.0
          \                                        /
develop    ●────────●──────────●──────────●───────●
            \      /  \       /  \       /
feature/      ●───●    ●─────●    ●─────●
            estructura  backend-api  integracion-frontend
```

Reglas del equipo:

- Nadie hace `push` directo a `main` ni a `develop`: todo entra por **Pull Request** con revisión de otro integrante.
- Los mensajes de commit dicen qué cambió, en presente: `Agrega CRUD de promociones`, `Conecta el inicio de sesión con el API`.
- Antes de crear una rama nueva se actualiza `develop` (`git pull`).

---

## Pasos para dejar el repositorio con esta estructura

Estos comandos se ejecutan una sola vez para pasar del repositorio actual (solo frontend, rama `main`) a la versión con backend. Úsalos en **Git Bash** (viene con Git para Windows; en VS Code: Terminal › nueva terminal › Git Bash). En PowerShell algunos comandos como `cp -r` o `rm -f` no funcionan igual.

Antes de empezar, descomprime la carpeta entregada (`SelloYa-entrega`) en otra ubicación, por ejemplo `C:\SelloYa-entrega`. En los comandos se escribe `../SelloYa-entrega`: cámbialo por la ruta real.

### 0. Clonar el repositorio y crear `develop`

```bash
git clone https://github.com/Castegod/SelloYa.git
cd SelloYa
git checkout -b develop
git push -u origin develop
```

### 1. Rama `feature/estructura-proyecto`: separar frontend y documentos

```bash
git checkout -b feature/estructura-proyecto
git mv SelloYA frontend
git rm index.html styles.css
git rm -r -f frontend/respaldo
mkdir docs
git mv frontend/SelloYa_Prototipo_Final.docx docs/
git mv frontend/SelloYa_Prototipo_Final.pdf docs/
cp ../SelloYa-entrega/.gitignore .
git add .
git commit -m "Organiza el proyecto en carpetas frontend y docs"
git push -u origin feature/estructura-proyecto
```

En GitHub: **Pull requests › New pull request**, base `develop` ← compare `feature/estructura-proyecto`. Otro integrante lo revisa y hace **Merge**.

### 2. Rama `feature/backend-api`: API REST en Python

```bash
git checkout develop
git pull
git checkout -b feature/backend-api
cp -r ../SelloYa-entrega/backend .
rm -f backend/selloya.db
git add backend/app/database.py backend/app/models.py backend/requirements.txt backend/app/__init__.py
git commit -m "Agrega modelos y conexión a la base de datos SQLite"
git add backend/app/seguridad.py backend/app/schemas.py backend/app/utilidades.py backend/app/routers/__init__.py backend/app/routers/auth.py
git commit -m "Agrega registro, inicio de sesión y manejo de sesiones con token"
git add backend/app/routers/cliente.py
git commit -m "Agrega endpoints del portal del cliente"
git add backend/app/routers/negocio.py
git commit -m "Agrega endpoints del negocio con CRUD de promociones"
git add backend/app/routers/admin.py backend/app/routers/publico.py
git commit -m "Agrega panel de administración y soporte"
git add backend
git commit -m "Agrega datos de ejemplo y punto de entrada del API"
git push -u origin feature/backend-api
```

Pull Request: `develop` ← `feature/backend-api`, revisión y Merge.

### 3. Rama `feature/integracion-frontend`: conectar las vistas con el API

```bash
git checkout develop
git pull
git checkout -b feature/integracion-frontend
cp -r ../SelloYa-entrega/frontend/js frontend/
git add frontend/js/api.js
git commit -m "Agrega cliente del API con manejo de sesión en el navegador"
cp -r ../SelloYa-entrega/frontend/. frontend/
git add frontend/acceso frontend/index.html frontend/ayuda.html frontend/js/vistas-acceso.js
git commit -m "Conecta inicio de sesión, registro y soporte con el API"
git add frontend/cliente frontend/js/vistas-cliente.js
git commit -m "Conecta el portal del cliente con el API"
git add frontend/negocio frontend/js/vistas-negocio.js
git commit -m "Conecta el portal del negocio con el API"
git add frontend/admin frontend/js/vistas-admin.js
git commit -m "Conecta el panel de administración con el API"
git add frontend
git commit -m "Ajusta estilos y accesibilidad para WAVE"
cp ../SelloYa-entrega/README.md .
cp ../SelloYa-entrega/docs/*.md docs/
git add README.md docs
git commit -m "Documenta instalación, API y flujo de ramas"
git push -u origin feature/integracion-frontend
```

Pull Request: `develop` ← `feature/integracion-frontend`, revisión y Merge.

### 4. Publicar la versión en `main`

Pull Request: `main` ← `develop`, con el título «Entrega: SelloYa v1.0». Después del Merge:

```bash
git checkout main
git pull
git tag -a v1.0 -m "Entrega con backend, CRUD y sesiones"
git push origin v1.0
```

### Resultado

```bash
git branch -a
# develop, main, feature/estructura-proyecto, feature/backend-api, feature/integracion-frontend
git log --oneline --graph --all
```

No borren las ramas `feature/*` después del Merge: el criterio pide ver **al menos 3 ramas** en GitHub. En **Insights › Network** o en la pestaña **Branches** se ve el historial completo.

> Lo ideal es que cada integrante haga los commits de la parte que explicará en el video (por ejemplo, uno el backend y otro la integración), cada uno desde su propia cuenta de GitHub.
