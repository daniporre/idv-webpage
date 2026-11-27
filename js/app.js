/* ===================================
   INDUSTRIAS DOS VIENTOS - JAVASCRIPT
   Funcionalidad interactiva y gestión de formularios
   =================================== */

// ============= ESTADO DE LA APLICACIÓN =============
const App = {
    requestType: 'Presupuesto',
    formToken: null,
    formTokenIssuedAt: 0,
    turnstileWidgetId: null,

    init() {
        this.initNavigation();
        this.initSmoothScroll();
        this.initFAQ();
        this.initForm();
        this.initScrollEffects();
        this.initProductTabs();
        this.initProductDetail();
        this.initFeaturedProducts();
        this.initHeroFeatured();
        this.initTrustQuotes();
        this.initHeroCarousel();
        this.initFooterYear();
    },

    // ============= NAVEGACIÓN =============
    initNavigation() {
        const header = document.getElementById('header');
        const navToggle = document.getElementById('nav-toggle');
        const navMenu = document.getElementById('nav-menu');
        const navClose = document.getElementById('nav-close');
        const navLinks = document.querySelectorAll('.nav__link');

        if (navMenu && navToggle) {
            const overlay = document.createElement('div');
            overlay.className = 'nav-overlay';
            document.body.appendChild(overlay);

            const openMenu = () => {
                navMenu.classList.add('show-menu');
                overlay.classList.add('show');
                navToggle.classList.add('active');
                navToggle.setAttribute('aria-expanded', 'true');
                document.body.style.overflow = 'hidden';
            };

            const closeMenu = () => {
                navMenu.classList.remove('show-menu');
                overlay.classList.remove('show');
                navToggle.classList.remove('active');
                navToggle.setAttribute('aria-expanded', 'false');
                document.body.style.overflow = '';
            };

            navToggle.addEventListener('click', () => {
                navMenu.classList.contains('show-menu') ? closeMenu() : openMenu();
            });
            navClose?.addEventListener('click', closeMenu);
            overlay.addEventListener('click', closeMenu);
            document.addEventListener('keydown', (e) => {
                if (e.key === 'Escape' && navMenu.classList.contains('show-menu')) closeMenu();
            });
            navLinks.forEach(link => link.addEventListener('click', closeMenu));
        }

        // Sombra del header y enlace activo (agrupados en un solo listener con rAF)
        const sections = document.querySelectorAll('section[id]');
        let ticking = false;
        const onScroll = () => {
            if (header) {
                header.style.boxShadow = window.scrollY >= 80 ? 'var(--shadow-md)' : 'var(--shadow-sm)';
            }
            this.updateActiveLink(sections);
            ticking = false;
        };
        window.addEventListener('scroll', () => {
            if (!ticking) {
                ticking = true;
                requestAnimationFrame(onScroll);
            }
        }, { passive: true });
        onScroll();
    },

    updateActiveLink(sections) {
        if (!sections.length) return;
        const scrollY = window.scrollY;

        sections.forEach(section => {
            const navLink = document.querySelector(`.nav__link[href="#${section.id}"]`);
            if (!navLink) return;
            const top = section.offsetTop - 100;
            const isActive = scrollY > top && scrollY <= top + section.offsetHeight;
            navLink.classList.toggle('active', isActive);
        });
    },

    // ============= SMOOTH SCROLL =============
    initSmoothScroll() {
        document.querySelectorAll('a[href^="#"]').forEach(anchor => {
            anchor.addEventListener('click', (e) => {
                const href = anchor.getAttribute('href');
                if (!href || href === '#') return;

                const target = document.querySelector(href);
                if (target) {
                    e.preventDefault();
                    this.scrollToElement(target);
                    history.replaceState(null, '', href);
                }
            });
        });
    },

    scrollToElement(target) {
        const header = document.getElementById('header');
        const headerHeight = header ? header.offsetHeight : 80;
        const top = target.getBoundingClientRect().top + window.scrollY - headerHeight;
        window.scrollTo({ top, behavior: 'smooth' });
    },

    // ============= FAQ (PREGUNTAS FRECUENTES) =============
    initFAQ() {
        const faqItems = document.querySelectorAll('.faq__item');

        faqItems.forEach((item, index) => {
            const question = item.querySelector('.faq__question');
            const answer = item.querySelector('.faq__answer');
            if (!question) return;

            const answerId = `faq-answer-${index}`;
            if (answer) answer.id = answerId;
            question.setAttribute('aria-controls', answerId);
            question.setAttribute('aria-expanded', 'false');

            question.addEventListener('click', () => {
                const isActive = item.classList.contains('active');

                faqItems.forEach(otherItem => {
                    otherItem.classList.remove('active');
                    otherItem.querySelector('.faq__question')?.setAttribute('aria-expanded', 'false');
                });

                if (!isActive) {
                    item.classList.add('active');
                    question.setAttribute('aria-expanded', 'true');
                }
            });
        });
    },

    // ============= FORMULARIO DE CONTACTO =============
    initForm() {
        const form = document.getElementById('budget-form');
        if (!form) return;

        const formStatus = document.getElementById('form-status');

        this.initProductTypeSelector();
        this.prefillFormFromQuote();
        this.fetchFormToken();
        this.initTurnstile();

        // Quitar el estado de error en cuanto el usuario corrige el campo
        form.addEventListener('input', (e) => {
            if (e.target.classList.contains('is-invalid')) {
                e.target.classList.remove('is-invalid');
                e.target.removeAttribute('aria-invalid');
            }
        });

        form.addEventListener('submit', (e) => this.handleFormSubmit(e, form, formStatus));
    },

    async fetchFormToken() {
        try {
            const response = await fetch('/api/form-token', { cache: 'no-store' });
            if (!response.ok) throw new Error(`HTTP ${response.status}`);
            const { token } = await response.json();
            this.formToken = token;
            this.formTokenIssuedAt = Date.now();
        } catch (error) {
            console.error('No se pudo obtener el token del formulario:', error);
            this.formToken = null;
        }
    },

    async ensureFreshToken() {
        const MAX_AGE = 5 * 60 * 60 * 1000; // el servidor acepta hasta 6 h
        const MIN_AGE = 5000;               // el servidor exige al menos 4 s

        if (!this.formToken || Date.now() - this.formTokenIssuedAt > MAX_AGE) {
            await this.fetchFormToken();
        }
        const wait = MIN_AGE - (Date.now() - this.formTokenIssuedAt);
        if (wait > 0) await new Promise(resolve => setTimeout(resolve, wait));
        return this.formToken;
    },

    initTurnstile() {
        const siteKey = typeof CONFIG !== 'undefined' ? CONFIG.TURNSTILE_SITE_KEY : '';
        const container = document.getElementById('turnstile-container');
        if (!siteKey || !container) return;

        window.onTurnstileLoad = () => {
            this.turnstileWidgetId = window.turnstile.render(container, {
                sitekey: siteKey,
                language: 'es',
                appearance: 'interaction-only'
            });
        };

        const script = document.createElement('script');
        script.src = 'https://challenges.cloudflare.com/turnstile/v0/api.js?onload=onTurnstileLoad&render=explicit';
        script.async = true;
        script.defer = true;
        document.head.appendChild(script);
    },

    getTurnstileToken() {
        if (this.turnstileWidgetId === null || !window.turnstile) return '';
        return window.turnstile.getResponse(this.turnstileWidgetId) || '';
    },

    initProductTypeSelector() {
        const categorySelect = document.getElementById('product-category');
        const typeSelect = document.getElementById('product-type');
        const typeContainer = document.getElementById('product-type-container');

        if (!categorySelect || !typeSelect || !typeContainer) return;

        const hideTypes = () => {
            typeContainer.hidden = true;
            typeSelect.required = false;
            typeSelect.innerHTML = '<option value="">Primero selecciona una categoría</option>';
        };

        categorySelect.addEventListener('change', () => {
            const productId = categorySelect.value;
            const product = typeof PRODUCT_DATA !== 'undefined' ? PRODUCT_DATA[productId] : null;

            if (!product) {
                hideTypes();
                return;
            }

            typeSelect.innerHTML = '<option value="">Selecciona un tipo</option>';
            product.types.forEach(type => {
                const option = document.createElement('option');
                option.value = type.id;
                option.textContent = type.title;
                typeSelect.appendChild(option);
            });

            typeContainer.hidden = false;
            typeSelect.required = true;
        });
    },

    /**
     * Rellena el formulario con el producto elegido en otra página (detalle de producto
     * o producto destacado). Los datos llegan por sessionStorage.
     */
    prefillFormFromQuote() {
        const productId = sessionStorage.getItem('quoteProductId');
        const typeId = sessionStorage.getItem('quoteTypeId');
        const productName = sessionStorage.getItem('quoteProduct');
        const typeName = sessionStorage.getItem('quoteType');
        const isPurchaseMode = sessionStorage.getItem('purchaseMode') === 'true';
        const productPrice = sessionStorage.getItem('productPrice');

        ['quoteProduct', 'quoteType', 'quoteTypeId', 'quoteProductId', 'purchaseMode', 'productPrice']
            .forEach(key => sessionStorage.removeItem(key));

        if (!productId && !productName) return;

        const categorySelect = document.getElementById('product-category');
        const typeSelect = document.getElementById('product-type');
        const messageField = document.getElementById('message');
        const formTitle = document.getElementById('contact-title');
        const submitLabel = document.querySelector('#budget-form button[type="submit"] .btn__label');

        this.requestType = isPurchaseMode ? 'Compra' : 'Presupuesto';
        if (formTitle) formTitle.textContent = isPurchaseMode ? 'Solicita tu Compra' : 'Solicita tu Presupuesto';
        if (submitLabel) submitLabel.textContent = isPurchaseMode ? 'Solicitar Compra' : 'Enviar Solicitud';

        if (categorySelect) {
            const hasCategory = [...categorySelect.options].some(opt => opt.value === productId);
            categorySelect.value = hasCategory ? productId : 'otro';
            categorySelect.dispatchEvent(new Event('change'));

            if (hasCategory && typeSelect && typeId) {
                const hasType = [...typeSelect.options].some(opt => opt.value === typeId);
                if (hasType) typeSelect.value = typeId;
            }
        }

        if (messageField && productName) {
            messageField.value = isPurchaseMode
                ? `Quiero comprar:\n${productName}${typeName ? `\n${typeName}` : ''}${productPrice ? `\nPrecio: ${productPrice}` : ''}\n\nPor favor, confirmen disponibilidad y proceso de compra.`
                : `Estoy interesado/a en ${productName}${typeName ? ` - ${typeName}` : ''}.\n\n`;
        }

        const contactSection = document.getElementById('contacto');
        if (contactSection) {
            // Esperar a que el layout esté estable antes de desplazar
            requestAnimationFrame(() => this.scrollToElement(contactSection));
        }
    },

    getSelectedText(select) {
        if (!select || !select.value) return '';
        return select.options[select.selectedIndex]?.textContent.trim() || '';
    },

    async handleFormSubmit(e, form, formStatus) {
        e.preventDefault();

        if (!this.validateForm(form)) {
            this.showFormStatus(formStatus, 'error', 'Revisa los campos marcados en rojo.');
            form.querySelector('.is-invalid')?.focus();
            return;
        }

        const submitButton = form.querySelector('button[type="submit"]');
        const submitLabel = submitButton.querySelector('.btn__label');
        const originalLabel = submitLabel ? submitLabel.textContent : '';
        submitButton.disabled = true;
        submitButton.classList.add('loading');
        if (submitLabel) submitLabel.textContent = 'Enviando...';
        this.hideFormStatus(formStatus);

        const formData = new FormData(form);
        const getField = (name) => (formData.get(name) || '').toString();

        try {
            const formToken = await this.ensureFreshToken();
            const data = {
                requestType: this.requestType,
                name: getField('name'),
                phone: getField('phone'),
                email: getField('email'),
                address: getField('address'),
                productCategory: this.getSelectedText(document.getElementById('product-category')),
                productType: this.getSelectedText(document.getElementById('product-type')),
                measurements: getField('measurements'),
                quantity: getField('quantity'),
                message: getField('message'),
                privacy: form.querySelector('#privacy')?.checked === true,
                website: getField('website'), // honeypot
                formToken,
                turnstileToken: this.getTurnstileToken()
            };

            await this.sendEmail(data);

            this.showFormStatus(formStatus, 'success', '¡Gracias! Hemos recibido tu solicitud. Te contactaremos lo antes posible.');
            form.reset();
            document.getElementById('product-category')?.dispatchEvent(new Event('change'));
            this.requestType = 'Presupuesto';
            this.fetchFormToken();
            formStatus.scrollIntoView({ behavior: 'smooth', block: 'center' });
        } catch (error) {
            console.error('Error al enviar el formulario:', error);
            this.showFormStatus(
                formStatus,
                'error',
                error.userMessage ||
                'Hubo un error al enviar tu solicitud. Inténtalo de nuevo o contáctanos por teléfono o WhatsApp.'
            );
            if (error.code === 'TOKEN_EXPIRED') this.formToken = null;
        } finally {
            if (window.turnstile && this.turnstileWidgetId !== null) window.turnstile.reset(this.turnstileWidgetId);
            submitButton.disabled = false;
            submitButton.classList.remove('loading');
            if (submitLabel) submitLabel.textContent = originalLabel;
        }
    },

    validateForm(form) {
        let isValid = true;

        const markInvalid = (field, invalid) => {
            field.classList.toggle('is-invalid', invalid);
            if (invalid) {
                field.setAttribute('aria-invalid', 'true');
                isValid = false;
            } else {
                field.removeAttribute('aria-invalid');
            }
        };

        form.querySelectorAll('[required]').forEach(field => {
            const empty = field.type === 'checkbox' ? !field.checked : !field.value.trim();
            markInvalid(field, empty);
        });

        const emailField = form.querySelector('[type="email"]');
        if (emailField && emailField.value.trim()) {
            markInvalid(emailField, !/^[^\s@]+@[^\s@]+\.[a-z]{2,}$/i.test(emailField.value.trim()));
        }

        const phoneField = form.querySelector('[type="tel"]');
        if (phoneField && phoneField.value.trim()) {
            const digits = phoneField.value.replace(/\D/g, '');
            const validChars = /^[\d\s+\-().]+$/.test(phoneField.value.trim());
            markInvalid(phoneField, !validChars || digits.length < 9 || digits.length > 15);
        }

        const messageField = form.querySelector('#message');
        if (messageField && messageField.value.trim() && messageField.value.trim().length < 10) {
            markInvalid(messageField, true);
        }

        return isValid;
    },

    async sendEmail(data) {
        const response = await fetch('/api/contact', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(data)
        });

        if (!response.ok) {
            const err = await response.json().catch(() => ({}));
            const error = new Error(err.error || `HTTP ${response.status}`);
            error.userMessage = err.error;
            error.code = err.code;
            throw error;
        }
    },

    showFormStatus(statusElement, type, message) {
        if (!statusElement) return;
        clearTimeout(this.statusTimeout);
        statusElement.className = `form__status form__status--${type}`;
        statusElement.textContent = message;
        statusElement.hidden = false;

        if (type === 'success') {
            this.statusTimeout = setTimeout(() => this.hideFormStatus(statusElement), 15000);
        }
    },

    hideFormStatus(statusElement) {
        if (!statusElement) return;
        statusElement.hidden = true;
        statusElement.className = 'form__status';
        statusElement.textContent = '';
    },

    // ============= EFECTOS DE SCROLL =============
    initScrollEffects() {
        if (!('IntersectionObserver' in window)) return;
        if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;

        const observer = new IntersectionObserver((entries) => {
            entries.forEach(entry => {
                if (entry.isIntersecting) {
                    entry.target.classList.add('is-visible');
                    observer.unobserve(entry.target);
                }
            });
        }, { threshold: 0.1, rootMargin: '0px 0px -50px 0px' });

        document.querySelectorAll('.service-card, .faq__item, .certification-badge').forEach(el => {
            el.classList.add('reveal');
            observer.observe(el);
        });
    },

    // ============= TABS DE PRODUCTOS =============
    initProductTabs() {
        const tabs = document.querySelectorAll('.products__tab');
        const categories = document.querySelectorAll('.product-category');

        if (tabs.length === 0 || categories.length === 0) return;

        const showCategory = (name, animate) => {
            tabs.forEach(t => {
                const active = t.dataset.category === name;
                t.classList.toggle('products__tab--active', active);
                t.setAttribute('aria-selected', String(active));
            });

            categories.forEach(category => {
                const active = category.dataset.category === name;
                category.hidden = !active;
                if (active && animate) {
                    category.classList.remove('product-category--enter');
                    void category.offsetWidth; // reiniciar la animación
                    category.classList.add('product-category--enter');
                }
            });
        };

        tabs.forEach(tab => {
            tab.addEventListener('click', () => showCategory(tab.dataset.category, true));
        });

        showCategory(tabs[0].dataset.category, false);
    },

    // ============= DETALLE DE PRODUCTO =============
    initProductDetail() {
        document.addEventListener('click', (e) => {
            const button = e.target.closest('.product-item__btn');
            if (!button) return;

            const productItem = button.closest('.product-item');
            const productId = productItem?.dataset.product;
            if (productId) {
                e.preventDefault();
                window.location.href = `producto-detalle.html?producto=${encodeURIComponent(productId)}`;
            }
        });
    },

    // ============= PRODUCTOS DESTACADOS =============
    initFeaturedProducts() {
        document.addEventListener('click', (e) => {
            const card = e.target.closest('.featured-product-card');
            if (!card) return;

            const productId = card.dataset.productId;
            if (!productId) return;

            if (e.target.closest('.featured-product-card__btn')) {
                e.preventDefault();
                startFeaturedPurchase(productId);
                return;
            }

            if (!e.target.closest('a')) {
                window.location.href = getFeaturedProductUrl(productId);
            }
        });

        // Accesibilidad: las tarjetas se pueden abrir con el teclado
        document.addEventListener('keydown', (e) => {
            if (e.key !== 'Enter' && e.key !== ' ') return;
            const card = e.target.closest?.('.featured-product-card');
            if (card && e.target === card) {
                e.preventDefault();
                window.location.href = getFeaturedProductUrl(card.dataset.productId);
            }
        });
    },

    // ============= CITAS ROTATIVAS EN LA FRANJA DE VALORACIONES =============
    initTrustQuotes() {
        const quotes = document.querySelectorAll('.trust-strip__quote');
        if (quotes.length < 2) return;
        if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;

        let current = 0;
        setInterval(() => {
            if (document.hidden) return;
            quotes[current].classList.remove('is-active');
            current = (current + 1) % quotes.length;
            quotes[current].classList.add('is-active');
        }, 5000);
    },

    // ============= PRODUCTOS EN EL SLIDE "DESTACADOS" =============
    initHeroFeatured() {
        const container = document.getElementById('hero-featured');
        const products = window.featuredProducts;
        if (!container || !Array.isArray(products) || products.length === 0) return;

        // Primero las ofertas (tienen precio anterior), luego el resto, hasta 3
        const selection = [...products]
            .sort((a, b) => Number(Boolean(b.originalPrice)) - Number(Boolean(a.originalPrice)))
            .slice(0, 3);

        const make = (tag, className, text) => {
            const el = document.createElement(tag);
            if (className) el.className = className;
            if (text) el.textContent = text;
            return el;
        };

        container.replaceChildren(...selection.map(product => {
            const card = make('a', 'hero-product');
            card.href = getFeaturedProductUrl(product.id);

            const imageWrap = make('span', 'hero-product__image');
            const img = make('img');
            img.src = product.image;
            img.alt = '';
            img.loading = 'lazy';
            imageWrap.appendChild(img);
            if (product.originalPrice) imageWrap.appendChild(make('span', 'hero-product__badge', 'Oferta'));

            const info = make('span', 'hero-product__info');
            const price = make('span', 'hero-product__price');
            if (product.originalPrice) price.appendChild(make('span', 'hero-product__price-old', product.originalPrice));
            price.appendChild(document.createTextNode(product.price));
            info.append(
                make('span', 'hero-product__name', product.title),
                make('span', 'hero-product__specs', product.specs),
                price
            );
            [info.children[0], info.children[1], info.children[2]].forEach(el => { el.style.display = 'block'; });

            card.append(imageWrap, info);
            card.setAttribute('aria-label', `${product.title}, ${product.price}`);
            return card;
        }));
    },

    // ============= HERO CAROUSEL =============
    initHeroCarousel() {
        const slides = document.querySelectorAll('.hero__slide');
        const dots = document.querySelectorAll('.hero__carousel-dot');

        if (slides.length === 0 || dots.length === 0) return;

        let currentSlide = 0;
        const slideInterval = 6000;
        let autoplayInterval = null;

        const goToSlide = (index) => {
            slides.forEach((slide, i) => {
                const active = i === index;
                slide.classList.toggle('hero__slide--active', active);
                slide.setAttribute('aria-hidden', String(!active));
                slide.inert = !active;
            });
            dots.forEach((dot, i) => {
                dot.classList.toggle('hero__carousel-dot--active', i === index);
                dot.setAttribute('aria-current', i === index ? 'true' : 'false');
            });
            currentSlide = index;
        };

        const stopAutoplay = () => {
            clearInterval(autoplayInterval);
            autoplayInterval = null;
        };

        const startAutoplay = () => {
            stopAutoplay(); // nunca dejar dos intervalos en marcha
            if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
            autoplayInterval = setInterval(() => goToSlide((currentSlide + 1) % slides.length), slideInterval);
        };

        dots.forEach((dot, index) => {
            dot.addEventListener('click', () => {
                goToSlide(index);
                startAutoplay();
            });
        });

        const heroSection = document.querySelector('.hero');
        heroSection?.addEventListener('mouseenter', stopAutoplay);
        heroSection?.addEventListener('mouseleave', startAutoplay);
        heroSection?.addEventListener('focusin', stopAutoplay);
        heroSection?.addEventListener('focusout', startAutoplay);
        document.addEventListener('visibilitychange', () => {
            document.hidden ? stopAutoplay() : startAutoplay();
        });

        goToSlide(0);
        startAutoplay();
    },

    initFooterYear() {
        document.querySelectorAll('[data-current-year]').forEach(el => {
            el.textContent = new Date().getFullYear();
        });
    }
};

// ============= INICIALIZACIÓN =============
document.addEventListener('DOMContentLoaded', () => App.init());
