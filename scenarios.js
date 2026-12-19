/* LOLA V6.6 — Comparaisons temporaires. Le projet de référence reste en lecture seule. */
(() => {
  "use strict";
  const $ = (id) => document.getElementById(id);
  const labels = {
    growth: "Évolution du prix",
    rate: "Taux du crédit",
    vacancy: "Vacance locative",
    combined: "Effets combinés",
  };
  const keys = ["growth", "rate", "vacancy"];
  const fields = Object.fromEntries(keys.map((k) => [k, $("variant-" + k)]));
  const format = () => window.LolaApp.format;
  const escape = (value) =>
    String(value).replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;");
  const epsilon = 1e-5;

  function defaults(p) {
    return {
      growth: 0,
      rate: Number((p.rate + 1).toFixed(2)),
      vacancy: Math.min(12, Number((p.vacancy + 1).toFixed(2))),
    };
  }
  function parse(key, raw) {
    const value = String(raw).trim().replace(",", ".");
    if (!/^[+-]?(?:\d+|\d*\.\d{1,2})$/.test(value))
      throw Error("Saisissez un nombre avec deux décimales au plus.");
    const n = Number(value);
    if (!Number.isFinite(n)) throw Error("Nombre hors limites.");
    if (key === "growth" && n <= -100) throw Error("La variation doit dépasser −100 %.");
    if (key === "rate" && n < 0) throw Error("Le taux doit être positif ou nul.");
    if (key === "vacancy" && (n < 0 || n > 12))
      throw Error("La vacance doit être comprise entre 0 et 12 mois.");
    return n;
  }

  // Même convention de réserve prudente que Finance.feasibleTerms. Les données
  // personnelles nulles de la V6.4 peuvent correspondre à une absence de saisie.
  function assess(d) {
    const { inputs: p, result: a, personal, borrowing } = d;
    const margin = d.liquidity_margin - (p.sell ? Math.max(0, -a.exit) : 0);
    const bankLimit = Math.min(35, p.max_debt_ratio);
    const notes = [];
    if (!p.salary) notes.push("Revenus à vérifier");
    if (!p.initial_liquidity) notes.push("Liquidités à vérifier");
    if (p.salary && personal.savings_after < -epsilon) notes.push("Budget en déficit en an 1");
    if (p.initial_liquidity && p.salary && margin < -epsilon) notes.push("Réserve insuffisante");
    if (a.debt && p.salary && borrowing.debt_ratio > bankLimit + epsilon)
      notes.push("Endettement au-dessus du repère");
    if (a.debt && p.years > 25) notes.push("Durée supérieure à 25 ans");
    // Finance.objectiveCheck fournit le rendement, le pic puis les objectifs optionnels.
    const [yieldTarget, peak, ...optional] = d.objectives.checks;
    if (!peak.passed) notes.push("Pic supérieur à la limite choisie");
    for (const check of optional) if (!check.passed) notes.push(check.label + " · objectif non respecté");
    return { notes, margin, bankLimit, objective: yieldTarget.passed, nominal: a.gain >= -epsilon };
  }

  // Les effets combinés ne sont pas une somme de deltas. Chaque simulation
  // utilise le même horizon, les mêmes frais, l’apport et le régime du projet.
  function compare(base, values, cache = new Map()) {
    const p = base.inputs;
    const active = keys.filter((key) => key !== "rate" || base.result.debt > 0);
    const overrides = Object.fromEntries(active.map((k) => [k, parse(k, values[k])]));
    const simulations = new Map();
    const rows = [];
    for (const key of [...active, "combined"]) {
      const change = key === "combined" ? overrides : { [key]: overrides[key] };
      const distinct = Object.entries(change).filter(([name, value]) => p[name] !== value);
      const signature = JSON.stringify(distinct);
      let row = simulations.get(signature) || cache.get(signature);
      if (!row) {
        try {
          const data = distinct.length ? Finance.analyze({ ...p, ...change }) : base;
          const a = data.result;
          if (
            ![a.gain, a.van, a.cf_month, a.taxTotal, a.worst_effort, data.liquidity_margin].every(
              Number.isFinite,
            )
          )
            throw Error("Projection hors limites numériques.");
          row = { data, delta: a.gain - base.result.gain };
        } catch (error) {
          // Garder les autres résultats lisibles si un régime devient inapplicable.
          row = { error: error.message || "Simulation indisponible." };
        }
      }
      simulations.set(signature, row);
      rows.push({ key, ...row });
    }
    return { rows, cache: simulations };
  }

  function summary(d, incomplete = false) {
    const { inputs: p, result: a, flat } = d;
    $("decision").hidden = !p.price;
    if (!p.price) return;
    const { signed, percent, money } = format();
    const verdict = assess(d);
    const label =
      a.gain < -epsilon ? "Perte nominale" : a.gain > epsilon ? "Gain nominal" : "Équilibre nominal";
    $("decision-title").textContent = incomplete
      ? `Estimation à confirmer · objectif de ${percent(p.required_return)}`
      : `${label} · objectif de ${percent(p.required_return)} ${verdict.objective ? "atteint" : "non atteint"}`;
    const parts = [`La valeur actuelle nette (VAN) est de ${signed(a.van)} au rendement exigé.`];
    if (p.growth !== 0) {
      parts.push(`À prix stable, le gain serait de ${signed(flat.gain)}.`);
    } else parts.push("Le prix du bien est supposé stable.");
    if (a.worst_effort > p.effort_target + epsilon)
      parts.push(
        `Le pic mensuel de ${money(a.worst_effort)} dépasse votre limite de ${money(p.effort_target)}.`,
      );
    $("decision-note").textContent = parts.join(" ");
  }

  const state = {
    base: null,
    selected: "growth",
    cache: new Map(),
    rows: [],
    custom: new Map(),
    timer: null,
  };
  function reset() {
    clearTimeout(state.timer);
    state.base = null;
    state.selected = "growth";
    state.cache.clear();
    state.rows = [];
    state.custom.clear();
  }
  function contextValue(k, n) {
    const { number, percent } = format();
    return k === "vacancy" ? number(n) + " mois" : percent(n);
  }
  function threshold(a) {
    if (a.be === null) return "Non atteint sur " + format().duration(a.limit * 12);
    return format().duration(a.be) + (a.be > a.inputs.horizon * 12 ? " (hors détention)" : "");
  }
  function renderReport() {
    const ref = state.base,
      p = ref.inputs;
    const row = state.rows.find((item) => item.key === state.selected);
    const title = $("variant-title"),
      conclusion = $("variant-conclusion"),
      target = $("variant-results");
    title.textContent = labels[row.key];
    target.replaceChildren();
    if (row.error) {
      conclusion.textContent = "Variante indisponible. " + row.error;
      return;
    }
    const alt = row.data;
    const { money, signed, percent } = format();
    const from = assess(ref),
      to = assess(alt);
    const same = keys.every((key) => p[key] === alt.inputs[key]);
    const impacts = [];
    if (!same) {
      if (from.nominal !== to.nominal)
        impacts.push(
          to.nominal ? "La perte nominale disparaît." : "Le projet devient déficitaire à l’horizon choisi.",
        );
      if (from.objective !== to.objective)
        impacts.push(
          to.objective
            ? "La variante atteint désormais le rendement exigé."
            : "La variante passe sous le rendement exigé.",
        );
      else
        impacts.push(
          to.objective
            ? "Le rendement exigé reste atteint."
            : "Le rendement exigé n’est toujours pas atteint.",
        );
      if (from.notes.length === 0 && to.notes.length) impacts.push("Vérifiez aussi le budget ci-dessous.");
    }
    conclusion.textContent = same
      ? "Les valeurs testées sont identiques à celles du projet."
      : `${Math.abs(row.delta) < 0.5 ? "L’enrichissement reste identique à l’euro près." : `L’enrichissement ${row.delta < 0 ? "baisse" : "augmente"} de ${money(Math.abs(row.delta))}.`} ${impacts.join(" ")}`;
    const body = [];
    function metric(key, label, get, emphasis = false) {
      const cells = [ref, alt].map((d) => `<td>${escape(get(d, d.result))}</td>`).join("");
      body.push(
        `<tr data-measure="${key}" class="${emphasis ? "key-result" : ""}"><th scope="row">${escape(label)}</th>${cells}</tr>`,
      );
    }
    function group(name) {
      body.push(
        `</tbody><tbody><tr class="variant-group"><th colspan="3" scope="rowgroup">${escape(name)}</th></tr>`,
      );
    }
    for (const k of keys)
      if ((row.key === k || row.key === "combined") && (k !== "rate" || ref.result.debt))
        metric(k, labels[k] + " / an", (d) => contextValue(k, d.inputs[k]));
    metric("gain", "Enrichis\u00adsement net", (_, a) => signed(a.gain), true);
    metric("be", "Premier seuil", (_, a) => threshold(a));
    metric("irr", "TRI investisseur", (_, a) => (Number.isFinite(a.irr) ? percent(a.irr) : "Indéterminé"));
    metric("van", "VAN à " + percent(p.required_return), (_, a) => signed(a.van));
    metric("exit", p.sell ? "Produit net de cession" : "Valeur terminale", (_, a) => money(a.exit));
    if (p.afterTax) {
      group("Fiscalité estimée sur la détention");
      metric("incomeTax", "IR et prélèvements sur les revenus", (_, a) => money(a.taxTotal - a.saleTax));
      if (p.sell) metric("saleTax", "Impôt de cession", (_, a) => money(a.saleTax));
      metric("taxTotal", "Total fiscal", (_, a) => money(a.taxTotal), true);
    }
    group("Budget et financement");
    metric("cash", "Cash-flow mensuel · an\u00a01", (_, a) => signed(a.cf_month));
    metric("effort", "Effort mensuel · an\u00a01", (_, a) => money(Math.max(0, -a.cf_month)));
    metric("peak", "Pic mensuel · travaux inclus", (_, a) => money(a.worst_effort));
    metric("savings", "Épargne mensuelle · an\u00a01", (d) =>
      p.salary ? signed(d.personal.savings_after) : "À compléter",
    );
    metric("ratio", "Endettement", (d) => (p.salary ? percent(d.borrowing.debt_ratio) : "À compléter"));
    metric("margin", "Marge de liquidités", (d) =>
      p.salary && p.initial_liquidity ? signed(assess(d).margin) : "À compléter",
    );
    const notes = (assessment) =>
      assessment.notes.length ? assessment.notes.map(escape).join(" • ") : "Dans les repères testés";
    const warning = [ref, alt].filter((d) => !Number.isFinite(d.result.irr)).map((d) => d.result.irr_status);
    target.innerHTML = `<table class="variant-table" aria-labelledby="variant-title">
      <thead><tr><th scope="col">Indicateur</th><th scope="col">Projet</th><th scope="col">Variante</th></tr></thead>
      <tbody>${body.join("")}</tbody></table>
      <div class="variant-budget"><h4>Faisabilité indicative</h4>
        <p><b>Projet</b> · ${notes(from)}</p><p><b>Variante</b> · ${notes(to)}</p>
        <small>Repères retenus · effort maximal ${money(p.effort_target)} par mois, endettement ${percent(from.bankLimit)}, réserve ${money(p.minimum_reserve)}. L’accord de crédit dépend de la banque.</small>
        ${warning.length ? `<small>TRI · ${escape([...new Set(warning)].join(" "))}</small>` : ""}
      </div>`;
  }

  function select(key) {
    state.selected = key;
    $("scenario-list")
      .querySelectorAll("button")
      .forEach((button) => button.setAttribute("aria-pressed", String(key === button.dataset.variant)));
    renderReport();
  }
  function update() {
    const base = state.base;
    if (!base?.inputs.price) return;
    const values = {};
    const errors = [];
    for (const key of keys) {
      const field = fields[key];
      field.removeAttribute("aria-invalid");
      field.setAttribute("aria-describedby", "base-" + key);
      if (field.disabled) continue;
      try {
        values[key] = parse(key, field.value);
      } catch (e) {
        errors.push(labels[key] + " · " + e.message);
        field.setAttribute("aria-invalid", "true");
        field.setAttribute("aria-describedby", "scenario-error");
      }
    }
    $("scenario-error").textContent = errors.join(" ");
    $("scenario-choices").hidden = $("scenario-report").hidden = !!errors.length;
    if (errors.length) return;
    const focused = document.activeElement?.dataset.variant;
    const batch = compare(base, values, state.cache);
    state.rows = batch.rows;
    state.cache = batch.cache;
    const max = Math.max(1, ...state.rows.map((row) => Math.abs(row.delta ?? 0)));
    $("scenario-list").innerHTML = state.rows
      .map((row) => {
        const detail = row.key === "combined" ? "Ensemble" : contextValue(row.key, values[row.key]);
        const width = (50 * Math.abs(row.delta ?? 0)) / max;
        const down = row.delta < 0;
        return `<button type="button" data-variant="${row.key}" aria-controls="scenario-report">
        <span>${labels[row.key]}${row.key === "combined" ? "" : " · " + detail}</span>
        <strong>${row.error ? "Indisponible" : format().signed(row.delta)}</strong>
        <span class="impact-axis" aria-hidden="true"><i class="${down ? "down" : ""}" style="left:${down ? 50 - width : 50}%;width:${width}%"></i></span>
      </button>`;
      })
      .join("");
    select(state.rows.some((r) => r.key === state.selected) ? state.selected : "growth");
    if (focused)
      Array.from($("scenario-list").children)
        .find((b) => b.dataset.variant === focused)
        ?.focus({ preventScroll: true });
  }
  function show(data) {
    clearTimeout(state.timer);
    if (state.base !== data) state.cache.clear();
    state.base = data;
    const p = data.inputs;
    $("scenario-content").hidden = !p.price;
    if (!p.price) return;
    const suggested = defaults(p);
    const mode = p.afterTax
      ? "Après fiscalité estimée · " + Fiscality.regimes[p.fiscal.regime]
      : "Avant fiscalité du projet";
    $("scenario-context").textContent =
      `${format().duration(p.horizon * 12)} · ${p.sell ? "avec revente" : "sans revente"} · ${mode} · apport ${format().money(data.result.equity)}`;
    for (const key of keys) {
      const field = fields[key];
      field.disabled = key === "rate" && !data.result.debt;
      if (field.disabled) field.value = "—";
      // Un prêt peut disparaître puis être réintroduit en faisant varier l’apport.
      else field.value = state.custom.get(key) ?? String(suggested[key]).replace(".", ",");
      $("base-" + key).textContent = field.disabled
        ? "Aucun emprunt"
        : "Projet · " + contextValue(key, p[key]);
    }
    update();
  }
  for (const key of keys)
    fields[key].addEventListener("input", () => {
      state.custom.set(key, fields[key].value);
      if (state.selected !== "combined") state.selected = key;
      clearTimeout(state.timer);
      state.timer = setTimeout(update, 220);
    });
  $("scenario-list").addEventListener("click", (event) => {
    const button = event.target.closest("[data-variant]");
    if (!button) return;
    select(button.dataset.variant);
    if (matchMedia("(max-width: 900px)").matches) {
      $("scenario-report").focus({ preventScroll: true });
      $("scenario-report").scrollIntoView({ block: "start" });
    }
  });
  $("variant-edit").addEventListener("click", () => {
    const target = fields[state.selected] || fields.growth;
    target.focus({ preventScroll: true });
    target.scrollIntoView({ block: "center" });
  });
  $("reset-variants").addEventListener("click", () => {
    state.custom.clear();
    state.selected = "growth";
    show(state.base);
  });
  window.LolaScenarios = Object.freeze({ summary, show, reset, compare, assess, defaults });
})();
