/* ============================================================
   SISTEMA WEB APT | Autobuses Pullman Tours
   Archivo: scripts3.js (v4: ajustado al plan de pruebas)
   ============================================================ */

/* ---BLOQUE 1: CONSTANTES Y CONFIGURACIÓN GLOBAL--- */
const DESTINOS = {
    "Valle de Bravo": { precio: 1500, tema: "tema-natural", titulo: "Valle de Bravo — Escapada natural", img: "valle.png" },
    "Taxco": { precio: 850, tema: "tema-cultural", titulo: "Taxco — Pueblo mágico colonial", img: "taxco.png" },
    "Puebla": { precio: 700, tema: "tema-cultural", titulo: "Puebla — Capital gastronómica", img: "puebla.png" },
    "Acapulco": { precio: 2300, tema: "tema-playa", titulo: "Acapulco — Paraíso playero", img: "acapulco.png" },
    "Sierra Tarahumara": { precio: 16000, tema: "tema-aventura", titulo: "Sierra Tarahumara", img: "tarahumara.png" },
    "Machu Picchu": { precio: 34000, tema: "tema-aventura", titulo: "Machu Picchu", img: "Machupichu.png" }
};
const COORDENADAS = {
    "Valle de Bravo": { lat: 19.195, lon: -100.131 },
    "Taxco": { lat: 18.556, lon: -99.605 },
    "Puebla": { lat: 19.041, lon: -98.206 },
    "Acapulco": { lat: 16.853, lon: -99.823 },
    "Sierra Tarahumara": { lat: 27.183, lon: -107.533 },
    "Machu Picchu": { lat: -13.163, lon: -72.545 }
};
const HABITACIONES = { sencilla: { nombre: "Sencilla", factor: 1.00 }, doble: { nombre: "Doble", factor: 1.15 }, suite: { nombre: "Suite", factor: 1.35 } };
const SERVICIOS = { alimentos: { nombre: "Alimentos", costo: 450 }, hospedaje: { nombre: "Hospedaje", costo: 800 }, tours: { nombre: "Tours", costo: 350 } };
const CUPON_VALIDO = "APT-VIP-10";

/* ---MAPAS: punto de encuentro + ubicación del destino--- */
// ⚠️ lat/lon APROXIMADAS: ajústalas con las coordenadas exactas
// (Google Maps -> clic derecho sobre el punto -> clic en los números para copiarlos).
const PUNTO_ENCUENTRO = {
    nombre: "Punto de encuentro APT",
    direccion: "Santa Catarina Yecahuizotl, 56619 Valle de Chalco Solidaridad, Méx.",
    lat: 19.2990,
    lon: -98.9890
};

const urlGoogleMaps = (consulta) => "https://www.google.com/maps/search/?api=1&query=" + encodeURIComponent(consulta);

// Mapa estático armado con tiles (sin API key ni librerías). Solo usa estilos en línea,
// así que funciona igual en la página y dentro del ticket que se imprime.
// Usa tiles @2x (retina) para que el croquis se vea nítido en el PDF.
function mapaTilesHTML(lat, lon, zoom, alto = 340, descripcion = "Mapa") {
    const n = 2 ** zoom;
    const x = (lon + 180) / 360 * n;
    const rad = lat * Math.PI / 180;
    const y = (1 - Math.log(Math.tan(rad) + 1 / Math.cos(rad)) / Math.PI) / 2 * n;
    const tx = Math.floor(x), ty = Math.floor(y);
    const offX = 256 + (x - tx) * 256, offY = 256 + (y - ty) * 256;

    let tiles = "";
    for (let dy = -1; dy <= 1; dy++) {
        for (let dx = -1; dx <= 1; dx++) {
            const X = (((tx + dx) % n) + n) % n, Y = ty + dy;
            if (Y < 0 || Y >= n) continue;
            const osm = `https://tile.openstreetmap.org/${zoom}/${X}/${Y}.png`;
            tiles += `<img src="https://a.basemaps.cartocdn.com/rastertiles/voyager/${zoom}/${X}/${Y}@2x.png" alt="" width="256" height="256" onerror="if(!this.dataset.f){this.dataset.f=1;this.src='${osm}'}" style="position:absolute;left:${(dx + 1) * 256}px;top:${(dy + 1) * 256}px;width:256px;height:256px;max-width:none;display:block;">`;
        }
    }
    const pin = `<svg width="34" height="46" viewBox="0 0 34 46" xmlns="http://www.w3.org/2000/svg" style="position:absolute;left:50%;top:50%;margin:-46px 0 0 -17px;display:block;"><path d="M17 1C8.2 1 1 8 1 16.7 1 28.5 17 45 17 45s16-16.500 16-28.300C33 8 25.800 1 17 1z" fill="#d32f2f" stroke="#fff" stroke-width="2"/><circle cx="17" cy="16.500" r="6" fill="#fff"/></svg>`;
    return `<div role="img" aria-label="${escapeHTML(descripcion)}" style="position:relative;width:100%;max-width:560px;height:${alto}px;margin:0 auto;overflow:hidden;border:1px solid #999;border-radius:6px;background:#e5e3df;page-break-inside:avoid;break-inside:avoid;">
        <div style="position:absolute;left:50%;top:50%;width:768px;height:768px;margin-left:-${offX}px;margin-top:-${offY}px;">${tiles}</div>
        ${pin}
        <div style="position:absolute;right:0;bottom:0;background:rgba(255,255,255,.85);font:10px Arial,sans-serif;padding:1px 5px;color:#333;">© OpenStreetMap · © CARTO</div>
    </div>`;
}

// Texto que Google Maps entiende para ubicar cada destino
const UBICACION_TEXTO = {
    "Valle de Bravo": "Valle de Bravo, Estado de México, México",
    "Taxco": "Taxco de Alarcón, Guerrero, México",
    "Puebla": "Puebla de Zaragoza, Puebla, México",
    "Acapulco": "Acapulco de Juárez, Guerrero, México",
    "Sierra Tarahumara": "Sierra Tarahumara, Chihuahua, México",
    "Machu Picchu": "Machu Picchu, Perú"
};

// Google Maps real (interactivo) embebido con iframe; no requiere API key
function mapaGoogleHTML(consulta, zoom, descripcion) {
    const src = `https://maps.google.com/maps?q=${encodeURIComponent(consulta)}&z=${zoom}&hl=es&output=embed`;
    return `<iframe src="${src}" title="${escapeHTML(descripcion)}" width="100%" height="260" style="border:0;border-radius:6px;display:block;" loading="lazy" allowfullscreen referrerpolicy="no-referrer-when-downgrade"></iframe>`;
}

// Bloque reutilizable. Pantalla: punto de encuentro + destino. Ticket/PDF: SOLO el punto de encuentro.
function bloqueUbicacionHTML(destino, estilo = "pantalla") {
    const enlace = (href, txt) => `<a href="${href}" target="_blank" rel="noopener" style="font-size:12px;">${txt}</a>`;

    if (estilo === "ticket") {
        return `
        <div style="page-break-inside:avoid;break-inside:avoid;">
            <h3 style="color:#333;margin:18px 0 6px;">🚌 Punto de encuentro</h3>
            <p style="margin:0 0 8px;"><strong>${escapeHTML(PUNTO_ENCUENTRO.nombre)}</strong><br>${escapeHTML(PUNTO_ENCUENTRO.direccion)}</p>
            ${mapaTilesHTML(PUNTO_ENCUENTRO.lat, PUNTO_ENCUENTRO.lon, 16, 340, "Croquis del punto de encuentro")}
            <div style="text-align:center;margin-top:4px;">${enlace(urlGoogleMaps(PUNTO_ENCUENTRO.direccion), "Abrir en Google Maps")}</div>
        </div>`;
    }

    const c = COORDENADAS[destino];
    const titulo = (t) => `<h6 class="mt-3 mb-1">${t}</h6>`;
    const parrafo = (t) => `<p class="small mb-2">${t}</p>`;
    let html = titulo("🚌 Punto de encuentro");
    html += parrafo(`<strong>${escapeHTML(PUNTO_ENCUENTRO.nombre)}</strong><br>${escapeHTML(PUNTO_ENCUENTRO.direccion)}`);
    html += mapaGoogleHTML(PUNTO_ENCUENTRO.direccion, 16, "Google Maps: punto de encuentro");
    html += `<div style="text-align:center;margin-top:4px;">${enlace(urlGoogleMaps(PUNTO_ENCUENTRO.direccion), "Abrir en Google Maps")}</div>`;
    if (c) {
        html += titulo(`📍 Destino: ${escapeHTML(destino)}`);
        html += mapaGoogleHTML(UBICACION_TEXTO[destino] || `${c.lat},${c.lon}`, 11, "Google Maps: " + destino);
        html += `<div style="text-align:center;margin-top:4px;">${enlace(urlGoogleMaps(c.lat + "," + c.lon), "Abrir en Google Maps")}</div>`;
    }
    return html;
}

// Panel de mapas en pantalla: se crea una sola vez debajo del resumen y solo se redibuja al cambiar de destino
function actualizarPanelMapas(destino) {
    const resumen = $("resumenCompra"); if (!resumen) return;
    let panel = $("panelMapas");
    if (!destino || !COORDENADAS[destino]) { if (panel) { panel.classList.add("d-none"); panel.dataset.destino = ""; } return; }
    if (!panel) {
        panel = document.createElement("div");
        panel.id = "panelMapas";
        panel.className = "card shadow-sm p-3 mt-3";
        resumen.classList.remove("h-100");
        resumen.insertAdjacentElement("afterend", panel);
    }
    panel.classList.remove("d-none");
    if (panel.dataset.destino === destino) return;
    panel.dataset.destino = destino;
    panel.innerHTML = `<h5 class="resumen-titulo mb-0">Ubicación de tu viaje</h5>` + bloqueUbicacionHTML(destino, "pantalla");
}

// cuponValidado = el usuario ya escribió un cupón correcto (habilita el switch)
// cuponAplicado = el descuento está activo en el cálculo
const estado = { sesion: false, correoUsuario: "", totalAnterior: 0, cuponAplicado: false, cuponValidado: false };
const $ = (id) => document.getElementById(id);
const formatoMXN = (n) => "$" + n.toLocaleString("es-MX") + " MXN";
const API_URL = 'https://apt-pullman-tours.onrender.com/api';

let htmlReservaParaImprimir = "";
const cacheClima = {};

