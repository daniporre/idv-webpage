require('dotenv').config();
const express = require('express');
const crypto = require('crypto');
const path = require('path');
const fs = require('fs');
const { Resend } = require('resend');

const app = express();

// ============= CONFIGURACIÓN =============
const PORT = process.env.PORT || 3000;
const MAIL_FROM = process.env.MAIL_FROM || 'web@industriasdosvientos.com';
const MAIL_TO = process.env.MAIL_TO || 'pedidos@industriasdosvientos.com';

// Secreto para firmar los tokens del formulario. Si no se define en .env se genera
// uno aleatorio en cada arranque (los formularios abiertos antes de un reinicio
// pedirán un token nuevo automáticamente).
const FORM_SECRET = process.env.FORM_SECRET || crypto.randomBytes(32).toString('hex');

// Cloudflare Turnstile (opcional). Si se define TURNSTILE_SECRET_KEY, la verificación es obligatoria.
const TURNSTILE_SECRET_KEY = process.env.TURNSTILE_SECRET_KEY || '';

const ALLOWED_ORIGINS = new Set(
    (process.env.ALLOWED_ORIGINS ||
        'https://industriasdosvientos.com,https://www.industriasdosvientos.com')
        .split(',')
        .map(o => o.trim())
        .filter(Boolean)
);
const IS_DEV = process.env.NODE_ENV !== 'production';

// Tiempo mínimo que un humano tarda en rellenar el formulario y vida máxima del token
const MIN_FILL_MS = 4 * 1000;
const MAX_TOKEN_AGE_MS = 6 * 60 * 60 * 1000;

const resend = process.env.RESEND_API_KEY ? new Resend(process.env.RESEND_API_KEY) : null;

// Detrás de un proxy (Render, Railway, Nginx...) para obtener la IP real del cliente
app.set('trust proxy', Number(process.env.TRUST_PROXY ?? 1));
app.disable('x-powered-by');

// ============= CABECERAS DE SEGURIDAD =============
app.use((_req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('X-Frame-Options', 'SAMEORIGIN');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');
    next();
});

// ============= RATE LIMITING (en memoria) =============
function createRateLimiter({ windowMs, max }) {
    const hits = new Map();
    setInterval(() => {
        const now = Date.now();
        for (const [key, entry] of hits) {
            if (entry.reset <= now) hits.delete(key);
        }
    }, 60 * 1000).unref();

    return function isLimited(key) {
        const now = Date.now();
        let entry = hits.get(key);
        if (!entry || entry.reset <= now) {
            entry = { count: 0, reset: now + windowMs };
            hits.set(key, entry);
        }
        entry.count += 1;
        return entry.count > max;
    };
}

const contactLimiterShort = createRateLimiter({ windowMs: 10 * 60 * 1000, max: 6 });
const contactLimiterDaily = createRateLimiter({ windowMs: 24 * 60 * 60 * 1000, max: 15 });
const tokenLimiter = createRateLimiter({ windowMs: 10 * 60 * 1000, max: 30 });

// ============= TOKENS DEL FORMULARIO =============
// Formato: <timestamp>.<nonce>.<hmac>. Obliga a cargar la web antes de enviar
// y permite medir cuánto tiempo pasó entre cargar el formulario y enviarlo.
const usedNonces = new Map();
setInterval(() => {
    const now = Date.now();
    for (const [nonce, expires] of usedNonces) {
        if (expires <= now) usedNonces.delete(nonce);
    }
}, 10 * 60 * 1000).unref();

function sign(value) {
    return crypto.createHmac('sha256', FORM_SECRET).update(value).digest('base64url');
}

function createFormToken() {
    const payload = `${Date.now()}.${crypto.randomBytes(12).toString('base64url')}`;
    return `${payload}.${sign(payload)}`;
}

