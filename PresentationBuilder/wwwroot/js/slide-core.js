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

    /**
     * Renders a SlideElementDto into a positioned DOM element.
     * options: { interactive?: boolean, isPresentMode?: boolean, previewOnly?: boolean }
     */
    function createElementNode(el, options = {}) {
        const { interactive = false, isPresentMode = false, previewOnly = false } = options;
        const style = parseStyle(el);

        const wrap = document.createElement('div');
        wrap.className = interactive ? 'canvas-el' : 'canvas-el-static';
        wrap.style.position = 'absolute';
        wrap.style.left = `${el.posX}px`;
        wrap.style.top = `${el.posY}px`;
        wrap.style.width = `${el.width}px`;
        wrap.style.height = `${el.height}px`;
        wrap.style.zIndex = String(el.zIndex || 1);
        wrap.style.opacity = String(style.opacity ?? 1);
        wrap.style.borderRadius = `${style.borderRadius || 0}px`;
        if (style.rotation) wrap.style.transform = `rotate(${style.rotation}deg)`;

        if (isPresentMode && style.animation && style.animation !== 'none') {
            wrap.classList.add(`anim-${style.animation}`);
        }

        const inner = document.createElement('div');
        inner.className = `canvas-el-inner shadow-${style.shadow || 'none'}`;
        inner.style.borderRadius = `${style.borderRadius || 0}px`;
        inner.style.backgroundColor = style.backgroundColor || 'transparent';

        if (el.elementType === 'text') {
            const txt = document.createElement('div');
            txt.className = 'el-text-content';
            txt.textContent = el.content || '';
            txt.style.fontFamily = style.fontFamily;
            txt.style.fontSize = `${style.fontSize}px`;
            txt.style.fontWeight = style.fontWeight;
            txt.style.fontStyle = style.fontStyle;
            txt.style.textAlign = style.textAlign;
            txt.style.color = style.color;
            inner.appendChild(txt);
        } else if (el.elementType === 'image') {
            const img = document.createElement('img');
            img.className = 'el-image-content';
            img.src = el.content || '';
            img.alt = 'Slide image';
            img.style.objectFit = style.objectFit || 'cover';
            img.draggable = false;
            inner.appendChild(img);
        } else if (el.elementType === 'video') {
            const vWrap = document.createElement('div');
            vWrap.className = 'el-video-wrap';
            if (previewOnly) {
                vWrap.style.display = 'grid';
                vWrap.style.placeItems = 'center';
                vWrap.style.color = '#f8fafc';
                vWrap.style.fontSize = '22px';
                vWrap.textContent = 'Video';
            } else {
                const autoPlay = isPresentMode && style.videoPlayMode === 'auto';
                const embed = toEmbedVideoUrl(el.content, autoPlay);
                if (embed) {
                    const iframe = document.createElement('iframe');
                    iframe.src = embed;
                    iframe.allow = 'autoplay; fullscreen';
                    iframe.allowFullscreen = true;
                    vWrap.appendChild(iframe);
                } else {
                    const video = document.createElement('video');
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
            }
            inner.appendChild(vWrap);
        }

        wrap.appendChild(inner);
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
        createElementNode,
        createDeckAndRedirect,
        importDeckFile
    };
})();
