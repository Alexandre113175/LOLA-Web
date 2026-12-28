/* Villa Candia V17 · Navigation, lecture de la synthèse et repères à la demande.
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
    if (!initialized || restoring || location.protocol === "file:" || history.state?.candia === view) return;
    history.pushState({ candia: view }, "", "#" + view);
  }

  function restoreView() {
    const app = window.LolaApp;
    const view = location.hash.slice(1);
    restoring = true;
    try {
      if (routes.has(view)) app.showAnalysis(view);
      else app.showPage(["summary","compare"].includes(view) ? view : "project");
    } finally {
      restoring = false;
    }
  }

  // Un seul chapitre reste ouvert, y compris via les raccourcis d’Analyse.
  function expand(button) {
    for (const b of buttons) {
      const current = b === button;
      const section = b.closest(".financial-section");
      section.hidden = !current;
      // Un choix de rubrique ramène à sa lecture courte, même depuis le détail.
      b.setAttribute("aria-expanded","false");
      $(b.getAttribute("aria-controls")).hidden = true;
      const link = document.querySelector('#summary-navigation [data-scroll="'+section.id+'"]');
      if (current) link.setAttribute("aria-current","location");
      else link.removeAttribute("aria-current");
    }
    window.dispatchEvent(new Event("resize"));
  }

  function summary(d, checks, budgetKnown) {
    const { inputs:p, result:a, personal } = d;
    const { money, signed, percent, duration } = LolaApp.format;
    const effort = a.cf_month < 0;
    $("key-results").hidden = !p.price;
    $("secondary-results").hidden = !p.price;
    $("show-ledger").hidden = !p.price;
    if (!p.price) return;
    Trajectoire.metrics(d, budgetKnown);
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
    for (const button of buttons) button.onclick = () => {
      const open = button.getAttribute("aria-expanded") !== "true";
      button.setAttribute("aria-expanded",String(open));
      $(button.getAttribute("aria-controls")).hidden = !open;
      if (open) {
        window.dispatchEvent(new Event("resize"));
        // Un volet long doit commencer sous la navigation, fermeture comprise.
        if (button.getBoundingClientRect().top > innerHeight / 2)
          button.scrollIntoView({block:"start",behavior:"instant"});
      }
    };
    expand(buttons[1]);
    document.addEventListener("click", event => {
      const link = event.target.closest("[data-scroll]");
      const button = link && $(link.dataset.scroll)?.querySelector(".question button");
      if (button) expand(button);
    }, true);
    matchMedia("(max-width:929px)").addEventListener("change", event => {
      if (LolaApp.state.page !== "project") return;
      const target = event.matches ? document.querySelector("#page-project .intro") : $("preview");
      target.prepend(document.querySelector(".utilities"));
    });
    document.querySelector(".site-footer a").addEventListener("click",event=>{
      event.preventDefault();
      window.scrollTo({top:0,behavior:"instant"});
      document.querySelector("#spaces [aria-current]")?.focus({preventScroll:true});
    });
    initialized = true;
    if (location.protocol !== "file:") {
      const view = location.hash.slice(1);
      const current = routes.has(view) || ["summary","compare"].includes(view) ? view : "project";
      history.replaceState({candia: current}, "", location.href);
      if (current !== "project") restoreView();
      window.addEventListener("popstate", restoreView);
    }
  });
  return { navigate, summary };
})();

// Seules les hypothèses du calcul affiché sont lues ici, sans copie des revenus privés.
document.getElementById("review-inputs").addEventListener("click", () => {
  const { inputs:p, result:a } = LolaApp.state.result;
  const { money,percent,number } = LolaApp.format;
  const body = document.getElementById("review-body");
  body.replaceChildren();
  const section = (title, rows, note) => {
    const group = document.createElement("section");
    const add = (root,tag,value) => {
      const node = document.createElement(tag);
      node.textContent = value;
      root.append(node);
      return node;
    };
    add(group,"h3",title);
    const dl = add(group,"dl","");
    for (const [key,value] of rows) {
      const item = add(dl,"div","");
      add(item,"dt",key);
      add(item,"dd",value);
    }
    add(group,"p",note);
    body.append(group);
  };
  section("01 · Achat",[
    ["Prix du bien",money(a.price)],["Frais de notaire",money(a.notary)],
    ["Travaux et mobilier",money(a.works+a.furniture)],["Agence et banque",money(a.agency+a.bank)]
  ], (p.acquisition_fee != null ? "Les frais de notaire sont fixes." : "Frais de notaire estimés à "+percent(p.notary)+" du prix.")+
    " La médiane locale sert uniquement de repère.");
  section("02 · Financement",[
    ["Apport",money(a.equity)],["Capital emprunté",money(a.debt)],
    ...(a.debt ? [["Durée du prêt",p.years+" ans"],["Taux hors assurance",percent(p.rate)]]:[])
  ],a.debt ? "Le remboursement du capital réduit la dette et le solde de trésorerie." : "Achat sans crédit.");
  section("03 · Location",[
    ["Loyer mensuel hors charges",money(p.rent)],["Vacance annuelle",number(p.vacancy)+" mois"],
    ["Hausse annuelle du loyer",percent(p.rent_growth)],["Évolution des charges",percent(p.cost_growth)]
  ],"La rentabilité brute suppose douze loyers. Le solde mensuel tient compte de la vacance.");

  section("04 · Fiscalité et horizon",[
    ["Mode",p.afterTax ? (Fiscality.label(p.fiscal) || "Après impôt") : "Avant impôt"],
    ["Durée de détention",p.horizon+" ans"],["Évolution annuelle du prix",percent(p.growth)],
    ["Objectif annuel",percent(p.required_return)]
  ],(p.sell ? "Cession à terme." : "Bien conservé, sans frais de cession.")+
    (p.afterTax ? " IR estimé à droit constant. Consultez les exclusions dans Fiscalité." :
    " Impôts locatifs et impôt sur la plus-value exclus."));
  document.getElementById("assumptions").showModal();
});
