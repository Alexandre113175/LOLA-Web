/* LOLA V10.0.0 · Simulations locales et fiche A4. Aucun résultat calculé n’est sauvegardé. */
"use strict";
document.addEventListener("DOMContentLoaded", () => {
  const app = window.LolaApp,
    store = window.LolaStorage;
  if (!app?.ready || !store) return;
  const $ = (id) => document.getElementById(id);
  const { money, number, signed, percent, duration } = app.format;
  const library = $("library"),
    left = $("saved-left"),
    right = $("saved-right"),
    name = $("snapshot-name");
  const escape = (value) =>
    String(value).replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;");
  const title = (p) => (p.afterTax ? Fiscality.regimes[p.fiscal.regime] : "Avant fiscalité");
  const years = (n) => duration(n * 12);
  const threshold = (a) =>
    a.be === null
      ? "Non atteint sur " + years(a.limit)
      : duration(a.be) + (a.be > a.inputs.horizon * 12 ? " (hors détention)" : "");
  const irr = (a) => (Number.isFinite(a.irr) ? percent(a.irr) : "Indéterminé");
  let action = "save",
    origin;
  const report = (message) => ($("library-status").textContent = message);
  function clearMessage() {
    report("");
    $("library-alert").textContent = "";
  }
  function guard(fn) {
    return (event) => {
      event?.preventDefault();
      clearMessage();
      try {
        fn();
      } catch (e) {
        $("library-alert").textContent = e.message;
        $("library-alert").scrollIntoView({ block: "nearest" });
      }
    };
  }

  function snapshot(id) {
    if (!id) return app.projectData();
    const stored = store.loadProject(id);
    if (!stored) throw Error("Simulation introuvable. Rouvrez la bibliothèque pour actualiser la liste.");
    return app.prepareProject(stored);
  }
  // La saisie et le JSON importé peuvent présenter les mêmes clés dans un ordre différent.
  function same(a, b) {
    if (a === b) return true;
    if (!a || !b || typeof a !== "object" || typeof b !== "object") return false;
    const keys = Object.keys(a);
    return keys.length === Object.keys(b).length && keys.every(k => Object.hasOwn(b, k) && same(a[k], b[k]));
  }

  // B est recalculé à la date de sortie de A, avec son propre crédit.
  // Les écarts ne constituent pas une recommandation à budget constant.
  function compare(a, b) {
    if (!a.price || !b.price)
      throw Error("Renseignez le prix du projet en cours ou choisissez une autre simulation.");
    const first = Finance.analyze(a);
    const original = Finance.normalize(b);
    const second = Finance.analyze({ ...original, horizon: first.inputs.horizon });
    const x = first.inputs, y = second.inputs;
    const notes = [];
    let comparable = true;
    // En mode TMI, deux tranches identiques peuvent masquer des revenus
    // d’imputation différents. En mode barème, comparer les foyers normalisés.
    const fiscalBase = q => q.household ?? [q.tmi, q.globalIncome, q.professionalIncome];
    if (x.horizon !== original.horizon)
      notes.push("Durée initiale de B · " + years(original.horizon) + ". B est recalculé sur la durée de A.");
    if (x.afterTax !== y.afterTax) {
      notes.push("Modes fiscaux différents. Alignez les deux simulations avant de comparer les gains.");
      comparable = false;
    } else if (x.afterTax && !same(fiscalBase(x.fiscal), fiscalBase(y.fiscal))) {
      notes.push("Foyers ou méthodes d’impôt différents. Vérifiez les paramètres fiscaux.");
      comparable = false;
    }
    if (x.afterTax && y.afterTax && x.fiscal.regime !== y.fiscal.regime)
      notes.push("Régimes locatifs différents. L’écart intègre les deux traitements fiscaux.");
    if (x.sell !== y.sell) {
      notes.push("Un seul projet inclut la revente. La valeur conservée exclut les coûts de cession.");
      comparable = false;
    }
    if (Math.abs(first.result.equity - second.result.equity) >= 0.01)
      notes.push("Apports différents. Le capital non mobilisé n’est pas placé.");
    if (x.price !== y.price && [x, y].every(p => p.market_before_works == null && p.market_value == null))
      notes.push("La valeur initiale suit chaque prix d’achat. Pour négocier un même bien à valeur constante, utilisez Optimisation.");
    if (x.required_return !== y.required_return)
      notes.push("Les VAN utilisent des rendements cibles différents.");
    const unchecked = [first, second].map(({ inputs, result }) =>
      app.reviewFields(inputs, result).filter(([key]) => key !== "salary").map(([, label]) => label));
    if (unchecked.some(list => list.length)) {
      const flags = unchecked.map((list, i) => list.length ? (i ? "B" : "A") + " · " + list.join(", ") : "");
      notes.push("Estimation provisoire. Postes à zéro à vérifier dans " + flags.filter(Boolean).join(" / ") + ".");
    }
    if (comparable) {
      const gapFlat = first.flat.gain - second.flat.gain;
      const gapBase = first.result.gain - second.result.gain;
      if (Math.abs(gapFlat) >= 0.5 && Math.abs(gapBase) >= 0.5 && Math.sign(gapFlat) !== Math.sign(gapBase))
        notes.push("À prix stables, l’ordre des gains s’inverse. Vérifiez les hypothèses de valorisation.");
    }
    const gap = comparable ? first.result.gain - second.result.gain : null;
    // Ces avertissements restent à l’écran. Ils sont exclus des exports PDF et CSV.
    const privateNotes = [];
    const resources = ["salary", "living", "other_loans", "initial_liquidity", "minimum_reserve",
      "housing_rent", "housing_charges", "housing_energy", "housing_insurance", "tax_income"];
    if (resources.some(k => x[k] !== y[k]))
      privateNotes.push("Ressources ou charges du foyer différentes. Vérifiez les deux budgets.");
    for (const [i, d] of [first, second].entries()) {
      const flags = LolaScenarios.assess(d).notes;
      if (flags.length) privateNotes.push((i ? "B" : "A") + " · " + flags.join(" · "));
    }
    return { first, second, notes, gap, privateNotes };
  }

  // Décomposition du gain, pas une estimation causale. Toute variation est A moins B.
  // L'effort moyen est la somme des seuls déficits, étalée sur la détention.
  function comparisonBreakdown({ first, second, gap }) {
    if (gap == null) return null;
    const [a, b] = [first.result, second.result];
    const flat = first.flat.gain - second.flat.gain;
    const components = [
      ["Valeur nette à la sortie", a.exit - b.exit],
      ["Flux cumulés hors sortie", (a.distributions - a.effort) - (b.distributions - b.effort)],
      ["Apport initial soustrait", b.equity - a.equity],
    ];
    const main = components.reduce((x, y) => Math.abs(x[1]) >= Math.abs(y[1]) ? x : y);
    const reversal = Math.abs(flat) >= 0.5 && Math.abs(gap) >= 0.5 && Math.sign(flat) !== Math.sign(gap);
    const lead = Math.abs(gap) < 0.5 ? "Moins de 0,50 € d’écart entre les gains."
      : (gap > 0 ? "A" : "B") + (first.result.gain < 0 && second.result.gain < 0
        ? " limite la perte de " : " présente un gain supérieur de ") + money(Math.abs(gap)) + ".";
    const detail = reversal ? "À prix stables, l’ordre s’inverse. Vérifiez la revalorisation."
      : Math.abs(main[1]) < 0.5 ? "Comparez les besoins de trésorerie."
      : "Principal écart A − B · " + main[0].toLowerCase() + " (" + signed(main[1]) + ").";
    return { components, flat, reversal, lead, detail };
  }

  function keyRows(pair) {
    const { first, second, gap } = pair;
    const row = (label, unit, get, fmt, delta = signed) => {
      const values = [first, second].map(({ inputs, result }) => get(result, inputs));
      const diff = gap == null || !values.every(Number.isFinite) ? null : values[0] - values[1];
      return { label, unit, values, cells: values.map(v => v == null ? "—" : fmt(v)),
        diff, delta: diff == null ? "—" : delta(diff) };
    };
    const points = v => (v >= 0.005 ? "+" : "") + number(Math.abs(v) < 0.005 ? 0 : v) + " pt";
    const months = v => (v > 0 ? "+" : "") + v + " mois";
    return [
      row("Gain net", "€", a => a.gain, signed),
      row("Effort moyen", "€/mois", (a, p) => a.effort / (p.horizon * 12), money),
      row("Brut sur coût", "%", a => a.gross_yield, percent, points),
      row("TRI annuel", "%", a => a.irr, percent, points),
      row("Premier seuil", "mois", (a, p) => a.be != null && a.be <= p.horizon * 12 ? a.be : null, duration, months),
    ];
  }

  function comparisonMessage(pair) {
    const parts = comparisonBreakdown(pair);
    if (!parts) return "Écarts suspendus. Vérifiez la fiscalité, le foyer et le mode de sortie.";
    if (parts.reversal) return parts.lead + " " + parts.detail;
    // Citer une hypothèse vérifiable sans lui attribuer seule tout l’écart.
    const a = pair.first.inputs, b = pair.second.inputs;
    const choices = [
      ["growth", "Évolution annuelle du prix", percent],
      ["price", "Prix d’achat", money],
      ["rent", "Loyer mensuel HC", money],
      ["vacancy", "Vacance annuelle", n => number(n) + " mois"],
      ["rate", "Taux du prêt", percent],
      ["works", "Travaux initiaux", money],
    ];
    const changed = choices.find(([key]) => a[key] !== b[key] &&
      (key !== "rate" || (pair.first.result.debt && pair.second.result.debt)));
    if (!changed) return parts.lead + " " + parts.detail;
    const [key, label, fmt] = changed;
    return parts.lead + " " + label + " de " + fmt(a[key]) + " en A et " + fmt(b[key]) + " en B.";
  }

  function comparisonDetail(pair, table) {
    const { first, second } = pair;
    const parts = comparisonBreakdown(pair);
    const annual = first.result.annual.slice(0, first.inputs.horizon).map((a, index) => ({
      label: "Année " + a.year, cells: [a, second.result.annual[index]].map(y => signed(y.cashflow)),
    }));
    const lines = parts && [...parts.components, ["Gain net", pair.gap], ["Gain à prix stables", parts.flat]];
    return (parts ? '<details><summary>Pourquoi cet écart de gain ?</summary><dl class="pair-bridge">' +
      lines.map(([label, value]) => '<div><dt>' + label + '</dt><dd>' + signed(value) + '</dd></div>').join("") +
      '</dl><p class="caption">Écarts A − B avant arrondi. La dernière ligne simule une évolution des prix de 0 % par an pour les deux biens. Elle ne s’ajoute pas aux autres.</p></details>' : "") +
      '<details><summary>Flux annuels hors achat et sortie</summary>' + table(annual, "Trésorerie nette") + '</details>';
  }

  // Les trois sorties partagent les mêmes valeurs brutes. Ni les noms libres ni les
  // données du foyer ne sont envoyés au tableur ou à l'impression.
  // Les diagnostics personnels restent consultables dans la bibliothèque.
  // À l’export, reconstruire les avertissements à partir du seul bien.
  function publicChecks(d) {
    const { inputs: p, result: a } = d;
    const flags = [];
    if (a.gain < -0.00001) flags.push("Perte nominale");
    if (a.gain >= 0 && d.flat.gain < -0.00001) flags.push("Perte à prix stable");
    if (a.be !== null && a.be > p.horizon * 12) flags.push("Seuil hors détention");
    else if (a.be !== null && a.stable !== a.be) flags.push("Retour possible en perte");
    if (a.debt && p.years > 25) flags.push("Crédit au-delà de 25 ans");
    return flags.join(" · ") || "Voir les hypothèses";
  }

  function comparisonRows({ first, second }, personal = false) {
    function row(label, unit, get, format = String) {
      const values = [first, second].map(d => get(d.result, d.inputs, d));
      return { label, unit, values, cells: values.map(v => v == null ? "—" : format(v)) };
    }
    return [
      row("Enrichissement net", "€", a => a.gain, signed),
      row("Cash-flow mensuel · an 1", "€/mois", a => a.cf_month, signed),
      row("Premier seuil", "", threshold),
      row("TRI investisseur", "%", a => a.irr ?? "Indéterminé",
        v => typeof v === "number" ? percent(v) : v),
      row("Objectif de rendement", "", (_, p, d) =>
        (LolaScenarios.assess(d).objective ? "Atteint" : "Non atteint") + " · " + percent(p.required_return).replace(" %", "\u00a0%")),
      row("Apport", "€", a => a.equity, money),
      row("Pic d’effort mensuel", "€", a => a.worst_effort, money),
      row("Prix d’achat", "€", a => a.price, money),
      row("Valeur initiale du bien", "€", a => a.market, money),
      row("Coût total initial", "€", a => a.total, money),
      row("Emprunt", "€", a => a.debt, money),
      row("Durée du prêt", "ans", (a, p) => a.debt ? p.years : null, years),
      row("Taux hors assurance", "%", (a, p) => a.debt ? p.rate : null, percent),
      row("Loyer mensuel HC", "€/mois", (_, p) => p.rent, money),
      row("Vacance annuelle", "mois", (_, p) => p.vacancy, v => number(v) + " mois"),
      row("Rendement brut sur coût", "%", a => a.gross_yield, percent),
      row("Net de charges · an 1", "%", a => a.net_yield, percent),
      row("Évolution du prix par an", "%", (_, p) => p.growth, percent),
      row("Sortie", "", (_, p) => p.sell ? "Vente" : "Conservation"),
      row("Fiscalité", "", (_, p) => title(p)),
      row("Impôts du projet, cession incluse", "€", (a, p) => p.afterTax ? a.taxTotal : "Exclus",
        v => typeof v === "number" ? money(v) : v),
      row("Valeur nette à la sortie", "€", a => a.exit, money),
      row("Cash-flow cumulé hors sortie", "€", a => a.distributions - a.effort, signed),
      row("Gain à prix stable", "€", (_, p, d) => d.flat.gain, signed),
      row("VAN", "€", a => a.van, signed),
      row("Points à vérifier", "", (_, p, d) =>
        personal ? LolaScenarios.assess(d).notes.join(" · ") || "Dans les repères testés" : publicChecks(d)),
    ];
  }
  const scope = "Gain nominal = valeur nette à la sortie + flux cumulés − apport. Écart calculé avant arrondi. Le seuil suppose une vente. La VAN mesure le gain actualisé au rendement cible. Chaque projet conserve son budget et sa fiscalité.";
  function comparisonCSV(pair) {
    const horizon = pair.first.inputs.horizon;
    const rows = [
      ["Indicateur", "Unité", "A", "B"],
      ["Durée de détention", "ans", horizon, horizon],
      ...comparisonRows(pair).map(r => [r.label, r.unit, ...r.values]),
      ["Rendement cible", "%", pair.first.inputs.required_return, pair.second.inputs.required_return],
      ...keyRows(pair).map(r => ["Écart A − B · " + r.label, r.unit === "%" ? "points" : r.unit, r.diff, ""]),
      [comparisonMessage(pair), "", "", ""],
      ["Effort moyen = déficits cumulés divisés par les mois de détention. Seuil comparé pendant la détention uniquement.", "", "", ""],
      ...pair.notes.map(note => [note, "", "", ""]),
      [scope, "", "", ""],
    ];
    // Nombres exploitables par les tableurs francophones, texte protégé des formules.
    const cell = v => {
      if (v == null) return "";
      if (typeof v === "number") return (Math.abs(v) < 0.005 ? 0 : v).toFixed(2).replace(".", ",");
      const s = String(v).replace(/^([\s]*[=+@-])/, "'$1");
      return '"' + s.replaceAll('"', '""') + '"';
    };
    return "\uFEFF" + rows.map(row => row.map(cell).join(";")).join("\r\n");
  }
  function exportCSV(pair) {
    const a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob([comparisonCSV(pair)], { type: "text/csv;charset=utf-8" }));
    a.download = "LOLA-comparaison-" + pair.first.inputs.horizon + "-ans.csv";
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 30000);
  }
  function comparisonHTML(pair, names) {
    const { first, notes } = pair;
    const rows = comparisonRows(pair, Boolean(names));
    const heading = "Enrichissement net à " + years(first.inputs.horizon);
    const table = (list, label) => `<table class="variant-table" aria-label="${label}">
      <thead><tr><th scope="col">${label}</th><th scope="col">A</th><th scope="col">B</th></tr></thead>
      <tbody>${list.map(r => `<tr><th scope="row">${escape(r.label)}</th>${r.cells.map(v => `<td>${escape(v)}</td>`).join("")}</tr>`).join("")}</tbody></table>`;
    const figures = rows[0].cells.map((v, i) => `<p><span><b>${i ? "B" : "A"}</b>${names ? " · " + escape(names[i]) : ""}</span><strong>${v}</strong></p>`).join("");
    const message = '<p class="pair-conclusion">' + escape(comparisonMessage(pair)) + '</p>';
    const warning = notes.filter(n => !n.startsWith("À prix stables")).map(escape).join(" ");
    // Les quatre repères du premier tableau ne sont pas répétés.
    // Conserver toutefois la date de vente hypothétique au-delà de la détention.
    const extra = rows.filter(r => !["Enrichissement net", "TRI investisseur", "Rendement brut sur coût"].includes(r.label) &&
      (r.label !== "Premier seuil" || r.cells.some(c => c.includes("hors détention") || c.includes("Non atteint"))));
    const details = '<details><summary>Hypothèses et résultats détaillés</summary>' +
      table(extra, "Indicateurs") + '<p class="caption">' + scope + '</p></details>';
    const highlights = keyRows(pair);
    const guide = "L’effort moyen répartit les déficits sur toute la détention. Écarts calculés avant arrondi." +
      (highlights.some(r => r.diff == null) ? " Un tiret indique un seuil hors horizon, un TRI indisponible ou un écart non comparable." : "");
    const tableHead = '<thead><tr><th scope="col">Repères</th><th scope="col">A</th><th scope="col">B</th><th scope="col">A − B</th></tr></thead>';
    const compareTable = '<table class="variant-table pair-quick" aria-label="Comparaison à horizon commun">' +
      tableHead + '<tbody>' + highlights.slice(1).map(r => '<tr><th scope="row">' + r.label +
        (r.unit === "€/mois" ? ' / mois' : '') + '</th>' + [...r.cells, r.delta].map(v => '<td>' + escape(v) +
        '</td>').join("") + '</tr>').join("") + '</tbody></table>';
    const notices = warning ? '<p class="library-warning">' + warning + '</p>' : "";
    const head = '<h3>' + heading + '</h3><div class="pair-names">' + figures + '</div>' + message;
    if (!names) return head + notices + compareTable + '<p class="caption">' + guide + '</p>' +
      table(extra, "Hypothèses et résultats") + '<p class="caption">' + scope + '</p>';
    const context = [first, pair.second].map(d => title(d.inputs) + " · " + (d.inputs.sell ? "vente" : "conservation"));
    const mode = context[0] === context[1] ? context[0] : "A · " + context[0] + " / B · " + context[1];
    return head + '<p class="pair-context">' + escape(mode) + '</p>' + compareTable +
      '<p class="caption">' + guide + '</p>' + notices +
      (pair.privateNotes.length ? '<p class="pair-private">' + pair.privateNotes.map(escape).join("<br>") + '</p>' : "") +
      comparisonDetail(pair, table) + details;
  }
  let activePair, trial, comparing = false;
  const editor = $("pair-edit"), trialForm = $("pair-trial");
  const trialKeys = ["rent", "vacancy", "rate", "growth"];
  function modeLayout() {
    const hasA = Boolean(left.value);
    library.classList.toggle("comparing", comparing && hasA);
    $("library-title").textContent = comparing ? "Comparer" : "Mes simulations";
    $("pair-mode").textContent = comparing ? "Mes simulations" : "Comparer les projets";
    $("pair-start-guide").hidden = !comparing || hasA;
    $("open-holdings").disabled = action !== "save";
    $("pair-mode").disabled = action !== "save";
    editor.hidden = !comparing || !hasA;
  }

  function clearTrial() {
    trial = null;
    activePair = null;
    $("trial-keep").hidden = true;
    $("trial-status").textContent = "";
    $("saved-report").replaceChildren();
  }

  function showPair(pair, variant) {
    const names = [left.selectedOptions[0].text, variant ? "Variante de B" : right.selectedOptions[0].text];
    $("saved-report").innerHTML = comparisonHTML(pair, names) +
      `<div class="pair-tools"><button id="pair-print">Imprimer / PDF</button>
        <button id="pair-csv">Exporter en CSV</button></div>
        <p class="caption">Les deux exports identifient les projets par A et B. Noms, revenus et alertes sur le budget du foyer sont masqués. Les résultats fiscaux restent visibles.</p>`;
    activePair = pair;
    $("pair-csv").onclick = guard(() => exportCSV(pair));
    $("pair-print").onclick = printDocument;
  }

  function alternative() {
    // Sans brouillon, B peut partir d’une copie temporaire de la référence.
    return snapshot(comparing && !app.state.inputs.price && !right.value ? left.value : right.value);
  }

  function renderComparison() {
    clearTrial();
    modeLayout();
    editor.open = false;
    $("trial-name").value = "";
    if (!left.value) return;
    const host = $("saved-report");
    try {
      const a = snapshot(left.value).inputs;
      const b = alternative().inputs;
      right.options[0].text = comparing && !app.state.inputs.price ? "Copie de A" : "Projet en cours";
      const identical = !right.value && same(Finance.normalize(a), Finance.normalize(b));
      if (comparing && b.price) {
        for (const key of trialKeys)
          trialForm.elements[key].value = String(b[key]).replace(".", ",");
        editor.open = identical;
      } else editor.hidden = true;
      if (identical) {
        host.innerHTML = '<p class="pair-tip">B reprend la référence A. ' +
          (comparing ? "Modifiez une valeur de B puis calculez la variante." :
            "Ouvrez « Comparer les projets » pour tester une variante sans modifier le projet.") + '</p>';
        return;
      }
      showPair(compare(a, b), false);
    } catch (e) {
      host.textContent = "Comparaison indisponible. " + e.message;
    }
  }

  // Une saisie non recalculée invalide immédiatement les deux exports, y compris Ctrl+P.
  trialForm.addEventListener("input", () => {
    clearTrial();
    $("trial-status").textContent = "Recalculez pour actualiser les écarts.";
  });
  trialForm.onsubmit = guard(() => {
    clearTrial();
    const a = snapshot(left.value).inputs;
    const base = alternative();
    const inputs = { ...base.inputs, horizon: a.horizon };
    for (const k of trialKeys) {
      const el = trialForm.elements[k];
      const value = el.value.replace(/\s/g, "").replace(",", ".");
      if (!/^-?(?:\d+(?:\.\d*)?|\.\d+)$/.test(value) || !Number.isFinite(+value)) {
        el.focus();
        throw Error("Saisissez une valeur numérique pour " + el.labels[0].textContent + ".");
      }
      inputs[k] = Number(value);
    }
    const pair = compare(a, inputs);
    showPair(pair, true);
    trial = { ...base, inputs: pair.second.inputs };
    $("trial-keep").hidden = false;
    $("trial-status").textContent = "Variante temporaire · le projet et les simulations enregistrées restent inchangés.";
    const heading = $("saved-report").querySelector("h3");
    heading.tabIndex = -1;
    heading.focus({ preventScroll: true });
    $("trial-keep").scrollIntoView({ block: "start", behavior: "instant" });
  });
  $("trial-reset").onclick = guard(() => {
    renderComparison();
    editor.open = true;
    trialForm.elements.rent.focus();
  });
  $("trial-keep").onsubmit = guard(() => {
    const label = $("trial-name").value.trim();
    if (!trial || !label) throw Error("Calculez et nommez la variante avant de la conserver.");
    if (store.listProjects().some(item => item.name.localeCompare(label, "fr", { sensitivity: "base" }) === 0))
      throw Error("Ce nom existe déjà. Choisissez un nom distinct.");
    const result = store.saveProject(label, trial);
    ensureWrite(result?.persisted);
    refresh(left.value, result.id);
    report("Variante enregistrée en B sur cet appareil.");
    library.scrollTop = 0;
    right.focus({ preventScroll: true });
  });

  function edit(mode) {
    action = mode;
    modeLayout();
    const current = left.selectedOptions[0]?.text || "";
    const labels = {
      save: ["Enregistrer le projet en cours", "Enregistrer"],
      copy: ["Nom de la copie", "Dupliquer"],
      rename: ["Nouveau nom", "Renommer"],
    };
    $("snapshot-label").textContent = labels[mode][0];
    $("save-copy").textContent = labels[mode][1];
    $("cancel-copy").hidden = mode === "save";
    name.value = mode === "rename" ? current : mode === "copy" ? current.slice(0, 91) + " — Copie" : "";
    left.disabled = mode !== "save";
    $("saved-actions").hidden = mode !== "save";
    $("transfer-actions").hidden = mode !== "save";
    if (mode !== "save") {
      name.focus();
      name.select();
    }
  }
  function refresh(id = left.value, other = right.value, direct = false) {
    const items = store.listProjects();
    left.replaceChildren();
    right.replaceChildren(new Option("Projet en cours", ""));
    $("saved-projects").hidden = !items.length;
    $("open-holdings").hidden = !items.length;
    $("export-copies").hidden = !items.length;
    if (!items.length) {
      clearTrial();
      modeLayout();
      report("Aucune simulation nommée sur cet appareil.");
      $("saved-report").replaceChildren();
      return;
    }
    for (const item of items) left.add(new Option(item.name, item.id));
    if (items.some((item) => item.id === id)) left.value = id;
    for (const item of items) if (item.id !== left.value) right.add(new Option(item.name, item.id));
    if (other !== left.value && items.some((item) => item.id === other)) right.value = other;
    left.dataset.previous = left.value;
    if (direct) switchMode(true);
    else renderComparison();
  }
  function ensureWrite(success) {
    if (!success)
      throw Error(
        "Enregistrement impossible. Vérifiez l’espace disponible ou exportez le projet. Le brouillon est conservé.",
      );
  }
  function save() {
    const label = name.value.trim();
    if (!label) {
      name.focus();
      throw Error("Donnez un nom à la simulation.");
    }
    if (
      store
        .listProjects()
        .some(
          (item) =>
            !(action === "rename" && item.id === left.value) &&
            String(item.name).localeCompare(label, "fr", { sensitivity: "base" }) === 0,
        )
    ) {
      name.focus();
      throw Error("Ce nom existe déjà. Choisissez un autre nom pour conserver les deux versions.");
    }
    const previous = left.value;
    let id = previous,
      other = right.value;
    if (action === "rename") {
      ensureWrite(store.renameProject(previous, label));
    } else {
      if (action === "save" && !app.state.inputs.price)
        throw Error("Renseignez le prix du bien dans Projet avant d’enregistrer une copie.");
      const result =
        action === "copy"
          ? store.duplicateProject(previous, label)
          : store.saveProject(label, app.projectData());
      ensureWrite(result?.persisted);
      id = result.id;
      other = previous;
    }
    edit("save");
    refresh(id, other);
    report("« " + label + " » enregistrée sur cet appareil.");
    left.focus();
  }
  function switchMode(enabled) {
    comparing = enabled;
    // Préférer le brouillon quand il diffère de A. Sinon afficher une autre copie disponible.
    if (enabled && left.value && !right.value && right.options.length > 1) {
      const current = app.projectData().inputs;
      if (!current.price || same(Finance.normalize(snapshot(left.value).inputs), Finance.normalize(current)))
        right.selectedIndex = 1;
    }
    renderComparison();
    library.scrollTop = 0;
    (left.value ? left : name).focus({ preventScroll: true });
  }
  $("open-holdings").onclick = guard(() => {
    const position = library.scrollTop;
    LolaPortfolio.open(snapshot, () => {
      LolaPortfolio.close();
      modeLayout();
      library.scrollTop = position;
      $("open-holdings").focus({ preventScroll: true });
    });
  });
  $("pair-mode").onclick = guard(() => switchMode(!comparing));
  for (const button of document.querySelectorAll(".pair-start")) {
    button.onclick = () => {
      if (!app.applySettings()) return;
      origin = button;
      button.focus({ preventScroll: true });
      guard(() => openLibrary(null, true))();
    };
  }
  function openLibrary(id, direct = false) {
    comparing = direct;
    LolaPortfolio.close();
    closeTransfer(false);
    edit("save");
    activePair = null;
    library.showModal();
    library.scrollTop = 0;
    $("saved-projects").hidden = true;
    if (typeof id === "string") refresh(id, "");
    else refresh(left.value, direct ? "" : right.value, direct);
    if (direct) (left.value ? left : name).focus({ preventScroll: true });
  }
  function compareOffer(id, trigger) {
    if (!store.listProjects().some(item => item.id === id)) {
      $("bid-status").textContent = "Cette copie n’est plus disponible sur cet appareil.";
      return;
    }
    origin = trigger;
    clearMessage();
    openLibrary(id);
    const result = $("saved-report");
    result.tabIndex = -1;
    result.focus({ preventScroll: true });
    result.scrollIntoView({ block: "start", behavior: "instant" });
  }
  function openSaved() {
    const data = snapshot(left.value);
    if (
      !confirm(
        "Ouvrir une copie de « " +
          left.selectedOptions[0].text +
          " » ? Le brouillon en cours sera remplacé. Enregistrez-le d’abord pour le conserver.",
      )
    )
      return;
    app.openProject(data);
    origin = $("open-library");
    library.close();
    $("open-library").focus({ preventScroll: true });
  }
  function remove() {
    if (
      !confirm(
        "Supprimer définitivement « " +
          left.selectedOptions[0].text +
          " » sur cet appareil ? Le brouillon reste intact.",
      )
    )
      return;
    ensureWrite(store.deleteProject(left.value));
    refresh();
    report("Simulation supprimée.");
    (left.value ? left : name).focus();
  }
  // Le transfert reste un aperçu jusqu'à la confirmation. Ne pas importer les
  // préférences ni le brouillon d'un autre navigateur, même depuis une archive v1.
  const transfer = $("transfer");
  let pendingCopies = [], importing = false, revision = 0, remainingSlots = 0;

  function closeTransfer(restoreFocus = true) {
    revision++;
    pendingCopies = [];
    transfer.hidden = true;
    $("library-main").hidden = false;
    $("transfer-list").replaceChildren();
    $("library-title").textContent = "Mes simulations";
    $("transfer-file").value = "";
    if (restoreFocus) {
      clearMessage();
      library.scrollTop = 0;
      $(importing ? "import-copies" : "export-copies").focus({ preventScroll: true });
    }
  }

  function selectedCopies() {
    return [...$("transfer-list").querySelectorAll("input:checked:not(:disabled)")]
      .map(box => pendingCopies[Number(box.value)]);
  }

  function updateSelection() {
    const available = pendingCopies.filter(item => !item.duplicate).length;
    const count = selectedCopies().length;
    const all = $("transfer-all");
    all.checked = count > 0 && count === available;
    all.disabled = !available;
    all.indeterminate = count > 0 && count < available;
    $("transfer-count").textContent = count + " sur " + pendingCopies.length;
    const overLimit = importing && count > remainingSlots;
    const message = $("transfer-capacity");
    message.textContent = "";
    if (importing && !available)
      message.textContent = "Toutes ces simulations sont déjà présentes sur cet appareil.";
    else if (overLimit)
      message.textContent = "Limite de " + store.projectLimit + " simulations. " +
        (remainingSlots ? "Sélectionnez au maximum " + remainingSlots + " copie" + (remainingSlots === 1 ? "." : "s.")
          : "Il ne reste aucune place sur cet appareil.");
    $("transfer-submit").disabled = !count || overLimit;
    $("transfer-submit").textContent = (importing ? "Ajouter" : "Exporter") +
      (count ? " " + count + (count > 1 ? " simulations" : " simulation") : " la sélection");
  }

  function showTransfer(items, fromFile) {
    clearMessage();
    importing = fromFile;
    remainingSlots = fromFile ? Math.max(0, store.projectLimit - store.listProjects().length) : 0;
    pendingCopies = items;
    $("library-title").textContent = importing ? "Ajouter des simulations" : "Exporter des simulations";
    $("transfer-note").textContent = importing
      ? "Seules les copies cochées seront ajoutées. Le brouillon et les simulations de ce navigateur restent intacts."
      : "Le fichier JSON contient les hypothèses et les revenus des copies cochées. Gardez-le privé. Le brouillon en cours est exclu.";
    const list = $("transfer-list");
    list.replaceChildren();
    for (const [index, item] of items.entries()) {
      const label = document.createElement("label");
      const tick = document.createElement("input");
      tick.type = "checkbox";
      tick.value = String(index);
      tick.disabled = item.duplicate === true;
      tick.checked = !tick.disabled;
      const body = document.createElement("span");
      body.textContent = item.name;
      const note = document.createElement("small");
      if (item.duplicate) {
        note.textContent = "Copie identique déjà présente";
      } else if (importing) {
        note.textContent = money(item.data.inputs.price) + " · " + money(item.data.inputs.rent ?? 0) + "/mois HC";
        if (item.name !== item.original) {
          const renamed = document.createElement("small");
          renamed.textContent = "Nom déjà utilisé · copie renommée";
          body.append(renamed);
        }
      } else {
        const date = new Date(item.updatedAt);
        if (Number.isFinite(date.getTime())) note.textContent = "Enregistrée le " + date.toLocaleDateString("fr-FR");
      }
      body.append(note);
      label.append(tick, body);
      list.append(label);
    }
    $("library-main").hidden = true;
    transfer.hidden = false;
    $("transfer-options").disabled = false;
    updateSelection();
    library.scrollTop = 0;
    $("transfer-back").focus({ preventScroll: true });
  }

  function previewImport(content) {
    const items = store.parseTransfer(content);
    for (const item of items) app.prepareProject(item.data);
    showTransfer(store.planImport(items), true);
  }

  // Le menu standard sait orienter un fichier de bibliothèque vers l’aperçu.
  function importCopies(content) {
    if (!app.applySettings()) return;
    origin = $("files").querySelector("summary");
    $("files").open = false;
    openLibrary();
    guard(() => previewImport(content))();
  }

  function transferError(error) {
    $("library-alert").textContent = error.message;
    library.scrollTop = 0;
  }
  $("transfer-back").onclick = () => closeTransfer();
  $("transfer-all").onchange = event => {
    for (const box of $("transfer-list").querySelectorAll("input:not(:disabled)"))
      box.checked = event.target.checked;
    updateSelection();
  };
  $("transfer-list").onchange = updateSelection;
  $("export-copies").onclick = guard(() => showTransfer(store.listProjects(), false));
  $("import-copies").onclick = () => $("transfer-file").click();
  $("transfer-file").onchange = async event => {
    const file = event.target.files[0];
    if (!file) return;
    event.target.value = "";
    const token = ++revision;
    clearMessage();
    try {
      if (file.size > 2 * 1024 * 1024) throw Error("Le fichier dépasse 2 Mo.");
      const content = await file.text();
      if (token === revision && library.open) previewImport(content);
    } catch (error) {
      if (token === revision && library.open) transferError(error);
    }
  };
  $("transfer-submit").onclick = async () => {
    clearMessage();
    const selected = selectedCopies();
    if (!selected.length || (importing && selected.length > remainingSlots)) return;
    const token = ++revision;
    try {
      if (!importing) {
        store.exportLibrary(selected.map(item => item.id));
        closeTransfer();
        report("Export JSON demandé. Gardez ce fichier privé.");
        return;
      }
      $("transfer-options").disabled = true;
      $("transfer-submit").disabled = true;
      // Valider les projections par petits groupes pour laisser le navigateur
      // réagir à une annulation, y compris avec une bibliothèque volumineuse.
      for (const [i, item] of selected.entries()) {
        if (i % 4 === 0) {
          $("transfer-submit").textContent = "Vérification · " + (i + 1) + " / " + selected.length;
          await new Promise(resolve => setTimeout(resolve, 0));
          if (!library.open || token !== revision) return;
        }
        const data = app.prepareProject(item.data);
        try {
          Finance.analyze(data.inputs);
          Finance.projection(data.residence);
        } catch (error) {
          throw Error("« " + item.name + " » · " + error.message + " Aucun ajout effectué.");
        }
      }
      const result = store.addProjects(selected);
      ensureWrite(result.persisted);
      const other = result.ids[1] || left.value;
      closeTransfer(false);
      refresh(result.ids[0], other);
      report(result.count === 1 ? "Une simulation ajoutée." : result.count + " simulations ajoutées.");
      library.scrollTop = 0;
      left.focus({ preventScroll: true });
    } catch (error) {
      if (token === revision && library.open) {
        $("transfer-options").disabled = false;
        updateSelection();
        transferError(error);
      }
    }
  };

  $("snapshot").addEventListener("submit", guard(save));
  left.addEventListener(
    "change",
    guard(() => {
      const previous = left.dataset.previous;
      refresh(left.value, left.value === right.value ? previous : right.value);
    }),
  );
  right.addEventListener("change", guard(renderComparison));
  $("load-saved").onclick = guard(openSaved);
  $("export-saved").onclick = guard(() => {
    store.exportProject(snapshot(left.value), left.selectedOptions[0].text);
    report("Export JSON de A demandé. Conservez ce fichier personnel en lieu sûr.");
  });
  $("delete-saved").onclick = guard(remove);
  $("copy-saved").onclick = guard(() => edit("copy"));
  $("rename-saved").onclick = guard(() => edit("rename"));
  $("cancel-copy").onclick = guard(() => {
    edit("save");
    left.focus();
  });
  $("close-library").onclick = () => library.close();
  window.addEventListener("storage", (e) => {
    if (library.open && (e.key === "lola.web.projects" || e.key === null)) {
      library.close();
      alert("La liste a changé dans un autre onglet. Rouvrez Mes simulations pour l’actualiser.");
    }
  });

  // Liste explicite des données imprimables. Ne jamais copier le DOM de la
  // synthèse, le nom libre, la ville, les ratios bancaires ou le budget du foyer.
  // La projection peut aller au-delà de la détention pour trouver le seuil.
  // Couper chaque série au mois de sortie, y compris les impôts et le prêt.
  function expenseReport(d) {
    const { inputs: p, result: a } = d;
    const months = p.horizon * 12;
    const total = (series, n) => series.slice(0, n).reduce((sum, v) => sum + v, 0);
    const rows = [];
    function line(label, series, level = "") {
      const first = total(series, 12);
      const full = total(series, months);
      rows.push({ label, level, first: first / 12, mean: full / months, full });
    }
    line("Exploitation", a.opex_series, "subtotal");
    for (const [label, series] of Object.entries(a.operating_detail)) line(label, series);
    line("Crédit, assurance comprise", a.service_series, "subtotal");
    line("Capital remboursé", a.principal_series);
    line("Intérêts", a.interest_series);
    line("Assurance emprunteur", a.insurance_series);
    line("Travaux exceptionnels", a.capex_series, "subtotal");
    if (p.afterTax) line("IR et prélèvements sociaux nets", a.taxes, "subtotal");
    const outflows = a.opex_series.slice(0, months).map((value, i) =>
      value + a.service_series[i] + a.capex_series[i] + a.taxes[i]
    );
    line("Sorties de trésorerie", outflows, "total");
    line("Loyers encaissés", a.rent_series, "income");
    line("Cash-flow", a.cf, "total");
    const deficit = a.cf.slice(0, months).map(v => Math.max(0, -v));
    const peak = Math.max(...deficit);
    return {
      rows, months, peak,
      peakMonth: peak > 0 ? deficit.indexOf(peak) + 1 : null,
      average: total(outflows, months) / months,
      averageCash: total(a.cf, months) / months,
    };
  }

  const cents = new Intl.NumberFormat("fr-FR", { style: "currency", currency: "EUR" });
  const precise = (v) => cents.format(Math.abs(v) < 0.005 ? 0 : v);
  function expensePage(d, report, brand, mode, caution) {
    const p = d.inputs, span = years(p.horizon);
    const rows = report.rows.map(({ label, level, first, mean, full }) =>
      `<tr class="${level || "expense-item"}"><th scope="row">${escape(label)}</th>
        <td>${precise(first)}</td><td>${precise(mean)}</td><td>${money(full)}</td></tr>`
    ).join("");
    const peak = report.peakMonth
      ? `Pic de ${precise(report.peak)} au mois ${report.peakMonth}.`
      : "Aucun mois déficitaire.";
    return `<section class="sheet-page expense-page" id="expense-page">
      ${brand}
      <h2>Dépenses mensuelles</h2>
      <p>${escape(mode)} · ${span} de détention · ${report.months} mois</p>
      ${caution}
      <dl class="sheet-totals monthly-totals">
        <div><dt>Sorties / mois · crédit inclus</dt><dd>${precise(report.average)}</dd></div>
        <div><dt>Loyers perçus / mois</dt><dd>${precise(d.result.rent_total / report.months)}</dd></div>
        <div><dt>Cash-flow / mois</dt><dd>${precise(report.averageCash)}</dd></div>
      </dl>
      <h3>Moyennes mensuelles et cumul sur ${span}</h3>
      <label class="expense-period">Période affichée
        <select id="expense-view">
          <option value="first">Par mois · année 1</option>
          <option value="mean" selected>Par mois · sur ${span}</option>
          <option value="full">Cumul sur ${span}</option>
        </select>
      </label>
      <div class="expense-scroll" tabindex="0" role="region" aria-label="Dépenses détaillées">
        <table class="expense-table">
          <thead><tr><th scope="col">Poste</th><th scope="col">An 1<br>par mois</th>
          <th scope="col">Sur ${span}<br>par mois</th><th scope="col">Cumul<br>sur ${span}</th></tr></thead>
          <tbody>${rows}</tbody>
        </table>
      </div>
      <section class="sheet-equation">
        <h3>Effort d’épargne · ${precise(d.result.effort / report.months)} par mois en moyenne</h3>
        <p>${peak} L’effort additionne les déficits mensuels sans les compenser par les excédents. Les travaux ponctuels sont inclus à leur date prévue.</p>
      </section>
      <div class="sheet-terms">
        <p>Les dépenses incluent le capital remboursé, qui réduit la dette. Apport, acquisition et revente sont exclus de ces flux mensuels. La vacance réduit les loyers encaissés.</p>
        <p>${p.afterTax ? "Un impôt locatif négatif correspond à une économie d’impôt." : "Les impôts sur les revenus locatifs sont exclus."} Les paiements sont lissés, les cumuls arrondis à l’euro.</p>
      </div>
    </section>`;
  }

  // Projection mensuelle à la vente, origine et zéro toujours visibles.
  function saleChart(a, p) {
    if (!p.sell) return "<p>Bien conservé · dette résiduelle déduite, hors coûts de cession.</p>";
    const values = a.saleGains.slice(0, p.horizon * 12 + 1);
    const lo = Math.min(0, ...values), hi = Math.max(0, ...values);
    const x = i => 4 + 226 * i / (values.length - 1);
    const y = v => 4 + 42 * (hi - v) / (hi - lo || 1);
    const points = values.map((v, i) => x(i).toFixed(2) + "," + y(v).toFixed(2)).join(" ");
    const dot = a.be !== null && a.be < values.length
      ? `<circle cx="${x(a.be)}" cy="${y(values[a.be])}" r="3.3" fill="#986b2a"/>` : "";
    return `<figure class="mini-sale">
      <svg viewBox="0 0 234 50" role="img" aria-label="Évolution du gain en cas de revente, seuil ${escape(threshold(a))}">
        <path d="M4 ${y(0)} H230" stroke="#71827e" stroke-dasharray="3 3"/>
        <polyline points="${points}" fill="none" stroke="#245345" stroke-width="2"/>
        ${dot}
      </svg>
      <figcaption>Gain à la vente · de 0 à ${years(p.horizon)} · pointillés à 0 €</figcaption>
    </figure>`;
  }

  function sheetHTML(d) {
    const { inputs: p, result: a, flat } = d;
    if (!p.price) throw Error("Renseignez un prix dans Projet avant de générer la fiche.");
    const span = years(p.horizon);
    const mode = p.afterTax ? "Après fiscalité estimée · " + title(p) : "Avant fiscalité du projet";
    const method = p.afterTax
      ? (p.fiscal.household ? "IR différentiel du foyer" : "IR estimé à la tranche marginale") +
        " · barème 2026 sur revenus 2025, droit supposé constant. IFI et situations complexes exclus."
      : "Les impôts sur les loyers et sur la plus-value sont exclus.";
    const exit = p.sell ? "Produit net de cession" : "Valeur nette conservée";
    const operating = a.annual.slice(0, p.horizon).reduce((t, y) => t + y.operating_costs + y.exceptional, 0);
    const flow = a.distributions - a.effort;
    // Les composantes arrondies séparément peuvent s’écarter d’un euro du gain.
    function block(heading, rows) {
      return `<section><h3>${heading}</h3><dl>${rows.map(([label, value]) => `<div><dt>${label}</dt><dd>${escape(value)}</dd></div>`).join("")}</dl></section>`;
    }
    const assumptions = block("01 · Coût et financement", [
      ["Prix du bien", money(a.price)],
      ["Frais d’achat et agence", money(a.notary + a.agency)],
      ["Travaux et mobilier", money(a.works + a.furniture)],
      ["Frais bancaires", money(a.bank)],
      ["Apport personnel", money(a.equity)],
      ["Capital emprunté", money(a.debt)],
      [
        "Prêt · durée et taux hors assurance",
        a.debt ? years(p.years) + " · " + percent(p.rate) : "Sans emprunt",
      ],
      ["Échéance initiale assurée", money(a.payment + a.ins)],
      ["Coût initial total", money(a.total)],
    ]);
    const report = expenseReport(d);
    const operatingRows = block("02 · Vie locative", [
      ["Loyer mensuel hors charges", money(p.rent)],
      ["Vacance par an", number(p.vacancy) + " mois"],
      ["Évolution loyers / charges par an", percent(p.rent_growth) + " / " + percent(p.cost_growth)],
      ["Rentabilité brute sur coût immobilier", percent(a.gross_yield)],
      ["Loyers cumulés", money(a.rent_total)],
      ["Charges et travaux sur la durée", money(operating)],
      ["Intérêts et assurance sur la durée", money(a.interest_paid + a.insurance_paid)],
      ["Pic d’effort mensuel", money(a.worst_effort)],
      ["Sorties / mois sur " + span, precise(report.average)],
    ]);
    const terminal = block("03 · " + (p.sell ? "Revente" : "Conservation") + " à " + span, [
      ["Évolution du prix par an", percent(p.growth)],
      ["Valeur de départ", money(a.market)],
      ["Valeur à terme", money(a.value)],
      ["Capital restant dû", money(a.remaining)],
      ["Frais de vente et indemnités", p.sell ? money(a.sale_fee + a.ira) : "Hors vente"],
      ["Impôt de cession", p.sell ? (p.afterTax ? money(a.saleTax) : "Exclu") : "Hors vente"],
      [exit, money(a.exit)],
    ]);
    const bridge = block("04 · Résultat pour l’investisseur", [
      ["Impôts locatifs cumulés¹", p.afterTax ? money(a.taxTotal - a.saleTax) : "Exclus"],
      ["Fiscalité totale du projet¹", p.afterTax ? money(a.taxTotal) : "Exclue"],
      ["Trésorerie distribuée", money(a.distributions)],
      ["Efforts cumulés hors apport", money(a.effort)],
      ["Flux nets cumulés", signed(flow)],
      ["Gain à prix stable", signed(flat.gain)],
      ["VAN à " + percent(p.required_return) + " par an", signed(a.van)],
    ]);
    const date = new Date().toLocaleDateString("fr-FR");
    const brand = `<div class="sheet-brand"><strong>LOLA</strong><span class="sheet-ref"></span><span>${date} · V10.0.0<span class="sheet-index"></span></span></div>`;
    // N’imprimer que les hypothèses du bien. Un zéro peut être intentionnel.
    const zeros = app.reviewFields(p, a).filter(([key]) => key !== "salary").map(([, label]) => label);
    const caution = zeros.length
      ? `<p class="sheet-caution"><b>Estimation provisoire · À vérifier</b> — ${escape(zeros.join(", "))} à zéro.</p>`
      : "";
    const target = LolaScenarios.assess(d).objective ? "atteint" : "non atteint";
    const spread = Math.abs(a.van) < 0.5 ? "moins de 1 €" : money(Math.abs(a.van));
    const reading = Math.abs(a.van) <= 0.00001 ? "Les flux actualisés couvrent exactement l’apport."
      : (a.van < 0 ? "Il manque " : "La cible est dépassée de ") + spread + " en euros d’aujourd’hui.";
    const crossing = a.be !== null && a.be <= p.horizon * 12 && a.stable !== a.be
      ? (a.stable !== null && a.stable <= p.horizon * 12
        ? " Retour en perte, puis équilibre durable à " + duration(a.stable) + "."
        : " Un retour en perte est simulé après ce seuil.") : "";
    const kpis = [
      ["Enrichissement net", signed(a.gain)],
      ["Cash-flow / mois · an 1", signed(a.cf_month)],
      ["TRI investisseur", irr(a)],
      ["Premier seuil de revente", threshold(a)],
    ];
    return `<section class="sheet-page decision-page">${brand}
      <h2>Investissement locatif à ${span}</h2>
      <p>${escape(mode)} · ${p.sell ? "Revente à terme" : "Conservation du bien"}</p>
      ${caution}
      <dl class="sheet-totals">${kpis.map(([label, value]) => `<div><dt>${label}</dt><dd>${escape(value)}</dd></div>`).join("")}</dl>
      <div class="sheet-verdict">
        <div><b>Objectif de ${percent(p.required_return)} par an ${target}</b>
          <p>${reading}</p>
          <p>${p.growth ? "À prix stable, le résultat serait de " + signed(flat.gain) + "." : "Le prix du bien est supposé stable."}</p>
        </div>
        ${saleChart(a, p)}
      </div>
      <div class="sheet-grid">${assumptions}${operatingRows}${terminal}${bridge}</div>
      <section class="sheet-equation">
        <h3>Calcul de l’enrichissement à ${span}</h3>
        <p>${exit} + flux nets cumulés − apport = enrichissement net</p>
        <strong>${precise(a.exit)} ${flow < 0 ? "−" : "+"} ${precise(Math.abs(flow))} − ${precise(a.equity)} ≈ ${signed(a.gain)}</strong>
      </section>
      <div class="sheet-terms">
        <p>¹ Impôts déjà pris en compte dans les flux ou la cession lorsqu’ils sont simulés. ${method}</p>
        <p>Premier seuil = première revente simulée sans perte nominale.${crossing} ${p.sell ? "" : "La valeur conservée ne déduit ni frais ni fiscalité de cession. "}La VAN actualise les flux au taux cible. ${Number.isFinite(a.irr) ? "Le TRI annualise les flux mensuels investis." : escape(a.irr_status)}</p>
        <p>Simulation indicative. Le gain est arrondi à l’euro après calcul. Ni rendement garanti ni accord de crédit. Budget et revenus personnels omis.</p>
      </div>
    </section>${expensePage(d, report, brand, mode, caution)}`;
  }

  function updateSheetOptions() {
    const page = $("expense-page");
    if (!page) return;
    page.hidden = !$("sheet-detail").checked;
    $("show-expenses").hidden = page.hidden;
    for (const id of ["print-sheet", "sheet-print-end"])
      $(id).textContent = page.hidden ? "Imprimer la page 1" : "Imprimer les 2 pages";
    $("sheet-content").querySelectorAll(".sheet-index").forEach((el, i) => {
      el.textContent = page.hidden ? "" : " · " + (i + 1) + "/2";
    });
    for (const span of $("sheet-content").querySelectorAll(".sheet-ref"))
      span.textContent = $("sheet-reference").value.trim();
  }
  $("sheet-detail").addEventListener("change", updateSheetOptions);
  $("sheet-reference").addEventListener("input", updateSheetOptions);

  function revealExpenses() {
    const second = $("expense-page");
    const dialog = $("sheet");
    second.tabIndex = -1;
    second.focus({ preventScroll: true });
    dialog.scrollTop += second.getBoundingClientRect().top -
      dialog.querySelector(".dialog-header").getBoundingClientRect().bottom;
  }

  function openSheet(showExpenses = false) {
    try {
      $("sheet-content").innerHTML = sheetHTML(app.state.result);
      $("sheet-reference").value = "";
      // Le choix d’une fiche courte ne vaut que pour la fiche ouverte.
      $("sheet-detail").checked = true;
      updateSheetOptions();
      $("sheet").showModal();
      $("sheet").scrollTop = 0;
      if (showExpenses) revealExpenses();
    } catch (e) {
      alert(e.message);
    }
  }

  // Imprimer dans le flux normal du document. La hauteur et le défilement
  // du dialogue ne doivent ni rogner le tableau ni changer sa pagination.
  function clearPrint() {
    $("print-copy").replaceChildren();
    document.documentElement.classList.remove("print-sheet-only", "print-summary-extra");
  }
  function preparePrint() {
    clearPrint();
    const paper = $("print-copy");
    const sheet = $("sheet").open;
    // Ctrl+P pendant un transfert ou une saisie confidentielle ne doit pas
    // imprimer silencieusement le projet visible derrière la fenêtre.
    if (!sheet && document.querySelector("dialog[open]") &&
        !(library.open && $("holdings").hidden && transfer.hidden && activePair)) {
      paper.innerHTML = '<div class="sheet-brand"><strong>LOLA</strong></div>' +
        '<p>Impression suspendue pour préserver vos données. Fermez cette fenêtre et ouvrez la fiche de décision A4 ou la comparaison de deux simulations.</p>';
      document.documentElement.classList.add("print-sheet-only");
      return;
    }
    if (library.open && $("holdings").hidden && transfer.hidden && activePair) {
      const date = new Date().toLocaleDateString("fr-FR");
      paper.innerHTML = `<article class="pair-page"><div class="sheet-brand">
        <strong>LOLA</strong><span>Comparaison de projets · ${date} · V10.0.0</span></div>
        ${comparisonHTML(activePair)}</article>`;
      document.documentElement.classList.add("print-sheet-only");
      return;
    }
    if (sheet) {
      updateSheetOptions();
      for (const section of $("sheet-content").children) {
        if (!section.hidden) paper.append(section.cloneNode(true));
      }
    } else {
      // Ctrl+P et « Imprimer la vue complète » conservent la synthèse
      // affichée et ajoutent son annexe, sans modifier les autres onglets.
      if (app.state.page !== "summary" || !app.state.inputs.price ||
          document.querySelector("dialog[open]")) return;
      const template = document.createElement("template");
      template.innerHTML = sheetHTML(app.state.result);
      paper.append(template.content.querySelector(".expense-page"));
      paper.querySelector(".sheet-index").textContent = " · Annexe";
    }
    paper.querySelectorAll(".expense-period").forEach(el => el.remove());
    paper.querySelectorAll("[id]").forEach(el => el.removeAttribute("id"));
    document.documentElement.classList.add(sheet ? "print-sheet-only" : "print-summary-extra");
  }
  function printDocument() {
    preparePrint();
    window.print();
  }
  window.addEventListener("beforeprint", preparePrint);
  window.addEventListener("afterprint", clearPrint);
  $("show-expenses").onclick = revealExpenses;
  $("close-sheet").onclick = () => $("sheet").close();
  $("print-sheet").onclick = $("sheet-print-end").onclick = printDocument;
  $("sheet-top").onclick = () => {
    $("sheet").scrollTop = 0;
    $("sheet-detail").focus({ preventScroll: true });
  };
  $("open-expenses").onclick = () => {
    if (!app.applySettings()) return;
    origin = $("open-expenses");
    openSheet(true);
  };
  for (const id of ["library", "sheet"])
    $(id).addEventListener("close", () => {
      if ($(id).open) return;
      clearPrint();
      if (id === "library") {
        LolaPortfolio.close();
        closeTransfer(false);
        clearTrial();
      }
      if (id === "sheet") {
        $("sheet-content").replaceChildren();
      }
      if (origin?.getClientRects().length) origin.focus({ preventScroll: true });
    });
  for (const key of ["library", "sheet"]) {
    for (const prefix of ["open", "menu"]) {
      const trigger = $(prefix + "-" + key);
      trigger.onclick = () => {
        if (!app.applySettings()) return;
        origin = prefix === "open" ? trigger : $("files").querySelector("summary");
        $("files").open = false;
        // La boîte de dialogue native restaure l’élément actif. Le bouton du
        // menu vient de disparaître, son résumé est la cible visible.
        origin.focus({ preventScroll: true });
        if (key === "library") guard(openLibrary)();
        else openSheet();
      };
    }
  }
  window.LolaProjects = Object.freeze({ comparisonBreakdown, keyRows, importCopies, compareOffer, compare, comparisonCSV, sheetHTML, expenseReport, precise, printDocument });
});
