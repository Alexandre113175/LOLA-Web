/* Stress de liquidité. On décale les seuls encaissements attendus, sans réécrire
   le bail, ses charges, l'impôt ou les mensualités. Aucune prédiction de défaut. */
"use strict";
window.LolaResistance = (() => {
  function simulate(d, start, months, delay) {
    const { inputs:p, result:a, personal } = d;
    const n = p.horizon * 12;
    if (![start, months, delay].every(Number.isInteger) || start < 1 || months < 1 ||
        start + months - 1 > n || delay < 0 || delay > n)
      throw Error("Vérifiez les mois. L’impayé doit tenir dans les " + n + " mois simulés.");
    const end = start + months - 1;
    const recovery = delay ? end + delay : null;
    const blocked = Finance.sum(a.rent_series.slice(start - 1, end));
    const zeroConfirmed = p.salary === 0 && Array.isArray(p.confirmedZeros) && p.confirmedZeros.includes("salary");
    const known = p.initial_liquidity > 0 && (p.salary > 0 || zeroConfirmed);
    let budget = known ? personal.available_liquidity : 0;
    let base = budget, minimum = budget, referenceMin = budget;
    let first = budget < -.005 ? 0 : null;
    let at = 0;
    for (let m = 1; m <= n; m++) {
      const cash = a.cf[m - 1] + (known ? personal.savings_before : 0);
      base += cash;
      referenceMin = Math.min(referenceMin, base);
      budget += cash;
      if (m >= start && m <= end) budget -= a.rent_series[m - 1];
      if (m === recovery) budget += blocked;
      if (first === null && budget < -.005) first = m;
      if (budget < minimum) { minimum = budget; at = m; }
    }
    return { blocked, first, minimum, at, referenceMin, recovery, known, n };
  }

  function render(d, box = document.getElementById("arrears")) {
    const { money, signed } = LolaApp.format;
    const previous = box.querySelector("form");
    const settings = previous && new FormData(previous);
    const n = d.inputs.horizon * 12;
    box.innerHTML = `<h3>Combien de temps tenir sans loyer ?</h3>
      <p>Testez un retard de paiement ou des loyers non recouvrés. Le crédit et les dépenses continuent.</p>
      <form class="plan-tools" novalidate>
      <label>Premier mois impayé<input name="start" type="number" min="1" max="${n}" value="1"></label>
      <label>Mois sans paiement<input name="months" type="number" min="1" max="${n}" value="3"></label>
      <label>Règlement des arriérés<select name="delay">
        <option value="0">Aucun règlement</option>
        ${[1,3,6,12].map(x=>'<option value="'+x+'">'+x+' mois après la période</option>').join("")}</select></label>
      <button class="button-primary" type="submit">Tester</button></form>
      <div role="status" class="liquidity-note"></div>
      <details><summary>Hypothèses et limites du test</summary>
      <p>Essai indépendant des chocs ci-dessous. Seuls les loyers prévus sont retirés, après vacance. En cas de rattrapage, les arriérés sont versés en une fois. Frais de gestion et impôts restent inchangés. Ni indemnité d’assurance, ni frais de procédure, ni flux de cession.</p>
      <p>Le calcul suit le solde à chaque fin de mois. Avec un budget renseigné, il part des liquidités après apport et réserve minimale et ajoute l’épargne mensuelle hors projet. Les excédents sont conservés sans rendement. La limite indique le besoin de trésorerie, sans prédire un défaut bancaire.</p></details>`;
    const form = box.querySelector("form"), result = box.querySelector('[role="status"]');
    // Si le projet a raccourci, conserver la saisie et signaler un dépassement
    // au lieu de remettre silencieusement le scénario à trois mois.
    if (settings) {
      for (const key of ["start", "months", "delay"]) form.elements[key].value = settings.get(key);
    }
    function update() {
      try {
        const values = new FormData(form);
        const t = simulate(d, ...["start","months","delay"].map(key => Number(values.get(key))));
        const time = m => m ? "au mois " + m : "dès l’achat";
        const headline = !t.known ? "Besoin maximal du bien seul · " + money(Math.max(0,-t.minimum)) :
          t.first === null ? "Réserve préservée sur " + n + " mois" :
          t.first === 0 ? "Réserve entamée dès l’achat" :
          "Réserve entamée au mois " + t.first + " · " + (t.first - 1) + " mois couverts";
        const detail = t.known ? "Marge minimale " + signed(t.minimum) + " " + time(t.at) +
          ", contre " + signed(t.referenceMin) + " au plus bas sans incident." :
          "Renseignez revenus et liquidités pour tester la résistance du foyer. Hors budget personnel et apport.";
        result.innerHTML = `<strong>${headline}</strong><p>${detail}</p>
          <small>${money(t.blocked)} de loyers attendus · ${!t.recovery ? "non récupérés" :
            t.recovery > n ? "recouvrement hors détention" : "récupérés au mois "+t.recovery}.
            ${t.known && t.referenceMin < -.005 ? "Le projet entame déjà la réserve sans impayé." : ""}</small>`;
      } catch (e) { result.textContent = e.message; }
    }
    form.oninput = () => { result.textContent = "Hypothèses modifiées · relancez le test."; };
    form.onsubmit = e => { e.preventDefault(); update(); };
    update();
  }
  return Object.freeze({ simulate, render });
})();
