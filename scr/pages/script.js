/* ==========================================================================
   BJ Visual Stories - JavaScript
   Ordem: 1 Utilidades · 2 Cabeçalho e aparecer ao rolar
          3 Dados da galeria · 4 Início · 5 Galeria e carrossel
          6 Página de vídeo · 7 Inicialização

   Segurança: este arquivo NUNCA usa innerHTML com dados externos. Todo texto
   entra com textContent e todo identificador do Drive é validado antes de ser usado.
   Não guarda nada no navegador da pessoa (sem cookies nem localStorage).
   ========================================================================== */
'use strict';

(() => {
    /* 1. Utilidades --------------------------------------------------------- */

    const SECONDS_PER_SLIDE = 3;

    // Um id do Drive só tem letras, números, hífen e sublinhado.
    // Se algo trouxer outros caracteres, é descartado: assim ninguém consegue colocar código numa URL.
    const DRIVE_ID = /^[A-Za-z0-9_-]{10,100}$/;

    const html = document.documentElement;

    // Avisa o CSS de que o script carregou (os efeitos de "aparecer" dependem disso)
    html.classList.add('js');

    /** Cria um elemento de forma segura (o texto sempre entra como texto, nunca como HTML). */
    function create(tag, attributes = {}, children = []) {
        const element = document.createElement(tag);
        for (const [name, value] of Object.entries(attributes)) {
            if (name === 'text') {
                element.textContent = value;
            } else {
                element.setAttribute(name, value);
            }
        }
        element.append(...children);
        return element;
    }

    function prefersReducedMotion() {
        return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    }

    /** Miniatura do Drive a partir de um id já validado (null se o id não for válido). */
    function imageUrl(id, width) {
        if (!DRIVE_ID.test(id)) return null;
        return `https://drive.google.com/thumbnail?id=${encodeURIComponent(id)}&sz=w${width}`;
    }

    /* 2. Cabeçalho e aparecer ao rolar ---------------------------------------- */

    /** O cabeçalho é fixo: ao descer um pouco, o CSS dá a ele fundo sólido (classe is-scrolled). */
    function initHeader() {
        const header = document.querySelector('.site-header');
        if (!header) return;

        const update = () => header.classList.toggle('is-scrolled', window.scrollY > 24);
        window.addEventListener('scroll', update, { passive: true });
        update();
    }

    // Os elementos com data-reveal aparecem suavemente ao entrar na tela
    const alreadyPrepared = new WeakSet();
    let revealObserver = null;

    function prepareReveal() {
        const pending = [...document.querySelectorAll('[data-reveal]')].filter((el) => !alreadyPrepared.has(el));
        if (pending.length === 0) return;

        // Sem suporte, ou com "menos movimento": mostra tudo de uma vez
        if (!('IntersectionObserver' in window) || prefersReducedMotion()) {
            pending.forEach((el) => el.classList.add('is-visible'));
            return;
        }

        revealObserver ??= new IntersectionObserver(
            (entries) => {
                // Os que aparecem juntos entram um após o outro (escalonado)
                entries
                    .filter((entry) => entry.isIntersecting)
                    .forEach((entry, order) => {
                        entry.target.style.setProperty('--delay', `${Math.min(order, 5) * 0.12}s`);
                        entry.target.classList.add('is-visible');
                        revealObserver.unobserve(entry.target);
                    });
            },
            { threshold: 0.12, rootMargin: '0px 0px -6% 0px' }
        );

        pending.forEach((el) => {
            alreadyPrepared.add(el);
            revealObserver.observe(el);
        });
    }

    /* 3. Dados da galeria -----------------------------------------------------
       O site só lê data/gallery.json. Esse arquivo é gerado pelo script
       tools/sync-drive.mjs a partir da pasta do Drive. */

    const cleanText = (value, max = 200) =>
        typeof value === 'string' ? value.trim().slice(0, max) : '';

    /** Fica só com o que tem a forma esperada; todo o resto é ignorado. */
    function cleanGallery(data) {
        const asList = (value) => (Array.isArray(value) ? value : []);
        const hasId = (item) => item && DRIVE_ID.test(item.id);

        return {
            featured: asList(data?.featured)
                .filter(hasId)
                .map((p) => ({ id: p.id, alt: cleanText(p.alt) })),
            years: asList(data?.years)
                .filter((y) => Number.isInteger(y?.year))
                .map((y) => ({
                    year: y.year,
                    photos: asList(y.photos)
                        .filter(hasId)
                        .map((p) => ({ id: p.id, alt: cleanText(p.alt) })),
                }))
                .filter((y) => y.photos.length > 0),
        };
    }

    let galleryPromise = null;

    /** Baixa o arquivo uma única vez. Se falhar, devolve null e a página fica como está. */
    function loadGallery() {
        galleryPromise ??= fetch('data/gallery.json', { headers: { Accept: 'application/json' } })
            .then((response) => {
                if (!response.ok) throw new Error(`HTTP ${response.status}`);
                return response.json();
            })
            .then(cleanGallery)
            .catch(() => null);
        return galleryPromise;
    }

    /* 4. Início: seção da galeria ---------------------------------------------- */

    // As primeiras fotos da galeria aparecem no início. Sem fotos no Drive,
    // o início fica exatamente como no protótipo.
    function showHomeGallery(years) {
        const cards = [...document.querySelectorAll('.films-grid .film-card')];
        const photos = years.flatMap((y) => y.photos).slice(0, cards.length);
        if (photos.length === 0) return;

        cards.forEach((card, i) => {
            const photo = photos[i];
            if (!photo) {
                card.remove(); // há menos fotos do que cartões
                return;
            }
            card.querySelector('img').setAttribute('src', imageUrl(photo.id, 1200));
            card.querySelector('img').setAttribute('alt', photo.alt || `Foto de la galería, número ${i + 1}`);
        });

        // Com 1 ou 2 fotos, o CSS reorganiza a grade para não sobrar espaço vazio
        if (photos.length < cards.length) {
            document.querySelector('.films-grid').dataset.count = photos.length;
        }
    }

    /* 5. Galeria e carrossel --------------------------------------------------- */

    function buildFeatured(photos, hasData) {
        const track = document.querySelector('.carousel-track');
        const dots = document.querySelector('.carousel-dots');
        if (!track || !dots) return;

        if (photos.length === 0) {
            if (hasData) document.querySelector('.featured')?.remove();
            return;
        }

        track.replaceChildren(
            ...photos.map((photo, i) => {
                const slide = create('figure', {
                    class: 'carousel-slide',
                    role: 'group',
                    'aria-roledescription': 'diapositiva',
                    'aria-label': `${i + 1} de ${photos.length}`,
                }, [
                    create('img', {
                        src: imageUrl(photo.id, 1600),
                        alt: photo.alt || `Foto destacada ${i + 1}`,
                        loading: i === 0 ? 'eager' : 'lazy',
                        decoding: 'async',
                    }),
                ]);
                // A própria foto, desfocada, preenche as sobras ao lado das fotos em pé
                slide.style.setProperty('--photo', `url("${imageUrl(photo.id, 400)}")`);
                return slide;
            })
        );

        dots.replaceChildren(
            ...photos.map((_, i) =>
                create('button', {
                    type: 'button',
                    class: 'carousel-dot',
                    'aria-label': `Ir a la diapositiva ${i + 1}`,
                })
            )
        );
    }

    function buildYears(years, hasData) {
        const [firstOld, ...otherOld] = document.querySelectorAll('.gallery-year');
        if (!firstOld) return;

        if (years.length === 0) {
            if (hasData) [firstOld, ...otherOld].forEach((section) => section.remove());
            return;
        }

        // O ano mais novo primeiro
        const sections = [...years]
            .sort((a, b) => b.year - a.year)
            .map(({ year, photos }) => {
                const headingId = `year-${year}`;
                return create('section', { class: 'gallery-year', 'aria-labelledby': headingId }, [
                    create('h2', { id: headingId, class: 'section-title', 'data-reveal': '', text: String(year) }),
                    create('ul', { class: 'gallery-grid' },
                        photos.map((photo, i) =>
                            create('li', { class: 'gallery-item', 'data-reveal': '' }, [
                                create('img', {
                                    src: imageUrl(photo.id, 900),
                                    alt: photo.alt || `Foto de ${year}, número ${i + 1}`,
                                    loading: 'lazy',
                                    decoding: 'async',
                                }),
                            ])
                        )
                    ),
                ]);
            });

        // As seções novas ocupam o lugar da primeira de teste; as outras de teste saem
        firstOld.replaceWith(...sections);
        otherOld.forEach((section) => section.remove());
    }

    function initCarousel() {
        const carousel = document.querySelector('.carousel');
        if (!carousel) return;

        const track = carousel.querySelector('.carousel-track');
        const slides = [...track.children];
        const dots = [...carousel.querySelectorAll('.carousel-dot')];

        let current = 0;
        let timer = null;
        const reducedMotion = prefersReducedMotion(); // com "menos movimento", não avança sozinho
        // Duas causas de pausa, guardadas separadas: sair com o mouse não pode religar
        // o autoplay se o foco do teclado ainda estiver dentro do carrossel (e vice-versa)
        let hovering = false;
        let hasFocus = false;

        function markDot(index) {
            current = index;
            dots.forEach((dot, i) => {
                if (i === index) dot.setAttribute('aria-current', 'true');
                else dot.removeAttribute('aria-current');
            });
        }

        function goTo(index) {
            track.scrollTo({
                left: index * track.clientWidth,
                behavior: prefersReducedMotion() ? 'auto' : 'smooth',
            });
            markDot(index);
        }

        function updatePlayback() {
            clearInterval(timer);
            timer = null;

            const playing =
                !reducedMotion && !hovering && !hasFocus && !document.hidden && slides.length > 1;

            if (playing) {
                timer = setInterval(() => goTo((current + 1) % slides.length), SECONDS_PER_SLIDE * 1000);
            }

            // Se o carrossel se move sozinho, o leitor de tela não deve anunciar cada mudança
            track.setAttribute('aria-live', playing ? 'off' : 'polite');
        }

        // Os pontos de baixo: ir direto a uma foto
        dots.forEach((dot, i) => dot.addEventListener('click', () => goTo(i)));

        // Se a pessoa desliza com o dedo, o ponto ativo a acompanha
        const observer = new IntersectionObserver(
            (entries) => {
                entries.forEach((entry) => {
                    if (entry.isIntersecting) markDot(slides.indexOf(entry.target));
                });
            },
            { root: track, threshold: 0.6 }
        );
        slides.forEach((slide) => observer.observe(slide));

        // Pausa enquanto a pessoa olha ou usa o carrossel
        carousel.addEventListener('mouseenter', () => { hovering = true; updatePlayback(); });
        carousel.addEventListener('mouseleave', () => { hovering = false; updatePlayback(); });
        carousel.addEventListener('focusin', () => { hasFocus = true; updatePlayback(); });
        carousel.addEventListener('focusout', (event) => {
            if (!carousel.contains(event.relatedTarget)) {
                hasFocus = false;
                updatePlayback();
            }
        });

        // Não gastar recursos em uma aba oculta
        document.addEventListener('visibilitychange', updatePlayback);

        markDot(0);
        updatePlayback();
    }

    /* 6. Inicialização ------------------------------------------------------- */

    initHeader();
    prepareReveal(); // o que já está no HTML

    loadGallery().then((gallery) => {
        if (gallery) {
            const hasData = gallery.featured.length + gallery.years.length > 0;
            showHomeGallery(gallery.years);
            buildFeatured(gallery.featured, hasData);
            buildYears(gallery.years, hasData);
            prepareReveal(); // o que acabou de ser criado com os dados do Drive
        }
        // Com ou sem dados do Drive, o carrossel funciona
        initCarousel();
    });
})();

