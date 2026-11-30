/* =====================================================
   SelloYa — conexión con el API REST (backend en Python / FastAPI)
   1. Dirección del API y sesión (token)
   2. Función api(): todas las llamadas fetch pasan por aquí
   3. Formatos (fechas, dinero) y piezas de HTML reutilizables
   4. Mensajes (toasts) y diálogos de confirmación
   5. Protección de páginas por rol y datos del menú
   6. Arranque: ejecuta la vista de la página (data-vista en <body>)
   ===================================================== */
const SelloYa = (() => {
  /* ---------- 1. Dirección del API y sesión ---------- */
  // Si el sitio lo sirve FastAPI (local o Render) se usa la misma dirección.
  // Solo si se abre con file:// o Live Server se apunta al backend local.
  const ES_LOCAL = ["127.0.0.1", "localhost"].includes(location.hostname);
  const API =
    window.SELLOYA_API ??
    (location.protocol === "file:" || (ES_LOCAL && location.port !== "8000") ? "http://127.0.0.1:8000" : "");

  const CARPETAS_APP = ["acceso", "cliente", "negocio", "admin"];
  const carpeta = location.pathname.split("/").slice(-2, -1)[0] || "";
  const RAIZ = CARPETAS_APP.includes(carpeta) ? "../" : "";
  const LLAVE = "selloya-token";

  const LOGIN_POR_ROL = {
    cliente: "acceso/iniciar-sesion.html",
    negocio: "acceso/iniciar-sesion-negocio.html",
    admin: "acceso/administrador.html",
  };
  const INICIO_POR_ROL = {
    cliente: "cliente/tarjetas.html",
    negocio: "negocio/resumen.html",
    admin: "admin/indicadores.html",
  };

  const almacen = {
    leer(llave) {
      try {
        return localStorage.getItem(llave) ?? sessionStorage.getItem(llave);
      } catch {
        return null;
      }
    },
    guardar(llave, valor, recordar) {
      try {
        (recordar ? localStorage : sessionStorage).setItem(llave, valor);
      } catch {
        /* El navegador no permite guardar */
      }
    },
    borrar(llave) {
      try {
        localStorage.removeItem(llave);
        sessionStorage.removeItem(llave);
      } catch {
        /* nada */
      }
    },
  };

  const sesion = {
    token: () => almacen.leer(LLAVE),
    guardar(token, recordar) {
      almacen.borrar(LLAVE);
      almacen.guardar(LLAVE, token, recordar);
    },
    cerrar: () => almacen.borrar(LLAVE),
  };

  /* ---------- 2. Llamadas al API ---------- */
  class ErrorApi extends Error {
    constructor(estado, mensaje, detalle) {
      super(mensaje);
      this.estado = estado;
      this.detalle = detalle;
    }
  }

  function textoDeError(detalle, estado) {
    if (!detalle) return `Ocurrió un error (${estado}).`;
    if (typeof detalle === "string") return detalle;
    if (detalle.mensaje) return detalle.mensaje;
    if (Array.isArray(detalle)) return detalle[0]?.msg || "Revisa los datos del formulario.";
    return "Ocurrió un error inesperado.";
  }

  async function api(metodo, ruta, datos, { formulario = false } = {}) {
    const cabeceras = {};
    const token = sesion.token();
    if (token) cabeceras.Authorization = `Bearer ${token}`;
    let cuerpo;
    if (formulario) cuerpo = datos;
    else if (datos !== undefined) {
      cabeceras["Content-Type"] = "application/json";
      cuerpo = JSON.stringify(datos);
    }

    let respuesta;
    try {
      respuesta = await fetch(API + ruta, { method: metodo, headers: cabeceras, body: cuerpo });
    } catch (error) {
      console.error("[API] Sin conexión con el servidor", error);
      throw new ErrorApi(0, "No pudimos conectar con el servidor. Revisa que el backend esté encendido.");
    }

    const contenido = respuesta.headers.get("content-type")?.includes("json") ? await respuesta.json() : null;
    // Registro en la consola del navegador (útil para mostrar el flujo en el video)
    console.info(`[API] ${metodo} ${ruta} → ${respuesta.status}`, datos ?? "", contenido);

    if (!respuesta.ok) {
      const mensaje = textoDeError(contenido?.detail, respuesta.status);
      if (respuesta.status === 401 && token) {
        sesion.cerrar();
        guardarAviso(mensaje);
        location.href = RAIZ + (LOGIN_POR_ROL[rolDePagina()] || LOGIN_POR_ROL.cliente);
      }
      throw new ErrorApi(respuesta.status, mensaje, contenido?.detail);
    }
    return contenido;
  }

  const get = (ruta) => api("GET", ruta);
  const post = (ruta, datos) => api("POST", ruta, datos ?? {});
  const put = (ruta, datos) => api("PUT", ruta, datos);
  const patch = (ruta, datos) => api("PATCH", ruta, datos);
  const del = (ruta) => api("DELETE", ruta);

  async function subirImagen(archivo) {
    const datos = new FormData();
    datos.append("archivo", archivo);
    return api("POST", "/api/negocio/imagenes", datos, { formulario: true });
  }

  /** Las imágenes subidas viven en el backend (/uploads/...). */
  function imagen(url) {
    if (!url) return "";
    return url.startsWith("/uploads") ? API + url : url;
  }

  /* ---------- 3. Formatos y piezas de HTML ---------- */
  const esc = (texto) =>
    String(texto ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);

  const aFecha = (valor) => (valor instanceof Date ? valor : new Date(valor.length === 10 ? `${valor}T00:00:00` : valor));
  const mismoDia = (a, b) => a.toDateString() === b.toDateString();

  function hora(fecha) {
    return aFecha(fecha)
      .toLocaleTimeString("es-CO", { hour: "numeric", minute: "2-digit", hour12: true })
      .replace(/\s?a\.?\s?m\.?/i, " a. m.")
      .replace(/\s?p\.?\s?m\.?/i, " p. m.");
  }

  /** «Hoy, 8:15 a. m.», «Ayer, 6:10 p. m.», «lun. 27 oct, 9:05 a. m.» */
  function fechaHora(valor) {
    if (!valor) return "—";
    const f = aFecha(valor);
    const hoy = new Date();
    const ayer = new Date();
    ayer.setDate(hoy.getDate() - 1);
    if (mismoDia(f, hoy)) return `Hoy, ${hora(f)}`;
    if (mismoDia(f, ayer)) return `Ayer, ${hora(f)}`;
    const dia = f.toLocaleDateString("es-CO", { weekday: "short", day: "numeric", month: "short" });
    return `${dia.charAt(0).toUpperCase()}${dia.slice(1)}, ${hora(f)}`;
  }

  /** «Hace 3 días», «Hace 2 horas» */
  function hace(valor) {
    const minutos = Math.round((Date.now() - aFecha(valor)) / 60000);
    if (minutos < 1) return "Hace un momento";
    if (minutos < 60) return `Hace ${minutos} min`;
    const horas = Math.round(minutos / 60);
    if (horas < 24) return `Hace ${horas} ${horas === 1 ? "hora" : "horas"}`;
    const dias = Math.round(horas / 24);
    if (dias === 1) return "Ayer";
    if (dias < 30) return `Hace ${dias} días`;
    return fechaLarga(valor);
  }

  /** «30 de noviembre» (agrega el año si no es el actual) */
  function fechaLarga(valor, conAnio = false) {
    if (!valor) return "—";
    const f = aFecha(valor);
    const opciones = { day: "numeric", month: "long" };
    if (conAnio || f.getFullYear() !== new Date().getFullYear()) opciones.year = "numeric";
    return f.toLocaleDateString("es-CO", opciones);
  }

  function fechaCorta(valor) {
    if (!valor) return "—";
    const f = aFecha(valor);
    const opciones = { day: "numeric", month: "short" };
    if (f.getFullYear() !== new Date().getFullYear()) opciones.year = "numeric";
    return f.toLocaleDateString("es-CO", opciones).replace(".", "").replace(" de ", " ");
  }

  const dinero = (valor) => `$${Number(valor || 0).toLocaleString("es-CO")}`;
  const porcentaje = (parte, total) => (total ? Math.min(100, Math.round((parte * 100) / total)) : 0);

  const ATRIBUTOS_ICONO =
    'class="ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"';
  const ICONOS = {
    check: '<path d="M20 6 9 17l-5-5"/>',
    estrella: '<path fill="currentColor" stroke="none" d="M12 2.8l2.8 5.9 6.4.8-4.7 4.4 1.2 6.4L12 17.2l-5.7 3.1 1.2-6.4-4.7-4.4 6.4-.8z"/>',
    flecha: '<path d="m9 18 6-6-6-6"/>',
    tienda: '<path d="M4 10v10h16V10M2.5 10 4.5 4h15l2 6zM9.5 20v-5h5v5"/>',
    reloj: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
    calendario: '<rect x="3" y="4" width="18" height="18" rx="2"/><path d="M16 2v4M8 2v4M3 10h18"/>',
    regalo: '<rect x="3" y="8" width="18" height="4" rx="1"/><path d="M12 8v13M5 12v8a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1v-8M12 8c-1-3-3.5-4.5-5-3.3S7 8 12 8zm0 0c1-3 3.5-4.5 5-3.3S17 8 12 8z"/>',
    etiqueta: '<path d="M20.6 13.4 13.4 20.6a2 2 0 0 1-2.8 0L3 13V3h10l7.6 7.6a2 2 0 0 1 0 2.8z"/><circle cx="7.5" cy="7.5" r="1.5"/>',
    sube: '<path d="m3 17 6-6 4 4 8-8M14 7h7v7"/>',
    baja: '<path d="m3 7 6 6 4-4 8 8M14 17h7v-7"/>',
    ticket: '<path d="M3 7a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2v3a2 2 0 0 0 0 4v3a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-3a2 2 0 0 0 0-4zM14 5v2M14 11v2M14 17v2"/>',
    editar: '<path d="M12 20h9M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4z"/>',
    basura: '<path d="M3 6h18M8 6V4h8v2M6 6l1 14h10l1-14M10 11v5M14 11v5"/>',
    copiar: '<rect x="8" y="8" width="13" height="13" rx="2"/><path d="M16 8V5a2 2 0 0 0-2-2H5a2 2 0 0 0-2 2v9a2 2 0 0 0 2 2h3"/>',
    alerta: '<path d="M10.3 3.9 1.8 18a2 2 0 0 0 1.7 3h17a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0zM12 9v4M12 17h.01"/>',
    info: '<circle cx="12" cy="12" r="9"/><path d="M12 16v-4M12 8h.01"/>',
    ok: '<circle cx="12" cy="12" r="9"/><path d="m8 12 3 3 5-6"/>',
    campana: '<path d="M6 8a6 6 0 1 1 12 0c0 7 3 9 3 9H3s3-2 3-9M10.3 21a1.94 1.94 0 0 0 3.4 0"/>',
    usuarios: '<circle cx="9" cy="8" r="4"/><path d="M2 21a7 7 0 0 1 14 0M16 3.2a4 4 0 0 1 0 7.6M22 21a7 7 0 0 0-4.5-6.5"/>',
    mas: '<path d="M12 5v14M5 12h14"/>',
    cerrar: '<path d="M18 6 6 18M6 6l12 12"/>',
    taza: '<path d="M17 8h1a4 4 0 0 1 0 8h-1M3 8h14v9a4 4 0 0 1-4 4H7a4 4 0 0 1-4-4zM6 2v2M10 2v2M14 2v2"/>',
    escudo: '<path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/><path d="m9 12 2 2 4-4"/>',
    pausa: '<circle cx="12" cy="12" r="9"/><path d="M10 9v6M14 9v6"/>',
    ubicacion: '<path d="M12 22s7-6.2 7-12a7 7 0 0 0-14 0c0 5.8 7 12 7 12z"/><circle cx="12" cy="10" r="2.5"/>',
  };
  const ico = (nombre, estilo = "") => `<svg ${ATRIBUTOS_ICONO}${estilo ? ` style="${estilo}"` : ""}>${ICONOS[nombre] || ""}</svg>`;

  /** Fila de sellos: ●●●●○○ con la recompensa en el último */
  function sellosHTML(sellos, meta, etiqueta) {
    let html = "";
    for (let i = 1; i <= meta; i++) {
      if (i === meta) {
        const ganado = sellos >= meta;
        html += `<li class="sello sello-premio${ganado ? " on" : ""}"><span class="sr">Recompensa en el sello ${meta}${ganado ? ", obtenida" : ""}</span>${ico("estrella")}</li>`;
      } else if (i <= sellos) html += `<li class="sello on"><span class="sr">Sello ${i} obtenido</span>${ico("check")}</li>`;
      else html += `<li class="sello"><span class="sr">Sello ${i} pendiente</span><span aria-hidden="true">${i}</span></li>`;
    }
    return `<ol class="sellos sellos-compactos" aria-label="${esc(etiqueta || `${sellos} de ${meta} sellos acumulados`)}">${html}</ol>`;
  }

  function barraHTML(valor, etiqueta, clase = "") {
    return `<div class="barra ${clase}" role="progressbar" aria-valuenow="${valor}" aria-valuemin="0" aria-valuemax="100" aria-label="${esc(etiqueta)}"><span style="width:${valor}%"></span></div>`;
  }

  /** Gráfico de barras con las clases del prototipo (.grafico) */
  function graficoHTML(datos, etiqueta) {
    const maximo = Math.max(1, ...datos.map((d) => d.valor));
    const mayor = datos.reduce((a, d, i) => (d.valor > datos[a].valor ? i : a), 0);
    return `<ul class="grafico" aria-label="${esc(etiqueta)}">${datos
      .map(
        (d, i) =>
          `<li${i === mayor ? ' class="destacada"' : ""}><span>${d.valor.toLocaleString("es-CO")}</span><span class="valor-barra" style="--valor:${Math.max(2, Math.round((d.valor * 100) / maximo))}%"></span><span>${esc(d.etiqueta)}</span></li>`
      )
      .join("")}</ul>`;
  }

  function indicadorHTML(icono, titulo, valor, cambio) {
    let cambioHTML = "";
    if (cambio && cambio.texto) {
      cambioHTML = `<span class="indicador-cambio${cambio.baja ? " baja" : ""}">${ico(cambio.baja ? "baja" : "sube")}${esc(cambio.texto)}</span>`;
    }
    return `<article class="indicador"><span class="indicador-titulo"><span class="icono-caja">${ico(icono)}</span>${esc(titulo)}</span><strong class="indicador-valor">${esc(valor)}</strong>${cambioHTML}</article>`;
  }

  function avatarHTML(persona, tamano = "2.25rem") {
    if (persona.avatar_url) {
      return `<img class="avatar" src="${esc(persona.avatar_url)}" alt="" loading="lazy" style="width:${tamano};height:${tamano}">`;
    }
    const iniciales = (persona.nombre || "?").split(" ").map((p) => p[0]).slice(0, 2).join("").toUpperCase();
    return `<span class="avatar avatar-iniciales" aria-hidden="true" style="width:${tamano};height:${tamano}">${esc(iniciales)}</span>`;
  }

  const vacioHTML = (texto, icono = "info") =>
    `<div class="aviso aviso-info">${ico(icono)}<div class="aviso-texto"><p>${esc(texto)}</p></div></div>`;
  const cargandoHTML = (texto = "Cargando…") => `<p class="texto-suave" role="status">${esc(texto)}</p>`;

  function errorHTML(error) {
    return `<div class="aviso aviso-error" role="alert">${ico("alerta")}<div class="aviso-texto"><strong>No pudimos cargar la información</strong><p>${esc(error.message)}</p></div></div>`;
  }

  /** Muestra «Cargando…», ejecuta la función y, si falla, muestra el error en el contenedor. */
  async function cargar(contenedor, funcion) {
    const destino = typeof contenedor === "string" ? document.getElementById(contenedor) : contenedor;
    if (destino) destino.innerHTML = cargandoHTML();
    try {
      return await funcion(destino);
    } catch (error) {
      console.error(error);
      if (destino) destino.innerHTML = errorHTML(error);
      return null;
    }
  }

  /** Lee los campos de un formulario como objeto { nombre: valor } */
  function datosFormulario(formulario) {
    const datos = {};
    formulario.querySelectorAll("input[name], select[name], textarea[name]").forEach((campo) => {
      if (campo.type === "radio") {
        if (campo.checked) datos[campo.name] = campo.value;
      } else if (campo.type === "checkbox") datos[campo.name] = campo.checked;
      else if (campo.type === "file") return;
      else datos[campo.name] = campo.value.trim();
    });
    return datos;
  }

  /** Muestra un error dentro del formulario (con role="alert" para lectores de pantalla) */
  function errorFormulario(formulario, mensaje) {
    let caja = formulario.querySelector(".error-formulario");
    if (!caja) {
      caja = document.createElement("div");
      caja.className = "error-formulario";
      formulario.prepend(caja);
    }
    if (!mensaje) {
      caja.innerHTML = "";
      return;
    }
    caja.innerHTML = `<div class="aviso aviso-error" role="alert">${ico("alerta")}<div class="aviso-texto"><strong>Revisa los datos</strong><p>${esc(mensaje)}</p></div></div>`;
    caja.scrollIntoView({ block: "nearest", behavior: "smooth" });
  }

  /** Envía un formulario: bloquea el botón, llama la función y muestra el error si algo falla */
  function alEnviar(formulario, funcion) {
    if (!formulario) return;
    formulario.addEventListener("submit", async (evento) => {
      evento.preventDefault();
      if (!formulario.checkValidity()) {
        formulario.reportValidity();
        return;
      }
      const boton = formulario.querySelector('[type="submit"]');
      errorFormulario(formulario, "");
      if (boton) boton.disabled = true;
      try {
        await funcion(datosFormulario(formulario), formulario);
      } catch (error) {
        errorFormulario(formulario, error.message);
      } finally {
        if (boton) boton.disabled = false;
      }
    });
  }

  /* ---------- 4. Mensajes y diálogos ---------- */
  function toast(texto, { enlace, textoEnlace = "Ver", error = false } = {}) {
    document.querySelectorAll(".toast").forEach((t) => t.remove());
    const caja = document.createElement("div");
    caja.className = "toast" + (error ? " toast-error" : "");
    caja.setAttribute("role", error ? "alert" : "status");
    caja.innerHTML =
      ico(error ? "alerta" : "ok") +
      `<p>${esc(texto)}</p>` +
      (enlace ? `<a href="${esc(enlace)}">${esc(textoEnlace)}</a>` : "") +
      '<button type="button" aria-label="Cerrar mensaje">×</button>';
    document.body.appendChild(caja);
    caja.querySelector("button").addEventListener("click", () => caja.remove());
    setTimeout(() => caja.remove(), 9000);
  }

  /** Guarda un mensaje para mostrarlo en la siguiente página (después de redirigir) */
  function guardarAviso(texto) {
    try {
      sessionStorage.setItem("selloya-aviso", texto);
    } catch {
      /* nada */
    }
  }

  function mostrarAvisoGuardado() {
    try {
      const texto = sessionStorage.getItem("selloya-aviso");
      if (texto) {
        sessionStorage.removeItem("selloya-aviso");
        toast(texto);
      }
    } catch {
      /* nada */
    }
  }

  function irA(pagina, aviso) {
    if (aviso) guardarAviso(aviso);
    location.href = pagina;
  }

  /**
   * Diálogo de confirmación accesible (usa <dialog>). Devuelve una promesa con true/false.
   * opciones: { titulo, texto, confirmar, peligro, icono, contenido (HTML extra) }
   */
  function confirmar({ titulo, texto = "", confirmar: textoBoton = "Confirmar", peligro = false, icono = "alerta", contenido = "" }) {
    return new Promise((resolver) => {
      const id = `dialogo-${Date.now()}`;
      const dialogo = document.createElement("dialog");
      dialogo.className = "dialogo";
      dialogo.setAttribute("aria-labelledby", `${id}-titulo`);
      dialogo.innerHTML = `
        <span class="icono-caja ${peligro ? "rojo" : "ambar"}">${ico(icono)}</span>
        <h2 id="${id}-titulo">${esc(titulo)}</h2>
        ${texto ? `<p class="texto-suave">${esc(texto)}</p>` : ""}
        ${contenido}
        <div class="fila-botones">
          <button class="btn btn-secundario" type="button" data-respuesta="no">Cancelar</button>
          <button class="btn ${peligro ? "btn-peligro" : "btn-primario"}" type="button" data-respuesta="si">${esc(textoBoton)}</button>
        </div>`;
      document.body.appendChild(dialogo);
      const terminar = (valor) => {
        dialogo.close();
        dialogo.remove();
        resolver(valor ? dialogo : false);
      };
      dialogo.querySelector('[data-respuesta="si"]').addEventListener("click", () => terminar(true));
      dialogo.querySelector('[data-respuesta="no"]').addEventListener("click", () => terminar(false));
      dialogo.addEventListener("cancel", (e) => {
        e.preventDefault();
        terminar(false);
      });
      dialogo.addEventListener("click", (e) => {
        if (e.target === dialogo) terminar(false);
      });
      dialogo.showModal();
    });
  }

  /* ---------- 5. Protección por rol y menú ---------- */
  function rolDePagina() {
    return ["cliente", "negocio", "admin"].includes(carpeta) ? carpeta : null;
  }

  async function proteger(rol) {
    if (!sesion.token()) {
      guardarAviso("Inicia sesión para continuar.");
      location.replace(RAIZ + LOGIN_POR_ROL[rol]);
      return new Promise(() => {}); // detiene la página mientras redirige
    }
    const usuario = await get("/api/auth/yo");
    if (usuario.rol !== rol) {
      location.replace(RAIZ + INICIO_POR_ROL[usuario.rol]);
      return new Promise(() => {});
    }
    return usuario;
  }

  function actualizarContadores(contadores = {}) {
    document.querySelectorAll("[data-contador]").forEach((caja) => {
      const valor = contadores[caja.dataset.contador] || 0;
      caja.hidden = valor === 0;
      const numero = caja.querySelector(".insignia");
      if (numero) numero.textContent = valor;
    });
    document.querySelectorAll("[data-aviso]").forEach((enlace) => {
      const valor = contadores[enlace.dataset.aviso] || 0;
      const punto = enlace.querySelector(".punto-aviso");
      if (punto) punto.hidden = valor === 0;
      const base = enlace.dataset.avisoTexto || enlace.getAttribute("aria-label").replace(/\s*\(.*\)$/, "");
      enlace.dataset.avisoTexto = base;
      enlace.setAttribute("aria-label", valor ? `${base} (${valor})` : base);
    });
  }

  function llenarMenu(usuario) {
    const detalle = {
      cliente: "Cliente",
      negocio: usuario.negocio ? `Negocio · Plan ${usuario.negocio.plan}` : "Negocio",
      admin: "Administradora",
    }[usuario.rol];
    const nombre = usuario.rol === "negocio" && usuario.negocio ? usuario.negocio.nombre : usuario.nombre;
    const avatar = usuario.rol === "negocio" && usuario.negocio ? usuario.negocio.imagen_url : usuario.avatar_url;

    document.querySelectorAll("[data-usuario-nombre]").forEach((el) => (el.textContent = nombre));
    document.querySelectorAll("[data-usuario-detalle]").forEach((el) => (el.textContent = detalle));
    document.querySelectorAll("[data-usuario-saludo]").forEach((el) => (el.textContent = `Hola, ${usuario.nombre.split(" ")[0]}`));
    document.querySelectorAll("[data-negocio-nombre]").forEach((el) => (el.textContent = usuario.negocio?.nombre || ""));
    document.querySelectorAll("[data-usuario-iniciales]").forEach((el) => (el.textContent = usuario.iniciales));
    document.querySelectorAll("img[data-usuario-avatar]").forEach((img) => {
      if (avatar) img.src = imagen(avatar);
      else {
        const span = document.createElement("span");
        span.className = "avatar avatar-iniciales";
        span.setAttribute("aria-hidden", "true");
        span.style.cssText = img.style.cssText;
        span.textContent = usuario.iniciales;
        img.replaceWith(span);
      }
    });
    actualizarContadores(usuario.contadores);
  }

  async function cerrarSesion() {
    try {
      await post("/api/auth/logout");
    } catch {
      /* si el token ya venció igual se cierra en el navegador */
    }
    sesion.cerrar();
    irA(RAIZ + "index.html", "Cerraste sesión. ¡Hasta pronto!");
  }

  /** Actualiza las insignias del menú (por ejemplo, después de marcar notificaciones) */
  async function refrescarMenu() {
    try {
      const usuario = await get("/api/auth/yo");
      actualizarContadores(usuario.contadores);
      return usuario;
    } catch {
      return null;
    }
  }

  /* ---------- 6. Arranque ---------- */
  const vistas = {};

  document.addEventListener("click", (evento) => {
    const enlace = evento.target.closest(".cerrar-sesion, [data-cerrar-sesion]");
    if (enlace) {
      evento.preventDefault();
      cerrarSesion();
    }
  });

  document.addEventListener("DOMContentLoaded", async () => {
    mostrarAvisoGuardado();
    const nombreVista = document.body.dataset.vista;
    const rol = rolDePagina();
    try {
      let usuario = null;
      if (rol) {
        usuario = await proteger(rol);
        // Al abrir una notificación se marca como leída (?notificacion=ID)
        const notificacion = new URLSearchParams(location.search).get("notificacion");
        if (notificacion && usuario.rol === "cliente") {
          await put(`/api/cliente/notificaciones/${encodeURIComponent(notificacion)}/leida`).catch(() => null);
          usuario = (await refrescarMenu()) || usuario;
        }
        llenarMenu(usuario);
      }
      if (nombreVista && vistas[nombreVista]) await vistas[nombreVista](usuario);
    } catch (error) {
      console.error(error);
      const principal = document.querySelector("main");
      if (principal && error.estado !== 401) {
        principal.insertAdjacentHTML("afterbegin", errorHTML(error));
      }
    }
  });

  return {
    API, RAIZ, INICIO_POR_ROL, sesion, api, get, post, put, patch, del, subirImagen, imagen,
    esc, fechaHora, hace, hora, fechaLarga, fechaCorta, dinero, porcentaje, ico,
    sellosHTML, barraHTML, graficoHTML, indicadorHTML, avatarHTML, vacioHTML, cargandoHTML, errorHTML,
    cargar, datosFormulario, errorFormulario, alEnviar, toast, guardarAviso, irA, confirmar,
    refrescarMenu, actualizarContadores, vistas, ErrorApi,
  };
})();
