/* =====================================================
   SelloYa — vistas públicas: inicio de sesión, registro,
   recuperación de contraseña, página de inicio y Centro de ayuda
   ===================================================== */
(() => {
  const { vistas, post, get, sesion, alEnviar, irA, RAIZ, INICIO_POR_ROL, esc, toast } = SelloYa;

  /* ---------- Iniciar sesión (cliente, negocio o administrador) ---------- */
  function prepararLogin(formulario) {
    alEnviar(formulario, async (datos) => {
      const rol = formulario.dataset.rol || "cliente";
      const cuerpo = { correo: datos.correo, clave: datos.clave, rol, recordar: Boolean(datos.recordar) };
      if (rol === "admin") cuerpo.codigo_2fa = datos.codigo_2fa || null;
      const respuesta = await post("/api/auth/login", cuerpo);
      sesion.guardar(respuesta.token, cuerpo.recordar);
      const nombre = respuesta.usuario.negocio?.nombre || respuesta.usuario.nombre.split(" ")[0];
      irA(RAIZ + INICIO_POR_ROL[respuesta.usuario.rol], `¡Hola, ${nombre}! Iniciaste sesión.`);
    });
  }

  vistas["acceso-login"] = () => prepararLogin(document.getElementById("form-login"));

  /* ---------- Crear cuenta de cliente ---------- */
  function medirClave(campo, medidor, ayuda) {
    if (!campo || !medidor) return;
    campo.addEventListener("input", () => {
      const v = campo.value;
      let puntos = 0;
      if (v.length >= 8) puntos += 40;
      if (/\d/.test(v)) puntos += 25;
      if (/[A-ZÁÉÍÓÚÑ]/.test(v)) puntos += 15;
      if (/[^A-Za-z0-9]/.test(v) || v.length >= 12) puntos += 20;
      medidor.setAttribute("aria-valuenow", String(puntos));
      medidor.querySelector("span").style.width = `${puntos}%`;
      medidor.classList.toggle("barra-ok", puntos >= 65);
      medidor.classList.toggle("barra-ambar", puntos < 65);
      const valida = v.length >= 8 && /\d/.test(v);
      ayuda.textContent = valida
        ? `${puntos >= 85 ? "Muy segura" : "Segura"} · mínimo 8 caracteres y al menos un número.`
        : "Mínimo 8 caracteres y al menos un número.";
      ayuda.style.color = valida ? "var(--ok)" : "";
    });
  }

  vistas["acceso-registro"] = () => {
    const formulario = document.getElementById("form-registro");
    medirClave(document.getElementById("clave-nueva"), document.getElementById("medidor-clave"), document.getElementById("clave-ayuda"));
    alEnviar(formulario, async (datos) => {
      const respuesta = await post("/api/auth/registro", {
        nombre: datos.nombre,
        correo: datos.correo,
        clave: datos.clave,
        nacimiento: datos.nacimiento || null,
      });
      sesion.guardar(respuesta.token, false);
      irA(RAIZ + "cliente/tarjetas.html", `¡Bienvenida a SelloYa, ${respuesta.usuario.nombre.split(" ")[0]}! Registra tu primer sello.`);
    });
  };

  /* ---------- Registrar negocio (queda pendiente de aprobación) ---------- */
  vistas["acceso-registro-negocio"] = () => {
    const formulario = document.getElementById("form-registro-negocio");
    const plan = new URLSearchParams(location.search).get("plan");
    const opcion = plan && formulario.querySelector(`input[name="plan"][value="${CSS.escape(plan)}"]`);
    if (opcion) opcion.checked = true;
    alEnviar(formulario, async (datos) => {
      const respuesta = await post("/api/auth/registro-negocio", datos);
      try {
        sessionStorage.setItem("selloya-solicitud", JSON.stringify({ negocio: respuesta.negocio.nombre, correo: datos.correo }));
      } catch {
        /* nada */
      }
      location.href = "solicitud-enviada.html";
    });
  };

  vistas["acceso-solicitud"] = () => {
    try {
      const datos = JSON.parse(sessionStorage.getItem("selloya-solicitud"));
      if (datos) {
        document.getElementById("texto-solicitud").textContent =
          `El equipo de SelloYa revisará los datos de ${datos.negocio} en máximo 24 horas hábiles. Te avisaremos a ${datos.correo}.`;
      }
    } catch {
      /* se deja el texto general */
    }
  };

  /* ---------- Recuperar contraseña (el envío del correo es simulado) ---------- */
  vistas["acceso-recuperar"] = () => {
    alEnviar(document.getElementById("form-recuperar"), async (datos) => {
      await post("/api/auth/recuperar", { correo: datos.correo });
      try {
        sessionStorage.setItem("selloya-recuperar", datos.correo);
      } catch {
        /* nada */
      }
      location.href = "revisa-tu-correo.html";
    });
  };

  vistas["acceso-revisa"] = () => {
    try {
      const correo = sessionStorage.getItem("selloya-recuperar");
      if (correo) {
        const [usuario, dominio] = correo.split("@");
        document.getElementById("correo-oculto").textContent = `${usuario[0]}••••••@${dominio}`;
      }
    } catch {
      /* nada */
    }
  };

  /* ---------- Página de inicio ---------- */
  vistas.inicio = () => {
    const login = document.getElementById("form-login-inicio");
    if (login) prepararLogin(login);
    const registro = document.getElementById("form-registro-inicio");
    alEnviar(registro, async (datos) => {
      if (datos.tipo === "negocio") {
        location.href = "acceso/registrar-negocio.html";
        return;
      }
      const respuesta = await post("/api/auth/registro", { nombre: datos.nombre, correo: datos.correo, clave: datos.clave });
      sesion.guardar(respuesta.token, false);
      irA("cliente/tarjetas.html", `¡Bienvenida a SelloYa, ${respuesta.usuario.nombre.split(" ")[0]}!`);
    });
    const recuperar = document.getElementById("form-recuperar-inicio");
    alEnviar(recuperar, async (datos) => {
      const respuesta = await post("/api/auth/recuperar", { correo: datos.correo });
      toast(respuesta.mensaje);
      recuperar.reset();
    });
    const contacto = document.getElementById("form-contacto-inicio");
    alEnviar(contacto, async (datos) => {
      const respuesta = await post("/api/incidencias", {
        nombre: datos.nombre,
        correo: datos.correo,
        asunto: "Contacto desde la página de inicio",
        mensaje: datos.mensaje,
      });
      toast(respuesta.mensaje);
      contacto.reset();
    });
  };

  /* ---------- Centro de ayuda: formulario de soporte ---------- */
  vistas.ayuda = async () => {
    const formulario = document.getElementById("form-soporte");
    if (!formulario) return;
    if (sesion.token()) {
      try {
        const usuario = await get("/api/auth/yo");
        formulario.nombre.value = usuario.rol === "negocio" && usuario.negocio ? usuario.nombre : usuario.nombre;
        formulario.correo.value = usuario.correo;
      } catch {
        /* sin sesión: se llena a mano */
      }
    }
    alEnviar(formulario, async (datos) => {
      const respuesta = await post("/api/incidencias", datos);
      formulario.reset();
      document.getElementById("soporte-resultado").innerHTML =
        `<div class="aviso aviso-ok" role="status">${SelloYa.ico("ok")}<div class="aviso-texto"><strong>Mensaje enviado</strong><p>${esc(respuesta.mensaje)}</p></div></div>`;
    });
  };
})();
