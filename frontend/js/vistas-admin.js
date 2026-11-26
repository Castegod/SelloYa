/* =====================================================
   SelloYa — panel de administración (indicadores, negocios CRUD,
   planes CRUD, suscripciones y soporte)
   ===================================================== */
(() => {
  const S = SelloYa;
  const { vistas, get, post, put, patch, del, esc, ico, imagen } = S;
  const parametro = (nombre) => new URLSearchParams(location.search).get(nombre);

  const ESTADOS = {
    pendiente: ["pendiente", "Pendiente"],
    activo: ["ok", "Activo"],
    suspendido: ["pausa", "Suspendido"],
    rechazado: ["gris", "Rechazado"],
  };
  const PRIORIDAD = { alta: ["pausa", "Alta"], media: ["gris", "Media"], baja: ["gris", "Baja"] };
  const insignia = ([clase, texto]) => `<span class="insignia ${clase}">${esc(texto)}</span>`;

  function descargarCSV(nombre, filas) {
    const csv = filas.map((f) => f.map((c) => `"${String(c ?? "").replace(/"/g, '""')}"`).join(";")).join("\n");
    const enlace = document.createElement("a");
    enlace.href = URL.createObjectURL(new Blob(["﻿" + csv], { type: "text/csv" }));
    enlace.download = nombre;
    enlace.click();
  }

  /* ---------- Indicadores ---------- */
  vistas["admin-indicadores"] = async () => {
    const d = await get("/api/admin/indicadores");
    document.getElementById("fecha-hoy").textContent = `Estado de SelloYa hoy, ${S.fechaLarga(new Date(), true)}.`;
    document.getElementById("indicadores-admin").innerHTML =
      S.indicadorHTML("tienda", "Negocios activos", d.negocios_activos, d.negocios_activos_mes ? { texto: `+${d.negocios_activos_mes} este mes` } : null) +
      S.indicadorHTML("reloj", "Pendientes de aprobar", d.pendientes) +
      S.indicadorHTML("usuarios", "Clientes registrados", d.clientes.toLocaleString("es-CO"), d.clientes_mes ? { texto: `+${d.clientes_mes} este mes` } : null) +
      S.indicadorHTML("ticket", "Ingreso mensual (MRR)", S.dinero(d.mrr));
    document.getElementById("grafico-meses").innerHTML = S.graficoHTML(d.sellos_por_mes, "Sellos registrados por mes");
    const total = d.por_plan.reduce((a, p) => a + p.negocios, 0);
    document.getElementById("por-plan-lista").innerHTML = d.por_plan
      .map(
        (p) => `<div><div class="fila-separada texto-pequeno"><strong>${esc(p.plan)}</strong><span class="texto-suave">${p.negocios} ${p.negocios === 1 ? "negocio" : "negocios"}</span></div>${S.barraHTML(S.porcentaje(p.negocios, total), `${p.plan}: ${p.negocios} negocios`)}</div>`
      )
      .join("");

    const enlaces = { solicitud: (a) => `solicitud.html?id=${a.id}`, plan: (a) => `solicitud.html?id=${a.id}`, incidencia: (a) => `incidencia.html?id=${a.id}` };
    const iconos = { solicitud: ["tienda", "ambar"], plan: ["ticket", "ambar"], incidencia: ["alerta", "rojo"] };
    document.getElementById("lista-atencion").innerHTML = d.atencion.length
      ? d.atencion
          .map((a) => {
            const [icono, color] = iconos[a.tipo];
            return `<li><a class="item" href="${enlaces[a.tipo](a)}"><span class="icono-caja ${color}">${ico(icono)}</span><span class="item-texto"><span class="item-titulo">${esc(a.titulo)}</span><span class="item-sub">${a.fecha ? `${esc(S.fechaHora(a.fecha))} · ` : ""}${esc(a.detalle)}</span></span>${ico("flecha")}</a></li>`;
          })
          .join("")
      : '<li class="item texto-suave">Todo al día. No hay pendientes.</li>';

    document.getElementById("exportar-informe").addEventListener("click", () =>
      descargarCSV("informe-selloya.csv", [
        ["Indicador", "Valor"],
        ["Negocios activos", d.negocios_activos],
        ["Pendientes de aprobar", d.pendientes],
        ["Clientes registrados", d.clientes],
        ["MRR (COP)", d.mrr],
        [],
        ["Mes", "Sellos"],
        ...d.sellos_por_mes.map((m) => [m.etiqueta, m.valor]),
      ])
    );
  };

  /* ---------- Negocios ---------- */
  vistas["admin-negocios"] = async () => {
    const { negocios, conteo } = await get("/api/admin/negocios");
    document.getElementById("filtros-negocios").innerHTML = [
      ["todas", `Todos (${conteo.todos})`],
      ["pendiente", `Pendientes (${conteo.pendiente})`],
      ["activo", `Activos (${conteo.activo})`],
      ["suspendido", `Suspendidos (${conteo.suspendido})`],
      ["rechazado", `Rechazados (${conteo.rechazado})`],
    ]
      .map(([f, t], i) => `<li><button class="chip" type="button" aria-pressed="${i === 0}" data-filtro="${f}">${t}</button></li>`)
      .join("");
    document.getElementById("tabla-negocios").innerHTML = negocios.length
      ? negocios
          .map(
            (n) => `<tr data-categoria="${n.estado}">
              <td data-etiqueta="Negocio"><span class="celda-foto">${n.imagen_url ? `<img src="${esc(imagen(n.imagen_url))}" alt="" loading="lazy">` : ""}${esc(n.nombre)}</span></td>
              <td data-etiqueta="Categoría">${esc(n.categoria)}</td>
              <td data-etiqueta="Plan">${esc(n.plan.nombre)}${n.plan_solicitado ? ` <span class="insignia pendiente">→ ${esc(n.plan_solicitado.nombre)}</span>` : ""}</td>
              <td data-etiqueta="Estado">${insignia(ESTADOS[n.estado])}</td>
              <td data-etiqueta="Acción"><a class="btn ${n.estado === "pendiente" ? "btn-primario" : "btn-secundario"} btn-mini" href="solicitud.html?id=${n.id}" aria-label="${n.estado === "pendiente" ? "Revisar" : "Ver"} ${esc(n.nombre)}"><span>${n.estado === "pendiente" ? "Revisar" : "Ver"}</span></a></td>
            </tr>`
          )
          .join("")
      : '<tr><td colspan="5">No hay negocios registrados.</td></tr>';
  };

  /* ---------- Detalle de negocio / solicitud ---------- */
  vistas["admin-solicitud"] = async () => {
    const id = parametro("id");
    if (!id) {
      location.replace("negocios.html");
      return;
    }
    const planes = await get("/api/admin/planes");
    const contenedor = document.getElementById("detalle-negocio");

    async function pintar() {
      const n = await get(`/api/admin/negocios/${id}`);
      const pendiente = n.estado === "pendiente";
      document.getElementById("negocio-etiqueta").textContent = pendiente ? "Solicitud de registro" : "Negocio";
      document.getElementById("negocio-titulo").textContent = n.nombre;
      document.getElementById("negocio-sub").textContent = pendiente
        ? `Recibida ${S.fechaHora(n.creado).toLowerCase()} · Plan solicitado: ${(n.plan_solicitado || n.plan).nombre}`
        : `${ESTADOS[n.estado][1]} · Plan ${n.plan.nombre}${n.plan_solicitado ? ` (pidió ${n.plan_solicitado.nombre})` : ""} · ${n.clientes} clientes`;
      document.title = `${n.nombre} · SelloYa`;
      document.querySelectorAll("[data-ruta-actual]").forEach((el) => (el.textContent = n.nombre));

      let acciones = "";
      if (pendiente || n.estado === "rechazado") {
        acciones += `<button class="btn btn-primario btn-bloque" type="button" data-accion="aprobar">${ico("check")}<span>Aprobar negocio</span></button>`;
      }
      if (pendiente) acciones += `<button class="btn btn-secundario btn-bloque" type="button" data-accion="rechazar">${ico("cerrar")}<span>Rechazar solicitud</span></button>`;
      if (n.estado === "activo" && n.plan_solicitado) {
        acciones += `<button class="btn btn-primario btn-bloque" type="button" data-accion="activar-plan">${ico("ticket")}<span>Activar plan ${esc(n.plan_solicitado.nombre)}</span></button>`;
      }
      if (n.estado === "activo") acciones += `<button class="btn btn-secundario btn-bloque" type="button" data-accion="suspender">${ico("pausa")}<span>Suspender negocio</span></button>`;
      if (n.estado === "suspendido") acciones += `<button class="btn btn-primario btn-bloque" type="button" data-accion="reactivar">${ico("check")}<span>Reactivar negocio</span></button>`;
      acciones += `<button class="btn btn-secundario btn-bloque" type="button" data-abrir="dialogo-editar">${ico("editar")}<span>Editar datos</span></button>`;
      acciones += `<button class="btn btn-peligro btn-bloque" type="button" data-accion="eliminar">${ico("basura")}<span>Eliminar negocio</span></button>`;

      contenedor.innerHTML = `
        <div class="columnas">
          <div>
            <section class="caja" aria-labelledby="datos-negocio">
              <h2 id="datos-negocio" style="font-size:1.2rem">Datos del negocio</h2>
              <dl class="datos">
                <div><dt>Responsable</dt><dd>${esc(n.responsable)}</dd></div>
                <div><dt>Categoría</dt><dd>${esc(n.categoria)}</dd></div>
                <div><dt>Dirección</dt><dd>${esc(n.direccion || "—")}</dd></div>
                <div><dt>Teléfono</dt><dd>${esc(n.telefono || "—")}</dd></div>
                <div><dt>Correo</dt><dd>${esc(n.correo)}</dd></div>
                <div><dt>Recompensa</dt><dd>${esc(n.recompensa)} cada ${n.meta_sellos} sellos</dd></div>
                <div><dt>Código</dt><dd>${esc(n.codigo)}</dd></div>
                <div><dt>Estado</dt><dd>${insignia(ESTADOS[n.estado])}</dd></div>
                ${n.motivo_rechazo ? `<div><dt>Motivo de rechazo</dt><dd>${esc(n.motivo_rechazo)}</dd></div>` : ""}
              </dl>
            </section>
            <section class="caja pila" aria-labelledby="verificacion">
              <h2 id="verificacion" style="font-size:1.2rem;margin:0">Verificación</h2>
              <p class="dato-icono" style="color:var(--tinta)"><span style="color:var(--ok)">${ico("check")}</span>Cuenta creada con ${esc(n.correo)}</p>
              <p class="dato-icono" style="color:var(--tinta)"><span style="color:var(--${n.direccion ? "ok" : "acento"})">${ico(n.direccion ? "check" : "reloj")}</span>${n.direccion ? "Dirección registrada" : "Falta la dirección"}</p>
              <p class="dato-icono" style="color:var(--tinta)"><span style="color:var(--acento)">${ico("reloj")}</span>RUT pendiente (opcional en esta fase)</p>
            </section>
          </div>
          <div>
            ${n.imagen_url
              ? `<figure class="caja caja-media" style="margin:0"><img src="${esc(imagen(n.imagen_url))}" alt="${esc(n.imagen_alt)}" loading="lazy"><figcaption class="caja-media-cuerpo texto-pequeno"><span class="texto-suave">Foto de portada enviada por el negocio</span>${n.imagen_alt ? "Incluye texto alternativo para lectores de pantalla." : "Falta el texto alternativo."}</figcaption></figure>`
              : `<section class="caja">${S.vacioHTML("El negocio todavía no subió una foto de portada.")}</section>`}
            <section class="caja pila" aria-labelledby="decision">
              <h2 id="decision" style="font-size:1.2rem;margin:0">${pendiente ? "Decisión" : "Acciones"}</h2>
              <p class="texto-suave texto-pequeno" style="margin:0">${pendiente ? "Al aprobar, el negocio puede iniciar sesión y generar su QR." : "Los cambios se aplican de inmediato."}</p>
              ${acciones}
            </section>
          </div>
        </div>
        <dialog class="dialogo dialogo-ancho" id="dialogo-editar" aria-labelledby="dialogo-editar-titulo">
          <h2 id="dialogo-editar-titulo">Editar ${esc(n.nombre)}</h2>
          <form class="formulario" id="form-editar" method="post" novalidate>
            <div class="campo"><label for="ed-nombre">Nombre</label><div class="campo-control sin-icono"><input id="ed-nombre" name="nombre" type="text" value="${esc(n.nombre)}" required minlength="2"></div></div>
            <div class="rejilla-2" style="gap:1rem">
              <div class="campo"><label for="ed-categoria">Categoría</label><div class="campo-control sin-icono"><select id="ed-categoria" name="categoria">${["Cafetería", "Panadería", "Peluquería", "Restaurante", "Otro"].map((c) => `<option${c === n.categoria ? " selected" : ""}>${c}</option>`).join("")}</select></div></div>
              <div class="campo"><label for="ed-plan">Plan</label><div class="campo-control sin-icono"><select id="ed-plan" name="plan_id">${planes.map((p) => `<option value="${p.id}"${p.id === n.plan.id ? " selected" : ""}>${esc(p.nombre)}</option>`).join("")}</select></div></div>
              <div class="campo"><label for="ed-estado">Estado</label><div class="campo-control sin-icono"><select id="ed-estado" name="estado">${Object.entries(ESTADOS).map(([v, [, t]]) => `<option value="${v}"${v === n.estado ? " selected" : ""}>${t}</option>`).join("")}</select></div></div>
              <div class="campo"><label for="ed-telefono">Teléfono</label><div class="campo-control sin-icono"><input id="ed-telefono" name="telefono" type="tel" value="${esc(n.telefono)}"></div></div>
            </div>
            <div class="campo"><label for="ed-direccion">Dirección</label><div class="campo-control sin-icono"><input id="ed-direccion" name="direccion" type="text" value="${esc(n.direccion)}"></div></div>
            <div class="campo"><label for="ed-horario">Horario</label><div class="campo-control sin-icono"><input id="ed-horario" name="horario" type="text" value="${esc(n.horario)}"></div></div>
            <div class="fila-botones"><button class="btn btn-secundario" type="button" data-cerrar>Cancelar</button><button class="btn btn-primario" type="submit">Guardar cambios</button></div>
          </form>
        </dialog>`;

      S.alEnviar(document.getElementById("form-editar"), async (datos) => {
        await put(`/api/admin/negocios/${id}`, {
          ...datos,
          plan_id: Number(datos.plan_id),
          imagen_url: n.imagen_url,
          imagen_alt: n.imagen_alt,
        });
        document.getElementById("dialogo-editar").close();
        S.toast("Cambios guardados.");
        pintar();
      });
      return n;
    }

    let negocio = await pintar();

    contenedor.addEventListener("click", async (evento) => {
      const boton = evento.target.closest("[data-accion]");
      if (!boton) return;
      const accion = boton.dataset.accion;
      negocio = await get(`/api/admin/negocios/${id}`);
      try {
        if (accion === "aprobar") {
          const r = await post(`/api/admin/negocios/${id}/aprobar`);
          S.irA("negocios.html", r.mensaje);
          return;
        }
        if (accion === "rechazar") {
          const dialogo = await S.confirmar({
            titulo: "Rechazar la solicitud",
            texto: `${negocio.nombre} recibirá un correo con el motivo. Podrá corregir los datos y enviarla de nuevo.`,
            confirmar: "Rechazar y notificar",
            peligro: true,
            icono: "cerrar",
            contenido: `<div class="formulario"><div class="campo"><label for="motivo">Motivo</label><div class="campo-control sin-icono"><select id="motivo"><option>Dirección o datos incompletos</option><option>Negocio duplicado</option><option>Categoría no admitida</option></select></div></div>
              <div class="campo"><label for="mensaje-rechazo">Mensaje para el negocio</label><textarea id="mensaje-rechazo" rows="4">Hola, ${esc(negocio.responsable.split(" ")[0])}: </textarea></div></div>`,
          });
          if (!dialogo) return;
          const r = await post(`/api/admin/negocios/${id}/rechazar`, {
            motivo: dialogo.querySelector("#motivo").value,
            mensaje: dialogo.querySelector("#mensaje-rechazo").value,
          });
          S.irA("negocios.html", r.mensaje);
          return;
        }
        if (accion === "eliminar") {
          const ok = await S.confirmar({
            titulo: `¿Eliminar ${negocio.nombre}?`,
            texto: `Se borrarán el negocio, la cuenta de ${negocio.responsable}, sus ${negocio.clientes} tarjetas de clientes y sus promociones. No se puede deshacer.`,
            confirmar: "Eliminar definitivamente",
            peligro: true,
            icono: "basura",
          });
          if (!ok) return;
          const r = await del(`/api/admin/negocios/${id}`);
          S.irA("negocios.html", r.mensaje);
          return;
        }
        if (accion === "suspender") {
          const ok = await S.confirmar({
            titulo: `¿Suspender ${negocio.nombre}?`,
            texto: "El negocio no podrá entrar a su portal y sus clientes no podrán sumar sellos hasta que lo reactives.",
            confirmar: "Suspender",
            peligro: true,
            icono: "pausa",
          });
          if (!ok) return;
        }
        const r = await post(`/api/admin/negocios/${id}/${accion}`);
        S.toast(r.mensaje);
        await pintar();
        await S.refrescarMenu();
      } catch (e) {
        S.toast(e.message, { error: true });
      }
    });
  };

  /* ---------- Planes y suscripciones ---------- */
  vistas["admin-planes"] = async () => {
    const dialogo = document.getElementById("dialogo-plan");
    const formulario = document.getElementById("form-plan");
    let planes = [];
    let editando = null;

    async function pintar() {
      planes = await get("/api/admin/planes");
      document.getElementById("planes-admin").innerHTML = planes
        .map((p) => {
          const limites = [p.max_clientes ? `${p.max_clientes} clientes` : "Clientes ilimitados", p.max_promociones === null ? "promociones ilimitadas" : `${p.max_promociones} ${p.max_promociones === 1 ? "promoción" : "promociones"}`];
          if (p.permite_destacar) limites.push("destacadas");
          return `
          <article class="caja pila">
            <div class="fila-separada"><h2 style="margin:0;font-size:1.3rem">${esc(p.nombre)}</h2>${p.activo ? '<span class="insignia ok">Activo</span>' : '<span class="insignia gris">Inactivo</span>'}</div>
            <div class="precio">${S.dinero(p.precio)} <small>/ mes</small></div>
            <p style="margin:0;color:var(--marca-osc);font-weight:600">${p.negocios} ${p.negocios === 1 ? "negocio" : "negocios"}</p>
            <p class="texto-suave texto-pequeno" style="margin:0">${esc(limites.join(" · "))}</p>
            <p class="fila" style="margin:0;gap:.5rem">
              <button class="btn btn-secundario btn-mini" type="button" data-editar="${p.id}">${ico("editar")}<span>Editar plan</span></button>
              <button class="btn btn-secundario btn-mini" type="button" data-borrar="${p.id}" aria-label="Eliminar el plan ${esc(p.nombre)}">${ico("basura")}<span>Eliminar</span></button>
            </p>
          </article>`;
        })
        .join("");

      const subs = await get("/api/admin/suscripciones");
      const ESTADO_SUB = { activa: ["ok", "Activa"], suspendida: ["pausa", "Suspendida"], por_cambiar: ["pendiente", "Cambio solicitado"] };
      document.getElementById("tabla-suscripciones").innerHTML = subs.length
        ? subs
            .map(
              (s) => `<tr><td data-etiqueta="Negocio">${esc(s.negocio)}</td><td data-etiqueta="Plan">${esc(s.plan)}${s.plan_solicitado ? ` → ${esc(s.plan_solicitado)}` : ""}</td><td data-etiqueta="Desde">${S.fechaCorta(s.desde)}</td><td data-etiqueta="Próximo cobro">${s.estado === "suspendida" ? "Vencido" : S.fechaCorta(s.proximo_cobro)}</td><td data-etiqueta="Estado">${insignia(ESTADO_SUB[s.estado])}</td>
              <td data-etiqueta="Acción">${s.plan_solicitado ? `<button class="btn btn-primario btn-mini" type="button" data-activar="${s.negocio_id}">Activar ${esc(s.plan_solicitado)}</button>` : `<a class="btn btn-secundario btn-mini" href="solicitud.html?id=${s.negocio_id}" aria-label="Ver ${esc(s.negocio)}"><span>Ver</span></a>`}</td></tr>`
            )
            .join("")
        : '<tr><td colspan="6">No hay suscripciones.</td></tr>';
    }
    await pintar();

    function abrir(plan) {
      editando = plan;
      formulario.reset();
      document.getElementById("dialogo-plan-titulo").textContent = plan ? `Editar plan ${plan.nombre}` : "Nuevo plan";
      if (plan) {
        formulario.nombre.value = plan.nombre;
        formulario.precio.value = plan.precio;
        formulario.etiqueta.value = plan.etiqueta;
        formulario.max_clientes.value = plan.max_clientes ?? "";
        formulario.max_promociones.value = plan.max_promociones ?? "";
        formulario.descripcion.value = plan.descripcion;
        formulario.permite_destacar.checked = plan.permite_destacar;
        formulario.activo.checked = plan.activo;
      }
      S.errorFormulario(formulario, "");
      dialogo.showModal();
    }

    document.getElementById("nuevo-plan").addEventListener("click", () => abrir(null));
    S.alEnviar(formulario, async (datos) => {
      const cuerpo = {
        nombre: datos.nombre,
        precio: Number(datos.precio),
        etiqueta: datos.etiqueta,
        max_clientes: datos.max_clientes ? Number(datos.max_clientes) : null,
        max_promociones: datos.max_promociones === "" ? null : Number(datos.max_promociones),
        descripcion: datos.descripcion,
        permite_destacar: datos.permite_destacar,
        activo: datos.activo,
      };
      if (editando) await put(`/api/admin/planes/${editando.id}`, cuerpo);
      else await post("/api/admin/planes", cuerpo);
      dialogo.close();
      S.toast(editando ? `Plan ${cuerpo.nombre} actualizado.` : `Plan ${cuerpo.nombre} creado.`);
      pintar();
    });

    document.querySelector("main").addEventListener("click", async (evento) => {
      const editar = evento.target.closest("[data-editar]");
      if (editar) return abrir(planes.find((p) => p.id === Number(editar.dataset.editar)));
      const borrar = evento.target.closest("[data-borrar]");
      if (borrar) {
        const plan = planes.find((p) => p.id === Number(borrar.dataset.borrar));
        const ok = await S.confirmar({
          titulo: `¿Eliminar el plan ${plan.nombre}?`,
          texto: "Solo se pueden eliminar planes que ningún negocio usa ni pidió.",
          confirmar: "Eliminar plan",
          peligro: true,
          icono: "basura",
        });
        if (!ok) return;
        try {
          const r = await del(`/api/admin/planes/${plan.id}`);
          S.toast(r.mensaje);
          pintar();
        } catch (e) {
          S.toast(e.message, { error: true });
        }
        return;
      }
      const activar = evento.target.closest("[data-activar]");
      if (activar) {
        try {
          const r = await post(`/api/admin/negocios/${activar.dataset.activar}/activar-plan`);
          S.toast(r.mensaje);
          pintar();
        } catch (e) {
          S.toast(e.message, { error: true });
        }
      }
    });
  };

  /* ---------- Soporte ---------- */
  vistas["admin-soporte"] = async () => {
    const { incidencias, resumen } = await get("/api/admin/incidencias");
    const minutos = resumen.tiempo_medio_minutos;
    const tiempo = minutos === null ? "—" : minutos >= 60 ? `${Math.floor(minutos / 60)} h ${minutos % 60} min` : `${minutos} min`;
    document.getElementById("indicadores-soporte").innerHTML =
      S.indicadorHTML("alerta", "Abiertas", resumen.abiertas) +
      S.indicadorHTML("check", "Resueltas este mes", resumen.resueltas_mes) +
      S.indicadorHTML("reloj", "Tiempo medio de respuesta", tiempo);
    document.getElementById("tabla-incidencias").innerHTML = incidencias.length
      ? incidencias
          .map(
            (i) => `<tr><td data-etiqueta="Reportó">${esc(i.reporto)}</td><td data-etiqueta="Descripción">${esc(i.asunto)}</td><td data-etiqueta="Prioridad">${insignia(PRIORIDAD[i.prioridad])}</td><td data-etiqueta="Estado">${i.estado === "abierta" ? '<span class="insignia pendiente">Abierta</span>' : '<span class="insignia ok">Resuelta</span>'}</td>
            <td data-etiqueta="Acción"><a class="btn ${i.estado === "abierta" ? "btn-primario" : "btn-secundario"} btn-mini" href="incidencia.html?id=${i.id}" aria-label="${i.estado === "abierta" ? "Responder" : "Ver"} incidencia #${i.id}"><span>${i.estado === "abierta" ? "Responder" : "Ver"}</span></a></td></tr>`
          )
          .join("")
      : '<tr><td colspan="5">No hay incidencias.</td></tr>';
  };

  /* ---------- Incidencia ---------- */
  vistas["admin-incidencia"] = async () => {
    const id = parametro("id");
    if (!id) {
      location.replace("soporte.html");
      return;
    }
    let incidencia;
    function pintar(i) {
      incidencia = i;
      document.getElementById("inc-etiqueta").textContent = `Incidencia #${i.id}`;
      document.getElementById("inc-titulo").textContent = i.asunto;
      document.getElementById("inc-sub").textContent = `${i.reporto} · ${i.estado === "abierta" ? "abierta" : "resuelta"} ${S.hace(i.estado === "abierta" ? i.creada : i.resuelta).toLowerCase()}`;
      document.title = `Incidencia #${i.id} · SelloYa`;
      document.querySelectorAll("[data-ruta-actual]").forEach((el) => (el.textContent = `Incidencia #${i.id}`));
      document.getElementById("inc-mensajes").innerHTML = i.mensajes
        .map(
          (m) => `<article class="mensaje${m.interno ? " interno" : m.es_equipo ? " equipo" : ""}"><header><strong>${esc(m.autor)}</strong><time datetime="${esc(m.fecha)}">${S.fechaHora(m.fecha)}</time></header><p>${esc(m.texto)}</p></article>`
        )
        .join("");
      document.getElementById("inc-detalles").innerHTML = `
        <div><dt>Estado</dt><dd>${i.estado === "abierta" ? '<span class="insignia pendiente">Abierta</span>' : '<span class="insignia ok">Resuelta</span>'}</dd></div>
        <div><dt>Prioridad</dt><dd><label class="sr" for="inc-prioridad">Prioridad</label><select id="inc-prioridad">${Object.entries(PRIORIDAD).map(([v, [, t]]) => `<option value="${v}"${v === i.prioridad ? " selected" : ""}>${t}</option>`).join("")}</select></dd></div>
        <div><dt>Asignada a</dt><dd>${esc(i.asignada_a || "Sin asignar")}</dd></div>
        <div><dt>Correo</dt><dd>${esc(i.correo || "—")}</dd></div>
        ${i.negocio ? `<div><dt>Plan</dt><dd>${esc(i.negocio.plan)}${i.negocio.estado !== "activo" ? ` (${esc(i.negocio.estado)})` : ""}</dd></div>` : ""}
        <div><dt>Canal</dt><dd>${esc(i.canal)}</dd></div>`;
      document.querySelector("#cambiar-estado span").textContent = i.estado === "abierta" ? "Marcar como resuelta" : "Reabrir incidencia";
      document.getElementById("inc-prioridad").addEventListener("change", async (e) => {
        const r = await patch(`/api/admin/incidencias/${id}`, { prioridad: e.target.value });
        S.toast(`Prioridad cambiada a ${PRIORIDAD[e.target.value][1].toLowerCase()}.`);
        pintar(r.incidencia);
      });
    }
    pintar(await get(`/api/admin/incidencias/${id}`));

    const formulario = document.getElementById("form-respuesta");
    S.alEnviar(formulario, async (datos) => {
      const r = await post(`/api/admin/incidencias/${id}/mensajes`, { texto: datos.texto, interno: datos.interno });
      formulario.reset();
      pintar(r.incidencia);
      S.toast(r.mensaje);
    });

    document.getElementById("cambiar-estado").addEventListener("click", async () => {
      const nuevo = incidencia.estado === "abierta" ? "resuelta" : "abierta";
      const r = await patch(`/api/admin/incidencias/${id}`, { estado: nuevo });
      pintar(r.incidencia);
      S.toast(r.mensaje);
      S.refrescarMenu();
    });
  };
})();
