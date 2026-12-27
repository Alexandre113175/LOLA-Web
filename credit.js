/* Échéancier à taux fixe. Les calculs bancaires restent dans Finance.loanSchedule. */
"use strict";
window.LolaCredit = (() => {
  const euro = new Intl.NumberFormat("fr-FR", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const display = value => typeof value === "number" ? euro.format(value) : value;
  const rate = n => n.toLocaleString("fr-FR", { maximumFractionDigits: 6 }) + " %";
  const headings = ["Période", "Capital initial", "Capital amorti", "Intérêts", "Assurance", "Versé", "Capital final"];

  function schedule({ inputs: p, result: a }, held = false) {
    if (!a.debt) return null;
    const n = 12 * (held ? Math.min(p.horizon, p.years) : p.years);
    const loan = Finance.loanSchedule(a.debt, p.years, p.rate, p.insurance, p.insurance_on_balance, n);
    const block = (label, from, to) => [label, loan.balance[from],
      ...[loan.principal, loan.interest, loan.insurance, loan.service].map(x => Finance.sum(x.slice(from, to))),
      loan.balance[to]];
    const rows = step => Array.from({ length: n / step }, (_, i) =>
      block((step === 1 ? "Mois " : "An ") + (i + 1), i * step, (i + 1) * step));
    const scope = n < p.years * 12 ? "Détention" : "Prêt complet";
    const note = scope + " · " + n + " mois sur " + p.years * 12 + " · Taux fixe " + rate(p.rate) +
      " · Assurance " + rate(p.insurance) + " sur capital " + (p.insurance_on_balance ? "restant dû" : "initial") +
      ". Hors frais et remboursement anticipé. Simulation en euros, arrondis à l’affichage.";
    const totals = block("Ensemble", 0, n);
    return [12, 1].map(step => {
      const name = step === 12 ? "Annuités" : "Mensualités";
      return { name, title: "LOLA   /   " + name + " du crédit", note, headings,
        rows: rows(step), totals, widths: [15, 21, 21, 18, 17, 20, 21] };
    });
  }

  function table(s, rows = s.rows, last = true) {
    const line = row => "<tr>" + row.map((v,i) => i ? "<td>" + display(v) + "</td>" :
      '<th scope="row">' + v + '</th>').join("") + "</tr>";
    return `<table aria-label="${s.name} en euros"><thead><tr>
      ${s.headings.map(h=>'<th scope="col">'+h+'</th>').join("")}</tr></thead>
      <tbody>${rows.map(line).join("")}</tbody>${last ? "<tfoot>"+line(s.totals)+"</tfoot>" : ""}</table>`;
  }

  // Document autonome sans noms, revenus, identifiants ni bibliothèques distantes.
  function printView(s) {
    const w = window.open("", "_blank");
    if (!w) throw Error("Autorisez l’ouverture du document dans un nouvel onglet.");
    w.opener = null;
    const pages = Math.ceil(s.rows.length / 27);
    const length = Math.ceil(s.rows.length / pages);
    w.document.write(`<!doctype html><html lang="fr"><meta charset="utf-8"><title>LOLA · ${s.name}</title>
      <style>@page{size:A4 portrait;margin:13mm}*{box-sizing:border-box}
      body{margin:0;background:#f5f4ef;color:#183632;font:10pt Arial,sans-serif}
      button{display:block;margin:15px auto;padding:12px 20px;background:#17473e;color:white;border:0;border-radius:6px;cursor:pointer}
      section{max-width:210mm;margin:12px auto;background:white;padding:13mm;break-after:page}section:last-child{break-after:auto}
      h1{font:23pt Georgia,serif;margin:10px 0}header,footer{display:flex;justify-content:space-between;align-items:center}
      header b{letter-spacing:.2em;font: bold 15pt Georgia,serif}p,footer{font-size:9pt;color:#415d54;line-height:1.5}
      table{width:100%;border-collapse:collapse;font-size:8pt;font-variant-numeric:tabular-nums;margin:5mm 0}
      th,td{text-align:right;padding:1.6mm .9mm;border-bottom:1px solid #dae2de;white-space:nowrap}
      th:first-child{text-align:left}thead th{white-space:normal}tbody th{font-weight:400}
      thead,tfoot{background:#e7eee9;font-weight:700}tfoot{display:table-row-group}td:nth-child(6){font-weight:bold}
      @media print{button{display:none}body{background:white}section{margin:0;padding:0}*{print-color-adjust:exact}}</style>
      <button type="button">Imprimer ou enregistrer en PDF</button>
      ${Array.from({length:pages},(_,i)=>`<section><header><b>LOLA</b><span>Financement · ${i+1} / ${pages}</span></header>
        <h1>${s.name} et amortissement</h1><p>${s.note}</p>
        ${table(s,s.rows.slice(i*length,(i+1)*length),i===pages-1)}
        <footer>Versé = capital amorti + intérêts + assurance. Les soldes de capital ne se cumulent pas.</footer>
        <footer>Échéancier indicatif · Seule l’offre de la banque fait foi.</footer></section>`).join("")}</html>`);
    w.document.close();
    w.document.querySelector("button").onclick = () => w.print();
    w.focus();
  }

  function render(d, host = document.getElementById("credit-plan")) {
    // Restaurer les contrôles avant le calcul pour que les deux exports et la grille
    // utilisent le même horizon après un changement de prix ou de financement.
    const find = id => host.querySelector("#credit-" + id);
    const step = find("step")?.value, scope = find("scope")?.value;
    const { inputs:p, result:a } = d;
    host.innerHTML = `<h3>Échéancier du crédit</h3>`;
    if (!a.debt) {
      host.insertAdjacentHTML("beforeend", "<p>Achat sans emprunt · aucune échéance à amortir.</p>");
      return;
    }
    host.insertAdjacentHTML("beforeend", `<div class="plan-tools">
      <label>Présentation<select id="credit-step"><option value="0">Annuités</option><option value="1">Mensualités</option></select></label>
      <label>Période<select id="credit-scope"><option value="all">Prêt complet · ${p.years} ans</option>
      ${p.horizon < p.years ? '<option value="held">Détention · '+p.horizon+' ans</option>' : ''}</select></label>
      <button type="button" class="button-primary" id="credit-xlsx">Télécharger Excel</button>
      <button type="button" id="credit-print">Imprimer / PDF</button></div>
      <p class="caption" id="credit-caption"></p>
      <div class="decision-grid" tabindex="0" role="region" aria-label="Échéancier défilant" id="credit-rows"></div>
      <p id="credit-total" aria-live="polite"></p>
      <details><summary>Comprendre les colonnes et les exports</summary>
      <p>Le capital initial de chaque ligne est celui du début de période. Le montant versé comprend le capital amorti, les intérêts et l’assurance. Le capital final est la dette encore due, avant un éventuel remboursement à la vente.</p>
      <p>Le classeur contient les deux fréquences sur la période choisie. Pour le PDF, imprimez la vue active au format A4. Les totaux utilisent les montants non arrondis. Le tableau de votre banque peut différer.</p>
      <a href="https://www.service-public.gouv.fr/particuliers/vosdroits/F16123" target="_blank" rel="noopener noreferrer">Service Public · Crédit immobilier à taux fixe</a></details>
      <p role="alert" id="credit-error"></p>`);
    if (step === "1") find("step").value = step;
    if (scope === "held" && p.horizon < p.years) find("scope").value = scope;
    let sheets, current;
    function refresh() {
      sheets = schedule(d, find("scope").value === "held");
      current = sheets[+find("step").value];
      find("rows").innerHTML = table(current);
      find("rows").scrollTop = 0;
      find("caption").textContent = current.note;
      const [, , , interest, insurance, , balance] = current.totals;
      find("total").textContent = "Intérêts et assurance sur la période · " + display(interest+insurance) +
        " €   /   Capital restant dû · " + display(balance) + " €";
    }
    find("step").onchange = find("scope").onchange = refresh;
    refresh();
    for (const key of ["xlsx","print"]) find(key).onclick = () => {
      find("error").textContent = "";
      try {
        if (key === "print") printView(current);
        else LolaWorkbook.download(sheets,"LOLA-credit-"+sheets[1].rows.length+"-mois");
      } catch (e) { find("error").textContent = e.message; }
    };
  }
  return Object.freeze({ schedule, render });
})();