const escapeHTML = (s) => String(s ?? "").replace(/[&<>"']/g, c =>
    ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

const hoyStr = () => {
    const h = new Date();
    return `${h.getFullYear()}-${String(h.getMonth() + 1).padStart(2, '0')}-${String(h.getDate()).padStart(2, '0')}`;
};
const redondear = (n) => Math.round(n * 100) / 100;

/* ---BLOQUE 2: UTILERÍAS Y TOAST--- */
function pulsoBoton(btn) { if (!btn) return; btn.classList.remove("btn-pulso"); void btn.offsetWidth; btn.classList.add("btn-pulso"); }
function marcarCampo(el, valido) { if (!el) return; el.classList.toggle("is-valid", valido); el.classList.toggle("is-invalid", !valido); }

function mostrarToast(mensaje, tipo = "info") {
    const toastEl = $("toast");
    const body = $("toastBody");
    if (!toastEl || !body) return;
    body.textContent = mensaje;
    toastEl.className = "toast " + (tipo === "error" ? "text-bg-danger" : tipo === "exito" ? "text-bg-success" : "text-bg-primary");
    bootstrap.Toast.getOrCreateInstance(toastEl, { delay: 4000 }).show();
}

/* ---BLOQUE 3: VALIDACIONES Y FILTROS ESTRICTOS (BLINDADOS)--- */
function esSoloLetras(texto) { return /^[A-Za-zÁÉÍÓÚáéíóúÑñÜü\s]+$/.test(texto); }
function nombreValido(texto) { const t = texto.trim(); return t.length >= 2 && esSoloLetras(t); }
function esCorreoValido(correo) { return /^[A-Za-z0-9._-]+@[A-Za-z0-9-]+(\.[A-Za-z0-9-]+)+$/.test(correo) && correo.length <= 100; }
function esPasswordValida(password) { return /^[A-Za-z0-9\-_.]+$/.test(password); }
function dominioPermitido(correo) { const c = correo.toLowerCase().trim(); return esCorreoValido(c) && (c.endsWith("@gmail.com") || c.endsWith("@hotmail.com")); }
function esEdadValida(v) { const n = parseInt(v, 10); return /^\d{1,3}$/.test(String(v)) && n >= 18 && n <= 120; }
function esTelefonoValido(v) { return /^\d{10}$/.test(v); }

const CLASES = {
    letras: 'a-zA-ZáéíóúÁÉÍÓÚñÑüÜ\\s',
    numeros: '0-9',
    tarjeta: '0-9\\s',
    correo: 'a-zA-Z0-9@._\\-',
    pass: 'a-zA-Z0-9._\\-',
    cupon: 'a-zA-Z0-9\\-',
    decimal: '0-9.',
    busqueda: 'a-zA-Z0-9áéíóúÁÉÍÓÚñÑüÜ@._\\-\\s'
};
const MAXIMOS = { telefono: 10, edad: 3, adminEdad: 3, pasajeros: 2, adminPasajeros: 2, tarjetaCVV: 3, tarjetaNumero: 19 };
const CAMPOS_PASAJEROS = ["pasajeros", "adminPasajeros"];

function tipoCampo(el) {
    const id = el.id;
    if (["nombre", "apellidos", "adminNombre", "tarjetaNombre"].includes(id)) return "letras";
    if (el.classList.contains("input-nombre-acompanante")) return "letras";
    if (["telefono", "edad", "adminEdad", "adminPasajeros", "pasajeros", "tarjetaCVV"].includes(id)) return "numeros";
    if (id === "tarjetaNumero") return "tarjeta";
    if (el.classList.contains("input-edad-acompanante")) return "numeros";
    if (["correo", "adminCorreo", "loginCorreo"].includes(id)) return "correo";
    if (id === "loginPass") return "pass";
    if (id === "inputCupon") return "cupon";
    if (id === "adminTotal") return "decimal";
    if (["buscadorDestinos", "buscadorAdmin"].includes(id)) return "busqueda";
    return null;
}

const VALIDADORES = {
    nombre: nombreValido, apellidos: nombreValido, adminNombre: nombreValido,
    correo: esCorreoValido, adminCorreo: esCorreoValido, loginCorreo: dominioPermitido,
    telefono: esTelefonoValido, edad: esEdadValida, adminEdad: esEdadValida
};

// Parpadeo rojo cuando el usuario intenta escribir un carácter prohibido (prueba 1.1)
function flashInvalido(el) {
    el.classList.add("is-invalid");
    clearTimeout(el._flash);
    el._flash = setTimeout(() => {
        const v = VALIDADORES[el.id];
        if (v && el.value.trim() !== "") marcarCampo(el, v(el.value.trim()));
        else el.classList.remove("is-invalid", "is-valid");
    }, 700);
}

document.addEventListener("keypress", (e) => {
    if (e.key.length > 1 || e.ctrlKey || e.metaKey) return;
    const tipo = tipoCampo(e.target);
    if (!tipo) return;
    if (!new RegExp('[' + CLASES[tipo] + ']').test(e.key)) { e.preventDefault(); flashInvalido(e.target); return; }
    if (tipo === "correo" && e.key === "@" && e.target.value.includes("@")) e.preventDefault();
    if (tipo === "decimal" && e.key === "." && e.target.value.includes(".")) e.preventDefault();

    // Pasajeros: no se permite empezar con 0 (prueba 1.7)
    if (CAMPOS_PASAJEROS.includes(e.target.id) && e.key === "0") {
        const t = e.target;
        const todoSeleccionado = t.selectionStart === 0 && t.selectionEnd === t.value.length;
        if (t.value === "" || todoSeleccionado) { e.preventDefault(); flashInvalido(t); mostrarToast("Mínimo 1 pasajero.", "error"); }
    }
});

document.addEventListener("input", (e) => {
    const t = e.target;
    const tipo = tipoCampo(t);
    if (!tipo) return;

    let val = t.value.replace(new RegExp('[^' + CLASES[tipo] + ']', 'g'), '');
    if (tipo === "correo") { const p = val.split('@'); if (p.length > 2) val = p[0] + '@' + p.slice(1).join(''); val = val.slice(0, 100); }
    if (tipo === "decimal") { const p = val.split('.'); if (p.length > 2) val = p[0] + '.' + p.slice(1).join(''); }
    if (CAMPOS_PASAJEROS.includes(t.id)) val = val.replace(/^0+/, "");   // "0" o "05" -> sin ceros a la izquierda
    if (MAXIMOS[t.id]) val = val.slice(0, MAXIMOS[t.id]);
    if (t.classList.contains("input-edad-acompanante")) val = val.slice(0, 3);
    if (val !== t.value) { t.value = val; flashInvalido(t); }

    if (VALIDADORES[t.id]) {
        if (val === "") t.classList.remove("is-valid", "is-invalid");
        else marcarCampo(t, VALIDADORES[t.id](val.trim()));
    }
});

// Si dejan vacío el campo de pasajeros, vuelve a 1
document.addEventListener("focusout", (e) => {
    if (CAMPOS_PASAJEROS.includes(e.target.id) && e.target.value.trim() === "") {
        e.target.value = "1";
        if (e.target.id === "pasajeros") { actualizarContadorAcompanantes(); programarResumen(); }
        else if (typeof window.calcularTotalAdmin === "function") window.calcularTotalAdmin();
    }
});

/* ---BLOQUE 4: LOGIN Y SESIÓN--- */
function actualizarInterfazSesion() {
    if (estado.sesion) {
        $("navSesion").classList.add("d-none"); $("navUsuario").classList.remove("d-none"); $("navUsuario").classList.add("d-flex"); $("lblUsuario").textContent = estado.correoUsuario;
    } else {
        $("navSesion").classList.remove("d-none"); $("navUsuario").classList.add("d-none"); $("navUsuario").classList.remove("d-flex");
    }
}

function validarLogin(evento) {
    evento.preventDefault();
    const correo = $("loginCorreo").value.trim(); const pass = $("loginPass").value.trim(); const aviso = $("avisoLogin");
    const error = (m) => { aviso.textContent = m; aviso.className = "alert alert-danger"; aviso.classList.remove("d-none"); };

    if (!correo || !pass) return error("Completa todos los campos.");
    if (!dominioPermitido(correo)) return error("Solo correos @gmail.com y @hotmail.com.");
    if (!esPasswordValida(pass) || pass.length < 6) return error("Contraseña de 6+ caracteres (letras, números, - _ .).");

    estado.sesion = true;
    estado.correoUsuario = correo;
    try { localStorage.setItem("apt_sesion", correo); } catch (e) {}

    aviso.classList.add("d-none");
    actualizarInterfazSesion();
    bootstrap.Modal.getInstance($("modalLogin"))?.hide();
    mostrarToast("Bienvenido a APT", "exito");
    programarResumen();
}

function cerrarSesion() { estado.sesion = false; estado.correoUsuario = ""; try { localStorage.removeItem("apt_sesion"); } catch (e) {} actualizarInterfazSesion(); mostrarToast("Sesión cerrada", "info"); programarResumen(); }
function restaurarSesion() { try { const g = localStorage.getItem("apt_sesion"); if (g) { estado.sesion = true; estado.correoUsuario = g; actualizarInterfazSesion(); } } catch (e) {} }

/* ---BLOQUE 5: PERSISTENCIA DEL CARRITO (BORRADOR)--- */
function guardarCarrito() {
    try {
        const datos = {
            nombre: $("nombre").value, apellidos: $("apellidos").value, correo: $("correo").value, telefono: $("telefono").value, edad: $("edad").value,
            destino: $("destino").value, fecha: $("fecha").value, pasajeros: $("pasajeros").value,
            hab: document.querySelector('input[name="hab"]:checked')?.value || "",
            alimentos: $("alimentos").checked, hospedaje: $("hospedaje").checked, tours: $("tours").checked,
            descuento: estado.cuponAplicado,
            acompanantes: Array.from(document.querySelectorAll(".fila-acompanante")).map(f => ({ nombre: f.querySelector(".input-nombre-acompanante").value, edad: f.querySelector(".input-edad-acompanante").value }))
        };
        localStorage.setItem("apt_carrito", JSON.stringify(datos));
    } catch (e) {}
}

function cargarCarrito() {
    try {
        const guardado = localStorage.getItem("apt_carrito"); if (!guardado) return; const datos = JSON.parse(guardado);
        $("nombre").value = datos.nombre || ""; $("apellidos").value = datos.apellidos || ""; $("correo").value = datos.correo || ""; $("telefono").value = datos.telefono || ""; $("edad").value = datos.edad || "";
        $("destino").value = DESTINOS[datos.destino] ? datos.destino : "";
        // Si la fecha guardada ya pasó, se descarta
        $("fecha").value = (datos.fecha && datos.fecha >= hoyStr()) ? datos.fecha : "";
        $("pasajeros").value = String(datos.pasajeros || 1);
        if (datos.hab) { const r = document.querySelector(`input[name="hab"][value="${datos.hab}"]`); if (r) r.checked = true; }
        $("alimentos").checked = !!datos.alimentos; $("hospedaje").checked = !!datos.hospedaje; $("tours").checked = !!datos.tours;
        estado.cuponAplicado = !!datos.descuento; estado.cuponValidado = !!datos.descuento; $("switchDescuento").checked = estado.cuponAplicado;
        if (Array.isArray(datos.acompanantes)) datos.acompanantes.forEach(ac => agregarAcompanante(ac.nombre, ac.edad, true));
        if ($("destino").value) {
            const card = document.querySelector(`.tarjeta-viaje-premium[data-destino="${$("destino").value}"]`);
            if (card) card.classList.add("seleccionada");
        }
        programarResumen();
    } catch (e) {}
}

/* ---BLOQUE 6: TARJETAS Y SELECCIÓN--- */
function crearTarjetas() {
    const contenedor = $("contenedorTarjetas"); if (!contenedor) return;
    let html = "";
    Object.entries(DESTINOS).forEach(([nombre, data]) => {
        if (nombre === "Sierra Tarahumara" || nombre === "Machu Picchu") return;
        html += `<div class="col-12 col-sm-6 col-lg-3"><div class="card tarjeta-viaje-premium h-100" data-destino="${nombre}" tabindex="0" role="button"><img src="${data.img}" class="card-img-top" alt="${nombre}" style="height: 150px; object-fit: cover;"><div class="card-body"><h5 class="card-title h6 fw-bold mb-1">${nombre}</h5><p class="card-text small text-muted mb-2">${data.titulo}</p><p class="precio mb-0 text-success fw-bold">Desde ${formatoMXN(data.precio)}</p></div></div></div>`;
    });
    contenedor.innerHTML = html;
    document.querySelectorAll(".tarjeta-viaje-premium").forEach(card => {
        card.addEventListener("click", (e) => { e.preventDefault(); seleccionarDestino(card.dataset.destino); });
        card.addEventListener("keydown", (e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); seleccionarDestino(card.dataset.destino); } });
    });
}

