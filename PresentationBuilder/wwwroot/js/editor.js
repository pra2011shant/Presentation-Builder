(() => {
    const VIRTUAL_W = 960;
    const VIRTUAL_H = 540;
    const SNAP_THRESHOLD = 6;

    const appShell = document.getElementById('appShell');
    const presentationId = Number(appShell.dataset.presentationId || 1);

    const state = {
        presentation: null,
        activeSlideId: null,
        selectedElementId: null,
        canvasScale: 1,
        undoStacks: new Map(),
        redoStacks: new Map(),
        mediaModalType: 'image',
        presentIndex: 0
    };

    // DOM refs
    const elTitleInput = document.getElementById('presentationTitleInput');
    const elDeckSwitcher = document.getElementById('deckSwitcher');
    const elSaveStatus = document.getElementById('saveStatus');
    const elThumbnails = document.getElementById('thumbnailsList');
    const elCanvasViewport = document.getElementById('canvasViewport');
    const elSlideStage = document.getElementById('slideStage');
    const elSlideCanvas = document.getElementById('slideCanvas');
    const elGuidesLayer = document.getElementById('smartGuidesLayer');
    const elDropOverlay = document.getElementById('canvasDropOverlay');
    const elSlideIndicator = document.getElementById('slideIndicator');
    const elBgPicker = document.getElementById('slideBgPicker');
    const elBgSwatch = document.getElementById('bgSwatch');
    const elTransitionSelect = document.getElementById('slideTransitionSelect');
    const elRightPanel = document.getElementById('rightPanel');

    const btnUndo = document.getElementById('btnUndo');
    const btnRedo = document.getElementById('btnRedo');

    // Export menu
    const btnExportMenu = document.getElementById('btnExportMenu');
    const exportMenu = document.getElementById('exportMenu');
    const importJsonInput = document.getElementById('importJsonInput');

    // Property inputs
    const propPanelTitle = document.getElementById('propPanelTitle');
    const textPropsGroup = document.getElementById('textPropsGroup');
    const mediaPropsGroup = document.getElementById('mediaPropsGroup');
    const imageFitGroup = document.getElementById('imageFitGroup');
    const videoPlayGroup = document.getElementById('videoPlayGroup');
    const propFontFamily = document.getElementById('propFontFamily');
    const propFontSize = document.getElementById('propFontSize');
    const propTextColor = document.getElementById('propTextColor');
    const propBoldBtn = document.getElementById('propBoldBtn');
    const propItalicBtn = document.getElementById('propItalicBtn');
    const propBoxBg = document.getElementById('propBoxBg');
    const propMediaUrl = document.getElementById('propMediaUrl');
    const propMediaUpload = document.getElementById('propMediaUpload');
    const propObjectFit = document.getElementById('propObjectFit');
    const propVideoPlayMode = document.getElementById('propVideoPlayMode');
    const propRotation = document.getElementById('propRotation');
    const propRadius = document.getElementById('propRadius');
    const propOpacity = document.getElementById('propOpacity');
    const propShadow = document.getElementById('propShadow');
    const propAnimation = document.getElementById('propAnimation');

    // Media modal
    const mediaModal = document.getElementById('mediaModal');
    const mediaModalTitle = document.getElementById('mediaModalTitle');
    const modalMediaUrl = document.getElementById('modalMediaUrl');
    const modalMediaFile = document.getElementById('modalMediaFile');
    const modalVideoModeGroup = document.getElementById('modalVideoModeGroup');
    const modalVideoPlayMode = document.getElementById('modalVideoPlayMode');

    // Present mode
    const presentOverlay = document.getElementById('presentOverlay');
    const presentStageWrap = document.getElementById('presentStageWrap');
    const presentCanvas = document.getElementById('presentCanvas');
    const presentCounter = document.getElementById('presentCounter');

    // -------------------------------------------------------------------------
    // Helpers
    // -------------------------------------------------------------------------
    function setSaveStatus(text) {
        elSaveStatus.textContent = text;
    }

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

    function getActiveSlide() {
        if (!state.presentation) return null;
        return state.presentation.slides.find(s => s.slideId === state.activeSlideId) || null;
    }

    function getSelectedElement() {
        const slide = getActiveSlide();
        if (!slide || !state.selectedElementId) return null;
        return slide.elements.find(e => e.elementId === state.selectedElementId) || null;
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

    // -------------------------------------------------------------------------
    // Undo / Redo Stack
    // -------------------------------------------------------------------------
    function snapshotOf(slide) {
        return JSON.stringify({
            backgroundColor: slide.backgroundColor,
            transitionType: slide.transitionType || 'fade',
            elements: slide.elements.map(e => ({
                elementType: e.elementType,
                content: e.content,
                posX: e.posX,
                posY: e.posY,
                width: e.width,
                height: e.height,
                zIndex: e.zIndex,
                styleJson: e.styleJson
            }))
        });
    }

    function pushUndoSnapshot(slide) {
        if (!slide) return;
        const stack = state.undoStacks.get(slide.slideId) || [];
        stack.push(snapshotOf(slide));
        if (stack.length > 35) stack.shift();
        state.undoStacks.set(slide.slideId, stack);
        state.redoStacks.set(slide.slideId, []);
        updateUndoRedoButtons();
    }

    function updateUndoRedoButtons() {
        const slide = getActiveSlide();
        if (!slide) {
            btnUndo.disabled = true;
            btnRedo.disabled = true;
            return;
        }
        btnUndo.disabled = (state.undoStacks.get(slide.slideId) || []).length === 0;
        btnRedo.disabled = (state.redoStacks.get(slide.slideId) || []).length === 0;
    }

    async function applyHistory(isUndo) {
        const slide = getActiveSlide();
        if (!slide) return;
        const sourceMap = isUndo ? state.undoStacks : state.redoStacks;
        const targetMap = isUndo ? state.redoStacks : state.undoStacks;
        const source = sourceMap.get(slide.slideId) || [];
        if (source.length === 0) return;

        const target = targetMap.get(slide.slideId) || [];
        target.push(snapshotOf(slide));
        targetMap.set(slide.slideId, target);

        const nextSnap = JSON.parse(source.pop());
        slide.backgroundColor = nextSnap.backgroundColor;
        slide.transitionType = nextSnap.transitionType;
        state.selectedElementId = null;

        setSaveStatus('Saving...');
        const savedElements = await api(`/api/slides/${slide.slideId}/snapshot`, 'PUT', nextSnap);
        slide.elements = savedElements;
        setSaveStatus('Saved');

        renderAll();
    }

    // -------------------------------------------------------------------------
    // Scaling 16:9 Canvas
    // -------------------------------------------------------------------------
    function fitMainCanvas() {
        const rect = elCanvasViewport.getBoundingClientRect();
        const maxW = Math.max(320, rect.width - 24);
        const maxH = Math.max(180, rect.height - 24);
        const scale = Math.min(maxW / VIRTUAL_W, maxH / VIRTUAL_H);
        state.canvasScale = scale;

        elSlideStage.style.width = `${VIRTUAL_W * scale}px`;
        elSlideStage.style.height = `${VIRTUAL_H * scale}px`;
        elSlideCanvas.style.transform = `scale(${scale})`;
    }

    // -------------------------------------------------------------------------
    // Smart Alignment Guides
    // -------------------------------------------------------------------------
    function clearSmartGuides() {
        elGuidesLayer.innerHTML = '';
    }

    function renderSmartGuides(vGuides, hGuides) {
        elGuidesLayer.innerHTML = '';
        const scale = state.canvasScale;

        vGuides.forEach(g => {
            const line = document.createElement('div');
            line.className = `guide-line guide-line-v ${g.isCenter ? 'guide-center' : 'guide-align'}`;
            line.style.left = `${g.pos * scale}px`;
            elGuidesLayer.appendChild(line);
        });

        hGuides.forEach(g => {
            const line = document.createElement('div');
            line.className = `guide-line guide-line-h ${g.isCenter ? 'guide-center' : 'guide-align'}`;
            line.style.top = `${g.pos * scale}px`;
            elGuidesLayer.appendChild(line);
        });
    }

    function computeSnapAndGuides(draggedEl, rawX, rawY) {
        const slide = getActiveSlide();
        const w = draggedEl.width;
        const h = draggedEl.height;

        const vTargets = [{ pos: VIRTUAL_W / 2, isCenter: true }];
        const hTargets = [{ pos: VIRTUAL_H / 2, isCenter: true }];

        if (slide) {
            slide.elements.forEach(other => {
                if (other.elementId === draggedEl.elementId) return;
                vTargets.push(
                    { pos: other.posX, isCenter: false },
                    { pos: other.posX + other.width / 2, isCenter: false },
                    { pos: other.posX + other.width, isCenter: false }
                );
                hTargets.push(
                    { pos: other.posY, isCenter: false },
                    { pos: other.posY + other.height / 2, isCenter: false },
                    { pos: other.posY + other.height, isCenter: false }
                );
            });
        }

        let snappedX = rawX;
        let snappedY = rawY;
        const activeV = [];
        const activeH = [];

        const xPoints = [
            { offset: 0, val: rawX },
            { offset: w / 2, val: rawX + w / 2 },
            { offset: w, val: rawX + w }
        ];

        let bestDx = SNAP_THRESHOLD + 1;
        let bestXTarget = null;
        let bestXOffset = 0;

        xPoints.forEach(pt => {
            vTargets.forEach(t => {
                const diff = Math.abs(pt.val - t.pos);
                if (diff < bestDx) {
                    bestDx = diff;
                    bestXTarget = t;
                    bestXOffset = pt.offset;
                }
            });
        });

        if (bestXTarget) {
            snappedX = bestXTarget.pos - bestXOffset;
            activeV.push(bestXTarget);
        }

        const yPoints = [
            { offset: 0, val: rawY },
            { offset: h / 2, val: rawY + h / 2 },
            { offset: h, val: rawY + h }
        ];

        let bestDy = SNAP_THRESHOLD + 1;
        let bestYTarget = null;
        let bestYOffset = 0;

        yPoints.forEach(pt => {
            hTargets.forEach(t => {
                const diff = Math.abs(pt.val - t.pos);
                if (diff < bestDy) {
                    bestDy = diff;
                    bestYTarget = t;
                    bestYOffset = pt.offset;
                }
            });
        });

        if (bestYTarget) {
            snappedY = bestYTarget.pos - bestYOffset;
            activeH.push(bestYTarget);
        }

        return {
            x: Math.round(snappedX),
            y: Math.round(snappedY),
            vGuides: activeV,
            hGuides: activeH
        };
    }

    // -------------------------------------------------------------------------
    // Rendering
    // -------------------------------------------------------------------------
    function renderAll() {
        renderToolbar();
        renderThumbnails();
        renderMainCanvas();
        renderRightPanel();
        updateUndoRedoButtons();
    }

    function renderToolbar() {
        const slide = getActiveSlide();
        const bg = slide ? slide.backgroundColor : '#ffffff';
        elBgPicker.value = bg.startsWith('#') && bg.length === 7 ? bg : '#ffffff';
        elBgSwatch.style.background = bg;
        elTransitionSelect.value = slide?.transitionType || 'fade';

        if (state.presentation) {
            elTitleInput.value = state.presentation.title;
            const idx = state.presentation.slides.findIndex(s => s.slideId === state.activeSlideId);
            elSlideIndicator.textContent = `Slide ${idx + 1} of ${state.presentation.slides.length}`;
        }
    }

    function activateTextEdit(wrap, txt, el) {
        if (txt.contentEditable === 'true') return;
        txt.contentEditable = 'true';
        txt.focus();
        const range = document.createRange();
        range.selectNodeContents(txt);
        range.collapse(false);
        const sel = window.getSelection();
        sel.removeAllRanges();
        sel.addRange(range);
    }

    function buildElementDom(el, interactive, isPresentMode = false) {
        const style = parseStyle(el);
        const wrap = document.createElement('div');
        wrap.className = interactive ? 'canvas-el' : 'canvas-el-static';
        if (interactive && el.posY < 32) {
            wrap.classList.add('rotate-bottom');
        }
        wrap.style.position = 'absolute';
        wrap.style.left = `${el.posX}px`;
        wrap.style.top = `${el.posY}px`;
        wrap.style.width = `${el.width}px`;
        wrap.style.height = `${el.height}px`;
        wrap.style.zIndex = String(el.zIndex || 1);
        wrap.style.opacity = String(style.opacity ?? 1);
        wrap.style.borderRadius = `${style.borderRadius || 0}px`;
        wrap.style.transform = style.rotation ? `rotate(${style.rotation}deg)` : '';

        if (interactive && el.elementId === state.selectedElementId) {
            wrap.classList.add('selected');
        }

        const inner = document.createElement('div');
        inner.className = `canvas-el-inner shadow-${style.shadow || 'none'}`;
        inner.style.borderRadius = `${style.borderRadius || 0}px`;
        inner.style.backgroundColor = style.backgroundColor || 'transparent';

        if (isPresentMode && style.animation && style.animation !== 'none') {
            wrap.classList.add(`anim-${style.animation}`);
        }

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

            if (interactive) {
                wrap.addEventListener('dblclick', (ev) => {
                    ev.stopPropagation();
                    activateTextEdit(wrap, txt, el);
                });

                txt.addEventListener('blur', async () => {
                    if (txt.contentEditable !== 'true') return;
                    txt.contentEditable = 'false';
                    const newText = txt.innerText;
                    if (newText !== el.content) {
                        const slide = getActiveSlide();
                        pushUndoSnapshot(slide);
                        el.content = newText;
                        await persistElement(el);
                        renderThumbnails();
                    }
                });
            }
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
            inner.appendChild(vWrap);
        }

        wrap.appendChild(inner);

        if (interactive) {
            wrap.dataset.elementId = String(el.elementId);
            bindElementDrag(wrap, el);

            if (el.elementId === state.selectedElementId) {
                ['nw', 'n', 'ne', 'e', 'se', 's', 'sw', 'w'].forEach(dir => {
                    const h = document.createElement('div');
                    h.className = `resize-handle handle-${dir}`;
                    bindElementResize(h, el, dir);
                    wrap.appendChild(h);
                });

                const stem = document.createElement('div');
                stem.className = 'rotate-stem';
                const rotHandle = document.createElement('div');
                rotHandle.className = 'rotate-handle';
                rotHandle.title = 'Drag to Rotate';
                bindElementRotate(rotHandle, el);
                wrap.appendChild(stem);
                wrap.appendChild(rotHandle);
            }
        }

        return wrap;
    }

    function renderMainCanvas() {
        const slide = getActiveSlide();
        elSlideCanvas.innerHTML = '';
        if (!slide) return;

        elSlideCanvas.style.backgroundColor = slide.backgroundColor || '#ffffff';
        const sorted = [...slide.elements].sort((a, b) => (a.zIndex - b.zIndex) || (a.elementId - b.elementId));
        sorted.forEach(el => elSlideCanvas.appendChild(buildElementDom(el, true, false)));
    }

    function renderThumbnails() {
        if (!state.presentation) return;
        elThumbnails.innerHTML = '';

        state.presentation.slides.forEach((slide, index) => {
            const item = document.createElement('div');
            item.className = `thumb-item${slide.slideId === state.activeSlideId ? ' active' : ''}`;
            item.draggable = true;
            item.dataset.slideId = String(slide.slideId);

            const num = document.createElement('span');
            num.className = 'thumb-num';
            num.textContent = String(index + 1);

            const frame = document.createElement('div');
            frame.className = 'thumb-frame';
            frame.style.backgroundColor = slide.backgroundColor || '#ffffff';

            const mini = document.createElement('div');
            mini.className = 'thumb-mini-canvas';
            mini.style.backgroundColor = slide.backgroundColor || '#ffffff';
            slide.elements.forEach(el => mini.appendChild(buildElementDom(el, false, false)));
            frame.appendChild(mini);

            item.appendChild(num);
            item.appendChild(frame);

            if (state.presentation.slides.length > 1) {
                const delBtn = document.createElement('button');
                delBtn.type = 'button';
                delBtn.className = 'thumb-delete-btn';
                delBtn.title = 'Delete Slide';
                delBtn.innerHTML = '&times;';
                delBtn.addEventListener('click', async (ev) => {
                    ev.stopPropagation();
                    await deleteSlide(slide.slideId);
                });
                item.appendChild(delBtn);
            }

            item.addEventListener('click', () => {
                if (state.activeSlideId !== slide.slideId) {
                    state.activeSlideId = slide.slideId;
                    state.selectedElementId = null;
                    renderAll();
                }
            });

            item.addEventListener('dragstart', (ev) => {
                item.classList.add('dragging');
                ev.dataTransfer.effectAllowed = 'move';
                ev.dataTransfer.setData('text/plain', String(slide.slideId));
            });

            item.addEventListener('dragend', () => {
                item.classList.remove('dragging');
                document.querySelectorAll('.thumb-item.drag-over').forEach(n => n.classList.remove('drag-over'));
            });

            item.addEventListener('dragover', (ev) => {
                ev.preventDefault();
                item.classList.add('drag-over');
            });

            item.addEventListener('dragleave', () => {
                item.classList.remove('drag-over');
            });

            item.addEventListener('drop', async (ev) => {
                ev.preventDefault();
                item.classList.remove('drag-over');
                const draggedId = Number(ev.dataTransfer.getData('text/plain'));
                const targetId = slide.slideId;
                if (!draggedId || draggedId === targetId) return;

                const slides = state.presentation.slides;
                const fromIdx = slides.findIndex(s => s.slideId === draggedId);
                const toIdx = slides.findIndex(s => s.slideId === targetId);
                if (fromIdx < 0 || toIdx < 0) return;

                const [moved] = slides.splice(fromIdx, 1);
                slides.splice(toIdx, 0, moved);
                slides.forEach((s, i) => { s.slideOrder = i + 1; });

                renderThumbnails();
                renderToolbar();

                setSaveStatus('Saving...');
                await api(`/api/presentations/${presentationId}/slides/reorder`, 'PUT', {
                    slides: slides.map(s => ({ slideId: s.slideId, slideOrder: s.slideOrder }))
                });
                setSaveStatus('Saved');
            });

            elThumbnails.appendChild(item);
        });
    }

    function renderRightPanel() {
        const el = getSelectedElement();
        if (!el) {
            elRightPanel.classList.add('hidden');
            return;
        }

        elRightPanel.classList.remove('hidden');
        const style = parseStyle(el);

        if (el.elementType === 'text') {
            propPanelTitle.textContent = 'Text Properties';
            textPropsGroup.classList.remove('hidden');
            mediaPropsGroup.classList.add('hidden');

            propFontFamily.value = style.fontFamily;
            propFontSize.value = String(style.fontSize);
            propTextColor.value = style.color;
            propBoldBtn.classList.toggle('active', style.fontWeight === '700' || style.fontWeight === 'bold');
            propItalicBtn.classList.toggle('active', style.fontStyle === 'italic');
            document.querySelectorAll('.align-btn').forEach(btn => {
                btn.classList.toggle('active', btn.dataset.align === style.textAlign);
            });
            propBoxBg.value = style.backgroundColor && style.backgroundColor.startsWith('#') ? style.backgroundColor : '#ffffff';
        } else {
            propPanelTitle.textContent = el.elementType === 'image' ? 'Image Properties' : 'Video Properties';
            textPropsGroup.classList.add('hidden');
            mediaPropsGroup.classList.remove('hidden');
            imageFitGroup.classList.toggle('hidden', el.elementType !== 'image');
            videoPlayGroup.classList.toggle('hidden', el.elementType !== 'video');
            propMediaUrl.value = el.content || '';
            propObjectFit.value = style.objectFit || 'cover';
            propVideoPlayMode.value = style.videoPlayMode || 'click';
            propMediaUpload.accept = el.elementType === 'image' ? 'image/*' : 'video/*';
        }

        propRotation.value = String(Math.round(style.rotation || 0));
        propRadius.value = String(style.borderRadius || 0);
        propOpacity.value = String(style.opacity ?? 1);
        propShadow.value = style.shadow || 'none';
        propAnimation.value = style.animation || 'none';
    }

    // -------------------------------------------------------------------------
    // Drag, Resize, Rotate on Main Canvas
    // -------------------------------------------------------------------------
    function bindElementDrag(domEl, el) {
        domEl.addEventListener('mousedown', (ev) => {
            if (ev.target.classList.contains('resize-handle') || ev.target.classList.contains('rotate-handle')) return;
            const editable = domEl.querySelector('[contenteditable="true"]');
            if (editable) return;

            ev.stopPropagation();

            const wasAlreadySelected = state.selectedElementId === el.elementId;
            if (!wasAlreadySelected) {
                state.selectedElementId = el.elementId;
                renderMainCanvas();
                renderRightPanel();
            }

            const startX = ev.clientX;
            const startY = ev.clientY;
            const origX = el.posX;
            const origY = el.posY;
            let moved = false;
            const slide = getActiveSlide();

            const onMove = (moveEv) => {
                const rawDx = (moveEv.clientX - startX) / state.canvasScale;
                const rawDy = (moveEv.clientY - startY) / state.canvasScale;
                if (!moved && (Math.abs(moveEv.clientX - startX) > 4 || Math.abs(moveEv.clientY - startY) > 4)) {
                    pushUndoSnapshot(slide);
                    moved = true;
                }
                if (moved) {
                    const snapped = computeSnapAndGuides(el, origX + rawDx, origY + rawDy);
                    el.posX = snapped.x;
                    el.posY = snapped.y;
                    renderSmartGuides(snapped.vGuides, snapped.hGuides);

                    const liveNode = elSlideCanvas.querySelector(`[data-element-id="${el.elementId}"]`);
                    if (liveNode) {
                        liveNode.style.left = `${el.posX}px`;
                        liveNode.style.top = `${el.posY}px`;
                        liveNode.classList.toggle('rotate-bottom', el.posY < 32);
                    }
                }
            };

            const onUp = async () => {
                window.removeEventListener('mousemove', onMove);
                window.removeEventListener('mouseup', onUp);
                clearSmartGuides();
                if (moved) {
                    await persistElement(el);
                    renderThumbnails();
                } else if (el.elementType === 'text' && wasAlreadySelected) {
                    const liveNode = elSlideCanvas.querySelector(`[data-element-id="${el.elementId}"]`);
                    const txt = liveNode?.querySelector('.el-text-content');
                    if (txt) activateTextEdit(liveNode, txt, el);
                }
            };

            window.addEventListener('mousemove', onMove);
            window.addEventListener('mouseup', onUp);
        });
    }

    function bindElementResize(handle, el, dir) {
        handle.addEventListener('mousedown', (ev) => {
            ev.stopPropagation();
            ev.preventDefault();

            const slide = getActiveSlide();
            pushUndoSnapshot(slide);

            const startX = ev.clientX;
            const startY = ev.clientY;
            const orig = { x: el.posX, y: el.posY, w: el.width, h: el.height };
            const minSize = 36;

            const onMove = (moveEv) => {
                const dx = (moveEv.clientX - startX) / state.canvasScale;
                const dy = (moveEv.clientY - startY) / state.canvasScale;

                let { x, y, w, h } = orig;
                if (dir.includes('e')) w = Math.max(minSize, orig.w + dx);
                if (dir.includes('s')) h = Math.max(minSize, orig.h + dy);
                if (dir.includes('w')) {
                    const nextW = Math.max(minSize, orig.w - dx);
                    x = orig.x + (orig.w - nextW);
                    w = nextW;
                }
                if (dir.includes('n')) {
                    const nextH = Math.max(minSize, orig.h - dy);
                    y = orig.y + (orig.h - nextH);
                    h = nextH;
                }

                el.posX = Math.round(x);
                el.posY = Math.round(y);
                el.width = Math.round(w);
                el.height = Math.round(h);

                const liveNode = elSlideCanvas.querySelector(`[data-element-id="${el.elementId}"]`);
                if (liveNode) {
                    liveNode.style.left = `${el.posX}px`;
                    liveNode.style.top = `${el.posY}px`;
                    liveNode.style.width = `${el.width}px`;
                    liveNode.style.height = `${el.height}px`;
                }
            };

            const onUp = async () => {
                window.removeEventListener('mousemove', onMove);
                window.removeEventListener('mouseup', onUp);
                await persistElement(el);
                renderThumbnails();
            };

            window.addEventListener('mousemove', onMove);
            window.addEventListener('mouseup', onUp);
        });
    }

    function bindElementRotate(rotHandle, el) {
        rotHandle.addEventListener('mousedown', (ev) => {
            ev.stopPropagation();
            ev.preventDefault();

            const slide = getActiveSlide();
            pushUndoSnapshot(slide);

            const stageRect = elSlideCanvas.getBoundingClientRect();
            const centerX = stageRect.left + (el.posX + el.width / 2) * state.canvasScale;
            const centerY = stageRect.top + (el.posY + el.height / 2) * state.canvasScale;
            const style = parseStyle(el);

            const onMove = (moveEv) => {
                const rad = Math.atan2(moveEv.clientY - centerY, moveEv.clientX - centerX);
                let deg = Math.round((rad * 180) / Math.PI + 90);
                if (deg > 180) deg -= 360;

                // Magnetic snap to 0, 90, -90, 180
                for (const snap of [0, 90, -90, 180, -180]) {
                    if (Math.abs(deg - snap) <= 4) {
                        deg = snap === -180 ? 180 : snap;
                        break;
                    }
                }

                style.rotation = deg;
                el.styleJson = JSON.stringify(style);
                propRotation.value = String(deg);

                const liveNode = elSlideCanvas.querySelector(`[data-element-id="${el.elementId}"]`);
                if (liveNode) {
                    liveNode.style.transform = deg ? `rotate(${deg}deg)` : '';
                }
            };

            const onUp = async () => {
                window.removeEventListener('mousemove', onMove);
                window.removeEventListener('mouseup', onUp);
                await persistElement(el);
                renderThumbnails();
            };

            window.addEventListener('mousemove', onMove);
            window.addEventListener('mouseup', onUp);
        });
    }

    // -------------------------------------------------------------------------
    // Persistence Calls
    // -------------------------------------------------------------------------
    async function persistElement(el) {
        setSaveStatus('Saving...');
        await api(`/api/elements/${el.elementId}`, 'PUT', {
            elementType: el.elementType,
            content: el.content,
            posX: el.posX,
            posY: el.posY,
            width: el.width,
            height: el.height,
            zIndex: el.zIndex,
            styleJson: el.styleJson
        });
        setSaveStatus('Saved');
    }

    async function updateSelectedStyle(patch, recordUndo = true) {
        const el = getSelectedElement();
        const slide = getActiveSlide();
        if (!el || !slide) return;

        if (recordUndo) pushUndoSnapshot(slide);
        const style = { ...parseStyle(el), ...patch };
        el.styleJson = JSON.stringify(style);
        renderMainCanvas();
        renderThumbnails();
        renderRightPanel();
        await persistElement(el);
    }

    async function addElementToSlide(type, content, width, height, extraStyle = {}, customPos = null) {
        const slide = getActiveSlide();
        if (!slide) return;
        pushUndoSnapshot(slide);

        const maxZ = slide.elements.reduce((m, e) => Math.max(m, e.zIndex || 1), 0);
        const defaultStyle = {
            fontFamily: 'Inter, Segoe UI, sans-serif',
            fontSize: 28,
            fontWeight: '600',
            fontStyle: 'normal',
            textAlign: 'left',
            color: '#0f172a',
            backgroundColor: 'transparent',
            borderRadius: 8,
            opacity: 1,
            shadow: 'none',
            animation: 'fadeIn',
            objectFit: 'cover',
            videoPlayMode: 'click',
            rotation: 0,
            ...extraStyle
        };

        const posX = customPos ? Math.max(0, Math.min(VIRTUAL_W - width, Math.round(customPos.x - width / 2))) : Math.round((VIRTUAL_W - width) / 2);
        const posY = customPos ? Math.max(0, Math.min(VIRTUAL_H - height, Math.round(customPos.y - height / 2))) : Math.round((VIRTUAL_H - height) / 2);

        setSaveStatus('Saving...');
        const created = await api(`/api/slides/${slide.slideId}/elements`, 'POST', {
            elementType: type,
            content,
            posX,
            posY,
            width,
            height,
            zIndex: maxZ + 1,
            styleJson: JSON.stringify(defaultStyle)
        });
        setSaveStatus('Saved');

        slide.elements.push(created);
        state.selectedElementId = created.elementId;
        renderAll();
    }

    async function deleteSelectedElement() {
        const el = getSelectedElement();
        const slide = getActiveSlide();
        if (!el || !slide) return;

        pushUndoSnapshot(slide);
        slide.elements = slide.elements.filter(e => e.elementId !== el.elementId);
        state.selectedElementId = null;
        renderAll();

        setSaveStatus('Saving...');
        await api(`/api/elements/${el.elementId}`, 'DELETE');
        setSaveStatus('Saved');
    }

    async function deleteSlide(slideId) {
        if (!state.presentation || state.presentation.slides.length <= 1) return;
        setSaveStatus('Saving...');
        await api(`/api/slides/${slideId}`, 'DELETE');
        state.presentation.slides = state.presentation.slides.filter(s => s.slideId !== slideId);
        state.presentation.slides.forEach((s, i) => { s.slideOrder = i + 1; });

        if (state.activeSlideId === slideId) {
            state.activeSlideId = state.presentation.slides[0].slideId;
            state.selectedElementId = null;
        }
        setSaveStatus('Saved');
        renderAll();
    }

    async function uploadFile(file) {
        const fd = new FormData();
        fd.append('file', file);
        const res = await fetch('/api/media/upload', { method: 'POST', body: fd });
        if (!res.ok) throw new Error('Upload failed');
        const data = await res.json();
        return data.url;
    }

    // -------------------------------------------------------------------------
    // Drag & Drop Image/Video Files Directly onto Canvas
    // -------------------------------------------------------------------------
    elSlideStage.addEventListener('dragover', (ev) => {
        if (ev.dataTransfer?.types?.includes('Files')) {
            ev.preventDefault();
            elDropOverlay.classList.remove('hidden');
        }
    });

    elSlideStage.addEventListener('dragleave', (ev) => {
        if (!elSlideStage.contains(ev.relatedTarget)) {
            elDropOverlay.classList.add('hidden');
        }
    });

    elSlideStage.addEventListener('drop', async (ev) => {
        if (!ev.dataTransfer?.files?.length) return;
        ev.preventDefault();
        elDropOverlay.classList.add('hidden');

        const rect = elSlideCanvas.getBoundingClientRect();
        const dropPos = {
            x: (ev.clientX - rect.left) / state.canvasScale,
            y: (ev.clientY - rect.top) / state.canvasScale
        };

        for (const file of ev.dataTransfer.files) {
            const isImg = file.type.startsWith('image/');
            const isVid = file.type.startsWith('video/');
            if (!isImg && !isVid) continue;

            setSaveStatus('Uploading...');
            const url = await uploadFile(file);
            if (isImg) {
                await addElementToSlide('image', url, 360, 240, { objectFit: 'contain' }, dropPos);
            } else {
                await addElementToSlide('video', url, 420, 240, { videoPlayMode: 'click' }, dropPos);
            }
        }
    });

    // -------------------------------------------------------------------------
    // Full-Screen Presentation Mode
    // -------------------------------------------------------------------------
    function fitPresentStage() {
        const scale = Math.min(window.innerWidth / VIRTUAL_W, window.innerHeight / VIRTUAL_H);
        presentStageWrap.style.transform = `scale(${scale})`;
    }

    function renderPresentSlide() {
        const slides = state.presentation?.slides || [];
        if (slides.length === 0) return;

        const slide = slides[state.presentIndex];
        presentCanvas.innerHTML = '';
        presentCanvas.className = 'present-canvas';
        presentCanvas.style.backgroundColor = slide.backgroundColor || '#ffffff';

        // Replay slide transition cleanly
        void presentCanvas.offsetWidth;
        const trans = slide.transitionType || 'fade';
        if (trans !== 'none') {
            presentCanvas.classList.add(`slide-trans-${trans}`);
        }

        const sorted = [...slide.elements].sort((a, b) => (a.zIndex - b.zIndex) || (a.elementId - b.elementId));
        sorted.forEach(el => presentCanvas.appendChild(buildElementDom(el, false, true)));
        presentCounter.textContent = `${state.presentIndex + 1} / ${slides.length}`;
    }

    function enterPresentMode() {
        if (!state.presentation || state.presentation.slides.length === 0) return;
        const activeIdx = state.presentation.slides.findIndex(s => s.slideId === state.activeSlideId);
        state.presentIndex = activeIdx >= 0 ? activeIdx : 0;

        presentOverlay.classList.remove('hidden');
        fitPresentStage();
        renderPresentSlide();
        if (presentOverlay.requestFullscreen) {
            presentOverlay.requestFullscreen().catch(() => {});
        }
    }

    function exitPresentMode() {
        presentOverlay.classList.add('hidden');
        if (document.fullscreenElement) {
            document.exitFullscreen().catch(() => {});
        }
    }

    // -------------------------------------------------------------------------
    // Event Wiring
    // -------------------------------------------------------------------------
    elSlideCanvas.addEventListener('mousedown', () => {
        if (state.selectedElementId !== null) {
            state.selectedElementId = null;
            renderMainCanvas();
            renderRightPanel();
        }
    });

    document.getElementById('btnCloseProps').addEventListener('click', () => {
        state.selectedElementId = null;
        renderMainCanvas();
        renderRightPanel();
    });

    elTitleInput.addEventListener('change', async () => {
        if (!state.presentation) return;
        const title = elTitleInput.value.trim() || 'Untitled Presentation';
        state.presentation.title = title;
        setSaveStatus('Saving...');
        await api(`/api/presentations/${presentationId}/title`, 'PUT', { title });
        const opt = elDeckSwitcher.querySelector(`option[value="${presentationId}"]`);
        if (opt) opt.textContent = title;
        setSaveStatus('Saved');
    });

    elDeckSwitcher.addEventListener('change', () => {
        window.location.href = `/Home/Editor/${elDeckSwitcher.value}`;
    });

    document.getElementById('btnNewDeck').addEventListener('click', async () => {
        const title = prompt('New presentation title:', 'New Presentation');
        if (!title) return;
        const created = await api('/api/presentations', 'POST', { title });
        window.location.href = `/Home/Editor/${created.presentationId}`;
    });

    document.getElementById('btnAddSlide').addEventListener('click', async () => {
        setSaveStatus('Saving...');
        const slide = await api(`/api/presentations/${presentationId}/slides`, 'POST', {
            backgroundColor: '#ffffff'
        });
        slide.elements = slide.elements || [];
        state.presentation.slides.push(slide);
        state.activeSlideId = slide.slideId;
        state.selectedElementId = null;
        setSaveStatus('Saved');
        renderAll();
    });

    document.getElementById('btnAddText').addEventListener('click', () => {
        addElementToSlide('text', 'Click to edit text', 340, 90);
    });

    function openMediaModal(type) {
        state.mediaModalType = type;
        mediaModalTitle.textContent = type === 'image' ? 'Add Image' : 'Add Video';
        modalMediaUrl.value = '';
        modalMediaFile.value = '';
        modalMediaFile.accept = type === 'image' ? 'image/*' : 'video/*';
        modalVideoModeGroup.classList.toggle('hidden', type !== 'video');
        modalMediaUrl.placeholder = type === 'image'
            ? 'https://images.unsplash.com/...'
            : 'https://www.youtube.com/watch?v=... or .mp4 URL';
        mediaModal.classList.remove('hidden');
        modalMediaUrl.focus();
    }

    document.getElementById('btnAddImage').addEventListener('click', () => openMediaModal('image'));
    document.getElementById('btnAddVideo').addEventListener('click', () => openMediaModal('video'));
    document.getElementById('btnCloseMediaModal').addEventListener('click', () => mediaModal.classList.add('hidden'));
    document.getElementById('btnCancelMedia').addEventListener('click', () => mediaModal.classList.add('hidden'));

    document.getElementById('btnConfirmMedia').addEventListener('click', async () => {
        let url = modalMediaUrl.value.trim();
        if (!url && modalMediaFile.files.length > 0) {
            setSaveStatus('Uploading...');
            url = await uploadFile(modalMediaFile.files[0]);
        }
        if (!url) return;

        mediaModal.classList.add('hidden');
        if (state.mediaModalType === 'image') {
            await addElementToSlide('image', url, 360, 240);
        } else {
            await addElementToSlide('video', url, 420, 240, { videoPlayMode: modalVideoPlayMode.value });
        }
    });

    let bgUndoCaptured = false;
    elBgPicker.addEventListener('input', () => {
        const slide = getActiveSlide();
        if (!slide) return;
        if (!bgUndoCaptured) {
            pushUndoSnapshot(slide);
            bgUndoCaptured = true;
        }
        slide.backgroundColor = elBgPicker.value;
        elBgSwatch.style.background = elBgPicker.value;
        elSlideCanvas.style.backgroundColor = elBgPicker.value;
        renderThumbnails();
    });

    elBgPicker.addEventListener('change', async () => {
        bgUndoCaptured = false;
        const slide = getActiveSlide();
        if (!slide) return;
        setSaveStatus('Saving...');
        await api(`/api/slides/${slide.slideId}`, 'PUT', {
            title: slide.title,
            backgroundColor: slide.backgroundColor,
            transitionType: slide.transitionType || 'fade'
        });
        setSaveStatus('Saved');
    });

    elTransitionSelect.addEventListener('change', async () => {
        const slide = getActiveSlide();
        if (!slide) return;
        slide.transitionType = elTransitionSelect.value;
        setSaveStatus('Saving...');
        await api(`/api/slides/${slide.slideId}`, 'PUT', {
            title: slide.title,
            backgroundColor: slide.backgroundColor,
            transitionType: slide.transitionType
        });
        setSaveStatus('Saved');
    });

    btnUndo.addEventListener('click', () => applyHistory(true));
    btnRedo.addEventListener('click', () => applyHistory(false));

    // Export / Save menu
    btnExportMenu.addEventListener('click', (ev) => {
        ev.stopPropagation();
        exportMenu.classList.toggle('hidden');
    });

    document.addEventListener('click', (ev) => {
        if (!exportMenu.contains(ev.target) && ev.target !== btnExportMenu) {
            exportMenu.classList.add('hidden');
        }
    });

    document.getElementById('btnExportJson').addEventListener('click', () => {
        exportMenu.classList.add('hidden');
        window.location.href = `/api/presentations/${presentationId}/export/json`;
    });

    document.getElementById('btnImportJson').addEventListener('click', () => {
        exportMenu.classList.add('hidden');
        importJsonInput.value = '';
        importJsonInput.click();
    });

    importJsonInput.addEventListener('change', async () => {
        const file = importJsonInput.files?.[0];
        if (!file) return;
        try {
            const text = await file.text();
            const parsed = JSON.parse(text);
            setSaveStatus('Importing...');
            const res = await api('/api/presentations/import', 'POST', parsed);
            window.location.href = `/Home/Editor/${res.presentationId}`;
        } catch (err) {
            console.error(err);
            alert('Invalid presentation JSON file.');
            setSaveStatus('Saved');
        }
    });

    document.getElementById('btnExportPdf').addEventListener('click', () => {
        exportMenu.classList.add('hidden');
        window.location.href = `/api/presentations/${presentationId}/export/pdf`;
    });

    document.getElementById('btnExportPptx').addEventListener('click', () => {
        exportMenu.classList.add('hidden');
        window.location.href = `/api/presentations/${presentationId}/export/pptx`;
    });

    // Right Panel property changes
    propFontFamily.addEventListener('change', () => updateSelectedStyle({ fontFamily: propFontFamily.value }));
    propFontSize.addEventListener('change', () => updateSelectedStyle({ fontSize: Math.max(10, Number(propFontSize.value) || 24) }));
    propTextColor.addEventListener('change', () => updateSelectedStyle({ color: propTextColor.value }));

    propBoldBtn.addEventListener('click', () => {
        const el = getSelectedElement();
        if (!el) return;
        const st = parseStyle(el);
        updateSelectedStyle({ fontWeight: st.fontWeight === '700' ? '400' : '700' });
    });

    propItalicBtn.addEventListener('click', () => {
        const el = getSelectedElement();
        if (!el) return;
        const st = parseStyle(el);
        updateSelectedStyle({ fontStyle: st.fontStyle === 'italic' ? 'normal' : 'italic' });
    });

    document.querySelectorAll('.align-btn').forEach(btn => {
        btn.addEventListener('click', () => updateSelectedStyle({ textAlign: btn.dataset.align }));
    });

    propBoxBg.addEventListener('change', () => updateSelectedStyle({ backgroundColor: propBoxBg.value }));
    document.getElementById('btnTransparentBg').addEventListener('click', () => updateSelectedStyle({ backgroundColor: 'transparent' }));

    propMediaUrl.addEventListener('change', async () => {
        const el = getSelectedElement();
        const slide = getActiveSlide();
        if (!el || !slide) return;
        pushUndoSnapshot(slide);
        el.content = propMediaUrl.value.trim();
        renderMainCanvas();
        renderThumbnails();
        await persistElement(el);
    });

    propMediaUpload.addEventListener('change', async () => {
        const el = getSelectedElement();
        const slide = getActiveSlide();
        if (!el || !slide || propMediaUpload.files.length === 0) return;
        setSaveStatus('Uploading...');
        const url = await uploadFile(propMediaUpload.files[0]);
        pushUndoSnapshot(slide);
        el.content = url;
        propMediaUrl.value = url;
        renderMainCanvas();
        renderThumbnails();
        await persistElement(el);
    });

    propObjectFit.addEventListener('change', () => updateSelectedStyle({ objectFit: propObjectFit.value }));
    propVideoPlayMode.addEventListener('change', () => updateSelectedStyle({ videoPlayMode: propVideoPlayMode.value }));
    propRotation.addEventListener('change', () => updateSelectedStyle({ rotation: Number(propRotation.value) || 0 }));
    propRadius.addEventListener('change', () => updateSelectedStyle({ borderRadius: Math.max(0, Number(propRadius.value) || 0) }));
    propOpacity.addEventListener('change', () => updateSelectedStyle({ opacity: Number(propOpacity.value) || 1 }));
    propShadow.addEventListener('change', () => updateSelectedStyle({ shadow: propShadow.value }));
    propAnimation.addEventListener('change', () => updateSelectedStyle({ animation: propAnimation.value }));

    document.getElementById('btnBringFront').addEventListener('click', async () => {
        const el = getSelectedElement();
        const slide = getActiveSlide();
        if (!el || !slide) return;
        pushUndoSnapshot(slide);
        el.zIndex = (el.zIndex || 1) + 1;
        renderMainCanvas();
        renderThumbnails();
        await persistElement(el);
    });

    document.getElementById('btnSendBack').addEventListener('click', async () => {
        const el = getSelectedElement();
        const slide = getActiveSlide();
        if (!el || !slide) return;
        pushUndoSnapshot(slide);
        el.zIndex = Math.max(1, (el.zIndex || 1) - 1);
        renderMainCanvas();
        renderThumbnails();
        await persistElement(el);
    });

    document.getElementById('btnDeleteElement').addEventListener('click', deleteSelectedElement);

    // Present mode bindings
    document.getElementById('btnPresent').addEventListener('click', enterPresentMode);
    document.getElementById('btnExitPresent').addEventListener('click', exitPresentMode);
    document.getElementById('btnPresentPrev').addEventListener('click', () => {
        if (state.presentIndex > 0) {
            state.presentIndex -= 1;
            renderPresentSlide();
        }
    });
    document.getElementById('btnPresentNext').addEventListener('click', () => {
        const total = state.presentation?.slides.length || 0;
        if (state.presentIndex < total - 1) {
            state.presentIndex += 1;
            renderPresentSlide();
        }
    });

    // Global keyboard shortcuts
    window.addEventListener('keydown', (ev) => {
        if (!presentOverlay.classList.contains('hidden')) {
            if (ev.key === 'Escape') exitPresentMode();
            else if (ev.key === 'ArrowRight' || ev.key === ' ') {
                ev.preventDefault();
                document.getElementById('btnPresentNext').click();
            } else if (ev.key === 'ArrowLeft') {
                ev.preventDefault();
                document.getElementById('btnPresentPrev').click();
            }
            return;
        }

        const activeTag = document.activeElement?.tagName;
        const isEditingText = document.activeElement?.getAttribute('contenteditable') === 'true'
            || activeTag === 'INPUT' || activeTag === 'TEXTAREA' || activeTag === 'SELECT';
        if (isEditingText) return;

        if ((ev.ctrlKey || ev.metaKey) && ev.key.toLowerCase() === 'z') {
            ev.preventDefault();
            if (ev.shiftKey) applyHistory(false);
            else applyHistory(true);
        } else if ((ev.ctrlKey || ev.metaKey) && ev.key.toLowerCase() === 'y') {
            ev.preventDefault();
            applyHistory(false);
        } else if (ev.key === 'Delete' || ev.key === 'Backspace') {
            if (state.selectedElementId) {
                ev.preventDefault();
                deleteSelectedElement();
            }
        }
    });

    // Resize observer
    const ro = new ResizeObserver(() => {
        fitMainCanvas();
        if (!presentOverlay.classList.contains('hidden')) fitPresentStage();
    });
    ro.observe(elCanvasViewport);
    window.addEventListener('resize', () => {
        fitMainCanvas();
        if (!presentOverlay.classList.contains('hidden')) fitPresentStage();
    });

    // Initial load
    async function init() {
        fitMainCanvas();
        const data = await api(`/api/presentations/${presentationId}`);
        state.presentation = data;
        state.activeSlideId = data.slides.length > 0 ? data.slides[0].slideId : null;
        renderAll();
    }

    init().catch(err => {
        console.error(err);
        setSaveStatus('Error loading');
    });
})();
