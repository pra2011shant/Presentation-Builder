(() => {
    const {
        VIRTUAL_W,
        VIRTUAL_H,
        api,
        parseStyle,
        applySlideTransition,
        createElementNode,
        createDeckAndRedirect,
        importDeckFile
    } = window.SlideCore;
    const SNAP_THRESHOLD = 6;

    const appShell = document.getElementById('appShell');
    const presentationId = Number(appShell.dataset.presentationId || 1);
    const defaultTextContent = appShell.dataset.defaultText || 'Click to edit text';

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
    const importJsonInput = document.getElementById('importJsonInput');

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

    const mediaModalEl = document.getElementById('mediaModal');
    const mediaModalInstance = new bootstrap.Modal(mediaModalEl);
    const mediaModalTitle = document.getElementById('mediaModalTitle');
    const modalMediaUrl = document.getElementById('modalMediaUrl');
    const modalMediaFile = document.getElementById('modalMediaFile');
    const modalVideoModeGroup = document.getElementById('modalVideoModeGroup');
    const modalVideoPlayMode = document.getElementById('modalVideoPlayMode');

    const presentOverlay = document.getElementById('presentOverlay');
    const presentStageWrap = document.getElementById('presentStageWrap');
    const presentCanvas = document.getElementById('presentCanvas');
    const presentCounter = document.getElementById('presentCounter');

    const RESIZE_CURSORS = {
        nw: 'top:-5px;left:-5px;cursor:nwse-resize;',
        n: 'top:-5px;left:calc(50% - 5px);cursor:ns-resize;',
        ne: 'top:-5px;right:-5px;cursor:nesw-resize;',
        e: 'top:calc(50% - 5px);right:-5px;cursor:ew-resize;',
        se: 'bottom:-5px;right:-5px;cursor:nwse-resize;',
        s: 'bottom:-5px;left:calc(50% - 5px);cursor:ns-resize;',
        sw: 'bottom:-5px;left:-5px;cursor:nesw-resize;',
        w: 'top:calc(50% - 5px);left:-5px;cursor:ew-resize;'
    };

    function setSaveStatus(text) {
        elSaveStatus.textContent = text;
    }

    function getActiveSlide() {
        return state.presentation?.slides.find(s => s.slideId === state.activeSlideId) || null;
    }

    function getSelectedElement() {
        const slide = getActiveSlide();
        if (!slide || !state.selectedElementId) return null;
        return slide.elements.find(e => e.elementId === state.selectedElementId) || null;
    }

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
        slide.elements = await api(`/api/slides/${slide.slideId}/snapshot`, 'PUT', nextSnap);
        setSaveStatus('Saved');
        renderAll();
    }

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

    function clearSmartGuides() {
        elGuidesLayer.innerHTML = '';
    }

    function renderSmartGuides(vGuides, hGuides) {
        elGuidesLayer.innerHTML = '';
        const scale = state.canvasScale;

        vGuides.forEach(g => {
            const line = document.createElement('div');
            line.className = `position-absolute top-0 bottom-0 ${g.isCenter ? 'bg-danger' : 'bg-primary'}`;
            line.style.width = '1px';
            line.style.left = `${g.pos * scale}px`;
            elGuidesLayer.appendChild(line);
        });

        hGuides.forEach(g => {
            const line = document.createElement('div');
            line.className = `position-absolute start-0 end-0 ${g.isCenter ? 'bg-danger' : 'bg-primary'}`;
            line.style.height = '1px';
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

        slide?.elements.forEach(other => {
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

        let snappedX = rawX;
        let snappedY = rawY;
        const activeV = [];
        const activeH = [];

        let bestDx = SNAP_THRESHOLD + 1;
        let bestXTarget = null;
        let bestXOffset = 0;
        [{ offset: 0, val: rawX }, { offset: w / 2, val: rawX + w / 2 }, { offset: w, val: rawX + w }].forEach(pt => {
            vTargets.forEach(t => {
                const diff = Math.abs(pt.val - t.pos);
                if (diff < bestDx) { bestDx = diff; bestXTarget = t; bestXOffset = pt.offset; }
            });
        });
        if (bestXTarget) { snappedX = bestXTarget.pos - bestXOffset; activeV.push(bestXTarget); }

        let bestDy = SNAP_THRESHOLD + 1;
        let bestYTarget = null;
        let bestYOffset = 0;
        [{ offset: 0, val: rawY }, { offset: h / 2, val: rawY + h / 2 }, { offset: h, val: rawY + h }].forEach(pt => {
            hTargets.forEach(t => {
                const diff = Math.abs(pt.val - t.pos);
                if (diff < bestDy) { bestDy = diff; bestYTarget = t; bestYOffset = pt.offset; }
            });
        });
        if (bestYTarget) { snappedY = bestYTarget.pos - bestYOffset; activeH.push(bestYTarget); }

        return { x: Math.round(snappedX), y: Math.round(snappedY), vGuides: activeV, hGuides: activeH };
    }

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

    function activateTextEdit(txt) {
        if (txt.contentEditable === 'true') return;
        txt.contentEditable = 'true';
        txt.style.cursor = 'text';
        txt.style.userSelect = 'text';
        txt.focus();
        const range = document.createRange();
        range.selectNodeContents(txt);
        range.collapse(false);
        const sel = window.getSelection();
        sel.removeAllRanges();
        sel.addRange(range);
    }

    function buildElementDom(el, interactive, isPresentMode = false) {
        const { wrap } = createElementNode(el, { interactive, isPresentMode });

        if (interactive) {
            const isSelected = el.elementId === state.selectedElementId;
            if (isSelected) {
                wrap.classList.add('border', 'border-2', 'border-primary');
            }

            if (el.elementType === 'text') {
                const txt = wrap.querySelector('.w-100.h-100.p-2');
                if (txt) {
                    wrap.addEventListener('dblclick', (ev) => {
                        ev.stopPropagation();
                        activateTextEdit(txt);
                    });
                    txt.addEventListener('blur', async () => {
                        if (txt.contentEditable !== 'true') return;
                        txt.contentEditable = 'false';
                        txt.style.cursor = 'move';
                        const newText = txt.innerText;
                        if (newText !== el.content) {
                            pushUndoSnapshot(getActiveSlide());
                            el.content = newText;
                            await persistElement(el);
                            renderThumbnails();
                        }
                    });
                }
            }

            wrap.dataset.elementId = String(el.elementId);
            bindElementDrag(wrap, el);

            if (isSelected) {
                Object.entries(RESIZE_CURSORS).forEach(([dir, posStyle]) => {
                    const h = document.createElement('div');
                    h.className = 'position-absolute bg-white border border-2 border-primary rounded-1 resize-handle';
                    h.style.cssText = `width:10px;height:10px;z-index:10;${posStyle}`;
                    bindElementResize(h, el, dir);
                    wrap.appendChild(h);
                });

                const flipBottom = el.posY < 32;
                const stem = document.createElement('div');
                stem.className = 'position-absolute bg-primary';
                stem.style.cssText = `left:calc(50% - 1px);width:2px;height:20px;pointer-events:none;${flipBottom ? 'bottom:-20px;' : 'top:-20px;'}`;

                const rotHandle = document.createElement('div');
                rotHandle.className = 'position-absolute bg-white border border-2 border-primary rounded-circle shadow-sm rotate-handle';
                rotHandle.style.cssText = `left:calc(50% - 8px);width:16px;height:16px;cursor:grab;z-index:12;${flipBottom ? 'bottom:-30px;' : 'top:-30px;'}`;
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
            const isActive = slide.slideId === state.activeSlideId;
            const item = document.createElement('div');
            item.className = `d-flex align-items-start gap-2 p-1 rounded-2 position-relative ${isActive ? 'bg-primary bg-opacity-10' : ''}`;
            item.style.cursor = 'grab';
            item.draggable = true;
            item.dataset.slideId = String(slide.slideId);

            const num = document.createElement('span');
            num.className = `small fw-bold ${isActive ? 'text-primary' : 'text-muted'}`;
            num.style.width = '18px';
            num.textContent = String(index + 1);

            const frame = document.createElement('div');
            frame.className = `position-relative rounded-2 overflow-hidden shadow-sm border ${isActive ? 'border-2 border-primary' : 'border-secondary border-opacity-25'}`;
            frame.style.width = '168px';
            frame.style.height = '94.5px';
            frame.style.flexShrink = '0';
            frame.style.backgroundColor = slide.backgroundColor || '#ffffff';

            const mini = document.createElement('div');
            mini.style.cssText = `width:960px;height:540px;transform:scale(0.175);transform-origin:top left;position:relative;pointer-events:none;background-color:${slide.backgroundColor || '#ffffff'}`;
            slide.elements.forEach(el => mini.appendChild(buildElementDom(el, false, false)));
            frame.appendChild(mini);

            item.appendChild(num);
            item.appendChild(frame);

            if (state.presentation.slides.length > 1) {
                const delBtn = document.createElement('button');
                delBtn.type = 'button';
                delBtn.className = 'btn btn-danger btn-sm rounded-circle position-absolute top-0 end-0 m-1 p-0 d-flex align-items-center justify-content-center';
                delBtn.style.cssText = 'width:18px;height:18px;font-size:12px;line-height:1;';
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
                item.classList.add('opacity-50');
                ev.dataTransfer.effectAllowed = 'move';
                ev.dataTransfer.setData('text/plain', String(slide.slideId));
            });

            item.addEventListener('dragend', () => {
                item.classList.remove('opacity-50');
                document.querySelectorAll('#thumbnailsList .border-top').forEach(n => n.classList.remove('border-top', 'border-primary', 'border-2'));
            });

            item.addEventListener('dragover', (ev) => {
                ev.preventDefault();
                item.classList.add('border-top', 'border-primary', 'border-2');
            });

            item.addEventListener('dragleave', () => {
                item.classList.remove('border-top', 'border-primary', 'border-2');
            });

            item.addEventListener('drop', async (ev) => {
                ev.preventDefault();
                item.classList.remove('border-top', 'border-primary', 'border-2');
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
            elRightPanel.classList.add('d-none');
            elRightPanel.classList.remove('d-flex');
            return;
        }

        elRightPanel.classList.remove('d-none');
        elRightPanel.classList.add('d-flex');
        const style = parseStyle(el);

        if (el.elementType === 'text') {
            propPanelTitle.textContent = 'Text Properties';
            textPropsGroup.classList.remove('d-none');
            mediaPropsGroup.classList.add('d-none');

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
            textPropsGroup.classList.add('d-none');
            mediaPropsGroup.classList.remove('d-none');
            imageFitGroup.classList.toggle('d-none', el.elementType !== 'image');
            videoPlayGroup.classList.toggle('d-none', el.elementType !== 'video');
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

    function bindElementDrag(domEl, el) {
        domEl.addEventListener('mousedown', (ev) => {
            if (ev.target.classList.contains('resize-handle') || ev.target.classList.contains('rotate-handle')) return;
            if (domEl.querySelector('[contenteditable="true"]')) return;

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
                    }
                }
            };

            const onUp = async () => {
                window.removeEventListener('mousemove', onMove);
                window.removeEventListener('mouseup', onUp);
                clearSmartGuides();
                if (moved) {
                    await persistElement(el);
                    renderMainCanvas();
                    renderThumbnails();
                } else if (el.elementType === 'text' && wasAlreadySelected) {
                    const liveNode = elSlideCanvas.querySelector(`[data-element-id="${el.elementId}"]`);
                    const txt = liveNode?.querySelector('.w-100.h-100.p-2');
                    if (txt) activateTextEdit(txt);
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
            pushUndoSnapshot(getActiveSlide());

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
                if (dir.includes('w')) { const nw = Math.max(minSize, orig.w - dx); x = orig.x + (orig.w - nw); w = nw; }
                if (dir.includes('n')) { const nh = Math.max(minSize, orig.h - dy); y = orig.y + (orig.h - nh); h = nh; }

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
            pushUndoSnapshot(getActiveSlide());

            const stageRect = elSlideCanvas.getBoundingClientRect();
            const centerX = stageRect.left + (el.posX + el.width / 2) * state.canvasScale;
            const centerY = stageRect.top + (el.posY + el.height / 2) * state.canvasScale;
            const style = parseStyle(el);

            const onMove = (moveEv) => {
                const rad = Math.atan2(moveEv.clientY - centerY, moveEv.clientX - centerX);
                let deg = Math.round((rad * 180) / Math.PI + 90);
                if (deg > 180) deg -= 360;

                for (const snap of [0, 90, -90, 180, -180]) {
                    if (Math.abs(deg - snap) <= 4) { deg = snap === -180 ? 180 : snap; break; }
                }

                style.rotation = deg;
                el.styleJson = JSON.stringify(style);
                propRotation.value = String(deg);

                const liveNode = elSlideCanvas.querySelector(`[data-element-id="${el.elementId}"]`);
                if (liveNode) liveNode.style.transform = deg ? `rotate(${deg}deg)` : '';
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

    async function updateSelectedStyle(patch) {
        const el = getSelectedElement();
        const slide = getActiveSlide();
        if (!el || !slide) return;

        pushUndoSnapshot(slide);
        el.styleJson = JSON.stringify({ ...parseStyle(el), ...patch });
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
        const defaultStyle = { ...window.SlideCore.DEFAULT_STYLE, fontSize: 28, fontWeight: '600', animation: 'fadeIn', ...extraStyle };

        const posX = customPos ? Math.max(0, Math.min(VIRTUAL_W - width, Math.round(customPos.x - width / 2))) : Math.round((VIRTUAL_W - width) / 2);
        const posY = customPos ? Math.max(0, Math.min(VIRTUAL_H - height, Math.round(customPos.y - height / 2))) : Math.round((VIRTUAL_H - height) / 2);

        setSaveStatus('Saving...');
        const created = await api(`/api/slides/${slide.slideId}/elements`, 'POST', {
            elementType: type, content, posX, posY, width, height, zIndex: maxZ + 1, styleJson: JSON.stringify(defaultStyle)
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
        return (await res.json()).url;
    }

    // Drag & Drop Files onto Canvas
    elSlideStage.addEventListener('dragover', (ev) => {
        if (ev.dataTransfer?.types?.includes('Files')) {
            ev.preventDefault();
            elDropOverlay.classList.remove('d-none');
            elDropOverlay.classList.add('d-flex');
        }
    });

    elSlideStage.addEventListener('dragleave', (ev) => {
        if (!elSlideStage.contains(ev.relatedTarget)) {
            elDropOverlay.classList.add('d-none');
            elDropOverlay.classList.remove('d-flex');
        }
    });

    elSlideStage.addEventListener('drop', async (ev) => {
        if (!ev.dataTransfer?.files?.length) return;
        ev.preventDefault();
        elDropOverlay.classList.add('d-none');
        elDropOverlay.classList.remove('d-flex');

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
            if (isImg) await addElementToSlide('image', url, 360, 240, { objectFit: 'contain' }, dropPos);
            else await addElementToSlide('video', url, 420, 240, { videoPlayMode: 'click' }, dropPos);
        }
    });

    function fitPresentStage() {
        const scale = Math.min(window.innerWidth / VIRTUAL_W, window.innerHeight / VIRTUAL_H);
        presentStageWrap.style.transform = `scale(${scale})`;
    }

    function renderPresentSlide() {
        const slides = state.presentation?.slides || [];
        if (slides.length === 0) return;

        const slide = slides[state.presentIndex];
        presentCanvas.innerHTML = '';
        presentCanvas.style.backgroundColor = slide.backgroundColor || '#ffffff';

        const sorted = [...slide.elements].sort((a, b) => (a.zIndex - b.zIndex) || (a.elementId - b.elementId));
        sorted.forEach(el => presentCanvas.appendChild(buildElementDom(el, false, true)));
        applySlideTransition(presentCanvas, slide.transitionType || 'fade');
        presentCounter.textContent = `${state.presentIndex + 1} / ${slides.length}`;
    }

    function enterPresentMode() {
        if (!state.presentation || state.presentation.slides.length === 0) return;
        const activeIdx = state.presentation.slides.findIndex(s => s.slideId === state.activeSlideId);
        state.presentIndex = activeIdx >= 0 ? activeIdx : 0;

        presentOverlay.classList.remove('d-none');
        presentOverlay.classList.add('d-flex');
        fitPresentStage();
        renderPresentSlide();
        presentOverlay.requestFullscreen?.().catch(() => {});
    }

    function exitPresentMode() {
        presentOverlay.classList.add('d-none');
        presentOverlay.classList.remove('d-flex');
        if (document.fullscreenElement) document.exitFullscreen?.().catch(() => {});
    }

    // Event Wiring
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

    document.getElementById('btnNewDeck').addEventListener('click', () => {
        createDeckAndRedirect().catch(console.error);
    });

    document.getElementById('btnAddSlide').addEventListener('click', async () => {
        setSaveStatus('Saving...');
        const slide = await api(`/api/presentations/${presentationId}/slides`, 'POST', { backgroundColor: '#ffffff' });
        slide.elements = slide.elements || [];
        state.presentation.slides.push(slide);
        state.activeSlideId = slide.slideId;
        state.selectedElementId = null;
        setSaveStatus('Saved');
        renderAll();
    });

    document.getElementById('btnAddText').addEventListener('click', () => {
        addElementToSlide('text', defaultTextContent, 340, 90);
    });

    function openMediaModal(type) {
        state.mediaModalType = type;
        mediaModalTitle.textContent = type === 'image' ? 'Add Image' : 'Add Video';
        modalMediaUrl.value = '';
        modalMediaFile.value = '';
        modalMediaFile.accept = type === 'image' ? 'image/*' : 'video/*';
        modalVideoModeGroup.classList.toggle('d-none', type !== 'video');
        modalMediaUrl.placeholder = type === 'image' ? 'https://images.unsplash.com/...' : 'https://www.youtube.com/watch?v=... or .mp4 URL';
        mediaModalInstance.show();
    }

    document.getElementById('btnAddImage').addEventListener('click', () => openMediaModal('image'));
    document.getElementById('btnAddVideo').addEventListener('click', () => openMediaModal('video'));

    document.getElementById('btnConfirmMedia').addEventListener('click', async () => {
        let url = modalMediaUrl.value.trim();
        if (!url && modalMediaFile.files.length > 0) {
            setSaveStatus('Uploading...');
            url = await uploadFile(modalMediaFile.files[0]);
        }
        if (!url) return;

        mediaModalInstance.hide();
        if (state.mediaModalType === 'image') await addElementToSlide('image', url, 360, 240);
        else await addElementToSlide('video', url, 420, 240, { videoPlayMode: modalVideoPlayMode.value });
    });

    let bgUndoCaptured = false;
    elBgPicker.addEventListener('input', () => {
        const slide = getActiveSlide();
        if (!slide) return;
        if (!bgUndoCaptured) { pushUndoSnapshot(slide); bgUndoCaptured = true; }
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
            title: slide.title, backgroundColor: slide.backgroundColor, transitionType: slide.transitionType || 'fade'
        });
        setSaveStatus('Saved');
    });

    elTransitionSelect.addEventListener('change', async () => {
        const slide = getActiveSlide();
        if (!slide) return;
        slide.transitionType = elTransitionSelect.value;
        setSaveStatus('Saving...');
        await api(`/api/slides/${slide.slideId}`, 'PUT', {
            title: slide.title, backgroundColor: slide.backgroundColor, transitionType: slide.transitionType
        });
        setSaveStatus('Saved');
    });

    btnUndo.addEventListener('click', () => applyHistory(true));
    btnRedo.addEventListener('click', () => applyHistory(false));

    document.getElementById('btnExportJson').addEventListener('click', () => {
        window.location.href = `/api/presentations/${presentationId}/export/json`;
    });

    document.getElementById('btnImportJson').addEventListener('click', () => {
        importJsonInput.value = '';
        importJsonInput.click();
    });

    importJsonInput.addEventListener('change', async () => {
        const file = importJsonInput.files?.[0];
        if (!file) return;
        try {
            setSaveStatus('Importing...');
            await importDeckFile(file);
        } catch (err) {
            console.error(err);
            alert('Invalid presentation JSON file.');
            setSaveStatus('Saved');
        }
    });

    document.getElementById('btnExportPdf').addEventListener('click', () => {
        window.location.href = `/api/presentations/${presentationId}/export/pdf`;
    });

    document.getElementById('btnExportPptx').addEventListener('click', () => {
        window.location.href = `/api/presentations/${presentationId}/export/pptx`;
    });

    // Right Panel
    propFontFamily.addEventListener('change', () => updateSelectedStyle({ fontFamily: propFontFamily.value }));
    propFontSize.addEventListener('change', () => updateSelectedStyle({ fontSize: Math.max(10, Number(propFontSize.value) || 24) }));
    propTextColor.addEventListener('change', () => updateSelectedStyle({ color: propTextColor.value }));

    propBoldBtn.addEventListener('click', () => {
        const el = getSelectedElement();
        if (el) updateSelectedStyle({ fontWeight: parseStyle(el).fontWeight === '700' ? '400' : '700' });
    });

    propItalicBtn.addEventListener('click', () => {
        const el = getSelectedElement();
        if (el) updateSelectedStyle({ fontStyle: parseStyle(el).fontStyle === 'italic' ? 'normal' : 'italic' });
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

    document.getElementById('btnPresent').addEventListener('click', enterPresentMode);
    document.getElementById('btnExitPresent').addEventListener('click', exitPresentMode);
    document.getElementById('btnPresentPrev').addEventListener('click', () => {
        if (state.presentIndex > 0) { state.presentIndex -= 1; renderPresentSlide(); }
    });
    document.getElementById('btnPresentNext').addEventListener('click', () => {
        const total = state.presentation?.slides.length || 0;
        if (state.presentIndex < total - 1) { state.presentIndex += 1; renderPresentSlide(); }
    });

    window.addEventListener('keydown', (ev) => {
        if (!presentOverlay.classList.contains('d-none')) {
            if (ev.key === 'Escape') exitPresentMode();
            else if (ev.key === 'ArrowRight' || ev.key === ' ') { ev.preventDefault(); document.getElementById('btnPresentNext').click(); }
            else if (ev.key === 'ArrowLeft') { ev.preventDefault(); document.getElementById('btnPresentPrev').click(); }
            return;
        }

        const activeTag = document.activeElement?.tagName;
        if (document.activeElement?.getAttribute('contenteditable') === 'true' || activeTag === 'INPUT' || activeTag === 'TEXTAREA' || activeTag === 'SELECT') return;

        if ((ev.ctrlKey || ev.metaKey) && ev.key.toLowerCase() === 'z') {
            ev.preventDefault();
            if (ev.shiftKey) applyHistory(false);
            else applyHistory(true);
        } else if ((ev.ctrlKey || ev.metaKey) && ev.key.toLowerCase() === 'y') {
            ev.preventDefault();
            applyHistory(false);
        } else if ((ev.key === 'Delete' || ev.key === 'Backspace') && state.selectedElementId) {
            ev.preventDefault();
            deleteSelectedElement();
        }
    });

    new ResizeObserver(() => {
        fitMainCanvas();
        if (!presentOverlay.classList.contains('d-none')) fitPresentStage();
    }).observe(elCanvasViewport);

    window.addEventListener('resize', () => {
        fitMainCanvas();
        if (!presentOverlay.classList.contains('d-none')) fitPresentStage();
    });

    (async () => {
        fitMainCanvas();
        state.presentation = await api(`/api/presentations/${presentationId}`);
        state.activeSlideId = state.presentation.slides.length > 0 ? state.presentation.slides[0].slideId : null;
        renderAll();
    })().catch(err => {
        console.error(err);
        setSaveStatus('Error loading');
    });
})();