function seleccionarDestino(destino) {
    $("destino").value = destino; programarResumen(); guardarCarrito();
    document.querySelectorAll(".tarjeta-viaje-premium").forEach(c => c.classList.remove("seleccionada"));
    const target = document.querySelector(`.tarjeta-viaje-premium[data-destino="${destino}"]`); if (target) target.classList.add("seleccionada");
    if (estado.sesion) { $("titulo-cotizador").scrollIntoView({ behavior: "smooth", block: "center" }); mostrarToast("Destino cargado: " + destino, "exito"); }
    else { bootstrap.Modal.getOrCreateInstance($("modalLogin")).show(); mostrarToast("Inicia sesión para continuar", "info"); }
}

/* ---BLOQUE 7: RESUMEN DE COMPRA--- */
function programarResumen() { requestAnimationFrame(() => { actualizarResumen(); guardarCarrito(); }); }

// El switch solo se puede activar si ya se validó un cupón correcto
window.toggleDescuento = function (idSwitch) {
    const sw = $(idSwitch);
    if (sw.checked && !estado.cuponValidado) {
        sw.checked = false;
        estado.cuponAplicado = false;
        mostrarToast("Ingresa un cupón válido para activar el descuento.", "info");
        bootstrap.Modal.getOrCreateInstance($("modalDescuento")).show();
        return;
    }
    estado.cuponAplicado = sw.checked;
    programarResumen();
};

function calcularTotales(destino, pasajeros, habInput) {
    const basePrecio = DESTINOS[destino].precio * pasajeros;
    const factorHab = habInput && HABITACIONES[habInput.value] ? HABITACIONES[habInput.value].factor : 1;
    const extras = Object.keys(SERVICIOS).reduce((t, id) => t + (document.getElementById(id)?.checked ? SERVICIOS[id].costo : 0), 0);
    const subtotal = (basePrecio * factorHab) + extras;
    const descuento = estado.cuponAplicado ? redondear(subtotal * 0.10) : 0;
    return { extras, descuento, total: redondear(subtotal - descuento) };
}

function actualizarResumen() {
    const resumenDiv = $("resumenCompra"); if (!resumenDiv) return;
    const nombre = $("nombre").value.trim(); const apellidos = $("apellidos").value.trim(); const correo = $("correo").value.trim();
    const telefono = $("telefono").value.trim(); const edad = $("edad").value.trim(); const destino = $("destino").value;
    const fecha = $("fecha").value; const pasajeros = Math.min(50, Math.max(1, parseInt($("pasajeros").value, 10) || 1)); const habInput = document.querySelector('input[name="hab"]:checked');

    if (!destino || !DESTINOS[destino]) { resumenDiv.innerHTML = `<p class="text-muted text-center">Aún no has seleccionado ningún viaje.</p>`; estado.totalAnterior = 0; actualizarPanelMapas(""); return; }

    const nombreHab = habInput ? HABITACIONES[habInput.value].nombre : "No seleccionada";
    const { extras, descuento, total } = calcularTotales(destino, pasajeros, habInput);
    const fechaTexto = fecha ? fecha.split("-").reverse().join("/") : "No seleccionada";

    const acompanantes = [];
    document.querySelectorAll(".fila-acompanante").forEach(fila => { const nom = fila.querySelector(".input-nombre-acompanante").value.trim(); const ed = fila.querySelector(".input-edad-acompanante").value.trim(); if (nom && ed) acompanantes.push({ nombre: nom, edad: ed }); });

    let html = `<h4 class="resumen-titulo">Tu selección</h4>`;
    if (nombre || apellidos) html += `<div class="resumen-item"><strong>Nombre:</strong> <span>${escapeHTML(nombre)} ${escapeHTML(apellidos)}</span></div>`;
    if (correo) html += `<div class="resumen-item"><strong>Correo:</strong> <span>${escapeHTML(correo)}</span></div>`;
    if (telefono) html += `<div class="resumen-item"><strong>Teléfono:</strong> <span>${escapeHTML(telefono)}</span></div>`;
    if (edad) html += `<div class="resumen-item"><strong>Edad:</strong> <span>${escapeHTML(edad)} años</span></div>`;

    html += `<div class="resumen-item"><strong>Destino:</strong> <span>${escapeHTML(destino)}</span></div>`;
    html += `<div class="resumen-item"><strong>Fecha:</strong> <span>${escapeHTML(fechaTexto)}</span></div>`;
    html += `<div class="resumen-item"><strong>Pasajeros:</strong> <span>${pasajeros}</span></div>`;
    html += `<div class="resumen-item"><strong>Habitación:</strong> <span>${nombreHab}</span></div>`;
    if (acompanantes.length > 0) { html += `<div class="mt-3"><strong>Acompañantes:</strong><ul class="lista-acompanantes-resumen ps-3">`; acompanantes.forEach(ac => { html += `<li>${escapeHTML(ac.nombre)} (${escapeHTML(ac.edad)} años)</li>`; }); html += `</ul></div>`; }
    html += `<div class="resumen-item mt-2"><strong>Extras:</strong> <span>${extras > 0 ? formatoMXN(extras) : "Ninguno"}</span></div>`;
    if (estado.cuponAplicado) html += `<div class="resumen-item text-success"><strong>Descuento (10%):</strong> <span>-${formatoMXN(descuento)}</span></div>`;
    html += `<div class="resumen-total" id="bloqueTotal"><span>Total:</span> <span id="numTotal">${formatoMXN(total)}</span></div>`;
    resumenDiv.innerHTML = html;

    mostrarClima(destino, resumenDiv);
    actualizarPanelMapas(destino);

    if (estado.totalAnterior !== total && estado.totalAnterior !== 0) { animarConteo(estado.totalAnterior, total); $("bloqueTotal").classList.add("destello"); setTimeout(() => $("bloqueTotal")?.classList.remove("destello"), 400); }
    estado.totalAnterior = total;
}

// Clima (Open-Meteo): si falla o no hay internet, el resumen se muestra igual (prueba 4.1)
async function mostrarClima(destino, contenedorResumen) {
    if (!COORDENADAS[destino]) return;
    const ahora = Date.now();
    if (cacheClima[destino] && (ahora - cacheClima[destino].ts) < 10 * 60 * 1000) {
        insertarClima(destino, cacheClima[destino].data, contenedorResumen);
        return;
    }

    const { lat, lon } = COORDENADAS[destino];
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), 6000);
    try {
        const res = await fetch(`https://api.open-meteo.com/v1/forecast?latitude=${lat}&longitude=${lon}&current_weather=true`, { signal: ctrl.signal });
        if (!res.ok) throw new Error("HTTP " + res.status);
        const data = await res.json();
        const clima = data.current_weather;
        if (!clima) throw new Error("Sin datos de clima");
        cacheClima[destino] = { ts: ahora, data: clima };
        insertarClima(destino, clima, contenedorResumen);
    } catch (e) {
        console.warn("Clima no disponible (el resumen continúa sin él):", e.message);
    } finally {
        clearTimeout(timer);
    }
}

function insertarClima(destino, clima, contenedorResumen) {
    if (!clima || $("destino").value !== destino) return;           // el usuario ya cambió de destino
    contenedorResumen.querySelectorAll(".alerta-clima").forEach(n => n.remove());  // evita duplicados
    const bloqueTotal = contenedorResumen.querySelector('.resumen-total');
    if (!bloqueTotal) return;
    const climaDiv = document.createElement("div");
    climaDiv.className = "alert alert-info mt-3 py-2 text-center small alerta-clima";
    climaDiv.innerHTML = `<strong>☀️ Clima actual en ${escapeHTML(destino)}:</strong> ${escapeHTML(clima.temperature)}°C, Viento: ${escapeHTML(clima.windspeed)} km/h`;
    contenedorResumen.insertBefore(climaDiv, bloqueTotal);
}

function animarConteo(inicio, fin) { const el = $("numTotal"); if (!el) return; const duracion = 400; let inicioTimestamp = null; function paso(timestamp) { if (!inicioTimestamp) inicioTimestamp = timestamp; const progreso = Math.min((timestamp - inicioTimestamp) / duracion, 1); const actual = Math.floor(progreso * (fin - inicio) + inicio); el.textContent = formatoMXN(progreso < 1 ? actual : fin); if (progreso < 1) window.requestAnimationFrame(paso); } window.requestAnimationFrame(paso); }

/* ---BLOQUE 8: ACOMPAÑANTES--- */
function actualizarContadorAcompanantes() {
    const maxPasajeros = parseInt($("pasajeros").value, 10) || 1; const maxAcompanantes = Math.max(0, maxPasajeros - 1); const actuales = document.querySelectorAll(".fila-acompanante").length;
    const badge = $("contadorAcompanantes"); if (badge) { badge.textContent = `${actuales} de ${maxAcompanantes}`; badge.className = actuales >= maxAcompanantes ? "badge bg-danger fs-6" : "badge bg-primary fs-6"; }
    const btnAgregar = $("btnAgregarAcompanante"); if (btnAgregar) { btnAgregar.disabled = actuales >= maxAcompanantes; }
}

