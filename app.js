/* =========================================================
 LOLA — IMMOBILIER & PATRIMOINE
 Interface et interactions
 Web V15.0.0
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
    page: "project",
    analysis: "performance",
    period: "monthly",
    periodYear: 1,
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
    return valid(value) ? euroFormatter.format(Math.abs(value) < 0.5 ? 0 : value) : "—";
  }
  function signed(value) {
    if (!valid(value)) return "—";
    return value >= 0.5 ? "+" + money(value) : money(value);
  }
  function percent(value) {
    // Un TRI égal à zéro peut présenter un résidu négatif du solveur.
    return valid(value) ? numberFormatter.format(Math.abs(value) < 0.005 ? 0 : value) + " %" : "—";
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
      step: unit.startsWith("€") ? 0.01 : 1,
      ...options,
    };
  }
  function group(title) {
    return { group: title };
  }
  const FIELDS = {
    acquisition: [
      group("Identification du bien"),
      field("propertyType", "Type de bien", "", "", { type: "select", choices: [["", "À préciser"], ["A", "Appartement"], ["M", "Maison"]] }),
      field("city", "Commune ou code INSEE", "", "", {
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
        "Remplace le taux. Videz ce champ pour rétablir le pourcentage.",
        { optional: true },
      ),
      field(
        "agency",
        "Frais d'agence à votre charge",
        "€",
        "Ne pas les ajouter s'ils sont déjà inclus dans le prix.",
      ),
      field("dpe", "Classe énergétique (DPE)", "", "Consultez le diagnostic du vendeur.", {
        type: "select", choices: [["", "Non renseignée"], ..."ABCDEFG".split("").map(k => [k, k])],
      }),
      field("referenceSqm", "Ventes comparables vérifiées", "€/m²", "Facultatif · médiane de ventes DVF comparables.", { optional: true }),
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
      field("vacancy", "Vacance locative annuelle", "mois", "", { max: 12, step: 0.01 }),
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
      field(
        "salary",
        "Net à payer avant impôt du foyer",
        "€/mois",
        "Montant disponible pour le budget. Renseignez le net imposable séparément dans Revenus et fiscalité.",
        { step: 0.01 },
      ),
      field(
        "tax_income",
        "IR du foyer hors projet",
        "€/mois",
        "IR du foyer hors projet. Pour le calculer, ouvrez Revenus et fiscalité.",
      ),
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
        "70 % par défaut, à vérifier auprès de la banque. Appliquée au loyer brut contractuel hors charges.",
        {
          max: 100,
        },
      ),
      field("max_debt_ratio", "Taux d'endettement maximal", "%", "Votre plafond de simulation. Le diagnostic retient la plus basse des deux limites, la vôtre et les 35 % du HCSF.", {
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
        "Votre cible personnelle pour la VAN. Les 5 % initiaux sont une hypothèse modifiable.",
        { min: -99, step: 0.1 },
      ),
      field("effort_target", "Effort mensuel maximal, travaux inclus", "€", "Votre plafond personnel pour le mois le plus coûteux."),
      field("equity_target", "Apport personnel maximal", "€", "", {
        optional: true,
      }),
      field("gross_yield_target", "Rendement brut minimal", "%", "Votre objectif sur le coût immobilier hors frais bancaires. Laissez 0 pour ne pas fixer de minimum.", {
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
            ${numeric ? 'data-unit="' + escape(f.unit) + '"' : ""}
            ${numeric && f.unit ? 'aria-label="' + escape(f.label + " (" + f.unit + ")") + '"' : ""}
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
            <span class="input-unit ${f.unit.length <= 3 ? "unit-short" : ""}">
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
    element.removeAttribute("aria-invalid");
    if (element.dataset.grouped === "true") {
      const raw = element.value.replace(/[\s\u202f\u00a0]/g, "").replace(",", ".");
      if (!raw && element.dataset.optional === "true") return null;
      if (!raw && Number(element.getAttribute("min")) <= 0) {
        element.removeAttribute("aria-invalid");
        return 0;
      }
      const label = element.labels?.[0]?.textContent.trim() || "ce champ";
      const invalid = message => {
        element.setAttribute("aria-invalid", "true");
        throw new RangeError(label + " · " + message);
      };
      // Un prix écrit 210.000 pourrait aussi bien désigner 210 ou 210 000 €.
      // Ne jamais remplacer le dernier montant valide par une interprétation.
      if (element.dataset.unit?.startsWith("€") && /[.]\d{3,}$/.test(raw))
        invalid("Utilisez des espaces pour les milliers et deux décimales au plus, par exemple 210 000,50.");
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
        if (element.dataset.field === "years") invalid("Saisissez un nombre entier de 1 à 50 ans.");
        if (probe.validity.rangeUnderflow) invalid("Saisissez au moins " + element.min + ".");
        if (probe.validity.rangeOverflow) invalid("Saisissez au maximum " + element.max + ".");
        if (probe.validity.stepMismatch) invalid("Respectez un pas de " + element.step.replace(".", ",") + ".");
        invalid("Saisissez un nombre, avec une virgule pour les décimales.");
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

  // Deux vues, une seule clé. La dernière zone éditée reste celle à valider
  // pour que le message d’erreur et le focus reviennent au bon endroit.
  const editedViews = new Map();
  const essentials = ["price", "rent", "equity", "works", "years", "rate"];
  let refreshNearby;
  function renderSettings() {
    const fields = Object.values(FIELDS).flat();
    editedViews.clear();
    const grid = (defs, detailed = false) =>
      '<div class="form-grid">' + defs.map((f) =>
        fieldHtml(f, draft, detailed && essentials.includes(f.key) ? "detail" : "project")
      ).join("") + "</div>";
    html("inputs-quick", grid(essentials.map((key) => fields.find((f) => f.key === key))));
    // Garder tous les champs montés et une seule clé par hypothèse.
    const priorities = {
      acquisition: ["city", "propertyType", "surface", "dpe", "price", "notary", "works", "furniture"],
      financing: ["equity", "bank", "years", "rate", "insurance"],
      rental: ["rent", "vacancy"],
      expenses: ["charges", "tax", "pno", "upkeep"],
      personal: ["salary", "tax_income", "living", "other_loans", "housing_rent", "housing_charges"],
      savings: ["initial_liquidity", "minimum_reserve"],
      objectives: ["required_return", "effort_target"],
    };
    const labels = {
      acquisition: "Frais exacts, agence et valeur de marché",
      financing: "Assurance sur solde et remboursement anticipé",
      rental: "Indexation, délai et calendrier de vacance",
      expenses: "Gestion, charges complémentaires et travaux futurs",
      personal: "Énergie, assurance et évolution du logement",
      savings: "Placement alternatif, inflation et critères bancaires",
      objectives: "Plafond d’apport et autres objectifs",
    };
    const defaults = Finance.defaults();
    for (const [section, defs] of Object.entries(FIELDS)) {
      const keys = priorities[section];
      if (!keys) {
        html("inputs-" + section, grid(defs, true));
        continue;
      }
      const main = keys.map(key => defs.find(f => f.key === key));
      const extra = defs.filter(f => f.key && !keys.includes(f.key));
      const expanded = extra.some(f => (draft[f.key] ?? "") !== (defaults[f.key] ?? "")) ||
        (section === "expenses" && draft.capex_events.length);
      const first = section === "acquisition" ? grid(main.slice(0, 4), true) + grid(main.slice(4), true) : grid(main, true);
      html("inputs-" + section, first +
        '<details class="fine-tune" ' + (expanded ? "open" : "") + '><summary>' +
        labels[section] + '</summary>' + grid(extra, true) + '</details>');
    }
    $("inputs-acquisition").querySelector(".form-grid").insertAdjacentHTML("afterend", `
      <div id="energy-brief" hidden>
        <p id="energy-note" role="status"></p>
        <details class="fine-tune"><summary>Vérifier la date du bail</summary>
          <label for="lease-check-date">Signature, renouvellement ou reconduction</label>
          <input id="lease-check-date" type="date" min="2025-01-01" value="${LolaEnergy.parisDate()}">
          <small>Test temporaire en métropole pour la résidence principale du locataire. Vérifiez la validité du diagnostic. La projection des loyers reste inchangée.</small>
          <a target="_blank" rel="noopener noreferrer" href="https://www.service-public.gouv.fr/particuliers/vosdroits/F2042">Service Public · Logement décent</a>
        </details>
      </div>
      <details class="fine-tune" id="nearby">
        <summary id="open-market">Ventes et loyers du secteur</summary>
        <div>
          <label>Comparer avec des
            <select id="nearby-type"><option value="A">appartements</option><option value="M">maisons</option></select>
          </label>
          <select id="nearby-choices" hidden aria-label="Commune ou arrondissement à comparer"></select>
          <div id="nearby-values" role="status" aria-atomic="true"></div>
          <small>Ces repères ne changent pas votre projet.</small>
        </div>
      </details>`);
    refreshNearby = LolaTools.bindNearby($("nearby"));
    $("lease-check-date").oninput = () => energyNote(state.inputs);
    $("inputs-rental").querySelector(".form-grid").insertAdjacentHTML("afterend",
      '<button class="jump-rent" type="button">Convertir le loyer de l’annonce →</button>');
    $("inputs-rental").querySelector(".jump-rent").onclick = () => {
      rentHelper.open = true;
      adRent.focus();
      adRent.scrollIntoView({ block: "center" });
    };
    const rateHelp = $("project-notary").closest(".form-field").querySelector(".field-help");
    rateHelp.id = "fee-mode";
    $("project-notary").setAttribute("aria-describedby", rateHelp.id);
    rateHelp.addEventListener("click", event => {
      if (!event.target.closest("button")) return;
      const fixed = $("project-acquisition_fee");
      fixed.closest("details").open = true;
      fixed.focus({ preventScroll: true });
      fixed.select();
      fixed.scrollIntoView({ block: "center", behavior: "instant" });
    });
    $("inputs-personal").insertAdjacentHTML(
      "afterbegin",
      '<button id="ir-personal" type="button">Calculer mon impôt sur le revenu →</button>',
    );
    bind("ir-personal", "click", () => configureTax("", true));
    syncBudget();
    renderCapexEvents();
    resetRentHelper();
  }
  // Les deux montants de l’annonce sont un outil de conversion. Le moteur ne
  // lit que le loyer HC. La provision mémorisée ne sert qu’au repère de marché.
  const rentHelper = $("rent-helper");
  const adRent = $("rent-all");
  const included = $("rent-included");
  function resetRentHelper() {
    const provision = draft.rentProvision;
    const known = Number.isFinite(provision) && provision >= 0;
    const amount = (field, n) => field.type === "number" ? String(Math.round(n * 100) / 100) : number(n);
    adRent.value = known ? amount(adRent, draft.rent + provision) : "";
    included.value = known ? amount(included, provision) : "";
    rentHelper.open = false;
    text("rent-helper-label", known
      ? "Annonce · " + number(draft.rent + provision) + " € dont " + number(provision) + " € de charges"
      : "Convertir un loyer charges comprises");
    suggestRent();
  }
  function suggestRent() {
    $("use-net").disabled = true;
    $("rent-net").classList.remove("invalid");
    if (!adRent.value.trim() || !included.value.trim()) {
      text("rent-net", "Indiquez les deux montants, y compris si les charges sont nulles.");
      return;
    }
    try {
      const rent = LolaTools.splitRent(adRent.value, included.value);
      text("rent-net", number(rent.net) + " € hors charges par mois");
      $("use-net").disabled = false;
      return rent;
    } catch (error) {
      $("rent-net").classList.add("invalid");
      text("rent-net", error.message);
    }
  }
  rentHelper.addEventListener("input", suggestRent);
  rentHelper.addEventListener("keydown", event => {
    if (event.key === "Enter" && event.target.matches("input") && !event.isComposing) {
      event.preventDefault();
      if (event.target === adRent) included.focus();
      else $("use-net").click();
    }
  });
  $("use-net").onclick = () => {
    const rent = suggestRent();
    if (!rent || !applySettings()) return;
    const field = $("project-rent");
    field.value = number(rent.net);
    // Réutiliser la synchronisation des deux vues et le contrôle fiscal normal.
    field.dispatchEvent(new Event("input", { bubbles: true }));
    draft.rentProvision = rent.provision;
    if (applySettings()) {
      resetRentHelper();
      field.focus({ preventScroll: true });
      field.scrollIntoView({ block: "center", behavior: "instant" });
    }
  };
  // Un zéro peut être intentionnel. Seul l’utilisateur arbitre ces hypothèses.
  function confirmed(p, key) {
    return Array.isArray(p.confirmedZeros) && p.confirmedZeros.includes(key) && p[key] === 0;
  }
  function reviewFields(p, a) {
    const checks = [];
    if (!p.rent) checks.push(["rent", "Loyer mensuel"]);
    if (p.acquisition_fee === null && !p.notary) checks.push(["notary", "Frais d’acquisition"]);
    if (a.debt && !p.rate) checks.push(["rate", "Taux du crédit"]);
    if (a.debt && !p.insurance) checks.push(["insurance", "Assurance du crédit"]);
    if (!p.charges) checks.push(["charges", "Charges non récupérables"]);
    if (!p.tax) checks.push(["tax", "Taxe foncière"]);
    if (!p.salary) checks.push(["salary", "Revenus du foyer"]);
    return checks.filter(([key]) => !confirmed(p, key));
  }
  function reviewHtml(checks, open) {
    if (!checks.length) return "";
    const budgetOnly = checks.every(([key]) => key === "salary");
    const title = budgetOnly ? "Budget personnel à compléter"
      : "Estimation provisoire · " + (checks.length === 1 ? "1 point" : checks.length + " points") + " à vérifier";
    return `<details class="review" ${open ? "open" : ""}>
      <summary>${title}</summary>
      <small>${budgetOnly ? "Vos revenus servent à évaluer le financement et le budget du foyer." : "Ces montants sont comptés à zéro. Renseignez un poste ou confirmez son absence."}</small>
      ${checks.map(([key, label]) => `<div class="check-row"><button type="button" data-edit="${key}">${label}<span aria-hidden="true">→</span></button><button type="button" data-zero="${key}" aria-label="Confirmer zéro pour ${label}">Confirmer 0</button></div>`).join("")}
    </details>`;
  }
  function describeSettings(p, a) {
    const set = (id, value) => {
      const label = $(id).querySelector("small");
      if (!label.dataset.original) label.dataset.original = label.textContent;
      label.textContent = p.price ? value : label.dataset.original;
    };
    const fixedFee = p.acquisition_fee != null;
    const feeNote = fixedFee
      ? `Taux ignoré. <button type="button">Montant fixe retenu · ${number(a.notary)} € →</button>`
      : p.price ? "Soit " + number(a.notary) + " € sur le prix d’achat." : "Pourcentage appliqué au prix d’achat.";
    if ($("fee-mode").innerHTML !== feeNote) html("fee-mode", feeNote);
    set("settings-acquisition", money(p.price) + " · " + money(p.works) + " de travaux");
    set("settings-financing", a.debt
      ? money(a.equity) + " d’apport · " + duration(p.years * 12) + " à " + percent(p.rate)
      : "Sans emprunt · " + money(a.equity) + " d’apport");
    set("settings-rental", money(p.rent) + "/mois HC · " + number(p.vacancy) + " mois de vacance/an");
    set("settings-resale", (p.sell ? "Revente à " : "Conservation sur ") +
      duration(p.horizon * 12) + " · " + percent(p.growth) + "/an");
    set("settings-objectives", "Rendement cible de " + percent(p.required_return) + " par an");
    set("tax-project", p.fiscal?.regime
      ? Fiscality.regimes[p.fiscal.regime] + (p.afterTax ? " · appliqué" : " · hors calcul")
      : "Impôt du foyer et régime locatif");
  }
  function energyNote(p) {
    const label = p.dpe;
    $("energy-brief").hidden = !/^[A-G]$/.test(label);
    if ($("energy-brief").hidden) return;
    const event = $("lease-check-date").value;
    const info = LolaEnergy.assess({ label, zone: "metro", lease: "home", event });
    const date = event ? event.split("-").reverse().join("/") : "date à préciser";
    const note = info.blocked ? " Vérifiez les travaux avant de retenir les loyers." :
      info.next ? " Classe insuffisante pour un nouveau bail à partir de " + info.next + "." : "";
    text("energy-note", "Bail en métropole · " + date + " · " + LolaEnergy.heading(info, label) + "." +
      note + (info.freeze ? " Révision annuelle du loyer gelée." : ""));
    $("energy-brief").classList.toggle("attention", !!info.blocked || !!info.freeze);
  }
  function renderProject() {
    const p = state.inputs,
      a = state.result.result,
      ready = p.price > 0;
    describeSettings(p, a);
    LolaEntry.describe(p);
    refreshNearby?.(p);
    energyNote(p);
    // Même convention que la fiche A4. Le coût de la première échéance
    // peut différer de la moyenne si l'assurance est calculée sur le solde.
    $("quick-start").hidden = ready;
    $("quick-funding").hidden = !ready;
    text("quick-start", "Commencez par le prix et le loyer.");
    text("estimate-action", ready ? "Voir ma synthèse" : "Saisir le prix d’achat");
    if (ready) {
      text("loan-label", a.debt ? "Emprunt estimé" : "Apport mobilisé");
      text("loan-value", money(a.debt || a.equity));
      const creditLabel = !p.rate && !a.ins ? "Mensualité à 0 % hors assurance"
        : a.ins ? "1ʳᵉ échéance assurée" : "1ʳᵉ échéance hors assurance";
      text("payment-label", a.debt ? creditLabel : "Financement");
      text("payment-value", a.debt ? money(a.payment + a.ins) : "Sans emprunt");
    }
    const checks = reviewFields(p, a);
    const incomplete = checks.some(([key]) => key !== "salary");
    const open = $("quick-preview").querySelector(".review[open]");
    const indicator = (key, label, value) =>
      `<button data-metric="${key}" class="estimate-row"><span>${label} <i aria-hidden="true">?</i></span><b>${ready ? value : "—"}</b></button>`;
    const preview = LolaStudio.preview(state.result, { duration, signed, money, percent, fiscalWarning, incomplete });
    html(
      "quick-preview",
      preview + `
      <div class="estimate" ${ready ? "" : "hidden"}>
      ${ready ? '<small class="quick-note">' +
        (incomplete ? "Objectif à vérifier · " : LolaScenarios.assess(state.result).objective ? "Cible atteinte · " : "Sous la cible de ") +
        percent(p.required_return) + " par an</small>" : ""}
      <details class="preview-more" ${$("quick-preview").querySelector(".preview-more[open]") ? "open" : ""}>
        <summary>Coût et rentabilité locative</summary>
        <div class="estimate-row"><span>Coût initial total</span><b>${ready ? money(a.total) : "—"}</b></div>
        ${indicator("grossyield", "Brute sur coût immobilier", percent(a.gross_yield))}
        ${ready && a.acquisition_cost !== p.price
          ? '<div class="estimate-row"><span>Brute sur prix seul</span><b>' + percent(a.gross_price) + '</b></div>' : ""}
        ${indicator("netyield", "Nette de charges", percent(a.net_yield))}
        ${ready ? '<small class="quick-note">' + escape(LolaScenarios.rentalReading(state.result).note) + '</small>' : ""}
      </details>
      ${ready ? reviewHtml(checks, !!open) : ""}
      ${ready && a.equity < p.equity ? "<p>Sur l’apport saisi, seuls " + money(a.equity) + " sont mobilisés pour l’achat.</p>" : ""}
      </div>`,
    );
    $("sample-inline").hidden = !$("sample-open");
    LolaStudio.bindProjection($("quick-preview"));
  }
  function renderCapexEvents() {
    const parent = $("inputs-expenses").querySelector("details");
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
            <label for="capex-year-${index}">Année</label>
            <input
              type="number"
              min="1"
              max="100"
              step="1"
              value="${year}"
              id="capex-year-${index}" data-capex-year="${index}"
            >
          </div>
          <div class="form-field">
            <label for="capex-amount-${index}">Montant (€)</label>
            <input
              type="number"
              min="0"
              step="0.01"
              value="${amount}"
              id="capex-amount-${index}" data-capex-amount="${index}"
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
        queueSettings();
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
          queueSettings();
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
      const key = element.dataset.field;
      if (element.disabled || element.id.startsWith("detail-")) return;
      const source = editedViews.get(key) || element;
      draft[key] = readField(source);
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

  const panel = $("settings-panel");
  let updateTimer,
    fiscalWarning = "";
  function refreshDraft() {
    window.LolaScenarios?.reset();
    window.LolaTools?.resetOffer();
    window.LolaEnergy?.reset();
    $("field-return")?.remove();
    // Les deux modules conservent leurs réglages uniquement dans le projet actif.
    $("credit-plan").replaceChildren();
    $("arrears").replaceChildren();
    // Un import ou une remise à zéro remplace aussi les saisies secondaires.
    document.querySelectorAll("[data-editing]").forEach((el) => delete el.dataset.editing);
    positions.clear();
    rendered.clear();
    fiscalWarning = "";
    clearTimeout(updateTimer);
    draft = JSON.parse(JSON.stringify(state.inputs));
    panel.classList.remove("dirty");
    text("project-error", "");
    renderSettings();
  }
  function queueSettings() {
    clearTimeout(updateTimer);
    panel.classList.add("dirty");
    $("settings-save-status").dataset.status = "pending";
    text("settings-save-status", "Actualisation…");
    updateTimer = setTimeout(() => applySettings(false), 220);
  }
  panel.addEventListener("input", (event) => {
    const field = event.target;
    if (rentHelper.contains(field) || field.closest("#nearby, #energy-brief")) return;
    const key = field.dataset.field;
    if (key === "rent") {
      delete draft.rentProvision;
      resetRentHelper();
    }
    if (key && Array.isArray(draft.confirmedZeros))
      draft.confirmedZeros = draft.confirmedZeros.filter(name => name !== key);
    if (essentials.includes(key)) {
      const other = $((field.id.startsWith("detail-") ? "project-" : "detail-") + key);
      // Copier le texte formaté, y compris la virgule en cours de frappe.
      // L’écriture de .value ne redéclenche pas input.
      other.value = field.value;
      $("project-" + key).classList.toggle("wide-number", field.value.length >= 10);
      other.removeAttribute("aria-invalid");
      editedViews.set(key, field);
    }
    queueSettings();
  });
  document.addEventListener("click", event => {
    const button = event.target.closest("[data-zero]");
    if (!button || !applySettings()) return;
    const key = button.dataset.zero;
    if (draft[key] !== 0) return;
    const host = state.page === "project" ? $("quick-preview") : $("provisional");
    const keys = Array.isArray(draft.confirmedZeros) ? draft.confirmedZeros : [];
    draft.confirmedZeros = [...new Set([...keys, key])];
    panel.classList.add("dirty");
    if (applySettings()) (host.querySelector(".review summary") ||
      $(state.page === "project" ? "quick-apply" : "open-sheet")).focus({ preventScroll: true });
  });
  window.addEventListener("pagehide", () => applySettings(false));
  function taxFallback(error) {
    return (
      "Retour avant fiscalité. " + error.message + " Ouvrez Revenus et fiscalité pour ajuster le régime."
    );
  }
  function applySettings(focus = true) {
    clearTimeout(updateTimer);
    if (!panel.classList.contains("dirty")) return true;
    const previousError = $("field-error");
    previousError?.remove();
    panel.querySelector('[aria-describedby="field-error"]')?.removeAttribute("aria-describedby");
    try {
      collectSettings();
      if (draft.management + draft.gli > 100) {
        const problem =
          document.activeElement === $("project-management") ? document.activeElement : $("project-gli");
        problem.setAttribute("aria-invalid", "true");
        throw new RangeError("Gestion et garantie loyers impayés dépassent ensemble 100 % des loyers.");
      }
      const next = Finance.normalize(draft);
      let result;
      // Après une sortie forcée du mode fiscal, vérifier si le motif reste
      // valable. La correction n’active jamais l’impôt sans choix explicite.
      if (fiscalWarning && !next.afterTax && next.fiscal?.regime) {
        try {
          Finance.projection({ ...next, afterTax: true }, { limit: next.horizon });
          fiscalWarning = "";
        } catch (error) {
          fiscalWarning = taxFallback(error);
        }
      }
      try {
        result = Finance.analyze(next);
      } catch (error) {
        // Un changement peut sortir du champ fiscal. Ne jamais conserver
        // à l’écran le dernier résultat après impôt sur les anciennes données.
        if (!next.afterTax) throw error;
        next.afterTax = false;
        result = Finance.analyze(next);
        draft.afterTax = false;
        fiscalWarning = taxFallback(error);
      }
      state.inputs = next;
      state.result = result;
      if (state.delay >= next.horizon) state.buyLater = false;
      panel.classList.remove("dirty");
      text("project-error", "");
      renderCurrentPage();
      persist();
      return true;
    } catch (error) {
      const el = panel.querySelector('[aria-invalid="true"]');
      const label = el?.labels?.[0]?.textContent.trim();
      const message =
        label && !(error instanceof RangeError)
          ? "Vérifiez le champ « " + label + " » (valeur et précision)."
          : error.message;
      $("settings-save-status").dataset.status = "error";
      text("settings-save-status", "Modification non enregistrée");
      if (el) {
        const hint = document.createElement("small");
        hint.id = "field-error";
        hint.textContent = message;
        const wrapper = el.closest(".form-field");
        (wrapper || el.parentElement).append(hint);
        el.setAttribute("aria-describedby", hint.id);
      }
      text("project-error", el ? "" : message);
      $("quick-funding").hidden = true;
      $("quick-start").hidden = false;
      text("quick-start", "Estimation suspendue. Corrigez la saisie indiquée.");
      text("estimate-action", "Corriger la saisie");
      text("quick-preview", "Estimation suspendue. " + message);
      if (focus) {
        for (let box = el?.closest("details"); box; box = box.parentElement.closest("details"))
          box.open = true;
        if (el) {
          el.focus({ preventScroll: true });
          el.scrollIntoView({ block: "center" });
        } else $("project-error").scrollIntoView({ block: "center" });
      }
      return false;
    }
  }
  function resetProject() {
    if (!window.confirm("Réinitialiser toutes les hypothèses du projet ?")) return;
    // Même isolation que pour le chargement d'une copie, sans toucher aux simulations nommées.
    activateProject(prepareProject(initialProject));
    persist();
    $("project-title").setAttribute("tabindex", "-1");
    $("project-title").focus({ preventScroll: true });
    notify("Projet réinitialisé");
  }
  /* =====================================================
   06 — NAVIGATION
   ===================================================== */

  // Les vues déjà calculées restent montées. Conserver les champs secondaires
  // en cours de saisie lors d’un changement de données du projet.
  const positions = new Map(),
    rendered = new Map();
  const sections = ["performance", "funding", "sale", "scenarios", "accounts", "risk", "optimization", "strategy"];
  const route = () => (state.page === "analysis" ? state.analysis : state.page);
  function showPage(page, scroll = true, analysis = state.analysis) {
    if (!["summary", "analysis", "strategy", "project"].includes(page) || !applySettings()) return;
    if (page === "strategy") analysis = "strategy";
    if (page === "analysis" && analysis === "strategy") page = "strategy";
    const prior = route();
    // Restaurer la section même si la hauteur du contexte fiscal a changé.
    const anchors = [...$("page-" + state.page).querySelectorAll(
      ".financial-section[id], #overview, .options > details, .basics, #preview"
    )].filter(el => el.getClientRects().length && el.getBoundingClientRect().top <= 145);
    const anchor = anchors.at(-1);
    positions.set(prior, { y: window.scrollY, anchor, offset: anchor?.getBoundingClientRect().top });
    state.analysis = analysis;
    state.page = page;
    // Le contexte appartient à la navigation, y compris au retour sur une vue en cache.
    $("empty-analysis").hidden = !!state.inputs.price || page === "strategy";
    $("analysis-context").hidden = !state.inputs.price || analysis === "strategy" || analysis === "scenarios";
    const main = page === "strategy" ? "analysis" : page;
    LolaStudio.navigate(main, analysis);
    renderFocus();
    for (const key of ["summary", "analysis", "strategy", "project"])
      $("page-" + key).hidden = key !== page && key !== main;
    for (const key of sections) if (key !== "strategy") $("analysis-" + key).hidden = !state.inputs.price || analysis !== key;
    $("investment-diagnostic").hidden = !state.inputs.price || analysis !== "performance";
    $("analysis-performance").hidden = !state.inputs.price || analysis !== "performance";
    for (const btn of $$("[data-page],[data-analysis]")) {
      const active = btn.dataset.page === main || btn.dataset.analysis === analysis;
      btn.classList.toggle("active", active);
      if (active) btn.setAttribute("aria-current", "page");
      else btn.removeAttribute("aria-current");
    }
    taxSummary();
    if (rendered.get(route()) !== state.result) renderCurrentPage();
    else if (page !== "project") {
      if (page === "analysis" && analysis === "optimization") window.LolaTools?.refreshBidMarket();
      requestCharts();
    }
    window.Candia?.navigate(page, analysis);
    if (page !== "project") $("field-return")?.remove();
    if (scroll) {
      const saved = prior === route() ? null : positions.get(route());
      const y = saved?.y > 100 && saved.anchor?.getClientRects().length
        ? window.scrollY + saved.anchor.getBoundingClientRect().top - saved.offset : saved?.y || 0;
      window.scrollTo({ top: y, behavior: "instant" });
      if (!document.activeElement?.getClientRects().length || y > 100) {
        const title = $("page-" + main).querySelector("h1");
        title.tabIndex = -1;
        title.focus({ preventScroll: true });
      }
    }
  }
  function showAnalysis(section) {
    if (sections.includes(section)) showPage("analysis", true, section);
  }
  function preserveEdits(root, render) {
    const edits = [...root.querySelectorAll("input,select")].filter((e) => e.id && e.dataset.editing);
    const opened = [...root.querySelectorAll("details")].map((d) => d.open);
    render();
    root.querySelectorAll("details").forEach((d, i) => {
      if (opened[i]) d.open = true;
    });
    for (const el of edits) {
      const field = $(el.id);
      if (field) {
        if (field.type === "checkbox") field.checked = el.checked;
        else {
          // Conserver également le séparateur décimal et les espaces de groupement.
          if (el.dataset.grouped) {
            field.type = "text";
            field.dataset.grouped = "true";
            field.inputMode = "decimal";
          }
          field.value = el.value;
        }
        field.dataset.editing = "true";
      }
    }
  }
  document.addEventListener("input", (e) => {
    if (e.target.closest("#page-analysis,#page-strategy") && !e.target.closest("#offer-lab, #market-data, #credit-plan, #arrears"))
      e.target.dataset.editing = "true";
  });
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
        [p.sell ? "Produit net de cession" : "Valeur nette conservée", money(a.exit)],
        ["Durée de détention", duration(p.horizon * 12)],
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
      formula: "Flux mensuels et valeur terminale ramenés à la date d’achat, moins l’apport initial.",
      calculation: (a, p) => [
        ["Rendement annuel visé", percent(p.required_return)],
        ["Valeur actuelle des flux futurs, sortie comprise", signed(a.van + a.equity)],
        ["Apport initial", signed(-a.equity)],
        ["VAN aujourd’hui", signed(a.van)],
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
      title: "Couverture du crédit (DSCR)",
      paragraphs: [
        "DSCR = NOI / service de la dette.",
        "Un ratio inférieur à 1 signifie que les revenus nets d'exploitation ne couvrent pas entièrement les échéances bancaires.",
        "Un ratio de 1 correspond à l’égalité arithmétique entre les deux montants. Les travaux exceptionnels et l’impôt locatif sont exclus.",
      ],
      calculation: a => [
        ["Revenu net d’exploitation · an 1", money(a.noi)],
        ["Crédit et assurance · an 1", money(a.first_service)],
        ["Solde avant travaux exceptionnels et impôt locatif", signed(a.noi - a.first_service)],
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
      calculation: (a, p) => [
        [p.sell ? "Produit net de cession" : "Valeur nette conservée", money(a.exit)],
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
          ["Projection calculée", duration(a.limit * 12)],
        ];
        if (a.be !== null) {
          const gainAt = a.saleGains[a.be];
          const crossing = [["Gain au seuil", signed(gainAt)]];
          if (a.be > 0) crossing.unshift(["Gain si vente un mois avant", signed(a.saleGains[a.be - 1])]);
          rows.splice(1, 0, ...crossing);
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
        "Un même rendement brut peut financer deux projets très différents. Le minimum facultatif vient de vos objectifs. Aucun seuil universel de qualité n’est appliqué.",
        "L’équilibre en an 1 correspond à un flux annuel nul avant impôt locatif. Loyer mensuel nécessaire = sorties indépendantes du loyer ÷ [mois loués équivalents × (1 − part de gestion et de garantie)].",
        "Ce loyer théorique ne garantit ni la demande, ni le respect du plafond légal, ni l’absence de déficits ponctuels. Le rendement à la revente s’évalue avec les flux de toute la détention.",
      ],
      formula: "(Loyer mensuel × 12) / coût immobilier × 100",
      calculation: (a, p) => [
        ["Loyer annuel théorique", money(p.rent * 12)],
        ["Coût immobilier", money(a.acquisition_cost)],
        ["Prix d’achat seul", money(p.price)],
        ["Rendement sur prix seul", percent(a.gross_price)],
        ["Rendement brut sur coût immobilier", percent(a.gross_yield)],
        ...(p.gross_yield_target ? [["Votre minimum sur coût", percent(p.gross_yield_target)]] : []),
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
        const known = p.salary > 0 || confirmed(p, "salary");
        return [
          ["Revenus nets avant impôt", known ? money(p.salary) : "À renseigner"],
          ["Loyer brut retenu à " + percent(p.bank_rent_share), money(b.recognized_rent)],
          ["Revenus pris en compte", known ? money(b.income) : "À compléter"],
          ["Autres crédits (assurance comprise)", money(p.other_loans)],
          ["Crédit locatif (assurance comprise)", money(b.existing_payments - p.other_loans)],
          ["Total mensualités", money(b.existing_payments)],
          ["Taux d’endettement", known ? percent(b.debt_ratio) : "À compléter"],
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
        "Loyers encaissés moins les charges, travaux exceptionnels, échéances bancaires et impôts locatifs si activés.",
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
        ...(a.ledger ? [["Impôt et prélèvements sociaux / mois", signed(-Finance.mean(a.taxes.slice(0, 12)))]] : []),
        ["Moyenne mensuelle · an 1", monthly(a.cf_month)],
        ["Moyenne mensuelle sur la détention, hors sortie", monthly((a.distributions - a.effort) / (a.flows.length - 1))],
        ["Plus fort déficit mensuel, travaux inclus", money(a.worst_effort)],
      ],
    },
  };
  // Lire d’abord le résultat, puis retrouver les flux et la convention de calcul.
  function bankReference(d) {
    const { inputs: p, borrowing: bank } = d;
    if ((!p.salary && !confirmed(p, "salary")) || bank.debt_ratio === null)
      return "Revenus à renseigner pour interpréter le taux.";
    const cap = Math.min(35, p.max_debt_ratio);
    const limit = p.max_debt_ratio < 35 ? "limite personnelle de " : "repère HCSF de ";
    const comparison = bank.debt_ratio > cap + 1e-7 ? "Au-dessus" : "Dans les limites";
    return comparison + (cap < 35 ? " de votre " : " du ") + limit + percent(cap) +
      (p.salary ? "" : " · hors salaire");
  }

  function metricSource(key) {
    const ref = (url, title) =>
      '<a target="_blank" rel="noopener noreferrer" href="' + url + '">' + title + ' ↗</a>';
    let content;
    if (key === "debtratio") {
      content = ref("https://www.economie.gouv.fr/hcsf/mesures/mesure-relative-loctroi-de-credits-immobiliers",
        "Haut Conseil de stabilité financière · octroi de crédit") +
        " · Les 35 % et 25 ans concernent l’octroi du prêt. La pondération du loyer est une hypothèse modifiable.";
    } else if (["grossyield", "netyield", "dscr"].includes(key)) {
      content = "Ratios calculés par LOLA à partir de vos flux. Pour vérifier le loyer hors charges, consultez " +
        ref("https://www.service-public.gouv.fr/particuliers/vosdroits/F1314", "l’encadrement des loyers") +
        ". La " + ref("https://www.data.gouv.fr/datasets/carte-des-loyers-indicateurs-de-loyers-dannonce-par-commune-en-2025/",
        "carte de l’État 2025") + " indique des loyers d’annonce charges comprises. Elle ne fixe aucun minimum de rendement.";
    } else if (["gain", "propertynet", "breakeven"].includes(key)) {
      content = "Le résultat dépend du prix de sortie simulé. Vérifiez la valeur de départ avec les " +
        ref("https://www.data.gouv.fr/datasets/demandes-de-valeurs-foncieres", "ventes passées de la DGFiP") +
        ". Ces transactions ne prédisent pas les prix futurs.";
    } else if (key === "cashflow" && state.inputs.afterTax) {
      const furnished = ["bic", "lmnp"].includes(state.inputs.fiscal.regime);
      content = ref("https://www.impots.gouv.fr/particulier/location-" + (furnished ? "meublee" : "vide-de-meubles"),
        "DGFiP · revenus de location " + (furnished ? "meublée" : "nue")) +
        " · L’impôt estimé est réparti par mois. Les dates de prélèvement peuvent différer.";
    }
    return content ? '<p class="metric-source">' + content + '<small>Sources consultées le 20 décembre 2026.</small></p>' : "";
  }

  function metricReading(key, a, p) {
    const horizon = duration(p.horizon * 12);
    const target = percent(p.required_return);
    const mode = p.afterTax ? "Après fiscalité estimée" : "Avant fiscalité du projet";
    const over = a.be > p.horizon * 12;
    const hurdle = Math.abs(a.van) < 0.005 ? "Les flux couvrent la cible."
      : (a.van > 0 ? "Excédent de " : "Manque de ") + money(Math.abs(a.van)) +
        " en valeur d’aujourd’hui par rapport à la cible de " + target + " par an.";
    const rent = LolaScenarios.rentalReading(state.result);
    const b = state.result.borrowing;
    const coverage = a.first_service <= 0 ? "Aucune échéance en première année."
      : Math.abs(a.noi - a.first_service) < 0.005 ? "Les loyers nets couvrent exactement le crédit et son assurance."
      : (a.noi < a.first_service ? "Pour couvrir le crédit assuré, il manque " : "Après crédit assuré, il reste ") +
        money(Math.abs(a.noi - a.first_service)) + " sur l’année, avant travaux exceptionnels et impôt locatif.";
    const readings = {
      netyield: [percent(a.net_yield), "Sur coût immobilier · an 1",
        "Après vacance et charges, les loyers laissent " + money(a.noi) + " sur l’année. " + coverage],
      dscr: [a.first_service > 0 ? multiple(a.dscr) : "Sans échéance", "Loyers nets / crédit assuré · an 1", coverage],
      debtratio: [p.salary || confirmed(p, "salary") ? percent(b.debt_ratio) : "À compléter",
        "Après projet · estimation bancaire", bankReference(state.result) +
        (p.max_debt_ratio > 35 ? " Votre limite de " + percent(p.max_debt_ratio) + " ne modifie pas le repère HCSF." : "") +
        (a.debt && p.years > 25 ? " Au-delà de 25 ans, vérifiez la durée avec la banque." : "")],
      equity: [money(a.equity), "Au moment de l’achat",
        (p.equity > a.total ? "L’apport est plafonné au besoin de financement. " : "") +
        "Prévoyez aussi les mois déficitaires. Le plus élevé représente " + money(a.worst_effort) + " sur " + horizon + "."],
      cashflow: [monthly(a.cf_month), mode + " · an 1",
        "Sur les " + horizon + " de détention, la moyenne atteint " +
        monthly((a.distributions - a.effort) / (p.horizon * 12)) + " hors achat et revente. Les travaux ponctuels peuvent creuser un mois isolé."],
      grossyield: [percent(a.gross_yield), "Sur coût immobilier · hors financement",
        rent.explanation + " Sur le prix seul, le rendement brut est de " + percent(a.gross_price) + "."],
      propertynet: [money(a.property_equity), "Valeur du bien moins la dette à " + horizon,
        "Une vente à cette date laisserait " + signed(a.finalSale.net) + " " +
        (p.afterTax ? "après frais et impôt de cession estimé." : "après frais, avant impôt de cession.") +
        (p.sell ? "" : " Votre bilan conserve le bien.")],
      gain: [signed(a.gain), mode + " · " + horizon,
        (p.sell ? "Revente incluse. " : "Valeur conservée, sans vente. ") + hurdle],
      irr: [valid(a.irr) ? percent(a.irr) + " par an" : "TRI indisponible", mode + " · " + horizon,
        (valid(a.irr) ? "" : a.irr_status + " ") + hurdle],
      van: [signed(a.van), mode + " · cible de " + target + " par an",
        "Le gain nominal à " + horizon + " est de " + signed(a.gain) + ". " + hurdle],
      breakeven: [duration(a.be), mode + " · vente simulée",
        (a.be === null ? "Aucune vente à l’équilibre sur " + duration(a.limit * 12) + "."
          : over ? "Ce premier seuil dépasse votre horizon de " + horizon + "."
          : "Ce premier seuil se situe dans vos " + horizon + " de détention.") +
        " Il mesure la récupération du capital, sans exiger le rendement cible de " + target + "."],
    };
    return readings[key];
  }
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
    if (key === "grossyield" && calculation.length) {
      const r = LolaScenarios.rentalBenchmark(state.result);
      calculation.push(
        ["Mois loués équivalents · an 1", number(r.months)],
        ["Gestion et garantie sur loyers perçus", percent(r.share * 100)],
        ["Charges indépendantes du loyer", money(r.fixed)],
        ["Crédit assuré et travaux exceptionnels", money(a.first_service + r.works)],
        ["Loyer HC d’équilibre avant impôt locatif", r.rent === null ? "Indisponible" : money(r.rent)],
      );
    }
    const reading = calculation.length && metricReading(key, a, p);
    const provisional = reading && reviewFields(p, a).some(([k]) => k !== "salary");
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
        ${reading ? `<div class="metric-reading"><small>${provisional ? "Provisoire · " : ""}${escape(reading[1])}</small>
          <strong class="${/^[-−]/.test(reading[0]) ? "negative" : ""}">${escape(reading[0])}</strong><p>${escape(reading[2])}</p></div>
          <details><summary>Définition et méthode de calcul</summary>` : ""}
        ${metric.paragraphs.map((p) => `<p>${escape(p)}</p>`).join("")}
        ${metric.formula ? `<div class="metric-formula"><h3>Formule</h3><p>${escape(metric.formula)}</p></div>` : ""}
        ${metricSource(key)}
        ${reading ? "</details>" : ""}
        ${calculation.length ? `<div class="metric-calculation"><h3>Calcul avec vos hypothèses</h3><dl>${calculation.map(([label, value]) => `<div><dt>${escape(label)}</dt><dd>${escape(value)}</dd></div>`).join("")}</dl></div>` : ""}
      </div>
    `;
    bind("close-metric-dialog", "click", () => {
      dialog.close();
    });
    if (typeof dialog.showModal === "function") {
      if (!dialog.open) dialog.showModal();
      dialog.scrollTop = 0;
    }
  }
  /* =====================================================
   09 — SYNTHÈSE DU PROJET
   ===================================================== */
  // Les hypothèses non encore appliquées dans le panneau restent dans draft.
  const form = $("tax-form"),
    control = (name) => form.elements.namedItem(name);

  const byRegime = [
    [
      "real",
      "eligibleWorks",
      "Travaux déductibles à l’achat (€)",
      "Seulement la part justifiée des travaux initiaux de réparation, entretien ou amélioration. Hors reconstruction et agrandissement. Laissez 0 en cas de doute.",
    ],
    [
      "real",
      "globalIncome",
      "Revenu imposable annuel hors projet (€)",
      "Base disponible pour absorber le déficit foncier. Avec la méthode par revenus, LOLA la calcule.",
    ],
    [
      "bic lmnp",
      "professionalIncome",
      "Revenus professionnels annuels du foyer (€)",
      "Après frais professionnels. Au-delà de 23 000 € de recettes et si celles-ci excèdent les revenus professionnels retenus, le statut professionnel doit être vérifié.",
    ],
    [
      "bic lmnp",
      "provisions",
      "Charges récupérées par mois (€)",
      "Provisions facturées au locataire en plus du loyer hors charges. Elles comptent dans les recettes et sont supposées reversées.",
    ],
    [
      "bic lmnp",
      "cfe",
      "CFE annuelle dès l’an 2 (€)",
      "La cotisation foncière des entreprises dépend de la commune et des exonérations. Indiquez le montant estimé si vous y êtes soumis.",
    ],
    [
      "bic lmnp",
      "accounting",
      "Comptabilité annuelle (€)",
      "Honoraires payés à votre comptable. Ne les saisissez pas une seconde fois dans les charges.",
    ],
    [
      "lmnp",
      "land",
      "Part du terrain (%)",
      "Le terrain ne s’amortit pas. Estimez sa part dans le prix à partir de références locales.",
    ],
    ["lmnp", "buildingYears", "Bâtiment (ans)", "Durée moyenne d’utilisation estimée hors terrain."],
    ["lmnp", "worksYears", "Travaux (ans)", "Durée des travaux initiaux supposés immobilisés."],
    ["lmnp", "furnitureYears", "Mobilier (ans)", "Durée d’utilisation des meubles et équipements."],
  ];
  function amount(key, empty = 0) {
    const el = control(key);
    const unit = ["children", "buildingYears", "worksYears", "furnitureYears"].includes(key)
      ? "" : key === "land" ? "%" : "€";
    const raw = LolaInterface.projectNumber(el.value, unit).replace(/\s/g, "").replace(",", ".");
    if (!raw) return empty;
    if (!/^\d+(?:\.\d{1,2})?$/.test(raw) || !Number.isFinite(Number(raw))) {
      const example = unit === "€" ? " Exemple accepté : 46 000,50 €." : "";
      throw taxFieldError(key, "Vérifiez « " + el.closest("label").firstChild.textContent.trim() + " »." + example);
    }
    return Number(raw);
  }
  function taxFieldError(name, message) {
    return Object.assign(new Error(message), { field: name });
  }
  function clearTaxError() {
    text("tax-error", "");
    $("tax-inline-error")?.remove();
    for (const el of form.querySelectorAll('[aria-invalid="true"]')) {
      el.removeAttribute("aria-invalid");
      el.removeAttribute("aria-errormessage");
    }
  }
  function showTaxError(err) {
    clearTaxError();
    text("tax-error", err.message);
    let target = err.field && control(err.field);
    if (target) {
      for (let n = target.parentElement; n && n !== form; n = n.parentElement)
        if (n.tagName === "DETAILS" && !n.hidden) n.open = true;
      if (!target.getClientRects().length) target = null;
    }
    if (target) {
      target.setAttribute("aria-invalid", "true");
      text("tax-error", "");
      const message = document.createElement("small");
      message.id = "tax-inline-error";
      message.setAttribute("role", "alert");
      message.textContent = err.message;
      target.closest("label").after(message);
      target.setAttribute("aria-errormessage", message.id);
    }
    const focus = target || $("tax-error");
    focus.focus({ preventScroll: true });
    focus.scrollIntoView({ block: "center", behavior: "instant" });
  }

  // Un changement d’unité ne doit jamais multiplier implicitement le revenu par douze.
  let acceptedPeriod;
  function wageGuide() {
    const monthly = control("period").value === "monthly";
    const keys = control("family").value === "couple" ? ["wage", "partner"] : ["wage"];
    const entered = keys.some(key => control(key).value.trim());
    if (!entered) acceptedPeriod = control("period").value;
    const pending = acceptedPeriod !== control("period").value;
    $("period-check").hidden = !pending;
    let hint = monthly ? "Indiquez la moyenne mensuelle nette imposable, primes comprises. Elle sera multipliée par 12."
      : "Reprenez le cumul net fiscal de décembre ou la case 1AJ (1BJ pour le conjoint).";
    try {
      const values = keys.map(key => amount(key, null));
      if (!values.includes(null)) {
        const sum = values.reduce((a, b) => a + b, 0);
        hint = (monthly ? money(sum) + " × 12 = " : "") + money(sum * (monthly ? 12 : 1)) +
          " de salaires annuels avant frais professionnels.";
      }
    } catch { /* Le contrôle de saisie précise le champ à corriger. */ }
    text("wage-guide", hint);
    text("period-question", pending ? "Montants saisis " +
      (monthly ? "par mois" : "par an") + ". Confirmez cette période avant de poursuivre." : "");
  }
  function settlePeriod(keep) {
    if (keep) acceptedPeriod = control("period").value;
    control("period").value = acceptedPeriod;
    control("period").dispatchEvent(new Event("input", { bubbles: true }));
    control("period").focus();
  }
  $("period-accept").onclick = () => settlePeriod(true);
  $("period-back").onclick = () => settlePeriod(false);
  function readHome() {
    const family = control("family").value,
      couple = family === "couple";
    if (acceptedPeriod !== control("period").value)
      throw taxFieldError("period", "Confirmez la période des salaires ou annulez le changement.");
    if (amount("wage", null) === null)
      throw taxFieldError("wage", "Renseignez votre salaire net imposable ou 0 en l’absence de salaire.");
    if (couple && amount("partner", null) === null)
      throw taxFieldError("partner", "Renseignez le salaire net imposable du conjoint ou 0 en l’absence de salaire.");
    if (family === "isolated" && !amount("children"))
      throw taxFieldError("children", "La case T nécessite au moins un enfant à charge dans ce modèle.");
    return Fiscality.household({
      family,
      children: amount("children"),
      period: control("period").value,
      wage: amount("wage"),
      partner: couple ? amount("partner") : 0,
      actual: amount("actual", null),
      partnerActual: couple ? amount("partnerActual", null) : null,
      other: amount("other"),
      deductions: amount("deductions"),
      reductions: amount("reductions"),
      credits: amount("credits"),
    });
  }
  function lines(entries) {
    return (
      '<dl class="ir-lines">' +
      entries.map(([k, v]) => "<div><dt>" + escape(k) + "</dt><dd>" + escape(v) + "</dd></div>").join("") +
      "</dl>"
    );
  }
  function homeDetail(home, r) {
    const first = home.first,
      second = home.second;
    return (
      '<details class="ir-detail"><summary>Comprendre mon calcul, tranche par tranche</summary>' +
      lines([
        ["Salaires nets imposables annuels", money(first.gross + second.gross)],
        ["Frais professionnels", signed(-first.costs - second.costs)],
        ["Autres revenus nets", money(home.input.other)],
        ["Charges déductibles", signed(-home.input.deductions)],
        ["Revenu soumis au barème", money(r.income)],
        ["Parts fiscales", number(home.parts)],
        ["Revenu par part", money(r.quotient)],
      ]) +
      "<p>LOLA divise le revenu par le nombre de parts, applique chaque taux uniquement à la fraction concernée, puis multiplie par les parts. Les montants ci-dessous sont ceux du foyer entier, avant plafonnement.</p>" +
      lines(
        r.bands
          .filter((b) => b.amount > 0)
          .map((b) => [money(b.amount) + " × " + percent(b.rate), money(b.tax)]),
      ) +
      lines([
        ["IR avant plafonnement", money(r.uncapped)],
        ["Correction du quotient familial", signed(r.gross - r.uncapped)],
        ["Décote", signed(-r.discount)],
        ["Réductions", signed(-r.reduction)],
        ["Seuil de recouvrement", signed(-r.waived)],
        ["Crédits", signed(-r.credits)],
        ["IR annuel net", money(r.tax)],
      ]) +
      "<p>Chaque adulte compte pour une part, les deux premiers enfants pour une demi-part chacun, puis une part par enfant. La case T ajoute une demi-part ici. Le gain est limité à 1 807 € par demi-part ordinaire, ou 4 262 € pour le premier enfant d’un parent isolé.</p>" +
      "<p>Le forfait de 10 % va de 509 € à 14 555 € par salarié, sans dépasser son salaire. La décote réduit les petits impôts. Un impôt inférieur à 61 € avant crédits n’est généralement pas recouvré. Les arrondis peuvent entraîner un écart de quelques euros.</p></details>"
    );
  }
  function liveHome() {
    const auto = control("method").value === "auto";
    if (!$("ir-save").hidden) text("home-help", "Impôt du foyer seul · barème 2026 sur les revenus 2025.");
    else text("home-help", auto ? "Indiquez le net imposable de votre fiche de paie. LOLA calcule l’écart d’impôt avec et sans le bien."
      : "Estimation simplifiée à taux fixe, sans recalcul de l’impôt du foyer.");
    for (const button of form.querySelectorAll("[data-method]"))
      button.setAttribute("aria-pressed", String(button.dataset.method === control("method").value));
    $("ir-auto").hidden = !auto;
    $("ir-manual").hidden = auto;
    form
      .querySelectorAll("[data-couple]")
      .forEach((el) => (el.hidden = control("family").value !== "couple"));
    if (!auto) return;
    wageGuide();
    try {
      const home = readHome(),
        r = Fiscality.incomeTax(home);
      const old = [...$("ir-live").querySelectorAll("details")].map((el) => el.open);
      html(
        "ir-live",
        '<div class="ir-hero"><span>IR estimé du foyer hors projet</span><strong>' +
          money(r.tax) +
          " / an</strong><span>" +
          money(r.tax / 12) +
          " par mois · " +
          number(r.parts) +
          (r.parts > 1 ? " parts" : " part") +
          "</span></div>" +
          lines([
            ["Taux moyen sur le revenu imposable", percent(r.average)],
            ["Tranche marginale (TMI)", percent(r.rate)],
          ]) +
          "<details><summary>Comment lire ma tranche marginale ?</summary><p>La TMI est le taux de la dernière tranche atteinte" +
          (r.capped ? " après plafonnement du quotient familial" : "") +
          ". Les premiers euros restent imposés aux taux inférieurs. Votre prélèvement à la source est une avance sur cet impôt.</p><p>Par exemple, pour 30 000 € imposables après frais avec une part, seuls les 421 € au-dessus de 29 579 € passent à 30 %.</p></details>" +
          homeDetail(home, r),
      );
      $("ir-live")
        .querySelectorAll("details")
        .forEach((el, i) => {
          if (old[i]) el.open = true;
        });
    } catch (e) {
      text("ir-live", e.message);
    }
  }
  function rentalFields() {
    syncRegimes();
    const lease = control("lease").value,
      furnished = lease === "furnished",
      regime = control("regime").value;
    const auto = control("method").value === "auto";
    form.querySelectorAll("[data-regimes]").forEach((el) => {
      const input = el.querySelector("input");
      el.hidden =
        !el.dataset.regimes.split(" ").includes(regime) ||
        (auto && ["professionalIncome", "globalIncome"].includes(input.name));
      input.disabled = el.hidden;
    });
    $("ir-amort").hidden = regime !== "lmnp";
    $("ir-rent-costs").hidden = !furnished;
    $("ir-lesson").hidden = $("regime-terms").hidden = !regime;
    $("to-home").disabled = $("reuse-tax").disabled = !regime;
    if (!regime) {
      text("regime-guide", "Choisissez le régime à étudier pour passer au calcul de l’impôt.");
      $("regime-guide").classList.remove("over-limit");
      return;
    }
    const micro = ["micro", "bic"].includes(regime);
    const projected = state.result?.result;
    const rent = projected && state.inputs.price && state.inputs.rent
      ? projected.rent_series.slice(0, 12).reduce((sum, value) => sum + value, 0) : null;
    const over = regime === "micro" && rent !== null && Fiscality.exceeds(rent, Fiscality.rules.bareLimit);
    const lesson = furnished
      ? micro ? "Ajoutez les provisions récupérées dans les options. Le forfait porte sur les recettes charges comprises."
        : "Vérifiez le terrain, le mobilier et les frais comptables. L’amortissement peut aussi modifier l’impôt à la revente."
      : micro ? over ? "Ce seul bien dépasse le plafond du foyer dès l’an 1. Sélectionnez le réel foncier."
        : "Pour 100 € de loyers, 70 € entrent dans la base imposable. Vérifiez aussi vos autres loyers fonciers."
        : "Vérifiez les travaux déductibles. Les intérêts peuvent réduire la base imposable, le capital remboursé reste à votre charge.";
    const example = regime === "micro" && !over && rent !== null
      ? "Sur " + money(rent) + " de loyers prévus en an 1, " + money(rent * (1 - Fiscality.rules.bareAllowance)) +
        " entrent dans la base imposable. Le plafond tient compte des autres loyers fonciers du foyer."
      : lesson;
    text("regime-guide", example);
    $("regime-guide").classList.toggle("over-limit", over);
    const label = furnished
      ? "Location meublée non professionnelle (LMNP) · bénéfices industriels et commerciaux (BIC)"
      : "Location nue · revenus fonciers";
    const rule = furnished
      ? "Le micro-BIC retient 50 % des recettes, charges comprises, après un abattement d’au moins 305 € limité aux recettes. Le plafond applicable aux recettes 2026 est de 83 600 € sur l’une au moins des deux années précédentes. Celui de 77 700 € concerne les recettes 2025 déclarées en 2026. Deux dépassements successifs excluent le micro l’année suivante."
      : "Le micro-foncier est en principe accessible jusqu’à 15 000 € de loyers hors charges par an pour tout le foyer. Le fisc enlève 30 % et impose les 70 % restants. Certains dispositifs spéciaux l’excluent.";
    const real = furnished
      ? "Le réel déduit les charges justifiées et l’usure comptable du bâtiment et du mobilier. Cet amortissement est plafonné et reportable. À la vente, les amortissements immobiliers déduits augmentent en principe la plus-value depuis le 15 février 2025."
      : "Au réel, les charges admises et les intérêts sont déduits. L’option engage en principe trois ans. Un déficit hors intérêts peut réduire le revenu global dans la limite ordinaire de 10 700 € par an si le bien reste loué jusqu’à fin N+3. Le solde foncier se reporte jusqu’à dix ans.";
    html(
      "ir-lesson",
      "<h4>" +
        label +
        '</h4><p class="ir-tip">' +
        (micro ? rule : real) +
        "</p><details><summary>" +
        (micro ? "Quand envisager le réel ?" : "Comment fonctionne le micro ?") +
        "</summary><p>" +
        (micro ? real : rule) +
        "</p><p>Au micro, aucune charge réelle ne s’ajoute à l’abattement. Comparez le résultat sur toute la détention, vente comprise si activée.</p></details><p>Prélèvements sociaux sur la base positive · " +
        (furnished ? "18,6 %" : "17,2 %") +
        ". Le remboursement du capital ne réduit pas cette base.</p>",
    );
  }
  function rentalOptions(selected) {
    const lease = control("lease").value;
    const keys = lease === "bare" ? ["micro", "real"] : lease === "furnished" ? ["bic", "lmnp"] : [];
    control("regime").innerHTML = keys
      .map((k) => '<option value="' + k + '">' + Fiscality.regimes[k] + "</option>")
      .join("");
    if (keys.includes(selected)) control("regime").value = selected;
    // Un régime reporté explicitement ne doit pas devenir le premier de la liste.
    if (selected === null) control("regime").selectedIndex = -1;
    control("regime").disabled = !lease;
    rentalFields();
  }
  function fiscalInputs() {
    const regime = control("regime").value;
    if (!regime) throw Error("Choisissez une location nue ou meublée.");
    const q = { regime, tmi: control("tmi").value };
    // Conserver les hypothèses du réel pour le comparatif avec le micro.
    if (regime === "micro") q.eligibleWorks = amount("eligibleWorks");
    if (regime === "bic")
      for (const key of ["land", "buildingYears", "worksYears", "furnitureYears"]) q[key] = amount(key);
    if (control("method").value === "auto") q.household = readHome().input;
    for (const [, key] of byRegime) if (!control(key).disabled) q[key] = amount(key);
    return Fiscality.config(q);
  }
  // Les coûts d’exploitation (y compris CFE et comptabilité) restent identiques
  // dans les deux modes. Inverser seulement les flux fiscaux du moteur évite
  // une seconde projection et conserve le même bail et le même financement.
  function taxReading(a) {
    if (!a?.inputs?.afterTax || !a.inputs.price || !a.ledger?.rows?.length) return null;
    const monthlyChange = -a.ledger.rows[0].total / 12;
    return {
      beforeMonth: a.cf_month - monthlyChange,
      afterMonth: a.cf_month,
      monthlyChange,
      beforeGain: a.gain + a.taxTotal,
      afterGain: a.gain,
      rentChange: a.saleTax - a.taxTotal,
      saleChange: a.inputs.sell ? -a.saleTax : null,
      gainChange: -a.taxTotal,
    };
  }

  function taxGlance(a) {
    const t = taxReading(a);
    if (!t) return "";
    const pre = Finance.projection({ ...a.inputs, afterTax: false });
    const first = x => x.be == null || x.be > x.inputs.horizon * 12 ? "Non atteint" : duration(x.be);
    const durationLabel = duration(a.inputs.horizon * 12).replace(" ", " ");
    const row = (title, basis, before, after) =>
      `<tr><th scope="row">${title}<small>${basis}</small></th>
        <td>${signed(before)}</td><td>${signed(after)}</td></tr>`;
    return `<div class="tax-transition"><table aria-label="Effet estimé de la fiscalité du bien">
      <thead><tr><th scope="col">Estimation</th><th scope="col">Avant impôt</th><th scope="col">Après impôt</th></tr></thead>
      <tbody>
      ${row("Solde par mois", "Moyenne · an 1", t.beforeMonth, t.afterMonth)}
      ${row("Gain net", (a.inputs.sell ? "Revente à " : "Sans vente · ") + durationLabel, t.beforeGain, t.afterGain)}
      <tr><th scope="row">TRI annuel</th><td>${percent(pre.irr)}</td><td>${percent(a.irr)}</td></tr>
      <tr><th scope="row">Premier seuil<small>Sur la durée choisie</small></th><td>${first(pre)}</td><td>${first(a)}</td></tr>
      </tbody></table></div>`;
  }

  function taxDelta(a) {
    const t = taxReading(a);
    if (!t) return "";
    return `<span class="tax-delta"><span><b>${signed(t.monthlyChange)}</b> / mois en an 1</span>
      <span><b>${signed(t.gainChange)}</b> sur ${duration(a.inputs.horizon * 12)}</span></span>`;
  }

  bind("mode-help", "click", () => {
    if (!applySettings()) return;
    const { inputs: p, result: a } = state.result;
    const msg = fiscalWarning || (!p.price ? "Saisissez le prix pour estimer les effets sur votre projet."
      : p.fiscal?.regime ? "Activez « Après fiscalité » pour mesurer l’effet de votre régime."
      : "Choisissez le régime du bien et renseignez vos revenus ou votre tranche pour obtenir une estimation.");
    html("mode-example", taxGlance(a) || "<p>" + escape(msg) + "</p>");
    $("mode-guide").showModal();
  });
  bind("mode-guide", "close", () => text("mode-example", ""));
  bind("mode-close", "click", () => $("mode-guide").close());
  bind("mode-configure", "click", () => {
    $("mode-guide").close();
    configureTax();
  });

  function rentalPreview() {
    if (!control("lease").value) {
      text("ir-check", "");
      return;
    }
    try {
      const q = fiscalInputs(),
        p = state.inputs;
      const x = Finance.projection({ ...p, afterTax: true, fiscal: q }, { limit: p.horizon });
      const y = x.ledger.rows[0];
      if ($("ir-review").open) reviewTax(q, x);
      html(
        "ir-check",
        (taxGlance(x) || "Renseignez le prix d’achat pour évaluer la fiscalité du bien.") +
          (["bic", "lmnp"].includes(q.regime) && Fiscality.exceeds(y.rent, Fiscality.rules.professional)
            ? "<p>Le statut professionnel (LMP) est possible si les recettes du foyer dépassent à la fois 23 000 € et les autres revenus professionnels retenus (" +
              money(q.professionalIncome) +
              "). LOLA bloque alors la simulation LMNP.</p>"
            : "") +
          (x.limit >= p.horizon && x.ledger.rows[x.limit]?.warning
            ? '<details class="future-tax"><summary>Si vous prolongez la détention</summary><p>À partir de l’année ' +
              (x.limit + 1) + ", hors durée choisie, le régime devra être revu. " +
              escape(x.ledger.rows[x.limit].warning) + "</p></details>"
            : ""),
      );
    } catch (e) {
      text("ir-result", e.message);
      text("ir-check", /Renseignez (votre|le) salaire|tranche marginale|Confirmez la période/i.test(e.message) ? "" : e.message);
      if (e instanceof RangeError && /Micro-foncier|micro-BIC/.test(e.message)) {
        const btn = document.createElement("button");
        btn.type = "button";
        btn.textContent = "Essayer le régime réel";
        btn.onclick = () => {
          control("regime").value = control("lease").value === "bare" ? "real" : "lmnp";
          rentalFields();
          rentalPreview();
          clearTaxError();
          $("to-regime").focus();
        };
        $("ir-check").append(btn);
      }
    }
  }
  function baseExplanation(q, y) {
    if (q.regime === "micro" || q.regime === "bic")
      return (
        "Sur " +
        money(y.rent) +
        " de recettes, le forfait enlève " +
        money(y.rent - y.base) +
        ". Il reste " +
        money(y.base) +
        " imposables. Les charges réelles restent payées dans votre trésorerie."
      );
    return (
      "Le réel déduit les frais admis et les intérêts." +
      (q.regime === "lmnp"
        ? " L’amortissement déduit atteint " +
          money(y.amort) +
          ", avec " +
          money(y.pending) +
          " en attente. Il réduit la base sans nouvelle sortie de trésorerie."
        : "") +
      (y.stock > 0 ? " Déficit restant à reporter sur les loyers futurs · " + money(y.stock) + "." : "")
    );
  }
  function reviewTax(q, a) {
    const p = state.inputs, y = a.ledger.rows[0];
    const b = y.baseline,
      w = y.withProject;
    const message =
      b && b.rate !== w.rate
        ? "La tranche marginale passe de " +
          percent(b.rate) +
          " à " +
          percent(w.rate) +
          ". Seule la fraction dans chaque tranche est taxée à son taux."
        : b
          ? "La tranche marginale reste à " + percent(b.rate) + "."
          : "Estimation à tranche constante de " + percent(q.tmi) + ".";
    const net = y.total;
    html(
      "ir-result",
      '<div class="ir-hero"><span>' +
        (net < 0 ? "Économie fiscale" : "Impôt et prélèvements liés au bien") +
        " · an 1</span><strong>" +
        money(Math.abs(net) / 12) +
        " / mois</strong><span>" +
        money(Math.abs(net)) +
        " sur douze mois · " +
        Fiscality.regimes[q.regime] +
        "</span></div>" +
        lines([
          ["Recettes fiscales", money(y.rent)],
          ["Base locative imposable", money(y.base)],
          ...(y.global ? [["Déficit imputé au revenu global", money(y.global)]] : []),
          ...(b
            ? [
                ["IR du foyer sans location", money(b.tax)],
                ["IR du foyer avec location", money(w.tax)],
              ]
            : []),
          ["Variation d’IR", signed(y.ir)],
          ["Prélèvements sociaux", money(y.ps)],
          ["Total associé au projet", signed(net)],
        ]) +
        '<p class="ir-tip">' +
        escape(baseExplanation(q, y)) +
        "</p>" +
        "<p>" +
        message +
        (b && b.discount !== w.discount
          ? " La décote passe de " +
            money(b.discount) +
            " à " +
            money(w.discount) +
            ", ce qui modifie aussi l’écart d’impôt."
          : "") +
        "</p>" +
        (p.price
          ? lines([
              ["Impact locatif sur " + duration(p.horizon * 12), signed(a.saleTax - a.taxTotal)],
              ["Fiscalité de cession à " + duration(p.horizon * 12), p.sell ? money(a.saleTax) : "Sans revente"],
              ["Gain estimé après impôt à " + duration(p.horizon * 12), signed(a.gain)],
            ])
          : "<p>Renseignez votre acquisition pour obtenir la projection du bien.</p>") +
        "<p>La projection répartit les impôts annuels sur 12 mois. Le calendrier réel des prélèvements peut différer. Le budget déduit l’impôt personnel une seule fois.</p>",
    );
  }

  // Le choix du bail et du régime pilote les mêmes contrôles que le calcul fiscal.
  function syncRegimes() {
    const lease = control("lease").value;
    const regime = control("regime").value;
    for (const button of form.querySelectorAll("[data-lease]"))
      button.setAttribute("aria-pressed", String(button.dataset.lease === lease));
    for (const button of form.querySelectorAll("[data-regime]")) {
      button.hidden = ["micro", "real"].includes(button.dataset.regime) !== (lease === "bare");
      button.setAttribute("aria-pressed", String(button.dataset.regime === regime));
    }
    text("chosen-regime", Fiscality.regimes[regime] || "");
    text("regime-label", regime === "real" ? "Travaux déductibles et déficit foncier" :
      regime === "lmnp" ? "Charges, CFE et amortissements à vérifier" : "Provisions, CFE et comptabilité");
    $("regime-settings").hidden = !$("ir-property").hidden || !$("ir-save").hidden || regime === "micro" || !regime;
  }
  function taxScreen(home, solo = false) {
    clearTimeout(taxTimer);
    $("ir-property").hidden = home;
    for (const key of ["ir-selected", "ir-home"]) $(key).hidden = !home;
    for (const key of ["ir-review", "ir-check", "ir-next"]) $(key).hidden = !home || solo;
    $("ir-save").hidden = !solo;
    $("method-tabs").hidden = solo;
    if (solo) control("method").value = "auto";
    $("ir-personal-result").open = solo;
    text("to-home", state.inputs.fiscal?.household ? "Vérifier mes revenus →" : "Estimer avec mes revenus →");
    text("ir-next", state.inputs.price ? "Voir ma synthèse après fiscalité →" : "Enregistrer mes paramètres fiscaux");
    text("to-regime", solo ? "← Simuler une location" : "← Modifier le régime");
    clearTaxError();
    rentalFields();
    if (solo) {
      $("regime-settings").hidden = true;
      text("chosen-regime", "Impôt hors projet");
    }
    if (home) {
      $("ir-review").open = false;
      liveHome();
      if (!solo) {
        rentalPreview();
      }
    }
    $("tax-dialog").scrollTop = 0;
    $(home ? "ir-home" : "ir-property").querySelector("h3").focus({preventScroll:true});
  }
  for (const button of form.querySelectorAll("[data-lease], [data-regime]"))
    button.onclick = () => {
      if (button.dataset.lease) {
        if (button.dataset.lease === control("lease").value) return;
        control("lease").value = button.dataset.lease;
        rentalOptions();
      } else {
        control("regime").value = button.dataset.regime;
        rentalFields();
      }
      $("regime-terms").open = false;
    };
  for (const button of form.querySelectorAll("[data-method]")) {
    button.onclick = () => {
      control("method").value = button.dataset.method;
      control("method").dispatchEvent(new Event("input", { bubbles: true }));
    };
  }
  $("reuse-tax").onclick = () => {
    taxScreen(true);
    form.requestSubmit();
  };
  $("to-home").onclick = () => taxScreen(true);
  $("to-regime").onclick = () => taxScreen(false);
  $("home-only").onclick = () => taxScreen(true, true);

  function configureTax(error = "", solo = false, review = false) {
    if (!applySettings()) return;
    clearTimeout(taxTimer);
    const q = state.inputs.fiscal || Fiscality.defaults;
    const h = q.household || { family: "single", period: "annual", children: 0 };
    form.reset();
    $("tax-dialog")
      .querySelectorAll("details")
      .forEach((x) => (x.open = false));
    control("method").value = !q.regime || q.household ? "auto" : "manual";
    control("tmi").value = q.household ? "" : q.tmi;
    text(
      "ir-save",
      q.regime
        ? "Actualiser mes revenus et garder ce régime"
        : "Enregistrer mes revenus sans choisir de bien",
    );
    for (const key of [
      "family",
      "children",
      "period",
      "wage",
      "partner",
      "actual",
      "partnerActual",
      "other",
      "deductions",
      "reductions",
      "credits",
    ])
      control(key).value = h[key] ?? "";
    acceptedPeriod = control("period").value;
    control("cash").value = state.inputs.salary || "";
    const entry = LolaEntry.read(state.inputs);
    control("lease").value = entry.lease || "bare";
    const label = ([types, key, name, hint]) =>
      '<label data-regimes="' +
      types +
      '">' +
      name +
      '<input type="text" inputmode="decimal" name="' +
      key +
      '" value="' +
      escape(q[key] ?? 0) +
      '"><small>' +
      hint +
      "</small></label>";
    html(
      "tax-fields",
      '<div class="tax-grid">' +
        byRegime.slice(0, 6).map(label).join("") +
        '</div><p id="ir-rent-costs">La CFE et la comptabilité réduisent la trésorerie avant et après impôt. Mettez 0 si ces coûts ne s’appliquent pas.</p><details id="ir-amort"><summary>Amortissement · ajuster les hypothèses</summary><p>Les valeurs proposées sont indicatives. Faites valider les durées et la ventilation du prix par un comptable.</p><div class="tax-grid">' +
        byRegime.slice(6).map(label).join("") +
        "</div></details>",
    );
    $("reuse-tax").hidden = !q.household || !state.inputs.price;
    rentalOptions(entry.regime || (entry.lease ? null : undefined));
    $("tax-dialog").showModal();
    taxScreen(solo || (review && !!entry.regime), solo);
    text("tax-error", error);
    if (error) $("tax-error").focus();
  }
  function syncBudget() {
    const el = $("project-tax_income");
    if (!el) return;
    const auto = !!state.inputs.fiscal?.household;
    el.disabled = auto;
    // Le premier rendu précède la conversion des champs numériques en texte.
    // Un input number rejette les séparateurs décimaux français.
    const amount = auto ? state.result.personal.tax_income : draft.tax_income;
    el.value = el.type === "number" ? String(Math.round(amount * 100) / 100) : number(amount);
    $("ir-personal").textContent = auto ? "Modifier mon foyer →" : "Calculer mon impôt sur le revenu →";
    const hint = el.closest(".form-field").querySelector(".field-help");
    if (hint)
      hint.textContent = auto
        ? "Calculé dans Revenus et fiscalité. Le montant manuel est conservé."
        : "IR du foyer hors projet. Pour le calculer, ouvrez Revenus et fiscalité.";
  }
  function setTax(afterTax, fiscal = state.inputs.fiscal, salary = state.inputs.salary) {
    if (afterTax && !fiscal?.regime) return configureTax();
    try {
      const next = Finance.normalize({ ...state.inputs, fiscal, afterTax, salary });
      if (next.entry && next.fiscal?.regime)
        next.entry = { building: LolaEntry.read(next).building };
      const analysis = Finance.analyze(next);
      const changed = salary !== state.inputs.salary;
      state.inputs = next;
      state.result = analysis;
      fiscalWarning = "";
      Object.assign(draft, { afterTax, fiscal: next.fiscal });
      if (next.entry) draft.entry = next.entry;
      if (changed) {
        if (Array.isArray(draft.confirmedZeros))
          next.confirmedZeros = draft.confirmedZeros = draft.confirmedZeros.filter(key => key !== "salary");
        draft.salary = salary;
        $("project-salary").value = number(salary);
      }
      syncBudget();
      $("tax-dialog").close();
      clearTimeout(taxTimer);
      renderCurrentPage();
      persist();
      return true;
    } catch (e) {
      if (!$("tax-dialog").open) configureTax(e.message);
      else {
        text("tax-error", e.message);
        $("tax-error").focus();
      }
    }
  }
  // Un choix initial reste une intention tant que le foyer ou la TMI manque.
  // Si un régime était déjà configuré, conserver les paramètres et le foyer,
  // puis suspendre l’impôt lors d’un changement de régime jusqu’à confirmation.
  function saveEntry({ building, lease, regime }) {
    const p = state.inputs;
    const configured = !!p.fiscal?.regime;
    if (configured && !regime) throw Error("Choisissez un régime ou annulez pour conserver votre configuration.");
    const changed = configured && p.fiscal.regime !== regime;
    const entry = configured ? { building } : { building, lease, regime };
    const next = Finance.normalize({
      ...p, entry,
      afterTax: changed ? false : p.afterTax,
      fiscal: changed ? { ...p.fiscal, regime } : p.fiscal,
    });
    const result = Finance.analyze(next);
    state.inputs = next;
    state.result = result;
    if (changed) fiscalWarning = "";
    Object.assign(draft, { entry, afterTax: next.afterTax, fiscal: next.fiscal });
    syncBudget();
    renderCurrentPage();
    persist();
  }
  bind("before", "click", () => {
    if (applySettings() && state.inputs.afterTax) setTax(false);
  });
  bind("after", "click", () => {
    if (applySettings() && !state.inputs.afterTax) setTax(true);
  });
  bind("configure-tax", "click", () => configureTax());
  bind("close-tax", "click", () => $("tax-dialog").close());
  bind("ir-save", "click", () => {
    try {
      const home = readHome();
      const fiscal = Fiscality.config({ ...state.inputs.fiscal, household: home.input });
      setTax(state.inputs.afterTax, fiscal, amount("cash"));
    } catch (err) {
      showTaxError(err);
    }
  });

  let taxTimer;
  bind("ir-review", "toggle", () => {
    if (!$("ir-review").open || $("ir-review").hidden) return;
    clearTimeout(taxTimer);
    rentalPreview();
  });
  form.addEventListener("input", (e) => {
    clearTaxError();
    if (e.target.closest("#ir-home")) $("reuse-tax").hidden = true;
    if (e.target.name === "lease") rentalOptions();
    if (["regime", "method"].includes(e.target.name)) rentalFields();
    if (e.target.closest("#ir-home")) liveHome();
    clearTimeout(taxTimer);
    if ($("ir-next").hidden) return;
    // Écarter le résultat devenu caduc pendant la saisie.
    text("ir-check", "");
    text("ir-result", "");
    if (!$("period-check").hidden && control("method").value === "auto") {
      text("ir-result", "Confirmez la période pour recalculer.");
      return;
    }
    taxTimer = setTimeout(() => {
      rentalPreview();
    }, 200);
  });
  form.addEventListener("submit", (e) => {
    e.preventDefault();
    try {
      const auto = control("method").value === "auto";
      if (!$("ir-property").hidden) return taxScreen(true);
      if (!auto && !control("tmi").value)
        throw taxFieldError("tmi", "Indiquez une tranche ou utilisez le calcul par revenus.");
      if (!$("ir-save").hidden) return $("ir-save").click();
      if (setTax(true, fiscalInputs(), auto ? amount("cash") : state.inputs.salary) && state.inputs.price) {
        showPage("summary", false);
        window.scrollTo({ top: 0, behavior: "instant" });
        const title = $("page-summary").querySelector("h1");
        title.tabIndex = -1;
        title.focus({ preventScroll: true });
      }
    } catch (err) {
      showTaxError(err);
    }
  });
  function taxSummary() {
    const { afterTax, fiscal, price, horizon } = state.inputs,
      a = state.result.result;
    $("before").setAttribute("aria-pressed", String(!afterTax));
    $("after").setAttribute("aria-pressed", String(afterTax));
    $("tax-context").hidden = !fiscal || !!fiscalWarning;
    $("tax-warning").hidden = !fiscalWarning;
    const title = fiscal?.regime ? Fiscality.regimes[fiscal.regime] : "Foyer fiscal";
    const effect = taxReading(a);
    const method = fiscal?.household ? "Impôt calculé avec et sans le projet" :
      fiscal ? "Estimation à tranche fixe de " + percent(fiscal.tmi) : "";
    const status = !price ? "Projet à renseigner" : fiscal?.regime ? "Impôt du bien exclu" : "Location à configurer";
    html("tax-context-title", effect
      ? `<span>${escape(title)}</span>${taxDelta(a)}`
      : escape(title + " · " + status));
    $("tax-summary").hidden = !fiscalWarning && (!fiscal || (state.page === "summary" && !!effect));
    $("tax-summary").classList.toggle("tax-fallback", !!fiscalWarning);
    text("tax-message", fiscalWarning);
    const info = fiscal?.household
      ? "Impôt du foyer hors projet · " + money(state.result.personal.tax_income * 12) +
        " par an. Tranche calculée " + percent(fiscal.tmi) + "."
      : "";
    html("tax-calculation", fiscal && !fiscalWarning ?
      taxGlance(a) + "<p>" + escape([fiscal.regime ? method + "." : "", info,
        effect ? "Montants déjà intégrés. Pour le placement alternatif, indiquez un rendement net d’impôt." :
          "Les impôts sur les loyers et la vente sont exclus de la vue avant fiscalité."].filter(Boolean).join(" ")) +
      '</p><button type="button" id="context-configure">Revoir mes paramètres fiscaux →</button>' : "");
    if ($("context-configure")) $("context-configure").onclick = () => configureTax();
  }
  function expert(a, p) {
    if (!p.price) return html("expert", "Renseignez le prix dans Projet pour calculer les flux.");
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
        ${
          rows[0].baseline
            ? lines([
                ["IR du foyer sans le bien · an 1", money(rows[0].baseline.tax)],
                ["IR du foyer avec le bien · an 1", money(rows[0].withProject.tax)],
                ["Écart d’IR", signed(rows[0].ir)],
                ["Prélèvements sociaux", money(rows[0].ps)],
              ])
            : ""
        }
        <p>Comparaison à bail, dépenses et horizon identiques. Chaque scénario conserve son régime. Les frais de comptabilité et la CFE éventuels restent identiques.</p>
        ${table(["Régime", "IR et PS", "Sortie", "Enrichissement", "TRI"], alternatives)}
        ${table(
          [
            "An",
            "Recettes",
            "Base",
            "CSG déduite",
            "IR sans bien",
            "IR avec bien",
            "Écart IR",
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
              r.csg,
              r.baseline?.tax,
              r.withProject?.tax,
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
    const low = years.reduce((x,y) => x.cashflow <= y.cashflow ? x : y);
    const totalOf = key => money(Finance.sum(years.map(y => y[key])));
    const out = y => y.operating_costs + y.exceptional + y.debt_service + y.incomeTax;
    html("annual-cash", `<p>Solde annuel le plus bas · an ${low.year}, <b>${signed(low.cashflow)}</b>.
      Hors apport et sortie. Les dépenses nettes incluent les échéances et les travaux${p.afterTax ? ", après effet fiscal estimé" : ""}.</p>` +
      table(["An", "Solde", "Loyers", "Total des sorties", "dont charges", "dont crédit", "dont travaux", "dont IR et PS", "Dette", "Valeur", "Enrichissement"],
        [...years.map(y => [y.year, signed(y.cashflow), money(y.rent), money(out(y)),
          money(y.operating_costs), money(y.debt_service), money(y.exceptional), p.afterTax ? money(y.incomeTax) : "—",
          money(y.remaining), money(y.value), signed(y.gain)]),
          { type: "total", cells: ["Cumul", signed(a.distributions - a.effort), totalOf("rent"), money(Finance.sum(years.map(out))),
            totalOf("operating_costs"), totalOf("debt_service"), totalOf("exceptional"),
            p.afterTax ? totalOf("incomeTax") : "—", "—", "—", "—"] }]));
    const y = years[0];
    $("annual-cash").insertAdjacentHTML("afterbegin", `<div class="cash-equation">
      <div>Loyers encaissés<b>${money(y.rent/12)}</b></div>
      <div>Sorties nettes<b>${money(out(y)/12)}</b></div>
      <div>Solde mensuel<b class="${y.cashflow < 0 ? 'deficit' : ''}">${signed(y.cashflow/12)}</b></div>
      <small>Moyennes par mois · an 1 · hors apport et revente. Écarts d’arrondi possibles.</small></div>`);
    $("annual-cash").querySelectorAll("tbody tr").forEach((row, i) => {
      const flow = years[i]?.cashflow ?? a.distributions - a.effort;
      row.cells[1].classList.toggle("deficit", flow < 0);
    });
    const scroll = $("annual-cash").querySelector(".table-container");
    scroll.tabIndex = 0;
    scroll.setAttribute("role","region");
    scroll.setAttribute("aria-label","Flux annuels et cumul, tableau défilant");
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
    const effort = statement("Trésorerie sur " + duration(p.horizon * 12), [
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
      warnings.push("Projection fiscale limitée à " + duration(a.limit * 12) + " · " + a.ledger.rows[a.limit].warning);
    if (a.worst_effort > p.effort_target)
      warnings.push(
        "Besoin maximal de " +
          money(a.worst_effort) +
          " sur un mois, supérieur à la cible de " +
          money(p.effort_target) +
          ".",
      );
    const margin = LolaScenarios.assess(state.result).margin;
    if (p.initial_liquidity && (p.salary || confirmed(p, "salary")) && margin < 0)
      warnings.push("Réserve insuffisante de " + money(-margin) + ".");
    if ((p.salary && state.result.borrowing.debt_ratio > 35) || (a.debt && p.years > 25))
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
          "Coût consolidé sur " + duration(p.horizon * 12) + " · " + money(p.price + a.cost_total),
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
    const knowsBudget = p.salary > 0 || confirmed(p, "salary");
    const effect = taxReading(a);
    $("impact").hidden = !effect;
    if (effect) {
      const y = a.ledger.rows[0];
      const fiscalYears = a.ledger.rows.slice(0, p.horizon);
      const totalIR = Finance.sum(fiscalYears.map(r => r.ir));
      const social = Finance.sum(fiscalYears.map(r => r.ps));
      const sale = a.finalSale;
      const check = [
        ["Variation de l’impôt sur le revenu", signed(totalIR)],
        ["Prélèvements sociaux sur les loyers", money(social)],
        ...(p.sell ? [
          ["Impôt et prélèvements sur la plus-value", money(sale.pv.total)],
          ...(sale.reversal ? [["Reprise d’avantage sur déficit foncier", money(sale.reversal)]] : []),
        ] : []),
        ["Coût fiscal net sur la durée", signed(a.taxTotal)],
      ];
      const horizon = duration(p.horizon * 12);
      const scope = p.sell ? "sur les loyers et la vente" : "sur les loyers, sans vente";
      html("impact", `<details>
        <summary><span>Effet fiscal · ${escape(Fiscality.regimes[p.fiscal.regime])}</span>${taxDelta(a)}</summary>
        <div id="tax-glance">${taxGlance(a)}</div>
        <div class="tax-breakdown">
          <span>Location sur ${horizon} <strong>${signed(effect.rentChange)}</strong></span>
          <span>${p.sell ? "Vente <strong>" + signed(effect.saleChange) + "</strong>" : "Sans revente"}</span>
        </div>
        <p>Ces montants sont déjà inclus dans le gain net. La moyenne mensuelle répartit l’impôt de l’an 1 sur douze mois.</p>
        <details id="fiscal-bridge"><summary>Comment retrouver ce montant ?</summary>
          <p>${y.baseline
            ? "En an 1, l’impôt du foyer passe de " + money(y.baseline.tax) + " sans location à " +
              money(y.withProject.tax) + " avec le bien. Seul l’écart entre dans les flux locatifs."
            : "La tranche de " + percent(p.fiscal.tmi) + " reste fixe. Cette approximation ne recalcule pas l’impôt complet du foyer."}</p>
          <p>Coûts estimés ${scope}. Un montant négatif dans ce décompte représente une économie.</p>
          ${lines(check)}
          <p>Enrichissement après impôt = ${signed(effect.beforeGain)} ${a.taxTotal < 0 ? "+" : "−"} ${money(Math.abs(a.taxTotal))} ≈ ${signed(a.gain)}.
            Les arrondis peuvent créer un écart d’un euro.</p>
          <p>Règles supposées constantes · barème 2026 sur les revenus 2025. ${p.sell ? "La plus-value inclut la surtaxe éventuelle." : "La valeur conservée ne déduit aucune fiscalité de vente."}</p>
          <p><a href="https://www.impots.gouv.fr/particulier/${["bic", "lmnp"].includes(p.fiscal.regime) ? "location-meublee" : "location-vide-de-meubles"}" target="_blank" rel="noopener noreferrer">DGFiP · location</a>
          ${p.sell ? ' · <a href="https://www.service-public.gouv.fr/particuliers/vosdroits/F10864" target="_blank" rel="noopener noreferrer">Service Public · plus-value</a>' : ""}</p>
        </details>
        <button type="button" id="change-regime">Modifier le régime ou les revenus →</button></details>`);
      $("change-regime").onclick = () => configureTax();
    } else $("impact").replaceChildren();
    LolaStudio.overview(analysis, { duration, signed, money, percent });
    const configured = p.price > 0;
    const pending = reviewFields(p, a);
    window.LolaScenarios?.summary(analysis, pending.some(([key]) => key !== "salary"));
    const action = $("decision-next");
    const missing = pending.find(([key]) => key !== "salary");
    const priority = missing || (p.dpe === "G" ? ["dpe", "DPE et location à vérifier"] :
      !knowsBudget ? ["salary", "Vérifier le budget du foyer"] :
      !p.initial_liquidity || LolaScenarios.assess(analysis).margin < 0 ? ["initial_liquidity", "Vérifier la réserve disponible"] :
      personal.savings_after < 0 ? ["living", "Revoir les dépenses du foyer"] :
      a.worst_effort > p.effort_target ? ["effort_target", "Vérifier le plafond mensuel"] :
      a.debt && bank.debt_ratio > 35 ? ["years", "Revoir le financement"] :
      p.growth && analysis.flat.gain < 0 && a.gain >= 0 ? ["growth", "Tester une valeur stable"] :
      a.van < 0 ? ["price", "Revoir le prix d’achat"] : null);
    action.hidden = !priority;
    if (priority) {
      action.dataset.edit = priority[0];
      action.textContent = (missing ? "À vérifier · " : "") + priority[1] + " →";
    } else action.removeAttribute("data-edit");
    html(
      "provisional",
      configured ? reviewHtml(pending, !!$("provisional").querySelector(".review[open]")) : "",
    );
    const kpi = (id, value) => setKpi(id, configured ? value : "—");
    kpi("kpi-net-wealth", signed(a.gain));
    kpi("kpi-break-even", duration(a.be));
    kpi("kpi-cashflow", signed(a.cf_month));
    kpi("kpi-gross-yield", percent(a.gross_yield));
    text("kpi-gross-note", configured ? LolaScenarios.rentalReading(analysis).note : "Sur coût immobilier hors banque");
    text("kpi-irr-note", configured
      ? (valid(a.irr) ? "Sur " + duration(p.horizon * 12) + " · cible " + percent(p.required_return) + " par an" : a.irr_status)
      : "Annualisé sur les flux investis");
    kpi("kpi-irr", percent(a.irr));
    kpi("kpi-equity", money(a.equity));
    kpi("kpi-property-net", money(a.property_equity));
    kpi("kpi-debt-ratio", knowsBudget ? percent(bank.debt_ratio) : "—");
    text(
      "kpi-gain-note",
      configured
        ? `À ${duration(p.horizon * 12)} · ${p.sell ? "après revente simulée" : "sans revente"}`
        : "Sur la durée de détention",
    );
    text(
      "kpi-break-even-note",
      !configured
        ? "Premier mois sans perte nominale"
        : a.be === null
          ? `Non atteint sur ${duration(a.limit * 12)} de projection`
          : a.be > p.horizon * 12
            ? `Au-delà de la détention choisie (${duration(p.horizon * 12)})`
            : a.stable !== a.be
              ? `Premier seuil · ${a.stable === null ? "non durable" : "durable après " + duration(a.stable)}`
              : "Premier mois sans perte nominale",
    );
    text(
      "kpi-debt-note",
      !configured
        ? "Après projet · indicatif"
        : bankReference(analysis),
    );
    const debtKpi = $("kpi-debt-ratio");
    if (debtKpi)
      debtKpi.classList.toggle(
        "kpi-loss",
        configured && knowsBudget && valid(bank.debt_ratio) && bank.debt_ratio > Math.min(35, p.max_debt_ratio) + 1e-7,
      );
    text(
      "kpi-property-note",
      configured ? `À ${duration(p.horizon * 12)} · hors frais et impôts de sortie` : "À l’horizon de détention",
    );
    const identity = [p.city, p.surface ? number(p.surface) + " m²" : ""].filter(Boolean);
    html("project-identity", configured
      ? `<p class="caption">${identity.map(escape).join(" · ")}
        <button type="button" class="edit-duration" data-edit="horizon" aria-label="Modifier la durée de détention, ${duration(p.horizon * 12)}">Détention · ${duration(p.horizon * 12)}</button></p>`
      : "");
    const lead = (id, label, value, note, secondary) =>
      html(
        "lead-" + id,
        `
      <div class="reading-main"><span>${label}</span><strong>${configured ? value : "—"}</strong><small>${note}</small></div>
      <div class="reading-secondary">${secondary.map(([l, v]) => `<div><span>${l}</span><b>${configured ? v : "—"}</b></div>`).join("")}</div>`,
      );
    if (configured && window.LolaProjects) {
      const report = LolaProjects.expenseReport(state.result);
      text("expense-monthly", LolaProjects.precise(report.average) + "/mois");
      text("expense-period", "Sorties moyennes sur " + duration(report.months) + " · crédit inclus");
    }
    lead(
      "wealth",
      "Enrichissement net",
      signed(a.gain),
      `À ${duration(p.horizon * 12)} · ${p.afterTax ? "après fiscalité estimée" : "avant fiscalité"}`,
      [
        [p.sell ? "Produit net de cession" : "Valeur nette conservée", money(a.exit)],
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
    renderAcquisition();
    renderOperating();
    renderWealth();
    $("lead-personal").hidden = !knowsBudget;
    if (knowsBudget) renderPersonal();
    else html("personal-statement", "");
    $("personal-statement").closest("details").hidden = !knowsBudget;
    $("missing-budget").hidden = knowsBudget;
    renderFunding();
    window.Candia?.summary(analysis, pending, knowsBudget);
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
        ["Durée du crédit", duration(state.inputs.years * 12)],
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
  // La période de lecture ne modifie ni l’horizon fiscal ni le calendrier du prêt.
  // Les années suivantes utilisent les flux déjà projetés, sans relancer le moteur.
  function cashStatement(p, a, period, year) {
    if (period === "cumulative") return Finance.periodStatement(p, a, "cumulative");
    if (year === 1) return Finance.periodStatement(p, a, period);
    if (year === 0) {
      const all = Finance.periodStatement(p, a, "cumulative");
      const divisor = p.horizon * (period === "monthly" ? 12 : 1);
      const result = { ...all, period };
      for (const key of ["potential", "vacancy", "rent", "opex", "noi", "capex",
        "principal", "interest", "insurance", "service", "incomeTax", "cash"]) {
        result[key] /= divisor;
      }
      result.expenses = all.expenses.map(([name, v]) => [name, v / divisor]);
      return result;
    }
    const slice = series => series.slice((year - 1) * 12, year * 12);
    const windowed = {};
    for (const key of ["potential_series", "rent_series", "opex_series", "capex_series",
      "principal_series", "interest_series", "insurance_series", "taxes", "cf"]) {
      windowed[key] = slice(a[key]);
    }
    windowed.operating_detail = Object.fromEntries(
      Object.entries(a.operating_detail).map(([name, series]) => [name, slice(series)])
    );
    return Finance.periodStatement(p, windowed, period);
  }

  function renderOperating() {
    const p = state.inputs, a = state.result.result;
    if (state.periodYear > p.horizon) state.periodYear = 1;
    const total = state.period === "cumulative";
    const year = total ? 0 : state.periodYear;
    const s = cashStatement(p, a, state.period, year);
    const period = year ? "Année " + year : "Sur " + duration(p.horizon * 12);
    const frequency = total ? "Cumul" : state.period === "monthly" ? "Moyenne mensuelle"
      : year ? "Total annuel" : "Moyenne annuelle";
    const fmt = window.LolaProjects?.precise || money;
    const amount = n => (n >= .005 ? "+" : "") + fmt(n);
    const out = s.opex + s.service + s.capex + s.incomeTax;
    const mode = p.afterTax ? "Après fiscalité estimée" : "Avant fiscalité";
    const rows = [{ group: "Location" }, ["Loyers théoriques", fmt(s.potential)]];
    if (s.vacancy > .00001) rows.push(["Vacance et mise en location", amount(-s.vacancy)]);
    rows.push(["Loyers encaissés", fmt(s.rent), "subtotal"]);
    for (const [label, value] of s.expenses) {
      if (Math.abs(value) > .00001) rows.push([label, amount(-value), "indented"]);
    }
    if (s.opex) rows.push(["Charges d’exploitation", amount(-s.opex)]);
    rows.push(["Revenu net d’exploitation", amount(s.noi), "subtotal", "noi"]);
    if (s.service > .00001) {
      rows.push({ group: "Crédit" }, ["Capital remboursé", amount(-s.principal)]);
      if (s.interest) rows.push(["Intérêts", amount(-s.interest)]);
      if (s.insurance) rows.push(["Assurance emprunteur", amount(-s.insurance)]);
      rows.push(["Échéances du crédit", amount(-s.service), "subtotal"]);
    }
    if (s.capex) rows.push(["Travaux exceptionnels", amount(-s.capex)]);
    if (p.afterTax) rows.push(["Flux avant impôt", amount(s.cash + s.incomeTax), "subtotal"],
      [s.incomeTax < 0 ? "Économie fiscale estimée" : "IR et prélèvements sociaux", amount(-s.incomeTax)]);
    rows.push(["Solde de trésorerie", amount(s.cash), "total"]);
    const expanded = $("flow-detail")?.open;
    const options = Array.from({ length: p.horizon + 1 }, (_, i) =>
      `<option value="${i}" ${year === i ? "selected" : ""}>${i ? "Année " + i : "Sur " + duration(p.horizon * 12)}</option>`
    ).join("");
    const controls = [["monthly", "Par mois"], ["annual", "Par an"], ["cumulative", "Cumul"]]
      .map(([key, label]) => `<button type="button" data-period="${key}" aria-pressed="${state.period === key}"
        class="${state.period === key ? "active" : ""}">${label}</button>`).join("");
    html("operating-statement", `
      <div class="flow-tools">
        <h3>Recettes et dépenses par période</h3>
        <div class="flow-controls">
          <div role="group" aria-label="Unité des flux">${controls}</div>
          <select aria-label="Période des flux" id="flow-year" ${total ? "disabled" : ""}>${options}</select>
        </div>
      </div>
      <div aria-live="polite" aria-atomic="true">
        <p class="flow-dates">${frequency} · ${period} · ${mode}</p>
        <dl class="flow-balance">
          <div><dt>Loyers encaissés</dt><dd>${fmt(s.rent)}</dd></div>
          <div><dt>${out < 0 ? "Crédit net hors loyers" : "Sorties nettes"}</dt><dd>${fmt(Math.abs(out))}</dd></div>
          <div><dt>${s.cash < -.005 ? "Déficit à financer" : s.cash >= .005 ? "Excédent" : "Équilibre"}</dt>
            <dd>${amount(s.cash)}</dd></div>
        </dl>
      </div>
      <details class="detail-panel" id="flow-detail" ${expanded ? "open" : ""}>
        <summary>Voir le détail des flux</summary>
        ${statement(frequency + " · " + period, rows,
          "Le capital remboursé réduit la dette. Le solde exclut l’apport et la revente. Arrondis au centime.")}
      </details>
      <p class="flow-risk">Sur ${duration(p.horizon * 12)} · ${a.worst_effort > 0
        ? "Effort maximal sur un mois, travaux inclus <b>" + fmt(a.worst_effort) + "</b>"
        : "Aucun déficit mensuel"} ${valid(a.self_financing) ? "· Couverture des sorties <b>" + percent(a.self_financing) + "</b>" : ""}</p>
    `);
    bind("flow-year", "change", event => {
      state.periodYear = Number(event.target.value);
      renderOperating();
      $("flow-year").focus({ preventScroll: true });
    });
  }
  function renderWealth() {
    const p = state.inputs;
    const a = state.result.result;
    const bridge = state.result.economic_bridge;
    html(
      "wealth-statement",
      `
      ${statement(`Bilan patrimonial à ${duration(p.horizon * 12)}`, [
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
          <dl class="amount-list">${bridge.rows.filter(([, value]) => Math.abs(value) > 1e-8)
            .map(([label, value]) => `<div><dt>${escape(label)}</dt><dd class="${color(value)}">${signed(value)}</dd></div>`).join("")}</dl>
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
          : a.be === 0
            ? "Le gain nominal est non négatif dès l’acquisition."
            : `Le premier seuil de gain nominal non négatif intervient après ${duration(a.be)}.`,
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
        <p class="visual-note">Apport et dépenses couvertes pendant ${duration(state.inputs.horizon * 12)}, hors sortie.</p>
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
        [
          state.inputs.fiscal?.household ? "IR hors projet calculé" : "IR hors projet saisi",
          signed(-b.tax_income),
        ],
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
          "Capacité simulée avec votre plafond de " + percent(state.inputs.max_debt_ratio) + "." +
            (state.inputs.max_debt_ratio > 35 ? " Ce plafond dépasse les 35 % du HCSF." : "") +
            " À confirmer avec la banque.",
        )}
      </div>
      ${interpretation([
        b.savings_after < 0
          ? `Le budget personnel présente un déficit mensuel de ${money(-b.savings_after)} après investissement.`
          : `La capacité d'épargne mensuelle après investissement est de ${money(b.savings_after)}.`,
        !state.inputs.initial_liquidity ? "Renseignez les liquidités disponibles pour vérifier la réserve."
          : b.available_liquidity < 0
          ? "Les liquidités déclarées ne permettent pas de financer l'apport tout en conservant la réserve souhaitée."
          : `Il reste ${money(b.available_liquidity)} de liquidités au-delà de la réserve minimale.`,
      ])}
    `,
    );
  }
  /* =====================================================
   10 — ANALYSE FINANCIÈRE
   ===================================================== */
  // Lecture du projet de référence, avant les variantes temporaires.
  function renderFocus() {
    const box = $("analysis-focus");
    const d = state.result;
    box.hidden = !d || !state.inputs.price || state.page !== "analysis";
    if (box.hidden) return;
    const {inputs:p, result:a} = d;
    const durationLabel = duration(p.horizon * 12);
    const sections = {

      funding: ["Apport mobilisé", money(a.equity), a.debt ? "Emprunt de " + money(a.debt) : "Achat sans crédit"],
      accounts: ["Solde mensuel moyen · an 1", signed(a.cf_month), "Pic d’effort sur " + durationLabel + " · " + money(a.worst_effort)],
      sale: [p.sell ? "Produit net de cession" : "Valeur nette conservée", signed(a.exit), "Dette restante à " + durationLabel + " · " + money(a.remaining)],
      risk: ["Mois le plus coûteux", money(a.worst_effort), "Plafond choisi · " + money(p.effort_target) + " travaux inclus"],
      scenarios: ["Enrichissement à prix stable", signed(d.flat.gain), "Projet de référence · " + signed(a.gain) + " sur " + durationLabel],
      optimization: ["Prix d’achat de référence", money(p.price), "Loyer hors charges · " + money(p.rent) + " par mois"]
    };
    const row = sections[state.analysis];
    if (!row) { box.hidden = true; return; }
    box.innerHTML = "<div><span>" + escape(row[0]) + "</span><strong>" + escape(row[1]) +
      "</strong></div><p>" + escape(row[2]) + "</p>";
  }
  function renderAnalysis() {
    if (!state.inputs.price) return;
    if (state.analysis === "scenarios") return window.LolaScenarios?.show(state.result);
    const a = state.result.result, p = state.inputs;
    if (state.analysis === "funding") {
      html("funding-bridge", statement("Plan de financement", [
        ["Prix d’achat", money(a.price)],
        ["Frais d’acquisition et agence", money(a.notary + a.agency)],
        ["Travaux et mobilier", money(a.works + a.furniture)],
        ["Coût immobilier", money(a.acquisition_cost), "subtotal"],
        ["Frais bancaires", money(a.bank)],
        ["À financer", money(a.total), "total"],
        ["Apport mobilisé", money(a.equity)],
        ["Capital emprunté", money(a.debt), "subtotal"],
      ]));
      LolaCredit.render(state.result);
      return;
    }
    if (state.analysis === "sale") {
      html("exit-bridge", statement((p.sell ? "Revente à " : "Conservation sur ") + duration(12*p.horizon), [
        ["Valeur projetée", money(a.value)],
        ["Dette résiduelle", signed(-a.remaining)],
        ...(p.sell ? [["Frais et indemnité de remboursement", signed(-a.sale_fee - a.ira)],
          ...(p.afterTax ? [["Fiscalité de cession", signed(-a.saleTax)]] : [])] : []),
        [p.sell ? "Produit net de cession" : "Valeur nette immobilière", signed(a.exit), "subtotal"],
        ["Trésorerie cumulée hors sortie", signed(a.distributions - a.effort)],
        ["Apport", signed(-a.equity)],
        ["Enrichissement", signed(a.gain), "total", "gain"],
      ]));
      renderResale();
    }
    if (state.analysis === "accounts") {
      expert(state.result.result, state.inputs);
      return;
    }
    if (state.analysis === "performance") {
      renderDiagnostic();
      renderPerformance();
    }
    if (state.analysis === "risk") {
      LolaResistance.render(state.result);
      renderRisk();
      LolaTools.market(state.result);
      LolaEnergy.bind(state.result);
    }
    if (state.analysis === "optimization") {
      LolaTools.negotiation(state.result);
      renderOptimization();
    }
    requestCharts();
  }
  function placementReading(d) {
    const p = d.inputs;
    const name = p.savings_rate === 0 ? "épargne non rémunérée (0 %)" :
      "placement à " + percent(p.savings_rate) + (p.afterTax ? " net par an" : " par an");
    const delta = d.alternative.difference;
    return "Écart immobilier − " + name + " à " + duration(p.horizon * 12) + " · " + signed(delta) + ".";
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
        ? `Le déficit moyen de trésorerie atteint ${money(-a.cf_month)} par mois en première année.`
        : `Le projet dégage un excédent mensuel moyen de ${money(a.cf_month)}.`,
      d.flat.van < -0.00001
        ? "À prix stable, le rendement cible n’est pas atteint."
        : "À prix stable, le rendement cible est atteint.",
    ];
    if (a.worst_effort > p.effort_target)
      items.push(
        "Pic de trésorerie de " + money(a.worst_effort) + " supérieur à votre limite, travaux inclus.",
      );
    const margin = LolaScenarios.assess(d).margin;
    if (!p.initial_liquidity || !(p.salary || confirmed(p, "salary")))
      items.push("Vérifiez revenus et liquidités pour évaluer la réserve.");
    else if (margin < 0)
      items.push("Il manque " + money(-margin) + " pour préserver la réserve de sécurité.");
    if ((p.salary && d.borrowing.debt_ratio > 35) || (a.debt > 0 && p.years > 25))
      items.push("Hors repères HCSF usuels. Étudiez la durée et l’apport avec la banque.");
    const rental = LolaScenarios.rentalReading(d);
    if (rental) {
      items.push(rental.explanation);
      const lost = (12 - rental.months) * p.rent;
      if (lost > 0.005) items.push("Délai et vacance réduisent les loyers de l’an 1 de " + money(lost) + " avant charges.");
    }
    if (p.growth && a.gain >= 0 && d.flat.gain < 0)
      items.push("À prix stable, le gain devient une perte. Vérifiez votre hypothèse de valorisation.");
    if (p.initial_liquidity && a.equity > p.initial_liquidity - p.minimum_reserve)
      items.push("Dès l’achat, les liquidités restantes ne permettent pas de préserver la réserve choisie.");
    const objective = Math.abs(a.van) < 0.005 ? "Objectif atteint à l’équilibre." :
      a.van < 0 ? "Il manque " + money(-a.van) + " en valeur actuelle pour atteindre votre cible." :
        "Votre cible est dépassée de " + money(a.van) + " en valeur actuelle.";
    text("objective-reading", valid(a.van) ? objective : "La valeur actuelle nette est indisponible.");
    html(
      "analysis-diagnostic",
      `
      <div class="analysis-lead">
        <div class="analysis-lead-main"><button type="button" class="explain-lead" data-metric="irr">TRI investisseur <i aria-hidden="true">?</i></button><strong>${percent(a.irr)}</strong><span class="caption">Rendement exigé : ${percent(p.required_return)}${valid(a.irr) ? ` · Écart : ${number(a.irr - p.required_return)} pts` : ""}</span></div>
        <div class="analysis-lead-secondary"><button type="button" class="explain-lead" data-metric="van">Valeur actuelle nette <i aria-hidden="true">?</i></button><strong>${signed(a.van)}</strong><span class="caption">Actualisée à ${percent(p.required_return)} par an</span></div>
      </div>
      <div class="diagnostic-grid">
        ${[
          ["Gain en euros constants · inflation " + percent(p.inflation), signed(a.real_gain)],
          ["VAN à prix stable", signed(d.flat.van)],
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
      <p class="comparison-note">${placementReading(d)}</p>
      <div class="analysis-next">
        <p>À prix stable, le gain nominal serait de <b>${signed(d.flat.gain)}</b>
          sur ${duration(p.horizon * 12)}${p.growth ? ", soit " + signed(d.flat.gain - a.gain) + " par rapport au projet" : ", comme dans le projet"}.</p>
        <button type="button" id="test-risk">Tester les chocs →</button>
        <button type="button" id="test-price">Tester un prix d’achat →</button>
      </div>
      <details class="detail-panel"><summary>Points de vigilance et hypothèses du diagnostic</summary>
        ${interpretation(items, "Lecture du projet")}
      </details>
    `,
    );
    for (const [id, tab] of [["test-risk", "risk"], ["test-price", "optimization"]]) {
      bind(id, "click", () => {
        showPage("analysis", false, tab);
        const title = $("analysis-" + tab).querySelector("h2");
        title.tabIndex = -1;
        title.focus({ preventScroll: true });
        title.scrollIntoView({ block: "start", behavior: "instant" });
      });
    }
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
  function renderRisk(computed) {
    const p = state.inputs;
    const parent = $("risk-controls") || ensureContainer("risk-controls", "analysis-risk");
    if (parent) {
      parent.innerHTML = `
        <details class="detail-panel">
          <summary>Hypothèses des stress tests</summary>
          <div class="form-grid">
            ${[
              ["start", "Début de la vacance (mois après achat)", 0, p.horizon * 12 - 1],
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
          if (next.start + next.months > p.horizon * 12)
            throw Error("La vacance doit se terminer avant la fin de la détention.");
          const computed = Finance.riskAnalysis(p, next);
          state.risk = next;
          persist();
          renderRisk(computed);
          $("risk-outlook").focus();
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
    const risk = computed || Finance.riskAnalysis(p, shock);
    state.riskResult = risk;
    const d = state.result;
    const cases = LolaScenarios.stressRows(d, risk);
    const last = cases.at(-1);
    const incomeKnown = p.salary > 0 || confirmed(p, "salary");
    const available = d.personal.available_liquidity;
    const budgetKnown = p.initial_liquidity > 0 && incomeKnown;
    const margin = available - last.needed;
    const worst = risk.sensitivity[0];
    const assumptions = [
      shock.months + " mois de vacance totale dès le mois " + (shock.start + 1),
      "loyer −" + percent(shock.rent_cut), "charges fixes +" + percent(shock.cost_up),
      money(shock.works) + " de travaux en fin d’année " + (Math.floor(shock.start / 12) + 1),
      "décote de " + percent(shock.exit_cut) + " à l’horizon",
    ];
    const outlook = $("risk-outlook");
    outlook.tabIndex = -1;
    const drop = last.a.gain < 0 && d.result.gain >= 0;
    outlook.innerHTML = `<div class="stress-lead">
      <span>${last.label} · ${duration(p.horizon * 12)}</span>
      <h3>${drop ? "Le gain devient une perte" : last.a.gain < 0 ? "Le projet reste en perte" :
        last.a.van < 0 ? "Gain nominal sous le rendement visé" : "La cible reste couverte"}</h3>
      <p>Le gain passe de <b>${signed(d.result.gain)}</b> à <b>${signed(last.a.gain)}</b>.
        ${budgetKnown ? (margin >= 0 ? "Marge au-delà de la réserve" : "Besoin de liquidités supplémentaires") +
          " · " + money(Math.abs(margin)) + "." : "Revenus et liquidités à vérifier pour chiffrer la marge."}</p>
      <small>${assumptions.join(" · ")}.</small>
      <button type="button" id="see-resistance">Comparer les résultats ↓</button></div>`;
    bind("see-resistance", "click", () => {
      $("risk-scenarios").focus({ preventScroll: true });
      $("risk-scenarios").scrollIntoView({block:"start"});
    });
    const impacts = risk.sensitivity.map(r => {
      const flips = d.result.van >= 0 && r.van < 0 ? " · cible perdue" :
        d.result.gain >= 0 && d.result.gain + r.delta_gain < 0 ? " · perte nominale" : "";
      return `<div><dt>${escape(r.label + flips)}</dt><dd class="${color(r.delta_van)}">${signed(r.delta_van)}</dd></div>`;
    }).join("");
    html("risk-sensitivity", `<h3>Quel choc pèse le plus sur la VAN ?</h3>
      <p>${worst.delta_van < -0.005 ? escape(worst.label) + " · la valeur actuelle nette passe de " +
        signed(d.result.van) + " à " + signed(worst.van) + "." : "Aucun choc isolé ne réduit la VAN."}</p>
      <dl class="amount-list">${impacts}</dl><small>Variation par rapport au projet au taux de ${percent(p.required_return)} par an.
      Les effets isolés ne s’additionnent pas.</small>`);
    const line = (label, value, type = "") => ({ cells: [label, ...cases.map(value)], type });
    $("risk-scenarios").tabIndex = -1;
    html("risk-scenarios", `<h3>Comparer les chocs sur ${duration(p.horizon * 12)}</h3>
      ${table(["Indicateur", ...cases.map(x => x.label)], [
        line("Enrichissement net", x => signed(x.a.gain), "subtotal"),
        line("VAN à " + percent(p.required_return), x => signed(x.a.van)),
        line("TRI investisseur", x => percent(x.a.irr)),
        line("Valeur du bien à terme", x => money(x.a.value)),
        line("Cash-flow mensuel · an 1", x => signed(x.a.cf_month)),
        line("Mois le plus défavorable", x => signed(x.a.worst_month)),
        line("Liquidités nécessaires après apport", x => incomeKnown ? money(x.needed) : "À vérifier", "subtotal"),
      ])}
      <p class="caption">¹ Chocs réduits sans hausse du marché. Les chocs complets conservent la trajectoire
      du projet avant décote, ce qui peut inverser l’ordre des gains.</p>
      <details class="detail-panel"><summary>Hypothèses et calendrier</summary>
        <p>La baisse du loyer et la hausse des charges portent sur toute la détention. Le mois de départ
        détermine la vacance et l’année des travaux. La décote est répartie sur la trajectoire du bien.</p>
        <p>Chocs réduits · demi-vacance arrondie au mois inférieur, demi-baisse des loyers, demi-hausse
        des charges, demi-décote et un tiers des travaux. Sans hausse signifie que la croissance positive
        est ramenée à zéro avant décote. Une baisse déjà prévue reste en place. Ces essais ne donnent
        aucune probabilité de perte.</p></details>`);
    html("risk-reserve", budgetKnown ? statement("Liquidités · " + last.label.toLowerCase(), [
      ["Liquidités après apport", signed(d.personal.remaining_liquidity)],
      ["Réserve minimale souhaitée", signed(-p.minimum_reserve)],
      ["Liquidités mobilisables", signed(available), "subtotal"],
      ["Besoin cumulé maximal", signed(-last.reserve), "", "reserve"],
      ...(last.shortfall > 0 ? [["Solde à payer à la vente", signed(-last.shortfall)]] : []),
      ["Marge de liquidité", signed(margin), "total"],
    ]) + "<p>Le calcul mobilise l’épargne du foyer chaque mois et provisionne séparément un éventuel solde négatif à la vente.</p>"
      : "<p>Complétez les revenus et les liquidités dans Projet pour vérifier la réserve.</p>");
  }
  function renderResale() {
    const s = state.result.resale;
    if (!s) {
      text("resale-statement", "Seuils de sortie indisponibles avec ces frais.");
      text("resale-risk-chart", "");
      return;
    }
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
        s.target_margin < 0 ? "Pour atteindre la cible, il faudrait " + money(-s.target_margin) +
          " de valeur supplémentaire à terme." : "La valeur projetée couvre le rendement visé.",
        (state.inputs.sell ? "Vente simulée." : "Bien conservé, hors coûts de cession.") +
          " Autres flux du projet inchangés.",
      ])}
    `;
    const target = $("resale-statement") || ensureContainer("resale-statement", "analysis-sale");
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
    const lever = v => {
      const c = v.changes;
      if ("price" in c) return money(c.price) + " à valeur constante";
      if ("rent" in c) return money(c.rent) + " HC / mois";
      if ("rate" in c) return percent(c.rate) + " par an";
      if ("years" in c) return duration(c.years * 12);
      return money(v.equity) + " mobilisés";
    };
    target.innerHTML = `
      <h3>Vos objectifs d'investissement</h3><p>Effort maximal tous mois confondus, travaux inclus. Les variantes hors périmètre fiscal sont écartées. Vérifiez l’apport et la réserve avant de retenir une variante.</p>
      ${table(
        ["Objectif", "Projet", "Cible", "Résultat"],
        checks.map((check) => {
          const isPercentage = check.label.includes("brut") || check.label.includes("Autofinancement");
          const format = isPercentage ? percent : money;
          return [
            check.label === "Rendement cible"
              ? "VAN au rendement cible de " + percent(p.required_return)
              : check.label,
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
        ["Levier", "Hypothèse testée", "Écart mensuel · an 1", "Écart de VAN", "VAN obtenue", "Écart d’apport"],
        variants.map(v => [v.label, lever(v), signed(v.delta_cashflow), signed(v.delta_van),
          signed(v.van), signed(v.delta_equity)]),
      )}
      ${interpretation([
        "La variation de cash-flow mesure l'amélioration de la trésorerie mensuelle.",
        "La variation de VAN mesure la création de valeur au rendement exigé.",
        "Une hausse d'apport peut améliorer la trésorerie sans être le meilleur usage du capital disponible.",
        "La négociation du prix suppose une valeur de marché inchangée.",
      ])}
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
            ${duration(comparison.horizon * 12)},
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
  // Seules les hypothèses sont enregistrées. Les vues, calculs et essais restent en mémoire.
  function projectData() {
    const {
      inputs,
      residence,
      buyLater,
      delay,
      occupancyCosts,
      homeInsurance,
      futureRate,
      futureEquity,
      futureYears,
      risk,
      optimization,
    } = state;
    return {
      inputs,
      residence,
      buyLater,
      delay,
      occupancyCosts,
      homeInsurance,
      futureRate,
      futureEquity,
      futureYears,
      risk,
      optimization,
    };
  }
  const initialProject = JSON.parse(JSON.stringify(projectData()));
  function persist() {
    const saved = !!window.LolaStorage?.save(projectData());
    $("settings-save-status").dataset.status = saved ? "saved" : "error";
    text(
      "settings-save-status",
      saved ? "Enregistré localement" : "Stockage indisponible · exportez le projet",
    );
    return saved;
  }

  // Ne jamais hériter des options du projet précédent lors de la lecture d'une ancienne sauvegarde.
  function prepareProject(raw) {
    const data = window.LolaStorage.validateState(raw);
    if (!data.inputs || typeof data.inputs !== "object" || Array.isArray(data.inputs))
      throw Error("Projet LOLA invalide.");
    const next = {
      ...initialProject,
      inputs: Finance.normalize(data.inputs),
      residence: Finance.normalize({ ...data.residence, afterTax: false, fiscal: null }),
      buyLater: data.buyLater === true,
    };
    const provision = next.inputs.rentProvision;
    if (!Number.isFinite(provision) || provision < 0 || !Number.isSafeInteger(Math.round(provision * 100)))
      delete next.inputs.rentProvision;
    if (!/^[A-G]$/.test(String(next.inputs.dpe ?? ""))) next.inputs.dpe = "";
    if (!Number.isFinite(next.inputs.referenceSqm) || next.inputs.referenceSqm <= 0)
      next.inputs.referenceSqm = null;
    for (const key of [
      "delay",
      "occupancyCosts",
      "homeInsurance",
      "futureRate",
      "futureEquity",
      "futureYears",
    ]) {
      if (Number.isFinite(data[key]) && data[key] >= 0) next[key] = data[key];
    }
    for (const group of ["risk", "optimization"]) {
      next[group] = { ...initialProject[group] };
      for (const key of Object.keys(next[group]))
        if (Number.isFinite(data[group]?.[key])) next[group][key] = data[group][key];
    }
    if (!Number.isInteger(next.delay)) next.delay = 5;
    if (next.delay >= next.inputs.horizon) next.buyLater = false;
    return next;
  }

  function restore() {
    try {
      const saved = window.LolaStorage?.load();
      if (saved) Object.assign(state, prepareProject(saved));
    } catch (error) {
      console.warn("Impossible de restaurer la simulation", error);
    }
  }

  function openProject(data) {
    const next = prepareProject(data);
    const result = Finance.analyze(next.inputs);
    Finance.projection(next.residence);
    // Le projet à l’écran reste en place si l’écriture échoue.
    if (!window.LolaStorage.save(next))
      throw Error("Stockage indisponible. Le brouillon actuel est conservé.");
    $("settings-save-status").dataset.status = "saved";
    activateProject(next, result);
  }
  function activateProject(next, result = Finance.analyze(next.inputs)) {
    Object.assign(state, next, { periodYear: 1, period: "monthly", result, strategyResult: null, riskResult: null, optimizationResult: null });
    refreshDraft();
    syncBudget();
    showPage("project", false, "performance");
    positions.clear();
    window.scrollTo(0, 0);
  }
  /* =====================================================
   17 — RECALCUL CENTRALISÉ
   ===================================================== */
  function renderCurrentPage() {
    if (!state.result) return;
    try {
      taxSummary();
      renderFocus();
      const empty = !state.inputs.price;
      const project = state.inputs;
      text("analysis-context", [
        project.city, money(project.price),
        (project.sell ? "Revente à " : "Conservation sur ") + duration(project.horizon * 12),
        project.afterTax ? "Après fiscalité estimée" : "Avant fiscalité",
      ].filter(Boolean).join(" · "));
      $("empty-analysis").hidden = !empty || state.page === "strategy";
      if (state.page === "analysis") $("analysis-" + state.analysis).hidden = empty;
      document.querySelector(".summary-stack").hidden = empty;
      $("summary-navigation").hidden = empty;
      $("investment-diagnostic").hidden = empty || state.analysis !== "performance";
      $("analysis-performance").hidden = empty || state.analysis !== "performance";
      if (state.page === "project") renderProject();
      if (state.page === "summary") preserveEdits($("page-summary"), renderSummary);
      if (state.page === "analysis") {
        // Les saisies d’essai sont isolées du brouillon du projet.
        if (state.analysis === "scenarios") renderAnalysis();
        else preserveEdits($("analysis-" + state.analysis), renderAnalysis);
      }
      if (state.page === "strategy") preserveEdits($("page-strategy"), renderStrategy);
      rendered.set(route(), state.result);
    } catch (error) {
      console.error("Erreur d'affichage", error);
      notify("Erreur d'affichage : " + error.message);
    }
  }
  function recalculate() {
    try {
      state.result = Finance.analyze(state.inputs);
      syncBudget();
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

  bind("analysis-start", "click", () => {
    showPage("project", false);
    $("project-price").focus();
    $("project-price").select();
  });
  bind("show-ledger", "click", () => {
    showPage("analysis", false, "accounts");
    $("analysis-accounts").tabIndex = -1;
    $("analysis-accounts").focus({preventScroll:true});
    $("analysis-accounts").scrollIntoView({block:"start"});
  });
  bind("review-tax", "click", () => configureTax());
  bind("tax-project", "click", () => configureTax());
  bind("compare-assumptions", "click", () => {
    showPage("analysis", false, "scenarios");
    $("scenarios-title").focus({ preventScroll: true });
    $("page-analysis").scrollIntoView({ block: "start" });
  });
  bind("scenario-return", "click", () => {
    showPage("summary", false);
    const target = state.inputs.price ? $("compare-assumptions") : $("start-project");
    target.focus({ preventScroll: true });
    target.scrollIntoView({ block: "center" });
  });
  bind("quick-apply", "click", () => {
    if (!applySettings()) return;
    if (!state.inputs.price) {
      $("project-price").focus();
      $("project-price").select();
      return;
    }
    positions.set("summary", 0);
    showPage("summary");
  });
  // Valider également la frappe encore en attente quand on quitte le simulateur.
  bind("home-link", "click", (event) => {
    if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    if (!applySettings() || ($("settings-save-status").dataset.status === "error" &&
      !confirm("La sauvegarde locale a échoué. Quitter sans exporter cette simulation ?")))
      event.preventDefault();
  });
  bind("reset-project", "click", resetProject);
  $$("[data-page]").forEach((button) => {
    button.addEventListener("click", () => {
      showPage(button.dataset.page);
    });
  });
  $$("[data-analysis]").forEach((button) => {
    button.addEventListener("click", () => {
      showAnalysis(button.dataset.analysis);
      if (state.analysis === button.dataset.analysis) $("topics").querySelector("summary").focus({preventScroll:true});
    });
  });
  document.addEventListener("click", (event) => {
    const periodButton = event.target.closest("[data-period]");
    if (periodButton) {
      state.period = periodButton.dataset.period;
      renderOperating();
      document.querySelector(`[data-period="${state.period}"]`)?.focus({ preventScroll: true });
    }
    const metricButton = event.target.closest("[data-metric]");
    if (metricButton && applySettings()) {
      openMetric(metricButton.dataset.metric);
    }
  });
  bind("print-project", "click", () => {
    if (
      applySettings() &&
      confirm(
        "La vue complète peut afficher les revenus du foyer. Pour les masquer, utilisez la fiche A4. Imprimer cette vue complète ?",
      )
    )
      window.LolaProjects ? LolaProjects.printDocument() : window.print();
  });
  /* =====================================================
   19 — INITIALISATION
   ===================================================== */
  function openStudy(id) {
    if (!applySettings()) return;
    if (!state.inputs.price) {
      $("project-price").focus();
      return;
    }
    showPage("analysis", false, "risk");
    const panel = $(id);
    panel.open = true;
    panel.querySelector("summary").focus({ preventScroll: true });
    panel.scrollIntoView({ block: "start", behavior: "instant" });
  }
  // Les rubriques restent indépendantes. Le bouton suivant est facultatif.
  const path = [...document.querySelectorAll(".options > details")];
  path.forEach((section, index) => {
    const next = path[index + 1];
    const button = document.createElement("button");
    button.type = "button";
    button.className = "step-next";
    button.dataset.step = next ? next.id.slice(9) : "summary";
    button.textContent = next ? "Continuer · " + next.querySelector("summary span").firstChild.textContent.trim() + " →" : "Voir ma synthèse →";
    section.append(button);
  });
  panel.addEventListener("click", event => {
    const link = event.target.closest("[data-step]");
    if (!link || !applySettings()) return;
    if (link.dataset.step === "summary") return $("quick-apply").click();
    const next = $("settings-" + link.dataset.step);
    next.open = true;
    next.querySelector("summary").focus({preventScroll:true});
    next.scrollIntoView({block:"start", behavior:"instant"});
  });
  bind("decision-criteria", "click", e => {
    if (e.target.closest("[data-review-energy]")) openStudy("energy-lab");
  });
  window.LolaApp = {
    state,
    recalculate,
    showPage,
    applySettings,
    reviewFields,
    cashStatement,
    taxReading,
    showAnalysis,
    refreshDraft,
    persist,
    projectData,
    prepareProject,
    openProject,
    restore,
    format: {
      money,
      signed,
      percent,
      number,
      multiple,
      duration,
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
  if (state.inputs.price > 0) text("settings-save-status", "Brouillon repris sur cet appareil");
  text("app-version", "V15.0.0");
  showPage("project", false);
  window.LolaApp.ready = true;
  LolaStudio.start();
  LolaEntry.bind({
    inputs: () => state.inputs,
    apply: applySettings,
    save: saveEntry,
    tax: () => configureTax("", false, true),
  });

  // Le lien depuis l’accueil s’appuie sur la bibliothèque existante. Pas de
  // réouverture de la boîte de dialogue lors d’une actualisation du projet.
  const routeUrl = new URL(location.href);
  if (routeUrl.searchParams.get("ouvrir") === "bibliotheque") {
    window.addEventListener("load", () => {
      document.body.classList.add("from-house");
      $("open-library").click();
      routeUrl.searchParams.delete("ouvrir");
      if (location.protocol !== "file:") history.replaceState(history.state, "", routeUrl);
    }, { once: true });
  }
});
