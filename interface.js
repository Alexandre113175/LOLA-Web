(() => {
    'use strict';
    document.addEventListener('DOMContentLoaded', () => {
        const $ = id => document.getElementById(id), app = window.LolaApp, panel = $('settings-panel'), workspace = $('workspace'), overlay = $('settings-overlay'), main = $('main-content'), mobile = matchMedia('(max-width:950px)');
        if (!app?.ready || !panel || !workspace || !overlay || !main) return;
        let mode = 'standard', previousFocus = null;
        function setMode(next) {
            if (mobile.matches && next === 'reduced')
                next = 'standard';
            if (next === 'expanded' && mode !== 'expanded')
                previousFocus = document.activeElement;
            const was = mode;
            mode = next;
            workspace.dataset.mode = mode;
            panel.hidden = mobile.matches && mode !== 'expanded';
            overlay.hidden = mode !== 'expanded';
            document.body.classList.toggle('settings-open', mode === 'expanded');
            main.inert = mode === 'expanded';
            panel.setAttribute('role', mode === 'expanded' ? 'dialog' : 'complementary');
            if (mode === 'expanded')
                panel.setAttribute('aria-modal', 'true');
            else
                panel.removeAttribute('aria-modal');
            $('restore-settings').hidden = mode !== 'reduced';
            $('expand-settings').setAttribute('aria-expanded', String(mode === 'expanded'));
            if (mode === 'expanded')
                $('close-settings').focus();
            else if (was === 'expanded')
                previousFocus?.focus();
            requestAnimationFrame(() => window.dispatchEvent(new Event('resize')));
        }
        const actions = { 'reduce-settings': () => setMode('reduced'), 'restore-settings': () => setMode('standard'), 'expand-settings': () => setMode(mode === 'expanded' ? 'standard' : 'expanded'), 'open-settings': () => setMode('expanded'), 'start-project': () => setMode('expanded'), 'close-settings': () => setMode('standard'), 'settings-overlay': () => setMode('standard') };
        document.addEventListener('click', e => {
            const b = e.target.closest('button,[id="settings-overlay"]');
            if (!b)
                return;
            if (actions[b.id]) {
                e.preventDefault();
                e.stopImmediatePropagation();
                actions[b.id]();
                return;
            }
            if (b.dataset.scroll) {
                e.preventDefault();
                const target = $(b.dataset.scroll);
                if (target) {
                    target.scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion:reduce)').matches ? 'auto' : 'smooth', block: 'start' });
                }
            }
        }, true);
        document.addEventListener('keydown', e => {
            if (e.key === 'Escape' && mode === 'expanded') {
                e.stopImmediatePropagation();
                setMode('standard');
            }
        }, true);
        new MutationObserver(() => {
            if (mode === 'expanded' && overlay.hidden)
                setMode('standard');
        }).observe(overlay, { attributes: true, attributeFilter: ['hidden'] });
        if (mobile.addEventListener) mobile.addEventListener('change', () => setMode('standard'));
        else mobile.addListener(() => setMode('standard'));
        function nav() {
            const summary = app.state.page === 'summary';
            $('summary-navigation').hidden = !summary;
            const progress = $('reading-progress');
            if (progress) progress.hidden = !summary;
            if (!summary)
                return;
            const buttons = [...document.querySelectorAll('[data-scroll]')];
            const offset = document.querySelector('.dashboard-navigation').getBoundingClientRect().bottom + 24;
            let active = buttons[0];
            for (const b of buttons) {
                if ($(b.dataset.scroll)?.getBoundingClientRect().top <= offset)
                    active = b;
            }
            if (progress) progress.firstElementChild.style.width = `${100 * (buttons.indexOf(active)+1)/buttons.length}%`;
            for (const b of buttons) {
                b.classList.toggle('active', b === active);
                if (b === active)
                    b.setAttribute('aria-current', 'location');
                else
                    b.removeAttribute('aria-current');
            }
        }
        let navFrame = 0;
        window.addEventListener('scroll', () => {
            if (!navFrame)
                navFrame = requestAnimationFrame(() => {
                    navFrame = 0;
                    nav();
                });
        }, { passive: true });
        const navigation = document.querySelector('.dashboard-navigation');
        if (navigation && typeof ResizeObserver === 'function') {
            new ResizeObserver(() => {
                const offset = navigation.offsetHeight + 20;
                for (const section of document.querySelectorAll('#overview, .financial-section')) {
                    section.style.scrollMarginTop = offset + 'px';
                }
            }).observe(navigation);
        }
        new MutationObserver(nav).observe($('page-summary'), { attributes: true, attributeFilter: ['hidden'] });
        function format(v) { const s = v.replace(/\s/g, '').replace('.', ','); const m = s.match(/^(-?)(\d*)(,\d*)?$/); return m ? m[1] + m[2].replace(/\B(?=(\d{3})+(?!\d))/g, '\u202f') + (m[3] || '') : v; }
        function prepare() {
            for (const el of document.querySelectorAll('input[type=number]')) {
                el.type = 'text';
                el.dataset.grouped = 'true';
                el.inputMode = 'decimal';
                el.value = format(el.value);
            }
        }
        new MutationObserver(prepare).observe(document.body, { childList: true, subtree: true });
        prepare();
        document.addEventListener('input', e => {
            const el = e.target;
            if (el.dataset.grouped === 'true') {
                const pos = el.selectionStart, count = el.value.slice(0, pos).replace(/\s/g, '').length;
                const val = format(el.value);
                if (val !== el.value) {
                    el.value = val;
                    let i = 0, n = 0;
                    while (i < val.length && n < count) {
                        if (!/\s/.test(val[i]))
                            n++;
                        i++;
                    }
                    el.setSelectionRange(i, i);
                }
            }
            if (panel.contains(el)) {
                $('settings-save-status').textContent = 'Modifications non appliquées';
                panel.classList.add('dirty');
            }
        });
        
        $('export-project').addEventListener('click', () => {
            try {
                app.persist();
                const data = window.LolaStorage?.load();
                if (!data) throw Error('Projet indisponible pour le moment.');
                window.LolaStorage.exportProject(data);
            } catch (error) { alert(error.message); }
        });
        $('import-project-button').addEventListener('click', () => $('import-project').click());
        $('import-project').addEventListener('change', async (e) => {
            try {
                const file = e.target.files[0];
                if (!file)
                    return;
                if (file.size > 2e6)
                    throw Error('Fichier trop volumineux');
                const obj = JSON.parse(await file.text()), data = obj.data || obj;
                if (!data.inputs || typeof data.inputs !== 'object' || Array.isArray(data.inputs))
                    throw Error('Projet LOLA invalide');
                const inputs = Finance.normalize(data.inputs), residence = Finance.normalize(data.residence || Finance.defaults());
                Finance.projection(inputs);
                Finance.projection(residence);
                if (!confirm('Remplacer le projet actuel ?'))
                    return;
                window.LolaStorage.save({ ...data, inputs, residence });
                app.restore();
                app.refreshDraft();
                app.recalculate();
                panel.classList.remove('dirty');
            }
            catch (err) {
                alert(err.message);
            }
            finally {
                e.target.value = '';
            }
        });
        document.addEventListener('toggle', e => {
            if (e.target.tagName === 'DETAILS' && e.target.open)
                requestAnimationFrame(() => window.LolaCharts?.render(app.state));
        }, true);
        setMode('standard');
        nav();
        window.LolaInterface = { version: '5.0', expandSettings: () => setMode('expanded'), collapseSettings: () => setMode('standard'), isExpanded: () => mode === 'expanded' };
    });
})();
