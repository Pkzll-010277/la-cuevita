(() => {
  'use strict';

  const TELEFONO_WHATSAPP = "5356382909";
  const TELEFONO_SMS = "+5356382909";
  const CSV_URL = "./data/productos.csv";
  const CSV_TIMEOUT_MS = 6000;

  const STORAGE_KEY = "lacuevita_carrito_v1";
  const STORAGE_DATOS = "lacuevita_datos_entrega_v1";
  const STORAGE_PENDIENTE = "lacuevita_pedido_pendiente_v1";
  const CACHE_PRODUCTOS_KEY = "lacuevita_productos_cache_v1";
  const TUTORIAL_KEY = "lacuevita_tutorial_visto_v1";
  const MONTO_ENVIO_GRATIS = 3000;

  let carrito = [];
  let productosCatalogo = [];
  let productosFiltradosActuales = [];
  let productoModalActual = null;
  let categoriaActual = 'todos';
  let busquedaActual = '';
  let toastTimer = null;
  let sheetAbierto = false;
  let pasoActualTut = 0;

  const $ = (id) => document.getElementById(id);
  const esMobile = () => window.matchMedia('(max-width: 1023px)').matches;
  const fmtPrecio = (n) => '$' + Number(n).toLocaleString('es-ES');

  function esConexionMuyLenta() {
    const c = navigator.connection || navigator.mozConnection || navigator.webkitConnection;
    if (!c) return false;
    return ['slow-2g', '2g'].includes(c.effectiveType);
  }

  function escaparHTML(str) {
    return String(str).replace(/[&<>"']/g, (c) => (
      { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]
    ));
  }

  function esUrlSegura(url) {
    if (typeof url !== 'string') return false;
    const limpia = url.trim();
    if (!limpia) return false;
    if (limpia.startsWith('./') || limpia.startsWith('/')) return true;
    try {
      const parsed = new URL(limpia);
      return parsed.protocol === 'https:' || parsed.protocol === 'http:';
    } catch (e) {
      return false;
    }
  }

  function esProductoPermitido(producto) {
    const texto = [
      producto?.categoria || '',
      producto?.nombre || '',
      producto?.descripcion || ''
    ].join(' ').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();

    const terminosNoPermitidos = /\b(?:alcohol|alcoholica|alcoholicas|licor|licores|cerveza|cervezas|vino|vinos|whisky|whiskey|ron|vodka|tequila|ginebra|gin|brandy|aguardiente|sidra|sake)\b/;
    return !terminosNoPermitidos.test(texto);
  }

  // ===== ELEMENTOS DOM =====
  const btnTema = $('btnTema');
  const iconoTema = $('iconoTema');
  const bannerOffline = $('bannerOffline');
  const estadoRedDot = $('estadoRedDot');
  const estadoRedTxt = $('estadoRedTxt');
  const btnWhatsAppDesktop = $('btnWhatsAppDesktop');
  const btnSheetWhatsApp = $('btnSheetWhatsApp');
  const btnWhatsAppDesktopTxt = $('btnWhatsAppDesktopTxt');
  const btnSheetWhatsAppTxt = $('btnSheetWhatsAppTxt');
  const btnSMSDesktop = $('btnSMSDesktop');
  const btnSheetSMS = $('btnSheetSMS');
  const bannerPendiente = $('bannerPendiente');
  const bannerPendienteTxt = $('bannerPendienteTxt');
  const bannerPendienteBtn = $('bannerPendienteBtn');
  const bannerPendienteConfirmBtn = $('bannerPendienteConfirmBtn');

  const btnVerPedido = $('btnVerPedido');
  const barraResumen = $('barraResumen');
  const barraAccionTxt = $('barraAccionTxt');
  const badgeCarrito = $('badgeCarrito');
  const listaCarritoDesktop = $('listaCarritoDesktop');
  const totalPagarDesktop = $('totalPagarDesktop');
  const desktopCantidad = $('desktopCantidad');
  const listaCarritoSheet = $('listaCarritoSheet');
  const totalPagarSheet = $('totalPagarSheet');
  const bottomSheet = $('bottomSheet');
  const bottomSheetBackdrop = $('bottomSheetBackdrop');
  const btnCerrarSheet = $('btnCerrarSheet');
  const btnSheetSeguir = $('btnSheetSeguir');

  const toast = $('toast');
  const toastMsg = $('toastMsg');
  const toastAccion = $('toastAccion');

  const inputNombreSheet = $('inputNombreSheet');
  const inputDireccionSheet = $('inputDireccionSheet');
  const inputTelefonoSheet = $('inputTelefonoSheet');
  const inputNombreDesktop = $('inputNombreDesktop');
  const inputDireccionDesktop = $('inputDireccionDesktop');
  const inputTelefonoDesktop = $('inputTelefonoDesktop');

  const envioGratisBox = $('envioGratisBox');
  const envioGratisBar = $('envioGratisBar');
  const envioGratisTexto = $('envioGratisTexto');

  const productsGrid = $('productsGrid');
  const searchInput = $('searchInput');
  const tiendaCategorias = $('tiendaCategorias');
  const contadorResultados = $('contadorResultados');

  const imageModal = $('imageModal');
  const modalImage = $('modalImage');
  const modalImageCat = $('modalImageCat');
  const modalImageName = $('modalImageName');
  const modalImageDesc = $('modalImageDesc');
  const modalImagePrice = $('modalImagePrice');
  const modalImageStock = $('modalImageStock');
  const modalBtnAdd = $('modalBtnAdd');
  const btnCerrarImagen = $('btnCerrarImagen');

  // ===== TEMA =====
  function aplicarIconoTema() {
    const oscuro = document.documentElement.classList.contains('dark');
    if (iconoTema) {
      iconoTema.className = oscuro ? 'fa-solid fa-sun text-base text-[#ffde00]' : 'fa-solid fa-moon text-base';
    }
    if (btnTema) {
      btnTema.setAttribute('aria-label', oscuro ? 'Cambiar a modo claro' : 'Cambiar a modo oscuro');
    }
  }
  if (btnTema) {
    btnTema.addEventListener('click', () => {
      const oscuro = document.documentElement.classList.toggle('dark');
      try { localStorage.setItem('lacuevita_tema', oscuro ? 'dark' : 'light'); } catch (e) {}
      aplicarIconoTema();
    });
  }
  aplicarIconoTema();

  // ===== RED =====
  function actualizarEstadoRed() {
    const enLinea = navigator.onLine;
    if (enLinea) {
      bannerOffline?.classList.remove('visible');
      if (estadoRedDot) estadoRedDot.className = 'w-2 h-2 rounded-full bg-green-500';
      if (estadoRedTxt) estadoRedTxt.textContent = 'En línea';
      if (btnWhatsAppDesktopTxt) btnWhatsAppDesktopTxt.textContent = 'Enviar pedido por WhatsApp';
      if (btnSheetWhatsAppTxt) btnSheetWhatsAppTxt.textContent = 'Enviar pedido por WhatsApp';
    } else {
      bannerOffline?.classList.add('visible');
      if (estadoRedDot) estadoRedDot.className = 'w-2 h-2 rounded-full bg-orange-500';
      if (estadoRedTxt) estadoRedTxt.textContent = 'Sin datos';
      if (btnWhatsAppDesktopTxt) btnWhatsAppDesktopTxt.textContent = 'Sin datos · Usa SMS';
      if (btnSheetWhatsAppTxt) btnSheetWhatsAppTxt.textContent = 'Sin datos · Usa SMS';
    }
  }
  window.addEventListener('online', () => { actualizarEstadoRed(); verificarPedidoPendiente(); });
  window.addEventListener('offline', actualizarEstadoRed);
  actualizarEstadoRed();

  // ===== PEDIDO PENDIENTE =====
  function guardarPedidoPendiente(mensaje) {
    try { localStorage.setItem(STORAGE_PENDIENTE, JSON.stringify({ mensaje, ts: Date.now() })); } catch (e) {}
  }
  function limpiarPedidoPendiente() {
    try { localStorage.removeItem(STORAGE_PENDIENTE); } catch (e) {}
    bannerPendiente?.classList.remove('visible');
  }
  function verificarPedidoPendiente() {
    try {
      const raw = localStorage.getItem(STORAGE_PENDIENTE);
      if (!raw || !bannerPendiente) return;
      const data = JSON.parse(raw);
      if (!data || !data.mensaje) return;

      if (bannerPendienteTxt) {
        bannerPendienteTxt.textContent = navigator.onLine
          ? 'Pedido preparado. Puedes abrir WhatsApp o confirmar que ya lo enviaste.'
          : 'Pedido preparado y guardado en este dispositivo.';
      }
      bannerPendiente.classList.add('visible');
      if (bannerPendienteBtn) {
        bannerPendienteBtn.disabled = !navigator.onLine;
        bannerPendienteBtn.classList.toggle('opacity-50', !navigator.onLine);
        bannerPendienteBtn.onclick = () => {
          if (!navigator.onLine) return;
          window.open(`https://wa.me/${TELEFONO_WHATSAPP}?text=${encodeURIComponent(data.mensaje)}`, '_blank', 'noopener,noreferrer');
        };
      }
      if (bannerPendienteConfirmBtn) {
        bannerPendienteConfirmBtn.onclick = () => {
          limpiarPedidoPendiente();
          mostrarToast('Aviso de pedido cerrado.');
        };
      }
    } catch (e) {}
  }

  // ===== ANIMACIONES Y TOAST =====
  function activarAlertaPedidoMovil() {
    if (!btnVerPedido) return;
    btnVerPedido.classList.remove('alerta-agregado');
    void btnVerPedido.offsetWidth;
    btnVerPedido.classList.add('alerta-agregado');
    setTimeout(() => btnVerPedido.classList.remove('alerta-agregado'), 800);
  }

  function flyToCart(sourceEl, targetEl) {
    if (!sourceEl || !targetEl) return;
    const sRect = sourceEl.getBoundingClientRect();
    const tRect = targetEl.getBoundingClientRect();
    const clone = document.createElement('div');
    clone.className = 'fly-item';
    clone.style.left = sRect.left + sRect.width / 2 - 18 + 'px';
    clone.style.top = sRect.top + sRect.height / 2 - 18 + 'px';
    clone.style.width = '36px';
    clone.style.height = '36px';
    clone.style.background = 'radial-gradient(circle at 35% 30%, #e0b16b, #b84a36 75%)';
    clone.style.boxShadow = '0 4px 16px rgba(184,74,54,.4)';
    document.body.appendChild(clone);
    requestAnimationFrame(() => {
      clone.style.left = tRect.left + tRect.width / 2 - 18 + 'px';
      clone.style.top = tRect.top + tRect.height / 2 - 18 + 'px';
      clone.style.transform = 'scale(0.3)';
      clone.style.opacity = '0';
    });
    setTimeout(() => clone.remove(), 700);
  }

  function feedbackBoton(btn, texto = 'Añadido') {
    if (!btn) return;
    const htmlOriginal = btn.innerHTML;
    btn.innerHTML = `<i class="fas fa-check"></i> ${texto}`;
    btn.disabled = true;
    setTimeout(() => {
      btn.innerHTML = htmlOriginal;
      btn.disabled = false;
    }, 1000);
  }

  function ocultarToast() {
    if (!toast) return;
    toast.classList.remove('show', 'opacity-100', 'pointer-events-auto');
    toast.classList.add('opacity-0', 'pointer-events-none');
  }
  function mostrarToast(mensaje, opciones = {}) {
    if (!toast || !toastMsg) return;
    toastMsg.textContent = mensaje;
    if (toastAccion) {
      if (opciones.accionTexto) {
        toastAccion.textContent = opciones.accionTexto;
        toastAccion.classList.remove('hidden');
        toastAccion.onclick = () => {
          if (typeof opciones.onAccion === 'function') opciones.onAccion();
          ocultarToast();
        };
      } else {
        toastAccion.classList.add('hidden');
        toastAccion.onclick = null;
      }
    }
    toast.classList.remove('opacity-0', 'pointer-events-none');
    toast.classList.add('show', 'opacity-100', 'pointer-events-auto');
    if (toastTimer) clearTimeout(toastTimer);
    toastTimer = setTimeout(ocultarToast, opciones.duracion || 2400);
  }

  // ===== BOTTOM SHEET =====
  function abrirSheet() {
    if (!esMobile() || !bottomSheet || !bottomSheetBackdrop) return;
    sheetAbierto = true;
    bottomSheetBackdrop.classList.remove('opacity-0', 'pointer-events-none');
    bottomSheetBackdrop.classList.add('opacity-100');
    bottomSheet.classList.remove('translate-y-full');
    document.body.classList.add('no-scroll');
  }
  function cerrarSheet() {
    if (!bottomSheet || !bottomSheetBackdrop) return;
    sheetAbierto = false;
    bottomSheetBackdrop.classList.add('opacity-0', 'pointer-events-none');
    bottomSheetBackdrop.classList.remove('opacity-100');
    bottomSheet.classList.add('translate-y-full');
    document.body.classList.remove('no-scroll');
  }
  btnVerPedido?.addEventListener('click', abrirSheet);
  btnCerrarSheet?.addEventListener('click', cerrarSheet);
  bottomSheetBackdrop?.addEventListener('click', cerrarSheet);
  btnSheetSeguir?.addEventListener('click', cerrarSheet);

  const sheetHandle = $('sheetHandle');
  if (sheetHandle && bottomSheet) {
    let sheetStartY = 0, sheetDeltaY = 0, sheetArrastrando = false;
    sheetHandle.addEventListener('touchstart', (e) => {
      sheetArrastrando = true; sheetStartY = e.touches[0].clientY; sheetDeltaY = 0;
      bottomSheet.style.transition = 'none';
    }, { passive: true });
    sheetHandle.addEventListener('touchmove', (e) => {
      if (!sheetArrastrando) return;
      sheetDeltaY = Math.max(0, e.touches[0].clientY - sheetStartY);
      bottomSheet.style.transform = `translateY(${sheetDeltaY}px)`;
    }, { passive: true });
    sheetHandle.addEventListener('touchend', () => {
      if (!sheetArrastrando) return;
      sheetArrastrando = false; bottomSheet.style.transition = ''; bottomSheet.style.transform = '';
      if (sheetDeltaY > 70) cerrarSheet();
    });
  }

  // ===== CARRITO =====
  function guardarCarrito() {
    try { localStorage.setItem(STORAGE_KEY, JSON.stringify(carrito)); } catch (err) {}
  }
  function cargarCarrito() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return;
      const data = JSON.parse(raw);
      if (Array.isArray(data)) {
        carrito = data.filter(it => it && Number.isFinite(it.precio) && it.precio >= 0 && typeof it.nombreBase === 'string');
      }
    } catch (err) { carrito = []; }
  }

  function guardarDatosEntrega() {
    const nombre = (esMobile() ? inputNombreSheet?.value : inputNombreDesktop?.value || '').trim();
    const direccion = (esMobile() ? inputDireccionSheet?.value : inputDireccionDesktop?.value || '').trim();
    const telefono = (esMobile() ? inputTelefonoSheet?.value : inputTelefonoDesktop?.value || '').trim();
    try { localStorage.setItem(STORAGE_DATOS, JSON.stringify({ nombre, direccion, telefono })); } catch (err) {}
  }
  function cargarDatosEntrega() {
    try {
      const d = JSON.parse(localStorage.getItem(STORAGE_DATOS) || '{}');
      if (d.nombre) {
        if (inputNombreSheet) inputNombreSheet.value = d.nombre;
        if (inputNombreDesktop) inputNombreDesktop.value = d.nombre;
      }
      if (d.direccion) {
        if (inputDireccionSheet) inputDireccionSheet.value = d.direccion;
        if (inputDireccionDesktop) inputDireccionDesktop.value = d.direccion;
      }
      if (d.telefono) {
        if (inputTelefonoSheet) inputTelefonoSheet.value = d.telefono;
        if (inputTelefonoDesktop) inputTelefonoDesktop.value = d.telefono;
      }
    } catch (err) {}
  }
  [inputNombreSheet, inputNombreDesktop].filter(Boolean).forEach(el => el.addEventListener('input', () => {
    if (inputNombreSheet) inputNombreSheet.value = el.value;
    if (inputNombreDesktop) inputNombreDesktop.value = el.value;
    guardarDatosEntrega();
  }));
  [inputDireccionSheet, inputDireccionDesktop].filter(Boolean).forEach(el => el.addEventListener('input', () => {
    if (inputDireccionSheet) inputDireccionSheet.value = el.value;
    if (inputDireccionDesktop) inputDireccionDesktop.value = el.value;
    guardarDatosEntrega();
  }));
  [inputTelefonoSheet, inputTelefonoDesktop].filter(Boolean).forEach(el => el.addEventListener('input', () => {
    if (inputTelefonoSheet) inputTelefonoSheet.value = el.value;
    if (inputTelefonoDesktop) inputTelefonoDesktop.value = el.value;
    guardarDatosEntrega();
  }));

  function obtenerDatosEntrega() {
    return {
      nombre: (esMobile() ? inputNombreSheet?.value : inputNombreDesktop?.value || '').trim(),
      direccion: (esMobile() ? inputDireccionSheet?.value : inputDireccionDesktop?.value || '').trim(),
      telefono: (esMobile() ? inputTelefonoSheet?.value : inputTelefonoDesktop?.value || '').trim()
    };
  }
  function validarDatosEntrega() {
    const { direccion, telefono } = obtenerDatosEntrega();
    if (direccion.length < 5) {
      mostrarToast('Escribe una dirección de entrega válida.');
      if (esMobile()) { abrirSheet(); inputDireccionSheet?.focus(); } else inputDireccionDesktop?.focus();
      return false;
    }
    if (!/^[0-9+\s-]{6,}$/.test(telefono)) {
      mostrarToast('Escribe un teléfono de contacto válido.');
      if (esMobile()) { abrirSheet(); inputTelefonoSheet?.focus(); } else inputTelefonoDesktop?.focus();
      return false;
    }
    return true;
  }

  function construirItemCarrito(item, index, compacto = false) {
    const li = document.createElement('li');
    li.className = compacto
      ? 'order-item p-2 flex justify-between items-center gap-2'
      : 'order-item p-2.5 flex justify-between items-center gap-2.5';

    const detalle = document.createElement('div');
    detalle.className = 'flex items-center gap-2.5 min-w-0';

    const img = document.createElement('img');
    img.src = esUrlSegura(item.imagen) ? item.imagen : 'https://placehold.co/100x100/b84a36/ffffff?text=LC';
    img.alt = item.nombreBase;
    img.width = 40; img.height = 40; img.decoding = 'async';
    img.className = 'w-9 h-9 object-cover rounded-lg border shrink-0';
    img.style.borderColor = 'var(--line)';
    img.onerror = function () { this.onerror = null; this.src = 'https://placehold.co/100x100/b84a36/ffffff?text=LC'; };

    const texto = document.createElement('div');
    texto.className = 'min-w-0';
    const strong = document.createElement('strong');
    strong.className = 'block text-xs leading-tight truncate';
    strong.textContent = item.nombreBase;
    const catSpan = document.createElement('span');
    catSpan.className = 'text-[10px] block';
    catSpan.style.color = 'var(--muted)';
    catSpan.textContent = `${item.categoria || 'La Cuevita'} · x${item.cantidad || 1}`;
    texto.appendChild(strong);
    texto.appendChild(catSpan);

    detalle.appendChild(img);
    detalle.appendChild(texto);

    const acciones = document.createElement('div');
    acciones.className = 'flex items-center gap-1.5 shrink-0';

    const btnMenos = document.createElement('button');
    btnMenos.type = 'button'; btnMenos.dataset.menos = String(index);
    btnMenos.className = 'w-6 h-6 rounded-full text-[11px] font-bold border flex items-center justify-center btn-touch';
    btnMenos.style.background = 'var(--panel-2)'; btnMenos.style.borderColor = 'var(--line)';
    btnMenos.textContent = '-';

    const btnMas = document.createElement('button');
    btnMas.type = 'button'; btnMas.dataset.mas = String(index);
    btnMas.className = 'w-6 h-6 rounded-full text-[11px] font-bold border flex items-center justify-center btn-touch';
    btnMas.style.background = 'var(--panel-2)'; btnMas.style.borderColor = 'var(--line)';
    btnMas.textContent = '+';

    const precio = document.createElement('span');
    precio.className = 'font-extrabold text-[#ffde00] text-xs min-w-[46px] text-right';
    precio.textContent = fmtPrecio(item.precio * (item.cantidad || 1));

    const btnEliminar = document.createElement('button');
    btnEliminar.type = 'button'; btnEliminar.dataset.eliminar = String(index);
    btnEliminar.className = 'text-white w-6 h-6 rounded-full flex items-center justify-center text-[10px] transition cursor-pointer btn-touch';
    btnEliminar.style.background = 'var(--red)';
    btnEliminar.setAttribute('aria-label', `Quitar ${item.nombreBase}`);
    btnEliminar.innerHTML = '<i class="fa-solid fa-xmark"></i>';

    acciones.appendChild(btnMenos);
    acciones.appendChild(btnMas);
    acciones.appendChild(precio);
    acciones.appendChild(btnEliminar);

    li.appendChild(detalle);
    li.appendChild(acciones);
    return li;
  }

  function renderLista(ul, compacto) {
    if (!ul) return;
    ul.innerHTML = '';
    if (carrito.length === 0) {
      const li = document.createElement('li');
      li.className = 'py-5 text-center font-semibold text-xs';
      li.style.color = 'var(--muted)';
      li.textContent = 'Aún no has agregado productos del catálogo.';
      ul.appendChild(li);
      return;
    }
    carrito.forEach((item, index) => ul.appendChild(construirItemCarrito(item, index, compacto)));
  }

  function actualizarCarritoUI() {
    const total = carrito.reduce((s, it) => s + it.precio * (it.cantidad || 1), 0);
    const cantidad = carrito.reduce((s, it) => s + (it.cantidad || 1), 0);

    renderLista(listaCarritoDesktop, false);
    if (totalPagarDesktop) totalPagarDesktop.textContent = fmtPrecio(total);
    if (desktopCantidad) desktopCantidad.textContent = `${cantidad} ítem${cantidad !== 1 ? 's' : ''}`;

    renderLista(listaCarritoSheet, true);
    if (totalPagarSheet) totalPagarSheet.textContent = fmtPrecio(total);

    if (barraResumen && badgeCarrito) {
      if (cantidad === 0) {
        barraResumen.textContent = 'Vacío · Toca para ver';
        if (barraAccionTxt) barraAccionTxt.textContent = 'Abrir';
        btnVerPedido?.classList.remove('tiene-items');
        badgeCarrito.classList.add('hidden');
      } else {
        barraResumen.textContent = `${cantidad} ítem${cantidad !== 1 ? 's' : ''} · ${fmtPrecio(total)}`;
        if (barraAccionTxt) barraAccionTxt.textContent = 'Revisar';
        btnVerPedido?.classList.add('tiene-items');
        badgeCarrito.textContent = String(cantidad);
        badgeCarrito.classList.remove('hidden');
      }
    }

    if (envioGratisBox && envioGratisBar && envioGratisTexto) {
      if (total > 0) {
        envioGratisBox.classList.remove('hidden');
        const pct = Math.min(100, Math.round((total / MONTO_ENVIO_GRATIS) * 100));
        envioGratisBar.style.width = pct + '%';
        envioGratisTexto.textContent = total >= MONTO_ENVIO_GRATIS
          ? '¡Envío gratis!'
          : `${fmtPrecio(total)} / ${fmtPrecio(MONTO_ENVIO_GRATIS)}`;
      } else {
        envioGratisBox.classList.add('hidden');
      }
    }
  }

  function manejarClickCarrito(e) {
    const btn = e.target.closest('[data-eliminar],[data-mas],[data-menos]');
    if (!btn) return;
    if (btn.dataset.eliminar !== undefined) {
      const idx = Number(btn.dataset.eliminar);
      if (Number.isInteger(idx) && idx >= 0 && idx < carrito.length) {
        carrito.splice(idx, 1);
        guardarCarrito();
        actualizarCarritoUI();
      }
      return;
    }
    if (btn.dataset.mas !== undefined) {
      const idx = Number(btn.dataset.mas);
      if (Number.isInteger(idx) && carrito[idx]) {
        carrito[idx].cantidad = (carrito[idx].cantidad || 1) + 1;
        guardarCarrito();
        actualizarCarritoUI();
      }
      return;
    }
    if (btn.dataset.menos !== undefined) {
      const idx = Number(btn.dataset.menos);
      if (Number.isInteger(idx) && carrito[idx]) {
        const nueva = (carrito[idx].cantidad || 1) - 1;
        if (nueva <= 0) carrito.splice(idx, 1);
        else carrito[idx].cantidad = nueva;
        guardarCarrito();
        actualizarCarritoUI();
      }
    }
  }
  [listaCarritoDesktop, listaCarritoSheet].filter(Boolean).forEach(ul => ul.addEventListener('click', manejarClickCarrito));

  // ===== PARSER CSV Y CARGA DE productos.csv =====
  function parsearCSV(texto) {
    const filas = [];
    let fila = [];
    let campo = '';
    let entreComillas = false;

    for (let i = 0; i < texto.length; i++) {
      const ch = texto[i];
      if (ch === '"') {
        if (entreComillas && texto[i + 1] === '"') {
          campo += '"';
          i++;
        } else {
          entreComillas = !entreComillas;
        }
      } else if (ch === ',' && !entreComillas) {
        fila.push(campo.trim());
        campo = '';
      } else if ((ch === '\n' || ch === '\r') && !entreComillas) {
        if (ch === '\r' && texto[i + 1] === '\n') i++;
        fila.push(campo.trim());
        if (fila.some(valor => valor !== '')) filas.push(fila);
        fila = [];
        campo = '';
      } else {
        campo += ch;
      }
    }
    fila.push(campo.trim());
    if (fila.some(valor => valor !== '')) filas.push(fila);
    return filas;
  }

  function normalizarProducto(p) {
    const estadoRaw = String(p.estado || 'disponible').trim().toLowerCase();
    const estado = ['pocas', 'pocas unidades', 'pocas_unidades'].includes(estadoRaw)
      ? 'pocas'
      : (estadoRaw === 'agotado' ? 'agotado' : 'disponible');
    return {
      id: Number(p.id),
      nombre: String(p.nombre || '').trim(),
      precio: Number(p.precio) || 0,
      imagen: esUrlSegura(p.imagen) ? p.imagen : '',
      categoria: String(p.categoria || 'General').trim(),
      descripcion: String(p.descripcion || '').trim(),
      destacado: String(p.destacado || '').trim().toUpperCase() === 'SI' || p.destacado === true,
      estado
    };
  }

  function cargarProductosDesdeCache() {
    try {
      const cached = JSON.parse(localStorage.getItem(CACHE_PRODUCTOS_KEY) || '[]');
      if (Array.isArray(cached) && cached.length > 0) {
        return cached.filter(esProductoPermitido);
      }
    } catch (e) {}
    return [];
  }

  function mostrarEstadoCarga(texto) {
    if (!productsGrid) return;
    let aviso = document.getElementById('catalogoEstadoCarga');
    if (!texto) {
      if (aviso) aviso.remove();
      return;
    }
    if (!aviso) {
      aviso = document.createElement('div');
      aviso.id = 'catalogoEstadoCarga';
      aviso.className = 'col-span-full text-center py-2 text-[11px] font-semibold flex items-center justify-center gap-2';
      aviso.style.color = 'var(--muted)';
      productsGrid.parentNode?.insertBefore(aviso, productsGrid);
    }
    aviso.innerHTML = `<i class="fas fa-spinner fa-spin"></i><span>${escaparHTML(texto)}</span>`;
  }

  async function cargarProductos() {
    const cached = cargarProductosDesdeCache();
    if (cached.length > 0) {
      productosCatalogo = cached;
      renderizarProductos();
      mostrarEstadoCarga('Actualizando catálogo…');
    } else {
      mostrarEstadoCarga('Cargando catálogo…');
    }

    if (esConexionMuyLenta()) {
      mostrarEstadoCarga(null);
      if (productosCatalogo.length === 0) renderizarProductos();
      return;
    }

    try {
      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), CSV_TIMEOUT_MS);
      const res = await fetch(CSV_URL, { cache: 'no-store', signal: controller.signal });
      clearTimeout(timeoutId);
      if (!res.ok) throw new Error(`HTTP ${res.status}`);

      const texto = await res.text();
      const filas = parsearCSV(texto);
      if (filas.length < 2) throw new Error('CSV vacío o sin filas');

      const headers = filas[0].map(h => h.trim().toLowerCase());
      const idsVistos = new Set();
      const lista = [];

      for (let i = 1; i < filas.length; i++) {
        const fila = filas[i];
        const obj = {};
        headers.forEach((h, idx) => {
          if (idx < fila.length) obj[h] = fila[idx];
        });

        const idNum = Number.parseInt(obj.id, 10);
        const precioNum = Number(String(obj.precio || '').replace(/[^0-9.]/g, ''));

        if (!Number.isInteger(idNum) || idNum <= 0) continue;
        if (!obj.nombre || !Number.isFinite(precioNum) || precioNum <= 0) continue;
        if (idsVistos.has(idNum)) continue;

        const prod = normalizarProducto({
          id: idNum,
          nombre: obj.nombre,
          precio: precioNum,
          imagen: obj.imagen,
          categoria: obj.categoria,
          descripcion: obj.descripcion,
          destacado: obj.destacado,
          estado: obj.estado || 'disponible'
        });

        if (!esProductoPermitido(prod)) continue;
        idsVistos.add(idNum);
        lista.push(prod);
      }

      if (lista.length === 0) throw new Error('No hay productos válidos en productos.csv');

      productosCatalogo = lista;
      try { localStorage.setItem(CACHE_PRODUCTOS_KEY, JSON.stringify(lista)); } catch (e) {}
      renderizarProductos();
    } catch (err) {
      console.warn('No se pudo cargar ./data/productos.csv:', err);
      if (productosCatalogo.length === 0) renderizarProductos();
    } finally {
      mostrarEstadoCarga(null);
    }
  }

  function etiquetaEstado(estado) {
    if (estado === 'agotado') return 'Agotado';
    if (estado === 'pocas') return 'Pocas unidades';
    return 'Disponible';
  }

  function renderizarProductos() {
    if (!productsGrid) return;
    let filtrados = productosCatalogo.slice();
    if (categoriaActual !== 'todos') {
      filtrados = filtrados.filter(p => p.categoria === categoriaActual);
    }
    if (busquedaActual) {
      const t = busquedaActual;
      filtrados = filtrados.filter(p =>
        p.nombre.toLowerCase().includes(t) ||
        p.categoria.toLowerCase().includes(t) ||
        p.descripcion.toLowerCase().includes(t)
      );
    }
    productosFiltradosActuales = filtrados;

    if (contadorResultados) {
      contadorResultados.textContent = `${filtrados.length} producto${filtrados.length !== 1 ? 's' : ''}`;
    }

    if (filtrados.length === 0) {
      productsGrid.innerHTML = `<div class="col-span-full text-center py-12" style="color:var(--muted)">
        <i class="fas fa-box-open text-4xl opacity-40"></i>
        <p class="mt-2 text-sm">No hay productos para mostrar con ese filtro.</p>
      </div>`;
      return;
    }

    productsGrid.innerHTML = filtrados.map((p, i) => {
      const nombreSafe = escaparHTML(p.nombre);
      const catSafe = escaparHTML(p.categoria);
      const descSafe = escaparHTML(p.descripcion);
      const fallbackImg = `https://placehold.co/300x300/b84a36/ffffff?text=${encodeURIComponent(p.nombre.slice(0, 12))}`;
      const imgUrl = p.imagen || fallbackImg;
      return `
        <article class="tienda-card" data-idx="${i}">
          <div class="tienda-img" data-ver="${i}">
            <img src="${escaparHTML(imgUrl)}" alt="${nombreSafe}"
                 width="200" height="200" loading="lazy" decoding="async"
                 onerror="this.onerror=null;this.src='https://placehold.co/300x300/b84a36/ffffff?text=Producto'">
          </div>
          <div class="tienda-info">
            <div class="tienda-cat">${catSafe}</div>
            <div class="tienda-nombre">${nombreSafe}</div>
            ${descSafe ? `<div class="tienda-desc">${descSafe}</div>` : ''}
            <div class="tienda-precio">${fmtPrecio(p.precio)}</div>
            <div class="tienda-disponibilidad ${p.estado}">${etiquetaEstado(p.estado)}</div>
            <button type="button" class="tienda-btn-add" data-add="${i}" ${p.estado === 'agotado' ? 'disabled aria-disabled="true"' : ''}>
              <i class="fas fa-cart-plus text-xs"></i> ${p.estado === 'agotado' ? 'Agotado' : 'Añadir'}
            </button>
          </div>
        </article>
      `;
    }).join('');
  }

  function agregarProducto(p, origenEl = null) {
    if (!p || p.estado === 'agotado') return;
    if (p.precio <= 0) { mostrarToast('Producto sin precio válido.'); return; }

    const existente = carrito.find(it => it.id === p.id && it.nombreBase === p.nombre);
    if (existente) existente.cantidad = (existente.cantidad || 1) + 1;
    else {
      carrito.push({
        id: p.id,
        nombreBase: p.nombre,
        categoria: p.categoria,
        imagen: p.imagen,
        precio: p.precio,
        cantidad: 1
      });
    }
    guardarCarrito();
    actualizarCarritoUI();
    activarAlertaPedidoMovil();

    const target = esMobile() ? badgeCarrito : document.querySelector('.order-card');
    if (origenEl && target) flyToCart(origenEl, target);

    feedbackBoton(origenEl, 'Añadido');
    mostrarToast(`¡${p.nombre} agregado!`, {
      accionTexto: 'Revisar',
      onAccion: () => { if (esMobile()) abrirSheet(); },
      duracion: 2400
    });
  }

  productsGrid?.addEventListener('click', (e) => {
    const imgBox = e.target.closest('[data-ver]');
    if (imgBox) {
      const p = productosFiltradosActuales[Number(imgBox.dataset.ver)];
      if (p) abrirDetalleProducto(p);
      return;
    }
    const btn = e.target.closest('[data-add]');
    if (btn) {
      const p = productosFiltradosActuales[Number(btn.dataset.add)];
      if (p) agregarProducto(p, btn);
    }
  });

  let debounceBusqueda = null;
  searchInput?.addEventListener('input', (e) => {
    clearTimeout(debounceBusqueda);
    const valor = e.target.value;
    debounceBusqueda = setTimeout(() => {
      busquedaActual = valor.trim().toLowerCase();
      renderizarProductos();
    }, 200);
  });

  tiendaCategorias?.addEventListener('click', (e) => {
    const btn = e.target.closest('[data-cat]');
    if (!btn) return;
    categoriaActual = btn.dataset.cat || 'todos';
    tiendaCategorias.querySelectorAll('.tienda-cat-btn').forEach(b => b.classList.remove('active'));
    btn.classList.add('active');
    renderizarProductos();
  });

  // ===== MODAL DETALLE =====
  function abrirDetalleProducto(p) {
    if (!imageModal) return;
    productoModalActual = p;
    const fallbackImg = `https://placehold.co/400x400/b84a36/ffffff?text=${encodeURIComponent(p.nombre.slice(0, 12))}`;
    if (modalImage) { modalImage.src = p.imagen || fallbackImg; modalImage.alt = p.nombre; }
    if (modalImageCat) modalImageCat.textContent = p.categoria;
    if (modalImageName) modalImageName.textContent = p.nombre;
    if (modalImageDesc) modalImageDesc.textContent = p.descripcion || 'Producto disponible en La Cuevita.';
    if (modalImagePrice) modalImagePrice.textContent = fmtPrecio(p.precio);
    if (modalImageStock) {
      modalImageStock.textContent = etiquetaEstado(p.estado);
      modalImageStock.className = `tienda-disponibilidad ${p.estado}`;
    }
    if (modalBtnAdd) {
      modalBtnAdd.disabled = p.estado === 'agotado';
      modalBtnAdd.innerHTML = p.estado === 'agotado'
        ? '<i class="fas fa-ban"></i> Agotado'
        : '<i class="fas fa-cart-plus"></i> Añadir al pedido';
    }

    imageModal.classList.remove('hidden');
    imageModal.classList.add('flex');
    document.body.classList.add('no-scroll');
  }
  function cerrarDetalleProducto() {
    if (!imageModal) return;
    imageModal.classList.add('hidden');
    imageModal.classList.remove('flex');
    document.body.classList.remove('no-scroll');
  }
  btnCerrarImagen?.addEventListener('click', cerrarDetalleProducto);
  imageModal?.addEventListener('click', (e) => { if (e.target === imageModal) cerrarDetalleProducto(); });
  modalBtnAdd?.addEventListener('click', () => {
    if (productoModalActual) {
      agregarProducto(productoModalActual, modalBtnAdd);
      cerrarDetalleProducto();
    }
  });
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
      if (sheetAbierto) cerrarSheet();
      if (imageModal && !imageModal.classList.contains('hidden')) cerrarDetalleProducto();
    }
  });

  // ===== MENSAJE WHATSAPP / SMS =====
  function construirMensaje() {
    const { nombre, direccion, telefono } = obtenerDatosEntrega();
    let mensaje = '¡Hola La Cuevita! Quisiera hacer el siguiente pedido:\n\n';
    let total = 0;

    mensaje += '🛒 *PRODUCTOS:*\n';
    carrito.forEach((item, i) => {
      const subtotal = item.precio * (item.cantidad || 1);
      mensaje += `${i + 1}. ${item.nombreBase} x${item.cantidad || 1} - ${fmtPrecio(subtotal)}\n`;
      total += subtotal;
    });

    mensaje += `\n*Total:* ${fmtPrecio(total)}\n\n`;
    mensaje += `📍 Dirección: ${direccion}\n📞 Teléfono: ${telefono}\n`;
    if (nombre) mensaje += `👤 Nombre: ${nombre}\n`;
    mensaje += '\nPrecios en pesos cubanos. Por favor confirmar disponibilidad. ¡Gracias!';
    return { mensaje, total };
  }

  function enviarPorWhatsApp() {
    if (carrito.length === 0) { mostrarToast('Primero agrega al menos un producto.'); return; }
    if (!validarDatosEntrega()) return;
    if (!navigator.onLine) { mostrarToast('Sin internet. Usa el botón de SMS.'); return; }
    guardarDatosEntrega();
    const { mensaje } = construirMensaje();
    window.open(`https://wa.me/${TELEFONO_WHATSAPP}?text=${encodeURIComponent(mensaje)}`, '_blank', 'noopener,noreferrer');
  }

  function construirMensajeSMS() {
    const { nombre, direccion, telefono } = obtenerDatosEntrega();
    const normalizar = (texto) => String(texto || '')
      .normalize('NFD').replace(/[\u0300-\u036f]/g, '')
      .replace(/[^A-Za-z0-9 .,;:+()/#-]/g, ' ')
      .replace(/\s+/g, ' ').trim();

    const lineas = carrito.map(item => `${item.cantidad || 1}x ${normalizar(item.nombreBase)}`);
    const total = carrito.reduce((suma, item) => suma + (Number(item.precio) || 0) * (item.cantidad || 1), 0);
    let mensaje = `Pedido La Cuevita: ${lineas.join('; ')}. Total ${fmtPrecio(total)} CUP.`;
    mensaje += ` Dir: ${normalizar(direccion)}. Tel: ${normalizar(telefono)}.`;
    if (nombre) mensaje += ` Nombre: ${normalizar(nombre)}.`;
    return normalizar(mensaje);
  }

  function enviarPorSMS() {
    if (carrito.length === 0) { mostrarToast('Primero agrega al menos un producto.'); return; }
    if (!validarDatosEntrega()) return;
    guardarDatosEntrega();
    const mensaje = construirMensajeSMS();
    guardarPedidoPendiente(mensaje);
    window.location.href = `sms:${TELEFONO_SMS}?body=${encodeURIComponent(mensaje)}`;
    mostrarToast('Pedido preparado. Revisa el texto y envíalo desde Mensajes.');
  }

  btnWhatsAppDesktop?.addEventListener('click', enviarPorWhatsApp);
  btnSheetWhatsApp?.addEventListener('click', enviarPorWhatsApp);
  btnSMSDesktop?.addEventListener('click', enviarPorSMS);
  btnSheetSMS?.addEventListener('click', enviarPorSMS);

  // ===== TUTORIAL =====
  const tutorialModal = $('tutorialModal');
  const tutorialCoach = $('tutorialCoach');
  const tutPasoLabel = $('tutPasoLabel');
  const tutTexto = $('tutTexto');
  const tutLiveStage = $('tutLiveStage');
  const tutDemoNote = $('tutDemoNote');
  const tutProgressFill = $('tutProgressFill');
  const btnTutSi = $('btnTutSi');
  const btnTutNo = $('btnTutNo');
  const btnTutAnterior = $('btnTutAnterior');
  const btnTutSiguiente = $('btnTutSiguiente');
  const btnTutCerrar = $('btnTutCerrar');
  const btnAbrirTutorial = $('btnAbrirTutorial');

  const pasosTutorial = [
    {
      targets: ['#tiendaCategorias'],
      note: 'Puedes buscar por nombre o filtrar por categoría.',
      texto: 'Usa el buscador y los botones de categoría para encontrar rápido lo que necesitas en La Cuevita.'
    },
    {
      targets: ['#productsGrid .tienda-card:first-child'],
      note: 'Toca la imagen para ver el detalle o pulsa Añadir.',
      texto: 'Cada tarjeta muestra el precio y la disponibilidad en tiempo real. Puedes tocar la foto para ver más detalles.'
    },
    {
      targets: ['#barraPedido', '.order-card'],
      note: 'Los controles de demostración no alteran tu pedido actual.',
      texto: 'Toca en la barra inferior "Revisar pedido", completa dirección y teléfono, y envíalo por WhatsApp o SMS (incluso sin internet).'
    }
  ];

  function marcarTutorialVisto() {
    try { localStorage.setItem(TUTORIAL_KEY, '1'); } catch (e) {}
  }

  function mostrarPasoTutorial(idx) {
    pasoActualTut = idx;
    const paso = pasosTutorial[idx];
    if (tutPasoLabel) tutPasoLabel.textContent = `Paso ${idx + 1} de ${pasosTutorial.length}`;
    if (tutTexto) tutTexto.textContent = paso.texto;
    if (tutDemoNote) tutDemoNote.textContent = paso.note;
    if (tutProgressFill) tutProgressFill.style.width = `${((idx + 1) / pasosTutorial.length) * 100}%`;
    if (btnTutAnterior) btnTutAnterior.style.visibility = idx === 0 ? 'hidden' : 'visible';
    if (btnTutSiguiente) btnTutSiguiente.textContent = idx === pasosTutorial.length - 1 ? '¡Listo!' : 'Siguiente';

    if (tutLiveStage) {
      tutLiveStage.innerHTML = '';
      paso.targets.forEach(sel => {
        const el = document.querySelector(sel);
        if (!el) return;
        const copia = el.cloneNode(true);
        copia.classList.add('tut-live-copy');
        copia.removeAttribute('id');
        copia.querySelectorAll('[id]').forEach(n => n.removeAttribute('id'));
        copia.querySelectorAll('button, input').forEach(n => { n.disabled = true; });
        tutLiveStage.appendChild(copia);
      });
    }
  }

  function iniciarTutorial() {
    marcarTutorialVisto();
    tutorialModal?.classList.remove('visible');
    tutorialCoach?.classList.add('visible');
    document.body.classList.add('no-scroll');
    mostrarPasoTutorial(0);
  }
  function cerrarTutorial() {
    tutorialModal?.classList.remove('visible');
    tutorialCoach?.classList.remove('visible');
    document.body.classList.remove('no-scroll');
    marcarTutorialVisto();
  }

  btnTutSi?.addEventListener('click', iniciarTutorial);
  btnTutNo?.addEventListener('click', cerrarTutorial);
  btnTutCerrar?.addEventListener('click', cerrarTutorial);
  btnTutAnterior?.addEventListener('click', () => { if (pasoActualTut > 0) mostrarPasoTutorial(pasoActualTut - 1); });
  btnTutSiguiente?.addEventListener('click', () => {
    if (pasoActualTut < pasosTutorial.length - 1) mostrarPasoTutorial(pasoActualTut + 1);
    else cerrarTutorial();
  });
  btnAbrirTutorial?.addEventListener('click', () => {
    tutorialCoach?.classList.remove('visible');
    tutorialModal?.classList.add('visible');
    document.body.classList.add('no-scroll');
  });

  // ===== CLIMA HABANA VIEJA =====
  (() => {
    const elIcono = $('climaIcono');
    const elTemp = $('climaTemp');
    if (!elIcono || !elTemp) return;
    const CACHE_CLIMA = 'lacuevita_clima_habana_v1';
    const URL_CLIMA = 'https://api.open-meteo.com/v1/forecast?latitude=23.1367&longitude=-82.3589&current=temperature_2m,weather_code&timezone=America%2FHavana';

    const iconoPorCodigo = (code) => {
      if (code === 0) return 'fa-solid fa-sun text-[#ffde00]';
      if (code <= 3) return 'fa-solid fa-cloud-sun text-[#ffde00]';
      if (code <= 48) return 'fa-solid fa-smog';
      if (code <= 67 || (code >= 80 && code <= 82)) return 'fa-solid fa-cloud-rain';
      if (code >= 95) return 'fa-solid fa-cloud-bolt';
      return 'fa-solid fa-cloud';
    };

    const pintarClima = (temp, code) => {
      if (typeof temp !== 'number' || Number.isNaN(temp)) return;
      elTemp.textContent = `${Math.round(temp)}°`;
      elIcono.className = iconoPorCodigo(Number(code) || 0);
    };

    try {
      const cached = JSON.parse(localStorage.getItem(CACHE_CLIMA) || 'null');
      if (cached && typeof cached.temp === 'number') pintarClima(cached.temp, cached.code);
    } catch (e) {}

    const cargarClima = async () => {
      if (!navigator.onLine) return;
      try {
        const res = await fetch(URL_CLIMA, { cache: 'no-store' });
        if (!res.ok) return;
        const data = await res.json();
        const temp = data?.current?.temperature_2m;
        const code = data?.current?.weather_code;
        if (typeof temp !== 'number') return;
        pintarClima(temp, code);
        try { localStorage.setItem(CACHE_CLIMA, JSON.stringify({ temp, code, ts: Date.now() })); } catch (e) {}
      } catch (e) {}
    };
    cargarClima();
    setInterval(cargarClima, 20 * 60 * 1000);
  })();

  // ===== SCROLL REVEAL =====
  const observer = new IntersectionObserver((entradas) => {
    entradas.forEach((entrada) => {
      if (!entrada.isIntersecting) return;
      entrada.target.classList.add('is-visible');
      observer.unobserve(entrada.target);
    });
  }, { threshold: 0.1 });

  function aplicarScrollReveal() {
    document.querySelectorAll('.hero-bg h1, .hero-bg p, #catalogo > div, .order-card').forEach(el => {
      if (!el.classList.contains('scroll-reveal')) el.classList.add('scroll-reveal');
      observer.observe(el);
    });
  }

  // ===== INICIALIZACIÓN =====
  cargarCarrito();
  cargarDatosEntrega();
  actualizarCarritoUI();
  verificarPedidoPendiente();
  aplicarScrollReveal();
  cargarProductos();

  window.addEventListener('resize', () => {
    if (!esMobile() && sheetAbierto) cerrarSheet();
  });

  if ('serviceWorker' in navigator) {
    window.addEventListener('load', () => {
      navigator.serviceWorker.register('./sw.js', { updateViaCache: 'none' }).catch(() => {});
    });
  }
})();