function agregarAcompanante(nombrePre = "", edadPre = "", restaurando = false) {
    const contenedor = $("contenedorAcompanantes"); if (!contenedor) return;
    const maxPasajeros = parseInt($("pasajeros").value, 10) || 1; const actuales = document.querySelectorAll(".fila-acompanante").length;
    if (!restaurando && actuales >= (maxPasajeros - 1)) { mostrarToast(`Solo puedes agregar ${Math.max(0, maxPasajeros - 1)} acompañante(s).`, "error"); return; }

    const fila = document.createElement("div"); fila.className = "fila-acompanante";
    const inputNombre = document.createElement("input"); inputNombre.type = "text"; inputNombre.className = "form-control input-nombre-acompanante"; inputNombre.placeholder = "Nombre"; inputNombre.maxLength = 50; inputNombre.required = true; inputNombre.value = nombrePre || "";
    inputNombre.addEventListener("input", programarResumen);
    const inputEdad = document.createElement("input"); inputEdad.type = "text"; inputEdad.inputMode = "numeric"; inputEdad.className = "form-control input-edad-acompanante"; inputEdad.placeholder = "Edad"; inputEdad.maxLength = 3; inputEdad.required = true; inputEdad.value = edadPre || "";
    inputEdad.addEventListener("input", programarResumen);
    const btnEliminar = document.createElement("button"); btnEliminar.type = "button"; btnEliminar.className = "btn-eliminar"; btnEliminar.textContent = "Eliminar";
    btnEliminar.onclick = () => { fila.classList.add("saliendo"); setTimeout(() => { fila.remove(); programarResumen(); actualizarContadorAcompanantes(); }, 250); };
    fila.append(inputNombre, inputEdad, btnEliminar); contenedor.appendChild(fila); actualizarContadorAcompanantes(); programarResumen();
}

/* ---BLOQUE 9: COTIZAR Y GUARDAR EN BD--- */
// Código de barras VECTORIAL (SVG): no se pixela ni se difumina al imprimir o guardar en PDF.
// CODE128, barras negras sobre blanco, módulo de 3 px y zona de silencio de 13 módulos por lado.
function generarBarcodeImg(codigo) {
    try {
        if (typeof JsBarcode !== "function") throw new Error("La librería JsBarcode no cargó");
        const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
        JsBarcode(svg, codigo, {
            format: "CODE128", lineColor: "#000000", background: "#ffffff",
            width: 3, height: 110, margin: 40, marginTop: 20, marginBottom: 10,
            displayValue: false
        });
        const w = parseFloat(svg.getAttribute("width")), h = parseFloat(svg.getAttribute("height"));
        svg.removeAttribute("style");
        svg.setAttribute("viewBox", `0 0 ${w} ${h}`);
        svg.setAttribute("preserveAspectRatio", "xMidYMid meet");
        svg.setAttribute("shape-rendering", "crispEdges");
        svg.setAttribute("id", "barcode-print-popup");
        svg.setAttribute("role", "img");
        svg.setAttribute("aria-label", "Código de barras " + codigo);
        svg.setAttribute("width", "560");
        svg.setAttribute("height", String(Math.round(560 * h / w)));
        svg.setAttribute("style", "display:block;margin:0 auto;width:560px;max-width:100%;height:auto;background:#fff;");
        return `<div style="background:#fff;padding:6px 0;page-break-inside:avoid;break-inside:avoid;">${svg.outerHTML}</div>`;
    } catch (e) {
        console.error("Error generando código de barras", e);
        mostrarToast("No se pudo generar el código de barras (revisa que cargue JsBarcode).", "error");
        return `<p style="color:#b00;">Código de barras no disponible.</p>`;
    }
}

// Genera el código de barras como SVG ya dibujado, para que el PDF no dependa de scripts (prueba 4.2)
function generarBarcodeSVG(codigo) {
    try {
        const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
        svg.setAttribute("id", "barcode-print-popup");
        JsBarcode(svg, codigo, { format: "CODE128", lineColor: "#000", width: 2, height: 50, displayValue: true });
        return svg.outerHTML;
    } catch (e) {
        console.error("Error generando código de barras", e);
        // Respaldo: svg vacío que imprimirResumen intentará dibujar
        return `<svg id="barcode-print-popup" data-code="${escapeHTML(codigo)}"></svg>`;
    }
}

function calcularCotizacion() {
    if (!estado.sesion) { bootstrap.Modal.getOrCreateInstance($("modalLogin")).show(); return; }
    const btn = $("btnCotizar"); const spinner = $("spinnerCotizar"); const txt = $("txtCotizar");
    const nombre = $("nombre").value.trim(); const apellidos = $("apellidos").value.trim(); const correo = $("correo").value.trim();
    const telefono = $("telefono").value.trim(); const edadTxt = $("edad").value.trim(); const edad = parseInt(edadTxt, 10); const destino = $("destino").value; const fecha = $("fecha").value;
    const pasajeros = parseInt($("pasajeros").value, 10);

    const campo = (id, ok, msg) => { if (!ok) { mostrarToast(msg, "error"); $(id).classList.add("is-invalid"); $(id).focus(); return false; } $(id).classList.remove("is-invalid"); return true; };
    if (!campo("nombre", nombreValido(nombre), "Nombre inválido (solo letras, mínimo 2).")) return;
    if (!campo("apellidos", nombreValido(apellidos), "Apellidos inválidos (solo letras, mínimo 2).")) return;
    if (!campo("correo", esCorreoValido(correo), "Correo inválido (ej. usuario@gmail.com).")) return;
    if (!campo("telefono", esTelefonoValido(telefono), "El teléfono debe tener 10 dígitos numéricos.")) return;
    if (!campo("edad", esEdadValida(edadTxt), "Edad entre 18 y 120 años.")) return;
    if (!destino || !DESTINOS[destino]) { mostrarToast("Selecciona un destino.", "error"); return; }
    if (!fecha) { mostrarToast("Selecciona una fecha.", "error"); return; }
    if (!campo("fecha", fecha >= hoyStr(), "La fecha del viaje no puede ser en el pasado.")) return;
    if (!campo("pasajeros", pasajeros >= 1 && pasajeros <= 50, "Pasajeros entre 1 y 50.")) return;

    const filas = document.querySelectorAll(".fila-acompanante");
    if (filas.length > pasajeros - 1) { mostrarToast(`Con ${pasajeros} pasajero(s) solo puedes tener ${pasajeros - 1} acompañante(s).`, "error"); return; }

    let acompOk = true;
    filas.forEach(fila => {
        const inN = fila.querySelector(".input-nombre-acompanante"); const inE = fila.querySelector(".input-edad-acompanante");
        const okN = nombreValido(inN.value); const e = parseInt(inE.value, 10); const okE = !isNaN(e) && e >= 1 && e <= 120;
        marcarCampo(inN, okN); marcarCampo(inE, okE);
        if (!okN || !okE) acompOk = false;
    });
    if (!acompOk) { mostrarToast("Revisa los acompañantes: nombre y edad (1-120).", "error"); return; }

    btn.disabled = true; if (spinner) spinner.classList.remove("d-none"); if (txt) txt.textContent = "Guardando...";

    const habInput = document.querySelector('input[name="hab"]:checked'); const habitacion = habInput ? HABITACIONES[habInput.value].nombre : "Sencilla";
    const { extras, descuento, total } = calcularTotales(destino, pasajeros, habInput);

    const listaAcomp = Array.from(filas).map(f => ({ nombre: f.querySelector(".input-nombre-acompanante").value.trim(), edad: parseInt(f.querySelector(".input-edad-acompanante").value, 10) }));

    fetch(`${API_URL}/guardar_reserva_completa`, {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
            nombre: `${nombre} ${apellidos}`, correo, telefono, edad, destino, fecha, pasajeros, habitacion,
            total, // el backend lo recalcula; se envía solo como referencia
            extras: { alimentos: $("alimentos").checked, hospedaje: $("hospedaje").checked, tours: $("tours").checked },
            cupon: estado.cuponAplicado ? CUPON_VALIDO : "",
            acompanantes: listaAcomp
        })
    })
    .then(res => res.json())
    .then(data => {
        btn.disabled = false; if (spinner) spinner.classList.add("d-none"); if (txt) txt.textContent = "Cotizar viaje ahora";
        if (data.estatus === "exito") {
            mostrarToast("¡Reserva guardada exitosamente!", "exito");

            const idCliente = data.datos.id_cliente;
            // El folio SOLO lo emite el servidor; sin él el boleto no se podría validar nunca
            const codigoBarrasData = data.datos.folio;
            if (!codigoBarrasData || !RE_FOLIO.test(codigoBarrasData)) {
                console.error("Respuesta del servidor sin folio válido:", data, "| API:", API_URL);
                mostrarToast(`La reserva se guardó, pero el servidor no devolvió un folio válido (recibido: ${codigoBarrasData ?? "ninguno"}). Servidor consultado: ${API_URL}. Despliega el app.py nuevo ahí y vuelve a cotizar.`, "error");
                return;
            }

            const resumenDiv = $("resumenCompra"); const textoExtras = extras > 0 ? formatoMXN(extras) : "Ninguno";
            const listaAcompanantes = listaAcomp.map(a => `${escapeHTML(a.nombre)} (${escapeHTML(String(a.edad))} años)`);
            const htmlAcompanantes = listaAcompanantes.length > 0 ? `<div style="margin-bottom: 10px;"><strong>Acompañantes:</strong><ul style="margin: 4px 0 0 0; padding-left: 20px;">${listaAcompanantes.map(a => `<li>${a}</li>`).join('')}</ul></div>` : "";

            htmlReservaParaImprimir = `
                <div style="font-family: Arial, sans-serif; padding: 20px; max-width: 600px; margin: 0 auto;">
                    <div style="text-align: center; margin-bottom: 20px;">
                        <h2>Autobuses Pullman Tours</h2>
                        <p style="margin: 0; color: #666;">Ticket de Reserva</p>
                        <hr style="border: 1px solid #ccc;">
                    </div>
                    <h3 style="color: #333;">Detalles de tu Reserva</h3>
                    <div style="margin-bottom: 10px;"><strong>Cliente:</strong> ${escapeHTML(nombre)} ${escapeHTML(apellidos)}</div>
                    <div style="margin-bottom: 10px;"><strong>Correo:</strong> ${escapeHTML(correo)}</div>
                    <div style="margin-bottom: 10px;"><strong>Teléfono:</strong> ${escapeHTML(telefono)}</div>
                    <div style="margin-bottom: 10px;"><strong>Edad:</strong> ${escapeHTML(String(edad))} años</div>
                    <div style="margin-bottom: 10px;"><strong>Destino:</strong> ${escapeHTML(destino)}</div>
                    <div style="margin-bottom: 10px;"><strong>Fecha del viaje:</strong> ${escapeHTML(fecha.split("-").reverse().join("/"))}</div>
                    <div style="margin-bottom: 10px;"><strong>Pasajeros:</strong> ${pasajeros}</div>
                    <div style="margin-bottom: 10px;"><strong>Habitación:</strong> ${escapeHTML(habitacion)}</div>
                    <div style="margin-bottom: 10px;"><strong>Extras:</strong> ${textoExtras}</div>
                    ${htmlAcompanantes}
                    ${estado.cuponAplicado ? `<div style="margin-bottom: 10px; color: green;"><strong>Descuento (10%):</strong> -${formatoMXN(descuento)}</div>` : ''}
                    <div style="margin-top: 20px; padding-top: 15px; border-top: 2px solid #333; font-size: 18px; font-weight: bold;">
                        <span>Total a Pagar:</span> <span style="float: right;">${formatoMXN(Number.isFinite(Number(data.datos.total)) ? Number(data.datos.total) : total)}</span>
                        <div style="clear: both;"></div>
                    </div>
                    <div style="text-align: center; margin-top: 25px; page-break-inside: avoid;">
                        <p style="color: #666; margin-bottom: 4px;">Código de Reserva para escaneo:</p>
                        ${generarBarcodeImg(codigoBarrasData)}
                        <p style="margin: 6px 0 0; font-size: 15px; font-weight: bold;">Folio: ${escapeHTML(codigoBarrasData)}</p>
                    </div>
                    <div style="page-break-inside: avoid; margin-top: 10px;">
                        ${bloqueUbicacionHTML(destino, "ticket")}
                    </div>
                </div>
            `;

            resumenDiv.innerHTML = htmlReservaParaImprimir;

            if ($("adminTablaClientes")) { cargarClientesAdmin(); cargarReservasAdmin(); }
            resumenDiv.scrollIntoView({ behavior: "smooth", block: "center" });
        } else { mostrarToast(`Error: ${data.mensaje}`, "error"); }
    })
    .catch(() => { btn.disabled = false; if (spinner) spinner.classList.add("d-none"); if (txt) txt.textContent = "Cotizar viaje ahora"; mostrarToast("Error de conexión con el servidor.", "error"); });
}

