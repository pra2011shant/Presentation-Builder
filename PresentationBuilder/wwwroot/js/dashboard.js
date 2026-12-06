(() => {
    const { VIRTUAL_W, api, createElementNode, createDeckAndRedirect, importDeckFile } = window.SlideCore;

    function renderCardPreviews() {
        document.querySelectorAll('.deck-preview-stage').forEach(stage => {
            const canvas = stage.querySelector('.deck-preview-canvas');
            if (!canvas) return;

            canvas.style.transform = `scale(${stage.clientWidth / VIRTUAL_W})`;
            if (canvas.dataset.rendered === '1') return;
            canvas.dataset.rendered = '1';

            let elements = [];
            try {
                elements = JSON.parse(stage.dataset.previewElements || '[]');
            } catch {
                elements = [];
            }

            elements.forEach(el => {
                const { wrap } = createElementNode(el, { previewOnly: true });
                canvas.appendChild(wrap);
            });
        });
    }

    document.getElementById('dashSearchInput')?.addEventListener('input', (ev) => {
        const q = ev.target.value.trim().toLowerCase();
        document.querySelectorAll('.deck-card').forEach(card => {
            card.classList.toggle('hidden', q.length > 0 && !(card.dataset.title || '').includes(q));
        });
    });

    document.getElementById('dashNewDeckBtn')?.addEventListener('click', () => {
        createDeckAndRedirect().catch(console.error);
    });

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
                await importDeckFile(file);
            } catch {
                alert('Invalid JSON presentation file.');
            }
        });
    }

    document.querySelectorAll('[data-delete-id]').forEach(btn => {
        btn.addEventListener('click', async () => {
            if (!confirm('Delete this presentation permanently?')) return;
            await api(`/api/presentations/${btn.dataset.deleteId}`, 'DELETE');
            window.location.reload();
        });
    });

    window.addEventListener('resize', renderCardPreviews);
    renderCardPreviews();
})();
