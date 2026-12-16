/* =========================================================
   LOLA — IMMOBILIER & PATRIMOINE
   Interface et interactions
   Web V4.0
   ========================================================= */

"use strict";

document.addEventListener("DOMContentLoaded", () => {

    /* =====================================================
       01 — ÉTAT DE L'APPLICATION
       ===================================================== */

    const $ = id => document.getElementById(id);

    const $$ = selector =>
        Array.from(document.querySelectorAll(selector));

    const state = {

        inputs: Finance.defaults(),

        residence: Finance.defaults(),

        result: null,

        page: "summary",

        analysis: "performance",

        settings: "acquisition",

        period: "monthly",

        showDetails: false,

        buyLater: false,

        delay: 5,

        occupancyCosts: 0,

        homeInsurance: 0,

        futureRate: null,

        futureEquity: null,

        futureYears: null,

        risk: {
            start: 0,
            months: 6,
            rent_cut: 10,
            cost_up: 20,
            works: 15000,
            exit_cut: 15
        },

        optimization: {
            price_reduction: 10000,
            rent_increase: 100,
            rate_reduction: 0.5,
            duration_increase: 5,
            equity_increase: 10000
        }

    };

    let draft = null;

    let lastFocus = null;

    let notificationTimer = null;


    /* =====================================================
       02 — FORMATAGE ET OUTILS
       ===================================================== */

    const euroFormatter = new Intl.NumberFormat("fr-FR", {
        style: "currency",
        currency: "EUR",
        maximumFractionDigits: 0
    });

    const numberFormatter = new Intl.NumberFormat("fr-FR", {
        maximumFractionDigits: 2
    });

    function escape(value) {

        return String(value ?? "")
            .replaceAll("&", "&amp;")
            .replaceAll("<", "&lt;")
            .replaceAll(">", "&gt;")
            .replaceAll('"', "&quot;")
            .replaceAll("'", "&#39;");
    }

    function valid(value) {
        return value !== null &&
            value !== undefined &&
            Number.isFinite(value);
    }

    function money(value) {

        return valid(value)
            ? euroFormatter.format(value)
            : "—";
    }

    function signed(value) {

        if (!valid(value)) return "—";

        return value > 0
            ? "+" + money(value)
            : money(value);
    }

    function percent(value) {

        return valid(value)
            ? numberFormatter.format(value) + " %"
            : "—";
    }

    function number(value) {

        return valid(value)
            ? numberFormatter.format(value)
            : "—";
    }

    function multiple(value) {

        return valid(value)
            ? numberFormatter.format(value) + "×"
            : "—";
    }

    function monthly(value) {

        return valid(value)
            ? signed(value) + " / mois"
            : "—";
    }

    function color(value) {

        if (!valid(value)) return "";

        return value > 0
            ? "positive"
            : value < 0
                ? "negative"
                : "neutral";
    }

    function html(id, content) {

        const element = $(id);

        if (element) {
            element.innerHTML = content;
        }
    }

    function text(id, content) {

        const element = $(id);

        if (element) {
            element.textContent = content;
        }
    }

    function setKpi(id, content) {

        const element = $(id);

        if (!element) return;

        const target = element.querySelector("strong")
            || element;

        target.textContent = content;
        target.classList.toggle("kpi-loss", /^\s*[-−]/.test(String(content)));
        target.classList.toggle("kpi-gain", /^\s*\+/.test(String(content)));
    }

    function notify(message) {

        let element = $("lola-notification");

        if (!element) {

            element = document.createElement("div");

            element.id = "lola-notification";
            element.className = "notification";
            element.setAttribute("role", "status");

            document.body.appendChild(element);
        }

        element.textContent = message;
        element.hidden = false;

        clearTimeout(notificationTimer);

        notificationTimer = setTimeout(() => {
            element.hidden = true;
        }, 3000);
    }

    function bind(id, event, callback) {

        const element = $(id);

        if (element) {
            element.addEventListener(event, callback);
        }
    }

    function ensureContainer(id, parentId) {

        if ($(id)) return $(id);

        const parent = $(parentId);

        if (!parent) return null;

        const element = document.createElement("div");

        element.id = id;

        parent.appendChild(element);

        return element;
    }


    /* =====================================================
       03 — DICTIONNAIRE DES HYPOTHÈSES
       ===================================================== */

    function field(
        key,
        label,
        unit = "",
        help = "",
        options = {}
    ) {

        return {
            key,
            label,
            unit,
            help,
            type: "number",
            min: 0,
            step: 1,
            ...options
        };
    }

    function group(title) {
        return { group: title };
    }

    const FIELDS = {

        acquisition: [

            group("Identification du bien"),

            field("city", "Ville ou localisation", "", "", {
                type: "text"
            }),


            group("Acquisition"),

            field("price", "Prix d'achat", "€"),

            field("surface", "Surface habitable", "m²", "", {
                step: 0.1
            }),

            field(
                "notary",
                "Frais d'acquisition",
                "%",
                "Pourcentage appliqué au prix d'achat.",
                { step: 0.1 }
            ),

            field(
                "acquisition_fee",
                "Frais d'acquisition fixes",
                "€",
                "Facultatif. Remplace le pourcentage précédent.",
                { optional: true }
            ),

            field("agency", "Frais d'agence à votre charge", "€",
                "Ne pas les ajouter s'ils sont déjà inclus dans le prix."),

            group("Travaux et valorisation"),

            field("works", "Travaux initiaux", "€"),

            field("furniture", "Mobilier et équipements", "€"),

            field(
                "market_before_works",
                "Valeur de marché avant travaux",
                "€",
                "Facultatif. À défaut, le prix d'achat est retenu.",
                { optional: true }
            ),

            field(
                "market_value",
                "Valeur de marché après travaux",
                "€",
                "Facultatif. Les travaux ne sont pas automatiquement assimilés à une hausse de valeur.",
                { optional: true }
            )

        ],

        financing: [

            group("Structure du financement"),

            field("equity", "Apport personnel", "€"),

            field("bank", "Frais bancaires et garantie", "€"),

            group("Conditions du crédit"),

            field("years", "Durée du crédit", "ans", "", {
                min: 1,
                max: 50
            }),

            field("rate", "Taux nominal annuel", "%", "", {
                step: 0.01
            }),

            field("insurance", "Taux annuel d'assurance", "%", "", {
                step: 0.01
            }),

            field(
                "insurance_on_balance",
                "Assurance sur capital restant dû",
                "",
                "Sinon, l'assurance est calculée sur le capital initial.",
                { type: "checkbox" }
            ),

            field(
                "ira",
                "Indemnité de remboursement anticipé",
                "%",
                "Le moteur applique également le plafond français retenu.",
                { step: 0.1 }
            )

        ],

        rental: [

            group("Revenus locatifs"),

            field("rent", "Loyer mensuel hors charges", "€"),

            field("rent_growth", "Indexation annuelle des loyers", "%", "", {
                min: -99,
                step: 0.1
            }),

            group("Occupation"),

            field(
                "vacancy",
                "Vacance locative annuelle",
                "mois",
                "",
                { max: 12, step: 0.5 }
            ),

            field(
                "letting_delay",
                "Délai initial de mise en location",
                "mois"
            ),

            field(
                "vacancy_actual",
                "Modéliser une vacance calendaire",
                "",
                "Sinon, la vacance est répartie sur l'année.",
                { type: "checkbox" }
            ),

            field(
                "vacancy_start",
                "Dernier mois de la période de vacance",
                "",
                "",
                { min: 1, max: 12 }
            )

        ],

        expenses: [

            group("Charges de détention"),

            field("charges", "Copropriété non récupérable", "€/mois"),

            field("tax", "Taxe foncière", "€/an"),

            field("upkeep", "Entretien et réparations", "€/an"),

            field("pno", "Assurance propriétaire non occupant", "€/an"),

            field("extra_annual", "Autres charges récurrentes", "€/an"),

            group("Exploitation locative"),

            field("management", "Gestion locative", "% loyers", "", {
                step: 0.1,
                max: 100
            }),

            field("gli", "Garantie loyers impayés", "% loyers", "", {
                step: 0.1,
                max: 100
            }),

            field(
                "vacancy_charges",
                "Charges supplémentaires pendant la vacance",
                "€/mois",
                "Charges récupérables ou dépenses supportées uniquement lorsque le logement est vide."
            ),

            field("cost_growth", "Indexation annuelle des charges", "%", "", {
                min: -99,
                step: 0.1
            }),

            group("Dépenses exceptionnelles"),

            field("exceptional", "Travaux exceptionnels", "€"),

            field("exceptional_year", "Année de réalisation", "an", "", {
                min: 1,
                max: 100
            })

        ],

        resale: [

            group("Horizon patrimonial"),

            field("horizon", "Durée de détention", "ans", "", {
                min: 1,
                max: 50
            }),

            field("growth", "Évolution annuelle du prix immobilier", "%", "", {
                min: -99,
                step: 0.1
            }),

            group("Conditions de sortie"),

            field(
                "sell",
                "Simuler une revente à l'horizon choisi",
                "",
                "Sinon, le patrimoine est valorisé sans frais de cession.",
                { type: "checkbox" }
            ),

            field("sale_fee", "Frais de revente", "%", "", {
                step: 0.1,
                max: 100
            })

        ],

        personal: [

            group("Revenus et dépenses personnels"),

            field("salary", "Revenus nets avant impôt", "€/mois"),

            field("tax_income", "Impôt personnel sur le revenu", "€/mois"),

            field(
                "living",
                "Dépenses courantes hors logement et crédits",
                "€/mois"
            ),

            field("other_loans", "Autres mensualités de crédit", "€/mois"),

            group("Logement personnel"),

            field("housing_rent", "Loyer personnel", "€/mois"),

            field("housing_charges", "Charges du logement", "€/mois"),

            field("housing_energy", "Énergie et eau", "€/mois"),

            field("housing_insurance", "Assurance habitation", "€/mois"),

            field("housing_growth", "Indexation annuelle du logement", "%", "", {
                min: -99,
                step: 0.1
            })

        ],

        savings: [

            group("Liquidités et épargne"),

            field("initial_liquidity", "Liquidités disponibles avant projet", "€"),

            field("minimum_reserve", "Réserve minimale à conserver", "€"),

            field(
                "savings_rate",
                "Rendement annuel du placement alternatif",
                "%",
                "Hypothèse distincte du rendement immobilier exigé.",
                { min: -99, step: 0.1 }
            ),

            field("inflation", "Inflation annuelle", "%", "", {
                min: -99,
                step: 0.1
            }),

            group("Hypothèses bancaires"),

            field("bank_rent_share", "Part des loyers retenue par la banque", "%", "", {
                max: 100
            }),

            field("max_debt_ratio", "Taux d'endettement maximal", "%", "", {
                max: 100,
                step: 0.1
            })

        ],

        objectives: [

            group("Objectifs d'investissement"),

            field(
                "required_return",
                "Rendement annuel exigé",
                "%",
                "Taux utilisé pour actualiser les flux et calculer la VAN.",
                { min: -99, step: 0.1 }
            ),

            field("effort_target", "Effort mensuel maximal", "€"),

            field("equity_target", "Apport personnel maximal", "€", "", {
                optional: true
            }),

            field("gross_yield_target", "Rendement brut minimal", "%", "", {
                step: 0.1
            }),

            field(
                "require_self_financing",
                "Exiger un autofinancement cumulé",
                "",
                "Sur l'ensemble de la durée de détention.",
                { type: "checkbox" }
            )

        ]

    };


    /* =====================================================
       04 — CONSTRUCTION DES FORMULAIRES
       ===================================================== */

    function fieldHtml(definition, values, prefix = "project") {

        if (definition.group) {

            return `
                <h4 class="form-group-title">
                    ${escape(definition.group)}
                </h4>
            `;
        }

        const f = definition;

        const id = `${prefix}-${f.key}`;

        const value = values[f.key];

        let control = "";

        if (f.type === "checkbox") {

            control = `
                <label class="checkbox-label" for="${id}">
                    <input
                        id="${id}"
                        type="checkbox"
                        data-field="${f.key}"
                        ${value ? "checked" : ""}
                    >
                    ${escape(f.label)}
                </label>
            `;

        } else if (f.type === "select") {

            control = `
                <label for="${id}">${escape(f.label)}</label>
                <select id="${id}" data-field="${f.key}">
                    ${f.choices.map(([v, label]) => `
                        <option
                            value="${escape(v)}"
                            ${v === value ? "selected" : ""}
                        >
                            ${escape(label)}
                        </option>
                    `).join("")}
                </select>
            `;

        } else {

            const numeric = f.type === "number";

            control = `
                <label for="${id}">
                    ${escape(f.label)}
                </label>

                <div class="input-wrapper ${f.unit ? "has-unit" : ""}">

                    <input
                        id="${id}"
                        data-field="${f.key}"
                        data-optional="${!!f.optional}"
                        type="${numeric ? "number" : "text"}"
                        ${numeric ? `inputmode="decimal"` : ""}
                        ${numeric ? `min="${f.min}"` : ""}
                        ${f.max !== undefined ? `max="${f.max}"` : ""}
                        ${numeric ? `step="${f.step}"` : ""}
                        value="${escape(value ?? "")}"
                        placeholder="${f.optional ? "Facultatif" : ""}"
                        autocomplete="off"
                    >

                    ${f.unit ? `
                        <span class="input-unit">
                            ${escape(f.unit)}
                        </span>
                    ` : ""}

                </div>
            `;
        }

        return `
            <div class="form-field ${f.type === "checkbox" ? "full-width" : ""}">
                ${control}
                ${f.help ? `
                    <span class="field-help">
                        ${escape(f.help)}
                    </span>
                ` : ""}
            </div>
        `;
    }

    function readField(element) {

        if (element.type === "checkbox") {
            return element.checked;
        }

        if (element.dataset.grouped === "true") {
            const raw = element.value.replace(/[\s\u202f\u00a0]/g, "").replace(",", ".");
            if (!raw) return element.dataset.optional === "true" ? null : 0;
            const n = Number(raw);
            const probe = document.createElement("input");
            probe.type = "number";
            for (const k of ["min", "max", "step"]) if (element.hasAttribute(k)) probe.setAttribute(k, element.getAttribute(k));
            probe.value = raw;
            if (!/^[+-]?(?:\d+(?:\.\d*)?|\.\d+)$/.test(raw) || !Number.isFinite(n) || !probe.value || !probe.checkValidity()) {
                element.setAttribute("aria-invalid", "true");
                throw new Error("Vérifiez la valeur de " + (element.id || "ce champ"));
            }
            element.removeAttribute("aria-invalid");
            return n;
        }
        if (element.type === "number") {

            if (element.value === "") {

                return element.dataset.optional === "true"
                    ? null
                    : 0;
            }

            if (!element.checkValidity()) {

                element.setAttribute("aria-invalid", "true");

                throw new Error(
                    "Vérifiez la valeur de " +
                    element.id.replaceAll("-", " ")
                );
            }

            element.removeAttribute("aria-invalid");

            return Number(element.value);
        }

        return element.value;
    }

    function renderSettings() {

        for (const [section, fields] of Object.entries(FIELDS)) {

            const target = $(`inputs-${section}`);

            if (!target) continue;

            target.innerHTML = `
                <div class="form-grid">
                    ${fields.map(f =>
                        fieldHtml(f, draft)
                    ).join("")}
                </div>
            `;
        }

        renderCapexEvents();

        showSettingsSection(state.settings);
    }

    function renderCapexEvents() {

        const parent = $("inputs-expenses");

        if (!parent) return;

        const old = $("capex-editor");

        if (old) old.remove();

        const container = document.createElement("div");

        container.id = "capex-editor";
        container.className = "financial-section";

        container.innerHTML = `
            <h3>Autres travaux futurs</h3>

            <p class="section-description">
                Ajoutez plusieurs dépenses à des échéances
                différentes. Montants nominaux à la date des travaux.
            </p>

            <div id="capex-rows"></div>

            <button type="button"
                class="button-secondary"
                id="add-capex">
                + Ajouter une échéance
            </button>
        `;

        parent.appendChild(container);

        html("capex-rows", draft.capex_events.map(
            ([year, amount], index) => `
                <div class="form-grid" style="margin:20px 0">

                    <div class="form-field">
                        <label>Année</label>
                        <input
                            type="number"
                            min="1"
                            max="100"
                            step="1"
                            value="${year}"
                            data-capex-year="${index}"
                        >
                    </div>

                    <div class="form-field">
                        <label>Montant (€)</label>
                        <input
                            type="number"
                            min="0"
                            value="${amount}"
                            data-capex-amount="${index}"
                        >
                    </div>

                    <button
                        type="button"
                        class="text-button"
                        data-remove-capex="${index}"
                    >
                        Supprimer cette échéance
                    </button>

                </div>
            `
        ).join(""));

        bind("add-capex", "click", () => {

            try {

                collectSettings();

                draft.capex_events.push([5, 0]);

                renderCapexEvents();

            } catch (error) {
                notify(error.message);
            }
        });

        $$("[data-remove-capex]").forEach(button => {

            button.addEventListener("click", () => {

                try {

                    collectSettings();

                    draft.capex_events.splice(
                        Number(button.dataset.removeCapex),
                        1
                    );

                    renderCapexEvents();

                } catch (error) {
                    notify(error.message);
                }
            });
        });
    }

    function collectSettings() {

        const panel = $("settings-panel");

        if (!panel || !draft) return;

        panel.querySelectorAll("[data-field]")
            .forEach(element => {

                draft[element.dataset.field] =
                    readField(element);
            });

        panel.querySelectorAll("[data-capex-year]")
            .forEach(element => {

                draft.capex_events[
                    Number(element.dataset.capexYear)
                ][0] = readField(element);
            });

        panel.querySelectorAll("[data-capex-amount]")
            .forEach(element => {

                draft.capex_events[
                    Number(element.dataset.capexAmount)
                ][1] = readField(element);
            });
    }


    /* =====================================================
       05 — PANNEAU DES HYPOTHÈSES
       ===================================================== */

    function showSettingsSection(section) {

        state.settings = section;

        $$("[data-settings]").forEach(button => {

            const active =
                button.dataset.settings === section;

            button.classList.toggle("active", active);

            button.setAttribute(
                "aria-pressed",
                String(active)
            );
        });

        Object.keys(FIELDS).forEach(key => {

            const element = $(`settings-${key}`);

            if (element) {
                element.hidden = key !== section;
            }
        });

        const body = document.querySelector(".settings-body");

        if (body) body.scrollTop = 0;
        const keys = Object.keys(FIELDS);
        const index = keys.indexOf(section);
        text("settings-step", `${index + 1} / ${keys.length}`);
        if ($("settings-progress-bar")) $("settings-progress-bar").style.width = `${(index + 1) / keys.length * 100}%`;
        if ($("previous-settings")) $("previous-settings").disabled = index <= 0;
        if ($("next-settings")) $("next-settings").disabled = index >= keys.length - 1;
    }

    const mobileSettings = window.matchMedia("(max-width: 950px)");

    function openSettings() {
        lastFocus = document.activeElement;
        if (!draft) {
            draft = JSON.parse(JSON.stringify(state.inputs));
            renderSettings();
        }
        $("settings-panel").hidden = false;
        if (mobileSettings.matches) {
            $("settings-overlay").hidden = false;
            document.body.classList.add("settings-open");
            $("main-content").inert = true;
            $("settings-panel").setAttribute("aria-modal", "true");
            $("close-settings")?.focus();
        }
    }

    function closeSettings() {
        $("settings-panel").hidden = mobileSettings.matches;
        $("settings-overlay").hidden = true;
        document.body.classList.remove("settings-open");
        $("main-content").inert = false;
        $("settings-panel").removeAttribute("aria-modal");
        if (mobileSettings.matches) lastFocus?.focus();
    }

    function refreshDraft() {
        draft = JSON.parse(JSON.stringify(state.inputs));
        renderSettings();
    }

    mobileSettings.addEventListener("change", closeSettings);

    function applySettings() {

        try {

            collectSettings();

            const next = Finance.normalize(draft);

            // Vérification avant de remplacer
            // les hypothèses actuellement validées.

            Finance.projection(next);

            state.inputs = next;
            refreshDraft();
            closeSettings();

            recalculate();

            notify("Hypothèses actualisées");

        } catch (error) {

            notify(error.message);

            console.error(error);
        }
    }

    function resetProject() {

        if (!window.confirm(
            "Réinitialiser toutes les hypothèses du projet ?"
        )) return;

        state.inputs = Finance.defaults();

        state.residence = Finance.defaults();

        state.buyLater = false;
        state.delay = 5;
        state.occupancyCosts = 0;
        state.homeInsurance = 0;

        state.futureRate = null;
        state.futureEquity = null;
        state.futureYears = null;
        refreshDraft();
        closeSettings();

        recalculate();

        notify("Projet réinitialisé");
    }


    /* =====================================================
       06 — NAVIGATION
       ===================================================== */

    function showPage(page, scroll = true) {

        state.page = page;

        $$("[data-page]").forEach(button => {

            const active = button.dataset.page === page;

            button.classList.toggle("active", active);

            button.setAttribute(
                "aria-selected",
                String(active)
            );
        });

        ["summary", "analysis", "strategy"].forEach(key => {

            const element = $(`page-${key}`);

            if (element) {
                element.hidden = key !== page;
            }
        });

        renderCurrentPage();

        if (scroll) {
            window.scrollTo({
                top: 0,
                behavior: "instant"
            });
        }
    }

    function showAnalysis(section) {

        state.analysis = section;

        $$("[data-analysis]").forEach(button => {

            button.classList.toggle(
                "active",
                button.dataset.analysis === section
            );
        });

        ["performance", "risk", "optimization"]
            .forEach(key => {

                const element =
                    $(`analysis-${key}`) ||
                    $(`analysis-section-${key}`);

                if (element) {
                    element.hidden = key !== section;
                }
            });

        renderAnalysis();
    }


    /* =====================================================
       07 — COMPOSANTS FINANCIERS
       ===================================================== */

    function row(label, value, type = "", metric = "") {

        return `
            <div class="statement-row ${escape(type)}">

                <span class="statement-label">

                    ${escape(label)}

                    ${metric ? `
                        <button
                            type="button"
                            class="metric-help"
                            data-metric="${escape(metric)}"
                            aria-label="Comprendre ${escape(label)}"
                        >?</button>
                    ` : ""}

                </span>

                <span class="statement-value">
                    ${escape(value)}
                </span>

            </div>
        `;
    }

    function statement(title, rows, note = "") {

        return `
            <div class="statement">

                ${title ? `
                    <h3 class="statement-title">
                        ${escape(title)}
                    </h3>
                ` : ""}

                ${rows.map(r => {

                    if (r.group) {

                        return `
                            <div class="statement-group">
                                ${escape(r.group)}
                            </div>
                        `;
                    }

                    return row(...r);

                }).join("")}

                ${note ? `
                    <p class="statement-note">
                        ${escape(note)}
                    </p>
                ` : ""}

            </div>
        `;
    }

    function interpretation(items, title = "Ce que cela signifie") {

        return `
            <div class="interpretation">

                <h3>${escape(title)}</h3>

                <ul>
                    ${items.map(item => `
                        <li>${escape(item)}</li>
                    `).join("")}
                </ul>

            </div>
        `;
    }

    function table(headers, rows) {

        return `
            <div class="table-container">

                <table class="financial-table">

                    <thead>
                        <tr>
                            ${headers.map(header => `
                                <th scope="col">
                                    ${escape(header)}
                                </th>
                            `).join("")}
                        </tr>
                    </thead>

                    <tbody>

                        ${rows.map(r => {

                            const cells = Array.isArray(r)
                                ? r
                                : r.cells;

                            const type = Array.isArray(r)
                                ? ""
                                : r.type || "";

                            return `
                                <tr class="${escape(type)}">

                                    ${cells.map(cell => `
                                        <td>${escape(cell)}</td>
                                    `).join("")}

                                </tr>
                            `;

                        }).join("")}

                    </tbody>

                </table>

            </div>
        `;
    }

    function chapter(number, title, description, content) {

        return `
            <section class="financial-section">

                <div class="section-heading">

                    <span class="section-number">
                        ${escape(number)}
                    </span>

                    <div>
                        <h2>${escape(title)}</h2>
                        <p>${escape(description)}</p>
                    </div>

                </div>

                ${content}

            </section>
        `;
    }


    /* =====================================================
       08 — DÉFINITIONS DES INDICATEURS
       ===================================================== */

    const METRICS = {

        irr: {

            title: "Taux de rendement interne",

            paragraphs: [

                "Le TRI mesure le rendement annualisé des capitaux personnels engagés dans le projet.",

                "Il prend en compte l'apport, les flux mensuels et la valeur nette terminale.",

                "Lorsque l'unicité du TRI ne peut être établie, la VAN est privilégiée."

            ]

        },

        van: {

            title: "Valeur actuelle nette",

            paragraphs: [

                "La VAN actualise tous les flux futurs au rendement annuel exigé.",

                "Une VAN positive indique que le projet dépasse ce rendement cible selon les hypothèses retenues.",

                "Une VAN négative ne signifie pas nécessairement une perte nominale."

            ]

        },

        noi: {

            title: "Net Operating Income",

            paragraphs: [

                "Le NOI correspond aux loyers encaissés diminués des charges d'exploitation.",

                "Il exclut les intérêts, le remboursement du capital, l'assurance emprunteur et les travaux exceptionnels."

            ]

        },

        dscr: {

            title: "Debt Service Coverage Ratio",

            paragraphs: [

                "DSCR = NOI / service de la dette.",

                "Un ratio inférieur à 1 signifie que les revenus nets d'exploitation ne couvrent pas entièrement les échéances bancaires.",

                "Les travaux exceptionnels ne sont pas inclus dans cet indicateur."

            ]

        },

        ltv: {

            title: "Loan to Value",

            paragraphs: [

                "La LTV rapporte la dette initiale à la valeur de marché du bien.",

                "Elle mesure le niveau d'endettement par rapport à la valeur de la garantie."

            ]

        },

        gain: {

            title: "Enrichissement net",

            paragraphs: [

                "Valeur nette terminale + cash-flows cumulés − apport initial.",

                "Le remboursement du capital n'est pas déduit une seconde fois : il réduit déjà la dette restante.",

                "Cet indicateur est nominal et avant fiscalité immobilière."

            ]

        },

        alternative: {

            title: "Avantage immobilier / placement",

            paragraphs: [

                "Le simulateur compare deux stratégies mobilisant exactement les mêmes capitaux personnels aux mêmes dates.",

                "Dans la stratégie financière, l'apport initial et chaque effort de trésorerie immobilier sont investis au taux de placement choisi.",

                "Dans la stratégie immobilière, les excédents de trésorerie sont également capitalisés à ce même taux.",

                "L'écart final est positif lorsque l'immobilier crée davantage de patrimoine que le placement alternatif.",

                "La comparaison ne signifie pas que les deux stratégies présentent le même risque ou la même liquidité."

            ]

        },

        leverage: {

            title: "Effet de levier bancaire",

            paragraphs: [

                "Écart entre le TRI des capitaux personnels et le TRI économique du bien sans financement bancaire.",

                "Un écart positif traduit une amélioration du rendement annualisé grâce à la structure de financement.",

                "Le levier peut améliorer le rendement tout en dégradant la trésorerie."

            ]

        },

        caprate: {

            title: "Taux de capitalisation",

            paragraphs: [

                "Cap Rate = NOI de première année / valeur de marché du bien.",

                "Il permet de comparer le rendement opérationnel du bien à celui d'actifs immobiliers comparables."

            ]

        },

        reserve: {

            title: "Réserve de trésorerie nécessaire",

            paragraphs: [

                "Montant nécessaire pour absorber le déficit cumulé maximal des flux mensuels.",

                "Le calcul suppose que l'épargne personnelle disponible est conservée et mobilisable.",

                "Il ne constitue pas une garantie contre tous les risques futurs."

            ]

        },

        cashflow: {

            title: "Cash-flow immobilier",

            paragraphs: [

                "Loyers encaissés − charges − travaux exceptionnels − échéances bancaires.",

                "Il mesure les liquidités réellement générées ou consommées par le projet.",

                "Un cash-flow négatif peut coexister avec un enrichissement patrimonial positif."

            ]

        }

    };

    function openMetric(key) {

        const metric = METRICS[key];

        if (!metric) return;

        let dialog = $("metric-dialog");

        if (!dialog) {

            dialog = document.createElement("dialog");

            dialog.id = "metric-dialog";
            dialog.className = "metric-dialog";

            document.body.appendChild(dialog);
        }

        dialog.innerHTML = `

            <div class="dialog-header">

                <h2>${escape(metric.title)}</h2>

                <button
                    type="button"
                    class="icon-button"
                    aria-label="Fermer"
                    id="close-metric-dialog"
                >×</button>

            </div>

            <div id="metric-dialog-content">

                ${metric.paragraphs.map(p =>
                    `<p>${escape(p)}</p>`
                ).join("")}

            </div>
        `;

        bind("close-metric-dialog", "click", () => {
            dialog.close();
        });

        if (typeof dialog.showModal === "function") {
            if (!dialog.open) dialog.showModal();
        }
    }


    /* =====================================================
       09 — SYNTHÈSE DU PROJET
       ===================================================== */

    function renderSummary() {

        const p = state.inputs;

        const analysis = state.result;

        const a = analysis.result;

        const personal = analysis.personal;

        setKpi("kpi-net-wealth", signed(a.gain));

        setKpi("kpi-cashflow", monthly(a.cf_month));

        setKpi("kpi-irr", percent(a.irr));

        setKpi("kpi-equity", money(a.equity));
        setKpi("kpi-property-net", money(a.exit));

        html("project-identity", p.city || p.surface ? `
            <p class="caption">

                ${escape(p.city)}

                ${p.surface ? ` · ${number(p.surface)} m²` : ""}

                · Détention ${p.horizon} ans

            </p>
        ` : "");

        renderAcquisition();

        renderOperating();

        renderWealth();

        renderPersonal();

        renderFunding();

        requestCharts();
    }

    function renderAcquisition() {

        const a = state.result.result;

        const content = `

            <div class="two-columns">

                ${statement("Emplois", [

                    ["Prix d'acquisition", money(a.price)],

                    ["Frais d'acquisition", money(a.notary)],

                    ["Frais d'agence", money(a.agency)],

                    ["Travaux initiaux", money(a.works)],

                    ["Mobilier et équipements", money(a.furniture)],

                    [
                        "Coût immobilier",
                        money(a.acquisition_cost),
                        "subtotal"
                    ],

                    ["Frais bancaires et garantie", money(a.bank)],

                    ["Coût total du projet", money(a.total), "total"]

                ])}

                ${statement("Ressources", [

                    ["Apport personnel", money(a.equity)],

                    ["Emprunt bancaire", money(a.debt)],

                    ["Financement total", money(a.total), "total"],

                    { group: "Valorisation" },

                    ["Prix d'achat au m²", money(a.price_per_sqm)],

                    ["Coût total au m²", money(a.total_per_sqm)],

                    ["Valeur de marché après travaux", money(a.market)],

                    ["LTV initiale", percent(a.ltv), "", "ltv"]

                ])}

            </div>

        `;

        html("acquisition-statement", content);

        html("financing-statement", statement(
            "Conditions du financement",
            [

                ["Capital emprunté", money(a.debt)],

                [
                    "Mensualité hors assurance",
                    money(a.payment)
                ],

                [
                    "Assurance emprunteur — premier mois",
                    money(a.ins)
                ],

                [
                    "Mensualité initiale totale",
                    money(a.payment + a.ins),
                    "subtotal"
                ],

                [
                    "Intérêts sur la durée du crédit",
                    money(a.interest_contract)
                ],

                [
                    "Assurance sur la durée du crédit",
                    money(a.insurance_contract)
                ],

                [
                    "Coût total du crédit, frais inclus",
                    money(
                        a.interest_contract +
                        a.insurance_contract +
                        a.bank
                    ),
                    "total"
                ]

            ]
        ));
    }

    function renderOperating() {

        const p = state.inputs;

        const a = state.result.result;

        const s = Finance.periodStatement(
            p,
            a,
            state.period
        );

        const periodLabels = {

            monthly: "Moyenne mensuelle — année 1",

            annual: "Année 1",

            cumulative: `Cumul sur ${p.horizon} ans`

        };

        const rows = [

            { group: "Revenus locatifs" },

            ["Loyers potentiels", money(s.potential)],

            ["Vacance et délai de mise en location", signed(-s.vacancy)],

            ["Loyers encaissés", money(s.rent), "subtotal"],

            { group: "Charges d'exploitation" }

        ];

        if (state.showDetails) {

            s.expenses.forEach(([label, amount]) => {

                rows.push([
                    label,
                    signed(-amount),
                    "indented"
                ]);
            });
        }

        rows.push(

            ["Total des charges", signed(-s.opex)],

            ["Revenu net d'exploitation (NOI)", signed(s.noi), "subtotal", "noi"],

            { group: "Financement" },

            ["Capital remboursé", signed(-s.principal)],

            ["Intérêts bancaires", signed(-s.interest)],

            ["Assurance emprunteur", signed(-s.insurance)],

            ["Service de la dette", signed(-s.service), "subtotal"],

            ["Travaux exceptionnels", signed(-s.capex)],

            ["Cash-flow net", signed(s.cash), "total", "cashflow"]

        );

        html("operating-statement", `

            <div class="section-toolbar">

                <div class="segmented-control">

                    ${[
                        ["monthly", "Mensuel"],
                        ["annual", "Annuel"],
                        ["cumulative", "Cumulé"]
                    ].map(([key, label]) => `

                        <button
                            type="button"
                            data-period="${key}"
                            class="${state.period === key ? "active" : ""}"
                        >
                            ${label}
                        </button>

                    `).join("")}

                </div>

                <label class="checkbox-label">

                    <input
                        type="checkbox"
                        id="show-expense-details"
                        ${state.showDetails ? "checked" : ""}
                    >

                    Détailler les charges

                </label>

            </div>

            ${statement(periodLabels[state.period], rows)}

            ${interpretation([

                a.cf_month < 0
                    ? `Le projet nécessite en moyenne ${money(-a.cf_month)} par mois la première année.`
                    : `Le projet génère en moyenne ${money(a.cf_month)} par mois la première année.`,

                a.post_cf !== null
                    ? `Après extinction du crédit, le cash-flow mensuel projeté est de ${signed(a.post_cf)}.`
                    : "Le cash-flow après remboursement du crédit n'est pas disponible sur la projection.",

                "Le capital remboursé constitue une sortie de trésorerie mais pas une charge économique."

            ])}

        `);

        bind("show-expense-details", "change", event => {

            state.showDetails = event.target.checked;

            renderOperating();
        });
    }

    function renderWealth() {

        const p = state.inputs;

        const a = state.result.result;

        const bridge = state.result.economic_bridge;

        const maximum = Math.max(
            1,
            ...bridge.rows.map(r => Math.abs(r[1]))
        );

        html("wealth-statement", `

            ${statement(`Bilan patrimonial à ${p.horizon} ans`, [

                ["Valeur du bien", money(a.value)],

                ["Capital restant dû", signed(-a.remaining)],

                ["Frais de revente", signed(-a.sale_fee)],

                ["Indemnité de remboursement anticipé", signed(-a.ira)],

                ["Valeur nette terminale", signed(a.exit), "subtotal"],

                { group: "Capitaux personnels" },

                ["Apport initial", signed(-a.equity)],

                ["Efforts de trésorerie cumulés", signed(-a.effort)],

                [
                    "Capitaux personnels engagés hors sortie",
                    signed(-a.equity - a.effort),
                    "subtotal"
                ],

                ["Excédents de trésorerie encaissés", signed(a.distributions)],

                ["Enrichissement net", signed(a.gain), "total", "gain"]

            ])}

            <details class="detail-panel">

                <summary>Origine économique du gain</summary>

                <div>

                    ${bridge.rows.map(([label, value]) => `

                        <div class="chart-row">

                            <span>${escape(label)}</span>

                            <div class="chart-track">

                                <div
                                    class="chart-fill ${value < 0 ? "negative-fill" : ""}"
                                    style="width:${Math.abs(value) / maximum * 100}%"
                                ></div>

                            </div>

                            <span class="chart-amount ${color(value)}">
                                ${signed(value)}
                            </span>

                        </div>

                    `).join("")}

                    ${statement("", [

                        ["Contributions positives", signed(bridge.positive)],

                        ["Contributions négatives", signed(bridge.negative)],

                        ["Enrichissement net", signed(bridge.total), "total"]

                    ])}

                </div>

            </details>

            ${interpretation([

                `Le capital remboursé pendant la détention atteint ${money(a.principal_paid)}.`,

                `Le résultat économique final est de ${signed(a.gain)}, avant fiscalité immobilière.`,

                a.be === null
                    ? "Aucun seuil de gain nominal positif n'est identifié dans la projection."
                    : `Le premier seuil de gain nominal non négatif intervient après ${number(a.be / 12)} an(s).`

            ])}

        `);
    }

    function renderFunding() {
        const a = state.result.result;
        // Contributions effectivement mobilisées pendant la détention.
        const tenant = Math.max(0, a.rent_total - a.distributions);
        const owner = a.equity + a.effort;
        const total = tenant + owner;
        const share = total > 0 ? tenant / total * 100 : 0;
        html("funding-statement", total > 0 ? `
            <section class="visual-block">
                <h3>Qui finance votre investissement ?</h3>
                <p class="visual-note">Apport et dépenses couvertes pendant ${state.inputs.horizon} ans, hors sortie.</p>
                <div class="visual-total">${money(total)}</div>
                <div class="contribution-bar" role="img" aria-label="Locataire ${percent(share)}, propriétaire ${percent(100-share)}">
                    <div class="contribution-tenant" style="width:${share}%">${share >= 15 ? percent(share) : ""}</div>
                    <div class="contribution-owner" style="width:${100-share}%">${100-share >= 15 ? percent(100-share) : ""}</div>
                </div>
                <div class="contribution-labels">
                    <div><span>Locataire · ${percent(share)}</span><strong>${money(tenant)}</strong><small>Loyers mobilisés</small></div>
                    <div><span>Vous · ${percent(100-share)}</span><strong>${money(owner)}</strong><small>Apport et efforts cumulés</small></div>
                </div>
                <p class="visual-note">${owner > 0 ? `Pour 1 € engagé personnellement, ${(tenant/owner).toLocaleString("fr-FR", {minimumFractionDigits:2, maximumFractionDigits:2}) + " €"} environ proviennent du locataire.` : "Aucun apport ni effort personnel sur cette période."} Les excédents distribués sont exclus. Le crédit restant dû et les flux de sortie ne sont pas inclus.</p>
            </section>` : "");
    }

    function renderPersonal() {

        const b = state.result.personal;

        const bank = state.result.borrowing;

        html("personal-statement", `

            ${statement("Budget personnel mensuel", [

                ["Revenus nets avant impôt", money(b.salary)],

                ["Impôt sur le revenu", signed(-b.tax_income)],

                ["Dépenses courantes", signed(-b.living)],

                ["Logement personnel", signed(-b.housing)],

                ["Autres crédits", signed(-b.other_loans)],

                ["Épargne avant projet", signed(b.savings_before), "subtotal"],

                ["Cash-flow immobilier", signed(b.project_cashflow)],

                ["Épargne après projet", signed(b.savings_after), "total"]

            ])}

            <div class="two-columns">

                ${statement("Liquidités", [

                    ["Liquidités initiales", money(b.initial_liquidity)],

                    ["Apport immobilier", signed(-b.equity)],

                    ["Liquidités restantes", signed(b.remaining_liquidity), "subtotal"],

                    ["Réserve minimale", signed(-b.minimum_reserve)],

                    ["Liquidités disponibles hors réserve", signed(b.available_liquidity), "total"]

                ])}

                ${statement("Capacité bancaire indicative", [

                    ["Revenus locatifs retenus", money(bank.recognized_rent)],

                    ["Taux d'endettement après projet", percent(bank.debt_ratio)],

                    ["Mensualité supplémentaire possible", money(bank.remaining_payment)],

                    ["Capacité d'emprunt résiduelle", money(bank.capital), "total"]

                ], "Calcul indicatif, sous réserve des critères propres à la banque.")}

            </div>

            ${interpretation([

                b.savings_after < 0
                    ? `Le budget personnel présente un déficit mensuel de ${money(-b.savings_after)} après investissement.`
                    : `La capacité d'épargne mensuelle après investissement est de ${money(b.savings_after)}.`,

                b.available_liquidity < 0
                    ? "Les liquidités déclarées ne permettent pas de financer l'apport tout en conservant la réserve souhaitée."
                    : `Il reste ${money(b.available_liquidity)} de liquidités au-delà de la réserve minimale.`

            ])}

        `);
    }


    /* =====================================================
       10 — ANALYSE FINANCIÈRE
       ===================================================== */

    function renderAnalysis() {

        renderDiagnostic();

        if (state.analysis === "performance") {
            renderPerformance();
        }

        if (state.analysis === "risk") {
            renderRisk();
        }

        if (state.analysis === "optimization") {
            renderOptimization();
        }

        requestCharts();
    }

    function renderDiagnostic() {

        const p = state.inputs;

        const d = state.result;

        const a = d.result;

        const items = [

            a.van >= 0
                ? `Le projet atteint le rendement exigé de ${percent(p.required_return)}.`
                : `Le projet n'atteint pas le rendement exigé de ${percent(p.required_return)}.`,

            a.cf_month < 0
                ? `Un effort mensuel moyen de ${money(-a.cf_month)} est nécessaire la première année.`
                : `Le projet dégage un excédent mensuel moyen de ${money(a.cf_month)}.`,

            d.flat.van < 0
                ? "Sans appréciation du bien, le rendement cible n'est pas atteint."
                : "Le rendement cible reste atteint sans appréciation du bien.",

            d.alternative.difference >= 0
                ? `L'immobilier devance le placement alternatif de ${money(d.alternative.difference)} à l'horizon choisi.`
                : `Le placement alternatif devance l'immobilier de ${money(-d.alternative.difference)} à l'horizon choisi.`

        ];

        html("analysis-diagnostic", `

            <div class="diagnostic-grid">

                ${[

                    ["VAN au rendement exigé", signed(a.van)],

                    ["TRI investisseur", percent(a.irr)],

                    ["Cash-flow mensuel", signed(a.cf_month)],

                    ["VAN sans appréciation", signed(d.flat.van)]

                ].map(([label, value]) => `

                    <div class="diagnostic-item">

                        <span class="caption">${label}</span>

                        <strong>${value}</strong>

                    </div>

                `).join("")}

            </div>

            ${interpretation(items, "Lecture du projet")}

        `);
    }

    function renderPerformance() {

        const p = state.inputs;

        const a = state.result.result;

        const alt = state.result.alternative;

        html("leverage-statement", `

            ${statement("Performance économique du bien", [

                ["Rendement brut sur coût total", percent(a.gross_yield)],

                ["Rendement net sur coût immobilier", percent(a.net_yield)],

                ["Taux de capitalisation", percent(a.cap_rate), "", "caprate"],

                ["NOI annuel", money(a.noi), "", "noi"],

                ["Couverture du service de la dette", multiple(a.dscr), "", "dscr"],

                ["LTV initiale", percent(a.ltv), "", "ltv"]

            ])}

            ${statement("Effet du financement bancaire", [

                ["TRI économique sans dette", percent(a.asset_irr)],

                ["TRI des capitaux personnels", percent(a.irr), "", "irr"],

                [
                    "Effet de levier",
                    valid(a.leverage_spread)
                        ? number(a.leverage_spread) + " pts"
                        : "—",
                    "subtotal",
                    "leverage"
                ],

                ["TRI réel après inflation", percent(a.real_irr)],

                ["Money Multiple", multiple(a.multiple)],

                ["VAN au rendement exigé", signed(a.van), "total", "van"]

            ])}

            ${interpretation([

                a.leverage_spread === null
                    ? "Le TRI ne permet pas d'établir un effet de levier fiable dans cette configuration."
                    : a.leverage_spread > 0
                        ? `Le financement améliore le TRI de ${number(a.leverage_spread)} points.`
                        : `Le financement n'améliore pas le TRI : écart de ${number(a.leverage_spread)} points.`,

                a.dscr === null
                    ? "Le DSCR n'est pas applicable en l'absence de service de la dette."
                    : a.dscr < 1
                        ? "Les revenus nets d'exploitation ne couvrent pas intégralement les échéances bancaires."
                        : "Les revenus nets d'exploitation couvrent les échéances bancaires.",

                "La performance économique et la capacité à supporter les sorties de trésorerie doivent être analysées séparément."

            ])}

        `);

        html("alternative-statement", `

            ${statement("Immobilier ou placement financier ?", [

                ["Rendement du placement alternatif", percent(alt.rate)],

                ["Capitaux personnels mobilisés", money(alt.contributed), "subtotal"],

                { group: "Stratégie immobilière" },

                ["Valeur immobilière nette", signed(alt.property_net)],

                ["Excédents locatifs capitalisés", money(alt.invested_surplus)],

                ["Patrimoine final immobilier", signed(alt.property_wealth), "subtotal"],

                { group: "Stratégie financière" },

                ["Patrimoine final du placement", signed(alt.alternative), "subtotal"],

                ["Avantage immobilier / placement", signed(alt.difference), "total", "alternative"]

            ])}

            ${interpretation([

                alt.difference >= 0
                    ? `À capitaux personnels identiques, l'immobilier crée ${money(alt.difference)} de patrimoine supplémentaire.`
                    : `À capitaux personnels identiques, le placement financier crée ${money(-alt.difference)} de patrimoine supplémentaire.`,

                `Le placement alternatif capitalise l'apport et les efforts mensuels au taux de ${percent(alt.rate)}.`,

                "Les risques, la liquidité et la fiscalité des deux stratégies ne sont pas nécessairement comparables."

            ])}

        `);
    }


    /* =====================================================
       11 — RISQUES ET ROBUSTESSE
       ===================================================== */

    function renderRisk() {

        const p = state.inputs;

        const parent =
            $("risk-controls") ||
            ensureContainer("risk-controls", "analysis-risk");

        if (parent) {

            parent.innerHTML = `

                <details class="detail-panel">

                    <summary>Hypothèses des stress tests</summary>

                    <div class="form-grid">

                        ${[

                            ["start", "Début du stress (mois après achat)", 0, p.horizon * 12 - 1],

                            ["months", "Vacance totale (mois)", 0, p.horizon * 12],

                            ["rent_cut", "Baisse des loyers (%)", 0, 100],

                            ["cost_up", "Hausse des charges fixes (%)", 0, 1000],

                            ["works", "Travaux imprévus (€)", 0, 10000000],

                            ["exit_cut", "Décote immobilière (%)", 0, 99]

                        ].map(([key, label, min, max]) => `

                            <div class="form-field">

                                <label for="risk-${key}">
                                    ${label}
                                </label>

                                <input
                                    type="number"
                                    id="risk-${key}"
                                    min="${min}"
                                    max="${max}"
                                    value="${state.risk[key]}"
                                    step="1"
                                >

                            </div>

                        `).join("")}

                        <button
                            type="button"
                            class="button-primary"
                            id="apply-risk"
                        >
                            Actualiser les scénarios
                        </button>

                    </div>

                </details>

            `;

            bind("apply-risk", "click", () => {

                try {

                    const next = { ...state.risk };

                    Object.keys(next).forEach(key => {

                        const element = $(`risk-${key}`);

                        if (element) {
                            next[key] = readField(element);
                        }
                    });

                    Finance.riskAnalysis(p, next);

                    state.risk = next;
                    persist();
                    renderRisk();

                    requestCharts();

                } catch (error) {
                    notify(error.message);
                }
            });
        }

        const shock = {

            ...state.risk,

            start: Math.min(
                state.risk.start,
                p.horizon * 12 - 1
            )

        };

        shock.months = Math.min(
            shock.months,
            p.horizon * 12 - shock.start
        );

        const risk = Finance.riskAnalysis(p, shock);

        state.riskResult = risk;

        const maximum = Math.max(
            1,
            ...risk.sensitivity.map(
                r => Math.abs(r.delta_van)
            )
        );

        const sensitivity = `

            <h3>Impact des risques sur la VAN</h3>

            ${risk.sensitivity.map(r => `

                <div class="chart-row">

                    <span>${escape(r.label)}</span>

                    <div class="chart-track">

                        <div
                            class="chart-fill ${r.delta_van < 0 ? "negative-fill" : ""}"
                            style="width:${Math.abs(r.delta_van) / maximum * 100}%"
                        ></div>

                    </div>

                    <span class="chart-amount">
                        ${signed(r.delta_van)}
                    </span>

                </div>

            `).join("")}

            ${interpretation([

                `Le choc le plus défavorable parmi ceux testés est : ${risk.sensitivity[0].label}.`,

                `Son impact sur la VAN est de ${signed(risk.sensitivity[0].delta_van)}.`,

                "Chaque risque est testé indépendamment dans ce graphique."

            ])}

        `;

        const sensitivityTarget =
            $("risk-sensitivity") ||
            ensureContainer("risk-sensitivity", "analysis-risk");

        if (sensitivityTarget) {
            sensitivityTarget.innerHTML = sensitivity;
        }

        const scenarios = risk.scenarios;

        const scenarioContent = `

            <h3>Résistance aux scénarios combinés</h3>

            ${table(
                ["Indicateur", ...scenarios.map(s => s.label)],
                [

                    [
                        "Cash-flow mensuel — an 1",
                        ...scenarios.map(s => signed(s.cashflow))
                    ],

                    [
                        "Mois le plus défavorable",
                        ...scenarios.map(s => signed(s.worst_month))
                    ],

                    [
                        "TRI investisseur",
                        ...scenarios.map(s => percent(s.irr))
                    ],

                    {
                        cells: [
                            "VAN",
                            ...scenarios.map(s => signed(s.van))
                        ],
                        type: "subtotal"
                    },

                    {
                        cells: [
                            "Enrichissement net",
                            ...scenarios.map(s => signed(s.gain))
                        ],
                        type: "subtotal"
                    },

                    [
                        "Réserve personnelle nécessaire",
                        ...scenarios.map(s => money(s.reserve))
                    ]

                ]
            )}

            ${interpretation([

                scenarios[1].van >= 0
                    ? "Le scénario prudent conserve une VAN positive au rendement exigé."
                    : "Le scénario prudent ne permet plus d'atteindre le rendement exigé.",

                scenarios[2].gain >= 0
                    ? "Le scénario dégradé conserve un gain nominal positif."
                    : `Le scénario dégradé entraîne une perte nominale de ${money(-scenarios[2].gain)}.`,

                "Les scénarios combinés sont des simulations déterministes, pas des probabilités de perte."

            ])}

        `;

        const scenarioTarget =
            $("risk-scenarios") ||
            ensureContainer("risk-scenarios", "analysis-risk");

        if (scenarioTarget) {
            scenarioTarget.innerHTML = scenarioContent;
        }

        const d = state.result;

        const available = d.personal.available_liquidity;

        const needed = scenarios[2].reserve;

        const reserveContent = `

            ${statement("Capacité à absorber le scénario dégradé", [

                ["Liquidités après apport", signed(d.personal.remaining_liquidity)],

                ["Réserve minimale souhaitée", signed(-p.minimum_reserve)],

                ["Liquidités mobilisables", signed(available), "subtotal"],

                ["Réserve nécessaire sous stress", signed(-needed), "", "reserve"],

                ["Marge de liquidité", signed(available - needed), "total"]

            ])}

            ${interpretation([

                available >= needed
                    ? `La réserve disponible couvre le déficit cumulé simulé, avec une marge de ${money(available - needed)}.`
                    : `Il manque ${money(needed - available)} de liquidités pour absorber ce scénario tout en préservant la réserve minimale.`,

                "Le calcul suppose que l'épargne personnelle disponible est conservée et mobilisable pendant la détention."

            ])}

        `;

        const reserveTarget =
            $("risk-reserve") ||
            ensureContainer("risk-reserve", "analysis-risk");

        if (reserveTarget) {
            reserveTarget.innerHTML = reserveContent;
        }

        renderResale();
    }

    function renderResale() {

        const s = state.result.resale;

        if (!s) return;

        const content = `

            ${statement("Marge de sécurité à la sortie", [

                ["Valeur terminale projetée", money(s.current_value)],

                ["Prix minimal pour éviter une perte nominale", money(s.nominal_price)],

                ["Marge avant perte nominale", signed(s.nominal_margin), "subtotal"],

                ["Prix nécessaire pour atteindre le rendement cible", money(s.target_price)],

                ["Marge au rendement exigé", signed(s.target_margin), "total"]

            ])}

            ${interpretation([

                s.nominal_margin >= 0
                    ? `La valeur de sortie pourrait diminuer de ${money(s.nominal_margin)} avant d'atteindre le seuil de perte nominale.`
                    : `La valeur projetée est inférieure de ${money(-s.nominal_margin)} au seuil de rentabilité nominale.`,

                "Ces seuils supposent que les autres flux du projet restent inchangés."

            ])}

        `;

        const target =
            $("resale-statement") ||
            ensureContainer("resale-statement", "analysis-risk");

        if (target) target.innerHTML = content;
    }


    /* =====================================================
       12 — OPTIMISATION ET NÉGOCIATION
       ===================================================== */

    function renderOptimization() {

        const p = state.inputs;

        const a = state.result.result;

        const target =
            $("optimization-statement") ||
            ensureContainer(
                "optimization-statement",
                "analysis-optimization"
            );

        if (!target) return;

        const checks = state.result.objectives.checks;

        const variants = Finance.optimization(
            p,
            state.optimization
        );

        state.optimizationResult = variants;

        target.innerHTML = `

            <h3>Vos objectifs d'investissement</h3>

            ${table(
                ["Objectif", "Situation actuelle", "Cible", "Résultat"],
                checks.map(check => {

                    const isPercentage =
                        check.label.includes("brut") ||
                        check.label.includes("Autofinancement");

                    const format = isPercentage
                        ? percent
                        : money;

                    return [

                        check.label,

                        format(check.value),

                        format(check.target),

                        check.passed
                            ? "Atteint"
                            : "Non atteint"

                    ];
                })
            )}

            <details class="detail-panel">

                <summary>Paramétrer les leviers de négociation</summary>

                <div class="form-grid">

                    ${[

                        ["price_reduction", "Réduction du prix (€)", 1],

                        ["rent_increase", "Hausse du loyer mensuel (€)", 1],

                        ["rate_reduction", "Baisse du taux (points)", 0.1],

                        ["duration_increase", "Allongement du crédit (ans)", 1],

                        ["equity_increase", "Apport supplémentaire (€)", 1]

                    ].map(([key, label, step]) => `

                        <div class="form-field">

                            <label for="optimization-${key}">
                                ${label}
                            </label>

                            <input
                                id="optimization-${key}"
                                type="number"
                                min="0"
                                step="${step}"
                                value="${state.optimization[key]}"
                            >

                        </div>

                    `).join("")}

                    <button
                        type="button"
                        class="button-primary"
                        id="apply-optimization"
                    >
                        Comparer les leviers
                    </button>

                </div>

            </details>

            <h3>Impact des leviers de négociation</h3>

            ${table(
                ["Levier", "Δ Cash-flow / mois", "Δ VAN", "Δ Apport"],
                variants.map(v => [

                    v.label,

                    signed(v.delta_cashflow),

                    signed(v.delta_van),

                    signed(v.delta_equity)

                ])
            )}

            ${interpretation([

                "La variation de cash-flow mesure l'amélioration de la trésorerie mensuelle.",

                "La variation de VAN mesure la création de valeur au rendement exigé.",

                "Une hausse d'apport peut améliorer la trésorerie sans être le meilleur usage du capital disponible.",

                "La négociation du prix suppose une valeur de marché inchangée."

            ])}

            <details class="detail-panel">

                <summary>Calculer le loyer minimal nécessaire</summary>

                <div>

                    <p class="section-description">
                        Recherche du loyer permettant de satisfaire
                        simultanément les objectifs renseignés.
                    </p>

                    <button
                        type="button"
                        class="button-primary"
                        id="calculate-required-rent"
                    >
                        Calculer le seuil
                    </button>

                    <div id="required-rent-result"></div>

                </div>

            </details>

        `;

        bind("apply-optimization", "click", () => {

            try {

                const next = { ...state.optimization };

                Object.keys(next).forEach(key => {

                    next[key] = readField(
                        $(`optimization-${key}`)
                    );
                });

                Finance.optimization(p, next);

                state.optimization = next;
                persist();
                renderOptimization();
                requestCharts();

            } catch (error) {
                notify(error.message);
            }
        });

        bind("calculate-required-rent", "click", () => {

            try {

                const required = Finance.requiredRent(p);

                html("required-rent-result", statement("", [

                    ["Loyer actuel", money(p.rent)],

                    [
                        "Loyer minimal requis",
                        required === null
                            ? "Objectifs incompatibles"
                            : money(required),
                        "total"
                    ],

                    [
                        "Écart avec le loyer actuel",
                        required === null
                            ? "—"
                            : signed(required - p.rent)
                    ]

                ]));

            } catch (error) {
                notify(error.message);
            }
        });
    }


    /* =====================================================
       13 — HYPOTHÈSES DE RÉSIDENCE PRINCIPALE
       ===================================================== */

    function renderResidenceSettings() {

        const p = state.residence;

        const sections = [

            [
                "Acquisition de la résidence principale",

                [

                    "price",
                    "surface",
                    "notary",
                    "acquisition_fee",
                    "agency",
                    "works",
                    "furniture",
                    "market_before_works",
                    "market_value"

                ]
            ],

            [
                "Financement",

                [

                    "equity",
                    "bank",
                    "years",
                    "rate",
                    "insurance",
                    "insurance_on_balance",
                    "ira"

                ]
            ],

            [
                "Détention et valorisation",

                [

                    "charges",
                    "tax",
                    "upkeep",
                    "extra_annual",
                    "cost_growth",
                    "exceptional",
                    "exceptional_year",
                    "growth",
                    "sale_fee"

                ]
            ]

        ];

        const definitions = Object.values(FIELDS)
            .flat()
            .filter(f => f.key);

        html("residence-settings", `

            <div class="section-toolbar">

                <button
                    type="button"
                    class="button-secondary"
                    id="copy-rental-property"
                >
                    Reprendre les hypothèses du bien locatif
                </button>

            </div>

            ${sections.map(([title, keys]) => `

                <details class="detail-panel">

                    <summary>${escape(title)}</summary>

                    <div class="form-grid">

                        ${keys.map(key => {

                            const f = definitions.find(
                                item => item.key === key
                            );

                            return f
                                ? fieldHtml(f, p, "residence")
                                : "";

                        }).join("")}

                    </div>

                </details>

            `).join("")}

            <details class="detail-panel">

                <summary>Charges d'occupation personnelles</summary>

                <div class="form-grid">

                    ${fieldHtml(
                        field(
                            "occupancy_costs",
                            "Énergie, eau et charges d'occupation",
                            "€/mois"
                        ),
                        { occupancy_costs: state.occupancyCosts },
                        "residence"
                    )}

                    ${fieldHtml(
                        field(
                            "home_insurance",
                            "Assurance habitation",
                            "€/an"
                        ),
                        { home_insurance: state.homeInsurance },
                        "residence"
                    )}

                </div>

            </details>

            <button
                type="button"
                class="button-primary"
                id="apply-residence"
            >
                Actualiser la comparaison
            </button>

        `);

        bind("copy-rental-property", "click", () => {

            state.residence = JSON.parse(
                JSON.stringify(state.inputs)
            );

            renderStrategy();
        });

        bind("apply-residence", "click", () => {

            try {

                collectResidence();

                renderStrategy();

                persist();

            } catch (error) {
                notify(error.message);
            }
        });
    }

    function collectResidence() {

        const next = { ...state.residence };

        $("residence-settings")
            ?.querySelectorAll("[data-field]")
            .forEach(element => {

                const key = element.dataset.field;

                const value = readField(element);

                if (key === "occupancy_costs") {
                    state.occupancyCosts = value;
                } else if (key === "home_insurance") {
                    state.homeInsurance = value;
                } else {
                    next[key] = value;
                }
            });

        state.residence = Finance.normalize(next);
    }


    /* =====================================================
       14 — STRATÉGIE PATRIMONIALE
       ===================================================== */

    function renderStrategy() {

        renderResidenceSettings();

        html("strategy-options", `

            <details class="detail-panel">

                <summary>Acquisition différée de la résidence principale</summary>

                <div class="form-grid">

                    <label class="checkbox-label form-field full-width">

                        <input
                            type="checkbox"
                            id="buy-later"
                            ${state.buyLater ? "checked" : ""}
                        >

                        Acheter une résidence principale
                        ultérieurement en conservant le locatif

                    </label>

                    ${[

                        ["delay", "Acquisition dans (années)", state.delay, false],

                        ["future-rate", "Taux du futur crédit (%)", state.futureRate, true],

                        ["future-years", "Durée du futur crédit (ans)", state.futureYears, true],

                        ["future-equity", "Apport futur (€)", state.futureEquity, true]

                    ].map(([key, label, value, optional]) => `

                        <div class="form-field">

                            <label for="${key}">
                                ${label}
                            </label>

                            <input
                                id="${key}"
                                type="number"
                                min="${key === "future-years" ? 1 : 0}"
                                step="${key === "future-rate" ? 0.01 : 1}"
                                data-optional="${optional}"
                                value="${value ?? ""}"
                                placeholder="Conditions actuelles"
                            >

                        </div>

                    `).join("")}

                    <button
                        type="button"
                        class="button-primary"
                        id="apply-strategy-options"
                    >
                        Actualiser la stratégie
                    </button>

                </div>

            </details>

        `);

        bind("apply-strategy-options", "click", () => {

            try {

                collectResidence();

                state.buyLater = $("buy-later").checked;

                state.delay = readField($("delay"));

                state.futureRate = readField($("future-rate"));

                state.futureYears = readField($("future-years"));

                state.futureEquity = readField($("future-equity"));

                if (
                    state.buyLater &&
                    state.delay >= state.inputs.horizon
                ) {

                    throw new Error(
                        "L'achat différé doit intervenir avant la fin de la détention."
                    );
                }

                renderStrategy();

                persist();

            } catch (error) {
                notify(error.message);
            }
        });

        const comparison = Finance.residenceStrategies(

            state.inputs,

            state.residence,

            {

                buy_later: state.buyLater,

                delay: state.delay,

                occupancy_costs: state.occupancyCosts,

                home_insurance: state.homeInsurance,

                future_rate: state.futureRate ?? undefined,

                future_years: state.futureYears ?? undefined,

                future_equity: state.futureEquity ?? undefined

            }

        );

        state.strategyResult = comparison;

        const A = comparison.strategies.A;

        const B = comparison.strategies[
            comparison.alternative_key
        ];

        const a = comparison.residence;

        const b = comparison.rental;

        const validComparison =
            state.inputs.price > 0 &&
            state.residence.price > 0;

        const wealth = strategy =>
            strategy.feasible
                ? signed(strategy.final_wealth)
                : "Non finançable";

        let winnerContent = "";

        if (!validComparison) {

            winnerContent = interpretation([

                "Renseignez les caractéristiques du bien locatif et de la résidence principale pour établir la comparaison."

            ], "Hypothèses à compléter");

        } else if (comparison.difference !== null) {

            const difference = comparison.difference;

            const winner = difference > 0.005
                ? B.name
                : difference < -0.005
                    ? A.name
                    : "Stratégies équivalentes";

            winnerContent = `

                <div class="strategy-winner">

                    <p>Patrimoine final le plus élevé</p>

                    <h3>${escape(winner)}</h3>

                    <strong>
                        +${money(Math.abs(difference))}
                    </strong>

                    <p>
                        Écart de patrimoine à
                        ${comparison.horizon} ans,
                        à ressources personnelles identiques.
                    </p>

                </div>

            `;

        } else {

            winnerContent = interpretation([

                "Au moins une stratégie ne respecte pas les contraintes de liquidité ou de réserve minimale.",

                "Le classement patrimonial ne peut pas être établi sur une base comparable."

            ], "Contrainte de financement");

        }

        const content = `

            ${winnerContent}

            ${chapter(
                "01",
                "Patrimoine final",
                "Comparaison à capital initial, budget mensuel et rendement de l'épargne identiques.",
                table(
                    ["Patrimoine", "RP immédiate", B.name],
                    [

                        ["Capital initial commun", money(comparison.initial), money(comparison.initial)],

                        ["Valeur immobilière nette", signed(A.final_property), signed(B.final_property)],

                        ["Épargne financière", A.feasible ? money(A.final_portfolio) : "—", B.feasible ? money(B.final_portfolio) : "—"],

                        {
                            cells: ["Patrimoine total", wealth(A), wealth(B)],
                            type: "total"
                        },

                        ["Réserve respectée", A.feasible ? "Oui" : "Non", B.feasible ? "Oui" : "Non"]

                    ]
                )
            )}

            ${chapter(
                "02",
                "Effort financier personnel",
                "Montants réellement mobilisés pour le logement et les investissements.",
                table(
                    ["Budget", "RP immédiate", B.name],
                    [

                        ["Apport initial", money(A.acquisition[0]), money(B.acquisition[0])],

                        ["Budget mensuel commun", money(comparison.budget), money(comparison.budget)],

                        ["Coût mensuel net — an 1", money(A.monthly_first_year), money(B.monthly_first_year)],

                        {
                            cells: [

                                "Épargne mensuelle — an 1",

                                signed(comparison.budget - A.monthly_first_year),

                                signed(comparison.budget - B.monthly_first_year)

                            ],
                            type: "subtotal"
                        },

                        ["Coût mensuel net — dernière année", money(A.monthly_last_year), money(B.monthly_last_year)],

                        ["Apports ultérieurs", money(Finance.sum(A.acquisition.slice(1))), money(Finance.sum(B.acquisition.slice(1)))],

                        {
                            cells: [

                                "Effort personnel cumulé",

                                money(A.total_personal_outflow),

                                money(B.total_personal_outflow)

                            ],
                            type: "total"
                        }

                    ]
                ) +

                interpretation([

                    "Le loyer personnel est inclus dans la stratégie locative jusqu'à l'éventuelle acquisition de la résidence principale.",

                    "Les échéances de crédit disparaissent après remboursement complet des emprunts.",

                    "Les différences de budget sont investies au même taux de placement financier."

                ])
            )}

            ${chapter(
                "03",
                "Financement du patrimoine immobilier",
                "Distinction entre le capital financé personnellement et celui financé par les locataires.",
                renderStrategyFunding(comparison)
            )}

            ${chapter(
                "04",
                "Capacité d'emprunt",
                "Estimation indicative de la capacité bancaire après chaque acquisition.",
                renderStrategyBorrowing(comparison)
            )}

            <div id="strategy-wealth-chart" class="chart-container"></div>

            <div id="strategy-budget-chart" class="chart-container"></div>

        `;

        const target =
            $("strategy-results") ||
            ensureContainer("strategy-results", "page-strategy");

        if (target) {
            target.innerHTML = content;
        }

        requestCharts();
    }

    function renderStrategyFunding(comparison) {

        const A = comparison.strategies.A;

        const B = comparison.strategies[
            comparison.alternative_key
        ];

        const rp = comparison.residence;

        const rental = comparison.rental;

        const future = comparison.alternative_key === "C"
            ? comparison.future
            : null;

        const personalA =
            rp.equity + rp.principal_paid;

        const personalB =
            rental.equity +
            rental.owner_principal +
            (future
                ? future.equity + future.principal_paid
                : 0);

        const tenantB = rental.tenant_principal;

        const scale = Math.max(
            1,
            personalA,
            personalB + tenantB
        );

        function bar(label, owner, tenant) {

            const total = owner + tenant;

            return `

                <div style="margin:24px 0">

                    <div class="statement-row">

                        <strong>${escape(label)}</strong>

                        <strong>${money(total)}</strong>

                    </div>

                    <div class="stacked-bar"
                        style="width:${total / scale * 100}%">

                        <div class="bar-segment bar-owner"
                            style="width:${total ? owner / total * 100 : 0}%">
                        </div>

                        <div class="bar-segment bar-tenant"
                            style="width:${total ? tenant / total * 100 : 0}%">
                        </div>

                    </div>

                    <p class="caption">

                        Personnel : ${money(owner)}

                        · Locataires : ${money(tenant)}

                    </p>

                </div>

            `;
        }

        return `

            ${bar(A.name, personalA, 0)}

            ${bar(B.name, personalB, tenantB)}

            <div class="chart-legend">

                <span class="legend-item">

                    <span class="legend-dot"></span>

                    Capitaux personnels

                </span>

                <span class="legend-item">

                    <span class="legend-dot"
                        style="background:#86a596"></span>

                    Capital financé par les loyers

                </span>

            </div>

            <p class="statement-note">

                Les montants représentent les apports initiaux
                et le capital remboursé. Les intérêts, assurances
                et charges ne sont pas assimilés à du capital constitué.

            </p>

        `;
    }

    function renderStrategyBorrowing(comparison) {

        const p = state.inputs;

        const hp = state.residence;

        const rp = comparison.residence;

        const rental = comparison.rental;

        const meanService = result =>
            Finance.mean(result.service_series.slice(0, 12));

        const A = Finance.borrowingCapacity(

            p.salary,

            p.other_loans + meanService(rp),

            0,

            p.bank_rent_share,

            p.max_debt_ratio,

            hp.years,

            hp.rate,

            hp.insurance

        );

        const B = Finance.borrowingCapacity(

            p.salary,

            p.other_loans + meanService(rental),

            Finance.mean(rental.rent_series.slice(0, 12)),

            p.bank_rent_share,

            p.max_debt_ratio,

            hp.years,

            hp.rate,

            hp.insurance

        );

        let futureTable = "";

        if (
            comparison.alternative_key === "C" &&
            comparison.future
        ) {

            const month = state.delay * 12;

            const future = comparison.future;

            const remainingRentalPayment =
                rental.service_series[month] || 0;

            const futureRent =
                rental.rent_series[month] || 0;

            const capacity = Finance.borrowingCapacity(

                p.salary,

                p.other_loans + remainingRentalPayment,

                futureRent,

                p.bank_rent_share,

                p.max_debt_ratio,

                future.inputs.years,

                future.inputs.rate,

                future.inputs.insurance

            );

            futureTable = statement(
                "Au moment de l'achat différé",
                [

                    ["Capital nécessaire pour le futur crédit", money(future.debt)],

                    ["Capacité bancaire estimée", money(capacity.capital)],

                    [
                        "Marge de financement bancaire",
                        signed(capacity.capital - future.debt),
                        "total"
                    ]

                ],
                "Estimation à revenus personnels constants. Ce contrôle bancaire est distinct de la faisabilité en trésorerie."
            );
        }

        return table(

            ["Indicateur", "RP immédiate", "Locatif initial"],

            [

                ["Taux d'endettement", percent(A.debt_ratio), percent(B.debt_ratio)],

                ["Mensualité supplémentaire disponible", money(A.remaining_payment), money(B.remaining_payment)],

                {

                    cells: [

                        "Capacité d'emprunt résiduelle",

                        money(A.capital),

                        money(B.capital)

                    ],

                    type: "total"

                }

            ]

        ) + futureTable +

        `<p class="statement-note">
            Les estimations ne constituent pas un accord de crédit.
            Elles ne tiennent pas compte de l'ensemble des critères
            qualitatifs ou réglementaires propres à chaque banque.
        </p>`;
    }


    /* =====================================================
       15 — GRAPHIQUES
       ===================================================== */

    function requestCharts() {

        // Le fichier charts.js sera ajouté
        // à la prochaine étape.

        if (
            window.LolaCharts &&
            typeof window.LolaCharts.render === "function"
        ) {

            window.LolaCharts.render(state);
        }
    }


    /* =====================================================
       16 — SAUVEGARDE
       ===================================================== */

    function persist() {

        // Le fichier storage.js sera ajouté
        // à une étape ultérieure.

        if (
            window.LolaStorage &&
            typeof window.LolaStorage.save === "function"
        ) {

            try {

                window.LolaStorage.save({

                    inputs: state.inputs,

                    residence: state.residence,

                    buyLater: state.buyLater,

                    delay: state.delay,

                    occupancyCosts: state.occupancyCosts,

                    homeInsurance: state.homeInsurance,

                    futureRate: state.futureRate,

                    futureEquity: state.futureEquity,

                    futureYears: state.futureYears,

                    risk: state.risk,

                    optimization: state.optimization

                });

            } catch (error) {
                console.warn("Sauvegarde indisponible", error);
            }
        }
    }

    function restore() {

        if (
            !window.LolaStorage ||
            typeof window.LolaStorage.load !== "function"
        ) return;

        try {

            const saved = window.LolaStorage.load();

            if (!saved) return;

            state.inputs = Finance.normalize(saved.inputs);

            state.residence = Finance.normalize(saved.residence);

            for (const key of [

                "buyLater",
                "delay",
                "occupancyCosts",
                "homeInsurance",
                "futureRate",
                "futureEquity",
                "futureYears"

            ]) {

                if (saved[key] !== undefined) {
                    state[key] = saved[key];
                }
            }

            state.risk = {
                ...state.risk,
                ...saved.risk
            };

            state.optimization = {
                ...state.optimization,
                ...saved.optimization
            };

        } catch (error) {

            console.warn(
                "Impossible de restaurer la simulation",
                error
            );
        }
    }


    /* =====================================================
       17 — RECALCUL CENTRALISÉ
       ===================================================== */

    function renderCurrentPage() {

        if (!state.result) return;

        if (state.page === "summary") {
            renderSummary();
        }

        if (state.page === "analysis") {
            renderAnalysis();
        }

        if (state.page === "strategy") {
            renderStrategy();
        }
    }

    function recalculate() {

        try {

            state.result = Finance.analyze(state.inputs);

            document.body.dataset.theme = "paris";

            renderCurrentPage();

            persist();

        } catch (error) {

            console.error(error);

            notify(
                "Erreur de calcul : " + error.message
            );
        }
    }


    /* =====================================================
       18 — ÉVÉNEMENTS
       ===================================================== */

    bind("open-settings", "click", openSettings);
    bind("start-project", "click", openSettings);
    bind("previous-settings", "click", () => {
        const keys = Object.keys(FIELDS);
        showSettingsSection(keys[Math.max(0, keys.indexOf(state.settings) - 1)]);
    });
    bind("next-settings", "click", () => {
        const keys = Object.keys(FIELDS);
        showSettingsSection(keys[Math.min(keys.length - 1, keys.indexOf(state.settings) + 1)]);
    });

    bind("close-settings", "click", closeSettings);

    bind("apply-settings", "click", applySettings);

    bind("settings-overlay", "click", closeSettings);

    bind("reset-project", "click", resetProject);

    $$("[data-page]").forEach(button => {

        button.addEventListener("click", () => {

            showPage(button.dataset.page);
        });
    });

    $$("[data-settings]").forEach(button => {

        button.addEventListener("click", () => {

            showSettingsSection(
                button.dataset.settings
            );
        });
    });

    $$("[data-analysis]").forEach(button => {

        button.addEventListener("click", () => {

            showAnalysis(
                button.dataset.analysis
            );
        });
    });

    document.addEventListener("click", event => {

        const periodButton =
            event.target.closest("[data-period]");

        if (periodButton) {

            state.period = periodButton.dataset.period;

            renderOperating();
        }

        const metricButton =
            event.target.closest("[data-metric]");

        if (metricButton) {

            openMetric(
                metricButton.dataset.metric
            );
        }
    });

    document.addEventListener("keydown", event => {

        const panel = $("settings-panel");

        if (!panel || panel.hidden || !document.body.classList.contains("settings-open")) return;

        if (event.key === "Escape") {

            closeSettings();

            return;
        }

        // Maintient la navigation clavier
        // dans le panneau ouvert.

        if (event.key === "Tab") {

            const focusable = Array.from(

                panel.querySelectorAll(
                    'button, input, select, textarea, [tabindex="0"]'
                )

            ).filter(element =>
                !element.disabled &&
                element.getClientRects().length > 0
            );

            if (!focusable.length) return;

            const first = focusable[0];

            const last = focusable[focusable.length - 1];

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
            }
        }
    });

    bind("print-project", "click", () => {
        window.print();
    });


    /* =====================================================
       19 — INITIALISATION
       ===================================================== */

    window.LolaApp = {

        state,

        recalculate,

        showPage,

        openSettings,

        closeSettings,
        showSettingsSection,
        refreshDraft,
        persist,
        restore,

        format: {

            money,

            signed,

            percent,

            number,

            multiple

        }

    };

    restore();
    refreshDraft();

    if ($("settings-panel")) {
        $("settings-panel").hidden = mobileSettings.matches;
    }

    if ($("settings-overlay")) {
        $("settings-overlay").hidden = true;
    }

    text("app-version", "LOLA Web V4.1");

    recalculate();

    showPage("summary", false);

});
