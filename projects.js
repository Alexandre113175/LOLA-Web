/* LOLA V7.0.0 · Simulations locales et fiche A4. Aucun résultat calculé n’est sauvegardé. */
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
  // Comparaison descriptive, jamais de classement automatique. Seule la durée
  // de détention de B est recalée, les crédits et les régimes restent propres à chaque bien.
  function compare(a, b) {
    if (!a.price || !b.price)
      throw Error("Renseignez le prix du projet en cours ou choisissez une autre simulation.");
    const first = Finance.analyze(a);
    const second = Finance.analyze({ ...b, horizon: first.inputs.horizon });
    const notes = [];
    if (a.horizon !== b.horizon)
      notes.push("Durée initiale de B · " + years(b.horizon) + ". B est recalculée sur la durée de A.");
    if (a.afterTax !== b.afterTax)
      notes.push("Modes fiscaux différents. Les gains ne sont pas directement comparables.");
    if (a.sell !== b.sell)
      notes.push("Une seule hypothèse inclut la revente. La valeur conservée exclut les coûts de cession.");
    if (first.result.equity !== second.result.equity)
      notes.push("Les apports diffèrent. Aucun placement du capital disponible n’est supposé.");
    if (a.required_return !== b.required_return)
      notes.push("Les VAN utilisent des rendements cibles différents.");
    return { first, second, notes };
  }

  function renderComparison() {
    const host = $("saved-report");
    host.replaceChildren();
    if (!left.value) return;
    try {
      const { first, second, notes } = compare(snapshot(left.value).inputs, snapshot(right.value).inputs);
      const records = [first, second];
      const rows = [];
      function metric(label, get, key = false) {
        rows.push(
          `<tr class="${key ? "key-result" : ""}"><th scope="row">${label}</th>${records.map((d) => `<td>${escape(get(d.result, d.inputs, d))}</td>`).join("")}</tr>`,
        );
      }
      metric("Prix", (a) => money(a.price));
      metric("Coût total initial", (a) => money(a.total));
      metric("Apport", (a) => money(a.equity));
      metric("Emprunt", (a) => money(a.debt));
      metric("Durée du prêt", (a, p) => (a.debt ? years(p.years) : "—"));
      metric("Taux hors assurance", (a, p) => (a.debt ? percent(p.rate) : "—"));
      metric("Loyer mensuel HC", (_, p) => money(p.rent));
      metric("Vacance par an", (_, p) => number(p.vacancy) + " mois");
      metric("Évolution du prix par an", (_, p) => percent(p.growth));
      metric("Sortie", (_, p) => (p.sell ? "Vente" : "Conservation"));
      metric("Fiscalité", (_, p) => title(p));
      metric("Impôts du projet", (a, p) => (p.afterTax ? money(a.taxTotal) : "Exclus"));
      metric("Valeur nette à la sortie", (a) => money(a.exit));
      metric("Gain net", (a) => signed(a.gain), true);
      metric("Premier seuil", threshold);
      metric("TRI investisseur", irr);
      metric("Rendement cible", (_, p) => percent(p.required_return));
      metric("VAN", (a) => signed(a.van));
      metric("Cash-flow / mois · an 1", (a) => signed(a.cf_month), true);
      metric("Pic d’effort", (a) => money(a.worst_effort));
      metric(
        "Points à vérifier",
        (_, p, d) => LolaScenarios.assess(d).notes.join(" · ") || "Dans les repères testés",
      );
      const heading = `Enrichissement net à ${years(first.inputs.horizon)}`;
      host.innerHTML = `<h3>${heading}</h3>
        <div class="pair-names">
          <p><span><b>A</b> · ${escape(left.selectedOptions[0].text)}</span><strong>${signed(first.result.gain)}</strong></p>
          <p><span><b>B</b> · ${escape(right.selectedOptions[0].text)}</span><strong>${signed(second.result.gain)}</strong></p>
        </div>
        ${notes.length ? `<p class="library-warning">${escape(notes.join(" "))}</p>` : ""}
        <table class="variant-table" aria-label="${heading}"><thead><tr><th scope="col">Indicateur</th><th scope="col">A</th><th scope="col">B</th></tr></thead>
        <tbody>${rows.join("")}</tbody></table>
        <p class="caption">Les hypothèses personnelles et les flux d’épargne restent propres à chaque simulation. Le seuil suppose une vente hypothétique. Les estimations fiscales dépendent du foyer enregistré.</p>`;
    } catch (e) {
      host.textContent = "Comparaison indisponible. " + e.message;
    }
  }

  function edit(mode) {
    action = mode;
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
    if (mode !== "save") {
      name.focus();
      name.select();
    }
  }
  function refresh(id = left.value, other = right.value) {
    const items = store.listProjects();
    left.replaceChildren();
    right.replaceChildren(new Option("Projet en cours", ""));
    $("saved-projects").hidden = !items.length;
    if (!items.length) {
      report("Aucune simulation nommée sur cet appareil.");
      $("saved-report").replaceChildren();
      return;
    }
    for (const item of items) left.add(new Option(item.name, item.id));
    if (items.some((item) => item.id === id)) left.value = id;
    for (const item of items) if (item.id !== left.value) right.add(new Option(item.name, item.id));
    if (other !== left.value && items.some((item) => item.id === other)) right.value = other;
    renderComparison();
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
  function openLibrary() {
    edit("save");
    library.showModal();
    library.scrollTop = 0;
    $("saved-projects").hidden = true;
    refresh();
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
  $("snapshot").addEventListener("submit", guard(save));
  left.addEventListener(
    "change",
    guard(() => refresh()),
  );
  right.addEventListener("change", guard(renderComparison));
  $("load-saved").onclick = guard(openSaved);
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
    const brand = `<div class="sheet-brand"><strong>LOLA</strong><span class="sheet-ref"></span><span>${date} · V7.0.0<span class="sheet-index"></span></span></div>`;
    // N’imprimer que les hypothèses du bien. Un zéro peut être intentionnel.
    const zeros = app.reviewFields(p, a).filter(([key]) => key !== "salary").map(([, label]) => label);
    const caution = zeros.length
      ? `<p class="sheet-caution"><b>Estimation provisoire · À vérifier</b> — ${escape(zeros.join(", "))} à zéro.</p>`
      : "";
    const target = LolaScenarios.assess(d).objective ? "atteint" : "non atteint";
    const kpis = [
      ["Enrichissement net", signed(a.gain)],
      ["Cash-flow / mois · an 1", signed(a.cf_month)],
      ["TRI investisseur", irr(a)],
      ["Revente à l’équilibre", threshold(a)],
    ];
    return `<section class="sheet-page decision-page">${brand}
      <h2>Investissement locatif à ${span}</h2>
      <p>${escape(mode)} · ${p.sell ? "Revente à terme" : "Conservation du bien"}</p>
      ${caution}
      <dl class="sheet-totals">${kpis.map(([label, value]) => `<div><dt>${label}</dt><dd>${escape(value)}</dd></div>`).join("")}</dl>
      <div class="sheet-verdict">
        <div><b>Objectif de ${percent(p.required_return)} par an ${target}</b>
          <p>${p.growth ? "À prix stable, " + (flat.gain < a.gain ? "le gain baisse de " : "le gain augmente de ") + money(Math.abs(flat.gain - a.gain)) + "." : "Le prix du bien est supposé stable."}</p>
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
        <p>Équilibre au premier mois de revente sans perte nominale. ${p.sell ? "" : "La valeur conservée ne déduit ni frais ni fiscalité de cession. "}La VAN actualise les flux au taux cible. ${Number.isFinite(a.irr) ? "Le TRI annualise les flux mensuels investis." : escape(a.irr_status)}</p>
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
      if (id === "sheet") {
        clearPrint();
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
  window.LolaProjects = Object.freeze({ compare, sheetHTML, expenseReport, precise, printDocument });
});
