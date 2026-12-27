/* Villa Candia V15 · Navigation, lecture de la synthèse et repères à la demande.
   L'historique ne reçoit que des noms de vues. Aucun chiffre n'entre dans l'URL. */
window.Candia = (() => {
  "use strict";
  const $ = id => document.getElementById(id);
  const buttons = [...document.querySelectorAll(".question button")];
  const routes = new Set([...document.querySelectorAll("#topics button")].map(b => b.dataset.analysis));
  let restoring = false;
  let initialized = false;

  function navigate(page, analysis) {
    const view = page === "analysis" || page === "strategy" ? analysis : page;
    const topic = document.querySelector('#topics button[data-analysis="' + analysis + '"]');
    $("topics").querySelector("summary").textContent = topic
      ? topic.parentElement.querySelector("strong").textContent + " · Changer d’analyse"
      : "Choisir une analyse";
    if (!initialized || restoring || location.protocol === "file:" || history.state?.candia === view) return;
    history.pushState({ candia: view }, "", "#" + view);
  }

  function restoreView() {
    const app = window.LolaApp;
    const view = location.hash.slice(1);
    restoring = true;
    try {
      if (routes.has(view)) app.showAnalysis(view);
      else app.showPage(view === "summary" ? view : "project");
    } finally {
      restoring = false;
    }
  }

  function expand(button, open) {
    button.setAttribute("aria-expanded", String(open));
    $(button.getAttribute("aria-controls")).hidden = !open;
    const all = buttons.every(b => b.getAttribute("aria-expanded") === "true");
    $("expand-all").textContent = all ? "Tout replier" : "Tout développer";
    if (open) window.dispatchEvent(new Event("resize"));
  }

  function summary(d, checks, budgetKnown) {
    const { inputs:p, result:a, personal } = d;
    const { money, signed, percent, duration } = LolaApp.format;
    const effort = a.cf_month < 0;
    $("key-results").hidden = !p.price;
    $("secondary-results").hidden = !p.price;
    $("show-ledger").hidden = !p.price;
    if (!p.price) return;
    const metrics = [
      ["cashflow", effort ? "Effort / mois · an 1" : "Solde / mois · an 1", money(Math.abs(a.cf_month))],
      ["irr", "TRI annuel", percent(a.irr)],
      ["grossyield", "Brut sur coût", percent(a.gross_yield)]
    ];
    $("key-results").innerHTML = metrics.map(([key, label, value]) =>
      `<button data-metric="${key}" type="button"><span>${label} ⓘ</span><strong>${value}</strong></button>`
    ).join("");
    const values = {
      acquisition: money(a.total) + " · apport " + money(a.equity),
      operating: (effort ? money(-a.cf_month) + " à verser" : signed(a.cf_month) + " de solde") + " / mois en an 1",
      wealth: signed(a.gain) + " à " + duration(p.horizon * 12),
      personal: budgetKnown ? signed(personal.savings_after) + " d’épargne / mois" : "Budget à compléter"
    };
    for (const [id, value] of Object.entries(values)) $("answer-value-" + id).textContent = value;
    const missing = checks.some(([key]) => key !== "salary");
    const text = missing ? "Confirmez les hypothèses en attente avant de calculer vos marges."
      : "Pour viser " + percent(p.required_return) + " par an avec un effort plafonné à " +
        money(p.effort_target) + " par mois, travaux compris. Chaque levier est étudié séparément.";
    $("negotiation-note").textContent = text;
    $("terms").replaceChildren();
    $("calculate-terms").hidden = missing;
    $("calculate-terms").onclick = () => {
      $("calculate-terms").hidden = true;
      $("terms").textContent = "Calcul des variantes…";
      setTimeout(() => {
        if (LolaApp.state.result !== d) return;
        const row = (label, amount) => {
          const line = document.createElement("div");
          const value = document.createElement("b");
          value.textContent = amount;
          line.append(label, value);
          $("terms").append(line);
        };
        $("terms").replaceChildren();
        const unavailable = "Aucun point validé";
        if (budgetKnown && p.initial_liquidity > 0) {
          try {
            const t = Finance.feasibleTerms(p);
            row("Prix testé à valeur du bien constante", t.price == null ? unavailable : money(t.price));
            if (t.price != null && t.price < p.price) row("Baisse à discuter", money(p.price - t.price));
            row("Apport testé au prix actuel", t.equity == null ? unavailable : money(t.equity));
          } catch {
            row("Prix et apport", "Scénario hors périmètre");
          }
        } else row("Prix et apport", "Précisez revenus et liquidités");
        try {
          const estimated = Finance.requiredRent(p);
          const rounded = estimated == null ? null : Math.ceil(estimated);
          const q = { ...p, rent: rounded };
          const rent = rounded !== null && Finance.objectiveCheck(q, Finance.projection(q)).passed ? rounded : null;
          row("Loyer HC pour les objectifs du projet", rent == null ? unavailable : money(rent) + " / mois");
        } catch {
          row("Loyer", "Vérifiez le régime fiscal");
        }
        // Échantillon de taux, sans hypothèse de monotonie des flux après impôt.
        if (a.debt) {
          let rate = null;
          for (let i = 0; i <= 40; i++) {
            const q = { ...p, rate: i / 4 };
            try {
              if (Finance.objectiveCheck(q, Finance.projection(q)).passed) rate = q.rate;
            } catch (error) {
              if (!(error instanceof RangeError)) throw error;
            }
          }
          row("Plus haut taux testé compatible avec les objectifs", rate == null ? unavailable : percent(rate));
        }
        if (p.sell) row("Revente pour récupérer la mise", money(d.resale.nominal_price));
        const note = document.createElement("p");
        note.textContent = "Estimations par essais, sans garantie d’exhaustivité. Prix testé entre 50 et 150 % du prix saisi. Prix et apport intègrent réserve et endettement. Loyer et taux portent sur les seuls objectifs du projet, hors contraintes bancaires. Taux de 0 à 10 % par pas de 0,25 point. Vérifiez le marché et les règles locales avant toute offre.";
        $("terms").append(note);
      }, 30);
    };
  }

  document.addEventListener("DOMContentLoaded", () => {
    if (!window.LolaApp?.ready) return;
    $("sample-inline").onclick = () => $("sample-open")?.click();
    $("adjust-targets").onclick = () => LolaApp.showAnalysis("optimization");
    for (const button of buttons) button.onclick = () => expand(button, button.getAttribute("aria-expanded") !== "true");
    $("expand-all").onclick = () => {
      const open = buttons.some(b => b.getAttribute("aria-expanded") === "false");
      buttons.forEach(b => expand(b, open));
    };
    document.addEventListener("click", event => {
      const link = event.target.closest("[data-scroll]");
      const button = link && $(link.dataset.scroll)?.querySelector(".question button");
      if (button) expand(button, true);
    }, true);
    matchMedia("(max-width:850px)").addEventListener("change", event => {
      if (LolaApp.state.page !== "project") return;
      const target = event.matches ? document.querySelector("#page-project .intro") : $("preview");
      target.prepend(document.querySelector(".utilities"));
    });
    initialized = true;
    if (location.protocol !== "file:") {
      const view = location.hash.slice(1);
      const current = routes.has(view) || view === "summary" ? view : "project";
      history.replaceState({candia: current}, "", location.href);
      if (current !== "project") restoreView();
      window.addEventListener("popstate", restoreView);
    }
  });
  return { navigate, summary };
})();
