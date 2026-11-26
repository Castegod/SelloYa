/* =====================================================
   SelloYa — portal del negocio (resumen, reglas, promociones CRUD,
   canjes, código QR, estadísticas, perfil y plan)
   ===================================================== */
(() => {
  const S = SelloYa;
  const { vistas, get, post, put, del, esc, ico, imagen } = S;
  const parametro = (nombre) => new URLSearchParams(location.search).get(nombre);
  const hoyISO = () => new Date(Date.now() - new Date().getTimezoneOffset() * 60000).toISOString().slice(0, 10);
  const ESTADO_PROMO = { activa: ["ok", "Activa"], programada: ["info", "Programada"], vencida: ["gris", "Vencida"] };

  function variacionTexto(valor, sufijo = "%") {
    if (valor === null || valor === undefined) return null;
    return { texto: `${valor >= 0 ? "+" : ""}${valor}${sufijo}`, baja: valor < 0 };
  }

  /* ---------- Resumen ---------- */
  vistas["negocio-resumen"] = async () => {
    const datos = await get("/api/negocio/resumen");
    const i = datos.indicadores;

    const pendientes = datos.canjes_pendientes;
    document.getElementById("aviso-canjes").innerHTML = pendientes.length
      ? `<div class="aviso aviso-pend">${ico("ticket")}<div class="aviso-texto"><strong>Tienes ${pendientes.length} ${pendientes.length === 1 ? "canje pendiente" : "canjes pendientes"} de entrega</strong><p>${esc(pendientes[0].cliente.nombre)} pidió su ${esc(pendientes[0].descripcion.toLowerCase())} ${S.hace(pendientes[0].solicitada).toLowerCase()}.</p></div><a class="btn btn-blanco btn-mini" href="canjes.html#lista-canjes"><span>Revisar</span></a></div>`
      : "";

    document.getElementById("indicadores-resumen").innerHTML =
      S.indicadorHTML("usuarios", "Clientes registrados", i.clientes, i.clientes_nuevos_mes ? { texto: `+${i.clientes_nuevos_mes} este mes` } : null) +
      S.indicadorHTML("check", "Sellos este mes", i.sellos_mes.toLocaleString("es-CO"), variacionTexto(i.variacion_sellos)) +
      S.indicadorHTML("regalo", "Recompensas canjeadas", i.canjeadas, i.canjeadas_mes ? { texto: `+${i.canjeadas_mes} este mes` } : null) +
      S.indicadorHTML("etiqueta", "Promociones activas", i.promociones_activas);

    document.getElementById("grafico-dias").innerHTML = S.graficoHTML(datos.sellos_por_dia, "Sellos registrados por día en los últimos 7 días");

    const plan = datos.plan;
    const caja = document.getElementById("plan-uso-caja");
    if (plan.max_clientes) {
      const uso = S.porcentaje(plan.clientes, plan.max_clientes);
      caja.innerHTML = `
        <div class="fila-separada"><h2 id="plan-uso" style="font-size:1.2rem;margin:0">Plan ${esc(plan.nombre)}</h2><span class="insignia ${uso >= 70 ? "pendiente" : "ok"}">${uso} % usado</span></div>
        <p class="texto-suave texto-pequeno" style="margin:0">${plan.clientes} de ${plan.max_clientes} clientes permitidos</p>
        ${S.barraHTML(uso, `Uso del plan: ${plan.clientes} de ${plan.max_clientes} clientes`, uso >= 70 ? "barra-ambar" : "")}
        <a class="enlace enlace-sin-linea" href="plan.html">Mejorar mi plan ${ico("flecha")}</a>`;
    } else {
      caja.innerHTML = `
        <div class="fila-separada"><h2 id="plan-uso" style="font-size:1.2rem;margin:0">Plan ${esc(plan.nombre)}</h2><span class="insignia ok">Ilimitado</span></div>
        <p class="texto-suave texto-pequeno" style="margin:0">${plan.clientes} clientes · sin límite de clientes ni promociones</p>
        <a class="enlace enlace-sin-linea" href="plan.html">Ver mi plan ${ico("flecha")}</a>`;
    }

    document.getElementById("tabla-ultimos").innerHTML = datos.ultimos_sellos.length
      ? datos.ultimos_sellos
          .map(
            (s) => `<tr><td data-etiqueta="Cliente"><span class="celda-foto">${S.avatarHTML({ nombre: s.cliente, avatar_url: s.avatar_url })}${esc(s.cliente)}</span></td><td data-etiqueta="Hora">${S.fechaHora(s.fecha)}</td><td data-etiqueta="Sellos">${esc(s.progreso)}</td><td data-etiqueta="Estado">${s.estado === "recompensa" ? '<span class="insignia pendiente">Recompensa lista</span>' : '<span class="insignia info">En progreso</span>'}</td></tr>`
          )
          .join("")
      : '<tr><td colspan="4">Todavía no hay sellos registrados.</td></tr>';
  };

  /* ---------- Sellos y recompensas (reglas) ---------- */
  vistas["negocio-reglas"] = async () => {
    const reglas = await get("/api/negocio/reglas");
    const formulario = document.getElementById("form-reglas");
    const meta = formulario.meta_sellos;
    formulario.meta_sellos.value = reglas.meta_sellos;
    formulario.recompensa.value = reglas.recompensa;
    const vigencia = formulario.vigencia_dias;
    if (![...vigencia.options].some((o) => Number(o.value) === reglas.vigencia_dias)) {
      vigencia.add(new Option(`${reglas.vigencia_dias} días`, reglas.vigencia_dias));
    }
    vigencia.value = String(reglas.vigencia_dias);
    formulario.sellos_por_dia.value = reglas.sellos_por_dia;
    formulario.sello_bienvenida.checked = reglas.sello_bienvenida;

    // Vista previa: tarjeta de ejemplo con 3 sellos
    const actualizar = () => {
      const valor = Math.min(20, Math.max(3, Number(meta.value) || 3));
      meta.value = valor;
      const recompensa = formulario.recompensa.value.trim() || "tu recompensa";
      document.getElementById("vista-sellos").innerHTML = S.sellosHTML(3, valor);
      document.getElementById("vista-texto").textContent = `Te faltan ${valor - 3} sellos para: ${recompensa.toLowerCase()}.`;
    };
    actualizar();
    formulario.querySelectorAll("[data-paso]").forEach((boton) =>
      boton.addEventListener("click", () => {
        meta.value = Number(meta.value) + Number(boton.dataset.paso);
        actualizar();
      })
    );
    meta.addEventListener("change", actualizar);
    formulario.recompensa.addEventListener("input", actualizar);

    S.alEnviar(formulario, async (datos) => {
      await put("/api/negocio/reglas", {
        meta_sellos: Number(datos.meta_sellos),
        recompensa: datos.recompensa,
        vigencia_dias: Number(datos.vigencia_dias),
        sellos_por_dia: Number(datos.sellos_por_dia),
        sello_bienvenida: datos.sello_bienvenida,
      });
      S.toast("Reglas guardadas. Tus clientes ya ven la nueva meta.");
    });
  };

  /* ---------- Promociones (lista con editar y eliminar) ---------- */
  vistas["negocio-promociones"] = async () => {
    const tabla = document.getElementById("tabla-promos");
    async function pintar() {
      const { promociones, plan } = await get("/api/negocio/promociones");
      const cuenta = (e) => promociones.filter((p) => p.estado === e).length;
      document.getElementById("filtros-promos").innerHTML = [
        ["todas", `Todas (${promociones.length})`],
        ["activa", `Activas (${cuenta("activa")})`],
        ["programada", `Programadas (${cuenta("programada")})`],
        ["vencida", `Vencidas (${cuenta("vencida")})`],
      ]
        .map(([f, t], i) => `<li><button class="chip" type="button" aria-pressed="${i === 0}" data-filtro="${f}">${t}</button></li>`)
        .join("");

      document.getElementById("aviso-plan").innerHTML =
        plan.max_promociones !== null
          ? `<div class="aviso aviso-pend">${ico("info")}<div class="aviso-texto"><strong>Tu plan ${esc(plan.nombre)} permite ${plan.max_promociones} ${plan.max_promociones === 1 ? "promoción activa" : "promociones activas"}</strong><p>Puedes programar otras para más adelante. Con el plan Negocio publicas promociones ilimitadas y puedes destacarlas.</p></div><a class="btn btn-blanco btn-mini" href="plan.html"><span>Ver planes</span></a></div>`
          : "";

      tabla.innerHTML = promociones.length
        ? promociones
            .map((p) => {
              const [clase, texto] = ESTADO_PROMO[p.estado];
              return `<tr data-categoria="${p.estado}">
                <td data-etiqueta="Promoción"><span class="celda-foto">${p.imagen_url ? `<img src="${esc(imagen(p.imagen_url))}" alt="" loading="lazy">` : ""}${esc(p.titulo)}${p.destacada ? ' <span class="insignia pendiente">Destacada</span>' : ""}</span></td>
                <td data-etiqueta="Vigencia">${S.fechaCorta(p.inicio)} – ${S.fechaCorta(p.fin)}</td>
                <td data-etiqueta="Alcance">${p.vistas ? `${p.vistas} vistas` : "—"}</td>
                <td data-etiqueta="Estado"><span class="insignia ${clase}">${texto}</span></td>
                <td data-etiqueta="Acciones"><span class="celda-acciones">
                  ${p.estado === "vencida"
                    ? `<a class="boton-icono" href="nueva-promocion.html?duplicar=${p.id}" aria-label="Duplicar «${esc(p.titulo)}»">${ico("copiar")}</a>`
                    : `<a class="boton-icono" href="nueva-promocion.html?id=${p.id}" aria-label="Editar «${esc(p.titulo)}»">${ico("editar")}</a>`}
                  <button class="boton-icono" type="button" data-eliminar="${p.id}" data-titulo="${esc(p.titulo)}" aria-label="Eliminar «${esc(p.titulo)}»">${ico("basura")}</button>
                </span></td></tr>`;
            })
            .join("")
        : '<tr><td colspan="5">Aún no has creado promociones.</td></tr>';
    }
    await pintar();

    tabla.addEventListener("click", async (evento) => {
      const boton = evento.target.closest("[data-eliminar]");
      if (!boton) return;
      const ok = await S.confirmar({
        titulo: "¿Eliminar la promoción?",
        texto: `«${boton.dataset.titulo}» dejará de verse en la app de tus clientes. No se puede deshacer.`,
        confirmar: "Sí, eliminar",
        peligro: true,
        icono: "basura",
      });
      if (!ok) return;
      try {
        const r = await del(`/api/negocio/promociones/${boton.dataset.eliminar}`);
        S.toast(r.mensaje);
        await pintar();
      } catch (e) {
        S.toast(e.message, { error: true });
      }
    });
  };

  /* ---------- Crear o editar promoción ---------- */
  vistas["negocio-nueva-promocion"] = async (usuario) => {
    const formulario = document.getElementById("form-promo");
    const id = parametro("id");
    const duplicar = parametro("duplicar");
    let imagenUrl = null;
    const negocio = usuario.negocio?.nombre || "";

    const { plan } = await get("/api/negocio/promociones");
    const destacar = document.getElementById("destacar");
    destacar.disabled = !plan.permite_destacar;
    document.getElementById("destacar-ayuda").textContent = plan.permite_destacar
      ? "Aparece primero en la app de tus clientes."
      : `Disponible en el plan Negocio (tu plan: ${plan.nombre}).`;

    formulario.inicio.value = hoyISO();
    if (id || duplicar) {
      const p = await get(`/api/negocio/promociones/${id || duplicar}`);
      formulario.titulo.value = p.titulo;
      formulario.descripcion.value = p.descripcion;
      formulario.imagen_alt.value = p.imagen_alt;
      destacar.checked = p.destacada && plan.permite_destacar;
      imagenUrl = p.imagen_url;
      if (id) {
        formulario.inicio.value = p.inicio;
        formulario.fin.value = p.fin;
        document.getElementById("titulo-form").textContent = "Editar promoción";
        document.getElementById("texto-publicar").textContent = "Guardar cambios";
        document.title = "Editar promoción · SelloYa";
      }
      if (imagenUrl) {
        document.getElementById("imagen-previa").src = imagen(imagenUrl);
        document.getElementById("imagen-nombre").textContent = "Imagen actual";
      }
    }

    const contador = document.getElementById("titulo-contador");
    function vistaPrevia() {
      contador.textContent = `${formulario.titulo.value.length} de 60 caracteres`;
      const fin = formulario.fin.value;
      document.getElementById("vista-promo").innerHTML = `
        <article class="caja caja-media promo">
          ${imagenUrl ? `<img src="${esc(imagen(imagenUrl))}" alt="${esc(formulario.imagen_alt.value)}" loading="lazy">` : ""}
          <div class="caja-media-cuerpo">
            <div class="fila"><span class="insignia ok">Vigente</span>${destacar.checked ? '<span class="insignia pendiente">Destacada</span>' : ""}</div>
            <div style="font-family:var(--fuente-titulos);font-weight:700;font-size:1.2rem">${esc(formulario.titulo.value || "Título de tu promoción")}</div>
            <p class="dato-icono">${ico("tienda")}${esc(negocio)}</p>
            <p class="dato-icono">${ico("calendario")}${fin ? `Hasta el ${S.fechaLarga(fin)}` : "Elige la fecha de fin"}</p>
          </div>
        </article>`;
    }
    formulario.addEventListener("input", vistaPrevia);
    vistaPrevia();

    document.getElementById("imagen").addEventListener("change", async (evento) => {
      const archivo = evento.target.files[0];
      if (!archivo) return;
      document.getElementById("imagen-nombre").textContent = `Subiendo ${archivo.name}…`;
      try {
        const r = await S.subirImagen(archivo);
        imagenUrl = r.url;
        document.getElementById("imagen-previa").src = imagen(r.url);
        document.getElementById("imagen-nombre").textContent = `${archivo.name} · ${Math.round(r.bytes / 1024)} KB`;
        formulario.imagen_alt.required = true;
        vistaPrevia();
      } catch (e) {
        document.getElementById("imagen-nombre").textContent = "Sin imagen";
        S.errorFormulario(formulario, e.message);
      }
    });

    S.alEnviar(formulario, async (datos) => {
      const cuerpo = {
        titulo: datos.titulo,
        descripcion: datos.descripcion,
        inicio: datos.inicio,
        fin: datos.fin,
        imagen_url: imagenUrl,
        imagen_alt: datos.imagen_alt,
        destacada: Boolean(datos.destacada),
      };
      const r = id ? await put(`/api/negocio/promociones/${id}`, cuerpo) : await post("/api/negocio/promociones", cuerpo);
      let mensaje;
      if (id) mensaje = "Cambios guardados.";
      else if (r.promocion.estado === "programada") mensaje = `Promoción programada para el ${S.fechaLarga(r.promocion.inicio)}.`;
      else mensaje = `Promoción publicada. ${r.clientes_notificados} clientes recibieron la notificación.`;
      S.irA("promociones.html", mensaje);
    });
  };

  /* ---------- Canjes ---------- */
  vistas["negocio-canjes"] = async () => {
    const lista = document.getElementById("lista-canjes");
    const buscador = document.getElementById("buscar-canje");
    async function pintar() {
      const { pendientes, entregados } = await get(`/api/negocio/canjes?q=${encodeURIComponent(buscador.value)}`);
      const fila = (c, pendiente) => `
        <li><div class="item">${S.avatarHTML(c.cliente, "3rem")}
          <span class="item-texto"><span class="item-titulo">${esc(c.cliente.nombre)} — ${esc(c.descripcion)}</span>
          <span class="item-sub">Código ${esc(c.codigo || "—")} · ${pendiente ? `solicitado ${S.fechaHora(c.solicitada).toLowerCase()}` : `entregado ${S.fechaHora(c.entregada).toLowerCase()}`}</span></span>
          ${pendiente
            ? `<button class="btn btn-primario btn-mini" type="button" data-entregar="${c.id}" data-cliente="${esc(c.cliente.nombre)}" data-descripcion="${esc(c.descripcion)}" data-codigo="${esc(c.codigo)}">${ico("check")}<span>Confirmar entrega</span></button>`
            : '<span class="insignia ok">Entregado</span>'}
        </div></li>`;
      const html = pendientes.map((c) => fila(c, true)).join("") + entregados.map((c) => fila(c, false)).join("");
      lista.innerHTML = html || `<li class="item texto-suave">${buscador.value ? "No encontramos canjes con esa búsqueda." : "Aún no hay canjes."}</li>`;
    }
    await pintar();
    let espera;
    buscador.addEventListener("input", () => {
      clearTimeout(espera);
      espera = setTimeout(pintar, 300);
    });
    lista.addEventListener("click", async (evento) => {
      const boton = evento.target.closest("[data-entregar]");
      if (!boton) return;
      const d = boton.dataset;
      const ok = await S.confirmar({
        titulo: "¿Confirmas la entrega?",
        texto: `${d.cliente} recibirá: ${d.descripcion.toLowerCase()}. Su tarjeta volverá a 0 sellos y empezará un nuevo ciclo.`,
        confirmar: "Sí, confirmar",
        icono: "ticket",
        contenido: `<div class="codigo-caja" style="font-size:1rem">${ico("ticket")}Código ${esc(d.codigo)}</div>`,
      });
      if (!ok) return;
      try {
        const r = await post(`/api/negocio/canjes/${d.entregar}/entrega`);
        S.toast(r.mensaje);
        await pintar();
        await S.refrescarMenu();
      } catch (e) {
        S.toast(e.message, { error: true });
      }
    });
  };

  /* ---------- Código QR ---------- */
  vistas["negocio-codigo-qr"] = async () => {
    function pintar(datos) {
      document.getElementById("codigo-negocio").textContent = datos.codigo;
      const copiar = document.getElementById("copiar-codigo");
      copiar.dataset.copiar = datos.codigo;
      copiar.setAttribute("aria-label", `Copiar el código ${datos.codigo}`);
      document.getElementById("qr-img").alt = `Código QR de ${datos.nombre} (código ${datos.codigo})`;
      document.getElementById("codigo-fecha").textContent = `Último cambio: ${S.fechaLarga(datos.actualizado, true)}`;
    }
    pintar(await get("/api/negocio/codigo"));
    document.getElementById("regenerar-codigo").addEventListener("click", async () => {
      const ok = await S.confirmar({
        titulo: "¿Generar un código nuevo?",
        texto: "El código actual dejará de funcionar al instante. Tendrás que imprimir el nuevo QR.",
        confirmar: "Generar código nuevo",
        peligro: true,
        icono: "escudo",
      });
      if (!ok) return;
      const datos = await post("/api/negocio/codigo/regenerar");
      pintar(datos);
      S.toast(`Tu nuevo código es ${datos.codigo}.`);
    });
  };

  /* ---------- Estadísticas ---------- */
  vistas["negocio-estadisticas"] = async () => {
    const datos = await get("/api/negocio/estadisticas");
    const i = datos.indicadores;
    document.getElementById("indicadores-stats").innerHTML =
      S.indicadorHTML("check", "Visitas con sello", i.visitas, variacionTexto(i.variacion_visitas)) +
      S.indicadorHTML("usuarios", "Clientes recurrentes", `${i.recurrentes} %`) +
      S.indicadorHTML("regalo", "Tasa de canje", `${i.tasa_canje} %`) +
      S.indicadorHTML("mas", "Clientes nuevos", i.nuevos, variacionTexto(i.variacion_nuevos, ""));
    document.getElementById("grafico-semanas").innerHTML = S.graficoHTML(datos.por_semana, "Sellos por semana, últimas 6 semanas");
    document.getElementById("grafico-horas").innerHTML = S.graficoHTML(datos.por_hora, "Visitas por hora del día");
    const maximo = Math.max(1, ...datos.top_recompensas.map((t) => t.total));
    document.getElementById("top-recompensas").innerHTML = datos.top_recompensas.length
      ? datos.top_recompensas
          .map(
            (t) => `<div><div class="fila-separada texto-pequeno"><strong>${esc(t.descripcion)}</strong><strong>${t.total}</strong></div>${S.barraHTML(S.porcentaje(t.total, maximo), `${t.descripcion}: ${t.total} canjes`)}</div>`
          )
          .join("")
      : '<p class="texto-suave">Aún no hay canjes.</p>';

    document.getElementById("exportar-stats").addEventListener("click", () => {
      const filas = [
        ["Indicador", "Valor"],
        ["Visitas con sello (30 días)", i.visitas],
        ["Clientes recurrentes (%)", i.recurrentes],
        ["Tasa de canje (%)", i.tasa_canje],
        ["Clientes nuevos (30 días)", i.nuevos],
        [],
        ["Semana", "Sellos"],
        ...datos.por_semana.map((s) => [s.etiqueta, s.valor]),
      ];
      const csv = filas.map((f) => f.join(";")).join("\n");
      const enlace = document.createElement("a");
      enlace.href = URL.createObjectURL(new Blob(["﻿" + csv], { type: "text/csv" }));
      enlace.download = "estadisticas-selloya.csv";
      enlace.click();
    });
  };

  /* ---------- Perfil del negocio ---------- */
  vistas["negocio-perfil"] = async () => {
    const formulario = document.getElementById("form-negocio");
    let negocio = await get("/api/negocio/perfil");
    function pintar(n) {
      formulario.nombre.value = n.nombre;
      formulario.categoria.value = n.categoria;
      formulario.direccion.value = n.direccion;
      formulario.telefono.value = n.telefono;
      formulario.horario.value = n.horario;
      document.querySelectorAll("[data-negocio-nombre], [data-usuario-nombre]").forEach((el) => (el.textContent = n.nombre));
      document.getElementById("perfil-sub").textContent = `${n.categoria} · en SelloYa desde ${S.fechaLarga(n.creado, true)}`;
      document.getElementById("perfil-imagen").src = n.imagen_url ? imagen(n.imagen_url) : "../img/sello-selloya.svg";
      document.getElementById("equipo-lista").innerHTML = `<li><div class="item">${S.avatarHTML({ nombre: n.responsable })}<span class="item-texto"><span class="item-titulo">${esc(n.responsable)}</span><span class="item-sub">Dueño(a) · ${esc(n.correo)}</span></span></div></li>`;
    }
    pintar(negocio);

    const guardar = async (cambios) => {
      negocio = await put("/api/negocio/perfil", {
        nombre: formulario.nombre.value.trim(),
        categoria: formulario.categoria.value,
        direccion: formulario.direccion.value.trim(),
        telefono: formulario.telefono.value.trim(),
        horario: formulario.horario.value.trim(),
        imagen_url: negocio.imagen_url,
        imagen_alt: negocio.imagen_alt || `Foto de ${negocio.nombre}`,
        ...cambios,
      });
      pintar(negocio);
    };

    S.alEnviar(formulario, async () => {
      await guardar({});
      S.toast("Cambios guardados.");
    });

    document.getElementById("foto-negocio").addEventListener("change", async (evento) => {
      const archivo = evento.target.files[0];
      if (!archivo) return;
      try {
        const r = await S.subirImagen(archivo);
        await guardar({ imagen_url: r.url, imagen_alt: `Foto de ${formulario.nombre.value.trim()}` });
        S.toast("Foto actualizada.");
      } catch (e) {
        S.toast(e.message, { error: true });
      }
    });
  };

  /* ---------- Plan y suscripción ---------- */
  vistas["negocio-plan"] = async () => {
    async function pintar() {
      const datos = await get("/api/negocio/plan");
      const actual = datos.actual;
      const uso = datos.uso;
      const medidor = (titulo, valor, maximo) => {
        if (maximo === null) return `<div><div class="fila-separada texto-pequeno"><strong>${titulo}</strong><span class="texto-suave">${valor} · ilimitado</span></div>${S.barraHTML(0, `${titulo}: ${valor}, sin límite`)}</div>`;
        const p = S.porcentaje(valor, maximo);
        return `<div><div class="fila-separada texto-pequeno"><strong>${titulo}</strong><span class="texto-suave">${valor} de ${maximo}</span></div>${S.barraHTML(p, `${titulo}: ${valor} de ${maximo}`, p >= 70 ? "barra-ambar" : "")}</div>`;
      };
      document.getElementById("plan-actual-caja").innerHTML = `
        <div class="fila"><span class="icono-caja">${ico("ticket")}</span><div style="flex:1"><p class="texto-suave texto-pequeno" style="margin:0">Plan actual</p><h2 id="plan-actual" style="font-size:1.25rem;margin:0">${esc(actual.nombre)} · ${S.dinero(actual.precio)} / mes</h2></div>
          ${datos.solicitado ? `<span class="insignia pendiente">Cambio a ${esc(datos.solicitado.nombre)} solicitado</span>` : '<span class="insignia ok">Activo</span>'}</div>
        <div class="rejilla-2">${medidor("Clientes", uso.clientes, actual.max_clientes)}${medidor("Promociones activas", uso.promociones_activas, actual.max_promociones)}</div>
        ${datos.solicitado ? `<p style="margin:0"><button class="btn btn-secundario btn-mini" type="button" id="cancelar-solicitud">${ico("cerrar")}<span>Cancelar solicitud</span></button></p>` : ""}`;

      document.getElementById("planes-lista").innerHTML = datos.planes
        .map((p) => {
          const esActual = p.id === actual.id;
          const esSolicitado = datos.solicitado && p.id === datos.solicitado.id;
          const beneficios = p.descripcion.split("·").map((b) => b.trim()).filter(Boolean);
          return `
          <article class="caja pila"${p.etiqueta === "Más elegido" ? ' style="border:2px solid var(--marca)"' : ""}>
            <div class="fila-separada"><h2 style="margin:0;font-size:1.3rem">${esc(p.nombre)}</h2>${p.etiqueta ? `<span class="insignia ${p.etiqueta === "Más elegido" ? "pendiente" : "gris"}">${esc(p.etiqueta)}</span>` : ""}</div>
            <div class="precio">${S.dinero(p.precio)} <small>/ mes</small></div>
            <ul class="pila" style="margin:0;padding:0;list-style:none;gap:.5rem">${beneficios.map((b) => `<li class="dato-icono" style="color:var(--tinta)"><span style="color:var(--ok)">${ico("check")}</span>${esc(b)}</li>`).join("")}</ul>
            ${esActual
              ? '<button class="btn btn-secundario btn-bloque" type="button" disabled>Plan actual</button>'
              : esSolicitado
                ? '<button class="btn btn-secundario btn-bloque" type="button" disabled>Solicitud enviada</button>'
                : `<button class="btn ${p.etiqueta === "Más elegido" ? "btn-primario" : "btn-secundario"} btn-bloque" type="button" data-plan="${p.id}" data-nombre="${esc(p.nombre)}" data-precio="${p.precio}">Cambiar a ${esc(p.nombre)}</button>`}
          </article>`;
        })
        .join("");

      document.getElementById("cancelar-solicitud")?.addEventListener("click", async () => {
        const r = await del("/api/negocio/plan/solicitud");
        S.toast(r.mensaje);
        pintar();
      });
    }
    await pintar();

    document.getElementById("planes-lista").addEventListener("click", async (evento) => {
      const boton = evento.target.closest("[data-plan]");
      if (!boton) return;
      const ok = await S.confirmar({
        titulo: `¿Cambiar al plan ${boton.dataset.nombre}?`,
        texto: `Pagarás ${S.dinero(boton.dataset.precio)} al mes desde que se active.`,
        confirmar: "Solicitar cambio",
        icono: "ticket",
        contenido: `<div class="aviso aviso-info">${ico("info")}<div class="aviso-texto"><strong>Sin pagos en línea por ahora</strong><p>Te contactamos para activar el plan y acordar el pago.</p></div></div>`,
      });
      if (!ok) return;
      try {
        const r = await post("/api/negocio/plan", { plan_id: Number(boton.dataset.plan) });
        S.toast(r.mensaje);
        pintar();
      } catch (e) {
        S.toast(e.message, { error: true });
      }
    });
  };
})();
