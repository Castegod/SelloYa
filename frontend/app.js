/* =====================================================
   SelloYa — interacciones de la interfaz (JavaScript sin librerías)
   1. Ajustes de accesibilidad guardados en el navegador
   2. Diálogos (<dialog>) que ya vienen en el HTML
   3. Mostrar u ocultar la contraseña
   4. Filtros (chips)
   5. Copiar texto y botones que se alternan
   La comunicación con el API está en js/api.js y en js/vistas-*.js
   ===================================================== */

/* ---------- 1. Ajustes de accesibilidad (CLI-10) ---------- */
const AJUSTES = ["texto-grande", "alto-contraste", "sin-animaciones"];

function leerAjustes() {
  try {
    return JSON.parse(localStorage.getItem("selloya-ajustes")) || {};
  } catch (error) {
    return {};
  }
}

function aplicarAjustes() {
  const ajustes = leerAjustes();
  AJUSTES.forEach((nombre) => {
    document.documentElement.classList.toggle(nombre, Boolean(ajustes[nombre]));
  });
}
aplicarAjustes();

document.addEventListener("DOMContentLoaded", () => {
  document.querySelectorAll("[data-ajuste]").forEach((interruptor) => {
    const nombre = interruptor.dataset.ajuste;
    interruptor.checked = Boolean(leerAjustes()[nombre]);
    interruptor.addEventListener("change", () => {
      const ajustes = leerAjustes();
      ajustes[nombre] = interruptor.checked;
      try {
        localStorage.setItem("selloya-ajustes", JSON.stringify(ajustes));
      } catch (error) {
        /* Si el navegador no permite guardar, el ajuste solo dura en esta página */
      }
      document.documentElement.classList.toggle(nombre, interruptor.checked);
    });
  });
});

/* Los siguientes comportamientos usan «delegación de eventos»: funcionan también
   con el contenido que se dibuja después con los datos del API. */
document.addEventListener("click", (evento) => {
  const objetivo = evento.target;

  /* ---------- 2. Diálogos ---------- */
  const abrir = objetivo.closest("[data-abrir]");
  if (abrir) {
    const dialogo = document.getElementById(abrir.dataset.abrir);
    if (dialogo && dialogo.showModal) dialogo.showModal();
    return;
  }
  const cerrar = objetivo.closest("[data-cerrar]");
  if (cerrar) {
    cerrar.closest("dialog")?.close();
    return;
  }
  if (objetivo.tagName === "DIALOG" && objetivo.dataset.fijo === undefined) {
    objetivo.close(); // Tocar fuera del diálogo también lo cierra (control y libertad)
    return;
  }
  const volver = objetivo.closest("[data-volver]");
  if (volver && document.referrer && history.length > 1) {
    evento.preventDefault();
    history.back();
    return;
  }

  /* ---------- 3. Mostrar u ocultar la contraseña ---------- */
  const verClave = objetivo.closest("[data-ver-clave]");
  if (verClave) {
    const campo = document.getElementById(verClave.dataset.verClave);
    const visible = campo.type === "text";
    campo.type = visible ? "password" : "text";
    verClave.textContent = visible ? "Mostrar" : "Ocultar";
    verClave.setAttribute("aria-pressed", String(!visible));
    return;
  }

  /* ---------- 4. Filtros (chips) ---------- */
  const chip = objetivo.closest(".chips .chip");
  if (chip) {
    const grupo = chip.closest(".chips");
    grupo.querySelectorAll(".chip").forEach((c) => c.setAttribute("aria-pressed", "false"));
    chip.setAttribute("aria-pressed", "true");
    const destino = grupo.dataset.filtra ? document.getElementById(grupo.dataset.filtra) : null;
    if (destino && chip.dataset.filtro) {
      const filtro = chip.dataset.filtro;
      destino.querySelectorAll("[data-categoria]").forEach((elemento) => {
        elemento.hidden = filtro !== "todas" && !elemento.dataset.categoria.split(" ").includes(filtro);
      });
    }
    grupo.dispatchEvent(new CustomEvent("filtro", { detail: chip.dataset.filtro }));
    return;
  }

  /* ---------- 5. Copiar y alternar ---------- */
  const copiar = objetivo.closest("[data-copiar]");
  if (copiar) {
    navigator.clipboard
      ?.writeText(copiar.dataset.copiar)
      .then(() => copiar.setAttribute("aria-label", "Código copiado"))
      .catch(() => {});
    return;
  }
  const alternar = objetivo.closest("[data-alternar]");
  if (alternar) {
    const activo = alternar.getAttribute("aria-pressed") === "true";
    alternar.setAttribute("aria-pressed", String(!activo));
    alternar.classList.toggle("btn-primario", !activo);
    alternar.classList.toggle("btn-secundario", activo);
  }
});