/* ---BLOQUE 10: IMPRESIÓN / DESCARGA DE PDF (IFRAME OCULTO)--- */
function imprimirResumen() {
    if (!htmlReservaParaImprimir) {
        mostrarToast("Primero debes generar una reserva.", "error");
        return;
    }

    const iframe = document.createElement('iframe');
    iframe.style.position = 'absolute';
    iframe.style.width = '0';
    iframe.style.height = '0';
    iframe.style.border = 'none';
    document.body.appendChild(iframe);

    const limpiar = () => { try { iframe.remove(); } catch (e) {} };

    const doc = iframe.contentWindow.document;
    doc.open();
    doc.write(`
        <!DOCTYPE html>
        <html lang="es">
        <head>
            <meta charset="UTF-8">
            <title>Ticket de Reserva - APT Pullman Tours</title>
            <style>
                body { font-family: Arial, sans-serif; margin: 0; padding: 20px; }
                @page { size: A4; margin: 12mm; }
                @media print { body { -webkit-print-color-adjust: exact; print-color-adjust: exact; } svg { shape-rendering: crispEdges; } }
            </style>
        </head>
        <body>
            ${htmlReservaParaImprimir}
        </body>
        </html>
    `);
    doc.close();

    // Respaldo: si el código de barras quedó vacío, se dibuja ahora
    try {
        const svg = iframe.contentWindow.document.querySelector('#barcode-print-popup');
        const code = svg?.getAttribute('data-code');
        if (svg && code && typeof window.JsBarcode === 'function') {
            window.JsBarcode(svg, code, { format: "CODE128", lineColor: "#000", width: 2, height: 50, displayValue: true });
        }
    } catch (e) { console.warn("No se pudo regenerar el código de barras:", e); }

    iframe.contentWindow.onafterprint = limpiar;

    // Espera a que carguen las imágenes del mapa (máx. 6 s) antes de abrir el diálogo de impresión
    const esperas = Array.from(iframe.contentWindow.document.images).map(img =>
        img.complete ? Promise.resolve() : new Promise(r => { img.addEventListener("load", r); img.addEventListener("error", r); })
    );
    Promise.race([Promise.all(esperas), new Promise(r => setTimeout(r, 6000))]).then(() => {
        setTimeout(() => {
            try { iframe.contentWindow.focus(); iframe.contentWindow.print(); }
            catch (e) { console.error("Error al imprimir:", e); limpiar(); }
        }, 300);
    });
    setTimeout(limpiar, 120000);   // limpieza de seguridad
}

/* ---BLOQUE 10-bis: BUSCADOR, CUPÓN Y PAGOS--- */
function configurarBuscadorXSS() {
    const buscador = $("buscadorDestinos"); const contenedorTarjetas = $("contenedorTarjetas"); const resultadoBusqueda = $("resultadoBusqueda"); if (!buscador || !contenedorTarjetas) return;
    buscador.addEventListener("input", function () {
        const texto = this.value.trim().toLowerCase(); resultadoBusqueda.textContent = texto.length > 0 ? "Buscando: " + this.value : ""; resultadoBusqueda.className = texto.length > 0 ? "mt-2 text-center small text-primary fw-bold" : "mt-2 text-center small text-muted";
        const tarjetas = document.querySelectorAll(".tarjeta-viaje-premium"); let encontrados = 0;
        tarjetas.forEach(tarjeta => { const nombre = tarjeta.dataset.destino.toLowerCase(); if (nombre.includes(texto)) { tarjeta.parentElement.style.display = "block"; encontrados++; } else { tarjeta.parentElement.style.display = "none"; } });
        if (encontrados === 0 && texto !== "") { resultadoBusqueda.textContent = `No se encontraron viajes.`; resultadoBusqueda.className = "mt-2 text-center small text-danger"; }
    });
}

function configurarPagos() {
    const radios = document.querySelectorAll('input[name="metodoPago"]'); const formTarjeta = $("formularioTarjeta"); const msjEfectivo = $("mensajeEfectivo");
    radios.forEach(radio => { radio.addEventListener("change", function () { if (this.value === "tarjeta") { formTarjeta.classList.remove("d-none"); msjEfectivo.classList.add("d-none"); } else { formTarjeta.classList.add("d-none"); msjEfectivo.classList.remove("d-none"); } }); });

    $("tarjetaNumero")?.addEventListener("input", function () { let val = this.value.replace(/\D/g, "").slice(0, 16); val = val.replace(/(.{4})/g, "$1 ").trim(); this.value = val; });

    // MM/AA: agrega "/" solo al escribir (no al borrar)
    $("tarjetaExp")?.addEventListener("input", function (ev) {
        this.value = this.value.replace(/[^0-9\/]/g, '').slice(0, 5);
        const borrando = ev.inputType && ev.inputType.startsWith("delete");
        if (!borrando && this.value.length === 2 && !this.value.includes('/')) this.value += '/';
    });

    $("btnPagarTarjeta")?.addEventListener("click", () => {
        const nom = $("tarjetaNombre").value.trim(); const num = $("tarjetaNumero").value.replace(/\s/g, ""); const exp = $("tarjetaExp").value; const cvv = $("tarjetaCVV").value;

        if (num.length !== 16) { mostrarToast("La tarjeta debe tener 16 dígitos.", "error"); return; }
        if (!/^(0[1-9]|1[0-2])\/\d{2}$/.test(exp)) { mostrarToast("Fecha de expiración inválida (MM/AA).", "error"); return; }
        const [mm, aa] = exp.split("/").map(Number); const ahora = new Date();
        if (aa < ahora.getFullYear() % 100 || (aa === ahora.getFullYear() % 100 && mm < ahora.getMonth() + 1)) { mostrarToast("La tarjeta está vencida.", "error"); return; }
        if (!/^\d{3}$/.test(cvv)) { mostrarToast("El CVV debe tener 3 dígitos.", "error"); return; }
        if (!nombreValido(nom)) { mostrarToast("Nombre del titular inválido (solo letras).", "error"); return; }
        if (!htmlReservaParaImprimir) { mostrarToast("Primero cotiza tu viaje para poder pagar.", "error"); return; }

        mostrarToast("Procesando pago... ¡Pago exitoso!", "exito");
        setTimeout(() => {
            $("formCotizacion").reset();
            $("contenedorAcompanantes").innerHTML = "";
            estado.cuponAplicado = false; estado.cuponValidado = false; estado.totalAnterior = 0;
            try { localStorage.removeItem("apt_carrito"); } catch (e) {}
            formTarjeta.classList.add("d-none"); msjEfectivo.classList.remove("d-none");
            const ef = $("pagoEfectivo"); if (ef) ef.checked = true;
            actualizarContadorAcompanantes();
            mostrarToast("¡Gracias por tu compra!", "exito");
        }, 1500);
    });
}

function configurarFecha() {
    const inputFecha = $("fecha"); if (!inputFecha) return;
    const fechaMinima = hoyStr();
    inputFecha.setAttribute("min", fechaMinima);
    inputFecha.addEventListener("change", function () { if (this.value && this.value < fechaMinima) { this.classList.add("is-invalid"); mostrarToast("La fecha no puede ser en el pasado.", "error"); this.value = ""; } else { this.classList.remove("is-invalid"); } programarResumen(); });

    const adminFecha = $("adminFecha"); if (adminFecha) {
        adminFecha.setAttribute("min", fechaMinima);
        adminFecha.addEventListener("change", function () {
            // Se permite conservar la fecha original de un viaje que se está editando
            if (this.value && this.value < fechaMinima && this.value !== this.dataset.original) {
                this.classList.add("is-invalid");
                mostrarToast("La fecha del viaje no puede ser en el pasado.", "error");
                this.value = "";
            } else {
                this.classList.remove("is-invalid");
            }
        });
    }
}

/* ---BLOQUE 11: ADMINISTRACIÓN (CRUD + BUSCADOR)--- */
const normalizar = (s) => String(s).toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").trim();

function filtrarAdmin() {
    const input = $("buscadorAdmin"); if (!input) return;
    const q = normalizar(input.value);
    let totalVisibles = 0, totalFilas = 0;
    ["adminTablaClientes", "adminTablaReservas"].forEach(id => {
        const tb = $(id); if (!tb) return;
        tb.querySelectorAll(".fila-sin-resultados").forEach(f => f.remove());
        const filas = [...tb.querySelectorAll("tr")].filter(tr => !tr.querySelector("td[colspan]"));
        let visibles = 0;
        filas.forEach(tr => { const ok = !q || normalizar(tr.textContent).includes(q); tr.style.display = ok ? "" : "none"; if (ok) visibles++; });
        totalVisibles += visibles; totalFilas += filas.length;
        if (q && filas.length > 0 && visibles === 0) tb.insertAdjacentHTML("beforeend", `<tr class="fila-sin-resultados"><td colspan="7" class="text-center text-muted">Sin coincidencias.</td></tr>`);
    });
    const info = $("resultadoBusquedaAdmin");
    if (info) info.textContent = q ? `${totalVisibles} de ${totalFilas} registros coinciden con "${input.value.trim()}"` : "";
}

