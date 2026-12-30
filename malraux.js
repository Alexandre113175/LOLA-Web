/* ROMÉO · CGI 199 tervicies. Cas contemporain, logement nu en direct.
   BOI-IR-RICI-200-10/20/30/40/50. Hypothèses et exclusions dans l'interface.
   Les dépenses retenues ne sont jamais déduites une seconde fois des loyers. */
"use strict";
const Malraux = (() => {
  const finance = typeof module === "undefined" ? Finance : require("./finance.js");
  const tax = typeof module === "undefined" ? Fiscality : require("./fiscality.js");
  const cap = 400000;
  function check(ok, msg) {
    if (!ok) throw new Error(msg);
  }
  const sum = (xs) => xs.reduce((a, b) => a + b, 0);
  const positive = (x) => Number.isFinite(x) && x >= 0 && x <= 1e9;
  const rates = { psmv: 30, pvap: 22, dup: 22, unknown: 0, none: 0 };

  // Les reports sont distincts du plafond pluriannuel de dépenses.
  function relief(payments, rate, capacity, consumed = 0) {
    check(
      Array.isArray(payments) && payments.length >= 1 && payments.length <= 4 && payments.every(positive),
      "Vérifiez les paiements des quatre années.",
    );
    check(
      [0, 22, 30].includes(rate) && positive(consumed) && consumed <= cap,
      "Vérifiez le taux ou le plafond consommé.",
    );
    const limits = Array.isArray(capacity) ? capacity : null;
    let left = cap - consumed;
    const stock = [],
      rows = [];
    for (let i = 0; i < payments.length + 3; i++) {
      const paid = payments[i] || 0,
        base = Math.min(left, paid),
        right = Math.round((base * rate) / 100);
      left -= base;
      let available = limits ? limits[i] : capacity;
      check(positive(available), "Renseignez l’impôt disponible pour chaque année.");
      stock.push({ year: i, amount: right });
      let used = 0,
        expired = 0;
      for (const vintage of stock) {
        const take = Math.min(available, vintage.amount);
        vintage.amount -= take;
        available -= take;
        used += take;
        if (i - vintage.year === 3) {
          expired += vintage.amount;
          vintage.amount = 0;
        }
      }
      rows.push({ paid, base, right, used, expired, carry: sum(stock.map((x) => x.amount)) });
    }
    const total = (k) => sum(rows.map((r) => r[k]));
    return {
      rows,
      base: total("base"),
      right: total("right"),
      used: total("used"),
      expired: total("expired"),
    };
  }
  const defaults = {
    name: "",
    year: 2027,
    price: 0,
    works: 0,
    fees: 0,
    equity: 0,
    rate: 3.5,
    insurance: 0.25,
    term: 20,
    duration: 18,
    wait: 1,
    rent: 0,
    costs: 0,
    chargeWork: 0,
    value: 0,
    years: 15,
    saleFees: 5,
    change: 0,
    plan: "unknown",
    verified: false,
    illustration: false,
    p1: 0,
    p2: 0,
    p3: 0,
    p4: 0,
    previous: 0,
    ir: null,
    tmi: null,
    regime: "real",
    taxed: true,
  };
  function example() {
    return {
      ...defaults,
      name: "Exemple · Bordeaux",
      price: 140000,
      works: 180000,
      fees: 13500,
      equity: 65000,
      rent: 1250,
      costs: 260,
      chargeWork: 90,
      value: 315000,
      plan: "psmv",
      illustration: true,
      p1: 100000,
      p2: 80000,
      ir: 10000,
      tmi: 30,
    };
  }
  // Paramètres partagés. V25 stocke « years » pour la détention et « term » pour le crédit.
  // Une liste explicite évite toute reprise silencieuse de mobilier ou de déductions LOLA.
  const sharedKeys =
    "city surface market_before_works furniture notary agency bank insurance_on_balance vacancy vacancy_actual vacancy_start rent_growth tax upkeep pno management gli extra_annual vacancy_charges cost_growth exceptional exceptional_year capex_events ira salary tax_income living other_loans housing_rent housing_charges housing_energy housing_insurance housing_growth initial_liquidity savings_rate minimum_reserve bank_rent_share max_debt_ratio required_return inflation effort_target equity_target gross_yield_target require_self_financing".split(
      " ",
    );
  const pick = (obj, keys) => Object.fromEntries(keys.map((k) => [k, obj[k]]));
  const householdKeys =
    "family children wage partner other deductions reductions credits actual partnerActual".split(" ");
  Object.assign(defaults, pick(finance.defaults(), sharedKeys), {
    sell: true,
    dpe: "",
    referenceSqm: null,
    propertyType: "A",
    feeMode: "amount",
    incomeMode: "manual",
    family: "single",
    children: 0,
    wage: null,
    partner: 0,
    other: 0,
    deductions: 0,
    reductions: 0,
    credits: 0,
    actual: null,
    partnerActual: null,
    switchReal: false,
    outside: 0,
  });
  const boolKeys = Object.keys(defaults).filter((k) => typeof defaults[k] === "boolean");
  function migrate(data) {
    const p = {
      ...defaults,
      ...pick(
        data,
        Object.keys(defaults).filter((k) => Object.hasOwn(data, k)),
      ),
    };
    check(
      typeof p.name === "string" &&
        p.name.length <= 70 &&
        typeof p.city === "string" &&
        p.city.length <= 110 &&
        boolKeys.every((k) => typeof p[k] === "boolean"),
      "Format de projet incompatible.",
    );
    // L'exemple ne constitue jamais une déclaration de vérification personnelle.
    if (p.illustration) p.verified = false;
    check(typeof p.dpe === "string" && /^[A-G]?$/.test(p.dpe), "DPE invalide.");
    check(
      ["A", "M"].includes(p.propertyType) &&
        ["amount", "rate"].includes(p.feeMode) &&
        ["manual", "home"].includes(p.incomeMode) &&
        ["single", "couple", "isolated"].includes(p.family),
      "Options de projet invalides.",
    );
    check(
      Array.isArray(p.capex_events) &&
        p.capex_events.length <= 100 &&
        p.capex_events.every(
          (v) =>
            Array.isArray(v) &&
            v.length === 2 &&
            Number.isInteger(v[0]) &&
            v[0] >= 1 &&
            v[0] <= 50 &&
            positive(v[1]),
        ),
      "Vérifiez les travaux futurs.",
    );
    return p;
  }
  function fromLola(input) {
    const x = finance.normalize(input);
    const h = x.fiscal?.household;
    const home = h
      ? {
          ...pick(tax.household(h).input, householdKeys),
          incomeMode: "home",
          wage: h.wage * (h.period === "monthly" ? 12 : 1),
          partner: (h.partner || 0) * (h.period === "monthly" ? 12 : 1),
        }
      : {};
    return migrate({
      ...defaults,
      ...pick(x, sharedKeys),
      ...home,
      sell: x.sell,
      dpe: x.dpe || "",
      referenceSqm: x.referenceSqm ?? null,
      name: "Variante · " + (x.city || "LOLA").slice(0, 55),
      propertyType: x.propertyType === "M" ? "M" : "A",
      price: x.price,
      works: x.works,
      rent: x.rent,
      equity: x.equity,
      rate: x.rate,
      insurance: x.insurance,
      term: x.years,
      value: x.market_value ?? 0,
      costs: x.charges,
      years: x.horizon,
      saleFees: x.sale_fee,
      change: x.growth,
      feeMode: x.acquisition_fee === null ? "rate" : "amount",
      fees: x.acquisition_fee ?? 0,
      tmi: x.fiscal ? Number(x.fiscal.tmi) : null,
      regime: x.fiscal?.regime === "micro" ? "micro" : "real",
      outside: Number(x.fiscal?.outside || 0),
      switchReal: x.fiscal?.switchReal === true,
      taxed: false,
    });
  }
  function validate(p) {
    for (const [k, v] of Object.entries(defaults)) {
      if (typeof v !== "number" && v !== null) continue;
      if (p[k] === null && (v === null || k === "value")) continue;
      const signed = [
        "change",
        "cost_growth",
        "rent_growth",
        "housing_growth",
        "inflation",
        "savings_rate",
        "required_return",
      ];
      check(
        signed.includes(k) ? Number.isFinite(p[k]) && p[k] >= -50 && p[k] <= 50 : positive(p[k]),
        "Vérifiez les montants et les taux.",
      );
    }
    check(
      typeof p.plan === "string" && Object.hasOwn(rates, p.plan) && ["real", "micro"].includes(p.regime),
      "Paramètres fiscaux invalides.",
    );
    check(p.price > 0, "Renseignez le prix d’achat.");
    check(
      p.notary <= 100 &&
        p.saleFees <= 100 &&
        p.rate <= 30 &&
        p.insurance <= 10 &&
        p.previous <= cap &&
        p.ira <= 100,
      "Vérifiez les taux et le plafond déjà consommé.",
    );
    for (const [key, min, max] of [
      ["year", 2017, 2100],
      ["duration", 1, 48],
      ["wait", 0, 12],
      ["term", 1, 50],
      ["years", 1, 50],
    ]) {
      check(
        Number.isInteger(p[key]) && p[key] >= min && p[key] <= max,
        "Vérifiez les dates et durées en nombres entiers.",
      );
    }
    const amounts = [p.p1, p.p2, p.p3, p.p4];
    check(sum(amounts) <= p.works + 0.001, "Les paiements éligibles dépassent le budget de travaux.");
    check(
      !amounts.some((x, i) => x > 0 && i * 12 >= p.duration),
      "Un paiement est prévu après la fin du chantier. Vérifiez le calendrier.",
    );
    check(p.years * 12 > p.duration + p.wait, "Choisissez une revente après la première mise en location.");
    if (p.taxed) {
      if (p.incomeMode === "home")
        check(p.wage !== null, "Indiquez le salaire net imposable annuel du foyer.");
      else
        check(
          p.ir !== null && [0, 11, 30, 41, 45].includes(p.tmi),
          "Renseignez l’impôt disponible et la tranche ou choisissez le calcul par foyer.",
        );
    }
  }
  function project(input) {
    const p = migrate(input);
    validate(p);
    const n = p.years * 12,
      start = p.duration + p.wait,
      end = start + 108,
      secure = n >= end,
      taxRate = rates[p.plan];
    const confirmed = taxRate > 0 && (p.verified || p.illustration) && p.rent > 0 && p.vacancy < 12;
    const home =
      p.incomeMode === "home" && p.wage !== null ? { ...pick(p, householdKeys), period: "annual" } : null;
    const fiscal =
      p.taxed || home
        ? {
            regime: p.regime,
            tmi: p.tmi,
            eligibleWorks: 0,
            globalIncome: 0,
            household: home,
            scope: p.outside ? "other" : "single",
            outside: p.outside,
            switchReal: p.switchReal,
          }
        : null;
    const inputs = finance.normalize({
      ...pick(p, sharedKeys),
      ...pick(p, ["price", "works", "equity", "rate", "insurance", "rent"]),
      years: p.term,
      horizon: p.years,
      market_value: p.value || p.price,
      letting_delay: start,
      acquisition_fee: p.feeMode === "amount" ? p.fees : null,
      charges: p.costs,
      sale_fee: p.saleFees,
      growth: p.change,
      afterTax: p.taxed,
      fiscal,
      sell: p.sell,
    });
    check(p.equity <= finance.acquisition(inputs).total, "L’apport dépasse le coût total.");
    const core = finance.projection(inputs, {
      limit: p.years,
      restoration: { duration: p.duration, monthly: p.chargeWork },
    });
    // La capacité est l’IR avant crédits remboursables et après les autres réductions.
    const capacity =
      p.taxed && home
        ? Array.from({ length: 7 }, (_, i) => {
            const r = core.ledger.rows[i]?.withProject;
            return r ? Math.max(0, r.tax + r.credits) : 0;
          })
        : (p.ir ?? 0);
    const advantage = relief([p.p1, p.p2, p.p3, p.p4], confirmed ? taxRate : 0, capacity, p.previous);
    const cf = core.cf.slice(0, n);
    let accrued = 0;
    const rows = core.annual.slice(0, p.years).map((r, i) => {
      const saving = p.taxed && secure ? advantage.rows[i - 1]?.used || 0 : 0;
      cf[i * 12 + 6] += saving;
      return {
        year: p.year + i,
        rent: r.rent,
        cost: r.operating_costs + r.exceptional,
        loan: r.debt_service,
        incomeTax: r.incomeTax,
        saving,
        net: r.cashflow + saving,
        balance: r.remaining,
      };
    });
    // Aucun produit de revente fictif sur chantier. Jusqu'à neuf ans de bail,
    // scénario de cession sans réduction, même si les flux intermédiaires en contiennent.
    const series = core.saleGains.slice(0, n + 1).map((g, t) => {
      if (t > 0) accrued += cf[t - 1] - core.cf[t - 1];
      return t < p.duration ? null : g + (t >= end ? accrued : 0);
    });
    const first = series.findIndex((g) => g !== null && g >= -1e-7);
    const flows = [-core.equity, ...cf];
    flows[n] += core.exit;
    const gain = sum(flows),
      saving = sum(rows.map((r) => r.saving));
    check(Math.abs(gain - core.gain - saving) < 0.001, "Écart entre les flux et le gain.");
    const personal = finance.personalBudget(inputs, core);
    const payment = core.service_series[0],
      bankPayment = finance.maximumAnnualPayment(core.service_series);
    const ratio = (rent) =>
      p.salary > 0
        ? (100 * (p.other_loans + bankPayment)) / (p.salary + (rent * p.bank_rent_share) / 100)
        : null;
    return {
      p,
      core,
      inputs,
      personal,
      cf,
      series,
      be: first < 0 ? null : first,
      flows,
      rows,
      start,
      end,
      secure,
      confirmed,
      taxRate,
      advantage,
      capacity,
      saving,
      gain,
      ...pick(core, [
        "total",
        "debt",
        "equity",
        "exit",
        "remaining",
        "value",
        "saleTax",
        "cf_month",
        "gross_yield",
      ]),
      saleFees: p.sell ? core.sale_fee + core.ira : 0,
      gainWithout: core.gain,
      irr: finance.irr(flows),
      payment,
      van: finance.npv(flows, p.required_return),
      realGain: finance.npv(flows, p.inflation),
      peak: Math.max(0, -Math.min(...cf)),
      effort: sum(cf.map((x) => Math.max(0, -x))) / n,
      stabilized: core.cf[start],
      bankStart: ratio(0),
      bankAfter: ratio(p.rent),
    };
  }
  return { relief, project, defaults, example, rates, cap, migrate, fromLola };
})();
if (typeof module !== "undefined") module.exports = Malraux;
