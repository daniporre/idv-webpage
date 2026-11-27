/* ===================================
   PRODUCT DETAIL PAGE - JAVASCRIPT
   La navegación (menú móvil, scroll) la gestiona App en app.js.
   =================================== */

document.addEventListener('DOMContentLoaded', initProductDetailPage);

function el(tag, className, text) {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text !== undefined) node.textContent = text;
    return node;
}

function svgIcon(markup) {
    const template = document.createElement('template');
    template.innerHTML = markup.trim();
    return template.content.firstChild;
}

// ============= CARGAR DETALLE DEL PRODUCTO =============
function initProductDetailPage() {
    const productId = new URLSearchParams(window.location.search).get('producto');

    if (!productId || typeof PRODUCT_DATA === 'undefined' || !PRODUCT_DATA[productId]) {
        window.location.replace('index.html#productos');
        return;
    }

    const product = PRODUCT_DATA[productId];

    document.title = `${product.name} | Industrias Dos Vientos`;
    document.querySelector('meta[name="description"]')
        ?.setAttribute('content', `${product.name} de aluminio a medida en Pozo Alcón (Jaén). ${product.description}`);
    document.getElementById('breadcrumb-product').textContent = product.name;

    loadProductHeader(product);
    loadProductTypes(product, productId);
    loadProductFeatures(product);
    updateWhatsAppButton(product);
}

// ============= CARGAR HEADER =============
function loadProductHeader(product) {
    const imageWrapper = el('div', 'product-detail__image');
    const img = el('img');
    img.src = product.image;
    img.alt = product.name;
    imageWrapper.appendChild(img);

    const info = el('div', 'product-detail__header-info');
    info.append(el('h1', '', product.name), el('p', '', product.description));

    document.getElementById('product-header').replaceChildren(imageWrapper, info);
}

// ============= CARGAR TIPOS DE PRODUCTO =============
function loadProductTypes(product, productId) {
    const cards = product.types.map(type => {
        const card = el('div', 'product-detail__type');
        const list = el('ul');
        type.features.forEach(feature => list.appendChild(el('li', '', feature)));

        const button = el('button', 'product-item__btn');
        button.type = 'button';
        button.append(
            svgIcon('<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true" style="width:16px;height:16px;margin-right:8px"><path d="M4 4h16c1.1 0 2 .9 2 2v12c0 1.1-.9 2-2 2H4c-1.1 0-2-.9-2-2V6c0-1.1.9-2 2-2z"/><polyline points="22,6 12,13 2,6"/></svg>'),
            document.createTextNode('Solicitar Presupuesto')
        );
        button.addEventListener('click', () => requestQuote(productId, product.name, type.title, type.id));

        card.append(el('h4', '', type.title), list, button);
        return card;
    });

    document.getElementById('product-types').replaceChildren(...cards);
}

// ============= CARGAR CARACTERÍSTICAS =============
function loadProductFeatures(product) {
    const items = product.features.map(feature => {
        const item = el('div', 'product-detail__feature');
        const icon = el('div', 'product-detail__feature-icon');
        icon.appendChild(svgIcon('<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><polyline points="20 6 9 17 4 12"/></svg>'));
        const content = el('div', 'product-detail__feature-content');
        content.append(el('h5', '', feature.title), el('p', '', feature.description));
        item.append(icon, content);
        return item;
    });

    document.getElementById('product-features').replaceChildren(...items);
}

// ============= ACTUALIZAR WHATSAPP =============
function updateWhatsAppButton(product) {
    const whatsappBtn = document.getElementById('whatsapp-btn');
    if (!whatsappBtn) return;
    const message = `Hola, me gustaría información sobre ${product.name}`;
    // init-contact.js respeta data-whatsapp-message al regenerar el enlace
    whatsappBtn.dataset.whatsappMessage = message;
    whatsappBtn.href = typeof getWhatsAppLink === 'function'
        ? getWhatsAppLink(message)
        : `https://wa.me/34605431127?text=${encodeURIComponent(message)}`;
}

// ============= SOLICITAR PRESUPUESTO =============
function requestQuote(productId, productName, typeName, typeId) {
    sessionStorage.setItem('quoteProductId', productId);
    sessionStorage.setItem('quoteProduct', productName);
    sessionStorage.setItem('quoteType', typeName);
    sessionStorage.setItem('quoteTypeId', typeId);
    window.location.href = 'index.html#contacto';
}
