/* LOLA V31.0.0 · Simulations locales et fiche A4. Aucun résultat calculé n’est sauvegardé. */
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
  const title = (p) => (p.afterTax ? Fiscality.label(p.fiscal) : "Avant fiscalité");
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

  const budgetFields = ["salary", "living", "other_loans", "initial_liquidity", "minimum_reserve",
      "housing_rent", "housing_charges", "housing_energy", "housing_insurance", "tax_income"];
  function sameBudget(x,y) {
    return budgetFields.every(k => x[k] === y[k]);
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
    const gap = comparable ? second.result.gain - first.result.gain : null;
    // Ces avertissements restent à l’écran. Ils sont exclus des exports PDF et CSV.
    const privateNotes = [];
    if (!sameBudget(x,y))
      privateNotes.push("Ressources ou charges du foyer différentes. Vérifiez les deux budgets.");
    for (const [i, d] of [first, second].entries()) {
      const flags = LolaScenarios.assess(d).notes;
      if (flags.length) privateNotes.push((i ? "B" : "A") + " · " + flags.join(" · "));
    }
    return { first, second, notes, gap, privateNotes };
  }

  // Décomposition du gain, pas une estimation causale. Toute variation est B moins A.
  // L'effort moyen est la somme des seuls déficits, étalée sur la détention.
  function comparisonBreakdown({ first, second, gap }) {
    if (gap == null) return null;
    const [a, b] = [first.result, second.result];
    const flat = second.flat.gain - first.flat.gain;
    const components = [
      ["Valeur nette à la sortie", b.exit - a.exit],
      ["Flux cumulés hors sortie", (b.distributions - b.effort) - (a.distributions - a.effort)],
      ["Apport initial soustrait", a.equity - b.equity],
    ];
    const main = components.reduce((x, y) => Math.abs(x[1]) >= Math.abs(y[1]) ? x : y);
    const reversal = Math.abs(flat) >= 0.5 && Math.abs(gap) >= 0.5 && Math.sign(flat) !== Math.sign(gap);
    const lead = Math.abs(gap) < 0.5 ? "Moins de 0,50 € d’écart entre les gains."
      : (gap > 0 ? "B" : "A") + (first.result.gain < 0 && second.result.gain < 0
        ? " limite la perte de " : " présente un gain supérieur de ") + money(Math.abs(gap)) + ".";
    const detail = reversal ? "À prix stables, l’ordre s’inverse. Vérifiez la revalorisation."
      : Math.abs(main[1]) < 0.5 ? "Comparez les besoins de trésorerie."
      : "Principal écart B − A · " + main[0].toLowerCase() + " (" + signed(main[1]) + ").";
    return { components, flat, reversal, lead, detail };
  }

  function keyRows(pair) {
    const { first, second, gap } = pair;
    const row = (label, unit, get, fmt, delta = signed) => {
      const values = [first, second].map(({ inputs, result }) => get(result, inputs));
      const diff = gap == null || !values.every(Number.isFinite) ? null : values[1] - values[0];
      return { label, unit, values, cells: values.map(v => v == null ? "—" : fmt(v)),
        diff, delta: diff == null ? "—" : delta(diff) };
    };
    const points = v => (v >= 0.005 ? "+" : "") + number(Math.abs(v) < 0.005 ? 0 : v) + " pt";
    const months = v => (v > 0 ? "+" : "") + v + " mois";
    return [
      row("Gain net", "€", a => a.gain, signed),
      row("Effort moyen", "€/mois", (a, p) => a.effort / (p.horizon * 12), money),
      row("Rendement brut sur coût", "%", a => a.gross_yield, percent, points),
      row("TRI investisseur", "%", a => a.irr, percent, points),
      row("Équilibre à la revente", "mois", (a, p) => a.be != null && a.be <= p.horizon * 12 ? a.be : null, duration, months),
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
      '</dl><p class="caption">Écarts B − A avant arrondi. La dernière ligne simule une évolution des prix de 0 % par an pour les deux biens. Elle ne s’ajoute pas aux autres.</p></details>' : "") +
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
      row("Gain net", "€", a => a.gain, signed),
      row("Solde mensuel · an 1", "€/mois", a => a.cf_month, signed),
      row("Équilibre à la revente", "", threshold),
      row("TRI investisseur", "%", a => a.irr ?? "Indéterminé",
        v => typeof v === "number" ? percent(v) : v),
      row("Objectif de rendement", "", (_, p, d) =>
        (LolaScenarios.assess(d).objective ? "Atteint" : "Non atteint") + " · " + percent(p.required_return).replace(" %", "\u00a0%")),
      row("Apport", "€", a => a.equity, money),
      row("Pic d’effort mensuel", "€", a => a.worst_effort, money),
      row("Prix d’achat", "€", a => a.price, money),
      row("Valeur initiale du bien", "€", a => a.market, money),
      row("Coût initial du projet", "€", a => a.total, money),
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
      row(first.inputs.sell && second.inputs.sell ? "Produit net de cession" : "Valeur nette à la sortie", "€", a => a.exit, money),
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
      ...keyRows(pair).map(r => ["Écart B − A · " + r.label, r.unit === "%" ? "points" : r.unit, r.diff, ""]),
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
    const heading = "Gain net à " + years(first.inputs.horizon);
    const table = (list, label) => `<table class="variant-table" aria-label="${label}">
      <thead><tr><th scope="col">${label}</th><th scope="col">A</th><th scope="col">B</th></tr></thead>
      <tbody>${list.map(r => `<tr><th scope="row">${escape(r.label)}</th>${r.cells.map(v => `<td>${escape(v)}</td>`).join("")}</tr>`).join("")}</tbody></table>`;
    const figures = rows[0].cells.map((v, i) => `<p><span><b>${i ? "B" : "A"}</b>${names ? " · " + escape(names[i]) : ""}</span><strong>${v}</strong></p>`).join("");
    const message = '<p class="pair-conclusion">' + escape(comparisonMessage(pair)) + '</p>';
    const warning = notes.filter(n => !n.startsWith("À prix stables")).map(escape).join(" ");
    // Les quatre repères du premier tableau ne sont pas répétés.
    // Conserver toutefois la date de vente hypothétique au-delà de la détention.
    const extra = rows.filter(r => !["Gain net", "TRI investisseur", "Rendement brut sur coût"].includes(r.label) &&
      (r.label !== "Équilibre à la revente" || r.cells.some(c => c.includes("hors détention") || c.includes("Non atteint"))));
    const details = '<details><summary>Hypothèses et résultats détaillés</summary>' +
      table(extra, "Indicateurs") + '<p class="caption">' + scope + '</p></details>';
    const highlights = keyRows(pair);
    const guide = "L’effort moyen répartit les déficits sur toute la détention. Écarts calculés avant arrondi." +
      (highlights.some(r => r.diff == null) ? " Un tiret indique un seuil hors horizon, un TRI indisponible ou un écart non comparable." : "");
    const tableHead = '<thead><tr><th scope="col">Repères</th><th scope="col">A</th><th scope="col">B</th><th scope="col">B − A</th></tr></thead>';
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
  // Comparaison à l'horizon de A. Les noms et alertes de budget ne quittent pas la fenêtre.
  const multi = $("multi-panel");
  let matrix, meetingReport;
  function printMeeting(m) {
    meetingReport=m;
    printDocument();
  }
  window.addEventListener("afterprint",()=>{meetingReport=null;});
  $("meeting19").addEventListener("close",()=>{meetingReport=null;});
  const letters = "ABCD";
  function compareMany(inputs) {
    if (inputs.length < 2 || inputs.length > 4) throw Error("Choisissez deux à quatre projets.");
    const pairs = inputs.slice(1).map((p,i) => {
      try { return compare(inputs[0],p); }
      catch (e) { throw Error("A et " + letters[i+1] + " · " + e.message); }
    });
    const all = [pairs[0].first, ...pairs.map(pair => pair.second)];
    const horizon = all[0].inputs.horizon;
    const columns = all.map((d,i) => {
      const pair = pairs[i-1];
      const issues = LolaScenarios.assess(d).notes;
      const comparable = !pair || pair.gap != null;
      const initial = inputs[i].horizon ?? Finance.defaults().horizon;
      const durationChanged = horizon !== initial;
      const notes = pair ? pair.notes.filter(s=>!s.includes("Le capital non mobilisé")).map(s => s.replace(/\bB\b/g,letters[i])) : [];
      const unchecked = app.reviewFields(d.inputs,d.result).filter(([key]) => key !== "salary");
      const provisional = unchecked.length > 0;
      return { d, issues, comparable, durationChanged, provisional, notes, initial,
        delta: pair && comparable ? pair.gap : null, label: letters[i] };
    });
    const row = (label, unit, get, format = money) => {
      const values = columns.map(c => get(c.d.result, c.d.inputs, c));
      return { label, unit, values, cells: values.map(v => v == null ? "—" : format(v)) };
    };
    const identity = s => s;
    const rows = [
      row("Gain net", "€", a => a.gain, signed),
      row("Écart de gain avec A", "€", (a,p,c) => c.delta, signed),
      row("Solde mensuel · an 1", "€/mois", a => a.cf_month, signed),
      row("Effort moyen / mois", "€/mois", (a,p) => a.effort / (12*p.horizon)),
      row("Apport mobilisé", "€", a => a.equity),
      row("TRI investisseur", "%", a => Number.isFinite(a.irr) ? a.irr : null, percent),
      row("Équilibre à la revente", "mois", (a,p) => a.be != null && a.be <= p.horizon*12 ? a.be : "Non atteint",
        v => typeof v === "number" ? duration(v) : v),
      row("Effort maximal", "€/mois", a => a.worst_effort),
      row("Gain à prix stable", "€", (a,p,c) => c.d.flat.gain, signed),
      row("Effet fiscal total", "€", (a,p) => p.afterTax ? -a.taxTotal : null, signed),
      row("Rendement brut sur coût", "%", a => a.gross_yield, percent),
      row("Rendement cible", "%/an", (a,p) => p.required_return, percent),
      row("Valeur actuelle nette", "€", a => a.van, signed),
      row("Prix d’achat", "€", (a,p) => p.price),
      row("Loyer mensuel HC", "€/mois", (a,p) => p.rent),
      row("Vacance (mois/an)", "mois/an", (a,p) => p.vacancy, number),
      row("Durée du crédit", "ans", (a,p) => a.debt ? p.years : null, years),
      row("Taux du crédit", "%", (a,p) => a.debt ? p.rate : null, percent),
      row("Variation du prix", "%/an", (a,p) => p.growth, percent),
      row("Durée initiale", "ans", (a,p,c) => c.initial, years),
      row("Sortie", "", (a,p) => p.sell ? "Vente" : "Conservation", identity),
      row("Fiscalité", "", (a,p) => title(p), identity),
      row("Comparaison", "", (a,p,c) => c.label === "A" ? "Référence" : c.comparable ? "À durée égale" : "Écart suspendu", identity),
      row("Hypothèses", "", (a,p,c) => c.provisional ? "À compléter" : "Renseignées", identity),
    ];
    const warning = [
      columns.some(c => !c.comparable) ? "Écart suspendu si fiscalité, foyer ou sortie incompatibles." : "",
      columns.some(c => c.durationChanged) ? "Durées recalées sur A, crédits inchangés." : "",
      "L’épargne non mobilisée n’est pas placée. Les montants ne classent pas les projets.",
    ].filter(Boolean).join(" ");
    return { columns, rows, horizon, warning };
  }

  function exportedRows(m) {
    return m.includeBudget ? [...Villa.budgetRows(m),...m.rows] : m.rows;
  }
  function exportNote(m) {
    if(!m.includeBudget)return "Budget exclu. Vérifier la faisabilité séparément.";
    const o=m.options;
    return "Hors réserve · "+money(o.initial)+" puis "+money(o.monthly)+"/mois à "+percent(o.rate)+" net. Patrimoine indisponible si déficit non couvert.";
  }
  function selectionSheet(m){
    if(!m.selection||m.selection.join()===Villa.presets.Essentiel.join())return [];
    const keys=m.selection.filter(k=>m.includeBudget||k<24||k===30);
    if(!keys.length)return [];
    return [{name:"Ma sélection",title:"Indicateurs retenus · "+years(m.horizon),
      note:exportNote(m),headings:["Indicateur","Unité",...m.columns.map(c=>c.label)],
      rows:Villa.metricRows(m,keys).map(r=>[r.label,r.unit,...r.values]),
      widths:[42,14,...m.columns.map(()=>24)]}];
  }
  function exportMatrix(m) {
    LolaWorkbook.download([{
      name: "Arbitrage", title: "LOLA   /   Comparaison sur " + years(m.horizon),
      note: "Écart = projet − A. " + exportNote(m)+" "+m.warning,
      headings: ["Indicateur", "Unité", ...m.columns.map(c=>c.label)],
      rows: exportedRows(m).map(r=>[r.label, r.unit, ...r.values]), widths: [42,14,...m.columns.map(()=>24)],
    },...selectionSheet(m),...Arbitrages.sheets(m)],"Villa-Candia-comparaison");
  }
  // Ne modifier ni les enregistrements ni le régime fiscal pour homogénéiser
  // des hypothèses. Les foyers incompatibles restent signalés par compare().
  function alignInputs(inputs) {
    const a = Finance.normalize(inputs[0]);
    const keys = [...budgetFields, "required_return", "effort_target",
      "max_debt_ratio", "bank_rent_share", "growth", "sell", "savings_rate"];
    const values = Object.fromEntries(keys.map(key => [key, a[key]]));
    return inputs.map((p,i) => i ? { ...p, ...values } : p);
  }

  // Les choix de biens et le budget restent en mémoire dans cet onglet.
  // Seules les références des lignes à afficher persistent localement.
  const layoutKey="candia.comparison.layout.v1";
  let layout={keys:[...Villa.presets.Essentiel],lead:24};
  try {
    const saved=JSON.parse(localStorage.getItem(layoutKey));
    if (Array.isArray(saved?.keys) && saved.keys.length && saved.keys.length<=31 &&
        saved.keys.every(k=>Number.isInteger(k)&&k>=0&&k<=30) &&
        [0,2,4,24,30].includes(saved.lead)) layout={keys:[...new Set(saved.keys)],lead:saved.lead};
  } catch { /* Stockage privé désactivé. */ }
  let session, filterGroup="", startWith=null, showTools, openedFromLibrary=false;
  function openComparator(){
    app.showPage("compare");
  }
  function comparisonDocuments(){
    if(!showTools || !matrix){
      if($("compare-library"))$("compare-library").click();
      else if($("multi-note"))$("multi-note").scrollIntoView({block:"center"});
      else return false;
      return true;
    }
    showTools();
    return true;
  }
  function navigate(page){
    if(page!=="compare"){
      session?.collapse();
      $("vc-docs").removeAttribute("aria-expanded");
      $("vc-docs").setAttribute("aria-haspopup","dialog");
      return;
    }
    const saved=store.listProjects({summary:true});
    if(filterGroup && !saved.some(i=>i.dossier?.folder===filterGroup))filterGroup="";
    const items=saved.filter(i=>!filterGroup||i.dossier?.folder===filterGroup);
    if(app.state.inputs.price && (!filterGroup || app.state.dossier?.folder===filterGroup))
      items.push({id:"",name:"Projet en cours"});
    const signature=JSON.stringify(items);
    if(session && session.signature===signature && startWith===null) {
      session.resume();
      return;
    }
    const previous=session?.snapshot();
    session?.dispose();
    session=null;
    showTools=null;
    matrix=null;
    multi.replaceChildren();
    multi.onkeydown=null;
    multi.classList.remove("without-picture");
    if(items.length<2){
      multi.innerHTML=`<h1 id="compare-title">Comparateur</h1>
        <div class="compare-empty">
        <h2>${items.length?"Ajoutez un second projet":"Choisissez deux projets"}</h2>
        <p>Deux à quatre simulations · même durée et même budget</p>
        <button type="button" id="compare-library">Mes simulations</button>
        <button type="button" id="compare-create">${app.state.inputs.price?"Modifier le projet":"Créer un projet"}</button></div>`;
      $("compare-library").onclick=()=>{$("open-library").click();};
      $("compare-create").onclick=()=>app.showPage("project");
      return;
    }
    const wanted=startWith??previous?.ids[0];
    const chosen=items.find(i=>i.id===wanted)||(left.value&&items.find(i=>i.id===left.value))||items[0];
    const restore=startWith===null ? previous : null;
    startWith=null;
    try {
      openMatrix(items,chosen,restore,signature);
    } catch (e) {
      multi.innerHTML='<h1 id="compare-title">Comparateur</h1><p role="alert"></p>';
      multi.querySelector("p").textContent=e.message;
    }
  }
  function openMatrix(items,chosen,restore,signature) {
    multi.innerHTML=`<div class="vc-desk">
      <section id="tools19" hidden aria-label="Documents">
        <b id="vc-scope"></b>
        <div class="doc-buttons">
          <button id="multi-meeting" type="button">Présenter</button>
          <button id="multi-print" type="button">PDF · 2 pages</button>
          <button id="multi-xlsx" type="button">Excel</button>
        </div>
        <span>Exports anonymes · hors revenus</span>
        <label class="vc-consent"><input type="checkbox" id="vc-export-budget">Inclure budget et sensibilité</label>
        <label id="focus-label" hidden>Graphique PDF<select id="focus19"></select></label>
      </section>
      <div class="vc-caption"><h1 id="compare-title">Comparateur</h1>
        <button type="button" id="vc-settings" aria-expanded="false" aria-controls="vc-budget" aria-label="Personnaliser">
          <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" aria-hidden="true"><path d="M2 6h12m4 0h4M2 12h4m4 0h12M2 18h10m4 0h6"/><circle cx="16" cy="6" r="2"/><circle cx="8" cy="12" r="2"/><circle cx="14" cy="18" r="2"/></svg><span>Personnaliser</span>
        </button>
      </div>
      ${Villa.compareControls(Finance.normalize(snapshot(chosen.id).inputs))}
      <div id="multi-note" role="status"></div><div id="multi-results"></div>
    </div>`;
    const ref=$("multi-reference");
    let viewIndex=restore?.view??0, section=restore?.section||"multi-options";
    const compact=matchMedia("(max-width:740px)");
    let repaint;
    const resize=()=>{ if (matrix && app.state.page==="compare") repaint?.(); };
    compact.addEventListener("change",resize);
    function pickPane(id){
      section=id;
      for(const btn of multi.querySelectorAll(".compose-tabs button")){
        const target=btn.getAttribute("aria-controls");
        btn.setAttribute("aria-pressed",String(id===target));
        $(target).hidden=id!==target;
      }
    }
    for (const btn of multi.querySelectorAll(".compose-tabs button"))
      btn.onclick=()=>pickPane(btn.getAttribute("aria-controls"));
    function openPanel(id,open){
      for(const [key,panel] of [["vc-settings","vc-budget"],["vc-docs","tools19"]]){
        const show=key===id && open;
        $(key).setAttribute("aria-expanded",String(show));
        $(panel).hidden=!show;
      }
      if(open && id==="vc-settings"){
        pickPane($("vc-public").checked?"edit-budget":section);
        window.scrollTo({top:0,behavior:"instant"});
      }
    }
    function closeSettings(){
      openPanel("",false);
      $("vc-settings").focus({preventScroll:true});
      window.scrollTo({top:0,behavior:"instant"});
    }
    $("vc-settings").onclick=()=>openPanel("vc-settings",$("vc-budget").hidden);
    showTools=()=>{
      const opening=$("tools19").hidden;
      openPanel("vc-docs",opening);
      if(opening){
        window.scrollTo({top:0,behavior:"instant"});
        $("multi-meeting").focus({preventScroll:true});
      }
    };
    $("vc-done").onclick=closeSettings;
    multi.onkeydown=e=>{
      if(e.key==="Escape" && (!$("vc-budget").hidden||!$("tools19").hidden)){
        const docs=!$("tools19").hidden;
        closeSettings();
        if(docs)$("vc-docs").focus({preventScroll:true});
        e.preventDefault();
      }
    };
    function syncLayout(){
      $("metric-lead").value=String(layout.lead);
      $("metric-preset").value=Object.keys(Villa.presets).find(k=>Villa.presets[k].join()===layout.keys.join())||"Personnalisé";
      for(const box of multi.querySelectorAll("[data-metric]")){
        box.checked=layout.keys.includes(Number(box.dataset.metric));
        box.disabled=box.checked && layout.keys.length===1;
      }
      $("metric-count").textContent=layout.keys.length+(layout.keys.length===1?" indicateur":" indicateurs");
    }
    $("metric-editor").onchange=e=>{
      e.stopPropagation();
      const el=e.target;
      if(el.id==="metric-preset"){
        layout.keys=[...Villa.presets[el.value]];
        layout.lead=({Trésorerie:2,Rendement:0})[el.value]??24;
      } else if(el.id==="metric-lead")layout.lead=Number(el.value);
      else if(el.hasAttribute("data-metric")){
        const k=Number(el.dataset.metric);
        layout.keys=el.checked?[...layout.keys,k]:layout.keys.filter(x=>x!==k);
      }
      syncLayout();
      try { localStorage.setItem(layoutKey,JSON.stringify(layout)); } catch {}
      viewIndex=0;
      if(matrix){
        matrix.selection=layout.keys;
        matrix.lead=layout.lead;
        repaint();
      }
    };

    function showView(idx) {
      viewIndex=idx;
      for(const el of multi.querySelectorAll("[data-view-index]"))
        el.setAttribute("aria-pressed",String(Number(el.dataset.viewIndex)===idx));
      $("vc-short").hidden=idx!==0;
      $("vc-long").hidden=idx===0;
      for(const el of multi.querySelectorAll(".vc-analysis,.col-ref"))el.hidden=idx===0;
      $("vc-matrix").scrollTop=0;
    }
    // Changer un en-tête échange les colonnes si le bien est déjà sélectionné.
    // Les identifiants restent locaux, aucun projet enregistré n’est modifié.
    function bindColumns(active) {
      const anonymous=$("vc-public").checked;
      for(const select of multi.querySelectorAll("select[data-col]")){
        const idx=Number(select.dataset.col);
        if(anonymous) { select.hidden=true; continue; }
        for(const item of items){
          select.add(new Option(item.name,item.id));
        }
        select.value=active[idx];
        select.onchange=()=>{
          const next=[...active], other=next.indexOf(select.value);
          if(other>=0)next[other]=next[idx];
          next[idx]=select.value;
          ref.value=next[0];
          previous=ref.value;
          selected.clear();
          next.slice(1).forEach(id=>selected.add(id));
          $("vc-origin").textContent="Budget et durée conservés.";
          choices();
          (multi.querySelector(`[data-col="${idx}"]`)||$("vc-settings")).focus({preventScroll:true});
        };
      }
    }

    for (const item of items) ref.add(new Option(item.name,item.id));
    ref.value = chosen.id;
    const selected = new Set(items.filter(x=>x.id !== chosen.id).slice(0,3).map(x=>x.id));
    // Ne pas compter le brouillon deux fois s'il reproduit une copie déjà sélectionnée.
    if (selected.size > 1 && selected.has("")) {
      try {
        const draft = Finance.normalize(snapshot("").inputs);
        if (items.some(x => x.id && (selected.has(x.id) || x.id === chosen.id) &&
            same(Finance.normalize(snapshot(x.id).inputs), draft))) selected.delete("");
      } catch {
        // Une copie invalide reste désélectionnable. update() donne le motif du refus.
      }
    }
    const fields=["vc-years","vc-capital","vc-month","vc-rate","vc-tax","align-matrix","vc-compact","vc-public","vc-diff"];
    if(restore){
      const ids=restore.ids.filter(id=>id!==ref.value && items.some(i=>i.id===id));
      if(ids.length){
        selected.clear();
        ids.forEach(id=>selected.add(id));
      }
      for(const key of fields){
        const el=$(key);
        if(el.type==="checkbox")el.checked=restore.fields[key];
        else el.value=restore.fields[key];
      }
      multi.classList.toggle("without-picture",$("vc-compact").checked);
    }
    const list = $("multi-list");
    let pending;
    function update() {
      clearTimeout(pending);
      matrix = null;
      const host = $("multi-results");
      host.replaceChildren();
      for (const input of list.querySelectorAll("input")) input.disabled = !input.checked && selected.size >= 3;
      const active = [ref.value, ...selected];
      const names = active.map(id=>items.find(x=>x.id===id).name);
      multi.querySelector('[aria-controls="multi-options"]').disabled=$("vc-public").checked;
      if($("vc-public").checked && section==="multi-options")pickPane("edit-budget");
      $("vc-export-budget").checked=false;
      $("focus-label").hidden=true;
      try {
        if(active.length<2)throw Error("Sélectionnez une alternative.");
        const copies = active.map(id => snapshot(id));
        const originals = copies.map(item=>item.inputs);
        const suspended = copies.flatMap((item,i)=>item.taxNotice?[letters[i]]:[]);
        const aligned = $("align-matrix").checked;
        const options=Villa.readBudget();
        const adjusted=(aligned ? alignInputs(originals) : originals).map((p,i)=>{
          if(options.tax==="after" && !p.fiscal?.regime)
            throw Error(letters[i]+" · Configurez la fiscalité avant cette comparaison.");
          return {...p,horizon:options.years,afterTax:options.tax==="keep"?p.afterTax:options.tax==="after"};
        });
        matrix=compareMany(adjusted);
        matrix.options=options;
        for(const c of matrix.columns) {
          const d=c.d;
          if(app.reviewFields(d.inputs,d.result).some(([key])=>key==="salary"))
            c.issues=[...c.issues,"Revenus du foyer à renseigner pour vérifier le financement."];
        }
        matrix.budget=Villa.forecast(matrix,options);
        matrix.columns.forEach((c,i)=>{
          c.initial=originals[i].horizon;
          c.durationChanged=c.initial!==options.years;
        });
        const durationRow=matrix.rows.find(r=>r.label==="Durée initiale");
        durationRow.values=originals.map(p=>p.horizon);
        durationRow.cells=durationRow.values.map(years);
        matrix.warning=(suspended.length?"Calcul fiscal suspendu pour "+suspended.join(", ")+". ":"")+
          "Apports et crédits propres à chaque projet. "+(matrix.budget.valid?"":"Écarts suspendus. ")+
          (matrix.columns.some(c=>c.durationChanged)?"Horizons recalés sur la durée commune. ":"")+
          (matrix.columns.slice(1).some(c=>!sameBudget(matrix.columns[0].d.inputs,c.d.inputs))?"Budgets d’origine différents. ":"");
        if (aligned) matrix.warning = "Budget, critères bancaires, effort cible, rendement cible, croissance et sortie alignés sur A. " + matrix.warning;
        const m = matrix;
        $("multi-note").textContent = "";
        // Seule la vue change au redimensionnement. Documents et calculs
        // portent sur la sélection complète, indiquée dans Documents.
        m.sensitivities=Arbitrages.analyze(m);
        m.selection=layout.keys;
        m.lead=layout.lead;
        if(!$("metric-preset")){
          $("metric-editor").innerHTML=Villa.metricEditor(m,layout.keys);
          syncLayout();
        }
        repaint=()=>{
          let shown=m;
          if(compact.matches && active.length>2){
            const columns=m.columns.slice(0,2);
            const rows=m.rows.map(r=>({...r,values:r.values.slice(0,2),cells:r.cells.slice(0,2)}));
            shown={...m,columns,rows,budget:Villa.forecast({columns},options),
              sensitivities:m.sensitivities.slice(0,1),warning:"Vue A et B · exports sur "+active.length+" projets."};
          }
          host.innerHTML=Villa.comparison(shown,names.slice(0,shown.columns.length));
          for (const btn of host.querySelectorAll("[data-view-index]"))
            btn.onclick = () => showView(Number(btn.dataset.viewIndex));
          bindColumns(active);
          showView(viewIndex);
          // Conserver les taux à deux décimales pour distinguer des variantes proches.
        };
        repaint();
        const privacy=$("vc-public").checked;

        $("vc-scope").textContent="Tous les projets · "+active.length;
        $("vc-export-budget").closest("label").hidden=privacy;
        $("focus19").replaceChildren();
        for(const c of m.columns.slice(1))$("focus19").add(new Option(c.label+" face à A",String(m.columns.indexOf(c))));
        $("vc-export-budget").onchange=()=>{
          m.includeBudget=!privacy && $("vc-export-budget").checked;
          $("focus-label").hidden=!m.includeBudget||!m.budget.valid||active.length<3;
        };
        $("multi-xlsx").onclick = guard(()=>exportMatrix(m));
        $("multi-print").onclick = printDocument;
        $("multi-meeting").onclick=guard(()=>VillaMeeting.start(
          copies.map((c,i)=>({...c,inputs:adjusted[i]})),{budget:options,
            onSave:()=>{catalogue=store.listProjects({summary:true});}
          }));
        if($("focus19")) $("focus19").onchange=e=>m.focusIndex=Number(e.target.value);
      } catch (e) {
        matrix = null;

        $("multi-note").textContent = e.message;
        if(!$("metric-preset"))$("metric-editor").textContent="Choisissez deux projets valides.";
      }
    }
    function choices() {
      list.replaceChildren();
      for (const item of items) {
        if (item.id===ref.value) continue;
        const label = document.createElement("label"), box = document.createElement("input");
        box.type = "checkbox";
        box.checked = selected.has(item.id);
        box.onchange = () => {
          if (box.checked) selected.add(item.id);
          else selected.delete(item.id);
          update();
        };
        label.append(box,document.createTextNode(item.name));
        list.append(label);
      }
      update();
    }

    $("vc-budget").oninput = e => {
      if(e.target.type!=="number")return;
      clearTimeout(pending);
      matrix=null;

      $("multi-results").replaceChildren();
      $("multi-note").textContent="Actualisation…";
      pending=setTimeout(()=>{if(list.isConnected)update();},230);
    };
    $("vc-budget").onchange = e => {
      if(e.target.id==="vc-compact"){
        multi.classList.toggle("without-picture",e.target.checked);
        return;
      }
      if(e.target.closest("#multi-options"))return;
      clearTimeout(pending);
      $("vc-origin").textContent="Réglages propres à la comparaison.";

      update();
    };
    let previous = ref.value;
    ref.onchange = () => {
      if (selected.delete(ref.value)) selected.add(previous);
      previous = ref.value;
      $("vc-origin").textContent="Budget et durée conservés.";
      choices();
    };
    let draft=app.state.result;
    session={
      signature,
      resume(){
        $("vc-docs").removeAttribute("aria-haspopup");
        $("vc-docs").setAttribute("aria-expanded",String(!$("tools19").hidden));
        if(draft!==app.state.result){
          draft=app.state.result;
          update();
        } else resize();
      },
      collapse(){openPanel("",false);},
      snapshot(){
        return {ids:[ref.value,...selected],section,view:viewIndex,
          fields:Object.fromEntries(fields.map(key=>[key,$(key).type==="checkbox"?$(key).checked:$(key).value]))};
      },
      dispose(){clearTimeout(pending);compact.removeEventListener("change",resize);}
    };
    pickPane($("vc-public").checked?"edit-budget":section);
    $("vc-docs").removeAttribute("aria-haspopup");
    $("vc-docs").setAttribute("aria-expanded","false");
    choices();
  }
  $("multi-mode").onclick=()=>{
    filterGroup=$("case-filter").value;
    startWith=left.value||null;
    openedFromLibrary=true;
    document.body.classList.remove("from-house");
    library.close();
    openComparator();
  };
  $("case-filter").onchange=renderShelf;
  $("case-move").onclick=guard(()=>{
    const id=left.value, item=catalogue.find(x=>x.id===id);
    const value=prompt("Nom du dossier (vide pour retirer du dossier)",item.dossier?.folder||"");
    if(value===null)return;
    const data=store.loadProject(id);
    const dossier={...(Villa.record(item.dossier)||Villa.nextRecord("",item.name,catalogue)),folder:value.trim().slice(0,58)};
    ensureWrite(store.saveProject(item.name,{...data,dossier},id)?.persisted);
    $("case-filter").value="";
    refresh(id);
    report("Classement enregistré. Les hypothèses restent inchangées.");
  });
  $("case-present").onclick=guard(()=>{
    const id=left.value;
    VillaMeeting.start([snapshot(id)],{onSave:()=>refresh(id)});
  });
  $("case-docs").onclick=guard(()=>VillaDocs.open(snapshot(left.value)));
  if(new URLSearchParams(location.search).get("ouvrir")==="comparer")
    window.addEventListener("load",()=>{history.replaceState(null,"",location.pathname);openComparator();});

  const editor = $("pair-edit"), trialForm = $("pair-trial");
  const trialKeys = ["rent", "vacancy", "rate", "growth"];
  // L’étagère et le comparateur utilisent les mêmes identifiants. Le choix
  // d’une ligne ne charge jamais la simulation dans le brouillon.
  const shelf = $("shelf-list"), filter = $("shelf-filter"), actions = $("saved-actions");
  let catalogue = [];
  const fold = value => value.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
  const dateFormat = new Intl.DateTimeFormat("fr-FR", { day: "numeric", month: "short", year: "numeric" });

  function resetActions() {
    actions.hidden = true;
    $("saved-projects").before(actions);
    for (const toggle of shelf.querySelectorAll("[aria-expanded=true]"))
      toggle.setAttribute("aria-expanded", "false");
  }
  function focusSelection() {
    const row = [...shelf.children].find(el => el.dataset.id === left.value);
    const target = comparing && left.value ? left : row?.querySelector("button") || (app.state.inputs.price ? name : $("import-copies"));
    target.focus({preventScroll:true});
  }
  let masked = false;
  try { masked = localStorage.getItem("candia.mask") === "yes"; } catch {}
  $("amounts").onclick = () => {
    masked = !masked;
    try { localStorage.setItem("candia.mask", masked ? "yes" : "no"); } catch {}
    renderShelf();
  };
  function renderShelf() {
    $("amounts").setAttribute("aria-pressed", String(masked));
    $("amounts").textContent = masked ? "Afficher les montants" : "Masquer les montants";
    $("amounts").hidden = !catalogue.length;
    resetActions();
    shelf.replaceChildren();
    const query = fold(filter.value.trim());
    const folder=$("case-filter").value;
    const matches = catalogue.filter(item => (!folder || item.dossier?.folder===folder) &&
      fold([item.name,item.city,item.dossier?.series,item.dossier?.folder,item.dossier?.ref].join(" ")).includes(query));
    $("shelf-total").textContent = String(catalogue.length);
    filter.hidden = !catalogue.length;
    $("start-empty").hidden = catalogue.length > 0 || !!app.state.inputs.price;
    $("shelf-empty").textContent = matches.length ? "" : catalogue.length ?
      "Aucun résultat. Essayez un autre nom ou une autre ville." :
      app.state.inputs.price ? "Enregistrez le projet en cours pour le retrouver ici." :
        "Aucun projet enregistré. Saisissez un prix dans Projet ou importez une simulation.";
    for (const item of matches) {
      const row = document.createElement("div");
      row.className = "shelf-row";
      row.dataset.id = item.id;
      const date = new Date(item.updatedAt);
      const info = ["LOLA",item.dossier?.folder,item.dossier?.series,Villa.code(Villa.record(item.dossier)),item.city, !masked && item.price && money(item.price), Number.isFinite(date.getTime()) && dateFormat.format(date)];
      const open = document.createElement("button"), more = document.createElement("button");
      open.type = more.type = "button";
      open.className = "shelf-open";
      open.innerHTML = '<span><strong></strong><small></small></span><b>Ouvrir →</b>';
      open.querySelector("strong").textContent = item.name;
      open.querySelector("small").textContent = info.filter(Boolean).join(" · ");
      more.textContent = "•••";
      more.setAttribute("aria-label", "Gérer " + item.name);
      more.setAttribute("aria-expanded", "false");
      more.setAttribute("aria-controls", "saved-actions");
      more.title = "Dupliquer, renommer, exporter ou supprimer";
      const select = () => {
        if (right.value === item.id) right.value = "";
        left.value = item.id;
      };
      open.onclick = guard(() => { resetActions(); select(); openSaved(); });
      more.onclick = guard(() => {
        const expanded = !actions.hidden && actions.parentElement === row;
        resetActions();
        if (expanded) return;
        select();
        row.append(actions);
        actions.hidden = false;
        more.setAttribute("aria-expanded", "true");
        actions.scrollIntoView({block:"nearest"});
      });
      row.append(open, more);
      shelf.append(row);
    }
  }
  function leaveHouse() {
    document.body.classList.remove("from-house");
  }
  $("resume-draft").onclick = () => {
    leaveHouse();
    library.close();
    app.showPage("project");
  };
  $("start-empty").onclick = () => {
    leaveHouse();
    library.close();
    app.showPage("project");
    $("entry-open").click();
  };
  filter.addEventListener("input", renderShelf);
  shelf.addEventListener("keydown", event => {
    if (event.key !== "Escape" || actions.hidden) return;
    event.preventDefault();
    actions.parentElement.querySelector("[aria-expanded]").focus();
    resetActions();
  });

  function modeLayout() {
    const hasA = Boolean(left.value);
    $("draft-info").hidden = comparing || action !== "save" || !app.state.inputs.price;
    $("draft-text").textContent = $("settings-save-status").dataset.status === "error"
      ? "Sauvegarde automatique indisponible. Exportez votre projet."
      : "La saisie courante évolue avec vos modifications. Nommez une copie pour figer cette version.";
    library.classList.toggle("comparing", comparing && hasA);
    $("shelf").hidden = comparing || action !== "save";
    $("saved-projects").hidden = !comparing || !hasA;
    $("snapshot").hidden = action === "save" && (!app.state.inputs.price || (comparing && hasA));
    $("pair-mode").hidden = !comparing && !hasA;
    $("library-title").textContent = comparing ? "Comparer" : "Mes simulations";
    $("pair-mode").textContent = comparing ? "← Mes simulations" : "Comparer deux variantes";
    $("pair-start-guide").hidden = !comparing || hasA || !app.state.inputs.price;
    $("open-holdings").disabled = action !== "save";
    $("library-switch").hidden = action !== "save";
    $("multi-mode").hidden = catalogue.length+(app.state.inputs.price?1:0)<2;
    $("multi-mode").disabled = action !== "save";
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
    if (!left.value || !comparing) return;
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
    const currentRecord=mode==="save" ? app.state.dossier : Villa.record(catalogue.find(x=>x.id===left.value)?.dossier);
    $("case-create").hidden=mode==="rename";
    $("case-name").value=currentRecord?.folder || "";
    $("case-series").value=currentRecord?.series || "";
    modeLayout();
    const current = left.selectedOptions[0]?.text || "";
    const labels = {
      save: ["Nommer une copie du brouillon", "Enregistrer"],
      copy: ["Nom de la copie", "Dupliquer"],
      rename: ["Nouveau nom", "Renommer"],
    };
    $("snapshot-label").textContent = labels[mode][0];
    $("save-copy").textContent = labels[mode][1];
    $("cancel-copy").hidden = mode === "save";
    name.value = mode === "rename" ? current : mode === "copy" ? current.slice(0, 91) + " — Copie" : "";
    left.disabled = mode !== "save";
    resetActions();
    $("transfer-actions").hidden = mode !== "save";
    if (mode !== "save") {
      library.scrollTop = 0;
      name.focus();
      name.select();
    }
  }
  function refresh(id = left.value, other = right.value, direct = false) {
    const items = store.listProjects({ summary: true });
    catalogue = items;
    const options=$("case-filter"), prev=options.value;
    const folders=[...new Set(items.map(x=>Villa.record(x.dossier)?.folder).filter(Boolean))].sort();
    options.replaceChildren(new Option("Tous les dossiers",""));
    $("case-names").replaceChildren();
    for(const f of folders) {
      options.add(new Option(f,f));
      $("case-names").append(new Option(f,f));
    }
    options.value=folders.includes(prev)?prev:"";
    options.hidden=!folders.length;
    filter.value = "";
    renderShelf();
    left.replaceChildren();
    right.replaceChildren(new Option("Projet en cours", ""));
    $("open-holdings").hidden = !items.length;
    $("export-copies").hidden = !items.length;
    if (!items.length) {
      clearTrial();
      modeLayout();
      if (comparing && !app.state.inputs.price) report("Saisissez un prix ou importez une simulation dans Mes simulations.");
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
      const original=action==="copy" ? store.loadProject(previous) : app.projectData();
      if(!original) throw Error("Projet introuvable.");
      const dossier=Villa.nextRecord($("case-name").value.trim(),$("case-series").value.trim()||label,catalogue);
      const result=store.saveProject(label,{...original,dossier});
      if(result?.persisted && action==="save") {
        app.state.dossier=dossier;
        app.persist();
        Villa.context(app.state);
      }
      $("case-filter").value="";
      ensureWrite(result?.persisted);
      id = result.id;
      other = previous;
    }
    edit("save");
    refresh(id, other);
    library.scrollTop = 0;
    report("« " + label + " » enregistrée sur cet appareil.");
    focusSelection();
  }
  function switchMode(enabled) {
    resetActions();
    comparing = enabled;
    if (enabled) {
      // La référence peut venir de la liste, sans passer par le sélecteur A.
      const alternativeId = right.value;
      right.replaceChildren(new Option("Projet en cours", ""));
      for (const item of catalogue) if (item.id !== left.value) right.add(new Option(item.name, item.id));
      left.dataset.previous = left.value;
      if (alternativeId && alternativeId !== left.value) right.value = alternativeId;
    }
    // Préférer le brouillon quand il diffère de A. Sinon afficher une autre copie disponible.
    if (enabled && left.value && !right.value && right.options.length > 1) {
      const current = app.projectData().inputs;
      if (!current.price || same(Finance.normalize(snapshot(left.value).inputs), Finance.normalize(current)))
        right.selectedIndex = 1;
    }
    renderComparison();
    library.scrollTop = 0;
    (enabled && left.value ? left : $("pair-mode").hidden ? $("import-copies") : $("pair-mode")).focus({ preventScroll: true });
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
      origin = button.closest("#files") ? $("files").querySelector("summary") : button;
      $("files").open = false;
      origin.focus({ preventScroll: true });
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
    if (direct) (left.value ? left : app.state.inputs.price ? name : $("pair-mode")).focus({ preventScroll: true });
  }
  function compareOffer(id, trigger) {
    if (!store.listProjects().some(item => item.id === id)) {
      $("bid-status").textContent = "Cette copie n’est plus disponible sur cet appareil.";
      return;
    }
    origin = trigger;
    clearMessage();
    openLibrary(id, true);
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
    leaveHouse();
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
    focusSelection();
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
      focusSelection();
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
  $("export-saved").onclick = guard(() => {
    store.exportProject(snapshot(left.value), left.selectedOptions[0].text);
    report("Export JSON demandé. Conservez ce fichier personnel en lieu sûr.");
  });
  $("delete-saved").onclick = guard(remove);
  $("copy-saved").onclick = guard(() => edit("copy"));
  $("rename-saved").onclick = guard(() => edit("rename"));
  $("cancel-copy").onclick = guard(() => {
    edit("save");
    focusSelection();
  });
  $("close-library").onclick = () => library.close();
  window.addEventListener("storage", (e) => {
    if(!library.open && app.state.page==="compare" && (e.key==="lola.web.projects" || e.key===null))
      navigate("compare");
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
      // Un crédit fiscal puis une imposition peuvent se compenser sur la durée.
      // Ne masquer qu’un poste sans aucun mouvement durant la détention.
      const active = series.slice(0, months).some(v => Math.abs(v) > 1e-8);
      rows.push({ label, level, first: first / 12, mean: full / months, full, active });
    }
    line("Exploitation", a.opex_series, "subtotal");
    for (const [label, series] of Object.entries(a.operating_detail)) line(label, series);
    line("Crédit, assurance comprise", a.service_series, "subtotal");
    line("Capital remboursé", a.principal_series);
    line("Intérêts", a.interest_series);
    line("Assurance emprunteur", a.insurance_series);
    line("Travaux exceptionnels", a.capex_series, "subtotal");
    if (p.afterTax) {
      line("IR et prélèvements sociaux nets", a.taxes, "subtotal");
      for (const [label,key] of [["Variation d’impôt sur le revenu","ir"],["Prélèvements sociaux","ps"]])
        line(label, a.taxes.map((_,i) => a.ledger.rows[Math.floor(i/12)][key]/12));
    }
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
  const precise = v => {
    if (!Number.isFinite(v)) return "—";
    const rounded = Math.round(Math.abs(v) * 100);
    return rounded % 100 ? cents.format(v) : money(rounded ? v : 0);
  };
  function expensePage(d, report, brand, mode, caution) {
    const p = d.inputs, span = years(p.horizon);
    const visible = report.rows.filter(row => row.active || ["income", "total"].includes(row.level));
    const rows = visible.map(({ label, level, first, mean, full }) =>
      `<tr class="${level || "expense-item"}"><th scope="row">${escape(label)}</th>
        <td>${money(first)}</td><td>${money(mean)}</td><td>${money(full)}</td></tr>`
    ).join("");
    const peak = report.peakMonth
      ? `Pic de ${money(report.peak)} au mois ${report.peakMonth}.`
      : "Aucun mois déficitaire.";
    return `<section class="sheet-page expense-page" id="expense-page">
      ${brand}
      <h2>Dépenses mensuelles</h2>
      <p>${escape(mode)} · ${span} de détention · ${report.months} mois</p>
      ${caution}
      <dl class="sheet-totals monthly-totals">
        <div><dt>Loyers encaissés / mois</dt><dd>${money(d.result.rent_total / report.months)}</dd></div>
        <div><dt>Sorties nettes / mois</dt><dd>${money(report.average)}</dd></div>
        <div><dt>Solde mensuel moyen</dt><dd>${money(report.averageCash)}</dd></div>
      </dl>
      <h3>Détail des flux sur ${span}</h3>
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
        <h3>${report.peakMonth ? "Effort moyen à financer · " + money(d.result.effort / report.months) + " par mois" : "Les loyers couvrent les dépenses de chaque mois"}</h3>
        <p>${peak} ${report.peakMonth ? "L’effort moyen ne déduit pas les excédents des autres mois." : "Cette projection dépend notamment des loyers et de la vacance retenus."}</p>
      </section>
      <div class="sheet-terms">
        <p>Les lignes en retrait détaillent chaque sous-total. Les postes sans mouvement sont masqués. Apport, acquisition et revente sont exclus.</p>
        <p>${p.afterTax ? "Un impôt locatif négatif correspond à une économie d’impôt." : "Les impôts sur les revenus locatifs sont exclus."} Les moyennes incluent les travaux à leur échéance. Totaux calculés avant arrondi à l’euro.</p>
      </div>
    </section>`;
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
      return `<section><h3>${heading}</h3><dl>${rows.filter(([, , include = true]) => include).map(([label, value]) => `<div${label.startsWith("dont ") ? ' class="fee-part"' : ""}><dt>${label}</dt><dd>${escape(value)}</dd></div>`).join("")}</dl></section>`;
    }
    const assumptions = block("01 · Acquisition et financement", [
      ["Prix du bien", money(a.price)],
      ["Frais de notaire", money(a.notary), a.notary > 0],
      ["Agence", money(a.agency), a.agency > 0],
      ["Travaux et mobilier", money(a.works + a.furniture), a.works + a.furniture > 0],
      ["Frais bancaires", money(a.bank), a.bank > 0],
      ["Apport personnel", money(a.equity)],
      ["Capital emprunté", money(a.debt), a.debt > 0],
      [
        a.debt ? "Durée et taux hors assurance" : "Financement",
        a.debt ? years(p.years) + " · " + percent(p.rate) : "Sans emprunt",
      ],
      [a.ins ? "Échéance initiale assurée" : "Échéance initiale hors assurance", money(a.payment + a.ins), a.debt > 0],
      ["Coût initial du projet", money(a.total)],
    ]);
    const report = expenseReport(d);
    const operatingRows = block("02 · Revenus et dépenses", [
      ["Loyer mensuel hors charges", money(p.rent)],
      ["Vacance par an", Number.isInteger(p.vacancy) ? p.vacancy+" mois" : "≈ "+Math.round(30*p.vacancy)+" jours", p.vacancy > 0],
      ["Rentabilité brute sur coût immobilier", percent(a.gross_yield)],
      ["Charges et travaux sur la durée", money(operating), operating > 0],
      ["Pic d’effort mensuel", money(a.worst_effort), a.worst_effort > 0],
      ["Solde moyen sur "+span, signed(flow / (12*p.horizon))+" / mois"],

    ]);
    const terminal = block("03 · " + (p.sell ? "Revente" : "Conservation") + " à " + span, [
      ["Évolution du prix par an", p.growth ? percent(p.growth) : "Prix stable"],
      ["Valeur à terme", money(a.value)],
      ["Capital restant dû", a.remaining < 0.005 ? "Prêt soldé" : money(a.remaining), a.debt > 0],
      ["Frais de vente et indemnités", p.sell ? money(a.sale_fee + a.ira) : "Hors vente", p.sell && a.sale_fee + a.ira > 0],
      ["Impôt de cession", money(a.saleTax), p.sell && p.afterTax && a.saleTax>0],
      [exit, money(a.exit)],
    ]);
    const bridge = block("04 · Résultat de l’investissement", [
      ["Fiscalité totale du projet¹", p.afterTax ? money(a.taxTotal) : "Exclue", p.afterTax],
      ["Trésorerie distribuée", money(a.distributions), a.distributions > 0],
      ["Efforts cumulés hors apport", money(a.effort), a.effort > 0 && a.distributions > 0],
      ["Flux nets cumulés", signed(flow)],

      ["VAN à " + percent(p.required_return) + " par an", signed(a.van)],
    ]);
    const date = new Date().toLocaleDateString("fr-FR");
    const brand = `<div class="sheet-brand"><strong>Villa Candia · LOLA</strong><span class="sheet-ref"></span><span>${date} · V31.0.0<span class="sheet-index"></span></span></div>`;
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
      [a.cf_month<0?"Effort mensuel · an 1":"Solde mensuel · an 1", money(Math.abs(a.cf_month))],
      ["TRI investisseur", irr(a)],
      ["Gain à prix stable", signed(flat.gain)],
      ["Apport mobilisé", money(a.equity)]
    ];
    const horizon = p.sell ? "Gain si revente" : "Gain sans revente";
    const timing = a.be!=null && a.be<=p.horizon*12 ? duration(a.be) : "non atteint sur "+span;
    return `<section class="sheet-page decision-page cap-paper">${brand}
      <p class="cap-scope">${escape(mode)} · ${p.sell?"Revente à terme":"Conservation du bien"}</p>
      <p class="sheet-local">${escape(Secteur.line(p))}</p>
      ${caution}
      <div class="paper-hero">
        <div><div>${horizon} à ${span}</div><b>${signed(a.gain)}</b>
          <div>Équilibre si revente · ${timing}</div></div>
        <div class="${p.sell?'mini-sale':'mini-keep'}">${Trajectoire.curve(a)}</div>
      </div>
      <div class="paper-target"><b>Objectif de ${percent(p.required_return)} par an ${target}</b> · ${reading}</div>
      <dl class="paper-kpis">${kpis.map(([label, value]) => `<div><dt>${label}</dt><dd>${escape(value)}</dd></div>`).join("")}</dl>
      ${p.afterTax ? '<p class="sheet-tax-reading">'+escape(FiscalUI.sheet(d))+'</p>' : ''}
      <div class="sheet-grid">${assumptions}${operatingRows}${terminal}${bridge}</div>
      <section class="sheet-equation">
        <h3>Enrichissement à ${span}</h3>
        <p>${exit} + flux nets cumulés − apport = enrichissement net</p>
        <strong>${money(a.exit)} ${flow < 0 ? "−" : "+"} ${money(Math.abs(flow))} − ${money(a.equity)} ≈ ${signed(a.gain)}</strong>
      </section>
      <div class="sheet-terms">
        <p>${p.afterTax ? "¹ Impôts déjà déduits des flux ou de la cession. " : ""}${method}</p>
        <p>Équilibre à la revente = première revente simulée sans perte nominale.${crossing} ${p.sell ? "" : "La valeur conservée ne déduit ni frais ni fiscalité de cession. "}La VAN actualise les flux au taux cible. ${Number.isFinite(a.irr) ? "Le TRI annualise les flux mensuels investis." : escape(a.irr_status)}</p>
        <p>Simulation indicative. Le gain est arrondi à l’euro après calcul. Ni rendement garanti ni accord de crédit. Budget et revenus personnels omis.</p>
      </div>
    </section>${expensePage(d, report, brand, mode, caution)}`;
  }

  function updateSheetOptions() {
    const page = $("expense-page");
    if (!page) return;
    const local = $("sheet-content").querySelector(".sheet-local");
    local.textContent = $("sheet-location").checked ? Secteur.line(app.state.inputs) : "";
    local.hidden = !local.textContent;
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
  $("sheet-location").addEventListener("change", updateSheetOptions);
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
      if (app.state.inputs.city) Secteur.load().then(updateSheetOptions);
      $("sheet-reference").value = Villa.code(app.state.dossier);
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
    for (const detail of document.querySelectorAll("[data-print-open]")) {
      detail.open=false;
      delete detail.dataset.printOpen;
    }
    for (const panel of document.querySelectorAll("[data-print-expanded]")) {
      panel.hidden = true;
      delete panel.dataset.printExpanded;
    }
    $("print-copy").replaceChildren();
    document.documentElement.classList.remove("print-sheet-only", "print-summary-extra", "print-arbitrage");
  }
  function preparePrint() {
    if (document.documentElement.matches(".print-fiscal,.print-villa")) return;
    clearPrint();
    const paper = $("print-copy");
    const sheet = $("sheet").open;
    if ($("meeting19").open) {
      if(meetingReport)return VillaReport.mount(paper,meetingReport);
      paper.textContent="Pour imprimer cet essai, sélectionnez Documents dans la présentation.";
      document.documentElement.classList.add("print-sheet-only");return;
    }
    if (app.state.page==="compare" && !document.querySelector("dialog[open]")) {
      if(matrix)return VillaReport.mount(paper,matrix);
      paper.innerHTML = "<p>Comparaison incomplète. Impression suspendue.</p>";
      document.documentElement.classList.add("print-sheet-only");
      return;
    }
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
      const m=compareMany([activePair.first.inputs,activePair.second.inputs]);
      m.warning="Le placement des capitaux n’est pas inclus dans cette étude.";
      return VillaReport.mount(paper,m);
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
      $("overview-curve").resetHorizon?.();
      for (const detail of document.querySelectorAll("details.cap-deep:not([open])")) {
        detail.dataset.printOpen="true";
        detail.open=true;
      }
      for (const panel of document.querySelectorAll("#cap-questions > section[hidden], .summary-stack .answer[hidden]")) {
        panel.dataset.printExpanded = "true";
        panel.hidden = false;
      }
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
        if (document.body.classList.contains("from-house")) {
          location.replace("./index.html#simulateurs");
          return;
        }
        const switching=openedFromLibrary;
        openedFromLibrary=false;
        if(app.state.page==="compare" && !switching)navigate("compare");
        if(switching)origin=$("compare-all");
        LolaPortfolio.close();
        closeTransfer(false);
        clearTrial();
      }
      if (id === "sheet") {
        $("sheet-content").replaceChildren();
      }
      if (!document.querySelector("dialog[open]") && origin?.getClientRects().length) origin.focus({ preventScroll: true });
    });
  for (const key of ["library", "sheet"]) {
    for (const prefix of ["open", "menu"]) {
      const trigger = $(prefix + "-" + key);
      trigger.onclick = () => {
        if (!app.applySettings()) return;
        origin = prefix === "open" && trigger.getClientRects().length ? trigger : $("files").querySelector("summary");
        $("files").open = false;
        // La boîte de dialogue native restaure l’élément actif. Le bouton du
        // menu vient de disparaître, son résumé est la cible visible.
        origin.focus({ preventScroll: true });
        if (key === "library") guard(openLibrary)();
        else openSheet();
      };
    }
  }
  window.LolaProjects = Object.freeze({ printMeeting, openComparator, navigate, comparisonDocuments, alignInputs, compareMany, comparisonBreakdown, keyRows, importCopies, compareOffer, compare, comparisonCSV, sheetHTML, expenseReport, precise, printDocument });
});
