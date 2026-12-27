/* LOLA V14 · Navigation, lecture de la projection et exemple volontaire.
   Les montants, le seuil et les séries proviennent exclusivement de Finance. */
"use strict";
window.LolaStudio = (() => {
  const $ = id => document.getElementById(id);
  const paths = {
    project: "M3 9.5 12 2l9 7.5V21H3ZM9 21v-8h6v8",
    summary: "M3 3h7v8H3ZM14 3h7v5h-7ZM3 15h7v6H3ZM14 12h7v9h-7Z",
    analysis: "M3 3v18h18M6 15l5-6 4 3 6-8m-5 0h5v5",
    search: "M18 10.5a7.5 7.5 0 1 1-15 0 7.5 7.5 0 1 1 15 0ZM16 16l5.5 5.5",
    price: "M3 21h18M5 21V6l10-3v18m0-12 5 1v11M8 9h1m2-1h1m-4 5h1m2-1h1m-4 5h1m2-1h1",
    rent: "M21 8a6 6 0 1 1-12 0 6 6 0 1 1 12 0Zm-11 3L3 18v3h4v-3h3v-3h2l2-1m2-8h.5",
    equity: "M20 7H5a2 2 0 0 1 0-4h13v4M3 5v14a2 2 0 0 0 2 2h15V7m1 5h-5a2 2 0 0 0 0 4h5Z",
    works: "M14 4a6 6 0 0 0-4 7L3 18a2.1 2.1 0 0 0 3 3l7-7a6 6 0 0 0 8-7l-4 4-4-4 4-4q-2-.2-3 1Z",
    years: "M4 5h16v16H4ZM4 10h16M8 3v4m8-4v4M8 14h1m3 0h1m3 0h1m-9 3h1m3 0h1",
    rate: "M4 20 20 4M10 7a3 3 0 1 1-6 0 3 3 0 1 1 6 0Zm10 10a3 3 0 1 1-6 0 3 3 0 1 1 6 0Z",
    save: "M7 18H6a5 5 0 0 1-1-10 7 7 0 0 1 13 1 4.5 4.5 0 0 1 0 9h-1M8 14l3 3 5-6",
    arrow: "M5 12h14m-6-6 6 6-6 6",
    clock: "M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0ZM12 7v5l3 2",
    down: "M6 9l6 6 6-6",
    plus: "M12 5v14M5 12h14",
    grid: "M3 5h18M3 12h18M3 19h18M8 3v4m8 3v4m-6 3v4",
  };
  const icon = name => '<svg class="line-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.65" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="' + paths[name] + '"/></svg>';
  const labels = {
    performance: "Rendement", scenarios: "Scénarios", risk: "Risques",
    funding: "Achat et crédit", sale: "Revente",
    accounts: "Trésorerie", optimization: "Optimisation", strategy: "Résidence principale"
  };
  function navigate(main, analysis) {
    document.body.dataset.view = main;
    $("analysis-title").textContent = labels[analysis] || "Performance";
    $("project-compare").hidden = main === "summary";
    for (const id of ["chapters", "topics", "files"]) $(id).open = false;
    $("summary-compare").hidden = main !== "summary";
    const intro = $("page-" + main).querySelector(".intro");
    const tools = document.querySelector(".utilities");
    const host = main === "project" && !matchMedia("(max-width:850px)").matches ? $("preview") : intro;
    if (tools.parentElement !== host) host.prepend(tools);
    // Garder le bandeau fiscal visible et adjacent au mode sélectionné.
    if (intro.nextElementSibling !== $("tax-summary")) intro.after($("tax-summary"));
  }

  const example = Object.freeze({
    price: 200000, rent: 1100, equity: 40000, works: 8000, notary: 7.5, years: 20,
    rate: 3.2, insurance: 0.25, charges: 60, tax: 1200, pno: 120, vacancy: 0.5,
    rent_growth: 1, growth: 1.5, sale_fee: 4, horizon: 15
  });
  let exampleResult;
  function pristine(p) {
    // Ne jamais proposer de remplacer des hypothèses ou un foyer préexistants.
    const empty = Finance.defaults();
    return !p.price && !p.fiscal && Object.keys(empty).every(key =>
      JSON.stringify(p[key]) === JSON.stringify(empty[key])) &&
      !p.dpe && !p.rentProvision && !p.confirmedZeros?.length && !LolaStorage.hasSavedProject();
  }

  const seriesById = new Map();
  function seriesOf(a) {
    const n = 12 * a.inputs.horizon;
    return a.inputs.sell ? a.saleGains.slice(0, n + 1) : [a.initial_gain, ...a.gain_series.slice(0, n)];
  }
  function chart(a, id, f) {
    const values = seriesOf(a), n = values.length - 1;
    const min = Math.min(0, ...values), max = Math.max(0, ...values);
    if (!n || !values.every(Number.isFinite)) return "";
    const x = i => 3 + 394 * i / n;
    const y = v => max === min ? 52 : 95 - 84 * (v - min) / (max - min);
    const line = values.map((v, i) => (i ? "L" : "M") + x(i).toFixed(2) + " " + y(v).toFixed(2)).join("");
    const zero = y(0);
    const point = i => '<circle cx="' + x(i) + '" cy="' + y(values[i]) + '" r="4" fill="#f3d9a1" stroke="#193e36" stroke-width="1.5"/>';
    const crossing = a.inputs.sell && a.be != null && a.be > 0 && a.be < n ? point(a.be) : "";
    const tick = i => (i === 0 ? "Achat" : f.duration(i));
    const read = i => tick(i) + " · " + f.signed(values[i]);
    seriesById.set(id, { read, x, y, values });
    return `<div class="trend" data-trend="${id}">
      <svg viewBox="0 0 400 106" preserveAspectRatio="none" aria-hidden="true">
        <defs><linearGradient id="wash-${id}" x1="0" x2="0" y1="0" y2="1">
          <stop stop-color="#f8d591" stop-opacity=".29"/><stop offset="1" stop-color="#e4d59f" stop-opacity=".015"/>
        </linearGradient></defs>
        <path d="${line}L397 106H3Z" fill="url(#wash-${id})"/>
        <path d="M3 ${zero}H397" stroke="#edf9ef" opacity=".52" stroke-dasharray="4 5"/>
        <path class="trace" pathLength="1" d="${line}" fill="none" stroke="#f4d395" stroke-width="2.3" stroke-linejoin="round" vector-effect="non-scaling-stroke"/>
        ${crossing}${point(n)}
        <g class="cursor" visibility="hidden"><path d="M0 0V106" stroke="#fff" opacity=".8"/><circle r="5" fill="#fff"/></g>
      </svg>
      <span class="trend-zero" style="top:${zero / 1.06}%">0 €</span>
      <input type="range" min="0" max="${n}" step="1" value="${n}" aria-label="Explorer l’enrichissement mensuel${id === 'sample' ? ' de l’exemple' : ''}" aria-valuetext="${read(n)}">
      <span class="trend-label" role="status" hidden></span>
      <div class="trend-axis"><span>Achat</span>${a.inputs.horizon >= 3 ? "<span>" + tick(Math.round(n / 2)) + "</span>" : ""}<span>${tick(n)}</span></div>
    </div>`;
  }
  function bindProjection(root) {
    const el = root.querySelector(".trend");
    if (!el) return;
    const { read, x, y, values } = seriesById.get(el.dataset.trend);
    const input = el.querySelector("input"), caption = el.querySelector(".trend-label");
    const toolbar = root.querySelector(".trend-steps");
    let selected = null;
    const cursor = el.querySelector(".cursor");
    function refresh(i) {
      input.value = i;
      input.setAttribute("aria-valuetext", read(i));
      caption.textContent = read(i);
      caption.hidden = false;
      cursor.setAttribute("transform", "translate(" + x(i) + " 0)");
      cursor.querySelector("circle").setAttribute("cy", y(values[i]));
      cursor.setAttribute("visibility", "visible");
    }
    function clear() {
      if (selected !== null) return refresh(selected);
      caption.hidden = true;
      cursor.setAttribute("visibility", "hidden");
    }
    // Ces commandes explorent une série déjà calculée. Elles ne changent
    // ni le projet, ni les autres indicateurs, ni la fiche A4.
    function choose(i) {
      selected = i;
      for (const btn of toolbar?.querySelectorAll("button") || [])
        btn.setAttribute("aria-pressed", String(Number(btn.dataset.month) === i));
      refresh(i);
    }
    if (toolbar) toolbar.onclick = e => {
      const btn = e.target.closest("button");
      if (btn) choose(Number(btn.dataset.month));
    };
    input.oninput = e => {
      e.stopPropagation();
      if (toolbar) choose(Number(input.value));
      else refresh(Number(input.value));
    };
    input.onfocus = input.onkeydown = () => refresh(Number(input.value));
    input.onpointermove = event => {
      if (event.pointerType !== "mouse" || event.buttons) return;
      const rect = input.getBoundingClientRect();
      refresh(Math.round(Math.min(1, Math.max(0, (event.clientX - rect.left) / rect.width)) * (values.length - 1)));
    };
    input.onpointerleave = e => { if (e.pointerType === "mouse" && !input.matches(":focus-visible")) clear(); };
    input.onblur = clear;
  }

  function preview(d, f) {
    const sample = pristine(d.inputs);
    if (!d.inputs.price) {
      return `<div class="panorama blank">
        <span class="blank-label">Votre estimation</span>
        <strong>Que vous restera-t-il<br> après la revente ?</strong>
        <p>Indiquez le prix et le loyer pour estimer votre gain, votre effort mensuel et le délai pour rentrer dans vos frais.</p>
        ${sample ? '<button id="sample-open" type="button" aria-haspopup="dialog">Découvrir un exemple ' + icon("arrow") + '</button>' : ""}
      </div>`;
    }
    const a = d.result, p = a.inputs;
    const info = '<i aria-hidden="true">?</i>';
    const metric = (key, label, value) =>
      `<button type="button" data-metric="${key}"><span>${label}${info}</span><b>${value}</b></button>`;
    const mode = p.afterTax ? "Après fiscalité estimée" : "Avant fiscalité";
    const term = icon("clock") + f.duration(p.horizon * 12);
    const note = p.sell ? "Revente incluse" : "Sans revente";
    return `<div class="panorama">
      <div class="preview-caption">
        <span class="live-state">${f.incomplete ? 'Estimation provisoire' : 'Estimation'}</span>
        <button type="button" class="edit-period" data-edit="horizon" aria-label="Modifier la durée de détention">${term}${icon("down")}</button>
      </div>
      <button class="trend-name" type="button" data-metric="gain">Enrichissement net ${info}</button>
      <strong>${f.signed(a.gain)}</strong>
      <small>${f.fiscalWarning ? 'Fiscalité suspendue · ' : ''}${mode} · ${note.toLowerCase()}</small>
      ${chart(a, 'project', f)}
      <div class="preview-grid">
        ${metric("cashflow", "Flux / mois · an 1", f.signed(a.cf_month))}
        ${metric("irr", "TRI annuel", f.percent(a.irr))}
        ${metric("breakeven", p.sell ? "Seuil" : "Seuil si vente", f.duration(a.be) + (a.be > p.horizon * 12 ? " (hors durée)" : ""))}
      </div>
    </div>`;
  }

  function overview(d, f) {
    const parent = document.querySelector(".overview-primary");
    let host = $("overview-curve");
    if (!host) {
      host = document.createElement("div");
      host.id = "overview-curve";
      parent.append(host);
    }
    host.hidden = !d.inputs.price;
    host.replaceChildren();
    if (host.hidden) return;
    const a = d.result;
    const n = d.inputs.horizon * 12;
    const steps = new Map([[n / 2, "Mi-parcours"], [n, "Horizon"]]);
    if (d.inputs.sell && a.be != null && a.be > 0 && a.be < n) steps.set(a.be, "Au seuil");
    const title = d.inputs.sell ? "Explorer une autre date de revente" : "Explorer le gain sans cession";
    host.innerHTML = '<div class="trend-hint">' + title + '</div>' +
      chart(a, "summary", f) + '<div class="trend-steps" role="group" aria-label="Lire la courbe sans changer le projet">' +
      [...steps].sort((a,b) => a[0] - b[0]).map(([month, label]) =>
        '<button type="button" aria-pressed="false" data-month="' + month + '">' + label + '</button>'
      ).join("") + '</div>';
    bindProjection(host);
  }

  function setupFinder(app) {
    const finder = $("finder"), list = $("finder-list"), query = $("finder-query");
    const normalize = s => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
    const jump = el => {
      for (let d = el.closest("details"); d; d = d.parentElement.closest("details")) d.open = true;
      if (!el.matches("button,input,select,summary")) el.tabIndex = -1;
      el.focus({ preventScroll: true });
      el.scrollIntoView({ block: "center", behavior: "instant" });
    };
    const field = id => {
      app.showPage("project", false);
      const el = $(id);
      jump(el);
      if (el.type === "text") el.select();
    };
    const study = (tab, id) => {
      if (!app.state.inputs.price && tab !== "strategy") return field("project-price");
      app.showPage("analysis", false, tab);
      const box = $(id);
      jump(box.matches("details") ? box.querySelector("summary") : box);
    };
    const summary = id => {
      if (!app.state.inputs.price) return field("project-price");
      app.showPage("summary", false);
      document.querySelector('[data-scroll="section-' + id + '"]').click();
    };
    const actions = [
      ["Ventes et loyers du secteur", "Le bien · Commune", () => field("project-city")],
      ["Simuler une offre", "Prix · négociation", () => study("optimization", "offer-lab")],
      ["DPE et rénovation", "Travaux · bail", () => study("risk", "energy-lab")],
      ["Fiscalité et revenus", "Foyer · impôts", () => $("configure-tax").click()],
      ["Comparer des projets", "Deux à quatre simulations", () => $(app.state.page === "summary" ? "summary-compare" : "project-compare").click()],
      ["Mes simulations", "Enregistrer · portefeuille", () => $("open-library").click()],
      ["Fiche de décision", "PDF · dépenses", () => $("open-sheet").click()],
      ["TRI et valeur actuelle nette", "Diagnostic · VAN", () => study("performance", "investment-diagnostic")],
      ["Tester mes hypothèses", "Scénarios", () => study("scenarios", "scenarios-title")],
      ["Échéancier du crédit", "Amortissement · annuités · Excel et PDF", () => study("funding", "credit-plan")],
      ["Impayés et réserve", "Retard de paiement", () => study("risk", "arrears")],
      ["Valeur de sortie", "Revente · seuils", () => study("sale", "analysis-sale")],
      ["Flux et coûts", "Trésorerie · comptes annuels", () => study("accounts", "analysis-accounts")],
      ["Coût du projet", "Synthèse · acquisition", () => summary("acquisition")],
      ["Effort mensuel", "Synthèse · trésorerie", () => summary("operating")],
      ["Gain à la revente", "Synthèse · patrimoine", () => summary("wealth")],
      ["Budget du foyer", "Synthèse · revenus", () => summary("personal")],
      ["Résidence principale", "Comparaison", () => study("strategy", "page-strategy")],
    ];
    let catalog;
    function filter() {
      const match = normalize(query.value.trim()).split(/\s+/);
      list.replaceChildren();
      for (const [label, group, run] of catalog) {
        if (!match.every(q => normalize(label + " " + group).includes(q))) continue;
        const btn = document.createElement("button");
        btn.type = "button";
        const detail = document.createElement("small");
        detail.textContent = group;
        btn.append(label, detail);
        btn.onclick = () => {
          finder.close();
          if (app.applySettings()) run();
        };
        list.append(btn);
      }
      if (!list.childElementCount) list.textContent = "Aucun résultat. Essayez un autre mot.";
      list.scrollTop = 0;
    }
    function open() {
      if (document.querySelector("dialog[open]")) return;
      $("files").open = false;
      catalog = [...actions];
      for (const el of document.querySelectorAll('#settings-panel [data-field][id^="project-"]')) {
        const name = el.labels?.[0]?.textContent.trim();
        if (!name || el.disabled || el.closest("#settings-panel [hidden]")) continue;
        const group = el.closest(".options > details")?.querySelector("summary span")?.firstChild?.textContent || "Les essentiels";
        catalog.push([name, group, () => field(el.id)]);
      }
      query.value = "";
      filter();
      finder.showModal();
      query.focus();
    }
    $("finder-open").onclick = open;
    $("finder-close").onclick = () => finder.close();
    query.oninput = filter;
    finder.onkeydown = e => {
      if (e.key === "Enter" && e.target === query) {
        e.preventDefault();
        list.firstElementChild?.click();
      }
      if (e.key !== "ArrowDown" && e.key !== "ArrowUp") return;
      e.preventDefault();
      const next = e.target === query ? list.firstElementChild :
        e.key === "ArrowDown" ? e.target.nextElementSibling : e.target.previousElementSibling;
      (next || query).focus();
    };
    document.addEventListener("keydown", e => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k" && !document.querySelector("dialog[open]")) {
        e.preventDefault();
        open();
      }
    });
  }

  function start() {
    const app = window.LolaApp;
    if (!app?.ready) return;
    for (const btn of document.querySelectorAll("#spaces button")) {
      btn.insertAdjacentHTML("afterbegin", icon(btn.dataset.page));
    }
    $("finder-open").insertAdjacentHTML("afterbegin", icon("search"));
    if (!/Mac|iPad|iPhone/.test(navigator.platform)) $("finder-open").querySelector("kbd").textContent = "Ctrl K";
    for (const button of document.querySelectorAll("#rail-tools button")) {
      const text = button.textContent.trim();
      button.setAttribute("aria-label", text);
      button.title = text;
      button.lastChild.replaceWith(Object.assign(document.createElement("span"), { textContent: text }));
    }
    function decorate() {
      for (const field of document.querySelectorAll("#inputs-quick [data-field]")) {
        if (!field.parentElement.querySelector("svg")) field.insertAdjacentHTML("beforebegin", icon(field.dataset.field));
      }
    }
    decorate();
    new MutationObserver(decorate).observe($("inputs-quick"), { childList: true });
    const demo = $("demo-details");
    $("quick-preview").addEventListener("click", e => {
      if (!e.target.closest("#sample-open") || !app.applySettings() || !pristine(app.state.inputs)) return;
      const { money, percent, duration } = app.format;
      exampleResult ??= Finance.projection(example);
      const p = exampleResult.inputs;
      $("demo-values").innerHTML = '<dl class="ir-lines">' + [
        ["Prix et frais d’achat", money(p.price) + " + " + percent(p.notary)],
        ["Apport et travaux", money(p.equity) + " et " + money(p.works)],
        ["Prêt et assurance", duration(p.years * 12) + " à " + percent(p.rate) + " + " + percent(p.insurance)],
        ["Loyer mensuel hors charges", money(p.rent)],
        ["Vacance annuelle", "0,5 mois"],
        ["Charges mensuelles", money(p.charges)],
        ["Taxe foncière et assurance par an", money(p.tax) + " + " + money(p.pno)],
        ["Hausse annuelle du loyer / du prix", percent(p.rent_growth) + " / " + percent(p.growth)],
        ["Revente et frais", duration(p.horizon * 12) + " · " + percent(p.sale_fee)],
        ["Rendement cible", percent(p.required_return)]
      ].map(([label, amount]) => '<div><dt>' + label + '</dt><dd>' + amount + '</dd></div>').join("") + '</dl>';
      demo.showModal();
    });
    $("demo-close").onclick = () => demo.close();
    $("demo-use").onclick = () => {
      demo.close();
      if (!pristine(app.state.inputs)) return;
      try {
        app.openProject({ ...app.projectData(), inputs: { ...example } });
        $("project-price").focus({ preventScroll: true });
      } catch (e) {
        $("project-error").textContent = e.message;
      }
    };
    setupFinder(app);
    // Les actions d’édition restent dans le menu. L’impression et la comparaison
    // ont également leur place à côté de la synthèse qu’elles utilisent.
    const reports = document.querySelector(".report-tools");
    reports.append($("summary-compare"), $("open-sheet"));
    const topics = $("topics");
    const captions = {
      performance: "Rendement et création de valeur", funding: "Acquisition et crédit",
      accounts: "Revenus et dépenses par période", sale: "Revente et capital restant",
      risk: "Risques et impayés", scenarios: "Scénarios et sensibilité",
      optimization: "Prix et loyer à viser", strategy: "Achat de la résidence principale",
    };
    for (const button of topics.querySelectorAll("button")) button.textContent = captions[button.dataset.analysis];
    for (const menu of [topics, $("chapters")]) {
      const trigger = menu.querySelector("summary");
      document.addEventListener("click", e => {
        if (!menu.open || e.target.closest("[data-contents]")) return;
        if (!menu.contains(e.target) || e.target.closest("button")) menu.open = false;
      });
      menu.addEventListener("toggle", () => {
        if (menu !== topics && menu.open && menu.querySelector("nav").getBoundingClientRect().bottom > innerHeight)
          trigger.scrollIntoView({block:"start",behavior:"instant"});
      });
      menu.addEventListener("keydown", e => {
        if (e.key === "Escape") {
          menu.open = false;
          trigger.focus();
        }
      });
      menu.addEventListener("focusout", e => {
        if (e.relatedTarget && !menu.contains(e.relatedTarget)) menu.open = false;
      });
    }
  }
  return Object.freeze({ start, navigate, preview, bindProjection, overview, seriesOf });
})();