function cargarClientesAdmin() {
    const tbody = $("adminTablaClientes"); if (!tbody) return; tbody.innerHTML = '<tr><td colspan="6" class="text-center text-muted">Cargando...</td></tr>';
    fetch(`${API_URL}/clientes`).then(res => res.json()).then(data => {
        if (data.estatus !== "exito") { tbody.innerHTML = `<tr><td colspan="6" class="text-danger">Error: ${escapeHTML(data.mensaje)}</td></tr>`; return; }
        if (data.datos.length === 0) { tbody.innerHTML = '<tr><td colspan="6" class="text-center text-muted">No hay clientes registrados.</td></tr>'; return; }
        const clientesUnicos = {};
        data.datos.forEach(row => {
            if (!clientesUnicos[row.id]) clientesUnicos[row.id] = { id: row.id, nombre: row.nombre, correo: row.correo, edad: row.edad, viajes: [] };
            if (row.destino) clientesUnicos[row.id].viajes.push({ id_reserva: row.id_reserva, destino: row.destino, fecha: row.fecha_viaje, pax: row.num_pasajeros, total: row.total_pagado });
        });
        let html = "";
        Object.values(clientesUnicos).forEach(c => {
            let textoViajes = '<span class="text-muted">Sin viajes</span>';
            if (c.viajes.length > 0) textoViajes = c.viajes.map(v => `${escapeHTML(v.destino)} (${escapeHTML(v.pax)} pax)`).join('<br>');
            const primerViaje = c.viajes[0] || { id_reserva: 0, destino: "", fecha: "", pax: 1, total: 0 };
            // encodeURIComponent no codifica el apóstrofe: se codifica a mano para no romper el onclick (XSS)
            const datosEdicion = encodeURIComponent(JSON.stringify({ cliente: c, viaje: primerViaje })).replace(/'/g, "%27");
            html += `
                <tr>
                    <td><span class="badge bg-secondary">${escapeHTML(c.id)}</span></td>
                    <td>${escapeHTML(c.nombre)}</td>
                    <td>${escapeHTML(c.correo)}</td>
                    <td>${escapeHTML(c.edad)}</td>
                    <td class="small">${textoViajes}</td>
                    <td class="text-center">
                        <button class="btn btn-sm btn-warning me-1" onclick="prepararEdicionCompleta('${datosEdicion}')">✏️</button>
                        <button class="btn btn-sm btn-danger" onclick="eliminarCliente(${Number(c.id)})">🗑️</button>
                    </td>
                </tr>`;
        });
        tbody.innerHTML = html;
        filtrarAdmin();
    }).catch(() => { tbody.innerHTML = `<tr><td colspan="6" class="text-danger">Error de conexión.</td></tr>`; });
}

function cargarReservasAdmin() {
    const tbody = $("adminTablaReservas"); if (!tbody) return; tbody.innerHTML = '<tr><td colspan="7" class="text-center text-muted">Cargando...</td></tr>';
    fetch(`${API_URL}/reservas`).then(res => res.json()).then(data => {
        if (data.estatus !== "exito") { tbody.innerHTML = `<tr><td colspan="7" class="text-danger">Error: ${escapeHTML(data.mensaje)}</td></tr>`; return; }
        if (data.datos.length === 0) { tbody.innerHTML = '<tr><td colspan="7" class="text-center text-muted">No hay reservas registradas.</td></tr>'; return; }
        tbody.innerHTML = data.datos.map(r => `<tr>
            <td><span class="badge bg-secondary">${escapeHTML(r.id)}</span></td>
            <td>${escapeHTML(r.nombre_cliente)}</td>
            <td>${escapeHTML(r.destino)}</td>
            <td>${escapeHTML(r.fecha_viaje || 'No definida')}</td>
            <td>${escapeHTML(r.num_pasajeros)}</td>
            <td>$${Number(r.total_pagado).toLocaleString("es-MX")}</td>
            <td class="text-center"><button class="btn btn-sm btn-danger" onclick="eliminarReserva(${Number(r.id)})">🗑️</button></td>
        </tr>`).join('');
        filtrarAdmin();
    }).catch(() => { tbody.innerHTML = `<tr><td colspan="7" class="text-danger">Error de conexión.</td></tr>`; });
}

window.calcularTotalAdmin = function () {
    const destino = $("adminDestino").value;
    const pasajeros = Math.min(50, Math.max(1, parseInt($("adminPasajeros").value, 10) || 1));
    const conDescuento = $("adminSwitchDescuento").checked;
    if (!destino || !DESTINOS[destino]) { $("adminTotal").value = 0; return; }
    const precioBase = DESTINOS[destino].precio * pasajeros;
    $("adminTotal").value = conDescuento ? redondear(precioBase * 0.90) : precioBase;
};

const formAdmin = $("formCliente");
if (formAdmin) {
    formAdmin.addEventListener("submit", (e) => {
        e.preventDefault();
        const id = $("adminId").value; const reservaId = $("adminReservaId").value;
        const nombre = $("adminNombre").value.trim(); const correo = $("adminCorreo").value.trim(); const edad = $("adminEdad").value.trim();
        const destino = $("adminDestino").value; const fecha = $("adminFecha").value; const pasajeros = parseInt($("adminPasajeros").value, 10);

        if (!nombre || !correo || !edad) { mostrarToast("Los campos del cliente son obligatorios", "error"); return; }
        if (!nombreValido(nombre)) { mostrarToast("El nombre solo debe tener letras (mínimo 2).", "error"); return; }
        if (!esCorreoValido(correo)) { mostrarToast("Correo inválido (ej. usuario@gmail.com).", "error"); return; }
        if (!esEdadValida(edad)) { mostrarToast("Edad entre 18 y 120.", "error"); return; }
        if (destino) {
            if (!DESTINOS[destino]) { mostrarToast("Destino inválido.", "error"); return; }
            if (!fecha) { mostrarToast("Selecciona la fecha del viaje.", "error"); return; }
            // Fecha pasada solo se rechaza si el admin la cambió (permite editar la edad de un cliente con viaje antiguo)
            if (fecha < hoyStr() && fecha !== $("adminFecha").dataset.original) { mostrarToast("La fecha del viaje no puede ser en el pasado.", "error"); return; }
            if (isNaN(pasajeros) || pasajeros < 1 || pasajeros > 50) { mostrarToast("Pasajeros entre 1 y 50.", "error"); return; }
        }

        const baseReal = destino ? DESTINOS[destino].precio * pasajeros : 0;
        const total = $("adminSwitchDescuento").checked ? redondear(baseReal * 0.90) : baseReal;

        const method = id ? 'PUT' : 'POST'; const url = id ? `${API_URL}/clientes/${id}` : `${API_URL}/clientes`;

        fetch(url, { method, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ nombre, correo, edad: parseInt(edad, 10) }) })
        .then(res => res.json())
        .then(dataCliente => {
            if (dataCliente.estatus !== "exito") throw new Error(dataCliente.mensaje);
            if (destino) {
                const esUpdate = id && reservaId && reservaId !== "0";
                const viajeUrl = esUpdate ? `${API_URL}/reservas/${reservaId}` : `${API_URL}/reservas`;
                const viajeData = { id_cliente: id || dataCliente.datos.id, destino, fecha_viaje: fecha, num_pasajeros: pasajeros, total_pagado: total, cupon: $("adminSwitchDescuento").checked ? CUPON_VALIDO : "" };
                return fetch(viajeUrl, { method: esUpdate ? 'PUT' : 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(viajeData) }).then(res => res.json());
            }
            return { estatus: "exito" };
        })
        .then(dataViaje => {
            if (dataViaje.estatus === "exito") { mostrarToast("Cliente y Viaje guardados correctamente", "exito"); cancelarEdicion(); cargarClientesAdmin(); cargarReservasAdmin(); }
            else { mostrarToast(`Error en viaje: ${dataViaje.mensaje}`, "error"); }
        })
        .catch(err => { mostrarToast(`Error: ${err.message}`, "error"); });
    });
}

window.prepararEdicionCompleta = function (datosString) {
    const datos = JSON.parse(decodeURIComponent(datosString)); const c = datos.cliente; const v = datos.viaje;
    $("adminId").value = c.id; $("adminNombre").value = c.nombre; $("adminCorreo").value = c.correo; $("adminEdad").value = c.edad;
    $("adminReservaId").value = v.id_reserva || "0"; $("adminDestino").value = v.destino || ""; $("adminFecha").value = v.fecha || ""; $("adminPasajeros").value = v.pax || 1; $("adminTotal").value = v.total || 0;
    $("adminFecha").dataset.original = $("adminFecha").value;   // fecha original del viaje en edición
    $("adminSwitchDescuento").checked = false;
    document.querySelectorAll("#formCliente .is-valid, #formCliente .is-invalid").forEach(el => el.classList.remove("is-valid", "is-invalid"));
    $("adminFormTitle").textContent = `Editando Cliente ID: ${c.id}`; $("btnAdminGuardar").textContent = "Actualizar Cliente y Viaje"; $("btnAdminGuardar").className = "btn btn-warning w-100"; $("btnAdminCancelar").classList.remove("d-none");
    $("formCliente").scrollIntoView({ behavior: "smooth", block: "center" });
};

window.cancelarEdicion = function () {
    $("formCliente").reset(); $("adminId").value = ""; $("adminReservaId").value = ""; $("adminSwitchDescuento").checked = false; $("adminTotal").value = 0;
    $("adminFecha").dataset.original = "";
    document.querySelectorAll("#formCliente .is-valid, #formCliente .is-invalid").forEach(el => el.classList.remove("is-valid", "is-invalid"));
    $("adminFormTitle").textContent = "Registrar Nuevo Cliente"; $("btnAdminGuardar").textContent = "Guardar Cliente"; $("btnAdminGuardar").className = "btn btn-success w-100"; $("btnAdminCancelar").classList.add("d-none");
};

window.eliminarCliente = function (id) {
    if (!confirm(`¿Estás seguro de eliminar al cliente con ID ${id} y todas sus reservas?`)) return;
    fetch(`${API_URL}/clientes/${id}`, { method: 'DELETE' }).then(res => res.json()).then(data => {
        if (data.estatus === "exito") { mostrarToast(data.mensaje, "exito"); cargarClientesAdmin(); cargarReservasAdmin(); } else { mostrarToast(`Error: ${data.mensaje}`, "error"); }
    }).catch(() => { mostrarToast("Error al intentar eliminar.", "error"); });
};