function verifyFormToken(token) {
    if (typeof token !== 'string' || token.length > 200) return { ok: false, reason: 'token-invalid' };
    const parts = token.split('.');
    if (parts.length !== 3) return { ok: false, reason: 'token-invalid' };

    const [ts, nonce, mac] = parts;
    const expected = sign(`${ts}.${nonce}`);
    const a = Buffer.from(mac);
    const b = Buffer.from(expected);
    if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return { ok: false, reason: 'token-invalid' };

    const age = Date.now() - Number(ts);
    if (!Number.isFinite(age) || age > MAX_TOKEN_AGE_MS) return { ok: false, reason: 'token-expired' };
    if (age < MIN_FILL_MS) return { ok: false, reason: 'too-fast', spam: true };
    if (usedNonces.has(nonce)) return { ok: false, reason: 'token-reused', spam: true };

    return { ok: true, nonce };
}

// El token solo se "gasta" cuando la solicitud se ha procesado (enviada o descartada como spam),
// así un usuario que corrige un error de validación puede reenviar con el mismo token.
function consumeNonce(nonce) {
    usedNonces.set(nonce, Date.now() + MAX_TOKEN_AGE_MS);
}

// ============= DETECCIÓN DE SPAM =============
const URL_SOURCE = String.raw`(https?:\/\/|www\.|\b[a-z0-9-]+\.(ru|cn|xyz|top|click|online|site|shop|biz)\b)`;
const countUrls = text => (text.match(new RegExp(URL_SOURCE, 'gi')) || []).length;
const FOREIGN_SCRIPT_REGEX = /[Ѐ-ӿ֐-ۿ฀-๿぀-ヿ一-鿿가-힯]/;
const SPAM_KEYWORDS = [
    'seo', 'backlink', 'guest post', 'casino', 'crypto', 'bitcoin', 'forex', 'viagra', 'cialis',
    'loan', 'porn', 'escort', 'betting', 'traffic to your', 'rank your', 'first page of google',
    'web design services', 'marketing services', 'lead generation', 'unsubscribe', 'dear sir',
    'dear business owner', 'whatsapp marketing', 'telegram', 'airdrop', 'investment opportunity'
];

// Cadenas aleatorias tipo "yiQFEQzVHQbxIrCXoNEIpXyR" o "kdBDkoKyWfXPYEakGyiyRrZu":
// palabras largas que alternan mayúsculas y minúsculas sin sentido.
function looksRandom(text) {
    if (!text) return false;
    return text.split(/\s+/).some(word => {
        const letters = word.replace(/[^\p{L}]/gu, '');
        if (letters.length < 10) return false;
        const caseSwitches = (letters.match(/[a-záéíóúñ][A-ZÁÉÍÓÚÑ]|[A-ZÁÉÍÓÚÑ]{2}[a-záéíóúñ]/g) || []).length;
        const upperRatio = (letters.match(/[A-ZÁÉÍÓÚÑ]/g) || []).length / letters.length;
        return caseSwitches >= 3 && upperRatio > 0.2 && upperRatio < 0.8;
    });
}

function isGibberishName(name) {
    // Nombres tipo "XyZqwErTy" o "RobertNeedy" generados por bots
    const tokens = name.trim().split(/\s+/);
    if (tokens.length === 1 && tokens[0].length >= 8) {
        const caseSwitches = (tokens[0].match(/[a-z][A-Z]/g) || []).length;
        if (caseSwitches >= 2) return true;
    }
    return /[bcdfghjklmnpqrstvwxz]{6,}/i.test(name) || looksRandom(name);
}

// Truco de bots con Gmail: los puntos se ignoran, así que generan miles de direcciones
// "distintas" para la misma cuenta (a.fow.ozo.y.u.wi2.9@gmail.com).
function isDottedGmail(email) {
    const [local, domain] = email.toLowerCase().split('@');
    if (!/^(gmail|googlemail)\.com$/.test(domain || '')) return false;
    const dots = (local.match(/\./g) || []).length;
    const shortSegments = local.split('.').filter(part => part.length <= 2).length;
    return dots >= 4 || (dots >= 3 && shortSegments >= 2);
}

