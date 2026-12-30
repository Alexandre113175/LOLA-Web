/* Villa Candia · LOLA V29. Vue de saisie La baie.
   Les montants restent dans le brouillon de l’application. La variante est
   projetée sur demande, sans persistance jusqu’à validation explicite. */
"use strict";
window.Bay = (() => {
  const $ = id => document.getElementById(id);
  const groups = [
    ["acquisition", "Le bien", "Coût du projet", [
      ["price", "Prix d’achat"], ["works", "Travaux"], ["surface", "Surface"],
      ["acquisition_fee", "Frais de notaire"], ["furniture", "Mobilier"]
    ]],
    ["financing", "Financement", "Prêt et assurance / mois", [
      ["equity", "Apport"], ["years", "Durée du prêt"], ["rate", "Taux nominal"],
      ["insurance", "Assurance du prêt", "% / an"], ["bank", "Frais bancaires"]
    ]],
    ["rental", "Location", "Loyer net de charges / mois", [
      ["rent", "Loyer hors charges", "€ / mois"], ["charges", "Charges non récupérables", "€ / mois"],
      ["vacancy", "Vacance locative", "mois / an"], ["tax", "Taxe foncière", "€ / an"],
      ["pno", "Assurance propriétaire", "€ / an"]
    ]]
  ];
  const paths = {
    acquisition: "M3 9.5 12 2l9 7.5V21H3ZM9 21v-8h6v8",
    financing: "M20 7H5a2 2 0 0 1 0-4h13v4M3 5v14a2 2 0 0 0 2 2h15V7m1 5h-5a2 2 0 0 0 0 4h5Z",
    rental: "M17 3a5 5 0 1 1-3.54 8.54L5 20H2v-3l8.46-8.46A5 5 0 0 1 17 3Zm0 4h.1",
    resale: "M3 3v18h18M6 15l5-6 4 3 6-8m-5 0h5v5",
    settings: "M3 7h3m5 0h10M3 17h10m5 0h3M11 7a2.5 2.5 0 1 1-5 0 2.5 2.5 0 1 1 5 0Zm7 10a2.5 2.5 0 1 1-5 0 2.5 2.5 0 1 1 5 0Z",
    pin: "M19 10q0 5-7 12Q5 15 5 10a7 7 0 1 1 14 0M15 10a3 3 0 1 1-6 0 3 3 0 1 1 6 0"
  };
  const icon = key => `<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor"
    stroke-width="1.55" stroke-linecap="round" stroke-linejoin="round"><path d="${paths[key]}"/></svg>`;

  function fields(definitions, draft, fieldHtml, essentials) {
    // Réutiliser les contraintes et la précision d'origine. Le préfixe
    // identifie la vue de saisie, jamais une seconde valeur financière.
    const input = ([key, label, unit]) => {
      const def = definitions.find(f => f.key === key);
      return fieldHtml({...def, label, unit: unit || def.unit, help: ""},
        draft, essentials.includes(key) ? "project" : "bay-input");
    };
    $("bay-fields").innerHTML = `<div class="bay-cols">${groups.map(([id, name, title, rows]) =>
      `<section class="bay-col" aria-label="${name}">
        <div class="bay-row"><h2>${icon(id)}${name}</h2>
          <button type="button" data-target="${id}" aria-label="Détail · ${name}">Détail ›</button></div>
        <div class="bay-total"><span>${title}</span><b id="bay-total-${id}"></b></div>
        <div class="bay-cells">${rows.map(input).join("")}</div>
      </section>`).join("")}</div>
      <div class="bay-sale">
        <button type="button" data-target="resale" aria-label="Détail de la revente">${icon("resale")}<span id="bay-sale-name"></span> ›</button>
        ${input(["horizon", "Détention"])}
        ${input(["growth", "Hausse du prix", "% / an"])}
        ${input(["sale_fee", "Frais de vente"])}
        <button type="button" id="bay-test" aria-haspopup="dialog">${icon("financing")}<span></span> ›</button>
      </div>`;
    const fixed = $("bay-input-acquisition_fee");
    fixed.title = "Montant calculé selon le taux du bien. Saisissez un montant fixe ou videz le champ pour rétablir le taux.";
    fixed.addEventListener("focus", () => {
      const hint = document.createElement("small");
      hint.id = "bay-fee-note";
      hint.textContent = "Montant fixe si renseigné. Vide = taux du bien.";
      fixed.closest(".form-field").append(hint);
      fixed.setAttribute("aria-describedby", hint.id);
    });
    fixed.addEventListener("blur", () => {
      $("bay-fee-note")?.remove();
      if (fixed.getAttribute("aria-describedby") === "bay-fee-note") fixed.removeAttribute("aria-describedby");
    });
  }

  function result(id, label, value, ready) {
    const button = $("bay-" + id);
    button.firstElementChild.textContent = label;
    button.lastElementChild.textContent = ready ? value : "—";
    button.disabled = !ready;
  }
  function render(p, a, incomplete) {
    const {money, percent, signed, duration} = LolaApp.format;
    const ready = p.price > 0;
    const entry = LolaEntry.read(p);
    $("bay-city").textContent = p.city || "Choisir la ville";
    $("bay-building").textContent = ({ existing: "Ancien", new: "Neuf" })[entry.building] || "Neuf ou ancien";
    $("bay-lease").textContent = ({ bare: "Location nue", furnished: "Location meublée" })[entry.lease] || "Mode de location";
    const m = Finance.periodStatement(p, a, "monthly");
    for (const [i, value] of [a.total, m.service, m.noi].entries())
      $("bay-total-" + groups[i][0]).textContent = ready ? money(value) : "—";
    const fixed = $("bay-input-acquisition_fee");
    fixed.placeholder = ready ? money(a.notary).replace(/\s*€$/, "") : "0";
    fixed.closest(".form-field").querySelector("label").textContent =
      p.acquisition_fee == null ? "Frais de notaire" : "Frais de notaire fixes";
    fixed.setAttribute("aria-label", "Frais de notaire en euros. " +
      (p.acquisition_fee == null ? "Calculés à " + percent(p.notary) + ". " : "") + fixed.title);
    $("bay-sale-name").textContent = p.sell ? "Revente" : "Sans revente";
    $("bay-input-sale_fee").disabled = !p.sell;
    const term = duration(p.horizon * 12);
    result("month", m.cash <= 0 ? "Effort mensuel · an 1" : "Excédent mensuel · an 1", money(Math.abs(m.cash)), ready);
    result("gain", (p.sell ? "Gain à " : "Gain hors vente à ") + term, signed(a.gain), ready);
    result("irr", "TRI sur " + term, Number.isFinite(a.irr) ? percent(a.irr) : "Indisponible", ready);
    result("be", p.sell ? "Revente sans perte" : "Seuil si vente",
      a.be == null || a.be > p.horizon * 12 ? "Non atteint" : duration(a.be), ready);
    $("bay-summary").textContent = ready ? "Voir la synthèse" : "Saisir le prix";
    const step = Math.min(10000, a.debt);
    $("bay-test").disabled = !ready || step < .01;
    $("bay-test").querySelector("span").textContent =
      !ready ? "Tester un apport" : step < .01 ? "Sans emprunt" : "Tester +" + money(step) + " d’apport";
    const review = $("bay-review");
    review.hidden = ready && !incomplete && p.equity <= a.equity;
    review.textContent = !ready ? "Commencez par le prix et le loyer" : p.equity > a.equity
      ? "Apport retenu : " + money(a.equity) : "Estimation provisoire · Vérifier les hypothèses →";
  }

  function suspend(message) {
    document.querySelectorAll(".bay-total b,#bay-results strong").forEach(el => el.textContent = "—");
    $("bay-summary").textContent = "Corriger la saisie";
    $("bay-review").hidden = true;
    if (!$("project-error").textContent && !$("bay-fields").querySelector('[aria-invalid="true"]'))
      $("project-error").textContent = message;
  }

  function detail(title, hint) {
    $("bay-dialog-title").textContent = title;
    const body = $("bay-detail");
    const intro = document.createElement("p");
    intro.textContent = hint;
    body.replaceChildren(intro);
    return body;
  }
  function line(body, name, value, total = false) {
    const row = document.createElement("div");
    row.className = total ? "bay-line bay-sum" : "bay-line";
    const amount = document.createElement("b");
    amount.textContent = value;
    row.append(name, amount);
    body.append(row);
  }
  const scope = p => p.afterTax ? "Après impôt estimé" : "Avant impôt";
  function month() {
    if (!LolaApp.applySettings()) return;
    const { inputs:p, result:a } = LolaApp.state.result;
    const {money} = LolaApp.format;
    const m = Finance.periodStatement(p, a, "monthly");
    const body = detail("Un mois moyen", "Année 1 · " + scope(p) + " · Montants arrondis");
    const add = (name, value, total) => line(body, name, money(value), total);
    add("Loyer hors charges", m.potential);
    if (m.vacancy) add("Vacance et délai de location", -m.vacancy);
    add("Loyer encaissé", m.rent, true);
    for (const [name, cost] of m.expenses) if (cost) add(name, -cost);
    if (m.capex) add("Travaux ponctuels", -m.capex);
    if (m.service) add("Prêt et assurance", -m.service);
    if (p.afterTax) add("Impôt et prélèvements liés au bien", -m.incomeTax);
    add("Solde mensuel", m.cash, true);
    $("bay-dialog").showModal();
  }
  function trial() {
    if (!LolaApp.applySettings()) return;
    const base = LolaApp.state.result;
    const {inputs:p, result:a} = base;
    const {money, percent, signed, duration} = LolaApp.format;
    if (a.debt < .01) return;
    const equity = Math.floor((a.equity + Math.min(a.debt, 10000)) * 100 + 1e-6) / 100;
    const body = detail("Tester un apport", scope(p) + " · " + duration(p.horizon * 12) + " · Projet inchangé");
    try {
      const other = Finance.projection({...p, equity});
      const rows = [
        ["Apport", x => money(x.equity)],
        ["Emprunt", x => money(x.debt)],
        ["Solde mensuel · an 1", x => signed(x.cf_month)],
        [p.sell ? "Gain à la revente" : "Gain hors vente", x => signed(x.gain)],
        ["TRI investisseur", x => percent(x.irr)],
        [p.sell ? "Revente sans perte" : "Seuil si vente", x => duration(x.be <= p.horizon * 12 ? x.be : null)]
      ];
      const table = document.createElement("table");
      table.innerHTML = "<thead><tr><th>Indicateur</th><th>Projet</th><th>Variante</th></tr></thead>";
      for (const [label, read] of rows) {
        const tr = table.insertRow();
        for (const text of [label, read(a), read(other)]) tr.insertCell().textContent = text;
      }
      body.append(table);
      const note = document.createElement("p");
      note.textContent = p.initial_liquidity
        ? "Liquidités après apport " + money(p.initial_liquidity - equity) +
          (p.initial_liquidity - equity < p.minimum_reserve ? " · Réserve insuffisante" : "")
        : "Vérifiez votre réserve de trésorerie après apport.";
      body.append(note);
      const use = document.createElement("button");
      use.type = "button";
      use.className = "button-primary";
      use.textContent = "Retenir cet apport de " + money(equity);
      use.onclick = () => {
        $("bay-dialog").close();
        if (LolaApp.state.result !== base) return;
        const field = $("project-equity");
        field.value = String(equity).replace(".", ",");
        field.dispatchEvent(new Event("input", { bubbles:true }));
        LolaApp.applySettings();
        field.focus({preventScroll:true});
      };
      body.append(use);
    } catch (e) {
      body.textContent = "Variante indisponible. " + e.message;
    }
    $("bay-dialog").showModal();
  }
  function reveal(target) {
    for (let box = target.closest("details"); box; box = box.parentElement.closest("details")) box.open = true;
    target.focus({preventScroll:true});
    target.scrollIntoView({block:"center", behavior:"instant"});
  }
  function bind() {
    $("bay-close").onclick = () => $("bay-dialog").close();
    $("bay-month").onclick = month;
    $("bay-summary").onclick = () => $("quick-apply").click();
    $("bay-review").onclick = () => {
      if (!LolaApp.applySettings()) return;
      if (!LolaApp.state.inputs.price) return reveal($("project-price"));
      reveal($("preview").querySelector(".review summary") || $("quick-apply"));
    };
    $("bay-settings").onclick = () => {
      if (!LolaApp.applySettings()) return;
      LolaApp.showPage("project", false);
      reveal($("bay-more").querySelector("summary"));
    };
    for (const [target, original] of [["bay-search","finder-open"],["bay-help","mode-help"],["bay-fiscal","configure-tax"]])
      $(target).onclick = () => $(original).click();
    $("page-project").addEventListener("click", e => {
      const btn = e.target.closest("button[data-target]");
      if (e.target.closest("#bay-test")) return trial();
      if (!btn || !LolaApp.applySettings()) return;
      const section = $("settings-" + btn.dataset.target);
      if (!section) return;
      reveal(btn.id === "bay-city" ? $("project-city") : section.querySelector("summary"));
    });
  }
  return { fields, render, suspend, bind };
})();