window.eliminarReserva = function (id) {
    if (!confirm(`¿Eliminar la reserva con ID ${id}?`)) return;
    fetch(`${API_URL}/reservas/${id}`, { method: 'DELETE' }).then(res => res.json()).then(data => {
        if (data.estatus === "exito") { mostrarToast(data.mensaje, "exito"); cargarClientesAdmin(); cargarReservasAdmin(); } else { mostrarToast(`Error: ${data.mensaje}`, "error"); }
    }).catch(() => { mostrarToast("Error al intentar eliminar la reserva.", "error"); });
};

/* ---BLOQUE 12: INICIALIZACIÓN GENERAL--- */
document.addEventListener("DOMContentLoaded", () => {
    restaurarSesion(); cargarCarrito(); configurarFecha(); crearTarjetas(); configurarBuscadorXSS(); configurarPagos(); configurarEscaneo();
    // cargarCarrito corre antes de crear las tarjetas: se marca la seleccionada ahora
    if ($("destino").value) { document.querySelector(`.tarjeta-viaje-premium[data-destino="${$("destino").value}"]`)?.classList.add("seleccionada"); }

    const io = new IntersectionObserver((entries) => { entries.forEach(e => { if (e.isIntersecting) { e.target.classList.add("visible"); io.unobserve(e.target); } }); }, { threshold: 0.1 });
    document.querySelectorAll(".bloque").forEach(el => { el.classList.add("reveal"); io.observe(el); });

    $("formLogin").addEventListener("submit", validarLogin); $("btnNavCerrarSesion").addEventListener("click", cerrarSesion);
    $("btnCotizar").addEventListener("click", calcularCotizacion); $("btnLimpiar").addEventListener("click", limpiarFormulario); $("btnImprimir").addEventListener("click", imprimirResumen);
    $("formCotizacion").addEventListener("input", programarResumen); $("formCotizacion").addEventListener("change", programarResumen);
    $("pasajeros").addEventListener("input", actualizarContadorAcompanantes); $("pasajeros").addEventListener("change", actualizarContadorAcompanantes);
    $("btnAgregarAcompanante").addEventListener("click", () => agregarAcompanante());

    $("btnCarruselMovil")?.addEventListener("click", () => { const activo = document.querySelector("#carouselAPT .carousel-item.active"); if (activo) seleccionarDestino(activo.dataset.destino); });

    let paqueteSeleccionado = "";
    document.querySelectorAll(".btn-reservar-paquete").forEach(btn => {
        btn.addEventListener("click", function () {
            paqueteSeleccionado = this.getAttribute("data-paquete");
            const texto = $("textoReserva");
            const btnAccion = $("btnModalReservaAccion");

            if (estado.sesion) {
                texto.innerHTML = `Estás a un paso de reservar <strong>${escapeHTML(paqueteSeleccionado)}</strong>.`;
                btnAccion.textContent = "Ir a cotizar";
            } else {
                texto.innerHTML = `Para reservar <strong>${escapeHTML(paqueteSeleccionado)}</strong>, primero debes iniciar sesión.`;
                btnAccion.textContent = "Iniciar sesión";
            }
            bootstrap.Modal.getOrCreateInstance($("modalReserva")).show();
        });
    });

    $("btnModalReservaAccion")?.addEventListener("click", () => { bootstrap.Modal.getInstance($("modalReserva"))?.hide(); if (estado.sesion) { $("destino").value = paqueteSeleccionado; programarResumen(); $("titulo-cotizador").scrollIntoView({ behavior: "smooth", block: "center" }); mostrarToast("Destino cargado", "exito"); } else { setTimeout(() => { bootstrap.Modal.getOrCreateInstance($("modalLogin")).show(); mostrarToast("Inicia sesión", "info"); }, 400); } });

    $("logoDescuento").addEventListener("click", (e) => { e.preventDefault(); pulsoBoton(e.target); bootstrap.Modal.getOrCreateInstance($("modalDescuento")).show(); });
    $("btnAplicarCupon").addEventListener("click", aplicarCupon); $("inputCupon").addEventListener("keypress", (e) => { if (e.key === "Enter") aplicarCupon(); });

    $("eslogan").addEventListener("click", function () { this.classList.add("shimmer"); setTimeout(() => this.classList.remove("shimmer"), 3000); });
    $("btnModo").addEventListener("click", () => { const activo = document.body.classList.toggle("modo-oscuro"); try { localStorage.setItem("tema-apt", activo ? "oscuro" : "claro"); } catch (e) {} const icono = $("iconoTema"); if (activo) icono.innerHTML = `<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.93 4.93l1.41 1.41M17.66 17.66l1.41 1.41M2 12h2M20 12h2M4.93 19.07l1.41-1.41M17.66 6.34l1.41-1.41" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>`; else icono.innerHTML = `<path d="M12 3a9 9 0 1 0 9 9c0-.46-.04-.92-.1-1.36a5.39 5.39 0 0 1-4.4 2.26 5.4 5.4 0 0 1-3.14-9.8c-.44-.06-.9-.1-1.36-.1z"/>`; });

    // Restaurar tema guardado
    try { if (localStorage.getItem("tema-apt") === "oscuro") $("btnModo").click(); } catch (e) {}

    actualizarContadorAcompanantes(); if (window.bootstrap && bootstrap.Tooltip) document.querySelectorAll('[data-bs-toggle="tooltip"]').forEach(el => new bootstrap.Tooltip(el));

    if ($("adminTablaClientes")) {
        cargarClientesAdmin(); cargarReservasAdmin();
        if ($("btnAdminCancelar")) $("btnAdminCancelar").addEventListener("click", cancelarEdicion);
        $("buscadorAdmin")?.addEventListener("input", filtrarAdmin);
        $("btnLimpiarBusquedaAdmin")?.addEventListener("click", () => { $("buscadorAdmin").value = ""; filtrarAdmin(); });

        const adminTotal = $("adminTotal");
        if (adminTotal) {
            adminTotal.readOnly = true;
            adminTotal.style.cursor = "not-allowed";
            adminTotal.classList.add("bg-secondary", "text-white");
        }

        // El switch ya llama calcularTotalAdmin() desde el HTML; aquí solo destino y pasajeros
        $("adminDestino")?.addEventListener("change", window.calcularTotalAdmin);
        $("adminPasajeros")?.addEventListener("input", window.calcularTotalAdmin);
    }
});

function limpiarFormulario() {
    $("formCotizacion").reset();
    $("contenedorAcompanantes").innerHTML = "";
    estado.cuponAplicado = false;
    estado.cuponValidado = false;
    $("switchDescuento").checked = false;
    estado.totalAnterior = 0;
    htmlReservaParaImprimir = "";
    document.querySelectorAll(".tarjeta-viaje-premium").forEach(c => c.classList.remove("seleccionada"));
    document.querySelectorAll(".is-valid, .is-invalid").forEach(el => el.classList.remove("is-valid", "is-invalid"));
    try { localStorage.removeItem("apt_carrito"); } catch (e) {}
    $("formularioTarjeta")?.classList.add("d-none"); $("mensajeEfectivo")?.classList.remove("d-none");
    actualizarContadorAcompanantes();
    programarResumen();
    mostrarToast("Formulario limpiado", "info");
}

function aplicarCupon() {
    const input = $("inputCupon"); const msg = $("mensajeCupon"); const codigo = input.value.trim().toUpperCase();
    if (codigo === CUPON_VALIDO) {
        estado.cuponValidado = true; estado.cuponAplicado = true; $("switchDescuento").checked = true;
        msg.textContent = "¡Cupón aplicado! 10% de descuento."; msg.className = "alert alert-success"; msg.classList.remove("d-none");
        mostrarToast("Descuento aplicado", "exito");
        programarResumen();
        setTimeout(() => { bootstrap.Modal.getInstance($("modalDescuento"))?.hide(); input.value = ""; msg.classList.add("d-none"); }, 1500);
    } else {
        // Un código incorrecto no aplica nada ni altera un descuento ya activo (prueba 2.4)
        msg.textContent = "Código de cupón inválido."; msg.className = "alert alert-danger"; msg.classList.remove("d-none");
    }
}


/* ---BLOQUE 13: ESCÁNER DE CÓDIGO DE BARRAS (PDF / IMAGEN)--- */
// Las librerías (pdf.js y ZXing) se cargan solo la primera vez que se usa el escáner.
const RE_FOLIO = /^APT-\d{6}-[A-F0-9]{6}$/;
const LIBS_ESCANER = {
    pdfjs: "https://cdn.jsdelivr.net/npm/pdfjs-dist@3.11.174/build/pdf.min.js",
    pdfWorker: "https://cdn.jsdelivr.net/npm/pdfjs-dist@3.11.174/build/pdf.worker.min.js",
    zxing: "https://cdn.jsdelivr.net/npm/@zxing/library@0.21.3/umd/index.min.js"
};
const _scriptsCargados = {};

function cargarScriptExterno(url) {
    if (!_scriptsCargados[url]) {
        _scriptsCargados[url] = new Promise((ok, fail) => {
            const s = document.createElement("script");
            s.src = url; s.onload = ok;
            s.onerror = () => { delete _scriptsCargados[url]; fail(new Error("No se pudo cargar " + url)); };
            document.head.appendChild(s);
        });
    }
    return _scriptsCargados[url];
}

function decodificarCanvas(canvas) {
    if (typeof ZXing === "undefined") return null;
    const hints = new Map();
    hints.set(ZXing.DecodeHintType.TRY_HARDER, true);
    hints.set(ZXing.DecodeHintType.POSSIBLE_FORMATS, [ZXing.BarcodeFormat.CODE_128]);
    const reader = new ZXing.MultiFormatReader();
    reader.setHints(hints);
    const intentar = (cv) => {
        const bitmap = new ZXing.BinaryBitmap(new ZXing.HybridBinarizer(new ZXing.HTMLCanvasElementLuminanceSource(cv)));
        try { return reader.decode(bitmap).getText(); } catch (e) { return null; }
    };
    let t = intentar(canvas);
    if (t) return t;
    // Reintento: imagen en blanco y negro puro (quita los grises de los bordes de las barras)
    try {
        const bn = canvasBlanco(canvas.width, canvas.height);
        const ctx = bn.getContext("2d", { willReadFrequently: true });
        ctx.drawImage(canvas, 0, 0);
        const img = ctx.getImageData(0, 0, bn.width, bn.height), d = img.data;
        for (let i = 0; i < d.length; i += 4) { const v = (d[i] + d[i + 1] + d[i + 2]) / 3 < 150 ? 0 : 255; d[i] = d[i + 1] = d[i + 2] = v; }
        ctx.putImageData(img, 0, 0);
        t = intentar(bn);
        bn.width = bn.height = 0;
    } catch (e) { /* sin reintento */ }
    return t;
}

