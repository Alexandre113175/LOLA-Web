
/* =====================================================
   LOLA V4 — INTERFACE.JS
   Navigation, ergonomie et panneau d'hypothèses
   ===================================================== */

(function () {

    "use strict";

    const VERSION = "4.0";

    const CATEGORIES = [
        "acquisition",
        "financing",
        "rental",
        "expenses",
        "resale",
        "personal",
        "savings",
        "objectives"
    ];

    const CATEGORY_LABELS = [
        "Acquisition",
        "Financement",
        "Location",
        "Charges",
        "Revente",
        "Situation personnelle",
        "Épargne",
        "Objectifs"
    ];

    const state = {
        expanded: false,
        category: "acquisition",
        previousFocus: null,
        initialized: false
    };

    const $ = (id) => document.getElementById(id);

    const $$ = (selector, root = document) =>
        Array.from(root.querySelectorAll(selector));

    const mobile = window.matchMedia("(max-width: 950px)");


    /* =================================================
       01 — PANNEAU D'HYPOTHÈSES
       ================================================= */

    function panel() {
        return $("settings-panel");
    }

    function overlay() {
        return $("settings-overlay");
    }

    function isExpanded() {
        return state.expanded;
    }

    function expansionButtons() {

        return $$(
            "#expand-settings, " +
            "#toggle-settings, " +
            "#maximize-settings, " +
            "#open-settings, " +
            "[data-action='expand-settings'], " +
            "[data-action='toggle-settings']"
        );

    }

    function updateExpansionButtons() {

        expansionButtons().forEach(button => {

            button.setAttribute(
                "aria-expanded",
                String(state.expanded)
            );

            button.setAttribute(
                "aria-controls",
                "settings-panel"
            );

            button.title = state.expanded
                ? "Réduire les hypothèses"
                : "Agrandir les hypothèses";

            const label = button.querySelector(
                "[data-expand-label]"
            );

            if (label) {

                label.textContent = state.expanded
                    ? "Réduire"
                    : "Agrandir";

            }

            const icon = button.querySelector(
                "[data-expand-icon]"
            );

            if (icon) {

                icon.innerHTML = state.expanded
                    ? `
                        <path d="M8 3v5H3"/>
                        <path d="M16 3v5h5"/>
                        <path d="M3 16h5v5"/>
                        <path d="M21 16h-5v5"/>
                    `
                    : `
                        <path d="M3 8V3h5"/>
                        <path d="M16 3h5v5"/>
                        <path d="M21 16v5h-5"/>
                        <path d="M8 21H3v-5"/>
                    `;

            }

        });

    }

    function expandSettings() {

        const element = panel();

        if (!element || state.expanded) return;

        state.previousFocus = document.activeElement;

        state.expanded = true;

        element.hidden = false;

        element.classList.add("expanded");

        document.body.classList.add(
            "settings-expanded",
            "settings-open"
        );

        const workspace = document.querySelector(".workspace");

        if (workspace) {
            workspace.classList.add("settings-expanded");
        }

        if (overlay()) {
            overlay().hidden = false;
        }

        element.setAttribute("role", "dialog");
        element.setAttribute("aria-modal", "true");

        const main = document.querySelector(".main-content");

        if (main && !main.contains(element)) {
            main.inert = true;
        }

        updateExpansionButtons();

        requestAnimationFrame(() => {

            const close = $("close-settings");

            if (close) {
                close.focus({ preventScroll: true });
            }

        });

        notifyResize();

    }

    function collapseSettings() {

        const element = panel();

        if (!element) return;

        state.expanded = false;

        element.classList.remove("expanded");

        document.body.classList.remove(
            "settings-expanded",
            "settings-open"
        );

        const workspace = document.querySelector(".workspace");

        if (workspace) {
            workspace.classList.remove("settings-expanded");
        }

        if (overlay()) {
            overlay().hidden = true;
        }

        element.setAttribute("role", "complementary");
        element.removeAttribute("aria-modal");

        const main = document.querySelector(".main-content");

        if (main) {
            main.inert = false;
        }

        element.hidden = false;

        updateExpansionButtons();

        if (
            state.previousFocus &&
            document.contains(state.previousFocus)
        ) {

            state.previousFocus.focus({
                preventScroll: true
            });

        }

        state.previousFocus = null;

        notifyResize();

    }

    function toggleSettings() {

        if (state.expanded) {
            collapseSettings();
        } else {
            expandSettings();
        }

    }

    function notifyResize() {

        requestAnimationFrame(() => {

            window.dispatchEvent(
                new Event("resize")
            );

        });

    }


    /* =================================================
       02 — BOUTON D'AGRANDISSEMENT
       ================================================= */

    function createExpandButton() {

        const header = document.querySelector(
            ".settings-header"
        );

        if (!header) return;

        const existing = $(
            "expand-settings"
        ) || $(
            "toggle-settings"
        ) || $(
            "maximize-settings"
        ) || header.querySelector(
            "[data-action='expand-settings']"
        );

        if (existing) return;

        const button = document.createElement("button");

        button.id = "expand-settings";

        button.type = "button";

        button.className = "icon-button";

        button.setAttribute(
            "aria-label",
            "Agrandir les hypothèses"
        );

        button.setAttribute(
            "aria-controls",
            "settings-panel"
        );

        button.innerHTML = `
            <svg
                data-expand-icon
                width="17"
                height="17"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                stroke-width="1.6"
                stroke-linecap="round"
                stroke-linejoin="round"
                aria-hidden="true"
            >
                <path d="M3 8V3h5"/>
                <path d="M16 3h5v5"/>
                <path d="M21 16v5h-5"/>
                <path d="M8 21H3v-5"/>
            </svg>
        `;

        const actions = header.querySelector(
            ".settings-header-actions"
        );

        (actions || header).appendChild(button);

    }

    function createMobileButton() {

        if (
            $("open-settings") ||
            $("mobile-settings") ||
            document.querySelector(".mobile-settings-button")
        ) return;

        const actions = document.querySelector(
            ".header-actions"
        );

        if (!actions) return;

        const button = document.createElement("button");

        button.id = "mobile-settings";

        button.type = "button";

        button.className =
            "header-button mobile-settings-button";

        button.textContent = "Hypothèses";

        button.setAttribute(
            "aria-controls",
            "settings-panel"
        );

        actions.appendChild(button);

    }


    /* =================================================
       03 — CATÉGORIES D'HYPOTHÈSES
       ================================================= */

    function getCategoryButtons() {

        return $$(
            ".settings-navigation [data-settings]"
        );

    }

    function currentCategory() {

        const active = document.querySelector(
            ".settings-navigation [data-settings].active"
        );

        if (
            active &&
            CATEGORIES.includes(active.dataset.settings)
        ) {

            return active.dataset.settings;

        }

        return state.category;

    }

    function categoryIndex() {

        return Math.max(
            0,
            CATEGORIES.indexOf(currentCategory())
        );

    }

    function updateProgress() {

        const index = categoryIndex();

        state.category = CATEGORIES[index];

        const step = $("settings-step");

        if (step) {

            step.textContent =
                `Étape ${index + 1} sur ${CATEGORIES.length}` +
                ` — ${CATEGORY_LABELS[index]}`;

        }

        const progress = $("settings-progress-bar");

        if (progress) {

            progress.style.width =
                `${((index + 1) / CATEGORIES.length) * 100}%`;

            progress.setAttribute(
                "aria-valuenow",
                String(index + 1)
            );

        }

        const previous = $(
            "previous-settings"
        ) || $(
            "settings-prev"
        ) || $(
            "prev-settings"
        );

        const next = $(
            "next-settings"
        ) || $(
            "settings-next"
        );

        if (previous) {

            previous.disabled = index === 0;

        }

        if (next) {

            next.disabled =
                index === CATEGORIES.length - 1;

        }

        getCategoryButtons().forEach(button => {

            button.setAttribute(
                "aria-current",
                button.dataset.settings === state.category
                    ? "step"
                    : "false"
            );

        });

    }

    function showCategory(category) {

        if (!CATEGORIES.includes(category)) return;

        const button = getCategoryButtons().find(
            item => item.dataset.settings === category
        );

        if (button) {

            /*
             * On utilise le bouton existant afin de
             * conserver les interactions d'app.js
             * et les données saisies.
             */

            button.click();

        } else {

            CATEGORIES.forEach(key => {

                const section = $(`settings-${key}`);

                if (section) {
                    section.hidden = key !== category;
                }

            });

        }

        state.category = category;

        const body = document.querySelector(
            ".settings-body"
        );

        if (body) {
            body.scrollTop = 0;
        }

        requestAnimationFrame(updateProgress);

    }

    function nextCategory() {

        const index = categoryIndex();

        if (index < CATEGORIES.length - 1) {
            showCategory(CATEGORIES[index + 1]);
        }

    }

    function previousCategory() {

        const index = categoryIndex();

        if (index > 0) {
            showCategory(CATEGORIES[index - 1]);
        }

    }


    /* =================================================
       04 — NAVIGATION PRINCIPALE
       ================================================= */

    function currentPage() {

        const active = document.querySelector(
            ".main-navigation [data-page].active"
        );

        return active
            ? active.dataset.page
            : "summary";

    }

    function updatePageNavigation() {

        const page = currentPage();

        $$(".main-navigation [data-page]").forEach(
            button => {

                const active =
                    button.dataset.page === page;

                button.setAttribute(
                    "aria-current",
                    active ? "page" : "false"
                );

            }
        );

        const navigation = document.querySelector(
            ".section-navigation"
        );

        if (navigation) {

            navigation.hidden = page !== "summary";

        }

        if (page === "summary") {
            updateActiveSection();
        }

    }

    function showPage(page) {

        const button = $$(".main-navigation [data-page]")
            .find(item => item.dataset.page === page);

        if (button) {

            button.click();

        } else if (
            window.LolaApp &&
            typeof window.LolaApp.showPage === "function"
        ) {

            window.LolaApp.showPage(page);

        }

        requestAnimationFrame(updatePageNavigation);

    }


    /* =================================================
       05 — ACCÈS DIRECT AUX SECTIONS
       ================================================= */

    const SECTION_ALIASES = {

        overview: [
            "overview",
            "project-overview",
            "kpi-grid",
            "kpi-net-wealth"
        ],

        acquisition: [
            "section-acquisition",
            "section-structure",
            "summary-acquisition",
            "acquisition-statement"
        ],

        structure: [
            "section-structure",
            "section-acquisition",
            "acquisition-statement"
        ],

        financing: [
            "section-financing",
            "financing-statement"
        ],

        operating: [
            "section-operating",
            "section-budget",
            "summary-operating",
            "operating-statement"
        ],

        budget: [
            "section-budget",
            "section-operating",
            "operating-statement"
        ],

        wealth: [
            "section-wealth",
            "section-enrichment",
            "summary-wealth",
            "wealth-statement"
        ],

        enrichment: [
            "section-enrichment",
            "section-wealth",
            "wealth-statement"
        ],

        personal: [
            "section-personal",
            "section-personal-budget",
            "personal-budget",
            "personal-statement"
        ]

    };

    function sectionTarget(button) {

        if (!button) return null;

        let key =
            button.dataset.target ||
            button.dataset.section ||
            button.getAttribute("href") ||
            "";

        key = key.replace(/^#/, "");

        if (!key) return null;

        const direct = $(key);

        if (direct) {

            return direct.closest(
                ".financial-section, .overview"
            ) || direct;

        }

        const normalized = key
            .replace(/^section-/, "")
            .replace(/^summary-/, "");

        const aliases =
            SECTION_ALIASES[normalized] || [];

        for (const id of aliases) {

            const target = $(id);

            if (target) {

                return target.closest(
                    ".financial-section, .overview"
                ) || target;

            }

        }

        return null;

    }

    function scrollToSection(target) {

        if (!target) return;

        if (currentPage() !== "summary") {
            showPage("summary");
        }

        requestAnimationFrame(() => {

            const navigation = document.querySelector(
                ".dashboard-navigation"
            );

            const offset = navigation
                ? navigation.getBoundingClientRect().height + 18
                : 24;

            const position =
                target.getBoundingClientRect().top +
                window.scrollY -
                offset;

            const reducedMotion = window.matchMedia(
                "(prefers-reduced-motion: reduce)"
            ).matches;

            window.scrollTo({

                top: Math.max(0, position),

                behavior: reducedMotion
                    ? "auto"
                    : "smooth"

            });

        });

    }

    function updateActiveSection() {

        if (currentPage() !== "summary") return;

        const buttons = $$(
            ".section-navigation button, " +
            ".section-navigation a"
        );

        const navigation = document.querySelector(
            ".dashboard-navigation"
        );

        const threshold = navigation
            ? navigation.getBoundingClientRect().height + 40
            : 100;

        let selected = null;

        buttons.forEach(button => {

            const target = sectionTarget(button);

            if (!target) return;

            if (
                target.getBoundingClientRect().top
                <= threshold
            ) {

                selected = button;

            }

        });

        if (!selected) {

            selected = buttons.find(
                button => sectionTarget(button)
            );

        }

        buttons.forEach(button => {

            const active = button === selected;

            button.classList.toggle(
                "active",
                active
            );

            button.setAttribute(
                "aria-current",
                active ? "location" : "false"
            );

        });

    }


    /* =================================================
       06 — ACCESSIBILITÉ
       ================================================= */

    function focusableElements() {

        const element = panel();

        if (!element) return [];

        return $$(
            "button, input, select, textarea, " +
            "a[href], [tabindex]",
            element
        ).filter(item => {

            return (
                !item.disabled &&
                item.tabIndex >= 0 &&
                item.getClientRects().length > 0 &&
                !item.closest("[hidden]")
            );

        });

    }

    function handleKeyboard(event) {

        if (!state.expanded) return;

        if (event.key === "Escape") {

            event.preventDefault();

            collapseSettings();

            return;

        }

        if (event.key !== "Tab") return;

        const elements = focusableElements();

        if (!elements.length) return;

        const first = elements[0];

        const last = elements[elements.length - 1];

        if (
            event.shiftKey &&
            document.activeElement === first
        ) {

            event.preventDefault();

            last.focus();

        } else if (
            !event.shiftKey &&
            document.activeElement === last
        ) {

            event.preventDefault();

            first.focus();

        } else if (
            panel() &&
            !panel().contains(document.activeElement)
        ) {

            event.preventDefault();

            first.focus();

        }

    }


    /* =================================================
       07 — GESTION DES INTERACTIONS
       ================================================= */

    function handleClick(event) {

        if (!(event.target instanceof Element)) return;

        const target = event.target;

        const button = target.closest(
            "button, a, [data-action]"
        );

        if (target === overlay()) {

            event.preventDefault();

            event.stopImmediatePropagation();

            collapseSettings();

            return;

        }

        if (!button) return;

        const id = button.id;

        const action = button.dataset.action;

        const expandIds = [

            "expand-settings",
            "toggle-settings",
            "maximize-settings",
            "open-settings",
            "mobile-settings"

        ];

        if (
            expandIds.includes(id) ||
            action === "expand-settings" ||
            action === "toggle-settings" ||
            button.classList.contains(
                "mobile-settings-button"
            )
        ) {

            event.preventDefault();

            event.stopImmediatePropagation();

            toggleSettings();

            return;

        }

        if (
            id === "close-settings" ||
            action === "close-settings" ||
            action === "collapse-settings"
        ) {

            event.preventDefault();

            event.stopImmediatePropagation();

            collapseSettings();

            return;

        }

        if (
            id === "previous-settings" ||
            id === "settings-prev" ||
            id === "prev-settings" ||
            action === "previous-settings"
        ) {

            event.preventDefault();

            event.stopImmediatePropagation();

            previousCategory();

            return;

        }

        if (
            id === "next-settings" ||
            id === "settings-next" ||
            action === "next-settings"
        ) {

            event.preventDefault();

            event.stopImmediatePropagation();

            nextCategory();

            return;

        }

        if (
            button.closest(".settings-navigation") &&
            button.dataset.settings
        ) {

            state.category = button.dataset.settings;

            requestAnimationFrame(updateProgress);

            const body = document.querySelector(
                ".settings-body"
            );

            if (body) {
                body.scrollTop = 0;
            }

            return;

        }

        if (button.closest(".section-navigation")) {

            const section = sectionTarget(button);

            if (section) {

                event.preventDefault();

                event.stopImmediatePropagation();

                scrollToSection(section);

            }

            return;

        }

        if (
            button.closest(".main-navigation") &&
            button.dataset.page
        ) {

            requestAnimationFrame(
                updatePageNavigation
            );

            return;

        }

        if (
            button.dataset.analysis ||
            id === "apply-settings"
        ) {

            requestAnimationFrame(() => {

                updateProgress();

                updatePageNavigation();

                /*
                 * app.js conserve la responsabilité
                 * de la validation et des calculs.
                 */

            });

        }

    }


    /* =================================================
       08 — SYNCHRONISATION AVEC APP.JS
       ================================================= */

    function synchronizePanel() {

        const element = panel();

        if (!element) return;

        /*
         * Le panneau reste présent sur ordinateur.
         * Sur mobile, le CSS contrôle sa visibilité.
         */

        if (element.hidden) {

            element.hidden = false;

        }

        if (
            state.expanded &&
            !document.body.classList.contains(
                "settings-open"
            )
        ) {

            /*
             * L'application a fermé le panneau,
             * par exemple après validation.
             */

            collapseSettings();

        }

        if (
            state.expanded &&
            overlay() &&
            overlay().hidden
        ) {

            collapseSettings();

        }

    }

    function observeApplication() {

        const element = panel();

        if (element) {

            const observer = new MutationObserver(() => {

                synchronizePanel();

            });

            observer.observe(element, {

                attributes: true,

                attributeFilter: [
                    "hidden"
                ]

            });

        }

        const bodyObserver = new MutationObserver(() => {

            synchronizePanel();

        });

        bodyObserver.observe(document.body, {

            attributes: true,

            attributeFilter: [
                "class"
            ]

        });

        if (overlay()) {

            const overlayObserver =
                new MutationObserver(() => {

                    synchronizePanel();

                });

            overlayObserver.observe(overlay(), {

                attributes: true,

                attributeFilter: [
                    "hidden"
                ]

            });

        }

        const navigation = document.querySelector(
            ".settings-navigation"
        );

        if (navigation) {

            const observer = new MutationObserver(() => {

                updateProgress();

            });

            observer.observe(navigation, {

                subtree: true,

                attributes: true,

                attributeFilter: [
                    "class"
                ]

            });

        }

        const mainNavigation = document.querySelector(
            ".main-navigation"
        );

        if (mainNavigation) {

            const observer = new MutationObserver(() => {

                updatePageNavigation();

            });

            observer.observe(mainNavigation, {

                subtree: true,

                attributes: true,

                attributeFilter: [
                    "class"
                ]

            });

        }

    }


    /* =================================================
       09 — RESPONSIVE
       ================================================= */

    function handleScreenChange() {

        if (state.expanded) {

            updateExpansionButtons();

        } else {

            synchronizePanel();

        }

        notifyResize();

    }

    let scrollPending = false;

    function handleScroll() {

        if (scrollPending) return;

        scrollPending = true;

        requestAnimationFrame(() => {

            updateActiveSection();

            scrollPending = false;

        });

    }


    /* =================================================
       10 — INITIALISATION
       ================================================= */

    function init() {

        if (state.initialized) return;

        if (!panel()) return;

        state.initialized = true;

        createExpandButton();

        createMobileButton();

        panel().hidden = false;

        panel().setAttribute(
            "role",
            "complementary"
        );

        panel().removeAttribute("aria-modal");

        if (overlay()) {
            overlay().hidden = true;
        }

        document.body.classList.remove(
            "settings-open",
            "settings-expanded"
        );

        updateExpansionButtons();

        updateProgress();

        updatePageNavigation();

        document.addEventListener(
            "click",
            handleClick,
            true
        );

        document.addEventListener(
            "keydown",
            handleKeyboard,
            true
        );

        window.addEventListener(
            "scroll",
            handleScroll,
            { passive: true }
        );

        if (mobile.addEventListener) {

            mobile.addEventListener(
                "change",
                handleScreenChange
            );

        } else if (mobile.addListener) {

            mobile.addListener(
                handleScreenChange
            );

        }

        observeApplication();

    }


    /* =================================================
       11 — API PUBLIQUE
       ================================================= */

    window.LolaInterface = {

        version: VERSION,

        init,

        expandSettings,

        collapseSettings,

        toggleSettings,

        isExpanded,

        showCategory,

        nextCategory,

        previousCategory,

        showPage,

        updateProgress,

        updatePageNavigation

    };

    if (document.readyState === "loading") {

        document.addEventListener(
            "DOMContentLoaded",
            init,
            { once: true }
        );

    } else {

        init();

    }

})();
