(() => {
    const VIRTUAL_W = 960;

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
            rotation: 0,
            objectFit: 'cover'
        };
        try {
            return { ...defaults, ...(el.styleJson ? JSON.parse(el.styleJson) : {}) };
        } catch {
            return defaults;
        }
    }

    function renderCardPreviews() {
        document.querySelectorAll('.deck-preview-stage').forEach(stage => {
            const canvas = stage.querySelector('.deck-preview-canvas');
            if (!canvas) return;

            const scale = stage.clientWidth / VIRTUAL_W;
            canvas.style.transform = `scale(${scale})`;

            if (canvas.dataset.rendered === '1') return;
            canvas.dataset.rendered = '1';

            let elements = [];
            try {
                elements = JSON.parse(stage.dataset.previewElements || '[]');
            } catch {
                elements = [];
            }

            elements.forEach(el => {
                const st = parseStyle(el);
                const wrap = document.createElement('div');
                wrap.style.position = 'absolute';
                wrap.style.left = `${el.posX}px`;
                wrap.style.top = `${el.posY}px`;
                wrap.style.width = `${el.width}px`;
                wrap.style.height = `${el.height}px`;
                wrap.style.zIndex = String(el.zIndex || 1);
                wrap.style.opacity = String(st.opacity ?? 1);
                wrap.style.borderRadius = `${st.borderRadius || 0}px`;
                wrap.style.backgroundColor = st.backgroundColor || 'transparent';
                if (st.rotation) wrap.style.transform = `rotate(${st.rotation}deg)`;

                if (el.elementType === 'text') {
                    const txt = document.createElement('div');
                    txt.className = 'el-text-content';
                    txt.textContent = el.content || '';
                    txt.style.fontFamily = st.fontFamily;
                    txt.style.fontSize = `${st.fontSize}px`;
                    txt.style.fontWeight = st.fontWeight;
                    txt.style.fontStyle = st.fontStyle;
                    txt.style.textAlign = st.textAlign;
                    txt.style.color = st.color;
                    wrap.appendChild(txt);
                } else if (el.elementType === 'image') {
                    const img = document.createElement('img');
                    img.className = 'el-image-content';
                    img.src = el.content || '';
                    img.style.objectFit = st.objectFit || 'cover';
                    wrap.appendChild(img);
                } else if (el.elementType === 'video') {
                    wrap.style.background = '#0f172a';
                    wrap.style.color = '#f8fafc';
                    wrap.style.display = 'grid';
                    wrap.style.placeItems = 'center';
                    wrap.style.fontSize = '22px';
                    wrap.textContent = 'Video';
                }

                canvas.appendChild(wrap);
            });
        });
    }

    // Search filter
    const searchInput = document.getElementById('dashSearchInput');
    if (searchInput) {
        searchInput.addEventListener('input', () => {
            const q = searchInput.value.trim().toLowerCase();
            document.querySelectorAll('.deck-card').forEach(card => {
                const title = card.dataset.title || '';
                card.classList.toggle('hidden', q.length > 0 && !title.includes(q));
            });
        });
    }

    // New Presentation
    const newBtn = document.getElementById('dashNewDeckBtn');
    if (newBtn) {
        newBtn.addEventListener('click', async () => {
            const title = prompt('Enter presentation title:', 'New Presentation');
            if (!title) return;
            const res = await fetch('/api/presentations', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ title })
            });
            if (!res.ok) return;
            const created = await res.json();
            window.location.href = `/Home/Editor/${created.presentationId}`;
        });
    }

    // Import JSON
    const importBtn = document.getElementById('dashImportBtn');
    const importInput = document.getElementById('dashImportInput');
    if (importBtn && importInput) {
        importBtn.addEventListener('click', () => {
            importInput.value = '';
            importInput.click();
        });
        importInput.addEventListener('change', async () => {
            const file = importInput.files?.[0];
            if (!file) return;
            try {
                const parsed = JSON.parse(await file.text());
                const res = await fetch('/api/presentations/import', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify(parsed)
                });
                if (!res.ok) throw new Error('Import failed');
                const data = await res.json();
                window.location.href = `/Home/Editor/${data.presentationId}`;
            } catch {
                alert('Invalid JSON presentation file.');
            }
        });
    }

    // Delete deck
    document.querySelectorAll('[data-delete-id]').forEach(btn => {
        btn.addEventListener('click', async () => {
            const id = btn.dataset.deleteId;
            if (!confirm('Delete this presentation permanently?')) return;
            const res = await fetch(`/api/presentations/${id}`, { method: 'DELETE' });
            if (res.ok) {
                window.location.reload();
            }
        });
    });

    window.addEventListener('resize', renderCardPreviews);
    renderCardPreviews();
})();
