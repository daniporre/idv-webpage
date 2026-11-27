// Sincroniza los datos de contacto de config.js en toda la web.
// Solo toca enlaces (tel:, mailto:, wa.me) y elementos marcados con data-contact,
// nunca párrafos de texto libre.
document.addEventListener('DOMContentLoaded', () => {
    if (typeof CONFIG === 'undefined') return;

    document.querySelectorAll('a[href^="tel:"]').forEach(link => {
        link.href = getPhoneLink();
    });

    document.querySelectorAll('a[href^="mailto:"]').forEach(link => {
        link.href = `mailto:${CONFIG.EMAIL}`;
    });

    // Los enlaces de WhatsApp con mensaje propio (data-whatsapp-message) lo conservan
    document.querySelectorAll('a[href*="wa.me"], #whatsapp-float-btn').forEach(link => {
        link.href = getWhatsAppLink(link.dataset.whatsappMessage || null);
    });

    const values = {
        phone: CONFIG.PHONE_FORMATTED,
        email: CONFIG.EMAIL
    };
    document.querySelectorAll('[data-contact]').forEach(el => {
        const value = values[el.dataset.contact];
        if (value) el.textContent = value;
    });
});
