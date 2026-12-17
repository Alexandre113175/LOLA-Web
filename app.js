/* =========================================================
 LOLA — IMMOBILIER & PATRIMOINE
 Interface et interactions
 Web V6
 ========================================================= */
"use strict";
document.addEventListener("DOMContentLoaded", () => {
  if (!window.Finance || typeof window.Finance.defaults !== "function") return;
  /* =====================================================
   01 — ÉTAT DE L'APPLICATION
   ===================================================== */
  const $ = (id) => document.getElementById(id);
  const $$ = (selector) => Array.from(document.querySelectorAll(selector));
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
      exit_cut: 15,
    },
    optimization: {
      price_reduction: 10000,
      rent_increase: 100,
      rate_reduction: 0.5,
      duration_increase: 5,
      equity_increase: 10000,
    },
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
    maximumFractionDigits: 0,
  });
  const numberFormatter = new Intl.NumberFormat("fr-FR", {
    maximumFractionDigits: 2,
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
    return value !== null && value !== undefined && Number.isFinite(value);
  }
  function money(value) {
    return valid(value) ? euroFormatter.format(value) : "—";
  }
  function signed(value) {
    if (!valid(value)) return "—";
    return value > 0 ? "+" + money(value) : money(value);
  }
  function percent(value) {
    return valid(value) ? numberFormatter.format(value) + " %" : "—";
  }
  function number(value) {
    return valid(value) ? numberFormatter.format(value) : "—";
  }
  function multiple(value) {
    return valid(value) ? numberFormatter.format(value) + "×" : "—";
  }
  function duration(months) {
    if (!Number.isInteger(months) || months < 0) return "Non atteint";
    if (months === 0) return "Dès l’acquisition";
    const years = Math.floor(months / 12),
      rest = months % 12;
    return [years ? years + (years === 1 ? " an" : " ans") : "", rest ? rest + " mois" : ""]
      .filter(Boolean)
      .join(" et ");
  }
  function monthly(value) {
    return valid(value) ? signed(value) + " / mois" : "—";
  }
  function color(value) {
    if (!valid(value)) return "";
    return value > 0 ? "positive" : value < 0 ? "negative" : "neutral";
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
    const target = element.querySelector("strong") || element;
    if (target.textContent !== String(content)) {
      target.classList.remove("lola-value-update");
      void target.offsetWidth;
      target.classList.add("lola-value-update");
    }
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
  function field(key, label, unit = "", help = "", options = {}) {
    return {
      key,
      label,
      unit,
      help,
      type: "number",
      min: 0,
      step: 1,
      ...options,
    };
  }
  function group(title) {
    return { group: title };
  }
  const FIELDS = {
    acquisition: [
      group("Identification du bien"),
      field("city", "Ville ou localisation", "", "", {
        type: "text",
      }),
      group("Acquisition"),
      field("price", "Prix d'achat", "€"),
      field("surface", "Surface habitable", "m²", "", {
        step: 0.1,
      }),
      field("notary", "Frais d'acquisition", "%", "Pourcentage appliqué au prix d'achat.", { step: 0.1 }),
      field(
        "acquisition_fee",
        "Frais d'acquisition fixes",
        "€",
        "Facultatif. Remplace le pourcentage précédent.",
        { optional: true },
      ),
      field(
        "agency",
        "Frais d'agence à votre charge",
        "€",
        "Ne pas les ajouter s'ils sont déjà inclus dans le prix.",
      ),
      group("Travaux et valorisation"),
      field("works", "Travaux initiaux", "€"),
      field("furniture", "Mobilier et équipements", "€"),
      field(
        "market_before_works",
        "Valeur de marché avant travaux",
        "€",
        "Facultatif. À défaut, le prix d'achat est retenu.",
        { optional: true },
      ),
      field(
        "market_value",
        "Valeur de marché après travaux",
        "€",
        "Facultatif. Les travaux ne sont pas automatiquement assimilés à une hausse de valeur.",
        { optional: true },
      ),
    ],
    financing: [
      group("Structure du financement"),
      field("equity", "Apport personnel", "€"),
      field("bank", "Frais bancaires et garantie", "€"),
      group("Conditions du crédit"),
      field("years", "Durée du crédit", "ans", "", {
        min: 1,
        max: 50,
      }),
      field("rate", "Taux nominal annuel", "%", "", {
        step: 0.01,
      }),
      field("insurance", "Taux annuel d'assurance", "%", "", {
        step: 0.01,
      }),
      field(
        "insurance_on_balance",
        "Assurance sur capital restant dû",
        "",
        "Sinon, l'assurance est calculée sur le capital initial.",
        { type: "checkbox" },
      ),
      field(
        "ira",
        "Indemnité de remboursement anticipé",
        "%",
        "Le moteur applique également le plafond français retenu.",
        { step: 0.1 },
      ),
    ],
    rental: [
      group("Revenus locatifs"),
      field("rent", "Loyer mensuel hors charges", "€"),
      field("rent_growth", "Indexation annuelle des loyers", "%", "", {
        min: -99,
        step: 0.1,
      }),
      group("Occupation"),
      field("vacancy", "Vacance locative annuelle", "mois", "", { max: 12, step: 0.5 }),
      field("letting_delay", "Délai initial de mise en location", "mois"),
      field(
        "vacancy_actual",
        "Modéliser une vacance calendaire",
        "",
        "Sinon, la vacance est répartie sur l'année.",
        { type: "checkbox" },
      ),
      field("vacancy_start", "Dernier mois de la période de vacance", "", "", { min: 1, max: 12 }),
    ],
    expenses: [
      group("Charges de détention"),
      field("charges", "Copropriété non récupérable", "€/mois"),
      field("tax", "Taxe foncière nette des récupérations", "€/an"),
      field("upkeep", "Entretien et réparations", "€/an"),
      field("pno", "Assurance propriétaire non occupant", "€/an"),
      field("extra_annual", "Autres charges récurrentes", "€/an"),
      group("Exploitation locative"),
      field("management", "Gestion locative", "% loyers", "", {
        step: 0.1,
        max: 100,
      }),
      field("gli", "Garantie loyers impayés", "% loyers", "", {
        step: 0.1,
        max: 100,
      }),
      field(
        "vacancy_charges",
        "Charges supplémentaires pendant la vacance",
        "€/mois",
        "Charges récupérables ou dépenses supportées uniquement lorsque le logement est vide.",
      ),
      field("cost_growth", "Indexation annuelle des charges", "%", "", {
        min: -99,
        step: 0.1,
      }),
      group("Dépenses exceptionnelles"),
      field("exceptional", "Travaux exceptionnels", "€"),
      field("exceptional_year", "Année de réalisation", "an", "", {
        min: 1,
        max: 100,
      }),
    ],
    resale: [
      group("Horizon patrimonial"),
      field("horizon", "Durée de détention", "ans", "", {
        min: 1,
        max: 50,
      }),
      field("growth", "Évolution annuelle du prix immobilier", "%", "", {
        min: -99,
        step: 0.1,
      }),
      group("Conditions de sortie"),
      field(
        "sell",
        "Simuler une revente à l'horizon choisi",
        "",
        "Sinon, le patrimoine est valorisé sans frais de cession.",
        { type: "checkbox" },
      ),
      field("sale_fee", "Frais de revente", "%", "", {
        step: 0.1,
        max: 100,
      }),
    ],
    personal: [
      group("Revenus et dépenses personnels"),
      field("salary", "Revenus nets avant impôt", "€/mois"),
      field("tax_income", "Impôt personnel sur le revenu", "€/mois"),
      field("living", "Dépenses courantes hors logement et crédits", "€/mois"),
      field(
        "other_loans",
        "Autres mensualités de crédit",
        "€/mois",
        "Indiquer les échéances assurance comprise.",
      ),
      group("Logement personnel"),
      field("housing_rent", "Loyer personnel", "€/mois"),
      field("housing_charges", "Charges du logement", "€/mois"),
      field("housing_energy", "Énergie et eau", "€/mois"),
      field("housing_insurance", "Assurance habitation", "€/mois"),
      field("housing_growth", "Indexation annuelle du logement", "%", "", {
        min: -99,
        step: 0.1,
      }),
    ],
    savings: [
      group("Liquidités et épargne"),
      field("initial_liquidity", "Liquidités disponibles avant projet", "€"),
      field("minimum_reserve", "Réserve minimale à conserver", "€"),
      field(
        "savings_rate",
        "Rendement annuel du placement alternatif",
        "%",
        "Taux net de frais, et net d’impôt pour la vue après fiscalité.",
        { min: -99, step: 0.1 },
      ),
      field("inflation", "Inflation annuelle", "%", "", {
        min: -99,
        step: 0.1,
      }),
      group("Hypothèses bancaires"),
      field(
        "bank_rent_share",
        "Part des loyers retenue par la banque",
        "%",
        "Appliquée au loyer brut contractuel, indépendamment de la vacance modélisée.",
        {
          max: 100,
        },
      ),
      field("max_debt_ratio", "Taux d'endettement maximal", "%", "", {
        max: 100,
        step: 0.1,
      }),
    ],
    objectives: [
      group("Objectifs d'investissement"),
      field(
        "required_return",
        "Rendement annuel exigé",
        "%",
        "Taux utilisé pour actualiser les flux et calculer la VAN.",
        { min: -99, step: 0.1 },
      ),
      field("effort_target", "Effort mensuel maximal, travaux inclus", "€"),
      field("equity_target", "Apport personnel maximal", "€", "", {
        optional: true,
      }),
      field("gross_yield_target", "Rendement brut minimal", "%", "", {
        step: 0.1,
      }),
      field(
        "require_self_financing",
        "Exiger un autofinancement cumulé",
        "",
        "Sur l'ensemble de la durée de détention.",
        { type: "checkbox" },
      ),
    ],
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
          ${f.choices
            .map(
              ([v, label]) => `
            <option
              value="${escape(v)}"
              ${v === value ? "selected" : ""}
            >
              ${escape(label)}
            </option>
          `,
            )
            .join("")}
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
          ${
            f.unit
              ? `
            <span class="input-unit">
              ${escape(f.unit)}
            </span>
          `
              : ""
          }
        </div>
      `;
    }
    return `
      <div class="form-field ${f.type === "checkbox" ? "full-width" : ""}">
        ${control}
        ${
          f.help
            ? `
          <span class="field-help">
            ${escape(f.help)}
          </span>
        `
            : ""
        }
      </div>
    `;
  }
  function readField(element) {
    if (element.type === "checkbox") {
      return element.checked;
    }
    if (element.dataset.grouped === "true") {
      const raw = element.value.replace(/[\s\u202f\u00a0]/g, "").replace(",", ".");
      if (!raw && element.dataset.optional === "true") return null;
      if (!raw && Number(element.getAttribute("min")) <= 0) {
        element.removeAttribute("aria-invalid");
        return 0;
      }
      const n = Number(raw);
      const probe = document.createElement("input");
      probe.type = "number";
      for (const k of ["min", "max", "step"])
        if (element.hasAttribute(k)) probe.setAttribute(k, element.getAttribute(k));
      probe.value = raw;
      if (
        !/^[+-]?(?:\d+(?:\.\d*)?|\.\d+)$/.test(raw) ||
        !Number.isFinite(n) ||
        !probe.value ||
        !probe.checkValidity()
      ) {
        element.setAttribute("aria-invalid", "true");
        throw new Error("Vérifiez la valeur de " + (element.id || "ce champ"));
      }
      element.removeAttribute("aria-invalid");
      return n;
    }
    if (element.type === "number") {
      if (element.value === "" && !element.validity.badInput) {
        if (element.dataset.optional === "true") return null;
        if (Number(element.getAttribute("min")) <= 0) return 0;
        element.setAttribute("aria-invalid", "true");
        throw new Error(
          "Renseignez " + (element.labels?.[0]?.textContent.trim() || element.id || "ce champ"),
        );
      }
      if (!element.checkValidity()) {
        element.setAttribute("aria-invalid", "true");
        throw new Error("Vérifiez la valeur de " + element.id.replaceAll("-", " "));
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
          ${fields.map((f) => fieldHtml(f, draft)).join("")}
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
    html(
      "capex-rows",
      draft.capex_events
        .map(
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
      `,
        )
        .join(""),
    );
    bind("add-capex", "click", () => {
      try {
        collectSettings();
        draft.capex_events.push([5, 0]);
        renderCapexEvents();
      } catch (error) {
        notify(error.message);
      }
    });
    $$("[data-remove-capex]").forEach((button) => {
      button.addEventListener("click", () => {
        try {
          collectSettings();
          draft.capex_events.splice(Number(button.dataset.removeCapex), 1);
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
    panel.querySelectorAll("[data-field]").forEach((element) => {
      draft[element.dataset.field] = readField(element);
    });
    panel.querySelectorAll("[data-capex-year]").forEach((element) => {
      draft.capex_events[Number(element.dataset.capexYear)][0] = readField(element);
    });
    panel.querySelectorAll("[data-capex-amount]").forEach((element) => {
      draft.capex_events[Number(element.dataset.capexAmount)][1] = readField(element);
    });
  }
  /* =====================================================
   05 — PANNEAU DES HYPOTHÈSES
   ===================================================== */
  function showSettingsSection(section) {
    state.settings = section;
    $$("[data-settings]").forEach((button) => {
      const active = button.dataset.settings === section;
      button.classList.toggle("active", active);
      button.setAttribute("aria-pressed", String(active));
    });
    Object.keys(FIELDS).forEach((key) => {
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
    if ($("settings-progress-bar"))
      $("settings-progress-bar").style.width = `${((index + 1) / keys.length) * 100}%`;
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
      const nextResult = Finance.analyze(next);
      state.inputs = next;
      state.result = nextResult;
      if (state.buyLater && state.delay >= next.horizon) state.buyLater = false;
      refreshDraft();
      closeSettings();
      renderCurrentPage();
      persist();
      markSettingsSaved();
      notify("Hypothèses actualisées");
    } catch (error) {
      notify(error.message);
    }
  }
  function markSettingsSaved() {
    $("settings-panel")?.classList.remove("dirty");
    text("settings-save-status", "Hypothèses appliquées");
  }
  function resetProject() {
    if (!window.confirm("Réinitialiser toutes les hypothèses du projet ?")) return;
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
    markSettingsSaved();
    notify("Projet réinitialisé");
  }
  /* =====================================================
   06 — NAVIGATION
   ===================================================== */
  function showPage(page, scroll = true) {
    if (!["summary", "analysis", "strategy"].includes(page)) return;
    state.page = page;
    $$("[data-page]").forEach((button) => {
      const active = button.dataset.page === page;
      button.classList.toggle("active", active);
      button.setAttribute("aria-selected", String(active));
    });
    ["summary", "analysis", "strategy"].forEach((key) => {
      const element = $(`page-${key}`);
      if (element) {
        element.hidden = key !== page;
      }
    });
    renderCurrentPage();
    const activePage = $(`page-${page}`);
    if (activePage && scroll) {
      activePage.classList.remove("lola-enter");
      void activePage.offsetWidth;
      activePage.classList.add("lola-enter");
    }
    if (scroll) {
      window.scrollTo({
        top: 0,
        behavior: "instant",
      });
    }
  }
  function showAnalysis(section) {
    if (!["performance", "risk", "optimization"].includes(section)) return;
    state.analysis = section;
    $$("[data-analysis]").forEach((button) => {
      button.classList.toggle("active", button.dataset.analysis === section);
    });
    ["performance", "risk", "optimization"].forEach((key) => {
      const element = $(`analysis-${key}`) || $(`analysis-section-${key}`);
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
      <tr class="statement-row ${escape(type)}">
        <th scope="row" class="statement-label">
          ${escape(label)}
          ${
            metric
              ? `
            <button
              type="button"
              class="metric-help"
              data-metric="${escape(metric)}"
              aria-label="Comprendre ${escape(label)}"
            >?</button>
          `
              : ""
          }
        </th>
        <td class="statement-value">
          ${escape(value)}
        </td>
      </tr>
    `;
  }
  function statement(title, rows, note = "") {
    return `
      <div class="statement">
        ${
          title
            ? `
          <h3 class="statement-title">
            ${escape(title)}
          </h3>
        `
            : ""
        }
        <table class="statement-table" aria-label="${escape(title || "Détail financier")}">
        <thead><tr><th scope="col">Poste financier</th><th scope="col">Valeur</th></tr></thead>
        <tbody>${rows
          .map((r) => {
            if (r.group) {
              return `
              <tr class="statement-group"><th colspan="2" scope="rowgroup">
                ${escape(r.group)}
              </th></tr>
            `;
            }
            return row(...r);
          })
          .join("")}</tbody></table>
        ${
          note
            ? `
          <p class="statement-note">
            ${escape(note)}
          </p>
        `
            : ""
        }
      </div>
    `;
  }
  function interpretation(items, title = "Ce que cela signifie") {
    return `
      <div class="interpretation">
        <h3>${escape(title)}</h3>
        <ul>
          ${items
            .map(
              (item) => `
            <li>${escape(item)}</li>
          `,
            )
            .join("")}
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
              ${headers
                .map(
                  (header) => `
                <th scope="col">
                  ${escape(header)}
                </th>
              `,
                )
                .join("")}
            </tr>
          </thead>
          <tbody>
            ${rows
              .map((r) => {
                const cells = Array.isArray(r) ? r : r.cells;
                const type = Array.isArray(r) ? "" : r.type || "";
                return `
                <tr class="${escape(type)}">
                  ${cells
                    .map(
                      (cell) => `
                    <td>${escape(cell)}</td>
                  `,
                    )
                    .join("")}
                </tr>
              `;
              })
              .join("")}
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
    equity: {
      title: "Apport personnel",
      paragraphs: [
        "Capital mobilisé à l’achat, plafonné au coût total. Conservez une réserve pour les mois déficitaires. Un apport nul peut rendre le TRI inexploitable.",
      ],
      formula: "Coût immobilier + frais de financement − emprunt",
      calculation: (a) => [
        ["Total à financer", money(a.total)],
        ["Dette", money(a.debt)],
        ["Apport", money(a.equity)],
      ],
    },
    irr: {
      title: "Taux de rendement interne",
      paragraphs: [
        "Le TRI mesure le rendement annualisé des capitaux personnels engagés dans le projet.",
        "Il tient compte de l’apport, des flux mensuels et de la valeur terminale selon le mode fiscal. Il diffère du rendement locatif. Par exemple, 10 000 € investis puis 11 000 € récupérés après un an sans autre flux donnent 10 %.",
        "Lorsque le moteur ne peut pas établir un TRI unique, la valeur est indisponible : privilégier la VAN.",
      ],
      formula:
        "0 = − apport + Σ [cash-flow du mois / (1 + TRI)^(mois/12)] + valeur nette terminale / (1 + TRI)^durée",
      calculation: (a, p) => [
        ["Apport initial", money(a.equity)],
        ["Flux immobiliers cumulés (non actualisés)", signed(a.distributions - a.effort)],
        ["Valeur nette terminale", money(a.exit)],
        ["Durée de détention", p.horizon + " ans"],
        ["TRI annualisé", percent(a.irr)],
      ],
    },
    van: {
      title: "Valeur actuelle nette",
      paragraphs: [
        "La VAN actualise tous les flux futurs au rendement annuel exigé.",
        "Une VAN positive indique que le projet dépasse ce rendement cible selon les hypothèses retenues.",
        "Une VAN négative ne signifie pas nécessairement une perte nominale.",
      ],
    },
    noi: {
      title: "Net Operating Income",
      paragraphs: [
        "Le NOI correspond aux loyers encaissés diminués des charges d'exploitation.",
        "Il exclut les intérêts, le remboursement du capital, l'assurance emprunteur et les travaux exceptionnels.",
      ],
    },
    dscr: {
      title: "Debt Service Coverage Ratio",
      paragraphs: [
        "DSCR = NOI / service de la dette.",
        "Un ratio inférieur à 1 signifie que les revenus nets d'exploitation ne couvrent pas entièrement les échéances bancaires.",
        "Les travaux exceptionnels ne sont pas inclus dans cet indicateur.",
      ],
    },
    ltv: {
      title: "Loan to Value",
      paragraphs: [
        "La LTV rapporte la dette initiale à la valeur de marché du bien.",
        "Elle mesure le niveau d'endettement par rapport à la valeur de la garantie.",
      ],
    },
    gain: {
      title: "Enrichissement net",
      paragraphs: [
        "Valeur nette terminale + cash-flows cumulés − apport initial.",
        "Le remboursement du capital n'est pas déduit une seconde fois : il réduit déjà la dette restante.",
        "Le résultat nominal intègre l’impôt uniquement en mode après fiscalité.",
      ],
      formula: "Valeur nette terminale + excédents encaissés − apport − efforts cumulés",
      calculation: (a) => [
        ["Valeur nette terminale", money(a.exit)],
        ["Excédents encaissés", signed(a.distributions)],
        ["Apport", signed(-a.equity)],
        ["Efforts cumulés", signed(-a.effort)],
        ["Enrichissement net", signed(a.gain)],
      ],
    },
    breakeven: {
      title: "Seuil de rentabilité nominale",
      paragraphs: [
        "C’est le premier mois où la valeur nette du projet, ajoutée aux flux de trésorerie déjà encaissés, couvre tout le capital personnel engagé.",
        "Le calcul est réalisé mensuellement, selon les paramètres de valorisation, de financement et de sortie du projet. Le seuil suppose toujours une cession, même si le bilan conserve le bien. En mode fiscal, la projection s’arrête à la dernière année éligible.",
        "Il ne s’agit ni de la durée de remboursement du prêt ni du point où le cash-flow mensuel devient positif. Le seuil tient compte du mode fiscal, hors coût d’opportunité. Le seuil peut être franchi puis perdu, par exemple après des travaux.",
      ],
      formula: "Premier mois m avec : valeur nette terminale(m) + cash-flows cumulés(m) − apport ≥ 0",
      calculation: (a, p) => {
        const rows = [
          ["Premier seuil", duration(a.be)],
          ["Seuil durable sur la projection", duration(a.stable)],
          ["Projection calculée", a.limit + " ans"],
        ];
        if (a.be !== null) {
          const gainAt = a.saleGains[a.be];
          rows.splice(1, 0, ["Gain au seuil", signed(gainAt)]);
        }
        return rows;
      },
    },
    netyield: {
      title: "Rentabilité nette de charges",
      paragraphs: [
        "Revenu net de la première année après vacance et charges courantes, rapporté au coût de mise en location. Hors travaux exceptionnels, dette et impôt sur les revenus. Un délai de location peut dégrader cette première année.",
      ],
      formula: "(Loyers encaissés − charges courantes) / coût immobilier × 100",
      calculation: (a) => [
        ["Revenu net d’exploitation", money(a.noi)],
        ["Coût immobilier", money(a.acquisition_cost)],
        ["Rendement net de charges", percent(a.net_yield)],
      ],
    },
    grossyield: {
      title: "Rentabilité locative brute",
      paragraphs: [
        "Elle rapporte douze mois de loyer contractuel au coût immobilier initial, hors frais de financement. Cette convention est cohérente avec le rendement brut utilisé dans les objectifs et l’analyse financière de LOLA.",
        "Elle exclut la vacance, les charges récurrentes, les intérêts, la fiscalité et les gains de revente. Le TRI mesure à la place le rendement des capitaux personnels sur l’ensemble de la détention.",
      ],
      formula: "(Loyer mensuel × 12) / coût immobilier × 100",
      calculation: (a, p) => [
        ["Loyer annuel théorique", money(p.rent * 12)],
        ["Coût immobilier", money(a.acquisition_cost)],
        ["Sur prix seul", percent(a.gross_price)],
        ["Rentabilité brute", percent(a.gross_yield)],
      ],
    },
    debtratio: {
      title: "Taux d’endettement après projet",
      paragraphs: [
        "Cet indicateur estime le taux d’effort bancaire : toutes les mensualités de crédit, assurance comprise, sont rapportées aux revenus nets avant impôt augmentés des loyers retenus par la banque.",
        "HCSF : 35 % et 25 ans en principe, différé supplémentaire de deux ans sous conditions. Flexibilité de 20 % de la production trimestrielle, sans droit individuel ni refus automatique. La part bancaire modifiable est appliquée au loyer brut contractuel (70 % par défaut). La vacance locative affecte le cash-flow, mais n’est pas déduite une seconde fois du loyer bancaire.",
        "Les dépenses courantes, dont le loyer personnel, restent dans le budget et peuvent affecter l’analyse du reste à vivre. Le seuil bancaire sélectionné est indicatif ; la banque peut appliquer d’autres critères.",
      ],
      formula:
        "(Autres crédits + charge annuelle maximale du prêt / 12) / (revenus nets avant impôt + loyer brut × part retenue) × 100",
      calculation: (a, p, d) => {
        const b = d.borrowing;
        return [
          ["Revenus nets avant impôt", money(p.salary)],
          ["Loyer brut retenu à " + percent(p.bank_rent_share), money(b.recognized_rent)],
          ["Revenus pris en compte", money(b.income)],
          ["Autres crédits (assurance comprise)", money(p.other_loans)],
          ["Crédit locatif (assurance comprise)", money(b.existing_payments - p.other_loans)],
          ["Total mensualités", money(b.existing_payments)],
          ["Taux d’endettement", percent(b.debt_ratio)],
          ["Seuil bancaire paramétré", percent(p.max_debt_ratio)],
        ];
      },
    },
    propertynet: {
      title: "Valeur nette immobilière",
      paragraphs: [
        "Part du bien détenue après déduction du prêt. Le produit de cession déduit aussi les frais, les indemnités et, en mode fiscal, l’impôt de sortie.",
      ],
      formula: "Valeur estimée − capital restant dû",
      calculation: (a) => [
        ["Valeur", money(a.value)],
        ["Dette", money(a.remaining)],
        ["Valeur nette", money(a.property_equity)],
        ["Produit si vente", money(a.finalSale.net)],
      ],
    },
    alternative: {
      title: "Avantage immobilier / placement",
      paragraphs: [
        "Le simulateur compare deux stratégies mobilisant exactement les mêmes capitaux personnels aux mêmes dates.",
        "Dans la stratégie financière, l'apport initial et chaque effort de trésorerie immobilier sont investis au taux de placement choisi.",
        "Dans la stratégie immobilière, les excédents de trésorerie sont également capitalisés à ce même taux.",
        "L'écart final est positif lorsque l'immobilier crée davantage de patrimoine que le placement alternatif.",
        "La comparaison ne signifie pas que les deux stratégies présentent le même risque ou la même liquidité.",
      ],
    },
    leverage: {
      title: "Effet de levier bancaire",
      paragraphs: [
        "Écart entre le TRI des capitaux personnels et le TRI économique du bien sans financement bancaire.",
        "Un écart positif traduit une amélioration du rendement annualisé grâce à la structure de financement.",
        "Le levier peut améliorer le rendement tout en dégradant la trésorerie.",
      ],
    },
    caprate: {
      title: "Taux de capitalisation",
      paragraphs: [
        "Cap Rate = NOI de première année / valeur de marché du bien.",
        "Il permet de comparer le rendement opérationnel du bien à celui d'actifs immobiliers comparables.",
      ],
    },
    reserve: {
      title: "Réserve de trésorerie nécessaire",
      paragraphs: [
        "Montant nécessaire pour absorber le déficit cumulé maximal des flux mensuels.",
        "Le calcul suppose que l'épargne personnelle disponible est conservée et mobilisable.",
        "Il ne constitue pas une garantie contre tous les risques futurs.",
      ],
    },
    cashflow: {
      title: "Cash-flow immobilier",
      paragraphs: [
        "Loyers encaissés − charges − travaux exceptionnels − échéances bancaires.",
        "Il mesure les liquidités réellement générées ou consommées par le projet.",
        "Un cash-flow négatif peut coexister avec un enrichissement patrimonial positif.",
      ],
      formula:
        "(Loyers encaissés − charges − travaux exceptionnels − service de la dette − impôt éventuel) / 12 sur l’année 1",
      calculation: (a) => [
        ["Loyers encaissés / mois", money(Finance.mean(a.rent_series.slice(0, 12)))],
        ["Charges d’exploitation / mois", signed(-Finance.mean(a.opex_series.slice(0, 12)))],
        ["Travaux exceptionnels / mois", signed(-Finance.mean(a.capex_series.slice(0, 12)))],
        ["Crédit et assurance / mois", signed(-Finance.mean(a.service_series.slice(0, 12)))],
        ["IR et PS estimés / mois", signed(-Finance.mean(a.taxes.slice(0, 12)))],
        ["Cash-flow mensuel moyen", monthly(a.cf_month)],
      ],
    },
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
    const a = state.result?.result;
    const p = state.inputs;
    const calculation = metric.calculation && a && p.price > 0 ? metric.calculation(a, p, state.result) : [];
    dialog.setAttribute("aria-labelledby", "metric-title");
    dialog.innerHTML = `
      <div class="dialog-header">
        <h2 id="metric-title">${escape(metric.title)}</h2>
        <button
          type="button"
          class="icon-button"
          aria-label="Fermer"
          id="close-metric-dialog"
        >×</button>
      </div>
      <div id="metric-dialog-content">
        ${metric.paragraphs.map((p) => `<p>${escape(p)}</p>`).join("")}
        ${metric.formula ? `<div class="metric-formula"><h3>Formule</h3><p>${escape(metric.formula)}</p></div>` : ""}
        ${calculation.length ? `<div class="metric-calculation"><h3>Calcul avec vos hypothèses</h3><dl>${calculation.map(([label, value]) => `<div><dt>${escape(label)}</dt><dd>${escape(value)}</dd></div>`).join("")}</dl></div>` : ""}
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
  // Les hypothèses non encore appliquées dans le panneau restent dans draft.
  const form = $("tax-form");
  const fields = [
    ["real", "eligibleWorks", "Travaux initiaux déductibles (€)"],
    ["real", "globalIncome", "Revenu global disponible par an (€)"],
    ["bic lmnp", "professionalIncome", "Autres revenus professionnels du foyer par an (€)"],
    ["bic lmnp", "provisions", "Charges récupérées par mois (€)"],
    ["bic lmnp", "cfe", "CFE annuelle dès l’an 2 (€)"],
    ["bic lmnp", "accounting", "Comptabilité annuelle (€)"],
    ["lmnp", "land", "Terrain (%)"],
    ["lmnp", "buildingYears", "Construction (ans)"],
    ["lmnp", "worksYears", "Travaux (ans)"],
    ["lmnp", "furnitureYears", "Mobilier (ans)"],
  ];
  function updateFields() {
    const key = form.elements.regime.value;
    form.querySelectorAll("[data-regimes]").forEach((el) => {
      el.hidden = !el.dataset.regimes.split(" ").includes(key);
      el.querySelectorAll("input").forEach((input) => (input.disabled = el.hidden));
    });
    text("tax-error", "");
  }
  function configureTax(error = "") {
    const q = state.inputs.fiscal || Fiscality.defaults;
    form.elements.regime.value = q.regime;
    form.elements.tmi.value = q.tmi;
    html(
      "tax-fields",
      `<div class="tax-grid">${fields.map(([types, key, title]) => `<label data-regimes="${types}">${title}<input name="${key}" type="number" min="0" step="any" required value="${q[key]}"></label>`).join("")}</div>
      <p data-regimes="real">Indiquez uniquement les réparations, l’entretien ou l’amélioration éligibles, hors reconstruction et agrandissement. Solde global non absorbé reporté six ans, distinct du report foncier de dix ans. Utilisez le revenu imposable disponible hors projet.</p>
      <p data-regimes="bic lmnp">Charges récupérées supposées intégralement reversées. CFE et comptabilité sont des coûts réels dans les deux vues, à exclure des autres charges. Renseignez vos revenus pour contrôler le statut LMNP.</p>`,
    );
    updateFields();
    text("tax-error", error);
    $("tax-dialog").showModal();
  }
  function setTax(afterTax, fiscal = state.inputs.fiscal) {
    if (afterTax && !fiscal) return configureTax();
    try {
      const next = Finance.normalize({ ...state.inputs, fiscal, afterTax });
      const analysis = Finance.analyze(next);
      state.inputs = next;
      state.result = analysis;
      Object.assign(draft, { afterTax, fiscal: next.fiscal });
      $("tax-dialog").close();
      renderCurrentPage();
      persist();
    } catch (e) {
      if (!$("tax-dialog").open) configureTax(e.message);
      else text("tax-error", e.message);
    }
  }
  bind("before", "click", () => setTax(false));
  bind("after", "click", () => setTax(true));
  bind("configure-tax", "click", () => configureTax());
  bind("close-tax", "click", () => $("tax-dialog").close());
  form.elements.regime.addEventListener("change", updateFields);
  form.addEventListener("submit", (e) => {
    e.preventDefault();
    setTax(true, Object.fromEntries(new FormData(form)));
  });
  function taxSummary() {
    const { afterTax, fiscal, price, horizon } = state.inputs,
      a = state.result.result;
    $("before").setAttribute("aria-pressed", String(!afterTax));
    $("after").setAttribute("aria-pressed", String(afterTax));
    const name = fiscal
      ? Fiscality.regimes[fiscal.regime] + " · TMI " + percent(fiscal.tmi)
      : "Fiscalité à configurer";
    text(
      "tax-summary",
      name +
        (afterTax
          ? !price
            ? " · En attente du projet"
            : ` · Impact estimé sur ${horizon} ans ${signed(-a.taxTotal)} · placement à saisir net d’impôt`
          : " · Hors IR, prélèvements sociaux et impôt de cession"),
    );
  }
  function expert(a, p) {
    if (!p.price) return html("expert", "");
    const years = a.annual.slice(0, p.horizon),
      n = p.horizon * 12;
    const detail = (title, content) =>
      `<details class="expert-block"><summary>${title}</summary>${content}</details>`;
    const rows = a.ledger?.rows.slice(0, p.horizon);
    const pv = a.finalSale.pv;
    let tax = "";
    if (rows) {
      const alternatives = Object.keys(Fiscality.regimes)
        .filter((k) => ["bic", "lmnp"].includes(k) === ["bic", "lmnp"].includes(p.fiscal.regime))
        .map((regime) => {
          const label = Fiscality.regimes[regime];
          try {
            const v = Finance.projection({ ...p, fiscal: { ...p.fiscal, regime } });
            return [label, money(v.taxTotal - v.saleTax), money(v.saleTax), signed(v.gain), percent(v.irr)];
          } catch (e) {
            return [label, e.message, "—", "—", "—"];
          }
        });
      tax = detail(
        "Fiscalité annuelle et comparaison des régimes",
        `
        <p>Comparaison à bail, dépenses et horizon identiques. Chaque scénario conserve son régime. Les frais de comptabilité et la CFE éventuels restent identiques.</p>
        ${table(["Régime", "IR et PS", "Sortie", "Enrichissement", "TRI"], alternatives)}
        ${table(
          [
            "An",
            "Recettes",
            "Base",
            "IR net",
            "PS",
            "Total",
            "Déficit créé hors global",
            "Sur revenu global",
            "Stock global",
            "Déficit utilisé",
            "Stock déficit",
            "Amort. déduit",
            "Stock amort.",
          ],
          rows.map((r) => [
            r.year,
            ...[
              r.rent,
              r.base,
              r.ir,
              r.ps,
              r.total,
              r.loss,
              r.global,
              r.globalStock,
              r.used,
              r.stock,
              r.amort,
              r.pending,
            ].map(money),
          ]),
        )}
        ${statement("Cession " + (p.sell ? "simulée" : "hypothétique, exclue du bilan"), [
          ["Amortissements réintégrés", money(pv.recapture)],
          ["Prix de revient fiscal", money(pv.basis)],
          ["Plus-value brute positive", money(pv.gross)],
          ["Base IR", money(pv.irBase)],
          ["Base sociale", money(pv.psBase)],
          ["IR", money(pv.ir)],
          ["Prélèvements sociaux", money(pv.ps)],
          ["Surtaxe", money(pv.extra)],
          ["Reprise sur déficit", money(a.finalSale.reversal)],
          ["Fiscalité à la vente", money(a.finalSale.tax), "subtotal"],
          ["Produit net de cession", money(a.finalSale.net), "total"],
        ])}
        <p>Impact fiscal total du scénario retenu, sortie incluse si activée · ${signed(-a.taxTotal)}</p>`,
      );
    }
    const groups = Object.entries(a.groups)
      .map(([key, lines]) => {
        const entries = key === "Acquisition" ? [["Prix du bien", p.price], ...lines] : lines;
        return detail(
          key + " · " + money(Finance.sum(entries.map((x) => x[1]))),
          statement(
            "",
            entries.map(([label, x]) => [label, money(x)]),
          ),
        );
      })
      .join("");
    const stable = years.find((y) => (y.year - 1) * 12 >= p.letting_delay && !y.exceptional);
    const effort = statement("Trésorerie sur " + p.horizon + " ans", [
      [
        "Avant financement et IR, travaux inclus / mois",
        signed(Finance.mean(a.noi_series.slice(0, n)) - Finance.mean(a.capex_series.slice(0, n))),
      ],
      [
        "Après financement, avant IR et PS / mois",
        signed((a.distributions - a.effort + Finance.sum(a.taxes.slice(0, n))) / n),
      ],
      ["Cash-flow moyen du scénario / mois", signed((a.distributions - a.effort) / n)],
      [
        "Année stabilisée hors délai et travaux " + (stable ? "· an " + stable.year : ""),
        stable ? signed(stable.cashflow / 12) : "—",
      ],
      ["Effort moyen hors compensation des excédents / mois", money(a.effort / n)],
      ["Pic mensuel hors travaux exceptionnels", money(a.recurringPeak)],
      ["Pic mensuel, travaux compris", money(a.worst_effort)],
      ["Cash-flow cumulé hors sortie", signed(a.distributions - a.effort), "total"],
    ]);
    const warnings = [];
    if (a.ledger && a.limit < Math.max(40, p.years, p.horizon))
      warnings.push("Projection fiscale limitée à " + a.limit + " ans · " + a.ledger.rows[a.limit].warning);
    if (a.worst_effort > p.effort_target)
      warnings.push(
        "Besoin maximal de " +
          money(a.worst_effort) +
          " sur un mois, supérieur à la cible de " +
          money(p.effort_target) +
          ".",
      );
    if (state.result.liquidity_margin < 0)
      warnings.push("Réserve insuffisante de " + money(-state.result.liquidity_margin) + ".");
    if (state.result.borrowing.debt_ratio > 35 || (a.debt && p.years > 25))
      warnings.push(
        "Financement hors repères HCSF usuels (35 %, 25 ans). Dérogations possibles, à vérifier avec la banque.",
      );
    html(
      "expert",
      (warnings.length ? interpretation(warnings, "Points de vigilance") : "") +
        tax +
        detail(
          "Effort d’épargne et flux investisseur",
          effort +
            table(
              [
                "An",
                "Loyers",
                "Charges",
                "Crédit",
                "Travaux",
                "IR et PS",
                "Cash-flow",
                "Dette",
                "Valeur",
                "Enrichissement",
              ],
              years.map((y) => [
                y.year,
                ...[
                  y.rent,
                  y.operating_costs,
                  y.debt_service,
                  y.exceptional,
                  y.incomeTax,
                  y.cashflow,
                  y.remaining,
                  y.value,
                  y.gain,
                ].map(money),
              ]),
            ) +
            detail(
              "Flux mensuels du TRI",
              `<p>Apport au mois 0, valeur nette terminale intégrée au dernier mois. ${escape(a.irr_status)}</p>` +
                table(
                  ["Mois", "Flux"],
                  a.flows.map((x, i) => [i, signed(x)]),
                ),
            ),
        ) +
        detail(
          "Coût consolidé sur " + p.horizon + " ans · " + money(p.price + a.cost_total),
          groups +
            `<p>Prix et coûts cumulés, hors remboursement du capital déjà compris dans le prix. Capital amorti ${money(a.principal_paid)} · dette résiduelle ${money(a.remaining)}. Enrichissement = valeur finale + loyers − coût consolidé.</p>`,
        ),
    );
  }
  function renderSummary() {
    const p = state.inputs;
    const analysis = state.result;
    const a = analysis.result;
    const personal = analysis.personal;
    if ($("empty-project")) $("empty-project").hidden = p.price > 0;
    const bank = analysis.borrowing;
    const configured = p.price > 0;
    const kpi = (id, value) => setKpi(id, configured ? value : "—");
    kpi("kpi-net-wealth", signed(a.gain));
    kpi("kpi-break-even", duration(a.be));
    kpi("kpi-cashflow", signed(a.cf_month));
    kpi("kpi-gross-yield", percent(a.gross_yield));
    kpi("kpi-irr", percent(a.irr));
    kpi("kpi-equity", money(a.equity));
    kpi("kpi-property-net", money(a.property_equity));
    kpi("kpi-debt-ratio", percent(bank.debt_ratio));
    text(
      "kpi-gain-note",
      configured
        ? `À ${p.horizon} ans · ${p.sell ? "après revente simulée" : "sans revente"}`
        : "Sur la durée de détention",
    );
    text(
      "kpi-break-even-note",
      !configured
        ? "Premier mois sans perte nominale"
        : a.be === null
          ? `Non atteint sur ${a.limit} ans de projection`
          : a.be > p.horizon * 12
            ? `Au-delà de la détention choisie (${p.horizon} ans)`
            : a.stable !== a.be
              ? `Premier seuil · ${a.stable === null ? "non durable" : "durable après " + duration(a.stable)}`
              : "Premier mois sans perte nominale",
    );
    text(
      "kpi-debt-note",
      !configured
        ? "Après projet · indicatif"
        : bank.debt_ratio === null
          ? "Revenus bancaires non renseignés"
          : `${bank.debt_ratio > p.max_debt_ratio + 1e-7 ? "Au-dessus" : "Dans la limite"} du seuil de ${percent(p.max_debt_ratio)}${p.salary === 0 ? " · hors salaire" : ""}`,
    );
    const debtKpi = $("kpi-debt-ratio");
    if (debtKpi)
      debtKpi.classList.toggle(
        "kpi-loss",
        configured && valid(bank.debt_ratio) && bank.debt_ratio > p.max_debt_ratio + 1e-7,
      );
    text(
      "kpi-property-note",
      configured ? `À ${p.horizon} ans · hors frais et impôts de sortie` : "À l’horizon de détention",
    );
    html(
      "project-identity",
      p.city || p.surface
        ? `
      <p class="caption">
        ${escape(p.city)}
        ${p.surface ? ` · ${number(p.surface)} m²` : ""}
        · Détention ${p.horizon} ans
      </p>
    `
        : "",
    );
    const lead = (id, label, value, note, secondary) =>
      html(
        "lead-" + id,
        `
      <div class="reading-main"><span>${label}</span><strong>${configured ? value : "—"}</strong><small>${note}</small></div>
      <div class="reading-secondary">${secondary.map(([l, v]) => `<div><span>${l}</span><b>${configured ? v : "—"}</b></div>`).join("")}</div>`,
      );
    lead("acquisition", "Investissement total", money(a.total), "Tous frais initiaux compris", [
      ["Apport personnel", money(a.equity)],
      ["Dette bancaire", money(a.debt)],
    ]);
    lead(
      "operating",
      a.cf_month < 0 ? "Effort mensuel" : "Excédent mensuel",
      money(Math.abs(a.cf_month)),
      "Moyenne mensuelle de la première année",
      [
        ["Cash-flow net", signed(a.cf_month)],
        ["Couverture des dépenses", percent(a.self_financing)],
      ],
    );
    lead(
      "wealth",
      "Enrichissement net",
      signed(a.gain),
      `À ${p.horizon} ans · ${p.afterTax ? "après fiscalité estimée" : "avant fiscalité"}`,
      [
        ["Valeur nette terminale", money(a.exit)],
        ["Capitaux personnels engagés", money(a.equity + a.effort)],
      ],
    );
    lead(
      "personal",
      "Épargne mensuelle après projet",
      signed(personal.savings_after),
      "Après dépenses personnelles et cash-flow immobilier",
      [
        ["Épargne avant projet", signed(personal.savings_before)],
        ["Liquidités hors réserve", signed(personal.available_liquidity)],
      ],
    );
    expert(a, p);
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
      <div class="two-columns acquisition-ledgers">
        ${statement("Emplois", [
          ["Prix d'acquisition", money(a.price)],
          ["Frais d'acquisition", money(a.notary)],
          ["Frais d'agence", money(a.agency)],
          ["Travaux initiaux", money(a.works)],
          ["Mobilier et équipements", money(a.furniture)],
          ["Coût immobilier", money(a.acquisition_cost), "subtotal"],
          ["Frais bancaires et garantie", money(a.bank)],
          ["Coût total du projet", money(a.total), "total"],
        ])}
        ${statement("Ressources", [
          ["Apport personnel", money(a.equity)],
          ["Emprunt bancaire", money(a.debt)],
          ["Financement total", money(a.total), "total"],
          { group: "Valorisation" },
          ["Prix d'achat au m²", money(a.price_per_sqm)],
          ["Coût total au m²", money(a.total_per_sqm)],
          ["Valeur de marché après travaux", money(a.market)],
          ["LTV initiale", percent(a.ltv), "", "ltv"],
        ])}
      </div>
    `;
    html("acquisition-statement", content);
    html(
      "financing-statement",
      statement("Conditions du financement", [
        ["Capital emprunté", money(a.debt)],
        ["Durée du crédit", number(state.inputs.years) + " ans"],
        ["Taux nominal annuel", percent(state.inputs.rate)],
        ["Mensualité hors assurance", money(a.payment)],
        ["Assurance emprunteur — premier mois", money(a.ins)],
        ["Mensualité initiale totale", money(a.payment + a.ins), "subtotal"],
        ["Intérêts sur la durée du crédit", money(a.interest_contract)],
        ["Assurance sur la durée du crédit", money(a.insurance_contract)],
        [
          "Coût total du crédit, frais inclus",
          money(a.interest_contract + a.insurance_contract + a.bank),
          "total",
        ],
      ]),
    );
  }
  function renderOperating() {
    const p = state.inputs;
    const a = state.result.result;
    const s = Finance.periodStatement(p, a, state.period);
    const periodLabels = {
      monthly: "Moyenne mensuelle — année 1",
      annual: "Année 1",
      cumulative: `Cumul sur ${p.horizon} ans`,
    };
    const rows = [
      { group: "Revenus locatifs" },
      ["Loyers potentiels", money(s.potential)],
      ["Vacance et délai de mise en location", signed(-s.vacancy)],
      ["Loyers encaissés", money(s.rent), "subtotal"],
      { group: "Charges d'exploitation" },
    ];
    if (state.showDetails) {
      s.expenses.forEach(([label, amount]) => {
        rows.push([label, signed(-amount), "indented"]);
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
      ["Cash-flow avant IR et PS", signed(s.cash + s.incomeTax)],
      ["IR et PS estimés", signed(-s.incomeTax)],
      ["Cash-flow net", signed(s.cash), "total", "cashflow"],
    );
    html(
      "operating-statement",
      `
      <div class="section-toolbar">
        <div class="segmented-control">
          ${[
            ["monthly", "Mensuel"],
            ["annual", "Annuel"],
            ["cumulative", "Cumulé"],
          ]
            .map(
              ([key, label]) => `
            <button
              type="button"
              data-period="${key}"
              class="${state.period === key ? "active" : ""}"
            >
              ${label}
            </button>
          `,
            )
            .join("")}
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
        "Le capital remboursé constitue une sortie de trésorerie mais pas une charge économique.",
      ])}
    `,
    );
    bind("show-expense-details", "change", (event) => {
      state.showDetails = event.target.checked;
      renderOperating();
    });
  }
  function renderWealth() {
    const p = state.inputs;
    const a = state.result.result;
    const bridge = state.result.economic_bridge;
    const maximum = Math.max(1, ...bridge.rows.map((r) => Math.abs(r[1])));
    html(
      "wealth-statement",
      `
      ${statement(`Bilan patrimonial à ${p.horizon} ans`, [
        ["Valeur du bien", money(a.value)],
        ["Capital restant dû", signed(-a.remaining)],
        ["Frais de revente", signed(-a.sale_fee)],
        ["Indemnité de remboursement anticipé", signed(-a.ira)],
        ["Fiscalité de sortie", signed(-a.saleTax)],
        [p.sell ? "Produit net de cession" : "Valeur nette immobilière", signed(a.exit), "subtotal"],
        { group: "Capitaux personnels" },
        ["Apport initial", signed(-a.equity)],
        ["Efforts de trésorerie cumulés", signed(-a.effort)],
        ["Capitaux personnels engagés hors sortie", signed(-a.equity - a.effort), "subtotal"],
        ["Excédents de trésorerie encaissés", signed(a.distributions)],
        ["Enrichissement net", signed(a.gain), "total", "gain"],
      ])}
      <details class="detail-panel">
        <summary>Origine économique du gain</summary>
        <div>
          ${bridge.rows
            .map(
              ([label, value]) => `
            <div class="chart-row">
              <span>${escape(label)}</span>
              <div class="chart-track">
                <div
                  class="chart-fill ${value < 0 ? "negative-fill" : ""}"
                  style="width:${(Math.abs(value) / maximum) * 100}%"
                ></div>
              </div>
              <span class="chart-amount ${color(value)}">
                ${signed(value)}
              </span>
            </div>
          `,
            )
            .join("")}
          ${statement("", [
            ["Contributions positives", signed(bridge.positive)],
            ["Contributions négatives", signed(bridge.negative)],
            ["Enrichissement net", signed(bridge.total), "total"],
          ])}
        </div>
      </details>
      ${interpretation([
        `Le capital remboursé pendant la détention atteint ${money(a.principal_paid)}.`,
        `Le résultat économique final est de ${signed(a.gain)}, ${p.afterTax ? "après fiscalité estimée" : "avant fiscalité"}.`,
        a.be === null
          ? "Aucun seuil de gain nominal positif n'est identifié dans la projection."
          : `Le premier seuil de gain nominal non négatif intervient après ${number(a.be / 12)} an(s).`,
      ])}
    `,
    );
  }
  function renderFunding() {
    const a = state.result.result;
    // Contributions effectivement mobilisées pendant la détention.
    const tenant = Math.max(0, a.tenant_spent);
    const owner = a.equity + a.effort;
    const total = tenant + owner;
    const share = total > 0 ? (tenant / total) * 100 : 0;
    html(
      "funding-statement",
      total > 0
        ? `
      <section class="visual-block">
        <h3>Qui finance votre investissement ?</h3>
        <p class="visual-note">Apport et dépenses couvertes pendant ${state.inputs.horizon} ans, hors sortie.</p>
        <div class="visual-total">${money(total)}</div>
        <div class="contribution-bar" role="img" aria-label="Locataire ${percent(share)}, propriétaire ${percent(100 - share)}">
          <div class="contribution-tenant" style="width:${share}%">${share >= 15 ? percent(share) : ""}</div>
          <div class="contribution-owner" style="width:${100 - share}%">${100 - share >= 15 ? percent(100 - share) : ""}</div>
        </div>
        <div class="contribution-labels">
          <div><span>Locataire · ${percent(share)}</span><strong>${money(tenant)}</strong><small>Loyers mobilisés</small></div>
          <div><span>Vous · ${percent(100 - share)}</span><strong>${money(owner)}</strong><small>Apport et efforts cumulés</small></div>
        </div>
        <p class="visual-note">${owner > 0 ? `Pour 1 € engagé personnellement, ${(tenant / owner).toLocaleString("fr-FR", { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + " €"} environ proviennent du locataire.` : "Aucun apport ni effort personnel sur cette période."} Les loyers couvrent dans l’ordre les charges, travaux et impôts, les intérêts et assurances, puis le capital (${money(a.tenant_principal)} sur ${money(a.principal_paid)}). Avantage fiscal mobilisé séparément : ${money(a.reliefUsed)}. Les excédents distribués sont exclus. Le crédit restant dû et les flux de sortie ne sont pas inclus.</p>
      </section>`
        : "",
    );
  }
  function renderPersonal() {
    const b = state.result.personal;
    const bank = state.result.borrowing;
    html(
      "personal-statement",
      `
      ${statement("Budget personnel mensuel", [
        ["Revenus nets avant impôt", money(b.salary)],
        ["Impôt sur le revenu", signed(-b.tax_income)],
        ["Dépenses courantes", signed(-b.living)],
        ["Logement personnel", signed(-b.housing)],
        ["Autres crédits", signed(-b.other_loans)],
        ["Épargne avant projet", signed(b.savings_before), "subtotal"],
        ["Cash-flow immobilier", signed(b.project_cashflow)],
        ["Épargne après projet", signed(b.savings_after), "total"],
      ])}
      <div class="two-columns">
        ${statement("Liquidités", [
          ["Liquidités initiales", money(b.initial_liquidity)],
          ["Apport immobilier", signed(-b.equity)],
          ["Liquidités restantes", signed(b.remaining_liquidity), "subtotal"],
          ["Réserve minimale", signed(-b.minimum_reserve)],
          ["Liquidités disponibles hors réserve", signed(b.available_liquidity), "total"],
        ])}
        ${statement(
          "Capacité bancaire indicative",
          [
            ["Endettement avant projet", b.salary ? percent((100 * b.other_loans) / b.salary) : "—"],
            [
              "Reste après impôt personnel et crédits, loyers bancaires inclus",
              money(bank.income - b.tax_income - bank.existing_payments),
            ],
            ["Revenus locatifs retenus", money(bank.recognized_rent)],
            ["Revenus totaux retenus", money(bank.income)],
            ["Échéances de crédit totales", money(bank.existing_payments)],
            ["Taux d'endettement après projet", percent(bank.debt_ratio), "", "debtratio"],
            ["Mensualité supplémentaire possible", money(bank.remaining_payment)],
            ["Capacité d'emprunt résiduelle", money(bank.capital), "total"],
          ],
          "Calcul indicatif, sous réserve des critères propres à la banque.",
        )}
      </div>
      ${interpretation([
        b.savings_after < 0
          ? `Le budget personnel présente un déficit mensuel de ${money(-b.savings_after)} après investissement.`
          : `La capacité d'épargne mensuelle après investissement est de ${money(b.savings_after)}.`,
        b.available_liquidity < 0
          ? "Les liquidités déclarées ne permettent pas de financer l'apport tout en conservant la réserve souhaitée."
          : `Il reste ${money(b.available_liquidity)} de liquidités au-delà de la réserve minimale.`,
      ])}
    `,
    );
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
        : `Le placement alternatif devance l'immobilier de ${money(-d.alternative.difference)} à l'horizon choisi.`,
    ];
    if (a.worst_effort > p.effort_target)
      items.push(
        "Pic de trésorerie de " + money(a.worst_effort) + " supérieur à votre limite, travaux inclus.",
      );
    if (d.liquidity_margin < 0)
      items.push("Il manque " + money(-d.liquidity_margin) + " pour préserver la réserve de sécurité.");
    if (d.borrowing.debt_ratio > 35 || (a.debt > 0 && p.years > 25))
      items.push("Hors repères HCSF usuels. Étudiez la durée et l’apport avec la banque.");
    if (p.vacancy >= 2)
      items.push("Au moins deux mois de vacance annuelle réduisent les loyers disponibles.");
    if (p.growth > 4 || p.rent_growth > 4)
      items.push("La hausse annuelle dépasse 4 %. Testez une hypothèse sans croissance.");
    if (a.net_yield <= p.rate && a.debt)
      items.push("Le rendement net de charges ne dépasse pas le taux nominal du crédit.");
    if (p.initial_liquidity && a.equity >= 0.8 * p.initial_liquidity)
      items.push("Au moins 80 % des liquidités initiales sont mobilisées à l’achat.");
    html(
      "analysis-diagnostic",
      `
      <div class="analysis-lead">
        <div class="analysis-lead-main"><span class="caption">Rendement annualisé des capitaux personnels</span><strong>${percent(a.irr)}</strong><span class="caption">Rendement exigé : ${percent(p.required_return)}${valid(a.irr) ? ` · Écart : ${number(a.irr - p.required_return)} pts` : ""}</span></div>
        <div class="analysis-lead-secondary"><span class="caption">Valeur actuelle nette</span><strong>${signed(a.van)}</strong><span class="caption">Au taux d’actualisation choisi</span></div>
      </div>
      <div class="diagnostic-grid">
        ${[
          ["Cash-flow mensuel", signed(a.cf_month)],
          ["VAN sans appréciation", signed(d.flat.van)],
        ]
          .map(
            ([label, value]) => `
          <div class="diagnostic-item">
            <span class="caption">${label}</span>
            <strong>${value}</strong>
          </div>
        `,
          )
          .join("")}
      </div>
      ${interpretation(items, "Lecture du projet")}
    `,
    );
  }
  function renderPerformance() {
    const p = state.inputs;
    const a = state.result.result;
    const alt = state.result.alternative;
    const metrics = [
      ["Rendement brut", a.gross_yield],
      ["Net de charges", a.net_yield],
      ["TRI immobilier hors dette", a.asset_irr],
      ["TRI investisseur", a.irr],
    ];
    const values = metrics.map((x) => x[1]).filter(valid);
    const lo = Math.min(0, ...values),
      hi = Math.max(0, ...values),
      span = hi - lo || 1;
    html(
      "performance-visual",
      `<section class="performance-visual"><h3>Lecture des rendements</h3><p class="caption">Rendements locatifs annuels et TRI sur la durée de détention : mesures distinctes, même échelle en %.</p>${metrics.map(([label, v]) => `<div class="return-row"><div><span>${label}</span><strong>${percent(v)}</strong></div><div class="return-track"><i style="left:${(-lo / span) * 100}%"></i>${valid(v) ? `<b class="${v < 0 ? "loss" : ""}" style="left:${((Math.min(v, 0) - lo) / span) * 100}%;width:${(Math.abs(v) / span) * 100}%"></b>` : ""}</div></div>`).join("")}<div class="return-conclusion"><span>Écart de TRI avec / sans dette</span><strong>${valid(a.leverage_spread) ? number(a.leverage_spread) + " pts" : "—"}</strong></div></section>`,
    );
    html(
      "leverage-statement",
      `
      ${statement("Performance économique du bien", [
        ["Rentabilité brute sur coût immobilier", percent(a.gross_yield), "", "grossyield"],
        ["Rentabilité brute sur prix seul", percent(a.gross_price)],
        ["Rentabilité nette de charges", percent(a.net_yield), "", "netyield"],
        ["Taux de capitalisation", percent(a.cap_rate), "", "caprate"],
        ["NOI annuel", money(a.noi), "", "noi"],
        ["Couverture du service de la dette", multiple(a.dscr), "", "dscr"],
        ["LTV initiale", percent(a.ltv), "", "ltv"],
      ])}
      ${statement("Effet du financement bancaire", [
        ["TRI économique sans dette", percent(a.asset_irr)],
        ["TRI des capitaux personnels", percent(a.irr), "", "irr"],
        [
          "Effet de levier",
          valid(a.leverage_spread) ? number(a.leverage_spread) + " pts" : "—",
          "subtotal",
          "leverage",
        ],
        ["TRI réel après inflation", percent(a.real_irr)],
        ["Money Multiple", multiple(a.multiple)],
        ["VAN au rendement exigé", signed(a.van), "total", "van"],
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
        "La performance économique et la capacité à supporter les sorties de trésorerie doivent être analysées séparément.",
      ])}
    `,
    );
    html(
      "alternative-statement",
      `
      ${statement("Immobilier ou placement financier ?", [
        ["Rendement du placement alternatif", percent(alt.rate)],
        ["Capitaux personnels mobilisés", money(alt.contributed), "subtotal"],
        { group: "Stratégie immobilière" },
        ["Valeur immobilière nette", signed(alt.property_net)],
        ["Excédents locatifs capitalisés", money(alt.invested_surplus)],
        ["Patrimoine final immobilier", signed(alt.property_wealth), "subtotal"],
        { group: "Stratégie financière" },
        ["Patrimoine final du placement", signed(alt.alternative), "subtotal"],
        ["Avantage immobilier / placement", signed(alt.difference), "total", "alternative"],
      ])}
      ${interpretation([
        alt.difference >= 0
          ? `À capitaux personnels identiques, l'immobilier crée ${money(alt.difference)} de patrimoine supplémentaire.`
          : `À capitaux personnels identiques, le placement financier crée ${money(-alt.difference)} de patrimoine supplémentaire.`,
        `Le placement alternatif capitalise l'apport et les efforts mensuels au taux de ${percent(alt.rate)}.`,
        "Les risques, la liquidité et la fiscalité des deux stratégies ne sont pas nécessairement comparables.",
      ])}
    `,
    );
  }
  /* =====================================================
   11 — RISQUES ET ROBUSTESSE
   ===================================================== */
  function renderRisk() {
    const p = state.inputs;
    const parent = $("risk-controls") || ensureContainer("risk-controls", "analysis-risk");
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
              ["exit_cut", "Décote immobilière (%)", 0, 99],
            ]
              .map(
                ([key, label, min, max]) => `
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
            `,
              )
              .join("")}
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
          Object.keys(next).forEach((key) => {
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
      start: Math.min(state.risk.start, p.horizon * 12 - 1),
    };
    shock.months = Math.min(shock.months, p.horizon * 12 - shock.start);
    const risk = Finance.riskAnalysis(p, shock);
    state.riskResult = risk;
    const maximum = Math.max(1, ...risk.sensitivity.map((r) => Math.abs(r.delta_van)));
    const sensitivity = `
      <h3>Impact des risques sur la VAN</h3>
      ${risk.sensitivity
        .map(
          (r) => `
        <div class="chart-row">
          <span>${escape(r.label)}</span>
          <div class="chart-track">
            <div
              class="chart-fill ${r.delta_van < 0 ? "negative-fill" : ""}"
              style="width:${(Math.abs(r.delta_van) / maximum) * 100}%"
            ></div>
          </div>
          <span class="chart-amount">
            ${signed(r.delta_van)}
          </span>
        </div>
      `,
        )
        .join("")}
      ${interpretation([
        `Le choc le plus défavorable parmi ceux testés est : ${risk.sensitivity[0].label}.`,
        `Son impact sur la VAN est de ${signed(risk.sensitivity[0].delta_van)}.`,
        "Chaque risque est testé indépendamment dans ce graphique.",
      ])}
    `;
    const sensitivityTarget = $("risk-sensitivity") || ensureContainer("risk-sensitivity", "analysis-risk");
    if (sensitivityTarget) {
      sensitivityTarget.innerHTML = sensitivity;
    }
    const scenarios = risk.scenarios;
    const scenarioContent = `
      <h3>Résistance aux scénarios combinés</h3>
      ${table(
        ["Indicateur", ...scenarios.map((s) => s.label)],
        [
          ["Cash-flow mensuel — an 1", ...scenarios.map((s) => signed(s.cashflow))],
          ["Mois le plus défavorable", ...scenarios.map((s) => signed(s.worst_month))],
          ["TRI investisseur", ...scenarios.map((s) => percent(s.irr))],
          {
            cells: ["VAN", ...scenarios.map((s) => signed(s.van))],
            type: "subtotal",
          },
          {
            cells: ["Enrichissement net", ...scenarios.map((s) => signed(s.gain))],
            type: "subtotal",
          },
          ["Réserve personnelle nécessaire", ...scenarios.map((s) => money(s.reserve))],
        ],
      )}
      ${interpretation([
        scenarios[1].van >= 0
          ? "Le scénario prudent conserve une VAN positive au rendement exigé."
          : "Le scénario prudent ne permet plus d'atteindre le rendement exigé.",
        scenarios[2].gain >= 0
          ? "Le scénario dégradé conserve un gain nominal positif."
          : `Le scénario dégradé entraîne une perte nominale de ${money(-scenarios[2].gain)}.`,
        "Les scénarios combinés sont des simulations déterministes, pas des probabilités de perte.",
      ])}
    `;
    const scenarioTarget = $("risk-scenarios") || ensureContainer("risk-scenarios", "analysis-risk");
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
        ["Marge de liquidité", signed(available - needed), "total"],
      ])}
      ${interpretation([
        available >= needed
          ? `La réserve disponible couvre le déficit cumulé simulé, avec une marge de ${money(available - needed)}.`
          : `Il manque ${money(needed - available)} de liquidités pour absorber ce scénario tout en préservant la réserve minimale.`,
        "Le calcul suppose que l'épargne personnelle disponible est conservée et mobilisable pendant la détention.",
      ])}
    `;
    const reserveTarget = $("risk-reserve") || ensureContainer("risk-reserve", "analysis-risk");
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
        ["Marge au rendement exigé", signed(s.target_margin), "total"],
      ])}
      ${interpretation([
        s.nominal_margin >= 0
          ? `La valeur de sortie pourrait diminuer de ${money(s.nominal_margin)} avant d'atteindre le seuil de perte nominale.`
          : `La valeur projetée est inférieure de ${money(-s.nominal_margin)} au seuil de rentabilité nominale.`,
        "Ces seuils supposent que les autres flux du projet restent inchangés.",
      ])}
    `;
    const target = $("resale-statement") || ensureContainer("resale-statement", "analysis-risk");
    if (target) target.innerHTML = content;
  }
  /* =====================================================
   12 — OPTIMISATION ET NÉGOCIATION
   ===================================================== */
  function renderOptimization() {
    const p = state.inputs;
    const a = state.result.result;
    const target =
      $("optimization-statement") || ensureContainer("optimization-statement", "analysis-optimization");
    if (!target) return;
    const checks = state.result.objectives.checks;
    const variants = Finance.optimization(p, state.optimization);
    state.optimizationResult = variants;
    target.innerHTML = `
      <h3>Vos objectifs d'investissement</h3><p>Effort maximal tous mois confondus, travaux inclus. Les variantes hors périmètre fiscal sont écartées. Vérifiez l’apport et la réserve avant de retenir une variante.</p>
      ${table(
        ["Objectif", "Situation actuelle", "Cible", "Résultat"],
        checks.map((check) => {
          const isPercentage = check.label.includes("brut") || check.label.includes("Autofinancement");
          const format = isPercentage ? percent : money;
          return [
            check.label,
            format(check.value),
            format(check.target),
            check.passed ? "Atteint" : "Non atteint",
          ];
        }),
      )}
      <details class="detail-panel">
        <summary>Paramétrer les leviers de négociation</summary>
        <div class="form-grid">
          ${[
            ["price_reduction", "Réduction du prix (€)", 1],
            ["rent_increase", "Hausse du loyer mensuel (€)", 1],
            ["rate_reduction", "Baisse du taux (points)", 0.1],
            ["duration_increase", "Allongement du crédit (ans)", 1],
            ["equity_increase", "Apport supplémentaire (€)", 1],
          ]
            .map(
              ([key, label, step]) => `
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
          `,
            )
            .join("")}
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
        variants.map((v) => [v.label, signed(v.delta_cashflow), signed(v.delta_van), signed(v.delta_equity)]),
      )}
      ${interpretation([
        "La variation de cash-flow mesure l'amélioration de la trésorerie mensuelle.",
        "La variation de VAN mesure la création de valeur au rendement exigé.",
        "Une hausse d'apport peut améliorer la trésorerie sans être le meilleur usage du capital disponible.",
        "La négociation du prix suppose une valeur de marché inchangée.",
      ])}
      <details class="detail-panel">
        <summary>Prix et apport compatibles</summary>
        <p>Deux recherches indépendantes à l’euro près. Prix entre 50 et 150 % du prix saisi, à valeur de marché constante. Apport plafonné par les liquidités hors réserve. Objectifs, budget et endettement (35 % au plus) contrôlés. Grille de 33 points affinée localement, pouvant manquer une plage étroite. Durée et accord de crédit à confirmer.</p>
        <button id="find-terms">Explorer les possibilités</button><div id="terms-result" role="status"></div>
      </details>
      <details class="detail-panel">
        <summary>Calculer le loyer minimal nécessaire</summary>
        <div>
          <p class="section-description">
            Recherche du loyer permettant de satisfaire
            simultanément les objectifs renseignés. Estimation par dichotomie sous hypothèse de monotonie, hors contrôle bancaire. Les seuils fiscaux peuvent limiter la recherche.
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
        Object.keys(next).forEach((key) => {
          next[key] = readField($(`optimization-${key}`));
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
    bind("find-terms", "click", () => {
      try {
        const v = Finance.feasibleTerms(p);
        const display = (x) => (x === null ? "Aucune solution repérée" : money(x));
        html(
          "terms-result",
          statement("Solutions testées", [
            ["Prix le plus élevé repéré", display(v.price)],
            ["Apport le plus faible repéré", display(v.equity)],
          ]),
        );
      } catch (e) {
        text("terms-result", e.message);
      }
    });
    bind("calculate-required-rent", "click", () => {
      try {
        const required = Finance.requiredRent(p);
        html(
          "required-rent-result",
          statement("", [
            ["Loyer actuel", money(p.rent)],
            [
              "Loyer minimal requis",
              required === null ? "Non trouvé dans le périmètre" : money(required),
              "total",
            ],
            ["Écart avec le loyer actuel", required === null ? "—" : signed(required - p.rent)],
          ]),
        );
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
          "market_value",
        ],
      ],
      ["Financement", ["equity", "bank", "years", "rate", "insurance", "insurance_on_balance", "ira"]],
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
          "sale_fee",
        ],
      ],
    ];
    const definitions = Object.values(FIELDS)
      .flat()
      .filter((f) => f.key);
    html(
      "residence-settings",
      `
      <div class="section-toolbar">
        <button
          type="button"
          class="button-secondary"
          id="copy-rental-property"
        >
          Reprendre les hypothèses du bien locatif
        </button>
      </div>
      ${sections
        .map(
          ([title, keys]) => `
        <details class="detail-panel">
          <summary>${escape(title)}</summary>
          <div class="form-grid">
            ${keys
              .map((key) => {
                const f = definitions.find((item) => item.key === key);
                return f ? fieldHtml(f, p, "residence") : "";
              })
              .join("")}
          </div>
        </details>
      `,
        )
        .join("")}
      <details class="detail-panel">
        <summary>Charges d'occupation personnelles</summary>
        <div class="form-grid">
          ${fieldHtml(
            field("occupancy_costs", "Énergie, eau et charges d'occupation", "€/mois"),
            { occupancy_costs: state.occupancyCosts },
            "residence",
          )}
          ${fieldHtml(
            field("home_insurance", "Assurance habitation", "€/an"),
            { home_insurance: state.homeInsurance },
            "residence",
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
    `,
    );
    bind("copy-rental-property", "click", () => {
      state.residence = JSON.parse(JSON.stringify({ ...state.inputs, afterTax: false, fiscal: null }));
      renderStrategy();
      persist();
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
      .forEach((element) => {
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
    html(
      "strategy-options",
      `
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
            ["future-equity", "Apport futur (€)", state.futureEquity, true],
          ]
            .map(
              ([key, label, value, optional]) => `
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
          `,
            )
            .join("")}
          <button
            type="button"
            class="button-primary"
            id="apply-strategy-options"
          >
            Actualiser la stratégie
          </button>
        </div>
      </details>
    `,
    );
    bind("apply-strategy-options", "click", () => {
      try {
        collectResidence();
        const options = {
          buyLater: $("buy-later").checked,
          delay: readField($("delay")),
          futureRate: readField($("future-rate")),
          futureYears: readField($("future-years")),
          futureEquity: readField($("future-equity")),
        };
        if (options.buyLater && options.delay >= state.inputs.horizon) {
          throw new Error("L'achat différé doit intervenir avant la fin de la détention.");
        }
        Object.assign(state, options);
        renderStrategy();
        persist();
      } catch (error) {
        notify(error.message);
      }
    });
    const comparison = Finance.residenceStrategies(state.inputs, state.residence, {
      buy_later: state.buyLater,
      delay: state.delay,
      occupancy_costs: state.occupancyCosts,
      home_insurance: state.homeInsurance,
      future_rate: state.futureRate ?? undefined,
      future_years: state.futureYears ?? undefined,
      future_equity: state.futureEquity ?? undefined,
    });
    state.strategyResult = comparison;
    const A = comparison.strategies.A;
    const B = comparison.strategies[comparison.alternative_key];
    const a = comparison.residence;
    const b = comparison.rental;
    const validComparison = state.inputs.price > 0 && state.residence.price > 0;
    const wealth = (strategy) => (strategy.feasible ? signed(strategy.final_wealth) : "Non finançable");
    let winnerContent = "";
    if (!validComparison) {
      winnerContent = interpretation(
        [
          "Renseignez les caractéristiques du bien locatif et de la résidence principale pour établir la comparaison.",
        ],
        "Hypothèses à compléter",
      );
    } else if (comparison.difference !== null) {
      const difference = comparison.difference;
      const winner = difference > 0.005 ? B.name : difference < -0.005 ? A.name : "Stratégies équivalentes";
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
            à ressources personnelles identiques. Classement sous réserve d’accord bancaire. Vérifiez le taux d’endettement et la durée de chaque prêt ci-dessous.
          </p>
        </div>
      `;
    } else {
      winnerContent = interpretation(
        [
          "Au moins une stratégie ne respecte pas les contraintes de liquidité ou de réserve minimale.",
          "Le classement patrimonial ne peut pas être établi sur une base comparable.",
        ],
        "Contrainte de financement",
      );
    }
    const ratios = [
      [a, 0, "RP immédiate"],
      [b, state.inputs.rent, "Locatif"],
    ];
    if (comparison.alternative_key === "C" && comparison.future)
      ratios.push([
        comparison.future,
        b.potential_series[state.delay * 12],
        "RP différée",
        Finance.maximumAnnualPayment(b.service_series, state.delay * 12),
      ]);
    const warnings = ratios.flatMap(([asset, rent, label, extra = 0]) => {
      const income = state.inputs.salary + (rent * state.inputs.bank_rent_share) / 100;
      const payments = state.inputs.other_loans + Finance.maximumAnnualPayment(asset.service_series) + extra;
      const over = payments > (income * Math.min(35, state.inputs.max_debt_ratio)) / 100;
      const long = asset.debt > 0 && asset.inputs.years > 25;
      return over || long
        ? [
            label +
              " · " +
              (over
                ? income
                  ? "Endettement de " + percent((100 * payments) / income) + " au-dessus du repère. "
                  : "Revenus insuffisamment renseignés. "
                : "") +
              (long ? "Durée supérieure à 25 ans." : ""),
          ]
        : [];
    });
    if (validComparison && warnings.length)
      winnerContent = interpretation(
        [...warnings, "Classement suspendu en attendant la validation du financement."],
        "Financement à vérifier",
      );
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
            [
              "Épargne financière",
              A.feasible ? money(A.final_portfolio) : "—",
              B.feasible ? money(B.final_portfolio) : "—",
            ],
            {
              cells: ["Patrimoine total", wealth(A), wealth(B)],
              type: "total",
            },
            ["Réserve respectée", A.feasible ? "Oui" : "Non", B.feasible ? "Oui" : "Non"],
          ],
        ),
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
                signed(comparison.budget - B.monthly_first_year),
              ],
              type: "subtotal",
            },
            ["Coût mensuel net — dernière année", money(A.monthly_last_year), money(B.monthly_last_year)],
            [
              "Apports ultérieurs",
              money(Finance.sum(A.acquisition.slice(1))),
              money(Finance.sum(B.acquisition.slice(1))),
            ],
            {
              cells: [
                "Effort personnel cumulé",
                money(A.total_personal_outflow),
                money(B.total_personal_outflow),
              ],
              type: "total",
            },
          ],
        ) +
          interpretation([
            "Le loyer personnel est inclus dans la stratégie locative jusqu'à l'éventuelle acquisition de la résidence principale.",
            "Les échéances de crédit disparaissent après remboursement complet des emprunts.",
            "Les différences de budget sont investies au même taux de placement financier.",
          ]),
      )}
      ${chapter(
        "03",
        "Financement du patrimoine immobilier",
        "Distinction entre le capital financé personnellement et celui financé par les locataires.",
        renderStrategyFunding(comparison),
      )}
      ${chapter(
        "04",
        "Capacité d'emprunt",
        "Estimation indicative de la capacité bancaire après chaque acquisition.",
        renderStrategyBorrowing(comparison),
      )}
      <div id="strategy-wealth-chart" class="chart-container"></div>
      <div id="strategy-budget-chart" class="chart-container"></div>
    `;
    const target = $("strategy-results") || ensureContainer("strategy-results", "page-strategy");
    if (target) {
      target.innerHTML = content;
    }
    requestCharts();
  }
  function renderStrategyFunding(comparison) {
    const A = comparison.strategies.A;
    const B = comparison.strategies[comparison.alternative_key];
    const rp = comparison.residence;
    const rental = comparison.rental;
    const future = comparison.alternative_key === "C" ? comparison.future : null;
    const personalA = rp.equity + rp.principal_paid;
    const personalB =
      rental.equity + rental.owner_principal + (future ? future.equity + future.principal_paid : 0);
    const tenantB = rental.tenant_principal;
    const scale = Math.max(1, personalA, personalB + tenantB);
    function bar(label, owner, tenant) {
      const total = owner + tenant;
      return `
        <div style="margin:24px 0">
          <div class="statement-row">
            <strong>${escape(label)}</strong>
            <strong>${money(total)}</strong>
          </div>
          <div class="stacked-bar"
            style="width:${(total / scale) * 100}%">
            <div class="bar-segment bar-owner"
              style="width:${total ? (owner / total) * 100 : 0}%">
            </div>
            <div class="bar-segment bar-tenant"
              style="width:${total ? (tenant / total) * 100 : 0}%">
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
        Avantage fiscal affecté au capital, hors barres : ${money(rental.fiscal_principal)}.
      </p>
    `;
  }
  function renderStrategyBorrowing(comparison) {
    const p = state.inputs;
    const hp = state.residence;
    const rp = comparison.residence;
    const rental = comparison.rental;
    const meanService = (result) => Finance.maximumAnnualPayment(result.service_series);
    const A = Finance.borrowingCapacity(
      p.salary,
      p.other_loans + meanService(rp),
      0,
      p.bank_rent_share,
      p.max_debt_ratio,
      hp.years,
      hp.rate,
      hp.insurance,
    );
    const B = Finance.borrowingCapacity(
      p.salary,
      p.other_loans + meanService(rental),
      p.rent,
      p.bank_rent_share,
      p.max_debt_ratio,
      hp.years,
      hp.rate,
      hp.insurance,
    );
    let futureTable = "";
    if (comparison.alternative_key === "C" && comparison.future) {
      const month = state.delay * 12;
      const future = comparison.future;
      const remainingRentalPayment = Finance.maximumAnnualPayment(rental.service_series, month);
      const futureRent = rental.potential_series[month] || 0;
      const capacity = Finance.borrowingCapacity(
        p.salary,
        p.other_loans + remainingRentalPayment,
        futureRent,
        p.bank_rent_share,
        p.max_debt_ratio,
        future.inputs.years,
        future.inputs.rate,
        future.inputs.insurance,
      );
      futureTable = statement(
        "Au moment de l'achat différé",
        [
          ["Capital nécessaire pour le futur crédit", money(future.debt)],
          ["Capacité bancaire estimée", money(capacity.capital)],
          ["Marge de financement bancaire", signed(capacity.capital - future.debt), "total"],
        ],
        "Estimation à revenus personnels constants. Ce contrôle bancaire est distinct de la faisabilité en trésorerie.",
      );
    }
    return (
      table(
        ["Indicateur", "RP immédiate", "Locatif initial"],
        [
          ["Taux d'endettement", percent(A.debt_ratio), percent(B.debt_ratio)],
          ["Mensualité supplémentaire disponible", money(A.remaining_payment), money(B.remaining_payment)],
          {
            cells: ["Capacité d'emprunt résiduelle", money(A.capital), money(B.capital)],
            type: "total",
          },
        ],
      ) +
      futureTable +
      `<p class="statement-note">
      Les estimations ne constituent pas un accord de crédit.
      Elles ne tiennent pas compte de l'ensemble des critères
      qualitatifs ou réglementaires propres à chaque banque.
    </p>`
    );
  }
  /* =====================================================
   15 — GRAPHIQUES
   ===================================================== */
  function requestCharts() {
    if (window.LolaCharts && typeof window.LolaCharts.render === "function") {
      try {
        window.LolaCharts.render(state);
      } catch (error) {
        console.warn("Graphique indisponible", error);
      }
    }
  }
  /* =====================================================
   16 — SAUVEGARDE
   ===================================================== */
  function persist() {
    if (window.LolaStorage && typeof window.LolaStorage.save === "function") {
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
          optimization: state.optimization,
        });
      } catch (error) {
        console.warn("Sauvegarde indisponible", error);
      }
    }
  }
  function restore() {
    if (!window.LolaStorage || typeof window.LolaStorage.load !== "function") return;
    try {
      const saved = window.LolaStorage.load();
      if (!saved) return;
      state.inputs = Finance.normalize(saved.inputs);
      state.residence = Finance.normalize({ ...saved.residence, afterTax: false, fiscal: null });
      for (const key of [
        "buyLater",
        "delay",
        "occupancyCosts",
        "homeInsurance",
        "futureRate",
        "futureEquity",
        "futureYears",
      ]) {
        if (saved[key] !== undefined) {
          state[key] = saved[key];
        }
      }
      state.risk = {
        ...state.risk,
        ...saved.risk,
      };
      state.optimization = {
        ...state.optimization,
        ...saved.optimization,
      };
      if (!Number.isInteger(state.delay) || state.delay < 0) state.delay = 5;
      if (state.delay >= state.inputs.horizon) state.buyLater = false;
    } catch (error) {
      console.warn("Impossible de restaurer la simulation", error);
    }
  }
  /* =====================================================
   17 — RECALCUL CENTRALISÉ
   ===================================================== */
  function renderCurrentPage() {
    if (!state.result) return;
    try {
      taxSummary();
      if (state.page === "summary") renderSummary();
      if (state.page === "analysis") renderAnalysis();
      if (state.page === "strategy") renderStrategy();
    } catch (error) {
      console.error("Erreur d'affichage", error);
      notify("Erreur d'affichage : " + error.message);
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
      notify("Erreur de calcul : " + error.message);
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
  $$("[data-page]").forEach((button) => {
    button.addEventListener("click", () => {
      showPage(button.dataset.page);
    });
  });
  $$("[data-settings]").forEach((button) => {
    button.addEventListener("click", () => {
      showSettingsSection(button.dataset.settings);
    });
  });
  $$("[data-analysis]").forEach((button) => {
    button.addEventListener("click", () => {
      showAnalysis(button.dataset.analysis);
    });
  });
  document.addEventListener("click", (event) => {
    const periodButton = event.target.closest("[data-period]");
    if (periodButton) {
      state.period = periodButton.dataset.period;
      renderOperating();
    }
    const metricButton = event.target.closest("[data-metric]");
    if (metricButton) {
      openMetric(metricButton.dataset.metric);
    }
  });
  document.addEventListener("keydown", (event) => {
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
        panel.querySelectorAll('button, input, select, textarea, [tabindex="0"]'),
      ).filter((element) => !element.disabled && element.getClientRects().length > 0);
      if (!focusable.length) return;
      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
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
      multiple,
    },
  };
  restore();
  try {
    state.result = Finance.analyze(state.inputs);
  } catch (error) {
    console.warn("Simulation enregistrée invalide", error);
    state.inputs = Finance.defaults();
    state.residence = Finance.defaults();
    state.buyLater = false;
    state.result = Finance.analyze(state.inputs);
    notify("Les hypothèses enregistrées étaient invalides. Projet réinitialisé.");
  }
  refreshDraft();
  if ($("settings-panel")) {
    $("settings-panel").hidden = mobileSettings.matches;
  }
  if ($("settings-overlay")) {
    $("settings-overlay").hidden = true;
  }
  text("app-version", "V6");
  document.body.dataset.theme = "paris";
  showPage("summary", false);
  window.LolaApp.ready = true;
});
