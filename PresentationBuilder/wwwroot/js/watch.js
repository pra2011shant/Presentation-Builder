(() => {
    const { VIRTUAL_W, VIRTUAL_H, api, applySlideTransition, createElementNode } = window.SlideCore;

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

    function fitStage() {
        const rect = elViewport.getBoundingClientRect();
        const scale = Math.min(Math.max(320, rect.width - 24) / VIRTUAL_W, Math.max(180, rect.height - 24) / VIRTUAL_H);
        elFrame.style.width = `${VIRTUAL_W * scale}px`;
        elFrame.style.height = `${VIRTUAL_H * scale}px`;
        elCanvas.style.transform = `scale(${scale})`;
    }

    function renderSlide() {
        const slides = presentation?.slides || [];
        if (slides.length === 0) return;

        const slide = slides[currentIndex];
        elCanvas.innerHTML = '';
        elCanvas.style.backgroundColor = slide.backgroundColor || '#ffffff';

        const sorted = [...slide.elements].sort((a, b) => (a.zIndex - b.zIndex) || (a.elementId - b.elementId));
        sorted.forEach(el => {
            const { wrap } = createElementNode(el, { isPresentMode: true });
            elCanvas.appendChild(wrap);
        });

        applySlideTransition(elCanvas, slide.transitionType || 'fade');

        elCounter.textContent = `${currentIndex + 1} / ${slides.length}`;
        elProgress.style.width = `${((currentIndex + 1) / slides.length) * 100}%`;

        elDots.innerHTML = '';
        slides.forEach((s, idx) => {
            const dot = document.createElement('button');
            dot.type = 'button';
            dot.className = `btn btn-sm ${idx === currentIndex ? 'btn-primary' : 'btn-outline-secondary'}`;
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

    document.getElementById('watchPrevBtn').addEventListener('click', prevSlide);
    document.getElementById('watchSidePrev').addEventListener('click', prevSlide);
    document.getElementById('watchNextBtn').addEventListener('click', () => nextSlide(false));
    document.getElementById('watchSideNext').addEventListener('click', () => nextSlide(false));

    elAutoBtn.addEventListener('click', () => {
        if (autoPlayTimer) {
            clearInterval(autoPlayTimer);
            autoPlayTimer = null;
            elAutoBtn.classList.remove('btn-success');
            elAutoBtn.classList.add('btn-outline-light');
            elAutoLabel.textContent = 'Auto-Play: Off';
        } else {
            elAutoBtn.classList.remove('btn-outline-light');
            elAutoBtn.classList.add('btn-success');
            elAutoLabel.textContent = 'Auto-Play: On (5s)';
            autoPlayTimer = setInterval(() => nextSlide(true), 5000);
        }
    });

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
        if (!document.fullscreenElement) shell.requestFullscreen?.().catch(() => {});
        else document.exitFullscreen?.().catch(() => {});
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

    new ResizeObserver(fitStage).observe(elViewport);
    window.addEventListener('resize', fitStage);

    (async () => {
        fitStage();
        presentation = await api(`/api/presentations/${presentationId}`);
        elTitle.textContent = presentation.title;
        renderSlide();
    })().catch(console.error);
})();
