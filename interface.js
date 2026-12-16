
/* =========================================================
   LOLA — PRIVATE EDITION
   Interface V2.0
   ========================================================= */

"use strict";

document.addEventListener("DOMContentLoaded", () => {

    const app = window.LolaApp;

    if (!app) {
        console.error("LOLA : application non disponible.");
        return;
    }

    const $ = id => document.getElementById(id);

    const desktop = window.matchMedia("(min-width: 1101px)");

    const panel = $("settings-panel");
    const main = $("main-content");
    const overlay = $("settings-overlay");

    let synchronizing = false;
    let previousDesktop = null;

    /* =====================================================
       01 — IDENTITÉ VISUELLE UNIQUE
       ===================================================== */

    function enforceTheme() {

        if (document.body.dataset.theme !== "paris") {
            document.body.dataset.theme = "paris";
        }

        const themeField = $("project-theme");

        if (themeField) {

            themeField.value = "paris";

            const wrapper = themeField.closest(".form-field");

            if (wrapper) {
                wrapper.hidden = true;
            }
        }

        const version = $("app-version");

        if (version && version.textContent !== "LOLA Web V2.0") {
            version.textContent = "LOLA Web V2.0";
        }
    }

    /* =====================================================
       02 — PANNEAU PERMANENT SUR ORDINATEUR
       ===================================================== */

    function synchronizeSidebar() {

        if (synchronizing || !panel) return;

        synchronizing = true;

        try {

            if (desktop.matches) {

                if (panel.hidden) {

                    const focused = document.activeElement;

                    app.openSettings();

                    if (
                        focused &&
                        focused !== document.body &&
                        !panel.contains(focused)
                    ) {
                        focused.focus({ preventScroll: true });
                    }
                }

                panel.hidden = false;

                panel.removeAttribute("aria-modal");

                if (overlay) {
                    overlay.hidden = true;
                }

                if (main) {
                    main.inert = false;
                }

                document.body.classList.remove("settings-open");

            } else if (previousDesktop === true) {

                app.closeSettings();
            }

            previousDesktop = desktop.matches;

            enforceTheme();

        } finally {

            synchronizing = false;
        }
    }

    desktop.addEventListener("change", synchronizeSidebar);

    /* =====================================================
       03 — LECTURE FINANCIÈRE COMPACTE
       ===================================================== */

    function compactInterpretations() {

        document.querySelectorAll(
            "#main-content .interpretation"
        ).forEach(element => {

            if (element.closest(".interpretation-details")) {
                return;
            }

            const heading = element.querySelector("h3");

            const details = document.createElement("details");

            details.className =
                "detail-panel interpretation-details";

            const summary = document.createElement("summary");

            summary.textContent = heading
                ? heading.textContent
                : "Comprendre les résultats";

            if (heading) {
                heading.remove();
            }

            element.before(details);

            details.appendChild(summary);
            details.appendChild(element);

            /*
               Les alertes importantes restent ouvertes.
               Les commentaires ordinaires sont repliés.
            */

            const content = element.textContent.toLowerCase();

            const warning =
                content.includes("hypothèses à compléter") ||
                content.includes("il manque") ||
                content.includes("déficit mensuel") ||
                content.includes("ne permettent pas") ||
                content.includes("ne respecte pas");

            details.open = warning;
        });
    }

    /* =====================================================
       04 — AFFICHAGE DES INDICATEURS
       ===================================================== */

    function updateKpiColors() {

        const result = app.state.result?.result;

        if (!result) return;

        const cashflow = $("kpi-cashflow")
            ?.querySelector("strong");

        if (cashflow) {

            cashflow.style.color =
                result.cf_month < 0
                    ? "var(--negative)"
                    : result.cf_month > 0
                        ? "var(--positive)"
                        : "var(--navy)";
        }

        const irr = $("kpi-irr")?.querySelector("strong");

        if (irr) {

            irr.style.color =
                result.irr !== null && result.irr < 0
                    ? "var(--negative)"
                    : "var(--navy)";
        }
    }

    /* =====================================================
       05 — GRAPHIQUES REPLIABLES
       ===================================================== */

    function compactCharts() {

        const charts = [

            ["property-wealth-chart",
             "Évolution du patrimoine immobilier"],

            ["enrichment-chart",
             "Évolution de l'enrichissement net"],

            ["cashflow-evolution-chart",
             "Évolution du cash-flow"],

            ["loan-amortization-chart",
             "Amortissement du crédit"],

            ["alternative-wealth-chart",
             "Immobilier et placement financier"],

            ["strategy-wealth-chart",
             "Comparaison du patrimoine"],

            ["strategy-budget-chart",
             "Évolution du budget personnel"]
        ];

        charts.forEach(([id, title]) => {

            const chart = $(id);

            if (!chart) return;

            if (chart.closest(".chart-details")) return;

            const details = document.createElement("details");

            details.className = "detail-panel chart-details";

            const summary = document.createElement("summary");

            summary.textContent = title;

            chart.before(details);

            details.appendChild(summary);
            details.appendChild(chart);

            details.addEventListener("toggle", () => {

                if (details.open) {

                    requestAnimationFrame(() => {

                        window.LolaCharts?.render(app.state);
                    });
                }
            });
        });
    }

    /* =====================================================
       06 — EXPORTATION DU PROJET
       ===================================================== */

    function projectSnapshot() {

        const s = app.state;

        return {

            inputs: s.inputs,
            residence: s.residence,

            buyLater: s.buyLater,
            delay: s.delay,

            occupancyCosts: s.occupancyCosts,
            homeInsurance: s.homeInsurance,

            futureRate: s.futureRate,
            futureEquity: s.futureEquity,
            futureYears: s.futureYears,

            risk: s.risk,
            optimization: s.optimization
        };
    }

    $("export-project")?.addEventListener("click", () => {

        try {

            const data = {

                format: "LOLA",
                version: 1,
                updatedAt: new Date().toISOString(),
                data: projectSnapshot()
            };

            const blob = new Blob(

                [JSON.stringify(data, null, 2)],

                { type: "application/json" }
            );

            const url = URL.createObjectURL(blob);

            const link = document.createElement("a");

            link.href = url;

            link.download =
                "LOLA-projet-" +
                new Date().toISOString().slice(0,10) +
                ".json";

            document.body.appendChild(link);

            link.click();

            link.remove();

            setTimeout(() => URL.revokeObjectURL(url), 1000);

        } catch (error) {

            alert("Export impossible : " + error.message);
        }
    });

    /* =====================================================
       07 — IMPORTATION ET VALIDATION
       ===================================================== */

    $("import-project-button")?.addEventListener("click", () => {

        $("import-project")?.click();
    });

    function validateInputs(source) {

        if (
            !source ||
            typeof source !== "object" ||
            Array.isArray(source)
        ) {
            throw new Error("Hypothèses invalides.");
        }

        const defaults = Finance.defaults();

        const clean = { ...defaults };

        Object.keys(defaults).forEach(key => {

            if (!Object.hasOwn(source, key)) return;

            const value = source[key];
            const original = defaults[key];

            if (key === "capex_events") {

                if (!Array.isArray(value) || value.length > 100) {
                    throw new Error("Échéances de travaux invalides.");
                }

                clean[key] = value.map(event => {

                    if (
                        !Array.isArray(event) ||
                        event.length !== 2 ||
                        !Number.isInteger(event[0]) ||
                        event[0] < 1 ||
                        event[0] > 100 ||
                        !Number.isFinite(event[1]) ||
                        event[1] < 0
                    ) {
                        throw new Error("Travaux futurs invalides.");
                    }

                    return [event[0], event[1]];
                });

            } else if (typeof original === "number") {

                if (!Number.isFinite(value)) {
                    throw new Error("Valeur numérique invalide : " + key);
                }

                clean[key] = value;

            } else if (typeof original === "boolean") {

                if (typeof value !== "boolean") {
                    throw new Error("Option invalide : " + key);
                }

                clean[key] = value;

            } else if (typeof original === "string") {

                if (typeof value !== "string") {
                    throw new Error("Texte invalide : " + key);
                }

                clean[key] = value.slice(0,200);

            } else if (original === null) {

                if (
                    value !== null &&
                    !Number.isFinite(value)
                ) {
                    throw new Error("Valeur facultative invalide : " + key);
                }

                clean[key] = value;
            }
        });

        clean.theme = "paris";

        if (
            !Number.isInteger(clean.horizon) ||
            clean.horizon < 1 ||
            clean.horizon > 50 ||
            !Number.isInteger(clean.years) ||
            clean.years < 1 ||
            clean.years > 50
        ) {
            throw new Error("Durée du projet ou du crédit invalide.");
        }

        return Finance.normalize(clean);
    }

    $("import-project")?.addEventListener("change", async event => {

        const file = event.target.files?.[0];

        if (!file) return;

        try {

            if (file.size > 2 * 1024 * 1024) {
                throw new Error("Fichier trop volumineux.");
            }

            const record = JSON.parse(await file.text());

            if (record.format !== "LOLA" || record.version !== 1) {
                throw new Error("Format LOLA non reconnu.");
            }

            const source = record.data;

            const inputs = validateInputs(source.inputs);

            const residence = validateInputs(source.residence);

            Finance.analyze(inputs);

            if (!confirm("Remplacer le projet actuel par ce fichier ?")) {
                return;
            }

            app.state.inputs = inputs;
            app.state.residence = residence;

            app.state.buyLater = source.buyLater === true;

            const numericKeys = [

                "delay",
                "occupancyCosts",
                "homeInsurance",
                "futureRate",
                "futureEquity",
                "futureYears"
            ];

            numericKeys.forEach(key => {

                const value = source[key];

                if (
                    Number.isFinite(value) &&
                    value >= 0
                ) {
                    app.state[key] = value;

                } else if (key.startsWith("future")) {

                    app.state[key] = null;
                }
            });

            if (
                app.state.delay >= inputs.horizon ||
                !Number.isInteger(app.state.delay)
            ) {
                app.state.buyLater = false;
            }

            for (const group of ["risk", "optimization"]) {

                Object.keys(app.state[group]).forEach(key => {

                    const value = source[group]?.[key];

                    if (Number.isFinite(value) && value >= 0) {
                        app.state[group][key] = value;
                    }
                });
            }

            app.closeSettings();

            app.recalculate();

            synchronizeSidebar();

            app.showPage("summary", false);

        } catch (error) {

            alert("Import impossible : " + error.message);

        } finally {

            event.target.value = "";
        }
    });

    /* =====================================================
       08 — SAUVEGARDE DES HYPOTHÈSES SECONDAIRES
       ===================================================== */

    document.addEventListener("click", event => {

        const button = event.target.closest("button");

        if (!button) return;

        if (
            button.id === "apply-risk" ||
            button.id === "apply-optimization" ||
            button.id === "copy-rental-property"
        ) {

            window.LolaStorage?.save(projectSnapshot());
        }
    });

    /* =====================================================
       09 — ACTUALISATION AUTOMATIQUE DE L'INTERFACE
       ===================================================== */

    let frame = null;

    function refreshInterface() {

        synchronizeSidebar();

        enforceTheme();

        compactInterpretations();

        updateKpiColors();

        compactCharts();
    }

    function scheduleRefresh() {

        if (frame !== null) return;

        frame = requestAnimationFrame(() => {

            frame = null;

            refreshInterface();
        });
    }

    const observer = new MutationObserver(scheduleRefresh);

    if (main) {

        observer.observe(main, {

            childList: true,
            subtree: true
        });
    }

    if (panel) {

        observer.observe(panel, {

            attributes: true,
            attributeFilter: ["hidden"],
            childList: true,
            subtree: true
        });
    }

    observer.observe(document.body, {

        attributes: true,
        attributeFilter: ["data-theme"]
    });

    /* =====================================================
       10 — INITIALISATION
       ===================================================== */

    refreshInterface();

});
