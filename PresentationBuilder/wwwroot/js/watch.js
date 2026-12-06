(() => {
    const VIRTUAL_W = 960;
    const VIRTUAL_H = 540;

    const shell = document.getElementById('watchShell');
    const presentationId = Number(shell.dataset.presentationId || 1);

    const elTitle = document.getElementById('watchTitle');
    const elSwitcher = document.getElementById('watchDeckSwitcher');
    const elViewport = document.getElementById('watchViewport');
    const elFrame = document.getElementById('watchFrame');
    const elCanvas = document.getElementById('watchCanvas');
    const elCounter = document.getElementById('watchCounter');
    const elProgress = document.getElementById('watchProgressFill');
    const elDots = document.getElementById('watchSlideDots');
    const elAutoBtn = document.getElementById('watchAutoPlayBtn');
    const elAutoLabel = document.getElementById('watchAutoPlayLabel');

    let presentation = null;
    let currentIndex = 0;
    let autoPlayTimer = null;

    function parseStyle(el) {
        const defaults = {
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
        try {
            return { ...defaults, ...(el.styleJson ? JSON.parse(el.styleJson) : {}) };
        } catch {
            return defaults;
        }
    }

    function toEmbedVideoUrl(url, autoPlay = false) {
        if (!url) return null;
        const ytMatch = url.match(/(?:youtube\.com\/watch\?v=|youtu\.be\/|youtube\.com\/embed\/)([A-Za-z0-9_-]{6,})/);
        if (ytMatch) {
            return autoPlay
                ? `https://www.youtube.com/embed/${ytMatch[1]}?autoplay=1&mute=1`
                : `https://www.youtube.com/embed/${ytMatch[1]}`;
        }
        return null;
    }

    function fitStage() {
        const rect = elViewport.getBoundingClientRect();
        const maxW = Math.max(320, rect.width - 24);
        const maxH = Math.max(180, rect.height - 24);
        const scale = Math.min(maxW / VIRTUAL_W, maxH / VIRTUAL_H);
        elFrame.style.width = `${VIRTUAL_W * scale}px`;
        elFrame.style.height = `${VIRTUAL_H * scale}px`;
        elCanvas.style.transform = `scale(${scale})`;
    }

    function buildSlideElement(el) {
        const style = parseStyle(el);
        const wrap = document.createElement('div');
        wrap.style.position = 'absolute';
        wrap.style.left = `${el.posX}px`;
        wrap.style.top = `${el.posY}px`;
        wrap.style.width = `${el.width}px`;
        wrap.style.height = `${el.height}px`;
        wrap.style.zIndex = String(el.zIndex || 1);
        wrap.style.opacity = String(style.opacity ?? 1);
        wrap.style.borderRadius = `${style.borderRadius || 0}px`;
        if (style.rotation) wrap.style.transform = `rotate(${style.rotation}deg)`;

        if (style.animation && style.animation !== 'none') {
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
            inner.appendChild(img);
        } else if (el.elementType === 'video') {
            const vWrap = document.createElement('div');
            vWrap.className = 'el-video-wrap';
            const autoPlay = style.videoPlayMode === 'auto';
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
                video.controls = true;
                if (autoPlay) {
                    video.autoplay = true;
                    video.muted = true;
                    video.loop = true;
                    video.playsInline = true;
                }
                vWrap.appendChild(video);
            }
            inner.appendChild(vWrap);
        }

        wrap.appendChild(inner);
        return wrap;
    }

    function renderSlide() {
        const slides = presentation?.slides || [];
        if (slides.length === 0) return;

        const slide = slides[currentIndex];
        elCanvas.innerHTML = '';
        elCanvas.className = 'watch-canvas';
        elCanvas.style.backgroundColor = slide.backgroundColor || '#ffffff';

        void elCanvas.offsetWidth;
        const trans = slide.transitionType || 'fade';
        if (trans !== 'none') {
            elCanvas.classList.add(`slide-trans-${trans}`);
        }

        const sorted = [...slide.elements].sort((a, b) => (a.zIndex - b.zIndex) || (a.elementId - b.elementId));
        sorted.forEach(el => elCanvas.appendChild(buildSlideElement(el)));

        elCounter.textContent = `${currentIndex + 1} / ${slides.length}`;
        elProgress.style.width = `${((currentIndex + 1) / slides.length) * 100}%`;

        elDots.innerHTML = '';
        slides.forEach((s, idx) => {
            const dot = document.createElement('button');
            dot.type = 'button';
            dot.className = `watch-dot${idx === currentIndex ? ' active' : ''}`;
            dot.textContent = String(idx + 1);
            dot.title = s.title || `Slide ${idx + 1}`;
            dot.addEventListener('click', () => {
                currentIndex = idx;
                renderSlide();
            });
            elDots.appendChild(dot);
        });
    }

    function nextSlide(loop = false) {
        const total = presentation?.slides.length || 0;
        if (total === 0) return;
        if (currentIndex < total - 1) {
            currentIndex += 1;
            renderSlide();
        } else if (loop) {
            currentIndex = 0;
            renderSlide();
        }
    }

    function prevSlide() {
        if (currentIndex > 0) {
            currentIndex -= 1;
            renderSlide();
        }
    }

    function toggleAutoPlay() {
        if (autoPlayTimer) {
            clearInterval(autoPlayTimer);
            autoPlayTimer = null;
            elAutoBtn.classList.remove('active');
            elAutoLabel.textContent = 'Auto-Play: Off';
        } else {
            elAutoBtn.classList.add('active');
            elAutoLabel.textContent = 'Auto-Play: On (5s)';
            autoPlayTimer = setInterval(() => nextSlide(true), 5000);
        }
    }

    document.getElementById('watchPrevBtn').addEventListener('click', prevSlide);
    document.getElementById('watchSidePrev').addEventListener('click', prevSlide);
    document.getElementById('watchNextBtn').addEventListener('click', () => nextSlide(false));
    document.getElementById('watchSideNext').addEventListener('click', () => nextSlide(false));
    elAutoBtn.addEventListener('click', toggleAutoPlay);

    elSwitcher.addEventListener('change', () => {
        window.location.href = `/Home/Watch/${elSwitcher.value}`;
    });

    document.getElementById('watchCopyLinkBtn').addEventListener('click', async () => {
        try {
            await navigator.clipboard.writeText(window.location.href);
            alert('Web presentation link copied!');
        } catch {
            prompt('Copy this web presentation URL:', window.location.href);
        }
    });

    document.getElementById('watchFullscreenBtn').addEventListener('click', () => {
        if (!document.fullscreenElement) {
            shell.requestFullscreen?.().catch(() => {});
        } else {
            document.exitFullscreen?.().catch(() => {});
        }
    });

    window.addEventListener('keydown', (ev) => {
        if (ev.key === 'ArrowRight' || ev.key === ' ') {
            ev.preventDefault();
            nextSlide(false);
        } else if (ev.key === 'ArrowLeft') {
            ev.preventDefault();
            prevSlide();
        }
    });

    const ro = new ResizeObserver(fitStage);
    ro.observe(elViewport);
    window.addEventListener('resize', fitStage);

    async function init() {
        fitStage();
        const res = await fetch(`/api/presentations/${presentationId}`);
        if (!res.ok) throw new Error('Failed to load presentation');
        presentation = await res.json();
        elTitle.textContent = presentation.title;
        renderSlide();
    }

    init().catch(console.error);
})();
