/* LOLA V6.7.1 · Simulations locales et fiche A4. Aucun résultat calculé n’est sauvegardé. */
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
    const cents = new Intl.NumberFormat("fr-FR", { style: "currency", currency: "EUR" });
    const precise = (v) => cents.format(Math.abs(v) < 0.005 ? 0 : v);
    function block(heading, rows) {
      return `<section><h3>${heading}</h3><dl>${rows.map(([label, value]) => `<div><dt>${label}</dt><dd>${escape(value)}</dd></div>`).join("")}</dl></section>`;
    }
    const assumptions = block("01 · Acquisition et financement", [
      ["Prix du bien", money(a.price)],
      ["Frais d’achat et agence", money(a.notary + a.agency)],
      ["Travaux et mobilier", money(a.works + a.furniture)],
      ["Frais bancaires", money(a.bank)],
      ["Apport / emprunt", money(a.equity) + " / " + money(a.debt)],
      [
        "Prêt · durée et taux hors assurance",
        a.debt ? years(p.years) + " · " + percent(p.rate) : "Sans emprunt",
      ],
      ["Mensualité initiale assurée", money(a.payment + a.ins)],
      ["Coût initial total", money(a.total)],
    ]);
    const operatingRows = block("02 · Exploitation", [
      ["Loyer mensuel hors charges", money(p.rent)],
      ["Vacance par an", number(p.vacancy) + " mois"],
      ["Évolution loyers / charges par an", percent(p.rent_growth) + " / " + percent(p.cost_growth)],
      ["Rentabilité brute sur coût immobilier", percent(a.gross_yield)],
      ["Loyers cumulés", money(a.rent_total)],
      ["Charges et travaux sur la durée", money(operating)],
      ["Intérêts et assurance sur la durée", money(a.interest_paid + a.insurance_paid)],
      ["Pic d’effort mensuel", money(a.worst_effort)],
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
    const bridge = block("04 · Bilan investisseur", [
      ["Impôts locatifs cumulés¹", p.afterTax ? money(a.taxTotal - a.saleTax) : "Exclus"],
      ["Fiscalité totale du projet¹", p.afterTax ? money(a.taxTotal) : "Exclue"],
      ["Trésorerie distribuée", money(a.distributions)],
      ["Efforts cumulés hors apport", money(a.effort)],
      ["Flux nets cumulés", signed(flow)],
      ["VAN à " + percent(p.required_return) + " par an", signed(a.van)],
      ["Gain à prix stable", signed(flat.gain)],
    ]);
    const date = new Date().toLocaleDateString("fr-FR");
    const kpis = [
      ["Enrichissement net", signed(a.gain)],
      ["Cash-flow / mois · an 1", signed(a.cf_month)],
      ["TRI investisseur", irr(a)],
      ["Premier seuil", threshold(a)],
    ];
    return `<div class="sheet-brand"><strong>LOLA</strong><span>${date} · V6.7.1</span></div>
      <h2>Investissement locatif à ${span}</h2>
      <p>${escape(mode)} · ${p.sell ? "Revente à terme" : "Conservation du bien"}</p>
      <dl class="sheet-totals">${kpis.map(([label, value]) => `<div><dt>${label}</dt><dd>${escape(value)}</dd></div>`).join("")}</dl>
      <div class="sheet-grid">${assumptions}${operatingRows}${terminal}${bridge}</div>
      <section class="sheet-equation">
        <h3>${LolaScenarios.assess(d).objective ? "Rendement cible atteint" : "Rendement cible non atteint"} · ${percent(p.required_return)} par an</h3>
        <p>${exit} + flux nets cumulés − apport = enrichissement net</p>
        <strong>${precise(a.exit)} ${flow < 0 ? "−" : "+"} ${precise(Math.abs(flow))} − ${precise(a.equity)} ≈ ${signed(a.gain)}</strong>
      </section>
      <div class="sheet-terms">
        <p>¹ Impôts déjà pris en compte dans les flux ou la cession lorsqu’ils sont simulés. ${method}</p>
        <p>Le seuil est la première vente hypothétique sans perte nominale. ${p.sell ? "" : "La valeur conservée ne déduit ni frais ni fiscalité de cession. "}La VAN actualise les flux au taux cible. ${Number.isFinite(a.irr) ? "Le TRI annualise les flux mensuels investis." : escape(a.irr_status)}</p>
        <p>Simulation indicative. Le gain est arrondi à l’euro après calcul. Ni rendement garanti ni accord de crédit. Budget et revenus personnels omis.</p>
      </div>`;
  }
  function openSheet() {
    try {
      $("sheet-content").innerHTML = sheetHTML(app.state.result);
      $("sheet").showModal();
      $("sheet").scrollTop = 0;
    } catch (e) {
      alert(e.message);
    }
  }
  $("close-sheet").onclick = () => $("sheet").close();
  $("print-sheet").onclick = () => window.print();
  for (const id of ["library", "sheet"])
    $(id).addEventListener("close", () => {
      if (id === "sheet") $("sheet-content").replaceChildren();
      if (origin?.getClientRects().length) origin.focus({ preventScroll: true });
    });
  for (const key of ["library", "sheet"]) {
    for (const prefix of ["open", "menu"]) {
      const trigger = $(prefix + "-" + key);
      trigger.onclick = () => {
        if (!app.applySettings()) return;
        origin = prefix === "open" ? trigger : $("files").querySelector("summary");
        $("files").open = false;
        if (key === "library") guard(openLibrary)();
        else openSheet();
      };
    }
  }
  window.LolaProjects = Object.freeze({ compare, sheetHTML });
});