function canvasBlanco(w, h) {
    const c = document.createElement("canvas");
    c.width = Math.ceil(w); c.height = Math.ceil(h);
    const ctx = c.getContext("2d", { willReadFrequently: true });
    ctx.fillStyle = "#fff"; ctx.fillRect(0, 0, c.width, c.height);
    return c;
}

// Decodifica el canvas completo y, si falla, por franjas horizontales (ayuda en páginas grandes con mapas y texto)
function decodificarPorFranjas(canvas) {
    let t = decodificarCanvas(canvas);
    if (t) return t;
    const franjas = 6, alto = Math.ceil(canvas.height / franjas), solape = Math.floor(alto * 0.5);
    for (let i = 0; i < franjas; i++) {
        const y = Math.max(0, i * alto - solape / 2);
        const h = Math.min(canvas.height - y, alto + solape);
        if (h <= 0) continue;
        const parte = canvasBlanco(canvas.width, h);
        parte.getContext("2d").drawImage(canvas, 0, y, canvas.width, h, 0, 0, canvas.width, h);
        t = decodificarCanvas(parte);
        if (t) return t;
    }
    return null;
}

async function textoDesdePDF(file) {
    await cargarScriptExterno(LIBS_ESCANER.pdfjs);
    pdfjsLib.GlobalWorkerOptions.workerSrc = LIBS_ESCANER.pdfWorker;
    const pdf = await pdfjsLib.getDocument({ data: await file.arrayBuffer() }).promise;
    const paginas = Math.min(pdf.numPages, 5);

    // 1) Lectura de las barras
    for (const escala of [2, 3, 4]) {
        for (let p = 1; p <= paginas; p++) {
            const page = await pdf.getPage(p);
            const vp = page.getViewport({ scale: escala });
            const canvas = canvasBlanco(vp.width, vp.height);
            await page.render({ canvasContext: canvas.getContext("2d"), viewport: vp }).promise;
            const texto = decodificarPorFranjas(canvas);
            canvas.width = canvas.height = 0;
            if (texto) return { texto, via: "barras" };
        }
    }

    // 2) Respaldo: el folio impreso como texto en el boleto
    let textoPDF = "";
    for (let p = 1; p <= paginas; p++) {
        const page = await pdf.getPage(p);
        const tc = await page.getTextContent();
        textoPDF += tc.items.map(it => it.str).join(" ") + " ";
    }
    const m = textoPDF.toUpperCase().replace(/\s+/g, "").match(/APT-\d{6}-[A-F0-9]{6}/);
    return m ? { texto: m[0], via: "texto" } : null;
}

async function textoDesdeImagen(file) {
    const bmp = await createImageBitmap(file);
    for (const k of [1, 2]) {
        if (bmp.width * k > 6000) break;
        const canvas = canvasBlanco(bmp.width * k, bmp.height * k);
        canvas.getContext("2d").drawImage(bmp, 0, 0, canvas.width, canvas.height);
        const texto = decodificarCanvas(canvas);
        if (texto) return texto;
    }
    return null;
}

function asegurarModalEscaneo() {
    if ($("modalEscaneo")) return;
    document.body.insertAdjacentHTML("beforeend", `
    <div class="modal fade" id="modalEscaneo" tabindex="-1" aria-labelledby="modalEscaneoLabel" aria-hidden="true">
        <div class="modal-dialog modal-dialog-centered">
            <div class="modal-content">
                <div class="modal-header">
                    <h5 class="modal-title" id="modalEscaneoLabel">Escáner de código de barras</h5>
                    <button type="button" class="btn-close" data-bs-dismiss="modal" aria-label="Cerrar"></button>
                </div>
                <div class="modal-body" id="cuerpoEscaneo"></div>
                <div class="modal-footer">
                    <button type="button" class="btn btn-outline-primary" id="btnEscanearOtro">Escanear otro archivo</button>
                    <button type="button" class="btn btn-secondary" data-bs-dismiss="modal">Cerrar</button>
                </div>
            </div>
        </div>
    </div>`);
    $("btnEscanearOtro").addEventListener("click", () => $("inputEscaneo").click());
}

function mostrarEscaneo(html) {
    asegurarModalEscaneo();
    $("cuerpoEscaneo").innerHTML = html;
    bootstrap.Modal.getOrCreateInstance($("modalEscaneo")).show();
}

const alertaEscaneo = (tipo, titulo, detalle = "") =>
    `<div class="alert alert-${tipo} mb-0"><strong>${titulo}</strong>${detalle ? `<div class="mt-1 small">${detalle}</div>` : ""}</div>`;

async function procesarArchivoEscaneo(file) {
    mostrarEscaneo(`<div class="text-center py-3"><div class="spinner-border text-primary" role="status"></div><p class="mt-3 mb-0">Analizando "${escapeHTML(file.name)}"…</p></div>`);

    const esPDF = file.type === "application/pdf" || /\.pdf$/i.test(file.name);
    const esImagen = file.type.startsWith("image/");
    if (!esPDF && !esImagen) { mostrarEscaneo(alertaEscaneo("danger", "❌ Archivo no compatible", "Sube el boleto en PDF o una imagen (JPG/PNG).")); return; }
    if (file.size > 15 * 1024 * 1024) { mostrarEscaneo(alertaEscaneo("danger", "❌ Archivo demasiado grande", "El máximo es 15 MB.")); return; }

    let leido, via = "barras", zxingOk = true;
    try {
        await cargarScriptExterno(LIBS_ESCANER.zxing).catch(() => { zxingOk = false; console.warn("ZXing no cargó"); });
        if (esPDF) { const r = await textoDesdePDF(file); leido = r?.texto; via = r?.via || "barras"; }
        else leido = await textoDesdeImagen(file);
    } catch (e) {
        console.error("Error al leer el archivo:", e);
        mostrarEscaneo(alertaEscaneo("danger", "No se pudo leer el archivo", "Revisa tu conexión (se cargan librerías de lectura) o que el archivo no esté dañado."));
        return;
    }

    if (!leido) {
        mostrarEscaneo(alertaEscaneo("danger", "❌ No se encontró ningún código de barras legible",
            zxingOk ? "Verifica que sea el boleto original (generado con la versión actual) y que el código se vea completo y nítido."
                    : "No se pudo cargar la librería de lectura (revisa tu internet o bloqueadores de anuncios) e inténtalo de nuevo."));
        return;
    }

    const folio = leido.trim().toUpperCase();
    if (!RE_FOLIO.test(folio)) {
        mostrarEscaneo(alertaEscaneo("danger", "❌ Código NO válido", `Se leyó "<code>${escapeHTML(leido.trim().slice(0, 40))}</code>", pero no tiene el formato de un folio APT (APT-AAMMDD-XXXXXX).`));
        return;
    }

    try {
        const res = await fetch(`${API_URL}/validar_folio/${encodeURIComponent(folio)}`);
        let data = null;
        try { data = await res.json(); } catch (e) { /* respuesta no JSON */ }
        if (!data) {
            mostrarEscaneo(alertaEscaneo("danger", "No se pudo verificar el folio", `El servidor respondió ${res.status} sin datos válidos. Si es la primera vez, vuelve a desplegar app.py en Render: debe existir la ruta /api/validar_folio.`));
            return;
        }
        if (data.estatus !== "exito") {
            mostrarEscaneo(alertaEscaneo("danger", "❌ Código NO válido", `El folio <code>${escapeHTML(folio)}</code> tiene el formato correcto pero no existe en el sistema (reserva inexistente o cancelada).`));
            return;
        }
        const d = data.datos;
        const vigente = d.fecha_viaje >= hoyStr();
        const fechaTxt = String(d.fecha_viaje).split("-").reverse().join("/");
        const cabecera = vigente
            ? alertaEscaneo("success", "✅ Código de barras VÁLIDO", "Reserva vigente.")
            : alertaEscaneo("warning", "⚠️ Código válido, pero el viaje ya se realizó", `La fecha del viaje (${escapeHTML(fechaTxt)}) ya pasó.`);
        mostrarEscaneo(`
            ${cabecera}
            ${via === "texto" ? '<div class="small text-muted mt-2">Nota: no se pudieron decodificar las barras; se verificó el folio impreso en el boleto.</div>' : ""}
            <p class="mt-3 mb-2">Esta reserva es para <strong>${escapeHTML(d.nombre_cliente)}</strong>, con destino a <strong>${escapeHTML(d.destino)}</strong> el <strong>${escapeHTML(fechaTxt)}</strong>, para <strong>${escapeHTML(d.num_pasajeros)}</strong> pasajero(s).</p>
            <ul class="list-group list-group-flush small">
                <li class="list-group-item d-flex justify-content-between"><span>Folio</span><strong>${escapeHTML(d.folio)}</strong></li>
                <li class="list-group-item d-flex justify-content-between"><span>Cliente</span><strong>${escapeHTML(d.nombre_cliente)}</strong></li>
                <li class="list-group-item d-flex justify-content-between"><span>Destino</span><strong>${escapeHTML(d.destino)}</strong></li>
                <li class="list-group-item d-flex justify-content-between"><span>Fecha del viaje</span><strong>${escapeHTML(fechaTxt)}</strong></li>
                <li class="list-group-item d-flex justify-content-between"><span>Pasajeros</span><strong>${escapeHTML(d.num_pasajeros)}</strong></li>
                <li class="list-group-item d-flex justify-content-between"><span>Total pagado</span><strong>${formatoMXN(Number(d.total_pagado))}</strong></li>
                <li class="list-group-item"><span>Punto de encuentro</span><br><strong>${escapeHTML(PUNTO_ENCUENTRO.direccion)}</strong></li>
            </ul>`);
    } catch (e) {
        mostrarEscaneo(alertaEscaneo("danger", "No se pudo verificar el folio", "Error de conexión con el servidor. Intenta de nuevo."));
    }
}

function configurarEscaneo() {
    const ref = $("btnImprimir"); if (!ref) return;
    const btn = document.createElement("button");
    btn.type = "button"; btn.id = "btnEscanear"; btn.className = "btn btn-outline-primary";
    btn.textContent = "Escanear código de barras";
    const input = document.createElement("input");
    input.type = "file"; input.id = "inputEscaneo"; input.accept = "application/pdf,.pdf,image/*"; input.className = "d-none";
    ref.insertAdjacentElement("afterend", btn);
    btn.insertAdjacentElement("afterend", input);
    btn.addEventListener("click", () => input.click());
    input.addEventListener("change", () => { const f = input.files[0]; input.value = ""; if (f) procesarArchivoEscaneo(f); });
}