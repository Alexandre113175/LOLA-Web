/* LOLA — Graphiques patrimoniaux V10.0.0 */
(() => {
  "use strict";
  const palette = ["#263e3a", "#8b7656", "#65717b", "#397a68", "#a13e3a"];
  const fmt = new Intl.NumberFormat("fr-FR", {
    style: "currency",
    currency: "EUR",
    maximumFractionDigits: 0,
  });
  const money = (v) => (Number.isFinite(v) ? fmt.format(Math.abs(v) < 0.5 ? 0 : v) : "—");
  const esc = (v) =>
    String(v ?? "").replace(
      /[&<>"']/g,
      (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c],
    );
  const $ = (id) => document.getElementById(id);
  const sum = (a) => a.reduce((s, v) => s + v, 0);
  let current = null,
    queued = false;
  const widths = new WeakMap();
  const observer =
    typeof ResizeObserver === "function"
      ? new ResizeObserver((entries) => {
          let changed = false;
          for (const e of entries) {
            const w = Math.round(e.contentRect.width);
            if (widths.get(e.target) !== w) {
              widths.set(e.target, w);
              changed = true;
            }
          }
          if (changed) schedule();
        })
      : null;
  function schedule() {
    if (queued) return;
    queued = true;
    requestAnimationFrame(() => {
      queued = false;
      if (current) safeRender(current);
    });
  }
  function style() {
    if ($("lola-chart-style")) return;
    const s = document.createElement("style");
    s.id = "lola-chart-style";
    s.textContent = `.lc{margin:20px 0;padding:20px 0;border-top:1px solid var(--border,#e1e5eb);color:var(--ink,#152238);min-width:0}.lc h3{font-size:17px;margin:0 0 6px}.lc p{font-size:13px;color:var(--muted,#77818f);margin:6px 0 14px}.lc svg{display:block;width:100%;height:auto;overflow:visible;touch-action:pan-y}.lc-legend{display:flex;flex-wrap:wrap;gap:10px 20px;font-size:12px;margin:12px 0}.lc-legend span{display:inline-flex;align-items:center;gap:7px}.lc-legend i{width:10px;height:10px;border-radius:50%;display:inline-block}.lc-readout{min-height:44px;font-size:13px;padding:10px 12px;background:var(--surface-soft,#f3f4f6);border-radius:6px;line-height:1.6}.lc details{margin-top:14px;font-size:12px}.lc summary{cursor:pointer}.lc table{width:100%;border-collapse:collapse;font-variant-numeric:tabular-nums}.lc td,.lc th{padding:8px;text-align:right;border-bottom:1px solid var(--border,#e1e5eb)}.lc td:first-child,.lc th:first-child{text-align:left}.lc-table{overflow-x:auto}.lc-empty{font-size:13px;color:var(--muted,#77818f)}@media(max-width:600px){.lc{padding:12px 0}.lc h3{font-size:15px}.lc-legend{gap:8px 12px}}`;
    document.head.append(s);
  }
  function annual(series, n, initial = false) {
    if (!Array.isArray(series)) return [];
    return Array.from({ length: n + 1 }, (_, y) =>
      y === 0 ? (initial ? series[0] : null) : (series[y * 12 - (initial ? 0 : 1)] ?? null),
    );
  }
  function average(series, n) {
    if (!Array.isArray(series)) return [];
    return Array.from({ length: n }, (_, i) => {
      const a = series.slice(i * 12, i * 12 + 12);
      return a.length === 12 ? sum(a) / 12 : null;
    });
  }
  function cumulative(series, n) {
    if (!Array.isArray(series)) return [];
    return Array.from({ length: n + 1 }, (_, i) =>
      i === 0 ? 0 : series.length >= i * 12 ? sum(series.slice(0, i * 12)) : null,
    );
  }
  function line(id, title, note, labels, series, marker = null) {
    const el = $(id);
    if (!el) return;
    observer?.observe(el);
    if (!el.getClientRects().length || el.clientWidth < 30) return;
    series = series.filter((s) => s.values.some(Number.isFinite));
    if (!series.length) {
      el.innerHTML = '<p class="lc-empty">Données indisponibles.</p>';
      return;
    }
    // Sur rotation ou redimensionnement, conserver la lecture du même dossier.
    const previous = el.querySelector(".lc");
    const same = previous && previous.analysis === current?.result;
    const open = same && previous.querySelector("details")?.open;
    const active = same && previous.contains(document.activeElement) ? document.activeElement.tagName : null;
    const vals = series.flatMap((s) => s.values.filter(Number.isFinite));
    let lo = Math.min(0, ...vals),
      hi = Math.max(0, ...vals);
    if (hi === lo) hi = lo + 1;
    const W = Math.max(
        280,
        el.clientWidth -
          parseFloat(getComputedStyle(el).paddingLeft) -
          parseFloat(getComputedStyle(el).paddingRight),
      ),
      H = W < 500 ? 250 : 300,
      L = W < 500 ? 67 : 85,
      R = 26,
      T = 16,
      B = 36;
    const x = (i) => L + ((W - L - R) * i) / Math.max(1, labels.length - 1),
      y = (v) => T + ((H - T - B) * (hi - v)) / (hi - lo);
    const short = (v) =>
      Math.abs(v) >= 1e6
        ? (v / 1e6).toLocaleString("fr-FR", { maximumFractionDigits: 1 }) + " M€"
        : Math.abs(v) >= 1000
          ? (v / 1000).toLocaleString("fr-FR", { maximumFractionDigits: 1 }) + " k€"
          : Math.round(v) + " €";
    let svg = "";
    for (let i = 0; i <= 4; i++) {
      const v = lo + ((hi - lo) * i) / 4;
      svg += `<line x1="${L}" x2="${W - R}" y1="${y(v)}" y2="${y(v)}" stroke="#d8d4cb"/><text x="${L - 8}" y="${y(v) + 4}" text-anchor="end" font-size="11" fill="#626966">${esc(short(v))}</text>`;
    }
    if (lo < 0 && hi > 0)
      svg += `<line x1="${L}" x2="${W - R}" y1="${y(0)}" y2="${y(0)}" stroke="#8793a0" stroke-dasharray="4 4"/>`;
    const step = Math.max(1, Math.ceil((labels.length - 1) / (W < 500 ? 4 : 8)));
    labels.forEach((label, i) => {
      if ((i % step === 0 && labels.length - 1 - i >= step * 0.68) || i === labels.length - 1)
        svg += `<text x="${x(i)}" y="${H - 12}" text-anchor="middle" font-size="11" fill="#626966">${esc(label)}</text>`;
    });
    series.forEach((s, j) => {
      let path = "",
        active = false;
      s.values.forEach((v, i) => {
        if (!Number.isFinite(v)) {
          active = false;
          return;
        }
        path += `${active ? "L" : "M"}${x(i)},${y(v)} `;
        active = true;
      });
      svg += `<path d="${path}" fill="none" stroke="${s.color || palette[j % palette.length]}" stroke-width="2.5" stroke-linejoin="round" stroke-linecap="round"/>`;
    });
    if (marker != null && marker < labels.length) {
      svg += `<line x1="${x(marker)}" x2="${x(marker)}" y1="${T}" y2="${H - B}" stroke="#96753b" stroke-dasharray="5 3"/><circle cx="${x(marker)}" cy="${y(series[0].values[marker])}" r="5" fill="#b49a68" stroke="white"/>`;
    }
    el.innerHTML = `<section class="lc"><h3>${esc(title)}</h3><p>${esc(note)}</p><div class="lc-legend">${series.map((s, j) => `<span><i style="background:${s.color || palette[j % palette.length]}"></i>${esc(s.name)}</span>`).join("")}</div><svg viewBox="0 0 ${W} ${H}" role="img" aria-label="${esc(title)}" tabindex="0">${svg}<line class="lc-cursor" y1="${T}" y2="${H - B}" stroke="#79684e" stroke-dasharray="3 3"/><g class="lc-dots"></g></svg><div class="lc-readout" aria-live="polite"></div><details><summary>Consulter les données</summary><div class="lc-table"><table><thead><tr><th>Horizon</th>${series.map((s) => `<th>${esc(s.name)}</th>`).join("")}</tr></thead><tbody>${labels.map((l, i) => `<tr><td>${esc(l)}</td>${series.map((s) => `<td>${money(s.values[i])}</td>`).join("")}</tr>`).join("")}</tbody></table></div></details></section>`;
    const plot = el.querySelector("svg");
    const view = el.querySelector(".lc");
    view.analysis = current?.result;
    const details = view.querySelector("details");
    details.open = !!open;
    const hint = id + "-keys";
    const small = document.createElement("small");
    small.id = hint;
    small.textContent = "Touchez la courbe ou utilisez les flèches ← → pour parcourir les valeurs.";
    plot.setAttribute("aria-describedby", hint);
    plot.after(small);
    let index = same ? previous.index : labels.length - 1;
    function select(i) {
      index = Math.max(0, Math.min(labels.length - 1, i));
      view.index = index;
      const cursor = plot.querySelector(".lc-cursor");
      cursor.setAttribute("x1", x(index));
      cursor.setAttribute("x2", x(index));
      plot.querySelector(".lc-dots").innerHTML = series
        .map((s, j) =>
          Number.isFinite(s.values[index])
            ? `<circle cx="${x(index)}" cy="${y(s.values[index])}" r="4" fill="${s.color || palette[j % palette.length]}" stroke="white" stroke-width="1.5"/>`
            : "",
        )
        .join("");
      el.querySelector(".lc-readout").innerHTML =
        `<strong>${esc(labels[index])}</strong> · ` +
        series.map((s) => `${esc(s.name)} : <strong>${money(s.values[index])}</strong>`).join(" · ");
    }
    function point(e) {
      const r = plot.getBoundingClientRect();
      if (!r.width) return;
      const fraction = ((e.clientX - r.left) * W / r.width - L) / (W - L - R);
      const i = Math.round(fraction * (labels.length - 1));
      if (i !== index) select(i);
    }
    plot.addEventListener("pointerdown", point);
    plot.addEventListener("pointermove", point);
    plot.addEventListener("keydown", (e) => {
      if (e.key === "Home" || e.key === "End") {
        e.preventDefault();
        select(e.key === "Home" ? 0 : labels.length - 1);
      } else if (e.key === "ArrowLeft" || e.key === "ArrowRight") {
        e.preventDefault();
        select(index + (e.key === "ArrowLeft" ? -1 : 1));
      }
    });
    select(index);
    if (active === "svg") plot.focus({preventScroll: true});
    if (active === "SUMMARY") details.querySelector("summary").focus({preventScroll: true});
  }
  function bars(id, title, note, items) {
    const el = $(id);
    if (!el) return;
    const valid = items.filter((i) => Number.isFinite(i.value));
    const max = Math.max(1, ...valid.map((i) => Math.abs(i.value)));
    const mixed = valid.some(item => item.value < 0);
    const tracks = valid.map(({ name, value }) => {
      const width = Math.abs(value) / max * (mixed ? 50 : 100);
      const left = mixed ? 50 - (value < 0 ? width : 0) : 0;
      const sign = mixed && value >= 0.5 ? "+" : "";
      return `<div class="bar-measure"><div><span>${esc(name)}</span>
        <strong>${sign}${money(value)}</strong></div>
        <div aria-hidden="true" class="bar-line${mixed ? " diverging" : ""}">
          <i style="width:${width}%;left:${left}%;background:${value < 0 ? palette[4] : palette[0]}"></i>
        </div></div>`;
    });
    el.innerHTML = `<section class="lc"><h3>${esc(title)}</h3><p>${esc(note)}</p>${tracks.join("")}</section>`;
  }
  function summaryVisuals(a, p) {
    const el = $("financing-distribution");
    if (el) {
      const total = a.equity + a.debt;
      const share = total > 0 ? (a.equity / total) * 100 : 0;
      el.innerHTML = `<section class="visual-block"><h3>Financement du projet</h3><div class="visual-total">${money(total)}</div><div class="contribution-bar" role="img" aria-label="Apport ${share.toFixed(1)} %"><div class="contribution-owner" style="width:${share}%"></div><div class="contribution-tenant" style="width:${100 - share}%"></div></div><div class="contribution-labels"><div><span>Apport · ${share.toLocaleString("fr-FR", { maximumFractionDigits: 1 })} %</span><strong>${money(a.equity)}</strong></div><div><span>Crédit · ${(100 - share).toLocaleString("fr-FR", { maximumFractionDigits: 1 })} %</span><strong>${money(a.debt)}</strong></div></div></section>`;
    }
    const cash = $("self-financing");
    if (cash) {
      const s = Finance.periodStatement(p, a, "monthly");
      bars("self-financing", "Équilibre mensuel — année 1", `Cash-flow net : ${money(s.cash)} par mois`, [
        { name: "Loyers encaissés", value: s.rent },
        { name: "Charges et travaux exceptionnels", value: s.opex + s.capex },
        { name: "IR et PS", value: s.incomeTax },
        { name: "Capital remboursé", value: s.principal },
        { name: "Intérêts et assurance", value: s.interest + s.insurance },
      ]);
    }
  }
  function render(state) {
    current = state;
    style();
    const d = state?.result,
      a = d?.result,
      p = state?.inputs;
    if (!a || !p) return;
    const n = Math.max(1, Math.floor(p.horizon)),
      labels = Array.from({ length: n + 1 }, (_, i) => "An " + i),
      s = (name, values, color) => ({ name, values, color });
    if (!(p.price > 0)) {
      for (const id of [
        "overview-trajectory",
        "financing-distribution",
        "self-financing",
        "property-wealth-chart",
        "enrichment-chart",
        "cashflow-evolution-chart",
        "loan-amortization-chart",
        "alternative-wealth-chart",
        "resale-risk-chart",
        "optimization-chart",
        "strategy-wealth-chart",
        "strategy-budget-chart",
      ])
        if ($(id)) $(id).innerHTML = "";
      return;
    }
    if (state.page === "summary") {
      summaryVisuals(a, p);
      const monthlyLabels = Array.from({ length: n * 12 + 1 }, (_, i) => (i % 12 ? "M" + i : "An " + i / 12));
      const threshold =
        a.be == null || a.be > n * 12
          ? "Seuil non atteint sur la détention."
          : "Repère doré · seuil au mois " + a.be + ".";
      line(
        "overview-trajectory",
        "Enrichissement en cas de vente",
        `Cession hypothétique chaque mois sur ${n} ${n === 1 ? "an" : "ans"}, ${p.afterTax ? "après fiscalité estimée" : "avant fiscalité"}. ${threshold}`,
        monthlyLabels,
        [s("Enrichissement net", a.saleGains.slice(0, n * 12 + 1), "#173f35")],
        a.be,
      );
      line(
        "property-wealth-chart",
        "Constitution du patrimoine",
        "Valeur du bien, dette résiduelle et valeur nette terminale selon les hypothèses de sortie.",
        labels,
        [
          s("Valeur du bien", [a.market, ...annual(a.value_series, n).slice(1)]),
          s("Dette restante", annual(a.balance, n, true), palette[2]),
          s("Valeur nette terminale", annual(a.terminal_series, n, true), palette[1]),
        ],
      );
      line(
        "enrichment-chart",
        "Enrichissement net",
        (a.be == null
          ? "Aucun seuil de rentabilité nominale identifié."
          : a.be === 0
            ? "Le seuil est atteint dès l’acquisition."
            : `Premier seuil atteint après ${window.LolaApp?.format?.duration?.(a.be) ?? a.be + " mois"}${a.be > n * 12 ? ", au-delà de la détention choisie" : ""}.`) +
          (p.afterTax ? " Gain après fiscalité estimée." : " Gain avant fiscalité."),
        labels,
        [s("Enrichissement net", [a.initial_gain, ...annual(a.gain_series, n).slice(1)], palette[0])],
      );
      line(
        "cashflow-evolution-chart",
        "Trésorerie mensuelle moyenne",
        "Moyenne des douze mois de chaque année, travaux exceptionnels inclus dans le cash-flow.",
        labels.slice(1),
        [
          s("Loyers encaissés", average(a.rent_series, n)),
          s("Service de la dette", average(a.service_series, n), palette[1]),
          s("Cash-flow net", average(a.cf, n), palette[3]),
        ],
      );
    } else if (state.page === "analysis") {
      if (state.analysis === "performance") {
        const m = Math.max(1, Math.floor(p.years)),
          years = Array.from({ length: m + 1 }, (_, i) => "An " + i);
        line(
          "loan-amortization-chart",
          "Amortissement du crédit",
          "Capital restant dû et coûts cumulés sur la durée du prêt.",
          years,
          [
            s("Dette restante", annual(a.balance, m, true)),
            s("Capital remboursé", cumulative(a.principal_series, m), palette[1]),
            s("Intérêts cumulés", cumulative(a.interest_series, m), palette[2]),
            s("Assurance cumulée", cumulative(a.insurance_series, m), palette[3]),
          ],
        );
        const alt = d.alternative;
        if (alt)
          line(
            "alternative-wealth-chart",
            "Immobilier et placement financier",
            "Comparaison à capitaux personnels identiques, selon les séries du moteur financier.",
            labels,
            [
              s("Immobilier", annual(alt.property_series, n, true)),
              s("Placement financier", annual(alt.alternative_series, n, true), palette[1]),
            ],
          );
      }
      if (state.analysis === "risk" && d.resale)
        bars(
          "resale-risk-chart",
          "Seuils de valorisation à la sortie",
          "Valeurs immobilières nécessaires selon les objectifs.",
          [
            { name: "Valeur projetée", value: d.resale.current_value },
            { name: "Seuil nominal", value: d.resale.nominal_price },
            { name: "Rendement exigé", value: d.resale.target_price },
          ],
        );
      if (state.analysis === "optimization" && Array.isArray(state.optimizationResult))
        bars(
          "optimization-chart",
          "Impact sur la VAN",
          "Écart avec la VAN du projet, toutes les autres hypothèses restant identiques.",
          state.optimizationResult.map((v) => ({ name: v.label, value: v.delta_van })),
        );
    } else if (state.page === "strategy" && state.strategyResult && state.residence?.price > 0) {
      const c = state.strategyResult,
        A = c.strategies.A,
        B = c.strategies[c.alternative_key];
      if (!A || !B) return;
      line(
        "strategy-wealth-chart",
        "Trajectoires patrimoniales",
        "Seules les stratégies respectant les contraintes de liquidité sont représentées.",
        labels,
        [A, B].filter((v) => v.feasible).map((v, i) => s(v.name, annual(v.wealth, n, true), palette[i])),
      );
      line(
        "strategy-budget-chart",
        "Budget mensuel consacré au logement",
        "Flux personnels moyens annuels ; la faisabilité bancaire est évaluée séparément.",
        labels.slice(1),
        [A, B].map((v, i) => s(v.name, average(v.out, n), palette[i])),
      );
    }
  }
  function safeRender(state) {
    try {
      render(state);
    } catch (error) {
      console.warn("Graphique indisponible", error);
    }
  }
  window.LolaCharts = { version: "10.0.0", render: safeRender };
  window.addEventListener("resize", schedule);
  document.addEventListener(
    "toggle",
    (e) => {
      if (e.target.tagName === "DETAILS" && e.target.open && !e.target.closest(".lc")) schedule();
    },
    true,
  );
})();
