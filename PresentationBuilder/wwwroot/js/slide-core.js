(() => {
    const VIRTUAL_W = 960;
    const VIRTUAL_H = 540;

    const DEFAULT_STYLE = {
        fontFamily: 'Inter, Segoe UI, sans-serif',
        fontSize: 24,
        fontWeight: '400',
        fontStyle: 'normal',
        textAlign: 'left',
        color: '#1e293b',
        backgroundColor: 'transparent',
        borderRadius: 8,
        opacity: 1,
        shadow: 'none',
        animation: 'none',
        objectFit: 'cover',
        videoPlayMode: 'click',
        rotation: 0
    };

    const SHADOW_CLASSES = {
        none: 'shadow-none',
        sm: 'shadow-sm',
        md: 'shadow',
        lg: 'shadow-lg'
    };

    async function api(url, method = 'GET', body = null) {
        const opts = { method, headers: {} };
        if (body !== null) {
            opts.headers['Content-Type'] = 'application/json';
            opts.body = JSON.stringify(body);
        }
        const res = await fetch(url, opts);
        if (!res.ok) {
            throw new Error(`API ${method} ${url} failed (${res.status})`);
        }
        if (res.status === 204) return null;
        const ct = res.headers.get('content-type') || '';
        return ct.includes('application/json') ? res.json() : null;
    }

    function parseStyle(el) {
        try {
            return { ...DEFAULT_STYLE, ...(el.styleJson ? JSON.parse(el.styleJson) : {}) };
        } catch {
            return { ...DEFAULT_STYLE };
        }
    }

    function toEmbedVideoUrl(url, autoPlay = false) {
        if (!url) return null;
        const match = url.match(/(?:youtube\.com\/watch\?v=|youtu\.be\/|youtube\.com\/embed\/)([A-Za-z0-9_-]{6,})/);
        if (!match) return null;
        return autoPlay
            ? `https://www.youtube.com/embed/${match[1]}?autoplay=1&mute=1`
            : `https://www.youtube.com/embed/${match[1]}`;
    }

    function applyElementAnimation(wrap, animationName, baseRotation) {
        if (!wrap.animate || !animationName || animationName === 'none') return;
        const rot = baseRotation ? `rotate(${baseRotation}deg) ` : '';
        const keyframesMap = {
            fadeIn: [{ opacity: 0 }, { opacity: 1 }],
            slideUp: [{ opacity: 0, transform: `${rot}translateY(28px)` }, { opacity: 1, transform: `${rot}translateY(0)` }],
            slideLeft: [{ opacity: 0, transform: `${rot}translateX(34px)` }, { opacity: 1, transform: `${rot}translateX(0)` }],
            zoomIn: [{ opacity: 0, transform: `${rot}scale(0.86)` }, { opacity: 1, transform: `${rot}scale(1)` }]
        };
        const frames = keyframesMap[animationName];
        if (frames) {
            wrap.animate(frames, { duration: 500, easing: 'ease', fill: 'both' });
        }
    }

    function applySlideTransition(canvasEl, transitionType) {
        if (!canvasEl.animate || !transitionType || transitionType === 'none') return;
        const map = {
            fade: [{ opacity: 0 }, { opacity: 1 }],
            slide: [{ opacity: 0.25, transform: 'translateX(60px)' }, { opacity: 1, transform: 'translateX(0)' }],
            zoom: [{ opacity: 0.2, transform: 'scale(0.92)' }, { opacity: 1, transform: 'scale(1)' }]
        };
        const frames = map[transitionType];
        if (frames) {
            const currentTransform = canvasEl.style.transform || '';
            const scaledFrames = frames.map(f => ({
                ...f,
                transform: f.transform ? `${currentTransform} ${f.transform}`.trim() : currentTransform
            }));
            canvasEl.animate(scaledFrames, { duration: 380, easing: 'ease-out' });
        }
    }

    function createElementNode(el, options = {}) {
        const { interactive = false, isPresentMode = false, previewOnly = false } = options;
        const style = parseStyle(el);

        const wrap = document.createElement('div');
        wrap.className = 'position-absolute';
        wrap.style.left = `${el.posX}px`;
        wrap.style.top = `${el.posY}px`;
        wrap.style.width = `${el.width}px`;
        wrap.style.height = `${el.height}px`;
        wrap.style.zIndex = String(el.zIndex || 1);
        wrap.style.opacity = String(style.opacity ?? 1);
        wrap.style.borderRadius = `${style.borderRadius || 0}px`;
        if (interactive) wrap.style.cursor = 'move';
        if (style.rotation) wrap.style.transform = `rotate(${style.rotation}deg)`;

        const inner = document.createElement('div');
        const shadowCls = SHADOW_CLASSES[style.shadow] || 'shadow-none';
        inner.className = `w-100 h-100 overflow-hidden d-flex align-items-stretch ${shadowCls}`;
        inner.style.borderRadius = `${style.borderRadius || 0}px`;
        inner.style.backgroundColor = style.backgroundColor || 'transparent';

        if (el.elementType === 'text') {
            const txt = document.createElement('div');
            txt.className = 'w-100 h-100 p-2 overflow-hidden';
            txt.textContent = el.content || '';
            txt.style.whiteSpace = 'pre-wrap';
            txt.style.wordBreak = 'break-word';
            txt.style.lineHeight = '1.35';
            txt.style.outline = 'none';
            txt.style.fontFamily = style.fontFamily;
            txt.style.fontSize = `${style.fontSize}px`;
            txt.style.fontWeight = style.fontWeight;
            txt.style.fontStyle = style.fontStyle;
            txt.style.textAlign = style.textAlign;
            txt.style.color = style.color;
            inner.appendChild(txt);
        } else if (el.elementType === 'image') {
            const img = document.createElement('img');
            img.className = 'w-100 h-100 d-block';
            img.src = el.content || '';
            img.alt = 'Slide image';
            img.style.objectFit = style.objectFit || 'cover';
            img.style.pointerEvents = 'none';
            img.draggable = false;
            inner.appendChild(img);
        } else if (el.elementType === 'video') {
            const vWrap = document.createElement('div');
            vWrap.className = 'w-100 h-100 bg-dark position-relative';
            if (previewOnly) {
                vWrap.className += ' d-flex align-items-center justify-content-center text-white fs-4';
                vWrap.textContent = 'Video';
            } else {
                const autoPlay = isPresentMode && style.videoPlayMode === 'auto';
                const embed = toEmbedVideoUrl(el.content, autoPlay);
                if (embed) {
                    const iframe = document.createElement('iframe');
                    iframe.className = 'w-100 h-100 border-0 d-block';
                    iframe.src = embed;
                    iframe.allow = 'autoplay; fullscreen';
                    iframe.allowFullscreen = true;
                    vWrap.appendChild(iframe);
                } else {
                    const video = document.createElement('video');
                    video.className = 'w-100 h-100 d-block';
                    video.src = el.content || '';
                    video.controls = isPresentMode;
                    if (autoPlay) {
                        video.autoplay = true;
                        video.muted = true;
                        video.loop = true;
                        video.playsInline = true;
                    } else {
                        video.muted = !isPresentMode;
                    }
                    vWrap.appendChild(video);
                }
                if (interactive) {
                    const shield = document.createElement('div');
                    shield.className = 'position-absolute top-0 start-0 w-100 h-100';
                    vWrap.appendChild(shield);
                }
            }
            inner.appendChild(vWrap);
        }

        wrap.appendChild(inner);
        if (isPresentMode) {
            applyElementAnimation(wrap, style.animation, style.rotation);
        }
        return { wrap, style };
    }

    async function createDeckAndRedirect() {
        const title = prompt('Enter new presentation title:', 'New Presentation');
        if (!title) return;
        const created = await api('/api/presentations', 'POST', { title });
        window.location.href = `/Home/Editor/${created.presentationId}`;
    }

    async function importDeckFile(file) {
        const parsed = JSON.parse(await file.text());
        const res = await api('/api/presentations/import', 'POST', parsed);
        window.location.href = `/Home/Editor/${res.presentationId}`;
    }

    window.SlideCore = {
        VIRTUAL_W,
        VIRTUAL_H,
        DEFAULT_STYLE,
        api,
        parseStyle,
        toEmbedVideoUrl,
        applySlideTransition,
        createElementNode,
        createDeckAndRedirect,
        importDeckFile
    };
})();