function detectSpam(fields) {
    const allText = Object.values(fields).join(' ');
    const lower = allText.toLowerCase();

    if (FOREIGN_SCRIPT_REGEX.test(allText)) return 'foreign-script';

    if (countUrls(fields.message) > 1) return 'links-in-message';
    if (countUrls(fields.name) > 0 || countUrls(fields.address) > 0) return 'link-in-field';

    if (/<\/?[a-z][\s\S]*>|\[url=|\[\/url\]/i.test(allText)) return 'markup';

    const keywordHits = SPAM_KEYWORDS.filter(k => new RegExp(`\\b${k}\\b`, 'i').test(lower));
    if (keywordHits.length >= 1) return `keywords:${keywordHits.join(',')}`;

    if (isGibberishName(fields.name)) return 'gibberish-name';
    if (looksRandom(fields.message) || looksRandom(fields.measurements) || looksRandom(fields.address)) {
        return 'random-text';
    }
    // Un mensaje real de más de 15 caracteres siempre tiene algún espacio
    if (fields.message.length > 15 && !/\s/.test(fields.message)) return 'message-without-spaces';
    if (isDottedGmail(fields.email)) return 'dotted-gmail';

    return null;
}

// ============= VALIDACIÓN =============
const LIMITS = {
    name: 80, phone: 25, email: 120, address: 200, productCategory: 100,
    productType: 120, measurements: 100, quantity: 10, message: 3000, requestType: 20
};

function clean(value, max) {
    if (typeof value !== 'string') return '';
    // Quitar caracteres de control (salvo saltos de línea) y recortar
    return value.replace(/[\u0000-\u0009\u000B-\u001F\u007F]/g, '').trim().slice(0, max);
}

function validate(body) {
    const fields = {};
    for (const [key, max] of Object.entries(LIMITS)) {
        fields[key] = clean(body[key], max);
    }

    if (fields.name.length < 2 || !/\p{L}/u.test(fields.name)) return { error: 'Introduce un nombre válido.' };
    if (!/^[^\s@]+@[^\s@]+\.[a-z]{2,}$/i.test(fields.email)) return { error: 'Introduce un email válido.' };

    const phoneDigits = fields.phone.replace(/\D/g, '');
    if (!/^[\d\s+\-().]+$/.test(fields.phone) || phoneDigits.length < 9 || phoneDigits.length > 15) {
        return { error: 'Introduce un teléfono válido.' };
    }

    if (fields.message.length < 10) return { error: 'Cuéntanos un poco más sobre tu proyecto (mínimo 10 caracteres).' };
    if (fields.quantity && !/^\d{1,4}$/.test(fields.quantity)) return { error: 'La cantidad no es válida.' };
    if (body.privacy !== true) return { error: 'Debes aceptar la política de privacidad.' };

    fields.requestType = fields.requestType === 'Compra' ? 'Compra' : 'Presupuesto';
    return { fields };
}

// ============= TURNSTILE =============
async function verifyTurnstile(token, ip) {
    if (!TURNSTILE_SECRET_KEY) return true;
    if (typeof token !== 'string' || !token) return false;
    try {
        const response = await fetch('https://challenges.cloudflare.com/turnstile/v0/siteverify', {
            method: 'POST',
            headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
            body: new URLSearchParams({ secret: TURNSTILE_SECRET_KEY, response: token, remoteip: ip })
        });
        const result = await response.json();
        return result.success === true;
    } catch (error) {
        console.error('Error verificando Turnstile:', error);
        return false;
    }
}

// ============= EMAIL =============
function escapeHtml(value) {
    return String(value)
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#39;');
}

function buildEmail(f) {
    const rows = [
        ['Tipo de solicitud', f.requestType],
        ['Nombre', f.name],
        ['Teléfono', f.phone],
        ['Email', f.email],
        ['Dirección', f.address || 'No especificada'],
        ['Categoría', f.productCategory || 'No especificada'],
        ['Tipo', f.productType || 'No especificado'],
        ['Medidas', f.measurements || 'No especificadas'],
        ['Cantidad', f.quantity || 'No especificada'],
        ['Mensaje', f.message]
    ];

    const cell = 'padding:8px;border:1px solid #ddd;vertical-align:top';
    const html = `
        <h2>Nueva solicitud de ${escapeHtml(f.requestType.toLowerCase())}</h2>
        <table style="border-collapse:collapse;width:100%;font-family:Arial,sans-serif;font-size:14px">
            ${rows.map(([label, value]) => `
                <tr>
                    <td style="${cell};width:160px"><strong>${escapeHtml(label)}</strong></td>
                    <td style="${cell};white-space:pre-wrap">${escapeHtml(value)}</td>
                </tr>`).join('')}
        </table>`;

    const text = rows.map(([label, value]) => `${label}: ${value}`).join('\n');
    // Evitar inyección de cabeceras en el asunto
    const safeName = f.name.replace(/[\r\n]+/g, ' ');
    const subject = `Nueva solicitud de ${f.requestType.toLowerCase()} - ${safeName}`;

    return { html, text, subject };
}

// ============= MIDDLEWARE API =============
function checkOrigin(req, res, next) {
    const origin = req.get('origin');
    const isLocal = IS_DEV && origin && /^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(origin);
    if (!origin || !(ALLOWED_ORIGINS.has(origin) || isLocal)) {
        console.warn(`[contact] Origen rechazado: ${origin || 'sin origin'} (${req.ip})`);
        return res.status(403).json({ error: 'Origen no permitido.' });
    }
    res.setHeader('Access-Control-Allow-Origin', origin);
    res.setHeader('Vary', 'Origin');
    next();
}

// ============= RUTAS API =============
app.get('/health', (_req, res) => {
    res.json({ status: 'ok' });
});

app.get('/api/form-token', (req, res) => {
    if (tokenLimiter(req.ip)) {
        return res.status(429).json({ error: 'Demasiadas peticiones.' });
    }
    res.setHeader('Cache-Control', 'no-store');
    res.json({ token: createFormToken() });
});

app.post('/api/contact', checkOrigin, express.json({ limit: '20kb' }), async (req, res) => {
    const ip = req.ip;
    const body = req.body && typeof req.body === 'object' ? req.body : {};

    // Respuesta "de éxito" para bots: no les damos pistas de que han sido detectados
    const fakeSuccess = (reason) => {
        console.warn(`[contact] Spam bloqueado (${reason}) desde ${ip}`);
        return res.json({ success: true });
    };

    // 1. Honeypot: campo invisible que solo rellenan los bots
    if (typeof body.website === 'string' && body.website.trim() !== '') {
        return fakeSuccess('honeypot');
    }

    // 2. Límite de envíos por IP
    if (contactLimiterShort(ip) || contactLimiterDaily(ip)) {
        console.warn(`[contact] Rate limit superado desde ${ip}`);
        return res.status(429).json({
            error: 'Has enviado varias solicitudes en poco tiempo. Por favor, inténtalo más tarde o llámanos por teléfono.'
        });
    }

    // 3. Token firmado (obliga a cargar la web y mide el tiempo de relleno)
    const tokenCheck = verifyFormToken(body.formToken);
    if (!tokenCheck.ok) {
        if (tokenCheck.spam) return fakeSuccess(tokenCheck.reason);
        console.warn(`[contact] Token rechazado (${tokenCheck.reason}) desde ${ip}`);
        return res.status(400).json({
            error: 'La sesión del formulario ha caducado. Vuelve a pulsar "Enviar".',
            code: 'TOKEN_EXPIRED'
        });
    }

    // 4. Captcha invisible (opcional)
    if (!(await verifyTurnstile(body.turnstileToken, ip))) {
        return res.status(400).json({ error: 'No hemos podido verificar que no eres un robot. Recarga la página e inténtalo de nuevo.' });
    }

    // 5. Validación de campos
    const { error, fields } = validate(body);
    if (error) return res.status(400).json({ error });

    // 6. Análisis de contenido
    const spamReason = detectSpam(fields);
    if (spamReason) {
        consumeNonce(tokenCheck.nonce);
        return fakeSuccess(spamReason);
    }

    if (!resend) {
        console.error('[contact] RESEND_API_KEY no configurada');
        return res.status(500).json({ error: 'Error al enviar el mensaje. Inténtalo de nuevo.' });
    }

    try {
        const { html, text, subject } = buildEmail(fields);
        const { error: sendError } = await resend.emails.send({
            from: MAIL_FROM,
            to: MAIL_TO,
            replyTo: fields.email,
            subject,
            html,
            text
        });
        if (sendError) throw sendError;

        consumeNonce(tokenCheck.nonce);
        res.json({ success: true });
    } catch (err) {
        console.error('Error al enviar email:', err);
        res.status(500).json({ error: 'Error al enviar el mensaje. Inténtalo de nuevo.' });
    }
});

app.use('/api', (_req, res) => res.status(404).json({ error: 'No encontrado.' }));

// ============= ARCHIVOS ESTÁTICOS =============
// Solo se sirven las carpetas y páginas públicas: nunca server.js, package.json, .env, etc.
const staticOptions = { maxAge: IS_DEV ? 0 : '7d', dotfiles: 'deny', index: false };
['css', 'js', 'assets', 'includes'].forEach(dir => {
    app.use(`/${dir}`, express.static(path.join(__dirname, dir), staticOptions));
});

const PUBLIC_FILES = new Set([
    'index.html',
    'producto-detalle.html',
    'producto-destacado-detalle.html',
    'productos-destacados-listado.html',
    'politica-privacidad.html',
    'robots.txt',
    'sitemap.xml'
]);

// ============= VERSIONADO DE CSS/JS (cache busting) =============
// Los CSS/JS se cachean 7 días en el navegador. Para que cada despliegue llegue al momento,
// las páginas HTML se sirven con "?v=<commit>" en cada <link>/<script> local: al cambiar
// el commit cambia la URL y el navegador descarga la versión nueva.
const ASSET_VERSION = (process.env.RENDER_GIT_COMMIT || '').slice(0, 8) || Date.now().toString(36);
const ASSET_REF_REGEX = /(href|src)="((?:css|js)\/[^"?#]+\.(?:css|js))"/g;
const pageCache = new Map();

function renderPage(file) {
    if (!IS_DEV && pageCache.has(file)) return pageCache.get(file);
    const html = fs.readFileSync(path.join(__dirname, file), 'utf8')
        .replace(ASSET_REF_REGEX, `$1="$2?v=${ASSET_VERSION}"`);
    if (!IS_DEV) pageCache.set(file, html);
    return html;
}

function sendPage(res, file, status = 200) {
    if (!file.endsWith('.html')) {
        return res.status(status).sendFile(path.join(__dirname, file), { maxAge: IS_DEV ? 0 : '1h' });
    }
    // El HTML nunca se cachea: así siempre apunta a la última versión de CSS/JS
    res.setHeader('Cache-Control', 'no-cache');
    res.status(status).type('html').send(renderPage(file));
}

app.get('/', (_req, res) => sendPage(res, 'index.html'));

app.get('/:file', (req, res, next) => {
    if (!PUBLIC_FILES.has(req.params.file)) return next();
    sendPage(res, req.params.file);
});

app.use((_req, res) => sendPage(res, 'index.html', 404));

app.listen(PORT, () => console.log(`Servidor iniciado en puerto ${PORT}`));
