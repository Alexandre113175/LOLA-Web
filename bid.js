/* LOLA V11.0.0 · Négociation. Les écarts portent sur deux analyses complètes.
   La note partageable est reconstruite à partir d'une liste fermée de données. */
(() => {
  "use strict";
  const $ = id => document.getElementById(id);
  const format = () => LolaApp.format;
  const euro = new Intl.NumberFormat("fr-FR", { style: "currency", currency: "EUR",
    minimumFractionDigits: 0, maximumFractionDigits: 2 });
  const amount = v => euro.format(v);

  function facts(base, choice) {
    const a = base.result, b = choice.result, p = base.inputs;
    const difference = a.price - b.price;
    const manual = Number.isFinite(p.referenceSqm) && p.referenceSqm > 0;
    const dvf = LolaMarket.reference(p);
    const sqm = manual ? p.referenceSqm : dvf?.median;
    const area = p.surface;
    const market = area > 0 && sqm ? {
      manual, sqm, dvf: manual ? null : dvf,
      unit: b.price / area, deviation: 100 * (b.price / area / sqm - 1),
    } : null;
    return {
      difference, discount: difference / a.price * 100,
      acquisition: b.acquisition_cost - a.acquisition_cost,
      cash: b.cf_month - a.cf_month, exit: b.exit - a.exit,
      gain: b.gain - a.gain, works: b.works - a.works,
      flows: b.distributions - b.effort - (a.distributions - a.effort),
      equity: b.equity - a.equity, market,
    };
  }

  function priceGap(f) {
    if (Math.abs(f.difference) < 0.005) return "Prix inchangé";
    return (f.difference > 0 ? "Baisse de " : "Hausse de ") + amount(Math.abs(f.difference)) +
      " (" + format().percent(Math.abs(f.discount)) + ")";
  }

  function comparison(m) {
    const { number, percent } = format();
    const source = m.manual ? "Référence saisie dans Acquisition, à documenter" :
      "DVF " + m.dvf.year + " · " + m.dvf.count + " ventes · " + m.dvf.type + " · " + m.dvf.range;
    const gap = Math.abs(m.deviation) < 0.005 ? "au niveau du repère" :
      percent(Math.abs(m.deviation)) + (m.deviation > 0 ? " au-dessus du repère" : " en dessous du repère");
    return source + " · " + number(m.sqm) + " €/m². Prix testé de " + number(m.unit) + " €/m², " + gap + ".";
  }

  function memo(base, choice) {
    const a = base.result, b = choice.result, f = facts(base, choice);
    const m = f.market;
    const lines = [
      "LOLA · Note de préparation à la négociation", "",
      "Document de travail à vérifier. Aucune proposition ferme ni engagement.",
      "", "Prix de référence retenu dans le projet",
      amount(a.price) + " demandé, à confirmer avec l’annonce.",
      "Prix envisagé de " + amount(b.price) + ". " + priceGap(f) + ".",
      "", "Éléments à documenter",
      b.works ? "Budget de travaux initiaux estimé à " + amount(b.works) +
        ". Demander les devis, le calendrier et le détail des travaux déjà réalisés."
        : "Travaux initiaux à vérifier lors de la visite et sur pièces.",
    ];
    if (m) {
      lines.push(comparison(m));
      if (!m.manual) lines.push("Source · DGFiP et data.gouv.fr, DVF géolocalisées, diffusion du 20 octobre 2026." +
        " Médiane communale ou d’arrondissement, ventes simples de la tranche de surface indiquée.",
        "https://www.data.gouv.fr/datasets/demandes-de-valeurs-foncieres-geolocalisees");
    } else lines.push("Rechercher des ventes récentes de biens similaires et en vérifier le périmètre.");
    lines.push("Vérifier la surface, le quartier, l’état, les annexes et les frais inclus dans les prix.",
      "", "Points à discuter",
      "Quels travaux et charges restent à prévoir ? Les factures, diagnostics et documents de copropriété sont-ils disponibles ?",
      "Quel ajustement du prix serait envisageable au vu des justificatifs ?",
      "", "Un écart de prix au m² ne prouve pas une décote. Le budget de travaux ne se déduit pas automatiquement du prix demandé.");
    return lines.join("\n");
  }

  function renderMarket(base, choice) {
    const f = facts(base, choice);
    const ref = $("bid-reference");
    ref.textContent = f.market ? comparison(f.market) + " Vérifiez le quartier et l’état du bien."
      : base.inputs.surface > 0 ? "Consultez les ventes du secteur ou indiquez votre référence vérifiée dans Acquisition."
      : "Ajoutez la surface dans Acquisition pour situer le prix proposé au m².";
    $("bid-note").value = memo(base, choice);
  }

  function render(base, choice, fixed) {
    const { money, signed, percent, duration } = format();
    const p = base.inputs, a = base.result, b = choice.result;
    const f = facts(base, choice);
    const goal = LolaScenarios.assess(choice);
    const over = b.worst_effort - p.effort_target;
    const missing = LolaApp.reviewFields(choice.inputs, b).filter(([k]) => k !== "salary");
    const checks = goal.notes.filter(n => !n.startsWith("Pic supérieur"));
    const result = $("bid-result");
    const income = p.salary > 0 || p.confirmedZeros?.includes("salary");
    const debt = choice.borrowing.debt_ratio;
    if (income && b.debt > 0 && debt > goal.bankLimit && !checks.some(n => n.includes("Endettement")))
      checks.push("Endettement au-dessus du repère");
    if (missing.length) checks.push("Estimation provisoire · vérifier " + missing.map(x => x[1].toLowerCase()).join(", "));
    const effort = over > 0.00001 ? "Pic supérieur de " + (over < 0.5 ? "moins de 1 €" : money(over)) +
      " à votre plafond de " + money(p.effort_target) : "Effort dans la limite de " + money(p.effort_target);
    const verdict = (goal.objective ? "Rendement cible atteint" : "Sous le rendement cible") +
      " à " + percent(p.required_return) + " par an. " + effort + ".";
    const sale = p.sell ? "Produit net de cession" : "Valeur nette conservée";
    const figures = [
      ["Cash-flow / mois · an 1", b.cf_month, f.cash],
      [sale + " à " + duration(p.horizon * 12), b.exit, f.exit],
      ["Enrichissement net", b.gain, f.gain],
    ];
    const detail = [
      ["Travaux initiaux", a.works, b.works],
      ["Coût immobilier", a.acquisition_cost, b.acquisition_cost],
      ["Capital emprunté", a.debt, b.debt],
      ["Apport", a.equity, b.equity],
      ["Crédit assuré / mois · an 1", a.first_service / 12, b.first_service / 12],
      ["Pic d’effort", a.worst_effort, b.worst_effort],
      ["Endettement", income ? base.borrowing.debt_ratio : null, income ? debt : null, percent],
      ["Valeur initiale du bien", a.market, b.market],
      ["Dette à la sortie", a.remaining, b.remaining],
      ["Flux cumulés hors sortie", a.distributions - a.effort, b.distributions - b.effort, signed],
      ["VAN à " + percent(p.required_return), a.van, b.van, signed],
      ["TRI investisseur", a.irr, b.irr, percent],
      ["Seuil de revente", a.be, b.be, n => n === null ? "Non atteint" :
        duration(n) + (n > p.horizon * 12 ? " · hors horizon" : "")],
    ];
    const html = figures.map(([title, value, delta]) =>
      '<div><dt>' + title + '</dt><dd>' + signed(value) + '</dd><dd class="bid-change">' +
      (Math.abs(delta) < 0.005 ? "Inchangé" : Math.abs(delta) < 0.5 ? "Écart inférieur à 1 €" : signed(delta) + " d’écart") + '</dd></div>').join("");
    result.innerHTML = '<div class="bid-head"><strong>' + priceGap(f) + '</strong><span>Pic mensuel ' +
      money(b.worst_effort) + '</span></div><dl class="bid-grid">' + html +
      '</dl><p class="bid-verdict"></p><p class="bid-limits"></p>';
    result.querySelector(".bid-verdict").textContent = verdict;
    result.querySelector(".bid-limits").textContent = checks.join(" · ");
    $("bid-table").innerHTML = '<table class="variant-table" aria-label="Comparaison du projet et de l’offre"><thead><tr><th scope="col">Indicateur</th><th scope="col">Projet</th><th scope="col">Offre</th></tr></thead><tbody>' +
      detail.map(([label, x, y, fmt = money]) =>
        '<tr><th scope="row">' + label + '</th><td>' + fmt(x) + '</td><td>' + fmt(y) + '</td></tr>').join("") +
      '</tbody></table>';
    const offset = f.works > 0.005 && f.difference > 0.005
      ? "Le surcoût de travaux de " + amount(f.works) + " " + (f.works >= f.difference ?
        "absorbe toute la baisse du prix avant frais." : "réduit la baisse du prix avant frais à " + amount(f.difference - f.works) + ". ") : "";
    $("bid-cost").textContent = [offset, "Écart de coût immobilier, frais inclus et hors banque, " +
      signed(f.acquisition) + ". Les travaux ne créent pas automatiquement une plus-value."].filter(Boolean).join(" ");
    const supplied = p.market_before_works != null || p.market_value != null;
    $("bid-basis").textContent = fixed
      ? (supplied ? "Valeur issue du projet" : "Sans estimation indépendante, LOLA conserve le prix demandé comme valeur initiale") +
        " de " + money(a.market) + ". À justifier par des ventes comparables et l’état du bien."
      : "La valeur initiale suit l’offre de " + money(b.price) +
        ". Le prix de sortie projeté varie aussi. Les valeurs de marché saisies sont écartées pour cet essai.";
    $("bid-summary").textContent = "Écarts par rapport au projet initial, à " + duration(p.horizon * 12) +
      (p.afterTax ? " après fiscalité estimée." : " avant fiscalité.") +
      (p.sell ? "" : " Conservation du bien, sans cession.") +
      (choice.inputs.rent !== p.rent || f.works !== 0 ? " Les écarts incluent aussi le changement de loyer ou de travaux." : "");
    $("bid-explain").textContent = "Écart de gain = variation de la valeur nette de sortie (" + signed(f.exit) +
      ") + variation des flux cumulés (" + signed(f.flows) + ") − variation d’apport (" + signed(f.equity) +
      "). Calcul avant arrondi. Le rendement cible est évalué par la VAN. Le financement reste à confirmer avec la banque.";
    renderMarket(base, choice);
  }
  function download(text) {
    const link = document.createElement("a");
    link.href = URL.createObjectURL(new Blob(["\uFEFF", text], { type: "text/plain;charset=utf-8" }));
    link.download = "LOLA-preparation-negociation.txt";
    link.click();
    setTimeout(() => URL.revokeObjectURL(link.href), 30000);
  }
  window.LolaBid = Object.freeze({ facts, memo, renderMarket, render, download });
})();
