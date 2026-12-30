/* Villa Candia · ROMÉO. Rendu local. Aucune adresse, donnée bancaire ou
   donnée fiscale n’est envoyée aux services cartographiques. */
"use strict";
(() => {
  const $ = (id) => document.getElementById(id);
  const esc = Villa.esc;
  const euro = (v) => (Number.isFinite(v) ? (Math.round(v) || 0).toLocaleString("fr-FR") + " €" : "—");
  const sign = (v) => (v >= 0.5 ? "+" : "") + euro(v);
  const percent = (v) =>
    Number.isFinite(v) ? v.toLocaleString("fr-FR", { maximumFractionDigits: 2 }) + " %" : "—";

  const labelPlan = {
    unknown: "À confirmer",
    none: "Hors dispositif",
    psmv: "Plan de sauvegarde approuvé · 30 %",
    pvap: "Plan de valorisation approuvé · 22 %",
    dup: "Utilité publique en site protégé sans plan · 22 %",
  };
  const doc = "https://bofip.impots.gouv.fr/bofip/";
  const gpu = "https://www.geoportail-urbanisme.gouv.fr/";
  const service = "https://www.service-public.gouv.fr/particuliers/vosdroits/";
  const refs = [
    [
      "Périmètre et travaux",
      "BOFiP · champ d’application",
      doc + "1372-PGP.html/identifiant=BOI-IR-RICI-200-10-20240307",
    ],
    [
      "Conditions du bail",
      "BOFiP · location",
      doc + "8770-PGP.html/identifiant=BOI-IR-RICI-200-20-20170905",
    ],
    [
      "Taux, plafond et reports",
      "BOFiP · calcul",
      doc + "8771-PGP.html/identifiant=BOI-IR-RICI-200-30-20240307",
    ],
    [
      "Reprise et exceptions",
      "BOFiP · revente",
      doc + "8772-PGP.html/identifiant=BOI-IR-RICI-200-40-20170905",
    ],
    ["Justificatifs", "BOFiP · déclaration", doc + "8773-PGP.html/identifiant=BOI-IR-RICI-200-50-20170905"],
    ["Trouver la parcelle", "Géoportail", gpu + "map/"],
    ["Contacter le service urbanisme", "Géoportail", gpu + "faq/#faq_57"],
    [
      "Déchiffrer la carte",
      "Géoportail",
      gpu + "image/20_06_25_Tableau_nomenclature_SUP_code_alphanu_ordre_alpha.pdf",
    ],
    ["Encadrement des loyers", "Service Public", service + "F1314"],
    ["Plus-value immobilière", "Service Public", service + "F10864"],
  ];
  const questions = [
    [
      "Puis-je habiter le logement ?",
      "Non, pendant l’engagement. Le logement doit être loué nu à un tiers qui en fait sa résidence principale.",
      "Pour l’occuper ensuite, vérifiez aussi les règles de congé du bail en cours.",
      "Location",
      1,
    ],
    [
      "Puis-je louer à mes enfants ?",
      "Non. Sont exclus les membres de votre foyer fiscal, vos ascendants et vos descendants, même si votre enfant déclare ses revenus séparément.",
      "Vérifiez aussi l’identité de chaque titulaire du bail.",
      "Locataires",
      1,
    ],
    [
      "Le loyer est-il plafonné ?",
      "Le Malraux n’impose pas de plafond de loyer spécifique. Les règles locales d’encadrement des loyers peuvent toutefois limiter le montant demandé.",
      "Vérifiez la commune, le type de bail et, le cas échéant, le loyer de référence majoré.",
      "Encadrement",
      8,
    ],
    [
      "Puis-je emprunter pour acheter ?",
      "Oui. Les intérêts du prêt ne font pas partie des dépenses ouvrant droit à la réduction Malraux. Au régime réel, leur déduction des revenus fonciers suit les règles ordinaires.",
      "Chiffrez les mensualités et les intérêts pendant le chantier, avant le premier loyer.",
      "Dépenses",
      0,
    ],
    [
      "Et si le chantier prend du retard ?",
      "Le retard décale les loyers. Il ne prolonge pas automatiquement la période fiscale. Certaines interruptions, notamment pour force majeure, peuvent justifier une prolongation.",
      "Actualisez les dates de paiement et de livraison avec le maître d’œuvre.",
      "Délais",
      2,
    ],
    [
      "Puis-je investir via une SCI ?",
      "Oui, sous conditions, par exemple via une SCI non soumise à l’impôt sur les sociétés. La société s’engage à louer et les associés concernés à conserver leurs parts.",
      "Faites vérifier les statuts, la quote-part et la durée de conservation des parts.",
      "Détention",
      0,
    ],
    [
      "Puis-je aussi créer un déficit foncier ?",
      "Une même dépense ne peut ouvrir droit au Malraux et être déduite des revenus fonciers. Le dépassement du plafond ne rend pas les dépenses éligibles déductibles.",
      "Distinguez les charges de droit commun. En vente d’immeuble à rénover, les travaux du vendeur ont un traitement particulier.",
      "Non-cumul",
      2,
    ],
    [
      "Que se passe-t-il si mon impôt baisse ?",
      "Si votre impôt est insuffisant, le solde de la réduction peut être imputé sur les trois années suivantes. Les reports les plus anciens passent en premier. Le reliquat expire ensuite.",
      "Testez une baisse de revenus avant de retenir la réduction théorique dans votre budget.",
      "Reports",
      2,
    ],
    [
      "Puis-je revendre avant neuf ans ?",
      "Une vente anticipée entraîne en principe la reprise de la réduction. Des exceptions existent, notamment en cas de décès, de licenciement ou de certaines invalidités.",
      "Faites vérifier votre situation avant de vendre. Les neuf ans partent de la prise d’effet du premier bail.",
      "Reprise",
      3,
    ],
    [
      "Comment sera imposée la plus-value ?",
      "La fin de l’engagement n’exonère pas la revente. En détention directe, le calcul part du prix de vente corrigé et du prix d’acquisition fiscal, avec les abattements et exonérations applicables.",
      "Le traitement des travaux varie selon le montage. Faites valider le prix de revient par le notaire.",
      "Plus-value",
      9,
    ],
  ];
  function table(headers, rows) {
    return `<div class="scroll" tabindex="0" role="region" aria-label="Tableau · ${esc(headers[0])}"><table><thead><tr>${headers.map((x) => `<th scope="col">${esc(x)}</th>`).join("")}</tr></thead><tbody>${rows.map((row) => "<tr>" + row.map((v, i) => (i ? `<td>${esc(v)}</td>` : `<th scope="row">${esc(v)}</th>`)).join("") + "</tr>").join("")}</tbody></table></div>`;
  }
  const stats = (rows) =>
    `<div class="stats">${rows.map(([k, v]) => `<div>${esc(k)}<strong>${esc(v)}</strong></div>`).join("")}</div>`;
  const lines = (items) =>
    `<div class="numbers">${items.map(([a, b]) => `<div><span>${esc(a)}</span><b>${esc(b)}</b></div>`).join("")}</div>`;
  $("faq").innerHTML = questions
    .map(
      ([q, a, b, label, id]) =>
        `<details name="question"><summary>${esc(q)}</summary><p>${esc(a)}</p><p><strong>En pratique</strong> · ${esc(b)}</p><div class="links"><a data-ref="${id}">${id < 5 ? "BOFiP" : "Service Public"} · ${esc(label)} ↗</a></div></details>`,
    )
    .join("");
  $("references").innerHTML = refs
    .map(([title, source], id) => `<a data-ref="${id}">${title}<span>${source} ↗</span></a>`)
    .join("");
  document.querySelectorAll("[data-ref]").forEach((a) => {
    a.href = refs[a.dataset.ref][2];
    a.target = "_blank";
    a.rel = "noopener noreferrer";
  });
  let timer;
  function notify(s) {
    clearTimeout(timer);
    $("message").textContent = s;
    timer = setTimeout(() => ($("message").textContent = ""), 4000);
  }
  $("copy").onclick = async () => {
    const node = document.querySelector("blockquote");
    try {
      await navigator.clipboard.writeText(node.textContent);
      notify("Demande copiée.");
    } catch {
      const r = document.createRange();
      r.selectNodeContents(node);
      getSelection().removeAllRanges();
      getSelection().addRange(r);
      notify("Texte sélectionné. Choisissez Copier.");
    }
  };
  // Le cas de Bordeaux reste fixe pendant les essais du lecteur.
  let parts = 1,
    trial = null,
    estimatedIncome = null,
    salaryData = null;
  const transfer = Malraux.example();
  function perspectives(p) {
    // Même chantier dans les trois colonnes. Aucun déficit de travaux de substitution.
    const all = [
      { taxed: false },
      { taxed: true, verified: false, illustration: false },
      { taxed: true },
    ].map((flags) => Malraux.project({ ...p, ...flags }));
    const row = (name, read) => [name, ...all.map(read)];
    const labels = ["Avant impôt", "Après impôt, hors Malraux", "Après impôt, avec Malraux"];
    const metrics = [
      row("Gain net à la revente", (a) => sign(a.gain)),
      row("TRI investisseur", (a) => percent(a.irr)),
      row("Effort moyen par mois", (a) => euro(a.effort)),
      row("Première revente sans perte", (a) => termText(a.be)),
    ];
    const compact = metrics
      .map(
        ([k, ...values]) =>
          `<section><h4>${k}</h4>${lines(labels.map((label, j) => [label, values[j]]))}</section>`,
      )
      .join("");
    return `<div class="views28"><h3>Trois lectures à ${p.years} ans</h3>${table(["Indicateur", ...labels], metrics)}<div class="viewsMobile28">${compact}</div><p class="caption">Même bien, même prêt et même date de revente. Après impôt, le calcul intègre la fiscalité des loyers et de la vente. Seule la réduction utilisée distingue les deux dernières estimations.</p></div>`;
  }
  function startLesson() {
    const a = Malraux.project(transfer),
      r = a.advantage;
    $("storyNumbers").innerHTML = lines([
      ["Prix d’achat", euro(transfer.price)],
      ["Travaux éligibles", euro(transfer.works)],
      ["Total hors frais", euro(transfer.price + transfer.works)],
    ]);
    $("sideStory").innerHTML = lines([
      ["Achat", euro(transfer.price)],
      ["Travaux", euro(transfer.works)],
      ["Impôt par an", euro(transfer.ir)],
    ]);
    $("storyYears").innerHTML =
      '<div class="annual28">' +
      r.rows
        .slice(0, 4)
        .map(
          (v, i) =>
            `<div><b>${transfer.year + i}</b><span>Réduction utilisée<strong>${euro(v.used)}</strong></span><span>Impôt restant<strong>${euro(transfer.ir - v.used)}</strong></span><span>Réduction reportée<strong>${euro(v.carry)}</strong></span></div>`,
        )
        .join("") +
      "</div>";
    $("brackets28").innerHTML = table(
      ["Impôt par an", "Réduction utilisée", "Réduction perdue"],
      [5000, 10000, 13500, 15000, 20000].map((ir) => {
        const s = Malraux.relief([transfer.p1], a.taxRate, ir);
        return [ir, s.used, s.expired].map(euro);
      }),
    );
    $("net27").innerHTML = lines([
      ["Gain net hors Malraux", sign(a.gainWithout)],
      ["Réduction utilisée", sign(a.saving)],
      ["Gain net à la revente", sign(a.gain)],
    ]);
    $("reading27").textContent =
      `Sans la réduction, Alexandre perdrait ${euro(-a.gainWithout)}. Avec elle, le rendement annualisé atteint ${percent(a.irr)}. Le mois le plus exigeant lui demande ${euro(a.peak)}. Peut-il le financer avant le premier loyer ?`;
    $("views28").innerHTML = perspectives(transfer);
    $("resetGuide").onclick();
  }
  function paymentCase(amounts, rate, capacity) {
    const r = Malraux.relief(amounts, rate, capacity);
    let lo = 0,
      hi = r.right;
    while (lo < hi) {
      const mid = Math.floor((lo + hi) / 2);
      if (Malraux.relief(amounts, rate, mid).expired > 0) lo = mid + 1;
      else hi = mid;
    }
    return { r, rate, threshold: lo };
  }
  function guideExample() {
    trial = null;
    const paid = $("amount").valueAsNumber,
      available = $("capacity").valueAsNumber;
    const rates =
      $("rate").value === "both" ? [22, 30] : [$("rate").value === "dup" ? 22 : Number($("rate").value)];
    for (const id of ["example", "distribution", "example-table", "schedule27", "transfer27"])
      $(id).replaceChildren();
    $("prefill28").disabled = true;
    if (![paid, available].every((n) => Number.isSafeInteger(n) && n >= 0 && n <= 1e8)) {
      $("example").textContent = "Indiquez deux montants en euros entiers de 0 à 100 000 000 €.";
      return;
    }
    const first = Math.round((paid * 5) / 9);
    const calendars = [[paid], [first, paid - first]];
    const amounts = calendars[parts - 1];
    const cases = rates.map((rate) => paymentCase(amounts, rate, available));
    $("distribution").textContent =
      parts === 1
        ? `${euro(paid)} en 2027.`
        : `Hypothèse de ${euro(first)} en 2027 et ${euro(paid - first)} en 2028. Modifiable dans Projet.`;
    $("example").innerHTML =
      cases
        .map(
          ({ r, rate, threshold }) =>
            `<section><span>Réduction utilisée à ${rate} %</span><strong>${euro(r.used)}</strong>${lines([
              ["Réduction théorique", euro(r.right)],
              ["Réduction perdue", euro(r.expired)],
            ])}<p>${r.right ? "Pour tout utiliser, il faut au moins " + euro(threshold) + " d’impôt disponible par an à montant constant." : "Aucune réduction pour ces dépenses."}</p></section>`,
        )
        .join("") + (paid > Malraux.cap ? "<p>Seuls les premiers 400 000 € sont retenus.</p>" : "");
    $("example-table").innerHTML = table(
      ["Réduction utilisée", "Un an", "Deux ans"],
      rates.map((rate) => [
        rate + " %",
        ...calendars.map((c) => euro(Malraux.relief(c, rate, available).used)),
      ]),
    );
    $("schedule27").innerHTML = cases
      .map(
        ({ rate, r }) =>
          `<h4>Années des revenus · ${rate} %</h4>${table(
            ["Année", "Théorique", "Utilisée", "Reportée", "Perdue"],
            r.rows.map((v, i) => [transfer.year + i, ...[v.right, v.used, v.carry, v.expired].map(euro)]),
          )}`,
      )
      .join("");
    trial = {
      works: paid,
      p1: amounts[0],
      p2: amounts[1] || 0,
      ir: available,
      plan: { both: "unknown", 30: "psmv", 22: "pvap", dup: "dup" }[$("rate").value],
    };
    $("prefill28").disabled = false;
    $("transfer27").textContent =
      "Nouveau dossier avant impôt. Vérifiez le périmètre et complétez le financement." +
      (trial.plan === "unknown" ? " Le périmètre reste à confirmer." : "");
  }
  function splitPayments(count) {
    parts = count;
    document
      .querySelectorAll("[data-parts]")
      .forEach((b) => b.setAttribute("aria-pressed", String(+b.dataset.parts === count)));
    guideExample();
  }
  $("resetGuide").onclick = () => {
    $("amount").value = transfer.works;
    $("capacity").value = transfer.ir;
    $("rate").value = Malraux.rates[transfer.plan];
    $("helper28").open = false;
    $("family28").value = "single";
    $("kids28").value = 0;
    $("wage28").value = $("partner28").value = "";
    estimateIncome();
    splitPayments(1);
  };
  document
    .querySelectorAll("[data-parts]")
    .forEach((b) => (b.onclick = () => splitPayments(+b.dataset.parts)));
  for (const k of ["amount", "capacity", "rate"]) $(k).addEventListener("input", guideExample);
  function estimateIncome() {
    const family = $("family28").value,
      couple = family === "couple";
    $("spouse28").hidden = !couple;
    $("copyBox28").hidden = true;
    $("copyIncome28").checked = false;
    estimatedIncome = null;
    salaryData = null;
    $("apply28").disabled = true;
    const wage = $("wage28").valueAsNumber,
      children = $("kids28").valueAsNumber,
      partner = couple ? $("partner28").valueAsNumber : 0;
    if (
      ![wage, children, partner].every((v) => Number.isSafeInteger(v) && v >= 0 && v <= 1e8) ||
      children > 20
    ) {
      $("incomeResult28").textContent =
        "Complétez les salaires annuels en euros entiers et le nombre d’enfants.";
      return;
    }
    try {
      salaryData = { family, wage, children, partner, incomeMode: "home" };
      estimatedIncome = Fiscality.incomeTax(Fiscality.household({ family, wage, children, partner })).tax;
      $("incomeResult28").textContent = "Impôt annuel estimé sur salaires seuls · " + euro(estimatedIncome);
      $("apply28").disabled = false;
    } catch (error) {
      $("incomeResult28").textContent = error.message;
    }
  }
  $("helper28").addEventListener("input", estimateIncome);
  $("apply28").onclick = () => {
    if (estimatedIncome === null) return;
    $("copyBox28").hidden = false;
    $("capacity").value = estimatedIncome;
    guideExample();
    $("helper28").open = false;
    $("capacity").focus();
    notify("Estimation sur salaires reprise. Affinez-la avec les loyers dans Projet.");
  };
  $("capacity").addEventListener("input", () => {
    $("copyIncome28").checked = false;
    $("copyBox28").hidden = true;
  });
  $("prefill28").onclick = () => {
    if (
      !trial ||
      !confirm(
        "Créer un dossier avec ces travaux, ces paiements et cet impôt annuel ? La saisie en cours sera remplacée. Les simulations enregistrées sont conservées. Vous devrez confirmer le secteur et la fiscalité.",
      )
    )
      return;
    replace(
      {
        ...blank(),
        ...trial,
        year: 2027,
        verified: false,
        illustration: false,
        incomeMode: "manual",
        ...($("copyIncome28").checked ? salaryData : {}),
      },
      false,
      true,
    );
    $("chantier").open = true;
    notify("Saisissez le prix du bien. Seules les dépenses éligibles ont été reprises dans les travaux.");
    dirty = true;
  };

  const toggleContents = (open) => {
    $("contentsToggle").setAttribute("aria-expanded", String(open));
    $("contentsToggle").querySelector("span").textContent = open ? "−" : "＋";
  };
  $("contentsToggle").onclick = () =>
    toggleContents($("contentsToggle").getAttribute("aria-expanded") !== "true");
  const guideChapters = [...document.querySelectorAll("#menu a")].map((link) => ({
    link,
    block: $(link.hash.split("/")[1]),
  }));
  function markChapter() {
    if ($("malraux").hidden) return;
    const cutoff = document.querySelector("header").offsetHeight + Math.min(innerHeight * 0.28, 225);
    let active =
      guideChapters.filter((c) => c.block.getBoundingClientRect().top <= cutoff).at(-1) || guideChapters[0];
    if (window.innerHeight + window.scrollY >= document.documentElement.scrollHeight - 4)
      active = guideChapters.at(-1);
    $("bookmark28").hidden = ["simuler", "questions", "sources"].includes(active.block.id);
    for (const c of guideChapters) {
      if (c === active) c.link.setAttribute("aria-current", "location");
      else c.link.removeAttribute("aria-current");
    }
  }
  let pending = false;
  function queueChapter() {
    if (pending || $("malraux").hidden) return;
    pending = true;
    requestAnimationFrame(() => {
      pending = false;
      markChapter();
    });
  }
  window.addEventListener("scroll", queueChapter, { passive: true });
  window.addEventListener("resize", queueChapter);
  $("verifyOpen").setAttribute("aria-expanded", "false");
  $("verifyOpen").setAttribute("aria-controls", "verification");
  $("verifyOpen").onclick = () => {
    const opening = $("verification").hidden;
    $("verification").hidden = !opening;
    $("verifyOpen").setAttribute("aria-expanded", String(opening));
    $("verifyOpen").textContent = opening
      ? "Fermer la vérification ↑"
      : "Vérifier une adresse et préparer ma demande →";
    if (opening) $("town27").focus();
  };
  const enquiry = document.querySelector("#verification blockquote");
  const original = enquiry.textContent.replace(/\s+/g, " ").trim();
  $("verification").addEventListener("input", (e) => {
    const loc = [$("street27").value.trim(), $("town27").value.trim()].filter(Boolean).join(", ");
    const parcel = $("parcel27").value.trim();
    enquiry.textContent = original
      .replace("[adresse]", () => loc || "[adresse]")
      .replace("[section et numéro]", () => parcel || "[section et numéro]");
    if (e.target.type !== "checkbox")
      $("verification")
        .querySelectorAll('input[type="checkbox"]')
        .forEach((n) => (n.checked = false));
    const checked = [...$("verification").querySelectorAll('input[type="checkbox"]')].map((n) => n.checked);
    $("proofStatus").textContent = !checked[0]
      ? "Non étudié"
      : !checked[1]
        ? "Périmètre identifié"
        : !checked[2]
          ? "Documents à confirmer"
          : "Conditions déclarées vérifiées · à faire valider par un professionnel";
  });
  function goProject(block) {
    if (tab === "projet") {
      if (block) focusSection(block);
      return;
    }
    if (block) window.addEventListener("hashchange", () => focusSection(block), { once: true });
    location.hash = "projet";
  }
  $("take27").onclick = () => {
    if (!transfer) return;
    if (
      !confirm(
        "Ouvrir la simulation fictive de Bordeaux avec les montants du guide ? Elle remplacera votre saisie en cours. Les dossiers enregistrés seront conservés.",
      )
    )
      return;
    replace(transfer, true, true);
  };
  function ownProject(income) {
    if (demo) {
      if (!confirm("Quitter l’exemple et ouvrir un projet personnel vierge ?")) return;
      replace(blank(), false, true);
    }
    if (
      income &&
      el("incomeMode").value !== "home" &&
      !confirm(
        "Passer au calcul de l’impôt du foyer pour ce projet ? Vous pourrez revenir à la saisie manuelle.",
      )
    )
      return;
    if (income) {
      el("incomeMode").value = "home";
      el("taxed").checked = true;
      $("fields").dispatchEvent(new Event("input"));
    }
    $("chantier").open = true;
    goProject(income ? "revenus" : null);
  }
  $("start27").onclick = () => ownProject(false);
  $("income27").onclick = () => ownProject(true);
  $("compare27").onclick = () => $("clone").click();

  const blank = () => ({ ...Malraux.defaults, taxed: false, feeMode: "rate", incomeMode: "home" });
  let draft = blank(),
    result = null,
    problem = "",
    tab = "",
    demo = false,
    dirty = false;
  const field = (key, label, min = 0, max = 1e9, step = "any") =>
    `<label>${label}<input type="number" name="${key}" min="${min}" max="${max}" step="${step}" inputmode="${step === 1 ? "numeric" : "decimal"}"></label>`;
  const options = (items, value) =>
    Object.entries(items)
      .map(
        ([id, t]) =>
          `<option value="${esc(id)}" ${String(value) === id ? "selected" : ""}>${esc(t)}</option>`,
      )
      .join("");
  const select = (key, label, items) =>
    `<label>${label}<select name="${key}">${options(items)}</select></label>`;
  const detail = (title, s, open = false) =>
    `<details ${open ? "open" : ""}><summary>${title}</summary>${s}</details>`;
  const grid = (...s) => '<div class="grid">' + s.join("") + "</div>";
  const method = `<p>France, détention directe et location nue en résidence principale. Achat et autorisation en janvier. Montants nominaux, droit constant. Hors SCI, VIR et exceptions. La vérification de l’éligibilité vous appartient.</p>
<p>Travaux et crédit mobilisés dès l’achat. Les paiements annuels servent uniquement à calculer la réduction. Jusqu’au bail, seule la provision avant bail s’ajoute au prêt et aux travaux ponctuels. Après le bail, vacance et indexations suivent les années civiles de LOLA.</p>
<p>Impôt locatif lissé sur l’année, par tranche ou par différence d’impôt du foyer (barème 2026 sur les revenus 2025). Au réel, charges courantes supposées déductibles et forfait de 20 € par local comme dans LOLA. Charges complémentaires, frais avant bail, travaux et charges de vacance exclus des déductions. Le même chantier n’ouvre pas deux avantages.</p>
<p>Impôt disponible avant crédits remboursables et après autres réductions, estimé chaque année en mode foyer, fixe en mode manuel. Réduction reçue par convention en juillet N+1. Revente avant neuf ans de bail simulée sans avantage, hors reprise détaillée et pénalités.</p>
<p>Valeur restaurée à livraison puis évolution annuelle. Plus-value estimée sur le prix des murs et les forfaits LOLA. Aucune valeur de sortie estimée en cours de chantier. Le TRI annualise les flux réels de la simulation, apport et sortie compris.</p>`;
  const tick = (k, label) => `<label class="tick"><input type="checkbox" name="${k}">${label}</label>`;
  const group = (id, n, label, html) =>
    `<details class="fold" id="${id}"><summary><span><small>${n} /</small> ${label}<span id="hint-${id}"></span></span></summary>${html}</details>`;
  const sub = (k, title) =>
    `<button type="button" class="jump" data-focus="${k}">${title} <span>↓</span></button>`;
  const f = field,
    annual = (k, label) => f(k, label + " (€/an)"),
    monthly = (k, label) => f(k, label + " (€/mois)"),
    pct = (k, label) => f(k, label + " (%)", 0, 100),
    growth = (k, label) => f(k, label + " (%/an)", -50, 50),
    integer = (k, label, a, b) => f(k, label, a, b, 1);
  function taxSwitch(p) {
    return `<div class="switcher" role="group" aria-label="Fiscalité"><button type="button" data-tax="0" aria-pressed="${!p.taxed}">Avant impôt</button><button type="button" data-tax="1" aria-pressed="${p.taxed}">Après impôt</button></div>`;
  }
  $("fields").innerHTML = `<section class="base">
    <div class="title"><h1>Les essentiels</h1><button type="button" id="save" class="outline">Enregistrer</button></div>
    <div class="mini"><span>Location nue · Malraux</span><button type="button" data-focus="chantier" id="edit-plan"></button></div>
    <div id="loanBar"></div>
    ${grid(f("price", "Prix d’achat des murs (€)"), monthly("rent", "Loyer hors charges"), f("equity", "Apport personnel (€)"), f("works", "Travaux nets d’aides (€)"), integer("term", "Durée du crédit (ans)", 1, 50), pct("rate", "Taux nominal annuel"))}
    ${sub("bien-projet", "Continuer avec le bien")}
    <div class="row"><button id="demo" type="button">Charger un exemple</button><button type="button" id="clone">Reprendre LOLA</button><button type="button" id="new">Nouveau projet</button></div>
    </section>
    <h2>Affiner mon projet</h2>
    ${group(
      "bien-projet",
      "01",
      "Le bien",
      `<label>Nom du projet<input name="name" maxlength="70" placeholder="Ville · quartier ou référence"></label>
    <label>Commune ou arrondissement<input name="city" maxlength="110" list="cities" autocomplete="off"></label><datalist id="cities"></datalist>
    ${grid(select("propertyType", "Type de bien", { A: "Appartement", M: "Maison" }), f("surface", "Surface habitable (m²)"))}
    ${grid(select("dpe", "DPE avant travaux", Object.fromEntries(["", "A", "B", "C", "D", "E", "F", "G"].map((k) => [k, k || "À renseigner"]))), f("referenceSqm", "Ventes comparables (€/m²)"), f("market_before_works", "Valeur avant travaux (€)"), f("furniture", "Équipements hors travaux (€)"))}
    <p class="hint">Location nue. Équipements exclus de la réduction. Vérifiez la décence du logement et le <a href="https://www.service-public.gouv.fr/particuliers/vosdroits/F16096" target="_blank" rel="noopener">DPE après travaux ↗</a>.</p>
    <p id="localInfo" class="hint"></p>
    ${grid(select("feeMode", "Frais de notaire", { rate: "Taux sur les murs", amount: "Montant fixe" }), pct("notary", "Taux de frais"), f("fees", "Frais fixes (€)"), f("agency", "Agence hors prix (€)"), f("value", "Valeur à livraison (€)"))}
    <div id="feeHelp"></div>
    <p class="hint">Sans estimation à livraison, le prix des murs est conservé. Ne saisissez pas deux fois les frais d’agence ou de banque.</p>
    ${sub("chantier", "Préciser le chantier")}`,
    )}
    ${group(
      "chantier",
      "02",
      "Chantier et Malraux",
      `${grid(integer("year", "Année d’achat", 2017, 2100), integer("duration", "Chantier (mois)", 1, 48), integer("wait", "Délai avant bail (mois)", 0, 12), monthly("chargeWork", "Charges avant bail"))}
    <p class="hint">Avant le bail, regroupez ici toutes les charges du bien, hors prêt. Les charges de location prennent ensuite le relais.</p>
    ${select("plan", "Périmètre du bien", labelPlan)}
    <a href="#malraux/bien">Comment vérifier la parcelle ?</a>
    ${tick("verified", "J’ai vérifié le périmètre, la restauration complète autorisée et les conditions du bail.")}
    <p class="note" id="illustration27" hidden>Exemple fictif. Le taux du scénario est une hypothèse. Pour étudier votre bien, choisissez « Nouveau projet ».</p><h3>Paiements éligibles</h3><p class="hint">Part des travaux déjà budgétés, nette d’aides. Laissez à zéro les années sans paiement.</p>
    ${grid(...[1, 2, 3, 4].map((y) => f("p" + y, "Année " + y + " (€)")))}
    ${f("previous", "Plafond déjà consommé sur la période (€)", 0, 400000)}
    <p id="impact"></p>${sub("locatif", "Préciser la location")}`,
    )}
    ${group(
      "locatif",
      "03",
      "La location",
      `${grid(f("vacancy", "Vacance (mois/an)", 0, 12), growth("rent_growth", "Évolution du loyer"), monthly("costs", "Charges non récupérables"), annual("tax", "Taxe foncière nette"), annual("upkeep", "Entretien"), annual("pno", "Assurance propriétaire"), pct("management", "Gestion"), pct("gli", "Garantie loyers impayés"), annual("extra_annual", "Autres dépenses"), monthly("vacancy_charges", "Surcoût en vacance"), growth("cost_growth", "Évolution des charges"))}
    ${tick("vacancy_actual", "Regrouper la vacance sur des mois précis")}
    ${integer("vacancy_start", "Dernier mois vacant (1 à 12)", 1, 12)}
    <h3>Travaux futurs hors Malraux</h3>${grid(f("exceptional", "Montant (€)"), integer("exceptional_year", "Année du projet", 1, 50))}
    <div id="events"></div><button type="button" class="outline" id="addWorks">Ajouter des travaux</button>
    ${sub("pret", "Préciser le prêt")}`,
    )}
    ${group(
      "pret",
      "04",
      "Le financement",
      `${grid(f("bank", "Banque et garantie (€)"), pct("insurance", "Assurance annuelle"), pct("bank_rent_share", "Loyer retenu par la banque"), pct("max_debt_ratio", "Endettement cible"))}
    ${tick("insurance_on_balance", "Assurance sur le capital restant dû")}<p class="hint">Le prêt est débloqué dès l’achat. Le loyer retenu est une hypothèse bancaire modifiable.</p>${sub("sortie", "Préparer la revente")}`,
    )}
    ${group("sortie", "05", "La revente", tick("sell", "Simuler une cession à l’horizon") + grid(integer("years", "Détention (ans)", 1, 50), growth("change", "Évolution dès livraison"), pct("saleFees", "Frais de cession"), pct("ira", "Remboursement anticipé")) + "<p class=hint>Sans cession, la valeur nette du bien remplace le produit de vente. La comparaison simule toujours une revente.</p>" + sub("foyer", "Évaluer mon budget"))}
    ${group(
      "foyer",
      "06",
      "Mon budget",
      `${grid(monthly("salary", "Revenus nets avant impôt"), monthly("tax_income", "Impôt sur le revenu hors projet"), monthly("living", "Dépenses courantes"), monthly("other_loans", "Autres emprunts"), monthly("housing_rent", "Loyer personnel"), monthly("housing_charges", "Charges du logement"), monthly("housing_energy", "Énergie"), monthly("housing_insurance", "Assurance habitation"), growth("housing_growth", "Évolution du logement"), f("initial_liquidity", "Épargne disponible (€)"), f("minimum_reserve", "Réserve à préserver (€)"), growth("savings_rate", "Placement net"))}
    <p class="hint">En mode foyer, l’impôt calculé remplace la saisie manuelle. L’impôt locatif reste dans les flux du projet.</p>${sub("objectifs", "Définir mes objectifs")}`,
    )}
    ${group("objectifs", "07", "Objectifs", grid(growth("required_return", "Rendement visé"), monthly("effort_target", "Effort maximal"), f("equity_target", "Apport maximal, facultatif (€)"), pct("gross_yield_target", "Rendement brut visé"), growth("inflation", "Inflation")) + tick("require_self_financing", "Viser un projet autofinancé") + sub("revenus", "Estimer l’impôt"))}
    ${group(
      "revenus",
      "08",
      "Revenus et fiscalité",
      `<input type="checkbox" hidden name="taxed" aria-label="Après impôt"><div id="taxMode"></div>
    ${select("incomeMode", "Méthode", { home: "Calculer l’impôt de mon foyer", manual: "Indiquer ma tranche et mon impôt" })}
    <div id="manual">${grid(select("tmi", "Tranche marginale", { "": "À renseigner", 0: "0 %", 11: "11 %", 30: "30 %", 41: "41 %", 45: "45 %" }), annual("ir", "Impôt disponible avant Malraux"))}
    <p class="hint">Impôt sur le revenu annuel avec le bien, après les autres réductions, avant crédits et Malraux. Montant supposé constant.</p></div>
    <div id="home">${grid(select("family", "Situation", { single: "Personne seule", couple: "Couple imposé ensemble", isolated: "Parent isolé" }), integer("children", "Enfants à charge exclusive", 0, 20), annual("wage", "Salaire net imposable"), annual("partner", "Salaire du conjoint"))}
    ${detail("Autres revenus et déductions", grid(annual("other", "Autres revenus imposables"), annual("deductions", "Déductions"), annual("reductions", "Autres réductions"), annual("credits", "Crédits d’impôt"), annual("actual", "Frais réels"), annual("partnerActual", "Frais réels du conjoint")) + "<p>Frais réels vides pour conserver le forfait.</p>")}
    <p class="hint">Revenus constants. Barème 2026 sur revenus 2025. Les salaires imposables servent au calcul fiscal, les revenus nets au budget.</p></div>
    ${grid(select("regime", "Location nue", { real: "Foncier réel", micro: "Micro-foncier" }), annual("outside", "Autres loyers nus du foyer"))}
    ${tick("switchReal", "Passer au réel en cas de dépassement ultérieur (bien unique)")}
    <p class="hint">Autres loyers utilisés uniquement pour contrôler le seuil du micro. Vérifiez votre régime avec le conseiller.</p>
    <p id="irInfo"></p>`,
    )}
    ${detail("Hypothèses et limites", method)}
    <a href="#synthese" class="primary">Voir ma synthèse →</a>`;
  $("feeHelp").innerHTML = detail(
    "Décomposer les frais de notaire",
    '<label>Taux départemental du devis<select id="feeRate"><option value="">Choisir</option><option value="3.8">3,8 %</option><option value="4.5">4,5 %</option><option value="5">5 %</option></select></label>' +
      grid(
        '<label>Émoluments HT, sinon barème (€)<input type="number" min="0" id="feeQuote"></label>',
        '<label>Formalités TTC et débours (€)<input type="number" min="0" id="feeCosts"></label>',
      ) +
      '<p class="hint">Vente ordinaire en métropole. Seul le total retenu est enregistré. <a href="https://www.service-public.gouv.fr/particuliers/vosdroits/F17701" target="_blank" rel="noopener">Barème et conditions ↗</a></p><div id="breakFees"></div>',
  );
  function feeBreakdown() {
    const t = Notaire.estimate(draft.price, {
      mode: $("feeRate").value,
      quote: $("feeQuote").value === "" ? null : $("feeQuote").valueAsNumber,
      costs: $("feeCosts").value === "" ? null : $("feeCosts").valueAsNumber,
    });
    $("breakFees").innerHTML = t
      ? lines([
          ["Taxes et TVA", euro(t.taxes)],
          ["Émoluments HT", euro(t.fee)],
          ["Écart au barème", sign(t.fee - t.scale)],
          ["Total débours compris", euro(t.total)],
        ]) +
        (t.total !== null
          ? '<button type="button" class="outline" id="retainFee">Retenir ces frais fixes</button>'
          : "")
      : "";
    if ($("retainFee"))
      $("retainFee").onclick = () => {
        el("fees").value = t.total;
        el("feeMode").value = "amount";
        $("fields").dispatchEvent(new Event("input"));
      };
  }
  const fields = $("fields").elements;
  const el = (k) => fields.namedItem(k);
  function renderEvents(list) {
    $("events").innerHTML = list
      .map(
        ([y, v], i) =>
          `<div class="event">${grid(integer("when" + i, "Année", 1, 50), f("what" + i, "Montant (€)"))}<button type="button" data-remove="${i}" aria-label="Retirer ces travaux">×</button></div>`,
      )
      .join("");
    list.forEach(([y, v], i) => {
      el("when" + i).value = y;
      el("what" + i).value = v;
    });
  }
  function fill(data) {
    draft = Malraux.migrate(data);
    demo = draft.illustration;
    for (const id of ["feeRate", "feeQuote", "feeCosts"]) $(id).value = "";
    renderEvents(draft.capex_events);
    for (const [k, v] of Object.entries(draft)) {
      if (k === "illustration") continue;
      if (k === "capex_events") continue;
      const n = el(k);
      if (n.type === "checkbox") n.checked = v;
      else n.value = v ?? "";
    }
    refresh();
  }
  function readForm() {
    const p = blank();
    for (const k of Object.keys(p)) {
      if (k === "illustration") {
        p.illustration = demo;
        continue;
      }
      if (k === "capex_events") {
        p[k] = Array.from($("events").children, (_, i) => [
          el("when" + i).valueAsNumber,
          el("what" + i).valueAsNumber,
        ]);
        continue;
      }
      const n = el(k);
      if (n.type === "checkbox") p[k] = n.checked;
      else if (n.type === "text" || (n.tagName === "SELECT" && k !== "tmi")) p[k] = n.value;
      else p[k] = n.value === "" ? (Malraux.defaults[k] === null ? null : 0) : Number(n.value);
    }
    return p;
  }
  function focusSection(id) {
    const block = $(id);
    if (!block) return;
    block.open = true;
    block.querySelector("summary").focus({ preventScroll: true });
    block.scrollIntoView({ block: "start" });
  }
  $("addWorks").onclick = () => {
    if (draft.capex_events.length < 100) {
      renderEvents([...draft.capex_events, [5, 0]]);
      $("events").lastChild.querySelector("input").focus();
      $("fields").dispatchEvent(new Event("input"));
    }
  };
  let cities, loading;
  function locationInfo() {
    const p = draft;
    if (!p.city) {
      $("localInfo").textContent = "";
      return;
    }
    if (!cities && !loading) {
      loading = LolaTools.localIndex()
        .then((index) => {
          cities = index;
          return Secteur.load();
        })
        .then(locationInfo)
        .catch(() => {
          $("localInfo").textContent = "Repères locaux indisponibles.";
        });
    }
    const found = cities ? Secteur.suggestions(cities, p.city) : [];
    $("cities").innerHTML = found
      .map(([city, code]) => `<option value="${esc(city + " · " + code)}"></option>`)
      .join("");
    const v = Secteur.read(p);
    $("localInfo").textContent = v
      ? `${v.city} · ${v.code} · loyer indicatif 2025 charges comprises ${v.row[2].toLocaleString("fr-FR")} €/m² · ${v.sale ? "DVF 2025 médiane " + euro(v.sale[2]) + "/m²" : v.reason} · Le zonage Malraux reste à vérifier.`
      : "Choisissez la commune dans la liste pour afficher les repères disponibles.";
  }
  el("city").addEventListener("focus", locationInfo);

  function notice(a) {
    const issues = [];
    if (a.p.illustration)
      issues.push(
        "Scénario fictif · aucune vérification du bien. Pour votre propre bien, utilisez « Nouveau projet ».",
      );
    if (!a.p.value) issues.push("Valeur à livraison provisoire · prix des murs seul.");
    if (!a.core.notary) issues.push("Frais de notaire à préciser.");
    if (!a.secure)
      issues.push(
        "Horizon inférieur à neuf ans de bail. Scénario sans avantage Malraux, hors pénalités et exceptions.",
      );
    if (!a.confirmed)
      issues.push(
        a.p.plan === "none" ? "Hors dispositif." : "Éligibilité à confirmer. Aucune réduction intégrée.",
      );
    else if (a.advantage.base === 0)
      issues.push("Aucune dépense retenue. Vérifiez vos paiements et le plafond.");
    if (a.p.taxed && a.confirmed && a.secure && a.advantage.expired)
      issues.push("Réduction perdue de " + euro(a.advantage.expired) + ".");
    if (!a.p.rent) issues.push("Loyer nul. Simulation hors avantage Malraux.");
    return issues.length ? `<div class="note">${issues.map(esc).join(" ")}</div>` : "";
  }
  const scope = (a) =>
    (a.p.illustration ? "Exemple fictif · " : "") +
    (a.p.taxed ? "Après impôt estimé" : "Avant impôt") +
    " · " +
    a.p.years +
    " ans";
  const termText = (n) =>
    n === null
      ? "Non atteint"
      : [
          Math.floor(n / 12) ? Math.floor(n / 12) + " an" + (n >= 24 ? "s" : "") : "",
          n % 12 ? (n % 12) + " mois" : "",
        ]
          .filter(Boolean)
          .join(" ") || "Achat";
  startLesson();
  function curve(a) {
    const seq = a.series.slice(a.p.duration),
      max = Math.max(0, ...seq),
      min = Math.min(0, ...seq),
      range = max - min || 1;
    const x = (i) => 8 + (384 * i) / Math.max(1, seq.length - 1),
      y = (v) => 8 + (94 * (max - v)) / range;
    const path = seq.map((v, i) => x(i).toFixed(2) + "," + y(v).toFixed(2)).join(" ");
    const dot = (i) => `<circle cx="${x(i)}" cy="${y(seq[i])}" r="4" fill="currentColor"/>`;
    return `<div class="curve"><svg viewBox="0 0 400 112" role="img" aria-label="Gain net de la livraison à la revente, seuil ${termText(a.be)}"><line x1="8" x2="392" y1="${y(0)}" y2="${y(0)}" stroke="white" opacity=".65" stroke-dasharray="4 5"/><polyline fill="none" stroke="currentColor" stroke-width="2.4" points="${path}"/>${a.be !== null ? dot(a.be - a.p.duration) : ""}${dot(seq.length - 1)}</svg><div><span>Livraison</span><span>0 € · seuil</span><span>${a.p.years} ans</span></div></div>`;
  }
  function refresh() {
    const p = draft;
    const home = p.incomeMode === "home";
    $("home").hidden = !home;
    $("manual").hidden = home;
    for (const [k, hide] of Object.entries({
      notary: p.feeMode === "amount",
      fees: p.feeMode !== "amount",
      partner: p.family !== "couple",
      partnerActual: p.family !== "couple",
      saleFees: !p.sell,
      ira: !p.sell,
      tax_income: home && p.wage !== null,
      vacancy_start: !p.vacancy_actual,
      switchReal: p.regime !== "micro" || p.outside > 0,
      outside: p.regime !== "micro",
    }))
      el(k).parentElement.hidden = hide;
    try {
      result = Malraux.project(p);
      problem = "";
    } catch (e) {
      result = null;
      problem = e.message;
    }
    const a = result,
      plan = labelPlan[p.plan];
    el("verified").parentElement.hidden = p.illustration;
    $("illustration27").hidden = !p.illustration;
    $("edit-plan").textContent = plan + " →";

    $("taxMode").innerHTML = taxSwitch(p);
    $("loanBar").innerHTML = lines([
      ["Emprunt estimé", euro(a?.debt)],
      ["1ʳᵉ échéance assurée", euro(a?.payment)],
    ]);
    $("impact").textContent =
      a && p.taxed
        ? `Réduction utilisée sur ${p.years} ans · ${euro(a.saving)}`
        : "Passez après impôt pour mesurer l’effet du dispositif.";
    $("irInfo").textContent = a?.core.ledger
      ? `Impôt disponible avant Malraux · an 1  ${euro(home ? a.capacity[0] : p.ir)}  ·  Tranche marginale ${percent(a.inputs.fiscal.tmi)}`
      : p.taxed
        ? problem
        : "Mode avant impôt.";
    const hints = {
      "bien-projet": [p.city, p.surface ? p.surface + " m²" : "", euro(p.price)]
        .filter(Boolean)
        .join(" · "),
      chantier: p.duration + " mois · " + plan,
      locatif: euro(p.rent) + " HC · " + p.vacancy + " mois de vacance/an",
      pret: euro(p.equity) + " d’apport · " + p.term + " ans à " + percent(p.rate),
      sortie: p.years + " ans · " + percent(p.change) + " par an",
      foyer: p.salary
        ? "Épargne après achat · " + euro(a?.personal.savings_after) + "/mois"
        : "Revenus, dépenses et épargne",
      objectifs: "Rendement visé · " + percent(p.required_return),
      revenus:
        (p.regime === "real" ? "Foncier réel" : "Micro-foncier") +
        " · " +
        (p.taxed ? "Après impôt" : "Avant impôt"),
    };
    for (const [id, v] of Object.entries(hints)) $("hint-" + id).textContent = v;
    locationInfo();
    feeBreakdown();
    $("estimate").innerHTML = `<div class="preview">
    ${taxSwitch(p)}
    <div class="mini"><span>${demo ? "Exemple fictif" : "Estimation"} · ${p.years} ans</span><button data-focus="sortie" type="button">Horizon ↗</button></div>
    ${
      a
        ? `<span>${p.sell ? "Gain net à la revente" : "Gain latent hors cession"}</span><strong>${sign(a.gain)}</strong>
    <p>${p.taxed ? "Dont " + euro(a.saving) + " de réduction Malraux" : "Avant impôt · réduction exclue"}</p>
    ${curve(a)}
    <div class="trio"><span>Solde mensuel · an 1<b>${sign(a.cf_month)}</b></span><span>TRI investisseur<b>${percent(a.irr)}</b></span><span>Seuil depuis l’achat<b>${termText(a.be)}</b></span></div>
    <a class="primary" href="#synthese">Voir ma synthèse →</a>`
        : `<h3>Votre estimation</h3><p>${esc(problem)}</p>${p.taxed ? '<button class="primary" data-focus="revenus">Compléter la fiscalité →</button>' : ""}`
    }</div>
    ${a ? notice(a) : ""}`;
  }
  document.addEventListener("click", (ev) => {
    const b = ev.target.closest("button");
    if (!b) return;
    if (b.dataset.focus) focusSection(b.dataset.focus);
    if (b.dataset.remove !== undefined) {
      renderEvents(draft.capex_events.filter((_, i) => i !== +b.dataset.remove));
      $("fields").dispatchEvent(new Event("input"));
    }
    if (b.dataset.tax !== undefined) {
      const on = b.dataset.tax === "1",
        context = b.closest("#estimate") ? "#estimate" : "#" + tab;
      el("taxed").checked = on;
      $("fields").dispatchEvent(new Event("input"));
      if (on && !result) {
        if (tab !== "projet") {
          location.hash = "projet";
          window.addEventListener("hashchange", () => focusSection("revenus"), { once: true });
        } else focusSection("revenus");
      } else {
        if (tab !== "projet") draw(tab);
        document
          .querySelector(context + ' [data-tax="' + b.dataset.tax + '"]')
          ?.focus({ preventScroll: true });
      }
    }
  });
  $("clone").onclick = () => {
    const list = alternatives().filter((x) => x.id.startsWith("L"));
    show(
      "Reprendre un bien LOLA",
      `<p>Copie des hypothèses communes, sans modifier l’original. Location nue, avant impôt. Vérifiez le chantier et la valeur à livraison. Déductions spécifiques et avantages fiscaux exclus.</p><div class="library">${list.map((x, i) => `<button data-clone="${i}">${esc(x.label)}</button>`).join("") || "Enregistrez d’abord une simulation dans LOLA sur ce navigateur."}</div>`,
    );
    $("content")
      .querySelectorAll("[data-clone]")
      .forEach(
        (b) =>
          (b.onclick = () => {
            try {
              replace(Malraux.fromLola(list[+b.dataset.clone].read()));
              if (!drawer.open) {
                comparison.other = list[+b.dataset.clone].id;
                comparison.after = false;
                notify("Copie créée. Vérifiez les hypothèses Malraux.");
              }
            } catch (e) {
              alert(e.message);
            }
          }),
      );
  };

  $("fields").onsubmit = (e) => e.preventDefault();
  $("fields").oninput = (event) => {
    if (demo && event.target.name === "city") {
      demo = false;
      notify("Exemple quitté. Vérifiez le périmètre et les hypothèses du dossier.");
    }
    if (["plan", "city", "year"].includes(event.target.name)) fields.namedItem("verified").checked = false;
    draft = readForm();
    dirty = true;
    refresh();
  };
  function replace(p, isDemo = false, accepted = false) {
    if (
      !accepted &&
      dirty &&
      !confirm("Remplacer la saisie en cours ? Les dossiers enregistrés sont conservés.")
    )
      return;
    dirty = false;
    comparison.custom = false;
    comparison.after = false;
    comparison.other = "";
    period = question = chapterIndex = 0;
    demo = isDemo;
    fill(p);
    $("drawer").close();
    if (tab === "projet") window.scrollTo(0, 0);
    else location.hash = "projet";
  }
  $("demo").onclick = () => replace(Malraux.example(), true);
  $("new").onclick = () => replace(blank());

  function stamp(p, offset) {
    return new Date(p.year, offset, 1).toLocaleDateString("fr-FR", {
      day: "numeric",
      month: "long",
      year: "numeric",
    });
  }
  const head = (title) =>
    `<div class="title"><h1>${title}</h1><a class="outline" href="#projet">Modifier le projet</a></div>`;
  function invalid() {
    return `<p class="note">${esc(problem)}</p><a class="primary" href="#projet">Compléter le projet →</a>`;
  }
  const descriptor = (a) => `<p class="kicker">${esc(a.p.name || "Projet en cours")} · ${scope(a)}</p>`;
  function summary(a) {
    const p = a.p;
    return `${descriptor(a)}<div class="panorama"><span>${p.sell ? "Gain net à la revente" : "Gain latent hors cession"} à ${p.years} ans</span><strong>${sign(a.gain)}</strong>
 <span>${p.taxed ? "Dont " + euro(a.saving) + " de réduction Réduction utiliséee" : "Avantage fiscal exclu"}</span></div>
 ${notice(a)}
 ${stats([
   ["Apport", euro(p.equity)],
   ["Effort moyen / mois", euro(a.effort)],
   ["TRI investisseur", percent(a.irr)],
   ["Gain net hors Malraux", sign(a.gainWithout)],
 ])}
 <div class="split">
 <section><p class="kicker">01 / Acquisition</p><h2>Combien investir ?</h2>${lines([
   ["Prix des murs", euro(p.price)],
   ["Travaux et équipements", euro(p.works + p.furniture)],
   ["Frais initiaux", euro(a.total - p.price - p.works - p.furniture)],
   ["Coût total", euro(a.total)],
 ])}</section>
 <section><p class="kicker">02 / Trésorerie</p><h2>Quel effort prévoir ?</h2>${lines([
   ["Crédit et assurance / mois", euro(a.payment)],
   ["Charges avant bail / mois", euro(p.chargeWork)],
   ["Solde du premier mois loué¹", sign(a.stabilized)],
   ["Besoin mensuel maximal", euro(a.peak)],
 ])}</section>
 <section><p class="kicker">03 / Revente</p><h2>Combien récupérer ?</h2>${lines([
   ["Valeur à terme", euro(a.value)],
   ["Frais et impôt de cession", euro(a.saleFees + a.saleTax)],
   ["Dette résiduelle", euro(a.remaining)],
   [p.sell ? "Produit net de cession" : "Valeur nette conservée", euro(a.exit)],
 ])}</section>
 <section><p class="kicker">04 / Engagement</p><h2>À quelles dates ?</h2>${lines([
   ["Fin du chantier", stamp(p, p.duration)],
   ["Prise d’effet du bail", stamp(p, a.start)],
   ["Neuf ans révolus", stamp(p, a.end)],
   [p.sell ? "Cession simulée" : "Fin de projection", stamp(p, p.years * 12)],
 ])}</section>
 </div>
 <p class="hint">Éligibilité déclarative, à vérifier sur pièces. ¹ Hors versement ponctuel de la réduction. L’effort moyen cumule les déficits mensuels divisés par la durée en mois. Le gain additionne les flux mensuels et la valeur nette de sortie, puis retranche l’apport. Le TRI annualise ces flux. Une valeur indisponible est indiquée par un tiret.</p>
 ${detail("Hypothèses et limites", method)}
 <div class="links"><a href="#analyse">Voir les flux et les impôts →</a><a href="#comparer">Comparer →</a></div>`;
  }

  // Les simulations ROMÉO sont séparées de la bibliothèque LOLA pour préserver
  // les anciens formats. La copie des hypothèses et le comparateur lisent LOLA sans y écrire.
  const storageKey = "villa-candia.romeo.1";
  function library() {
    const data = JSON.parse(localStorage.getItem(storageKey) || "[]");
    if (!Array.isArray(data) || data.some((r) => !r?.project?.name || typeof r.id !== "string"))
      throw Error("Bibliothèque illisible. Aucun changement effectué.");
    return data;
  }
  function local() {
    try {
      return library();
    } catch {
      return [];
    }
  }
  function save() {
    if (!result) {
      notify(problem);
      return;
    }
    const name = prompt("Nom de la nouvelle simulation", draft.name || "Projet Malraux")?.trim();
    if (!name) return;
    try {
      const items = library(),
        project = { ...draft, name: name.slice(0, 70) };
      if (items.some((r) => r.project.name.toLowerCase() === project.name.toLowerCase()))
        return notify("Nom déjà utilisé. Choisissez un autre nom.");
      items.unshift({ id: Date.now().toString(36), project });
      localStorage.setItem(storageKey, JSON.stringify(items));
      dirty = false;
      fill(project);
      if (tab === "comparer") compare();
      if (["synthese", "analyse"].includes(tab)) draw(tab);
      $("drawer").close();
      notify("Simulation enregistrée sur ce navigateur.");
    } catch {
      notify("Stockage indisponible. Exportez votre projet en JSON.");
    }
  }
  $("save").onclick = save;
  const comparison = { other: "", capital: 0, monthly: 0, yield: 0, after: false, custom: false };
  function alternatives() {
    const list = local().map((s) => ({
      id: "R" + s.id,
      label: "ROMÉO · " + s.project.name,
      read: () => s.project,
    }));
    try {
      for (const s of LolaStorage.listProjects())
        list.push({
          id: "L" + s.id,
          label: "LOLA · " + s.name,
          read: () => LolaStorage.loadProject(s.id).inputs,
        });
    } catch {
      /* Le stockage peut être indisponible en navigation privée. */
    }
    return list;
  }
  function compare() {
    const list = alternatives();
    const pane = $("comparer");
    pane.innerHTML =
      head("Comparer") +
      `<p>Projets enregistrés dans ce navigateur, recalculés à l’horizon du projet en cours.</p>`;
    if (!result) {
      pane.insertAdjacentHTML("beforeend", invalid());
      return;
    }
    const a = result;
    if (!comparison.custom) {
      comparison.capital = Math.max(0, a.personal.available_liquidity + a.equity);
      comparison.monthly = Math.round(Math.max(0, a.personal.savings_before));
      comparison.yield = a.p.savings_rate;
    }
    pane.insertAdjacentHTML(
      "beforeend",
      `<div class="duo"><div>
 <p class="kicker">A / ROMÉO · ${a.p.years} ans</p><h2>${esc(a.p.name || "Projet en cours")}</h2></div>
 <label>B / Simulation de référence<select id="pick">${options(Object.fromEntries([["", "Choisir une simulation"], ...list.map((s) => [s.id, s.label])]), comparison.other)}</select></label></div>
 <p class="hint">Budget commun · épargne de ROMÉO hors réserve, ajustable pour les deux projets.</p><div class="grid budget">${field("capital", "Capital disponible (€)") + field("monthly", "Épargne mensuelle (€)") + field("yield", "Placement net (%)", -10, 30)}</div>
 <label class="tick"><input id="compareTax" type="checkbox" ${comparison.after ? "checked" : ""}>Après impôt · je confirme un même foyer fiscal et des hypothèses compatibles</label>
 <div id="matrix"></div><div class="links"><a href="./simulateur.html" target="_blank" rel="noopener">Ouvrir LOLA ↗</a><button data-action="save">Enregistrer une variante</button></div>`,
    );
    const inputs = pane.querySelectorAll(".budget input");
    inputs.forEach((n) => (n.value = comparison[n.name]));
    function update() {
      const output = $("matrix");
      const b = list.find((s) => s.id === $("pick").value);
      if (!b) {
        output.innerHTML =
          '<p class="note">Enregistrez une simulation dans LOLA ou ROMÉO, puis sélectionnez-la comme référence.</p>';
        return;
      }
      try {
        const { capital, monthly, yield: rate, after } = comparison;
        if ([...inputs].some((n) => !n.value || !n.checkValidity()))
          throw Error("Vérifiez les ressources communes.");
        const p = b.read(),
          years = a.p.years;
        const isLola = b.id.startsWith("L");
        if (after && (!a.p.taxed || !(isLola ? p.afterTax : p.taxed)))
          throw Error("Activez la fiscalité dans chacun des deux dossiers avant de comparer après impôt.");
        const left = Malraux.project({ ...a.p, taxed: after, sell: true });
        const right = isLola
          ? Finance.projection({ ...p, afterTax: after, horizon: years, sell: true }, { limit: years })
          : Malraux.project({ ...p, taxed: after, years, sell: true });
        if (after && [left, right].some((r) => r.p && (!r.secure || !r.confirmed)))
          throw Error(
            "Comparaison fiscale suspendue. Confirmez le dispositif et conservez neuf ans de location pour chaque opération Malraux.",
          );
        const budgets = [left, right].map((r) => Villa.balance(r, capital, monthly, rate));
        const both = [left, right],
          pair = (title, fn) => [title, ...both.map(fn)];
        const rows = [
          pair("Coût total", (r) => euro(r.total)),
          pair("Apport", (r) => euro(r.equity)),
          pair("Solde mensuel · an 1", (r) => sign(r.cf_month)),
          pair("Effort maximal", (r) => euro(Math.max(0, -Math.min(...r.cf.slice(0, 12 * years))))),
          pair("Rendement brut sur coût", (r) => percent(r.gross_yield)),
          pair("Gain net hors Malraux", (r) => sign(r.gainWithout ?? r.gain)),
          pair("Réduction utilisée", (r) => (after && r.p ? sign(r.saving) : "—")),
          pair("Gain net à la revente", (r) => sign(r.gain)),
          pair("TRI investisseur", (r) => percent(r.irr)),
          pair("Seuil sur la détention", (r) => termText(r.be <= years * 12 ? r.be : null)),
          ["Patrimoine final", ...budgets.map((x) => euro(x.wealth))],
        ];
        const sections = [
          pair("Prix d’achat", (r) => euro(r.inputs.price)),
          pair("Travaux", (r) => euro(r.inputs.works)),
          pair("Crédit", (r) => euro(r.debt)),
          pair("Taux", (r) => percent(r.inputs.rate)),
          pair("Durée du prêt", (r) => r.inputs.years + " ans"),
          pair("Délai avant location", (r) => r.inputs.letting_delay + " mois"),
          pair("Vacance annuelle", (r) => r.inputs.vacancy + " mois"),
          pair("Loyers cumulés", (r) => euro((r.core || r).rent_total)),
          pair("Charges récurrentes", (r) =>
            euro(Finance.sum((r.core || r).opex_series.slice(0, 12 * years))),
          ),
          pair("Impôt locatif et prélèvements sociaux", (r) =>
            after ? sign(Finance.sum((r.core || r).taxes.slice(0, 12 * years))) : "—",
          ),
          pair("Valeur de revente", (r) => euro(r.value)),
          pair("Impôt de sortie", (r) => (after ? euro(r.saleTax) : "—")),
          pair("Dette à la vente", (r) => euro(r.remaining)),
          pair("Produit de cession", (r) => euro(r.exit)),
        ];
        const heads = ["Hypothèses", "A · ROMÉO", isLola ? "B · LOLA" : "B · ROMÉO"];

        const feasible = budgets.every((x) => x.first === null);
        const reading = feasible
          ? `Écart A − B à budget égal · ${sign(budgets[0].wealth - budgets[1].wealth)}`
          : budgets
              .map((x, i) =>
                x.first === null
                  ? ""
                  : `${i ? "B" : "A"} · budget insuffisant ${x.first ? "au mois " + x.first : "à l’achat"}`,
              )
              .filter(Boolean)
              .join(" / ");
        output.innerHTML = `<h3>${reading}</h3><p>${after ? "Après impôt estimé" : "Avant impôt · Malraux exclu"} · Revente à ${years} ans.</p>${table(["Indicateur", "A · ROMÉO", isLola ? "B · LOLA" : "B · ROMÉO"], rows)}${detail("Comparer les hypothèses", table(heads, sections))}<p class="hint">Le capital non mobilisé et les soldes mensuels sont placés au rendement net saisi. Une insuffisance de ressources suspend l’écart. Chaque achat commence au mois 1. Les crédits gardent leur durée initiale. Vérifiez les valeurs de revente et les conventions fiscales de chaque dossier.</p>`;
      } catch (e) {
        output.innerHTML = `<p class="note">${esc(e.message)}</p>`;
      }
    }
    inputs.forEach(
      (n) =>
        (n.oninput = () => {
          comparison.custom = true;
          comparison[n.name] = n.valueAsNumber;
          update();
        }),
    );
    $("pick").onchange = () => {
      comparison.other = $("pick").value;
      update();
    };
    $("compareTax").onchange = () => {
      comparison.after = $("compareTax").checked;
      update();
    };
    update();
  }

  const drawer = $("drawer");
  function show(title, contents) {
    $("caption").textContent = title;
    $("content").innerHTML = contents;
    if (!drawer.open) drawer.showModal();
  }
  $("close").onclick = () => drawer.close();
  drawer.onclick = (e) => {
    if (e.target === drawer && e.clientX < drawer.getBoundingClientRect().left) drawer.close();
  };
  function simulations() {
    show(
      "Mes simulations",
      `<p>ROMÉO · Enregistrement local sur ce navigateur.</p>
 <div class="links"><button class="primary" data-action="save">Enregistrer une copie</button><button data-action="import">Importer un JSON</button></div>
 <input type="file" id="importer" hidden accept=".json,application/json">
 <div class="library">${
   local()
     .map(
       (s) =>
         `<div><button data-open="${esc(s.id)}">${esc(s.project.name)}<small>${euro(s.project.price)} · ${s.project.years} ans</small></button><button data-delete="${esc(s.id)}">Supprimer</button></div>`,
     )
     .join("") || "<p>Aucune simulation ROMÉO enregistrée.</p>"
 }</div>
 <p class="hint">Les dossiers contiennent vos hypothèses fiscales. Évitez les postes partagés.</p>
 <div class="links"><a href="./simulateur.html?ouvrir=comparer" target="_blank" rel="noopener">Accéder à LOLA ↗</a></div>`,
    );
    $("importer").onchange = async (e) => {
      const file = e.target.files[0];
      if (!file) return;
      try {
        if (file.size > 50000) throw Error();
        const data = JSON.parse(await file.text());
        if (data.type !== "ROMEO-1" || !data.project) throw Error();
        const p = Malraux.migrate(data.project);
        Malraux.project(p);
        replace(p);
      } catch {
        alert("Import impossible. Vérifiez le fichier de projet ROMÉO.");
      }
      e.target.value = "";
    };
  }
  $("saves").onclick = simulations;
  $("docs").onclick = () =>
    show(
      "Documents",
      `<p>Guide client et exports de la simulation en cours.</p>
<div class="library"><a href="./ROMEO-Client.pdf?v=28.0.0" target="_blank" rel="noopener">Guide Malraux · 4 pages PDF ↗</a>
<button data-action="print">Imprimer la synthèse · PDF</button>
<button data-action="cash">Flux annuels · CSV</button>
<button data-action="json">Dossier privé · JSON</button></div>
<p class="hint">Le JSON contient les hypothèses fiscales. La synthèse imprimée ne reprend pas l’impôt disponible saisi. Vérifiez le nom du projet avant de la partager.</p><p id="doc-status" role="status"></p>`,
    );
  function download(name, contents, type) {
    const a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob([contents], { type }));
    a.download = name;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 30000);
  }
  document.addEventListener("click", (e) => {
    const b = e.target.closest("button");
    if (!b) return;
    if (b.dataset.open) {
      const entry = local().find((x) => x.id === b.dataset.open);
      if (entry) replace(entry.project);
    } else if (b.dataset.delete && confirm("Supprimer cette simulation ROMÉO de ce navigateur ?")) {
      try {
        localStorage.setItem(
          storageKey,
          JSON.stringify(library().filter((s) => s.id !== b.dataset.delete)),
        );
        simulations();
        if (tab === "comparer") compare();
      } catch {
        alert("Suppression impossible.");
      }
    }
    const action = b.dataset.action;
    if (!action) return;
    if (action === "import") return $("importer").click();
    if (!result) {
      if ($("doc-status")) $("doc-status").textContent = problem;
      else {
        drawer.close();
        notify(problem);
      }
      return;
    }
    if (action === "save") return save();
    if (action === "json")
      return download(
        "ROMEO-projet.json",
        JSON.stringify({ type: "ROMEO-1", project: result.p }, null, 2),
        "application/json",
      );
    if (action === "cash") {
      const rows = result.rows.map((r) =>
        Object.values(r)
          .map((v) => Math.round(v))
          .join(";"),
      );
      download(
        "ROMEO-flux.csv",
        "\ufeffAnnée;Loyers;Charges;Crédit;Impôt locatif et prélèvements sociaux;Économie d’impôt encaissée;Solde;Dette finale\r\n" +
          rows.join("\r\n"),
        "text/csv;charset=utf-8",
      );
    }
    if (action === "print") {
      drawer.close();
      if (location.hash !== "#synthese") location.hash = "synthese";
      route();
      requestAnimationFrame(() => window.print());
    }
  });
  // Les onglets sont des vues des mêmes flux. Aucune saisie secondaire n'écrase le projet.
  let question = 0,
    chapterIndex = 0,
    period = 0;
  function tabs26(type, names, current) {
    return `<div class="tabs26" role="group" aria-label="${type === "question" ? "Lecture de la synthèse" : "Rubrique d’analyse"}">${names.map((name, i) => `<button data-${type}="${i}" aria-pressed="${i === current}">${name}</button>`).join("")}</div>`;
  }
  function monthStatement(a, i) {
    const c = a.core,
      r = a.rows[i],
      avg = (x) => sign(x / 12);
    const total = (xs) => Finance.sum(xs.slice(i * 12, i * 12 + 12));
    const list = [
      ["Loyers encaissés", avg(r.rent)],
      ...Object.entries(c.operating_detail)
        .map(([k, arr]) => [k, total(arr)])
        .filter(([, n]) => n > 0)
        .map(([k, n]) => [k, avg(-n)]),
      ["Travaux ponctuels", avg(-total(c.capex_series))],
      ["Capital remboursé", avg(-total(c.principal_series))],
      ["Intérêts", avg(-total(c.interest_series))],
      ["Assurance", avg(-total(c.insurance_series))],
      ["Impôt sur le revenu et prélèvements sociaux", a.p.taxed ? avg(-r.incomeTax) : "Exclus"],
      ["Réduction Malraux", a.p.taxed ? avg(r.saving) : "Exclue"],
      ["Solde mensuel moyen", avg(r.net)],
    ];
    return lines(
      list.filter(
        ([k, v]) =>
          v !== sign(0) || ["Loyers encaissés", "Solde mensuel moyen", "Réduction Malraux"].includes(k),
      ),
    );
  }
  function capacityCheck(a) {
    const p = a.p,
      h = a.personal;
    if (!p.salary) return null;
    let cash = h.available_liquidity,
      low = cash;
    for (let i = 0; i < a.cf.length; i++) {
      const housing = h.housing * ((1 + p.housing_growth / 100) ** Math.floor(i / 12) - 1);
      cash +=
        h.savings_before - housing + a.cf[i] + Math.max(cash, 0) * Finance.monthlyRate(p.savings_rate);
      low = Math.min(low, cash);
    }
    return low;
  }
  function fiscalPanel(a) {
    const p = a.p;
    return (
      lines([
        ["Périmètre", labelPlan[p.plan]],
        ["Dépenses éligibles retenues", euro(a.advantage.base)],
        ["Réduction théorique", a.confirmed ? euro(a.advantage.right) : "À vérifier"],
        ["Réduction utilisée", p.taxed ? euro(a.saving) : "Exclue"],
        ["Gain net hors Malraux", sign(a.gainWithout)],
        [p.sell ? "Gain net à la revente" : "Gain latent", sign(a.gain)],
      ]) +
      `<p class="hint">Même chantier et même fiscalité locative, seule la réduction est isolée. ${a.secure ? "" : "La vente anticipée exclut le bénéfice de la réduction."}</p>`
    );
  }
  function riskRows(a) {
    const p = a.p,
      low = capacityCheck(a);
    const rows = [
      ["Effort de pointe", euro(a.peak) + " / " + euro(p.effort_target)],
      ["Apport / plafond", euro(p.equity) + " / " + euro(p.equity_target)],
      [
        "Rendement brut sur coût",
        percent(a.gross_yield) + (p.gross_yield_target ? " / " + percent(p.gross_yield_target) : ""),
      ],
      ["TRI / objectif", percent(a.irr) + " / " + percent(p.required_return)],
      ["Endettement sans loyer", percent(a.bankStart)],
      ["Avec loyer pondéré / cible", percent(a.bankAfter) + " / " + percent(p.max_debt_ratio)],
      ["Marge minimale sur la réserve", low !== null && p.initial_liquidity ? sign(low) : "À renseigner"],
      ["VAN à " + percent(p.required_return), sign(a.van)],
    ];
    if (p.require_self_financing)
      rows.unshift(["Autofinancement chaque mois", a.peak < 0.01 ? "Oui" : "Non"]);
    return lines(rows);
  }
  function reading(a) {
    const p = a.p,
      low = capacityCheck(a);
    if (!p.sell)
      return [
        "Bien conservé",
        "Les frais et impôts de revente sont exclus du gain. La courbe simule les cessions possibles.",
      ];
    if (!p.value) return ["Estimation provisoire", "Précisez la valeur de marché à la livraison."];
    if (p.taxed && !a.confirmed) return ["Malraux à confirmer", "La simulation exclut la réduction."];
    if (!a.secure)
      return [
        "Revente avant la fin de l’engagement",
        "Neuf ans de bail révolus le " + stamp(p, a.end) + ".",
      ];
    if (p.initial_liquidity && low !== null && low < -0.01)
      return ["Réserve insuffisante", "Manque maximal de " + euro(-low) + " avant revente."];
    if (a.gain < 0)
      return ["Perte à la revente", "Le projet ne récupère pas l’intégralité des fonds engagés."];
    if (a.peak > p.effort_target + 0.01)
      return [
        "L’effort dépasse votre plafond.",
        "Pic de " + euro(a.peak) + " pour " + euro(p.effort_target) + " visés par mois.",
      ];
    if (a.van < 0)
      return [
        "Objectif de rendement non atteint",
        "VAN de " + sign(a.van) + " à " + percent(p.required_return) + ".",
      ];
    return [
      a.saving && a.gainWithout < 0 ? "Gain dépendant du Malraux" : "Gain estimé à la revente",
      p.salary ? "Vérifiez la réserve et le calendrier des travaux." : "Budget du foyer à renseigner.",
    ];
  }
  function answerPanel(a) {
    const p = a.p,
      c = a.core,
      h = a.personal;
    period = Math.min(period, p.years - 1);
    const lead = (tag, title, body, hint = "") =>
      `<div class="paper"><p class="kicker">${tag}</p><h2>${title}</h2>${body}${hint ? `<p class="hint">${hint}</p>` : ""}</div>`;
    switch (question) {
      case 0:
        return lead(
          "01 / Financement",
          "Le coût de l’achat",
          lines([
            ["Prix des murs", euro(p.price)],
            ["Frais de notaire ou frais fixes", euro(c.notary)],
            ["Agence", euro(p.agency)],
            ["Équipements", euro(p.furniture)],
            ["Travaux", euro(p.works)],
            ["Frais de financement", euro(p.bank)],
            ["Coût total", euro(a.total)],
          ]),
          "L’apport de " + euro(a.equity) + " et le prêt de " + euro(a.debt) + " couvrent le coût total.",
        );
      case 1:
        return lead(
          "02 / Trésorerie",
          "Le mois moyen",
          `<label class="period">Année du projet<select id="period">${a.rows.map((r, i) => `<option value="${i}" ${period === i ? "selected" : ""}>${i + 1} · ${r.year}</option>`).join("")}</select></label>${monthStatement(a, period)}`,
          "Moyennes annuelles. La réduction est encaissée ponctuellement. Le pic mensuel sur la détention atteint " +
            euro(a.peak) +
            ".",
        );
      case 2:
        return lead(
          "03 / Revente",
          "Le gain à " + p.years + " ans",
          lines([
            ["Valeur de revente", euro(a.value)],
            ["Frais et indemnités", sign(-a.saleFees)],
            ["Impôts de sortie", sign(-a.saleTax)],
            ["Dette restante", sign(-a.remaining)],
            [p.sell ? "Produit de cession" : "Valeur nette conservée", euro(a.exit)],
            ["Flux cumulés hors réduction", sign(Finance.sum(a.cf) - a.saving)],
            ["Réduction utilisée", sign(a.saving)],
            ["Apport", sign(-p.equity)],
            ["Gain net", sign(a.gain)],
          ]),
          "Fin de l’engagement locatif le " + stamp(p, a.end) + ".",
        );
      case 3:
        return lead(
          "04 / Budget",
          "Votre épargne mensuelle",
          p.salary
            ? lines([
                ["Revenus avant impôt", euro(p.salary)],
                ["Impôt sur le revenu hors projet", sign(-h.tax_income)],
                ["Logement", sign(-h.housing)],
                ["Vie courante et crédits", sign(-p.living - p.other_loans)],
                ["Épargne avant achat", sign(h.savings_before)],
                ["Projet · année 1", sign(a.cf_month)],
                ["Épargne après achat", sign(h.savings_after)],
              ]) +
                '<p class="hint">Endettement sans loyer ' +
                percent(a.bankStart) +
                " · après location " +
                percent(a.bankAfter) +
                ".</p>"
            : '<button class="outline" data-budget>Renseigner mon budget →</button>',
        );
      case 4:
        return lead("05 / Fiscalité", "L’effet du Malraux", fiscalPanel(a));
    }
  }
  function overview(a) {
    const p = a.p,
      [title, body] = reading(a);
    return `<div class="resultHero"><div><p class="kicker">${p.sell ? "Gain net à la revente" : "Gain latent hors cession"} · ${p.years} ans</p><strong>${sign(a.gain)}</strong>
    <p>${a.be === null ? "Seuil non atteint sur cet horizon." : "Première revente sans perte après " + termText(a.be) + "."}</p>
    <p>${p.taxed ? `Réduction utilisée · ${euro(a.saving)}` : "Réduction exclue avant impôt"}</p></div>${curve(a)}</div>
    <div class="reading"><h3>${title}</h3><span>${body}</span></div>
    ${stats([
      ["Effort mensuel · an 1", euro(Math.max(0, -a.cf_month))],
      ["TRI investisseur", percent(a.irr)],
      ["Gain net hors Malraux", sign(a.gainWithout)],
      ["Épargne / mois · an 1", p.salary ? sign(a.personal.savings_after) : "—"],
    ])}
    ${tabs26("question", ["Coût", "Effort mensuel", "Gain à " + p.years + " ans", "Budget", "Malraux"], question)}
    <div id="answer">${answerPanel(a)}</div>
    ${notice(a)}
    ${detail("Hypothèses et limites", method)}<div class="links"><a href="#analyse">Approfondir →</a><a href="#comparer">Comparer →</a></div>`;
  }
  function chapters(a) {
    const p = a.p,
      c = a.core;
    const categories = ["Achat et crédit", "Flux annuels", "Fiscalité", "Revente", "Budget et risques"];
    let section = "";
    if (chapterIndex === 0)
      section = `<h2>Coût et crédit</h2>${lines([
        ["Coût immobilier", euro(c.acquisition_cost)],
        ["Prix / estimation avant travaux", sign(p.price - c.market_before_works)],
        ["Comparables saisis / m²", euro(p.referenceSqm)],
        ["DPE avant travaux", p.dpe || "—"],
        ["Prix des murs / m²", euro(c.price_per_sqm)],
        ["Coût total / m²", euro(c.total_per_sqm)],
        ["Emprunt", euro(c.debt)],
        ["Intérêts sur la détention", euro(c.interest_paid)],
        ["Assurance", euro(c.insurance_paid)],
        ["Capital remboursé", euro(c.principal_paid)],
        ["Dette résiduelle", euro(c.remaining)],
      ])}
    <h3>Amortissement avant revente</h3>${table(
      ["Année", "Capital", "Intérêts", "Assurance", "Solde du prêt"],
      c.annual
        .slice(0, Math.min(p.term, p.years))
        .map((r, i) => [p.year + i, ...[r.principal, r.interest, r.insurance, r.remaining].map(euro)]),
    )}`;
    if (chapterIndex === 1)
      section = `<div class="title"><h2>Flux annuels</h2><button class="outline" data-action="cash">Exporter en CSV</button></div>
    ${table(
      [
        "Année",
        "Loyers",
        "Charges et travaux",
        "Prêt",
        "Impôt locatif et prélèvements sociaux",
        "Économie d’impôt encaissée",
        "Solde",
        "Dette restante",
      ],
      a.rows.map((y) => [
        y.year,
        ...[y.rent, y.cost, y.loan, y.incomeTax, y.saving, y.net, y.balance].map(euro),
      ]),
    )}
    <p class="hint">Entrées et sorties présentées en montants positifs, hors cession. Les soldes incluent les versements Malraux.</p>`;
    if (chapterIndex === 2)
      section = `${p.taxed && p.sell && a.secure && a.confirmed ? perspectives(p) : ""}<h2>Réduction et reports</h2>${fiscalPanel(a)}${notice(a)}
    ${
      p.taxed && a.confirmed && a.secure
        ? table(
            [
              "Année",
              "Paiement",
              "Dépenses retenues",
              "Réduction théorique",
              "Impôt disponible avant Malraux",
              "Réduction utilisée",
              "Réduction reportée",
              "Réduction perdue",
            ],
            a.advantage.rows.map((r, i) => [
              p.year + i,
              ...[
                r.paid,
                r.base,
                r.right,
                Array.isArray(a.capacity) ? a.capacity[i] : a.capacity,
                r.used,
                r.carry,
                r.expired,
              ].map(euro),
            ]),
          )
        : ""
    }
    ${
      c.ledger
        ? `<h3>Revenus fonciers</h3>${table(
            ["Année", "Régime", "Base", "Écart d’impôt sur le revenu", "Prélèvements", "Déficits reportés"],
            c.ledger.rows
              .slice(0, p.years)
              .map((r, i) => [
                p.year + i,
                Fiscality.regimes[r.appliedRegime],
                ...[r.base, r.ir, r.ps, r.stock].map(euro),
              ]),
          )}`
        : "<p>Activez la vue après impôt pour estimer les flux fiscaux.</p>"
    }<div class="links"><a href="#malraux/sources">Sources officielles →</a></div>`;
    if (chapterIndex === 3)
      section = `<h2>Potentiel de revente</h2>
    ${table(
      ["Date", "Valeur", "Dette", "Gain net hors Malraux", "Gain du scénario"],
      a.rows.map((r, i) => {
        const t = 12 * (i + 1);
        return [
          r.year,
          t < p.duration ? "—" : euro(c.value_series[t - 1]),
          euro(r.balance),
          t < p.duration ? "—" : sign(c.saleGains[t]),
          sign(a.series[t]),
        ];
      }),
    )}
    <p class="hint">Ce tableau simule une vente même si le bien est conservé dans la synthèse. Aucune réduction avant neuf années de bail. Le saut éventuel de la courbe correspond à la conservation de l’avantage. Hors pénalités.</p>`;
    if (chapterIndex === 4) {
      const flat = Malraux.project({ ...p, change: 0 });
      section = `<h2>Vos limites et objectifs</h2>${riskRows(a)}
        <h3>Si le prix reste stable</h3>${lines([
          ["Gain à valeur de livraison constante", sign(flat.gain)],
          ["Gain du scénario initial en euros d’aujourd’hui", sign(a.realGain)],
        ])}
        <p class="hint">Le budget mensuel tient compte de l’évolution du coût du logement. La réserve est exclue du placement. Les seuils bancaires saisis sont indicatifs.</p>`;
    }
    return `${stats([
      ["Gain net", sign(a.gain)],
      ["Réduction utilisée", p.taxed ? euro(a.saving) : "Exclu"],
      ["Effort maximal", euro(a.peak)],
      ["TRI investisseur", percent(a.irr)],
    ])}
    <div class="readingGrid">${tabs26("chapter", categories, chapterIndex)}<div class="paper">${section}</div></div>${detail("Conventions de calcul", method)}`;
  }
  function draw(page) {
    if (!result) {
      $(page).innerHTML = head(page === "synthese" ? "Synthèse" : "Analyse") + invalid();
      return;
    }
    const a = result,
      p = a.p;
    const label =
      [p.city.split(" · ")[0] || p.name, p.surface ? p.surface + " m²" : ""].filter(Boolean).join(" · ") ||
      "Mon projet";
    const title = page === "synthese" ? "Synthèse" : "Analyse";
    $(page).innerHTML =
      `<div class="screen26"><div class="resultTop"><div><p class="kicker">${title} / ${scope(a)} / ${p.regime === "micro" ? "Micro-foncier" : "Réel"}</p><h1>${esc(label)}</h1></div>
    <div class="resultTools">${taxSwitch(p)}<button class="outline" data-action="print">Fiche A4</button></div></div>${page === "synthese" ? overview(a) : chapters(a)}</div>` +
      (page === "synthese"
        ? `<div class="print26"><h1>ROMÉO · Synthèse</h1>${summary(a)}<section class="pageTwo"><h1>Les flux mensuels</h1>${descriptor(a)}<div class="split"><section><h2>Année 1</h2>${monthStatement(a, 0)}</section><section><h2>${p.year + Math.ceil(a.start / 12) < p.year + p.years ? "Année " + (1 + Math.ceil(a.start / 12)) : "Dernière année"}</h2>${monthStatement(a, Math.min(p.years - 1, Math.ceil(a.start / 12)))}</section></div><h2>L’effet du Malraux</h2>${fiscalPanel(a)}<p class="hint">Montants mensuels moyens arrondis, prêt débloqué à l’achat. Réduction reçue en juillet de l’année suivante. Éligibilité déclarative. Estimation à droit constant.</p></section></div>`
        : "");
  }
  document.addEventListener("click", (ev) => {
    const b = ev.target.closest("button");
    if (!b) return;
    if (b.hasAttribute("data-budget")) {
      location.hash = "projet";
      window.addEventListener("hashchange", () => focusSection("foyer"), { once: true });
    }
    if (b.dataset.question !== undefined || b.dataset.chapter !== undefined) {
      if (b.dataset.question !== undefined) question = +b.dataset.question;
      else chapterIndex = +b.dataset.chapter;
      draw(tab);
      $(tab).querySelector(".tabs26 [aria-pressed=true]").focus({ preventScroll: true });
    }
  });
  document.addEventListener("change", (ev) => {
    if (ev.target.id === "period") {
      period = +ev.target.value;
      $("answer").innerHTML = answerPanel(result);
      $("period").focus({ preventScroll: true });
    }
  });

  function route() {
    const [raw, part] = location.hash.slice(1).split("/");
    const page = ["malraux", "projet", "synthese", "analyse", "comparer"].includes(raw) ? raw : "malraux";

    tab = page;
    if (drawer.open) drawer.close();
    document.querySelectorAll(".page").forEach((s) => (s.hidden = s.id !== page));
    document
      .querySelectorAll("nav a")
      .forEach((a) =>
        a.hash === "#" + page ? a.setAttribute("aria-current", "page") : a.removeAttribute("aria-current"),
      );
    toggleContents(false);
    if (["synthese", "analyse"].includes(page)) draw(page);
    if (page === "comparer") compare();
    const match = page === "malraux" && guideChapters.find((c) => c.block.id === part);
    if (match) {
      match.block.scrollIntoView({ block: "start" });
      match.block.focus({ preventScroll: true });
    } else {
      window.scrollTo(0, 0);
      $("main").focus({ preventScroll: true });
    }
    markChapter();
  }
  window.addEventListener("hashchange", route);
  document.addEventListener("click", (e) => {
    const a = e.target.closest('a[href^="#"]');
    if (a && a.hash === location.hash) {
      e.preventDefault();
      route();
    }
  });
  window.addEventListener("storage", () => {
    if (tab === "comparer") compare();
  });
  history.scrollRestoration = "manual";
  fill(blank());
  route();
})();
