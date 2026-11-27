// Configuration Constants
const CONFIG = {
    // Contact Information
    PHONE: '605431127',
    PHONE_FORMATTED: '+34 605 431 127',
    EMAIL: 'info@industriasdosvientos.com',
    ADDRESS: 'Pozo Alcón, Jaén',

    // WhatsApp
    WHATSAPP_NUMBER: '34605431127', // Formato internacional sin +
    WHATSAPP_MESSAGE: 'Hola, me gustaría solicitar información',

    // Cloudflare Turnstile (captcha invisible, opcional).
    // Para activarlo: crea un widget gratis en https://dash.cloudflare.com/?to=/:account/turnstile,
    // pega aquí la "Site Key" y define TURNSTILE_SECRET_KEY en el .env del servidor.
    TURNSTILE_SITE_KEY: '',

    // Business Hours
    HOURS: {
        weekdays: 'Lunes - Viernes: 9:00 - 19:00',
        saturday: 'Sábados: 9:00 - 14:00',
        sunday: 'Domingos: Cerrado'
    },

    // Social Media (si se necesitan en el futuro)
    SOCIAL: {
        facebook: '',
        instagram: '',
        linkedin: ''
    },

    // Company Info
    COMPANY: {
        name: 'Industrias Dos Vientos',
        tagline: 'Especialistas en carpintería metálica y aluminio con más de 20 años de experiencia',
        founded: '1985'
    }
};

// Helper function to get WhatsApp link
function getWhatsAppLink(customMessage = null) {
    const message = customMessage || CONFIG.WHATSAPP_MESSAGE;
    return `https://wa.me/${CONFIG.WHATSAPP_NUMBER}?text=${encodeURIComponent(message)}`;
}

// Helper function to get phone link
function getPhoneLink() {
    return `tel:+34${CONFIG.PHONE}`;
}

// Export for use in other scripts
if (typeof module !== 'undefined' && module.exports) {
    module.exports = { CONFIG, getWhatsAppLink, getPhoneLink };
}
