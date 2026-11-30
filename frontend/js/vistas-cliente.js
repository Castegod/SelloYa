/* =====================================================
   SelloYa — portal del cliente (cada función dibuja una página con datos del API)
   ===================================================== */
(() => {
  const S = SelloYa;
  const { vistas, get, post, put, del, esc, ico, imagen } = S;

  const slug = (texto) =>
    texto.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, "-");
  const plural = { "Cafetería": "Cafeterías", "Panadería": "Panaderías", "Peluquería": "Peluquerías", "Restaurante": "Restaurantes", Otro: "Otros" };
  const parametro = (nombre) => new URLSearchParams(location.search).get(nombre);

  function textoFaltan(t) {
    if (t.completa) return `¡Completaste la tarjeta! ${t.negocio.recompensa}`;
    const unidad = t.negocio.categoria === "Peluquería" ? (t.faltan === 1 ? "visita" : "visitas") : t.faltan === 1 ? "sello" : "sellos";
    return `Faltan ${t.faltan} ${unidad} para: ${t.negocio.recompensa.toLowerCase()}`;
  }

  function tarjetaHTML(t) {
    const avance = S.porcentaje(t.sellos, t.meta);
    const n = t.negocio;
    return `
      <a class="caja caja-media caja-enlace" href="tarjeta.html?id=${t.id}">
        <img src="${esc(imagen(n.imagen_url))}" alt="${esc(n.imagen_alt)}" loading="lazy">
        <div class="caja-media-cuerpo">
          <div class="fila-separada"><h2 style="font-size:1.2rem;margin:0">${esc(n.nombre)}</h2><span class="insignia ${t.completa ? "ok" : "info"}">${t.sellos} / ${t.meta}</span></div>
          <p class="texto-suave texto-pequeno" style="margin:0">${esc(n.categoria)} · ${esc(n.direccion.split(",")[0])}</p>
          ${S.barraHTML(avance, `Progreso en ${n.nombre}: ${t.sellos} de ${t.meta}`, t.completa ? "barra-ok" : "")}
          <p class="dato-icono" style="color:var(--${t.completa ? "ok" : "acento"})">${ico(t.completa ? "regalo" : "estrella")}<span style="color:var(--tinta);font-weight:600">${esc(textoFaltan(t))}</span></p>
          <span class="enlace enlace-sin-linea">Ver tarjeta ${ico("flecha")}</span>
        </div>
      </a>`;
  }

  function promoHTML(p, conImagen = true) {
    return `
      <article class="caja caja-media promo" id="promo-${p.id}" data-categoria="${slug(p.negocio.categoria)}">
        ${conImagen && p.imagen_url ? `<img src="${esc(imagen(p.imagen_url))}" alt="${esc(p.imagen_alt)}" loading="lazy">` : ""}
        <div class="caja-media-cuerpo">
          <div class="fila"><span class="insignia ok">Vigente</span>${p.destacada ? '<span class="insignia pendiente">Destacada</span>' : ""}</div>
          <h2 style="font-size:1.2rem;margin:0">${esc(p.titulo)}</h2>
          ${p.descripcion ? `<p class="texto-suave texto-pequeno" style="margin:0">${esc(p.descripcion)}</p>` : ""}
          <p class="dato-icono">${ico("tienda")}${esc(p.negocio.nombre)}</p>
          <p class="dato-icono">${ico("calendario")}Hasta el ${S.fechaLarga(p.fin)}</p>
        </div>
      </article>`;
  }

  /* ---------- Mis tarjetas (inicio del cliente) ---------- */
  vistas["cliente-tarjetas"] = async () => {
    const [tarjetas, recompensas, promos, historial] = await Promise.all([
      get("/api/cliente/tarjetas"),
      get("/api/cliente/recompensas"),
      get("/api/cliente/promociones"),
      get("/api/cliente/historial"),
    ]);
    const disponibles = recompensas.disponibles.filter((r) => r.estado === "disponible");
    const resumen = document.getElementById("resumen-tarjetas");
    resumen.textContent = tarjetas.length
      ? `Tienes ${tarjetas.length} ${tarjetas.length === 1 ? "tarjeta activa" : "tarjetas activas"}` +
        (disponibles.length ? ` y ${disponibles.length} ${disponibles.length === 1 ? "recompensa lista" : "recompensas listas"} para canjear.` : ".")
      : "Aún no tienes tarjetas. Registra tu primer sello en un negocio de SelloYa.";

    // El aviso debe salir solo de recompensas que todavía se pueden canjear.
    // `recompensas.disponibles` también incluye las que ya están "solicitadas".
    const primera = disponibles[0];
    if (primera) {
      document.getElementById("aviso-recompensa").innerHTML = `
        <div class="aviso aviso-ok">${ico("regalo")}
          <div class="aviso-texto"><strong>Tu ${esc(primera.descripcion.toLowerCase())} está listo</strong><p>${esc(primera.negocio.nombre)} · Muéstralo en caja antes del ${S.fechaLarga(primera.vence)}.</p></div>
          <a class="btn btn-blanco btn-mini" href="recompensas.html"><span>Canjear</span></a>
        </div>`;
    }

    document.getElementById("lista-tarjetas").innerHTML = tarjetas.length
      ? tarjetas.map(tarjetaHTML).join("")
      : S.vacioHTML("Cuando registres tu primer sello, la tarjeta aparecerá aquí.");

    document.getElementById("promos-inicio").innerHTML = promos.length
      ? promos
          .slice(0, 2)
          .map(
            (p) => `<a class="caja promo-fila caja-enlace" href="promociones.html#promo-${p.id}">${p.imagen_url ? `<img src="${esc(imagen(p.imagen_url))}" alt="${esc(p.imagen_alt)}" loading="lazy">` : ""}<div><span class="insignia ok">Vigente</span><p><strong>${esc(p.titulo)}</strong></p><p class="texto-suave texto-pequeno">${esc(p.negocio.nombre)} · hasta el ${S.fechaLarga(p.fin)}</p></div></a>`
          )
          .join("")
      : S.vacioHTML("Tus negocios no tienen promociones vigentes en este momento.");

    const actividad = historial.movimientos.slice(0, 3);
    document.getElementById("actividad-reciente").innerHTML = actividad.length
      ? actividad
          .map(
            (m) => `<li><div class="item"><span class="icono-caja ${m.tipo === "sello" ? "verde" : ""}">${ico(m.tipo === "sello" ? "check" : "regalo")}</span><span class="item-texto"><span class="item-titulo">${esc(m.movimiento)} en ${esc(m.negocio)}</span><span class="item-sub">${S.fechaHora(m.fecha)} · ${esc(m.progreso)}</span></span></div></li>`
          )
          .join("")
      : `<li class="item texto-suave">Todavía no hay actividad.</li>`;
  };

  /* ---------- Detalle de una tarjeta ---------- */
  vistas["cliente-tarjeta"] = async () => {
    const id = parametro("id");
    const contenedor = document.getElementById("detalle-tarjeta");
    if (!id) {
      location.replace("tarjetas.html");
      return;
    }
    await S.cargar(contenedor, async () => {
      const t = await get(`/api/cliente/tarjetas/${id}`);
      const n = t.negocio;
      document.querySelectorAll("[data-titulo-negocio]").forEach((el) => (el.textContent = n.nombre));
      document.title = `${n.nombre} · SelloYa`;
      const pendiente = t.recompensa_pendiente;
      contenedor.innerHTML = `
        <div class="columnas">
          <div>
            <section class="caja caja-media" aria-labelledby="negocio-titulo">
              <img src="${esc(imagen(n.imagen_url))}" alt="${esc(n.imagen_alt)}" loading="lazy" style="height:15rem">
              <div class="caja-media-cuerpo" style="gap:1rem">
                <div class="fila"><span class="icono-caja">${ico("tienda")}</span><div style="flex:1"><h1 id="negocio-titulo" style="font-size:1.6rem;margin:0">${esc(n.nombre)}</h1><p class="texto-suave texto-pequeno" style="margin:0">${esc(n.categoria)} · ${esc(n.direccion)}${n.horario ? ` · ${esc(n.horario)}` : ""}</p></div></div>
                <div class="fila-separada"><h2 style="font-size:1.2rem;margin:0">Tu tarjeta</h2><strong style="color:var(--marca-osc)">${t.sellos} de ${t.meta} sellos</strong></div>
                ${S.sellosHTML(t.sellos, t.meta)}
                ${S.barraHTML(S.porcentaje(t.sellos, t.meta), "Progreso hacia la recompensa", t.completa ? "barra-ok" : "")}
                <p style="margin:0;font-weight:500">${t.completa ? `¡Completaste la tarjeta! Tu ${esc(n.recompensa.toLowerCase())} te espera.` : `Te faltan ${t.faltan} ${t.faltan === 1 ? "sello" : "sellos"} para: ${esc(n.recompensa.toLowerCase())}.`}</p>
                <div class="fila-botones">
                  ${pendiente
                    ? `<a class="btn btn-primario" href="${pendiente.estado === "solicitada" ? `canje.html?id=${pendiente.id}` : "recompensas.html"}">${ico("regalo")}<span>${pendiente.estado === "solicitada" ? "Ver código de canje" : "Canjear recompensa"}</span></a>`
                    : `<a class="btn btn-primario" href="registrar-sello.html">${ico("check")}<span>Registrar sello</span></a>`}
                  <a class="btn btn-secundario" href="https://maps.google.com/?q=${encodeURIComponent(n.direccion)}">${ico("ubicacion")}<span>Cómo llegar</span></a>
                  <a class="btn btn-secundario" href="reportar-sello.html?negocio=${n.id}">${ico("alerta")}<span>Reportar sellos</span></a>
                </div>
              </div>
            </section>
          </div>
          <div>
            <section class="caja pila">
              <div class="fila"><span class="icono-caja ambar">${ico("regalo")}</span><div><p class="texto-suave texto-pequeno" style="margin:0">Recompensa de esta tarjeta</p><h2 style="font-size:1.2rem;margin:0">${esc(n.recompensa)}</h2></div></div>
              <p class="texto-suave texto-pequeno">Se desbloquea al completar ${n.meta_sellos} sellos y es válida por ${n.vigencia_dias} días.</p>
            </section>
            <section class="caja">
              <div class="titulo-seccion"><h2 style="font-size:1.2rem">Promociones activas</h2><a class="enlace enlace-sin-linea" href="promociones.html">Ver todas</a></div>
              <ul class="lista">${t.promociones.length
                ? t.promociones.map((p) => `<li><a class="item" href="promociones.html#promo-${p.id}"><span class="item-texto"><span class="item-titulo">${esc(p.titulo)}</span><span class="item-sub">Hasta el ${S.fechaLarga(p.fin)}</span></span><span class="insignia ok">Vigente</span></a></li>`).join("")
                : '<li class="item texto-suave">Sin promociones por ahora.</li>'}</ul>
            </section>
            <section class="caja">
              <div class="titulo-seccion"><h2 style="font-size:1.2rem">Tus últimas visitas</h2><a class="enlace enlace-sin-linea" href="historial.html">Historial</a></div>
              <ul class="lista">${t.visitas.length
                ? t.visitas.map((v) => `<li><div class="item"><span style="color:var(--ok)">${ico("check")}</span><span class="item-texto"><span class="item-titulo">${S.fechaHora(v.fecha)}</span><span class="item-sub">${v.bienvenida ? "Sello de bienvenida" : `Sello ${v.numero}`}</span></span></div></li>`).join("")
                : '<li class="item texto-suave">Aún no hay visitas.</li>'}</ul>
            </section>
          </div>
        </div>`;
    });
  };

  /* ---------- Registrar sello ---------- */
  vistas["cliente-registrar-sello"] = () => {
    const formulario = document.getElementById("form-sello");
    const campo = document.getElementById("codigo");
    const contenedor = campo.closest(".campo");
    const ayuda = document.getElementById("codigo-ayuda");
    const sugerencia = document.getElementById("sugerencia");
    const error = document.getElementById("error-sello");
    const codigoUrl = parametro("codigo");
    if (codigoUrl) campo.value = codigoUrl;

    const limpiarError = () => {
      contenedor.classList.remove("campo-error");
      campo.removeAttribute("aria-invalid");
      error.hidden = true;
      sugerencia.hidden = true;
      ayuda.textContent = "Ejemplo: CAFE-4821";
    };

    async function enviar() {
      const codigo = campo.value.trim().toUpperCase();
      campo.value = codigo;
      limpiarError();
      if (!codigo) {
        campo.focus();
        return;
      }
      const boton = formulario.querySelector('[type="submit"]');
      boton.disabled = true;
      try {
        const resultado = await post("/api/cliente/sellos", { codigo });
        sessionStorage.setItem("selloya-ultimo-sello", JSON.stringify(resultado));
        location.href = `sello-registrado.html?tarjeta=${resultado.tarjeta.id}`;
      } catch (e) {
        contenedor.classList.add("campo-error");
        campo.setAttribute("aria-invalid", "true");
        ayuda.textContent = e.message;
        document.getElementById("error-sello-texto").textContent =
          e.estado === 404 ? "Tu progreso no cambió. Corrige el código e inténtalo de nuevo." : e.message;
        error.hidden = false;
        const sug = e.detalle?.sugerencia;
        if (sug) {
          sugerencia.dataset.codigo = sug.codigo;
          document.getElementById("sugerencia-texto").innerHTML = `¿Quisiste decir <strong>${esc(sug.codigo)}</strong> (${esc(sug.negocio)})? Usar este código`;
          sugerencia.hidden = false;
        }
        campo.focus();
      } finally {
        boton.disabled = false;
      }
    }

    formulario.addEventListener("submit", (evento) => {
      evento.preventDefault();
      enviar();
    });
    sugerencia.addEventListener("click", () => {
      campo.value = sugerencia.dataset.codigo;
      enviar();
    });
    document.getElementById("visor").addEventListener("click", (evento) => {
      evento.preventDefault();
      if (campo.value.trim()) enviar();
      else campo.focus();
    });
  };

  /* ---------- Reportar que un negocio dejó de entregar sellos ---------- */
  vistas["cliente-reportar-sello"] = async () => {
    const [tarjetas, reportes] = await Promise.all([
      get("/api/cliente/tarjetas"),
      get("/api/cliente/reportes-sellos"),
    ]);
    const seleccion = document.getElementById("negocio_id");
    const formulario = document.getElementById("form-reporte");
    const negocioUrl = parametro("negocio");
    seleccion.innerHTML =
      '<option value="">Selecciona un negocio</option>' +
      tarjetas.map((t) => `<option value="${t.negocio.id}">${esc(t.negocio.nombre)}</option>`).join("");
    if (negocioUrl && tarjetas.some((t) => String(t.negocio.id) === negocioUrl)) seleccion.value = negocioUrl;
    if (!tarjetas.length) {
      document.getElementById("reporte-aviso").innerHTML = S.vacioHTML(
        "Aún no tienes tarjetas. Registra un sello para poder reportar un negocio."
      );
    }

    function pintarReportes(lista) {
      document.getElementById("lista-reportes").innerHTML = lista.length
        ? lista
            .map(
              (r) => `<li><div class="item"><span class="icono-caja ambar">${ico("alerta")}</span><span class="item-texto"><span class="item-titulo">${esc(r.negocio)} · ${r.estado === "abierta" ? "En revisión" : "Resuelto"}</span><span class="item-sub">${S.fechaLarga(r.creada)} · ${esc(r.comentario)}</span></span><span class="insignia ${r.estado === "abierta" ? "pendiente" : "ok"}">${r.estado === "abierta" ? "Abierto" : "Resuelto"}</span></div></li>`
            )
            .join("")
        : '<li class="item texto-suave">Todavía no has reportado problemas con los sellos.</li>';
    }
    pintarReportes(reportes);

    S.alEnviar(formulario, async (datos) => {
      const respuesta = await post("/api/cliente/reportes-sellos", {
        negocio_id: Number(datos.negocio_id),
        ultimo_sello: datos.ultimo_sello || null,
        comentario: datos.comentario,
      });
      S.toast(respuesta.mensaje);
      formulario.reset();
      if (negocioUrl && tarjetas.some((t) => String(t.negocio.id) === negocioUrl)) seleccion.value = negocioUrl;
      pintarReportes(await get("/api/cliente/reportes-sellos"));
    });
  };

  /* ---------- Sello registrado ---------- */
  vistas["cliente-sello-registrado"] = async () => {
    const id = parametro("tarjeta");
    let resultado = null;
    try {
      resultado = JSON.parse(sessionStorage.getItem("selloya-ultimo-sello"));
    } catch {
      /* nada */
    }
    const t = await get(`/api/cliente/tarjetas/${id}`);
    const n = t.negocio;
    const ultimo = t.visitas[0];
    document.getElementById("ok-detalle").textContent = `${n.nombre} · ${ultimo ? S.fechaHora(ultimo.fecha).toLowerCase() : ""}`;
    document.getElementById("ok-sellos").innerHTML =
      S.sellosHTML(t.sellos, t.meta) + S.barraHTML(S.porcentaje(t.sellos, t.meta), "Progreso hacia la recompensa", t.completa ? "barra-ok" : "");
    const texto = document.getElementById("ok-texto");
    if (t.completa) {
      document.getElementById("ok-titulo").textContent = "¡Completaste tu tarjeta!";
      texto.textContent = `Ganaste: ${n.recompensa.toLowerCase()}. Encuéntrala en Recompensas.`;
    } else {
      const bienvenida = resultado?.sellos_sumados > 1 ? " (incluye tu sello de bienvenida)" : "";
      texto.textContent = `Llevas ${t.sellos} de ${t.meta}${bienvenida}. Te faltan ${t.faltan} ${t.faltan === 1 ? "sello" : "sellos"} para: ${n.recompensa.toLowerCase()}.`;
    }
    document.getElementById("ok-ver-tarjeta").href = t.completa ? "recompensas.html" : `tarjeta.html?id=${t.id}`;
    if (t.completa) document.querySelector("#ok-ver-tarjeta span").textContent = "Ver mi recompensa";
    sessionStorage.removeItem("selloya-ultimo-sello");
  };

  /* ---------- Recompensas ---------- */
  vistas["cliente-recompensas"] = async () => {
    const datos = await get("/api/cliente/recompensas");
    const { disponibles, en_progreso: progreso, canjeadas } = datos;

    document.getElementById("filtros-recompensas").innerHTML = [
      ["todas", "Todas"],
      ["disponibles", `Disponibles (${disponibles.length})`],
      ["progreso", `En progreso (${progreso.length})`],
      ["canjeadas", `Canjeadas (${datos.total_canjeadas})`],
    ]
      .map(([f, t], i) => `<li><button class="chip" type="button" aria-pressed="${i === 0}" data-filtro="${f}">${t}</button></li>`)
      .join("");

    document.getElementById("recompensas-disponibles").innerHTML = disponibles.length
      ? disponibles
          .map(
            (r) => `
        <article class="caja caja-media" style="border:2px solid var(--ok)">
          <img src="${esc(imagen(r.negocio.imagen_url))}" alt="${esc(r.negocio.imagen_alt)}" loading="lazy" style="height:13rem">
          <div class="caja-media-cuerpo">
            <div class="fila"><span class="insignia ok">${r.estado === "solicitada" ? "Canje en curso" : "Disponible"}</span><span class="insignia pendiente">Vence en ${r.dias_para_vencer} ${r.dias_para_vencer === 1 ? "día" : "días"}</span></div>
            <h2 style="margin:0">${esc(r.descripcion)}</h2>
            <p class="dato-icono">${ico("tienda")}${esc(r.negocio.nombre)} · completaste ${r.meta} de ${r.meta} sellos</p>
            <p style="margin:0">${r.estado === "solicitada"
              ? `<a class="btn btn-primario" href="canje.html?id=${r.id}">${ico("ticket")}<span>Ver código ${esc(r.codigo_canje)}</span></a>`
              : `<button class="btn btn-primario" type="button" data-canjear="${r.id}">${ico("ticket")}<span>Solicitar canje</span></button>`}</p>
          </div>
        </article>`
          )
          .join("")
      : S.vacioHTML("Aún no tienes recompensas disponibles. ¡Sigue sumando sellos!", "regalo");

    document.getElementById("recompensas-progreso").innerHTML = progreso.length
      ? progreso
          .map(
            (t) => `<li><a class="item" href="tarjeta.html?id=${t.id}"><span class="icono-caja">${ico("taza")}</span><span class="item-texto"><span class="item-titulo">${esc(t.negocio.recompensa)}</span><span class="item-sub">${esc(t.negocio.nombre)} · ${t.sellos} de ${t.meta} sellos</span></span>${ico("flecha")}</a>${S.barraHTML(S.porcentaje(t.sellos, t.meta), `${t.negocio.nombre}: ${t.sellos} de ${t.meta}`)}</li>`
          )
          .join("")
      : '<li class="item texto-suave">No tienes tarjetas en progreso.</li>';

    document.getElementById("recompensas-canjeadas").innerHTML = canjeadas.length
      ? canjeadas
          .map(
            (r) => `<li><div class="item"><span class="item-texto"><span class="item-titulo">${esc(r.descripcion)}</span><span class="item-sub">${esc(r.negocio.nombre)} · ${S.fechaLarga(r.entregada || r.vence)}</span></span><span class="insignia gris">${r.estado === "vencida" ? "Vencida" : "Canjeada"}</span></div></li>`
          )
          .join("")
      : '<li class="item texto-suave">Todavía no has canjeado recompensas.</li>';

    document.getElementById("recompensas-disponibles").addEventListener("click", async (evento) => {
      const boton = evento.target.closest("[data-canjear]");
      if (!boton) return;
      boton.disabled = true;
      try {
        const r = await post(`/api/cliente/recompensas/${boton.dataset.canjear}/canje`);
        location.href = `canje.html?id=${r.id}`;
      } catch (e) {
        S.toast(e.message, { error: true });
        boton.disabled = false;
      }
    });
  };

  /* ---------- Canje en curso ---------- */
  vistas["cliente-canje"] = async () => {
    const id = parametro("id");
    let intervalo;
    function pintar(r) {
      document.getElementById("canje-detalle").textContent = `${r.negocio.nombre} · ${r.descripcion}`;
      document.getElementById("canje-codigo").textContent = r.codigo_canje || "—";
      document.getElementById("canje-codigo-2").textContent = r.codigo_canje || "del canje";
      document.getElementById("canje-qr").alt = `Código QR del canje ${r.codigo_canje || ""}`;
      const entregado = r.estado === "canjeada";
      const check = ico("check");
      document.getElementById("canje-pasos").innerHTML = entregado
        ? `<li class="hecho"><span class="num">${check}</span>Solicitado</li><li class="hecho"><span class="num">${check}</span>En caja</li><li class="hecho actual" aria-current="step"><span class="num">${check}</span>Entregado</li>`
        : `<li class="hecho"><span class="num">${check}</span>Solicitado</li><li class="actual" aria-current="step"><span class="num">2</span>En caja</li><li><span class="num">3</span>Entregado</li>`;
      document.getElementById("canje-estado").innerHTML = entregado
        ? '<span class="insignia ok">Entregado</span>'
        : r.estado === "solicitada"
          ? '<span class="insignia pendiente">Pendiente de entrega</span>'
          : `<span class="insignia gris">${esc(r.estado)}</span>`;
      if (entregado) {
        document.getElementById("canje-ayuda").textContent = `¡Disfrútalo! ${r.negocio.nombre} confirmó la entrega y tu tarjeta empezó un nuevo ciclo.`;
        document.getElementById("cancelar-canje").hidden = true;
        clearInterval(intervalo);
      }
      if (r.estado === "disponible") location.replace("recompensas.html");
    }
    pintar(await get(`/api/cliente/canjes/${id}`));
    // Consulta el estado cada 5 segundos: cuando el negocio confirma, la pantalla cambia sola
    intervalo = setInterval(async () => {
      try {
        pintar(await get(`/api/cliente/canjes/${id}`));
      } catch {
        clearInterval(intervalo);
      }
    }, 5000);

    document.getElementById("cancelar-canje").addEventListener("click", async () => {
      const ok = await S.confirmar({
        titulo: "¿Cancelar la solicitud?",
        texto: "El código dejará de funcionar. Tu recompensa sigue disponible para canjearla después.",
        confirmar: "Sí, cancelar",
        peligro: true,
      });
      if (!ok) return;
      try {
        const r = await del(`/api/cliente/canjes/${id}`);
        S.irA("recompensas.html", r.mensaje);
      } catch (e) {
        S.toast(e.message, { error: true });
      }
    });
  };

  /* ---------- Promociones ---------- */
  vistas["cliente-promociones"] = async () => {
    await S.cargar("lista-promos", async (lista) => {
      const promos = await get("/api/cliente/promociones");
      const categorias = [...new Set(promos.map((p) => p.negocio.categoria))];
      document.getElementById("filtros-promos").innerHTML =
        `<li><button class="chip" type="button" aria-pressed="true" data-filtro="todas">Todas</button></li>` +
        categorias.map((c) => `<li><button class="chip" type="button" aria-pressed="false" data-filtro="${slug(c)}">${esc(plural[c] || c)}</button></li>`).join("");
      lista.innerHTML = promos.length
        ? promos.map((p) => promoHTML(p)).join("")
        : S.vacioHTML("Los negocios donde tienes tarjeta no tienen promociones vigentes.");
    });
  };

  /* ---------- Notificaciones ---------- */
  const ICONO_NOTIF = { promocion: ["etiqueta", "ambar"], recompensa: ["regalo", "verde"], sello: ["check", ""] };

  vistas["cliente-notificaciones"] = async () => {
    const lista = document.getElementById("notificaciones-items");
    async function pintar() {
      const notifs = await get("/api/cliente/notificaciones");
      lista.innerHTML = notifs.length
        ? notifs
            .map((n) => {
              const [icono, color] = ICONO_NOTIF[n.tipo] || ["campana", ""];
              return `<li data-categoria="${n.tipo}"><a class="item" href="${esc(n.enlace || "tarjetas.html")}?notificacion=${n.id}"><span class="icono-caja ${color}">${ico(icono)}</span><span class="item-texto"><span class="item-titulo">${esc(n.titulo)}</span><span class="item-sub">${S.hace(n.fecha)}${n.detalle ? ` · ${esc(n.detalle)}` : ""}</span></span>${n.leida ? "" : '<span class="insignia pendiente">Nueva</span>'}${ico("flecha")}</a></li>`;
            })
            .join("")
        : '<li class="item texto-suave">No tienes notificaciones.</li>';
      const hayNuevas = notifs.some((n) => !n.leida);
      document.querySelectorAll("[data-marcar-leidas]").forEach((b) => {
        b.disabled = !hayNuevas;
        b.querySelector("span").textContent = hayNuevas ? "Marcar todas como leídas" : "Todo está leído";
      });
    }
    await pintar();
    document.querySelectorAll("[data-marcar-leidas]").forEach((boton) =>
      boton.addEventListener("click", async () => {
        await put("/api/cliente/notificaciones/leidas");
        await pintar();
        await S.refrescarMenu();
        S.toast("Marcaste todas las notificaciones como leídas.");
      })
    );
  };

  /* ---------- Historial ---------- */
  vistas["cliente-historial"] = async () => {
    const datos = await get("/api/cliente/historial");
    const r = datos.resumen;
    const diferencia = r.sellos_mes - r.sellos_mes_pasado;
    document.getElementById("historial-resumen").innerHTML =
      S.indicadorHTML("check", "Sellos este mes", r.sellos_mes, r.sellos_mes_pasado || r.sellos_mes ? { texto: `${diferencia >= 0 ? "+" : ""}${diferencia} vs. mes pasado`, baja: diferencia < 0 } : null) +
      S.indicadorHTML("regalo", "Recompensas canjeadas", r.recompensas_canjeadas) +
      S.indicadorHTML("taza", "Negocio favorito", r.negocio_favorito || "—");

    document.getElementById("filtros-historial").innerHTML =
      `<li><button class="chip" type="button" aria-pressed="true" data-filtro="todas">Todos</button></li>` +
      datos.negocios.map((n) => `<li><button class="chip" type="button" aria-pressed="false" data-filtro="${slug(n)}">${esc(n)}</button></li>`).join("");

    document.getElementById("tabla-historial").innerHTML = datos.movimientos.length
      ? datos.movimientos
          .map(
            (m) => `<tr data-categoria="${slug(m.negocio)}"><td data-etiqueta="Fecha">${S.fechaHora(m.fecha)}</td><td data-etiqueta="Negocio">${esc(m.negocio)}</td><td data-etiqueta="Movimiento">${esc(m.movimiento)}</td><td data-etiqueta="Progreso">${esc(m.progreso)}</td><td data-etiqueta="Tipo"><span class="insignia ${m.tipo === "sello" ? "ok" : "info"}">${m.tipo === "sello" ? "Sello" : "Canje"}</span></td></tr>`
          )
          .join("")
      : '<tr><td colspan="5">Todavía no hay movimientos.</td></tr>';

    document.getElementById("descargar-historial").addEventListener("click", () => {
      const filas = [["Fecha", "Negocio", "Movimiento", "Progreso", "Tipo"], ...datos.movimientos.map((m) => [m.fecha.replace("T", " "), m.negocio, m.movimiento, m.progreso, m.tipo])];
      const csv = filas.map((f) => f.map((c) => `"${String(c).replace(/"/g, '""')}"`).join(";")).join("\n");
      const enlace = document.createElement("a");
      enlace.href = URL.createObjectURL(new Blob(["﻿" + csv], { type: "text/csv" }));
      enlace.download = "historial-selloya.csv";
      enlace.click();
    });
  };

  /* ---------- Perfil ---------- */
  vistas["cliente-perfil"] = async () => {
    const perfil = await get("/api/cliente/perfil");
    const formulario = document.getElementById("form-perfil");
    formulario.nombre.value = perfil.nombre;
    formulario.correo.value = perfil.correo;
    formulario.nacimiento.value = perfil.nacimiento || "";
    document.getElementById("perfil-correo").textContent = perfil.correo;
    document.querySelectorAll("[data-preferencia]").forEach((interruptor) => {
      interruptor.checked = Boolean(perfil[interruptor.name]);
    });

    S.alEnviar(formulario, async (datos) => {
      const actualizado = await put("/api/cliente/perfil", { nombre: datos.nombre, correo: datos.correo, nacimiento: datos.nacimiento || null });
      document.querySelectorAll("[data-usuario-nombre]").forEach((el) => (el.textContent = actualizado.nombre));
      document.getElementById("perfil-correo").textContent = actualizado.correo;
      S.toast("Cambios guardados.");
    });

    document.querySelectorAll("[data-preferencia]").forEach((interruptor) =>
      interruptor.addEventListener("change", async () => {
        const preferencias = {};
        document.querySelectorAll("[data-preferencia]").forEach((i) => (preferencias[i.name] = i.checked));
        try {
          await put("/api/cliente/perfil/notificaciones", preferencias);
          S.toast("Preferencias de notificaciones guardadas.");
        } catch (e) {
          interruptor.checked = !interruptor.checked;
          S.toast(e.message, { error: true });
        }
      })
    );

    const formClave = document.getElementById("form-clave");
    S.alEnviar(formClave, async (datos) => {
      const r = await put("/api/cliente/perfil/clave", datos);
      formClave.reset();
      formClave.closest("dialog").close();
      S.toast(r.mensaje);
    });

    document.getElementById("descargar-datos").addEventListener("click", async () => {
      const [datosPerfil, tarjetas, recompensas, historial] = await Promise.all([
        get("/api/cliente/perfil"), get("/api/cliente/tarjetas"), get("/api/cliente/recompensas"), get("/api/cliente/historial"),
      ]);
      const archivo = JSON.stringify({ perfil: datosPerfil, tarjetas, recompensas, historial }, null, 2);
      const enlace = document.createElement("a");
      enlace.href = URL.createObjectURL(new Blob([archivo], { type: "application/json" }));
      enlace.download = "mis-datos-selloya.json";
      enlace.click();
    });

    document.getElementById("eliminar-cuenta").addEventListener("click", async () => {
      const ok = await S.confirmar({
        titulo: "¿Eliminar tu cuenta?",
        texto: "Se borrarán tus tarjetas, sellos, recompensas y notificaciones. Esta acción no se puede deshacer.",
        confirmar: "Eliminar mi cuenta",
        peligro: true,
        icono: "basura",
      });
      if (!ok) return;
      try {
        await del("/api/cliente/perfil");
        S.sesion.cerrar();
        S.irA("../index.html", "Tu cuenta fue eliminada.");
      } catch (e) {
        S.toast(e.message, { error: true });
      }
    });
  };
})();
