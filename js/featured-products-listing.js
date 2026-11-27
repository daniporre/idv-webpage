// Featured Products Listing Page
// Los clics ("Comprar Ahora" y abrir detalle) los gestiona App.initFeaturedProducts (app.js).
function escapeHtml(value) {
    return String(value ?? '')
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;');
}

function parsePrice(value) {
    return parseFloat(String(value ?? '').replace(/[^\d,.]/g, '').replace(',', '.')) || 0;
}

function createFeaturedProductCard(product) {
    const hasDiscount = product.originalPrice && parsePrice(product.originalPrice) > parsePrice(product.price);
    const badgeClass = product.badgeType && product.badgeType !== 'popular' ? `featured-product-card__badge--${product.badgeType}` : '';

    return `
        <article class="featured-product-card" data-product-id="${escapeHtml(product.id)}" tabindex="0"
            aria-label="${escapeHtml(product.title)} - ${escapeHtml(product.price)}">
            ${product.badge ? `<div class="featured-product-card__badge ${badgeClass}">${escapeHtml(product.badge)}</div>` : ''}

            <div class="featured-product-card__image">
                <img src="${escapeHtml(product.image)}" alt="${escapeHtml(product.title)}" loading="lazy">
            </div>

            <div class="featured-product-card__content">
                <h3 class="featured-product-card__title">${escapeHtml(product.title)}</h3>
                <p class="featured-product-card__specs">${escapeHtml(product.specs)}</p>

                <div class="featured-product-card__footer">
                    <div class="featured-product-card__price">
                        ${hasDiscount
                            ? `<span class="featured-product-card__price-old">${escapeHtml(product.originalPrice)}</span>`
                            : '<span class="featured-product-card__price-label">Precio:</span>'}
                        <span class="featured-product-card__price-amount">${escapeHtml(product.price)}</span>
                    </div>
                    <button type="button" class="btn btn--primary featured-product-card__btn">
                        Comprar Ahora
                    </button>
                </div>
            </div>
        </article>
    `;
}

document.addEventListener('DOMContentLoaded', () => {
    const grid = document.getElementById('products-grid');
    if (!grid) return;

    const products = window.featuredProducts || [];
    grid.innerHTML = products.length
        ? products.map(createFeaturedProductCard).join('')
        : '<p class="no-products">No hay productos destacados disponibles en este momento.</p>';
});
