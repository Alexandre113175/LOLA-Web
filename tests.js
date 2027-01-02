/* =========================================================
   LOLA — IMMOBILIER & PATRIMOINE
   Contrôles financiers et tests de cohérence
   Web V34.0.0
   ========================================================= */

(function () {
  "use strict";

  const VERSION = "34.0.0";

  const TOLERANCE = 0.05;

  let results = [];

  /* =====================================================
       01 — OUTILS DE VALIDATION
       ===================================================== */

  function finite(value) {
    return typeof value === "number" && Number.isFinite(value);
  }

  function sequence(value) {
    return Array.isArray(value) || ArrayBuffer.isView(value) ? Array.from(value) : [];
  }

  function sum(values) {
    return values.reduce(
      (total, value) => total + value,

      0,
    );
  }

  function close(actual, expected, tolerance = TOLERANCE) {
    if (!finite(actual) || !finite(expected)) {
      throw new Error("Valeur numérique invalide.");
    }

    if (Math.abs(actual - expected) > tolerance) {
      throw new Error(`Obtenu : ${actual} ; attendu : ${expected}`);
    }
  }

  function assert(condition, message) {
    if (!condition) {
      throw new Error(message);
    }
  }

  function skip(message) {
    const error = new Error(message);

    error.skipped = true;

    throw error;
  }

  function test(category, name, callback) {
    try {
      callback();

      results.push({
        category,

        test: name,

        status: "OK",

        detail: "",
      });
    } catch (error) {
      results.push({
        category,

        test: name,

        status: error.skipped ? "NON TESTÉ" : "ERREUR",

        detail: error.message,
      });
    }
  }

  function requireSeries(object, key, length = 1) {
    const values = sequence(object?.[key]);

    if (values.length < length) {
      skip(`Série ${key} indisponible ou incomplète.`);
    }

    assert(
      values.every(finite),

      `Valeur non numérique dans ${key}.`,
    );

    return values;
  }

  function requireNumber(object, key) {
    if (!finite(object?.[key])) {
      skip(`Indicateur ${key} indisponible.`);
    }

    return object[key];
  }

  /* =====================================================
       02 — CALCULS FINANCIERS DE RÉFÉRENCE
       ===================================================== */

  function referencePayment(capital, annualRate, months) {
    assert(
      months > 0,

      "Durée de crédit invalide.",
    );

    const rate = annualRate / 100 / 12;

    if (capital === 0) return 0;

    if (rate === 0) {
      return capital / months;
    }

    return (capital * rate) / (1 - Math.pow(1 + rate, -months));
  }

  function referenceLoan(capital, annualRate, months) {
    const payment = referencePayment(
      capital,

      annualRate,

      months,
    );

    const rate = annualRate / 100 / 12;

    const principal = [];

    const interest = [];

    const balance = [capital];

    let remaining = capital;

    for (let month = 1; month <= months; month++) {
      const cost = remaining * rate;

      const repayment = Math.min(
        remaining,

        Math.max(0, payment - cost),
      );

      remaining = Math.max(
        0,

        remaining - repayment,
      );

      interest.push(cost);

      principal.push(repayment);

      balance.push(remaining);
    }

    return {
      payment,

      principal,

      interest,

      balance,
    };
  }

  function referenceNPV(flows, annualRate) {
    assert(
      annualRate > -100,

      "Taux d'actualisation invalide.",
    );

    const monthlyFactor = Math.pow(
      1 + annualRate / 100,

      1 / 12,
    );

    return flows.reduce(
      (total, flow, month) => total + flow / Math.pow(monthlyFactor, month),

      0,
    );
  }

  function referenceFutureValue(
    initial,

    monthlyContribution,

    annualRate,

    months,
  ) {
    const factor = Math.pow(
      1 + annualRate / 100,

      1 / 12,
    );

    let wealth = initial;

    for (let month = 0; month < months; month++) {
      wealth = wealth * factor + monthlyContribution;
    }

    return wealth;
  }

  /* =====================================================
       03 — TESTS DES CALCULS DE RÉFÉRENCE
       ===================================================== */

  // Cas déterministes V6. Références calculées indépendamment des projections.
  function v6Tests() {
    const base = { price: 100000, equity: 120000, rent: 1000, horizon: 1 };
    const run = (o) => Finance.projection({ ...base, ...o });
    const tax = (regime, o = {}, q = {}) => run({ ...o, afterTax: true, fiscal: { regime, tmi: 30, ...q } });
    function rejects(fn) {
      let error;
      try {
        fn();
      } catch (e) {
        error = e;
      }
      assert(error instanceof Error, "Simulation à refuser");
    }
    const check = (name, fn) => test("Finance V6", name, fn);
    check("Coût hors banque et apport plafonné", () => {
      const a = run({ bank: 900, notary: 8, works: 1500, furniture: 500 });
      close(a.gross_yield, (12000 / 110000) * 100);
      close(a.equity, 110900);
      close(a.debt, 0);
      close(a.gain, 1100);
    });
    check("Dette avant et après échéance à taux zéro", () => {
      for (const horizon of [1, 10, 50]) {
        const a = run({ equity: 0, years: 10, horizon });
        close(a.remaining, horizon === 1 ? 90000 : 0);
        close(a.remaining + a.principal_paid, 100000);
        close(a.gain, 12000 * horizon);
        assert(a.irr === null, "Aucun flux négatif");
      }
    });
    check("Vacance totale, nulle, loyer nul et moins-value", () => {
      close(run({ vacancy: 12 }).rent_total, 0);
      close(run({ vacancy: 0 }).rent_total, 12000);
      const a = run({ rent: 0, growth: -10, notary: 5 });
      close(a.gain, -15000);
      assert(a.be === null, "Seuil inattendu");
    });
    check("Pic, travaux et franchissements multiples", () => {
      const a = run({ notary: 5, exceptional: 10000, exceptional_year: 1, effort_target: 500 });
      close(a.be, 5);
      close(a.stable, 15);
      close(a.worst_effort, 9000);
      close(a.recurringPeak, 0);
      assert(!Finance.objectiveCheck(a.inputs, a).passed, "Objectif non respecté");
    });
    check("Seuil de cession sans revente au bilan", () => {
      const a = run({ sell: false, sale_fee: 6 });
      close(a.be, 6);
      close(a.gain, 12000);
      close(a.saleGains[0], -6000);
    });
    check("TRI absent, multiple et flux espacés", () => {
      for (const flows of [
        [1, 2],
        [-1, -2],
        [-100, 230, -132],
        [0, 0],
        [-100, 600, -1100, 600],
      ])
        assert(Finance.irr(flows) === null, "TRI non unique ou absent");
      close(Finance.irr([-100, ...Array(11).fill(0), 110]), 10);
    });
    const fiscal = (name, fn) => test("Fiscalité V6", name, fn);
    // IR 2026 sur revenus 2025. Les cas attendus sont chiffrés hors moteur.
    const ir = (wage, opts = {}) => Fiscality.incomeTax(Fiscality.household({ wage, ...opts }));
    const audit = (name, fn) => test("Contrôles fiscaux V9", name, fn);
    audit("Exemples Service Public F2705 · un enfant, plafonnement", () => {
      for (const [wage, gross, capped] of [[63000, 3740, false], [80000, 8401, true]]) {
        const r = ir(wage, { actual: 0, family: "couple", children: 1 });
        close(r.gross, gross);
        assert(r.capped === capped, "Plafonnement du quotient");
      }
    });
    audit("Micro-foncier · vacance et limite exacte", () => {
      const p = { price: 150000, rent: 3750, vacancy: 8, horizon: 1, afterTax: true,
        fiscal: { regime: "micro", tmi: 30 } };
      close(Finance.projection(p).ledger.rows[0].base, 10500);
      rejects(() => Finance.projection({ ...p, rent: 3750.01 }));
    });
    audit("LMNP · égalité à 23 000 € avec loyers fractionnés", () => {
      const p = { price: 150000, rent: 3593.75, vacancy: 5.6, horizon: 1, afterTax: true,
        fiscal: { regime: "bic", tmi: 11 } };
      close(Finance.projection(p).ledger.rows[0].base, 11500);
      rejects(() => Finance.projection({ ...p, rent: 3593.76 }));
    });
    audit("La neutralisation du bruit numérique ne masque pas un centime", () => {
      for (const edge of [15000, 23000, 83600]) {
        assert(!Fiscality.exceeds(edge + 1e-11, edge), "Résidu de calcul");
        assert(Fiscality.exceeds(edge + 0.01, edge), "Dépassement réel ignoré");
      }
    });
    audit("Micro-BIC · deux années strictement au-dessus du plafond", () => {
      const next = Fiscality.ledger(Fiscality.config({ regime: "bic", tmi: 30, professionalIncome: 95000 }));
      for (const [i, rent] of [83600.01, 83600, 83600.01, 83600.01, 50000].entries()) {
        const r = next({ year: i + 1, rent });
        assert(Boolean(r.warning) === (i === 4), "Année de sortie du micro-BIC");
      }
    });
    audit("Différentiel de l’IR et report de la CSG sur la seconde année", () => {
      const p = { price: 120000, rent: 1000, equity: 120000, horizon: 2, afterTax: true,
        salary: 2500, fiscal: { regime: "micro", household: { wage: 30000 } } };
      const d = Finance.analyze(p), [a, b] = d.result.ledger.rows;
      close(a.baseline.tax, 1564);
      close(a.withProject.tax, 3724);
      close(a.ps, 1444.8);
      close(b.csg, 571);
      close(b.withProject.tax, 3553);
      close(d.personal.savings_after * 12, 30000 + 12000 - 3724 - 1444.8);
      close(d.result.taxTotal, 7038.6);
    });
    audit("Foncier réel · reports sur le revenu global et sur les seuls loyers", () => {
      const next = Fiscality.ledger(Fiscality.config({ regime: "real", tmi: 11, globalIncome: 1000 }));
      const a = next({ year: 1, rent: 2000, expenses: 14000, interest: 3000 });
      close(a.global, 1000);
      close(a.globalStock, 9700);
      close(a.stock, 4300);
      const b = next({ year: 2, rent: 5300, expenses: 0, interest: 0 });
      close(b.used, 4300);
      close(b.global, 2000);
      close(b.globalStock, 7700);
      close(b.ps, 172);
      close(next({ year: 8, rent: 0, expenses: 0, interest: 0 }).globalStock, 0);
    });
    audit("Cession · forfait après cinq ans, puis exonérations distinctes", () => {
      const sale = month => Fiscality.sale(100000, 162500, 0, month);
      close(sale(60).basis, 107500);
      close(sale(61).basis, 122500);
      close(sale(120).ir, 5320);
      close(sale(120).ps, 6312.4);
      close(sale(264).ir, 0);
      close(sale(264).ps, 4953.6);
      close(sale(360).total, 0);
    });
    audit("Cession meublée · immobilisations et meubles dissociés", () => {
      const next = Fiscality.ledger(Fiscality.config({ regime: "lmnp", tmi: 30 }));
      const a = next({ year: 1, rent: 4000, interest: 0, expenses: 1000, assets: [3000, 0, 1000] });
      close(a.amort, 3000);
      close(a.pending, 1000);
      close(a.recapture, 2250);
      close(Fiscality.sale(100000, 107500, 0, 12, a.recapture).total, 814.5);
    });
    fiscal("Abattement salarial, plancher et plafond par personne", () => {
      close(ir(300).income, 0);
      close(ir(4500).income, 3991);
      close(ir(200000).income, 185445);
      close(ir(30000, { actual: 5000 }).income, 25000);
      close(ir(200000, { family: "couple", partner: 200000 }).income, 370890);
      close(ir(2500, { period: "monthly" }).tax, 1564);
    });
    fiscal("Tranches progressives et TMI", () => {
      for (const [amount, rate] of [
        [11600, 0],
        [11601, 11],
        [29579, 11],
        [29580, 30],
        [84577, 30],
        [84578, 41],
        [181917, 41],
        [181918, 45],
      ]) {
        close(ir(amount, { actual: 0 }).rate, rate);
      }
      close(ir(30000, { actual: 0 }).gross, 2104);
      close(ir(200000, { actual: 0 }).gross, 66524);
    });
    fiscal("Décote et seuil de recouvrement", () => {
      const x = ir(30000);
      close(x.income, 27000);
      close(x.gross, 1694);
      close(x.discount, 130);
      close(x.tax, 1564);
      close(ir(30000, { reductions: 1504 }).tax, 0);
      close(ir(30000, { reductions: 1503, credits: 100 }).tax, -39);
      close(ir(24000, { family: "couple", partner: 24000 }).tax, 1712);
    });
    fiscal("Quotient familial et plafonnement", () => {
      close(ir(100000, { family: "couple", partner: 100000, children: 1 }).parts, 2.5);
      close(ir(100000, { family: "couple", partner: 100000, children: 3 }).parts, 4);
      close(
        ir(100000, { family: "couple", partner: 100000 }).tax -
          ir(100000, { family: "couple", partner: 100000, children: 1 }).tax,
        1807,
      );
      close(ir(100000).tax - ir(100000, { family: "isolated", children: 1 }).tax, 4262);
      rejects(() => ir(0, { family: "isolated" }));
      rejects(() => ir(-1));
      rejects(() => ir(1000, { actual: 2000 }));
    });
    fiscal("Seule la variation d’IR est imputée au bien", () => {
      const p = {
        price: 100000,
        equity: 100000,
        rent: 900,
        horizon: 2,
        salary: 2350,
        tax_income: 400,
        fiscal: { regime: "micro", household: { wage: 30000 } },
      };
      const d = Finance.analyze({ ...p, afterTax: true }),
        b = Finance.analyze(p);
      const [y, z] = d.result.ledger.rows;
      close(y.baseline.tax, 1564);
      close(y.withProject.income, 34560);
      close(y.withProject.tax, 3472);
      close(y.ir, 1908);
      close(y.ps, 1300.32);
      close(y.csg, 0);
      close(z.csg, 514);
      close(b.personal.tax_income, 1564 / 12);
      close(d.personal.savings_before, b.personal.savings_before);
      close(d.personal.savings_after, 2350 + 900 - (3472 + 1300.32) / 12);
      close(b.result.gain - d.result.gain, d.result.taxTotal);
    });
    fiscal("Déficit repris à la valeur de l’avantage progressif", () => {
      const p = {
        price: 100000,
        works: 10000,
        equity: 110000,
        rent: 0,
        horizon: 1,
        afterTax: true,
        fiscal: { regime: "real", eligibleWorks: 10000, household: { wage: 30000 } },
      };
      const a = Finance.projection(p);
      close(a.ledger.rows[0].ir, -1564);
      close(a.saleTax, 1564);
      close(a.taxTotal, 0);
    });
    fiscal("Foyer sans bien et anciennes sauvegardes TMI", () => {
      const a = Finance.analyze({ salary: 2000, fiscal: { household: { wage: 30000 } } });
      close(a.personal.savings_before, 2000 - 1564 / 12);
      rejects(() => Finance.analyze({ ...a.inputs, afterTax: true }));
      const old = Finance.analyze({ salary: 2000, tax_income: 150, fiscal: { regime: "micro", tmi: 11 } });
      close(old.personal.savings_before, 1850);
    });
    fiscal("Quatre régimes, bases indépendantes et changement de mode", () => {
      for (const [key, amount] of [
        ["micro", 3964.8],
        ["real", 11980 * 0.472],
        ["bic", 2916],
        ["lmnp", 10000 * 0.486],
      ]) {
        const a = tax(key, {}, { land: 20, buildingYears: 40 });
        close(a.taxTotal, amount);
        close(a.gain, 12000 - amount);
        close(a.cf_month, 1000 - amount / 12);
        close(a.ledger.rows[0].total + a.saleTax, amount);
        close(a.gross_yield, 12);
        close(Finance.projection({ ...a.inputs, afterTax: false }).gain, 12000);
      }
    });
    fiscal("TMI nulle, abattement minimum et absence de recettes", () => {
      close(tax("micro", {}, { tmi: 0 }).taxTotal, 1444.8);
      close(tax("bic", { rent: 20 }).taxTotal, 0);
      close(tax("lmnp", { rent: 0 }).taxTotal, 0);
    });
    fiscal("Déficit foncier, part intérêts et extinction après dix ans", () => {
      const next = Fiscality.ledger({ regime: "real", globalIncome: 50000, tmi: 30 });
      const first = next({ year: 1, rent: 1000, interest: 2000, expenses: 12000 });
      close(first.global, 10700);
      close(first.stock, 2300);
      close(first.ir, -3210);
      close(next({ year: 11, rent: 1000, interest: 0, expenses: 0 }).stock, 1300);
      close(next({ year: 12, rent: 1000, interest: 0, expenses: 0 }).base, 1000);
    });
    fiscal("Réintégration si interruption avant fin N+3", () => {
      const q = { eligibleWorks: 20000, globalIncome: 40000 };
      close(tax("real", { works: 20000 }, q).saleTax, 2406);
      close(tax("real", { works: 20000, horizon: 4 }, q).saleTax, 0);
    });
    fiscal("LMNP, déficits et amortissements plafonnés puis consommés", () => {
      const next = Fiscality.ledger({ regime: "lmnp", tmi: 30 });
      const y = (year, rent) => next({ year, rent, expenses: 2000, interest: 0, assets: [2000, 0, 500] });
      const a = y(1, 1000);
      close(a.pending, 2500);
      close(a.stock, 1000);
      const b = y(2, 4000);
      close(b.amort, 2000);
      close(b.pending, 3000);
      close(b.recapture, 1600);
      const c = y(3, 10000);
      close(c.used, 1000);
      close(c.pending, 0);
      close(c.base, 1500);
      close(c.recapture, 6000);
    });
    fiscal("Seuils micro et risque LMP", () => {
      rejects(() => run({ afterTax: true }));
      rejects(() => tax("micro", { rent: 1251 }));
      close(tax("micro", { rent: 1250 }).ledger.rows[0].base, 10500);
      rejects(() => tax("lmnp", { rent: 2100 }));
      const q = { professionalIncome: 100000 };
      close(tax("bic", { rent: 7000, horizon: 2 }, q).limit, 2);
      rejects(() => tax("bic", { rent: 7000, horizon: 3 }, q));
    });
    fiscal("Plus-value, abattements, surtaxe et sortie LMNP", () => {
      const sale = (m) => Fiscality.sale(100000, 142500, 0, m);
      close(sale(60).total, 35000 * 0.362);
      close(sale(72).total, 20000 * (0.19 * 0.94 + 0.172 * 0.9835));
      close(sale(264).total, 20000 * 0.72 * 0.172);
      close(sale(360).total, 0);
      close(Fiscality.surcharge(55000), 850);
      close(Fiscality.surcharge(300000), 18000);
      close(tax("lmnp", { growth: 10 }, { land: 20, buildingYears: 40 }).saleTax, 4500 * 0.362);
      close(tax("real", { growth: -5 }).saleTax, 0);
    });
    fiscal("Report global distinct sur six ans", () => {
      const next = Fiscality.ledger({ regime: "real", globalIncome: 0, tmi: 30 });
      const x = next({ year: 1, rent: 0, interest: 500, expenses: 9000 });
      close(x.globalStock, 9000);
      close(x.stock, 500);
      const y = next({ year: 7, rent: 2000, expenses: 0, interest: 0 });
      close(y.global, 1500);
      close(y.ps, 258);
      close(y.ir, 0);
      close(next({ year: 8, rent: 2000, expenses: 0, interest: 0 }).globalStock, 0);
    });
    check("Prix et apport compatibles avec la limite bancaire", () => {
      const x = Finance.feasibleTerms({
        price: 100000,
        salary: 1000,
        bank_rent_share: 0,
        initial_liquidity: 40000,
        rent: 800,
        years: 20,
        effort_target: 0,
      });
      close(x.price, 84000);
      close(x.equity, 16000);
    });
    fiscal("Résidence principale exonérée même après copie du locatif", () => {
      const a = Finance.residenceProjection({
        ...base,
        growth: 50,
        fiscal: { regime: "lmnp", tmi: 30 },
        afterTax: true,
      });
      close(a.gain, 50000);
      close(a.taxTotal, 0);
    });
    fiscal("Réconciliation annuelle et flux investisseur", () => {
      const a = tax("lmnp", { horizon: 15, rate: 3.5, equity: 25000, growth: 3, insurance: 0.3 });
      const cash = a.annual.slice(0, 15).reduce((s, y) => s + y.cashflow, 0);
      close(a.gain, cash + a.exit - 25000);
      close(a.gain, sum(a.flows));
      close(a.taxTotal, a.ledger.rows.slice(0, 15).reduce((s, r) => s + r.ir + r.ps, 0) + a.saleTax);
      close(a.remaining + a.principal_paid, 75000);
    });
  }
  function testReferenceCalculations() {
    test("Financement", "Taux d'effort : assurance comprise et décote sur loyer brut", () => {
      const p = {
        ...Finance.defaults(),
        price: 100000,
        notary: 8,
        rent: 700,
        equity: 20000,
        salary: 2500,
        other_loans: 100,
        years: 20,
        rate: 3.5,
        insurance: 0.3,
        bank_rent_share: 70,
        vacancy: 2,
        letting_delay: 3,
        insurance_on_balance: true,
      };
      const d = Finance.analyze(p);
      const debt = 88000,
        r = p.rate / 1200;
      const monthly = referencePayment(debt, p.rate, p.years * 12);
      let balance = debt,
        service = 0;
      for (let i = 0; i < 12; i++) {
        service += monthly + (balance * p.insurance) / 1200;
        balance -= monthly - balance * r;
      }
      const expectedPayments = p.other_loans + service / 12;
      close(d.borrowing.existing_payments, expectedPayments);
      close(d.borrowing.recognized_rent, 490);
      close(d.borrowing.debt_ratio, (expectedPayments / 2990) * 100);
      close(d.borrowing.remaining_payment, Math.max(0, 2990 * 0.35 - expectedPayments));
      const noVacancy = Finance.analyze({ ...p, vacancy: 0, letting_delay: 0 });
      close(d.borrowing.debt_ratio, noVacancy.borrowing.debt_ratio);
      close(d.result.gross_yield, (8400 / 108000) * 100);
      assert(
        d.result.cf_month < noVacancy.result.cf_month,
        "La vacance doit continuer à dégrader la trésorerie.",
      );
    });

    test("Financement", "Taux d'effort sans revenus retenus", () => {
      const d = Finance.analyze({ ...Finance.defaults(), price: 100000, salary: 0, rent: 0 });
      assert(d.borrowing.debt_ratio === null, "Un ratio sans dénominateur est indéfini.");
      close(d.borrowing.remaining_payment, 0);
    });

    test("Financement", "Service annuel maximal et capacité après extinction", () => {
      const service = [...Array(12).fill(100), ...Array(12).fill(150), ...Array(12).fill(0)];
      close(Finance.maximumAnnualPayment(service), 150);
      close(Finance.maximumAnnualPayment(service, 24), 0);
    });

    test("Patrimoine", "Seuil à l'achat, après horizon ou non atteint", () => {
      const p = { ...Finance.defaults(), price: 100000, equity: 100000, rent: 500, horizon: 1 };
      const atStart = Finance.projection(p);
      close(atStart.be, 0);
      const later = Finance.projection({ ...p, equity: 110000, notary: 10 });
      close(later.be, 20);
      assert(later.be > p.horizon * 12, "Le seuil peut dépasser la détention choisie.");
      const never = Finance.projection({ ...p, equity: 110000, notary: 10, rent: 0 });
      assert(never.be === null, "Le seuil non atteint doit rester indéfini.");
    });

    test(
      "Références",

      "Crédit de 200 000 € à 4 % sur 20 ans",

      () => {
        close(
          referencePayment(200000, 4, 240),

          1211.960658,
        );
      },
    );

    test(
      "Références",

      "Crédit à taux zéro",

      () => {
        close(
          referencePayment(120000, 0, 120),

          1000,
        );
      },
    );

    test(
      "Références",

      "Extinction du capital emprunté",

      () => {
        const loan = referenceLoan(200000, 4, 240);

        close(sum(loan.principal), 200000);

        close(loan.balance[240], 0);
      },
    );

    test(
      "Références",

      "VAN d'un investissement à 10 %",

      () => {
        const flows = [-1000, ...Array(11).fill(0), 1100];

        close(referenceNPV(flows, 10), 0);
      },
    );

    test(
      "Références",

      "Capitalisation sans rendement",

      () => {
        close(
          referenceFutureValue(20000, 300, 0, 240),

          92000,
        );
      },
    );

    test(
      "Références",

      "Capitalisation composée sur dix ans",

      () => {
        close(
          referenceFutureValue(10000, 0, 5, 120),

          10000 * Math.pow(1.05, 10),
        );
      },
    );
  }

  /* =====================================================
       04 — STRUCTURE DE FINANCEMENT
       ===================================================== */

  function testFinancing(p, a) {
    test(
      "Financement",

      "Équilibre emplois / ressources",

      () => {
        close(
          requireNumber(a, "total"),

          requireNumber(a, "equity") + requireNumber(a, "debt"),
        );
      },
    );

    test(
      "Financement",

      "Dette initiale cohérente",

      () => {
        const balance = requireSeries(a, "balance");

        close(
          balance[0],

          requireNumber(a, "debt"),
        );
      },
    );

    test(
      "Financement",

      "Capital restant dû toujours positif ou nul",

      () => {
        const balance = requireSeries(a, "balance");

        assert(
          balance.every((value) => value >= -TOLERANCE),

          "Une dette négative a été détectée.",
        );
      },
    );

    test(
      "Financement",

      "Échéance bancaire conforme à la formule actuarielle",

      () => {
        const principal = requireSeries(a, "principal_series");

        const interest = requireSeries(a, "interest_series");

        const expected = referencePayment(
          requireNumber(a, "debt"),

          requireNumber(p, "rate"),

          requireNumber(p, "years") * 12,
        );

        close(
          principal[0] + interest[0],

          expected,
        );
      },
    );

    test(
      "Financement",

      "Réconciliation mensuelle du capital restant dû",

      () => {
        const balance = requireSeries(a, "balance", 2);

        const principal = requireSeries(a, "principal_series");

        const months = Math.min(
          principal.length,

          balance.length - 1,
        );

        for (let i = 0; i < months; i++) {
          close(
            balance[i] - principal[i],

            balance[i + 1],
          );
        }
      },
    );

    test(
      "Financement",

      "Extinction de la dette à la fin du crédit",

      () => {
        const months = p.years * 12;

        const balance = requireSeries(a, "balance", months + 1);

        close(balance[months], 0);
      },
    );

    test(
      "Financement",

      "Absence de remboursement après extinction",

      () => {
        const months = p.years * 12;

        const principal = requireSeries(a, "principal_series", months + 1);

        const interest = requireSeries(a, "interest_series", months + 1);

        const insurance = requireSeries(a, "insurance_series", months + 1);

        close(sum(principal.slice(months)), 0);

        close(sum(interest.slice(months)), 0);

        close(sum(insurance.slice(months)), 0);
      },
    );

    test(
      "Financement",

      "Réconciliation des échéances bancaires",

      () => {
        const principal = requireSeries(a, "principal_series");

        const interest = requireSeries(a, "interest_series");

        const insurance = requireSeries(a, "insurance_series");

        const service = requireSeries(a, "service_series");

        for (let i = 0; i < service.length; i++) {
          close(
            service[i],

            principal[i] + interest[i] + insurance[i],
          );
        }
      },
    );
  }

  /* =====================================================
       05 — TRÉSORERIE ET EXPLOITATION
       ===================================================== */

  function testCashflow(p, a) {
    test(
      "Trésorerie",

      "Cash-flow mensuel moyen de première année",

      () => {
        const cf = requireSeries(a, "cf", 12);

        close(
          requireNumber(a, "cf_month"),

          sum(cf.slice(0, 12)) / 12,
        );
      },
    );

    test(
      "Trésorerie",

      "Loyers cumulés sur la détention",

      () => {
        const months = p.horizon * 12;

        const rent = requireSeries(a, "rent_series", months);

        close(
          requireNumber(a, "rent_total"),

          sum(rent.slice(0, months)),
        );
      },
    );

    test(
      "Trésorerie",

      "Effort personnel cumulé",

      () => {
        const months = p.horizon * 12;

        const cf = requireSeries(a, "cf", months);

        const effort = sum(cf.slice(0, months).map((value) => Math.max(-value, 0)));

        close(
          requireNumber(a, "effort"),

          effort,
        );
      },
    );

    test(
      "Trésorerie",

      "Excédents distribués",

      () => {
        const months = p.horizon * 12;

        const cf = requireSeries(a, "cf", months);

        const distributions = sum(cf.slice(0, months).map((value) => Math.max(value, 0)));

        close(
          requireNumber(a, "distributions"),

          distributions,
        );
      },
    );

    test(
      "Trésorerie",

      "Réconciliation des flux positifs et négatifs",

      () => {
        const months = p.horizon * 12;

        const cf = requireSeries(a, "cf", months);

        close(
          sum(cf.slice(0, months)),

          requireNumber(a, "distributions") - requireNumber(a, "effort"),
        );
      },
    );
  }

  /* =====================================================
       06 — PATRIMOINE ET ENRICHISSEMENT
       ===================================================== */

  function testWealth(p, a) {
    test(
      "Patrimoine",

      "Dette restante à l'horizon de détention",

      () => {
        const months = p.horizon * 12;

        const balance = requireSeries(a, "balance", months + 1);

        close(
          requireNumber(a, "remaining"),

          balance[months],
        );
      },
    );

    test(
      "Patrimoine",

      "Valeur nette terminale",

      () => {
        const months = p.horizon * 12;

        const terminal = requireSeries(a, "terminal_series", months + 1);

        close(
          requireNumber(a, "exit"),

          terminal[months],
        );
      },
    );

    test(
      "Patrimoine",

      "Enrichissement net sans double comptage",

      () => {
        const months = p.horizon * 12;

        const cf = requireSeries(a, "cf", months);

        const expected = requireNumber(a, "exit") + sum(cf.slice(0, months)) - requireNumber(a, "equity");

        close(
          requireNumber(a, "gain"),

          expected,
        );
      },
    );

    test(
      "Patrimoine",

      "Réconciliation des apports et distributions",

      () => {
        close(
          requireNumber(a, "gain"),

          requireNumber(a, "exit") +
            requireNumber(a, "distributions") -
            requireNumber(a, "effort") -
            requireNumber(a, "equity"),
        );
      },
    );

    test(
      "Patrimoine",

      "Capital financé par le propriétaire et les locataires",

      () => {
        const months = p.horizon * 12;

        const principal = requireSeries(a, "principal_series", months);

        close(
          requireNumber(a, "tenant_principal") + requireNumber(a, "owner_principal"),

          sum(principal.slice(0, months)),
        );
      },
    );

    test(
      "Patrimoine",

      "Premier seuil de rentabilité nominale",

      () => {
        const month = a.be;

        if (!finite(month)) {
          skip("Aucun seuil numérique communiqué.");
        }

        assert(
          Number.isInteger(month) && month >= 0,

          "Mois de rentabilité invalide.",
        );

        const terminal = requireSeries(a, "terminal_series", month + 1);

        const cf = requireSeries(a, "cf", Math.max(1, month));

        const equity = requireNumber(a, "equity");

        let cumulative = 0;

        for (let i = 0; i <= month; i++) {
          if (i > 0) cumulative += cf[i - 1];

          const gain = !p.sell ? a.saleGains[i] : terminal[i] + cumulative - equity;

          if (i < month) {
            assert(
              gain < TOLERANCE,

              "Un seuil antérieur a été détecté.",
            );
          } else {
            assert(
              gain >= -TOLERANCE,

              "Le gain reste négatif au seuil annoncé.",
            );
          }
        }
      },
    );
  }

  /* =====================================================
       07 — COMPARAISON AVEC UN PLACEMENT FINANCIER
       ===================================================== */

  function testAlternative(p, a, alternative) {
    test(
      "Placement financier",

      "Comparaison à efforts personnels identiques",

      () => {
        if (!alternative) {
          skip("Comparaison financière indisponible.");
        }

        const months = p.horizon * 12;

        const cf = requireSeries(a, "cf", months);

        const rate = requireNumber(alternative, "rate");

        assert(
          rate > -100,

          "Rendement alternatif invalide.",
        );

        const factor = Math.pow(
          1 + rate / 100,

          1 / 12,
        );

        let financial = requireNumber(a, "equity");

        let surplus = 0;

        for (let i = 0; i < months; i++) {
          financial = financial * factor + Math.max(-cf[i], 0);

          surplus = surplus * factor + Math.max(cf[i], 0);
        }

        close(
          requireNumber(alternative, "alternative"),

          financial,
        );

        close(
          requireNumber(alternative, "property_wealth"),

          requireNumber(a, "exit") + surplus,
        );
      },
    );

    test(
      "Placement financier",

      "Écart de patrimoine correctement signé",

      () => {
        if (!alternative) {
          skip("Comparaison financière indisponible.");
        }

        close(
          requireNumber(alternative, "difference"),

          requireNumber(alternative, "property_wealth") - requireNumber(alternative, "alternative"),
        );
      },
    );

    test(
      "Placement financier",

      "VAN au taux du placement alternatif",

      () => {
        if (!alternative) {
          skip("Comparaison financière indisponible.");
        }

        const months = p.horizon * 12;

        const cf = requireSeries(a, "cf", months);

        const rate = requireNumber(alternative, "rate");

        const flows = [-requireNumber(a, "equity"), ...cf.slice(0, months)];

        flows[months] += requireNumber(a, "exit");

        const npv = referenceNPV(flows, rate);

        const expected =
          npv *
          Math.pow(
            1 + rate / 100,

            p.horizon,
          );

        close(
          requireNumber(alternative, "difference"),

          expected,
        );
      },
    );
  }

  /* =====================================================
       08 — STRATÉGIES PATRIMONIALES
       ===================================================== */

  function findSeries(object, keys) {
    for (const key of keys) {
      const values = sequence(object?.[key]);

      if (values.length) return values;
    }

    return [];
  }

  function testStrategies(comparison) {
    if (!comparison?.strategies) {
      test(
        "Stratégies",

        "Disponibilité des projections patrimoniales",

        () => skip("Ouvrir la page Stratégie patrimoniale et renseigner les hypothèses."),
      );

      return;
    }

    for (const [key, strategy] of Object.entries(comparison.strategies)) {
      test(
        "Stratégies",

        `${key} — Réconciliation du patrimoine final`,

        () => {
          if (!strategy.feasible) {
            skip("Stratégie non réalisable.");
          }

          const assets = findSeries(
            strategy,

            ["asset", "assets", "asset_series", "property_series"],
          );

          const portfolio = findSeries(
            strategy,

            ["portfolio", "portfolio_series", "port"],
          );

          const month = comparison.horizon * 12;

          if (assets.length <= month || portfolio.length <= month) {
            skip("Séries patrimoniales indisponibles.");
          }

          close(
            requireNumber(strategy, "final_wealth"),

            assets[month] + portfolio[month],
          );
        },
      );

      test(
        "Stratégies",

        `${key} — Respect de la contrainte de liquidité`,

        () => {
          const portfolio = findSeries(
            strategy,

            ["portfolio", "portfolio_series", "port"],
          );

          const month = comparison.horizon * 12;

          if (portfolio.length <= month) {
            skip("Série de liquidités indisponible.");
          }

          if (strategy.feasible) {
            assert(
              portfolio
                .slice(0, month + 1)

                .every((value) => value >= -TOLERANCE),

              "Une stratégie réalisable présente un déficit de liquidité.",
            );
          }
        },
      );
    }

    test(
      "Stratégies",

      "Écart entre les deux stratégies comparées",

      () => {
        const A = comparison.strategies.A;

        const B = comparison.strategies[comparison.alternative_key];

        if (!A?.feasible || !B?.feasible) {
          skip("Les deux stratégies ne sont pas réalisables.");
        }

        close(
          requireNumber(comparison, "difference"),

          requireNumber(B, "final_wealth") - requireNumber(A, "final_wealth"),
        );
      },
    );
  }

  /* =====================================================
       09 — TESTS DE SAUVEGARDE
       ===================================================== */

  function testStorage() {
    const storage = window.LolaStorage;

    test(
      "Sauvegarde",

      "Chargement du module",

      () => {
        assert(
          !!storage,

          "Le fichier storage.js n'est pas chargé.",
        );
      },
    );

    if (!storage) return;

    test(
      "Sauvegarde",

      "Disponibilité du stockage local",

      () => {
        assert(
          storage.available(),

          "Le navigateur refuse le stockage local.",
        );
      },
    );

    test(
      "Sauvegarde",

      "Exportation et réimportation des hypothèses",

      () => {
        const original = {
          inputs: {
            price: 150000,

            rent: 850,

            years: 20,

            horizon: 15,
          },

          result: {
            temporary: true,
          },
        };

        const exported = storage.createExport(
          original,

          "Test LOLA",
        );

        const imported = storage.parseImport(JSON.stringify(exported));

        close(imported.data.inputs.price, 150000);

        close(imported.data.inputs.rent, 850);

        assert(
          imported.data.result === undefined,

          "Les résultats temporaires ont été sauvegardés.",
        );
      },
    );

    test(
      "Sauvegarde",

      "Rejet d'un fichier JSON invalide",

      () => {
        let rejected = false;

        try {
          storage.parseImport("Fichier invalide");
        } catch {
          rejected = true;
        }

        assert(
          rejected,

          "Un fichier invalide a été accepté.",
        );
      },
    );

    test(
      "Sauvegarde",

      "Protection contre les propriétés dangereuses",

      () => {
        const data = JSON.parse('{"inputs":{"price":100000,"__proto__":{"polluted":true}}}');

        const clean = storage.validateState(data);

        assert(
          !Object.prototype.hasOwnProperty.call(clean.inputs, "__proto__"),

          "Une propriété dangereuse a été conservée.",
        );
      },
    );

    test(
      "Sauvegarde",

      "Restauration avec valeurs par défaut",

      () => {
        const defaults = {
          price: 0,

          rent: 0,

          years: 20,
        };

        const saved = {
          price: 150000,

          rent: 850,

          unknown: 999,
        };

        const merged = storage.merge(
          defaults,

          saved,
        );

        close(merged.price, 150000);

        close(merged.rent, 850);

        close(merged.years, 20);

        assert(
          merged.unknown === undefined,

          "Un paramètre inconnu a été restauré.",
        );
      },
    );
  }

  /* =====================================================
       10 — CONTRÔLES D'INTÉGRATION
       ===================================================== */

  // Ces contrôles sont non destructifs, y compris sur un projet déjà sauvegardé.
  function testScenarios() {
    const check = (name, fn) => test("Scénarios V6.6", name, fn);
    const scenarios = window.LolaScenarios;
    const cash = { price: 100000, rent: 500, equity: 100000, horizon: 1, growth: 2, required_return: 10 };
    const loan = { price: 120000, rent: 1000, equity: 0, years: 10, horizon: 1, rate: 0, growth: 0 };
    const fiscal = { regime: "micro", household: { wage: 46000 } };
    const variants = (base, change = {}) => {
      const { rows } = scenarios.compare(base, { ...scenarios.defaults(base.inputs), ...change });
      return Object.fromEntries(rows.map((r) => [r.key, r]));
    };
    check("Repère brut · prêt à taux zéro et vacance lissée", () => {
      const x = scenarios.rentalBenchmark(Finance.analyze({ ...loan, vacancy: 2, charges: 100,
        management: 7, gli: 3, vacancy_charges: 30, capex_events: [[1, 240], [2, 1000]] }));
      // 12 échéances de 1 000 + 1 200 de charges + 60 pendant la vacance + 240 de travaux.
      close(x.months, 10);
      close(x.out, 13500);
      close(x.rent, 1500);
      close(x.rate, 15);
      close(x.balance, -375);
    });
    check("Repère brut · absence de loyer et délai de six mois", () => {
      const x = scenarios.rentalBenchmark(Finance.analyze({ ...cash, rent: 0, letting_delay: 6, tax: 1800 }));
      close(x.rent, 300);
      close(x.rate, 3.6);
      close(x.balance, -150);
    });
    check("Repère brut · aucune recette disponible", () => {
      for (const extra of [{vacancy: 12}, {management: 95, gli: 5}]) {
        const x = scenarios.rentalReading(Finance.analyze({ ...loan, ...extra }));
        assert(x.rent === null && x.rate === null && !/NaN|Infinity/.test(x.explanation), "Seuil fictif");
      }
      assert(!scenarios.rentalBenchmark(Finance.analyze({})), "Pas de bien");
    });
    check("Repère brut · cible personnelle et équilibre distincts", () => {
      const x = scenarios.rentalReading(Finance.analyze({ ...loan, gross_yield_target: 9, tax: 1200 }));
      close(x.rate, 11);
      close(x.gap, 1);
      assert(x.note.includes("atteinte") && x.explanation.includes("Il manque"), "Objectifs confondus");
    });
    check("Repère brut · frais bancaires hors coût immobilier et fiscalité séparée", () => {
      const input = { ...loan, bank: 1200, fiscal };
      const pre = scenarios.rentalBenchmark(Finance.analyze(input));
      const post = scenarios.rentalBenchmark(Finance.analyze({ ...input, afterTax: true }));
      close(pre.rent, 1010);
      close(post.rate, 10.1);
      close(pre.balance, post.balance);
      assert(post.target === null && pre.gap === null, "Cible fabriquée");
    });
    check("Repère brut · indépendant des flux après la première année", () => {
      const x = scenarios.rentalReading(Finance.analyze({ ...cash, bank: 0, horizon: 5, capex_events: [[2, 6000]] }));
      close(x.rent, 0);
      assert(x.explanation.includes("Vérifiez les charges"), "Valider d’abord les charges nulles");
    });
    check("Chocs complets sans hausse et croissance négative préservée", () => {
      const d = Finance.analyze({ ...cash, growth: 10 });
      const shock = { months: 0, rent_cut: 0, cost_up: 0, works: 0, exit_cut: 15 };
      const cases = scenarios.stressRows(d, Finance.riskAnalysis(d.inputs, shock));
      close(cases[2].a.value, 93500);
      close(cases[3].a.value, 85000);
      close(cases[3].a.gain, -9000);
      const declining = Finance.analyze({ ...cash, growth: -10 });
      const rows = scenarios.stressRows(declining, Finance.riskAnalysis(declining.inputs, shock));
      assert(rows.length === 3, "Une baisse est déjà prévue");
      close(rows[2].a.value, 76500);
    });
    check("Liquidités · ne pas omettre le solde à payer à la vente", () => {
      const d = Finance.analyze({ ...loan, rent: 0, salary: 5000, sell: true });
      const risk = Finance.riskAnalysis(d.inputs, { exit_cut: 50, works: 0 });
      const last = scenarios.stressRows(d, risk).at(-1);
      close(last.shortfall, 48000);
      close(last.needed, 48000);
    });
    check("Changements de conclusion · perte, rendement, plafond mensuel", () => {
      const base = Finance.analyze(cash);
      const change = edit => scenarios.changes(base, Finance.analyze({...cash, ...edit}));
      assert(change({growth: -10}) === "Passage en perte", "Perte ignorée");
      assert(change({growth: 10}) === "Cible atteinte", "Cible ignorée");
      assert(change({exceptional: 1600, exceptional_year: 1}) === "Effort hors limite", "Effort ignoré");
      assert(change({}) === "", "Alerte injustifiée");
    });
    check("Comparaison · ordre des gains inversé sans appréciation", () => {
      const d = LolaProjects.compare(cash, {...cash, rent: 600, growth: 0});
      assert(d.gap < 0 && d.notes.some(n => n.includes("s’inverse")), "Inversion non signalée");
    });
    check("Gain nominal positif et rendement exigé non atteint", () => {
      const d = Finance.analyze(cash);
      const verdict = scenarios.assess(d);
      close(d.result.gain, 8000);
      assert(verdict.nominal && !verdict.objective, "Le gain et la VAN doivent être distingués.");
      assert(
        verdict.notes.some((n) => n.includes("Revenus")),
        "Faisabilité sans revenus à vérifier.",
      );
    });
    check("Le bilan distingue gain et objectif annuel, sans afficher de prêt au comptant", () => {
      const reading = scenarios.reading(Finance.analyze(cash));
      assert(reading.title.includes("Gain simulé") && reading.title.includes("non atteinte"), "Verdict incohérent");
      assert(!reading.rows.some(r => r[0] === "Financement"), "Crédit inexistant");
      assert(reading.note.includes("revenus"), "Budget personnel supposé connu");
    });
    check("Le bilan suspend la conclusion pour les zéros non vérifiés", () => {
      const reading = scenarios.reading(Finance.analyze(cash), true);
      assert(reading.title.includes("confirmer") && !reading.title.includes("atteinte"), "Conclusion prématurée");
    });
    check("La réserve passe avant le rendement dans le conseil de trésorerie", () => {
      const d = Finance.analyze({ ...cash, salary: 2600, initial_liquidity: 98000, minimum_reserve: 1000 });
      close(d.liquidity_margin, -3000);
      assert(scenarios.reading(d).note.replace(/\s/g, "").includes("3000€"), "Réserve non signalée");
    });
    check("Le bilan chiffre le dépassement sur le mois le plus coûteux", () => {
      const d = Finance.analyze({ ...loan, rent: 500, salary: 3000, effort_target: 250 });
      close(d.result.worst_effort, 500);
      assert(scenarios.reading(d).note.replace(/\s/g, "").includes("250€"), "Écart au plafond absent");
    });
    check("Le pic renseigne le mois réel des travaux et exclut ceux hors détention", () => {
      const base = { ...cash, growth: 0, exceptional: 2400, exceptional_year: 2 };
      const holding = scenarios.reading(Finance.analyze({ ...base, horizon: 3 }));
      const early = scenarios.reading(Finance.analyze(base));
      assert(holding.rows[1][1].includes("mois 24"), "Mois des travaux perdu");
      assert(early.rows[1][1].includes("Aucun déficit"), "Travaux hors détention inclus");
    });
    check("Achat comptant · vacance, prix et effets combinés", () => {
      const d = Finance.analyze(cash);
      const rows = variants(d);
      assert(!rows.rate, "Le financement doit être ignoré.");
      close(rows.growth.data.result.gain, 6000);
      close(rows.vacancy.data.result.gain, 7500);
      close(rows.combined.data.result.gain, 5500);
      close(rows.combined.delta, -2500);
    });
    check("Crédit intégral · taux, effort et TRI indéterminé", () => {
      const d = Finance.analyze(loan);
      const rows = variants(d);
      assert(rows.growth.data.result.irr === null, "Aucun flux négatif pour ce TRI.");
      close(rows.vacancy.delta, -1000);
      close(rows.vacancy.data.result.worst_effort, 1000 / 12);
      assert(rows.rate.data.result.worst_effort > 0, "Hausse des intérêts sans effet.");
    });
    check("Référence intacte, même horizon et même apport", () => {
      const d = Finance.analyze({ ...loan, equity: 10000 });
      const before = JSON.stringify(d.inputs);
      const rows = variants(d, { growth: "-1,25", rate: "2,50" });
      assert(JSON.stringify(d.inputs) === before, "Simulation ayant modifié le projet.");
      for (const { data } of Object.values(rows)) {
        close(data.result.equity, 10000);
        close(data.inputs.horizon, 1);
      }
      close(rows.growth.delta, -1500);
      close(rows.combined.data.inputs.rate, 2.5);
    });
    check("Fiscalité incluse une seule fois dans le gain au prix stable", () => {
      const d = Finance.analyze({ ...cash, fiscal, afterTax: true });
      const a = variants(d).growth.data.result;
      const due = 6000 * 0.7 * (0.3 + 0.172);
      close(a.taxTotal, due);
      close(a.saleTax, 0);
      close(a.gain, 6000 - due);
    });
    check("Micro-foncier dépassé dans deux variantes uniquement", () => {
      const d = Finance.analyze({ ...loan, rent: 1400, vacancy: 2, fiscal, afterTax: true });
      const rows = variants(d, { vacancy: 0 });
      assert(rows.growth.data && rows.rate.data, "Deux variantes doivent rester disponibles.");
      for (const row of [rows.vacancy, rows.combined])
        assert(/micro-foncier/i.test(row.error) && !row.data, "Fiscalité incompatible non signalée.");
    });
    check("Valeurs limites et saisies refusées", () => {
      const d = Finance.analyze({ ...loan, vacancy: 12 });
      close(scenarios.defaults(d.inputs).vacancy, 12);
      for (const change of [{ rate: -1 }, { growth: -100 }, { vacancy: 12.01 }, { vacancy: "" }]) {
        let rejected = false;
        try {
          variants(d, change);
        } catch {
          rejected = true;
        }
        assert(rejected, "Hypothèse invalide acceptée.");
      }
    });
  }

  function testLibrary() {
    const check = (name, fn) => test("Simulations V6.7", name, fn);
    const sample = { price: 120000, equity: 120000, rent: 500, horizon: 3, growth: 0 };
    check("Même horizon, originaux inchangés", () => {
      const b = { ...sample, horizon: 10, rent: 750 };
      const { first, second, notes } = LolaProjects.compare(sample, b);
      close(first.result.gain, 18000);
      close(second.result.gain, 27000);
      assert(b.horizon === 10 && notes.length, "Durée initiale perdue.");
    });
    check("Avertissement en cas de périmètres différents", () => {
      const { notes } = LolaProjects.compare(sample, {
        ...sample,
        sell: false,
        afterTax: true,
        fiscal: { regime: "micro", tmi: 30 },
      });
      assert(
        notes.some((t) => t.includes("fiscaux")) && notes.some((t) => t.includes("revente")),
        "Mélange de modes.",
      );
    });
    check("Écart B − A à horizon commun et sans modification", () => {
      const pair = LolaProjects.compare(sample, { ...sample, rent: 400, horizon: 10 });
      close(pair.gap, -3600);
      assert(pair.second.inputs.horizon === 3 && sample.rent === 500, "Horizon ou référence modifiés");
    });
    check("Écart masqué si les sorties ou les foyers divergent", () => {
      const taxed = wage => ({ ...sample, afterTax: true, fiscal: { regime: "micro", household: { wage } } });
      for (const [a, b] of [[sample, { ...sample, sell: false }], [sample, taxed(40000)], [taxed(40000), taxed(32000)]]) {
        const pair = LolaProjects.compare(a, b);
        assert(pair.gap === null && pair.notes.length, "Écart trompeur");
      }
    });
    check("Pas de zéro négatif sous la précision affichée", () => {
      const { percent } = LolaApp.format;
      assert(percent(-1e-10) === "0 %" && percent(-0.005) === "-0,01 %", "Arrondi du taux");
    });
    check("CSV numérique sans revenu ni localisation", () => {
      const pair = LolaProjects.compare({ ...sample, salary: 654321, city: "=SECRET()" }, { ...sample, rent: 750 });
      const csv = LolaProjects.comparisonCSV(pair);
      assert(csv.includes("18000,00;27000,00") && !/654321|SECRET/.test(csv), "CSV invalide");
    });
    check("CSV · aucun diagnostic confidentiel sur le budget", () => {
      const pair = LolaProjects.compare({ ...sample, salary: 100, living: 5000 }, sample);
      assert(LolaScenarios.assess(pair.first).notes.includes("Budget en déficit en an 1"), "Précondition absente");
      const csv = LolaProjects.comparisonCSV(pair);
      assert(!/Budget en déficit|Liquidités à vérifier|Revenus à vérifier|Réserve insuffisante/.test(csv),
        "Diagnostic personnel exporté");
    });
    check("Écart de gain · apport, flux, sortie et inversion des projets", () => {
      const b = { ...sample, equity: 100000, rent: 600, rate: 0, years: 10, horizon: 3 };
      for (const [x, y, direction] of [[sample, b, 1], [b, sample, -1]]) {
        const pair = LolaProjects.compare(x, y);
        const diff = LolaProjects.comparisonBreakdown(pair);
        // B rembourse 6 000 € sur le crédit de 20 000 € et perçoit 3 600 € de plus.
        close(diff.components[0][1], -14000 * direction);
        close(diff.components[1][1], -2400 * direction);
        close(diff.components[2][1], 20000 * direction);
        close(pair.gap, 3600 * direction);
        close(diff.components.reduce((s, c) => s + c[1], 0), pair.gap);
      }
    });
    check("Effort comparé · les excédents ne compensent pas les déficits", () => {
      const a = { ...sample, rent: 0, notary: 1, equity: 121200, tax: 1200 };
      const b = { ...sample, rent: 0, tax: 0, capex_events: [[2, 1800], [4, 6000]] };
      const pair = LolaProjects.compare(a, b);
      const rows = LolaProjects.keyRows(pair);
      close(rows[1].values[0], 100);
      close(rows[1].values[1], 50);
      close(rows[1].diff, -50);
      assert(rows[4].diff == null && rows[4].values[1] === 0, "Seuil absent ou acquis dès l’achat mal interprété");
      const mixed = LolaProjects.compare(sample, { ...sample, capex_events: [[1, 12000]] });
      assert(mixed.second.result.gain > 0 && LolaProjects.keyRows(mixed)[1].values[1] > 0, "Effort effacé");
    });
    check("Écarts de taux en points et seuil en mois de détention", () => {
      const a = { ...sample, notary: 5 };
      const pair = LolaProjects.compare(a, { ...a, rent: 250 });
      const rows = LolaProjects.keyRows(pair);
      close(rows[2].diff, -3000 / 126000 * 100);
      close(rows[4].diff, 12);
      const short = LolaProjects.compare({ ...a, horizon: 1 }, { ...a, rent: 250 });
      assert(LolaProjects.keyRows(short)[4].diff == null, "Écart hors détention");
    });
    check("Comparaison suspendue · aucune différence exportée", () => {
      const pair = LolaProjects.compare(sample, { ...sample, sell: false, rent: 800 });
      assert(LolaProjects.keyRows(pair).every(r => r.diff === null) &&
        LolaProjects.comparisonBreakdown(pair) === null, "Écarts incompatibles");
      assert(LolaProjects.comparisonCSV(pair).includes("Écarts suspendus"), "Alerte absente");
    });
    check("Comparaison · ressources différentes signalées uniquement dans l’interface", () => {
      const pair = LolaProjects.compare({ ...sample, initial_liquidity: 234567 }, sample);
      assert(pair.privateNotes.some(n => n.includes("Ressources")), "Budget non signalé");
      assert(!/Ressources|234567/.test(LolaProjects.comparisonCSV(pair)), "Information personnelle exportée");
    });
    check("Comparaison · même TMI, revenus fiscaux différents", () => {
      const taxed = globalIncome => ({ ...sample, afterTax: true, fiscal: { regime: "real", tmi: 30, globalIncome } });
      assert(LolaProjects.compare(taxed(35000), taxed(45000)).gap === null, "Revenus fiscaux confondus");
    });
    check("Fiche · distinguer le premier seuil d’un retour en perte", () => {
      const d = Finance.analyze({ ...sample, capex_events: [[2, 16000]] });
      assert(d.result.be !== null && d.result.stable !== d.result.be, "Cas de contrôle invalide");
      assert(/retour en perte/i.test(LolaProjects.sheetHTML(d)), "Second franchissement ignoré");
    });
    const fileItem = { name: "Bordeaux", data: { inputs: sample, result: { gain: 999 } } };
    check("Export des seuls paramètres des copies choisies", () => {
      const record = LolaStorage.createLibrary([{ ...fileItem, id: "interne" }]);
      const [item] = LolaStorage.parseTransfer(JSON.stringify(record));
      assert(!record.current && !record.preferences && !record.projects[0].id && !item.data.result &&
        item.data.inputs.price === sample.price, "Fuite de données hors sélection");
    });
    check("Une archive historique ne restaure ni brouillon ni préférences", () => {
      const old = { ...LolaStorage.createLibrary([fileItem]), current: { inputs: { price: 123 } }, preferences: { secret: 1 } };
      const items = LolaStorage.parseTransfer(JSON.stringify(old));
      assert(items.length === 1 && items[0].data.inputs.price === sample.price && !items[0].preferences, "Mélange");
    });
    check("Les fichiers incompatibles ou incomplets sont refusés en entier", () => {
      const ok = LolaStorage.createLibrary([fileItem]);
      for (const bad of [{ version: 99 }, { application: "Autre" }, { projects: [] },
        { projects: [fileItem, { name: "Vide", data: { inputs: {} } }] }, { projects: [null] }]) {
        let refused = false;
        try { LolaStorage.parseTransfer(JSON.stringify({ ...ok, ...bad })); }
        catch { refused = true; }
        assert(refused, "Fichier incompatible accepté");
      }
    });
    check("Collision, réimport et ordre des clés dans le fichier", () => {
      const [existing] = LolaStorage.createLibrary([fileItem]).projects;
      const next = { name: "BORDEAUX", data: { inputs: { ...sample, rent: 600 } } };
      const reordered = { ...next, data: { inputs: Object.fromEntries(Object.entries(next.data.inputs).reverse()) } };
      const [a, b, c] = LolaStorage.planImport([fileItem, next, reordered], [existing]);
      assert(a.duplicate && !b.duplicate && b.name === "BORDEAUX (2)" && c.duplicate &&
        existing.data.inputs.rent === 500 && next.name === "BORDEAUX", "Copie écrasée ou dupliquée");
    });
    check("Suffixe préservé sur les noms de longueur maximale", () => {
      const long = { ...fileItem, name: "é".repeat(100) };
      const [copy] = LolaStorage.planImport([long], [{ ...long, data: { inputs: { price: 1 } } }]);
      assert(copy.name.length === 100 && copy.name.endsWith(" (2)"), "Nom trop long");
    });
    check("Achat négocié et valeur de départ explicités", () => {
      const cheaper = { ...sample, price: 110000, equity: 110000 };
      const pair = LolaProjects.compare(sample, cheaper);
      const fixed = LolaProjects.compare(sample, { ...cheaper, market_value: 120000 });
      assert(pair.notes.some(s => s.includes("Optimisation")) &&
        !fixed.notes.some(s => s.includes("Optimisation")), "Convention de valorisation");
      assert(LolaProjects.comparisonCSV(fixed).includes('Valeur initiale du bien";"€";120000,00;120000,00'), "Valeur absente");
    });
    check("La copie est limitée aux hypothèses", () => {
      const data = LolaApp.projectData();
      assert(
        data.inputs && data.residence && !data.result && !data.strategyResult && !data.page,
        "État transitoire inclus.",
      );
      const loaded = LolaApp.prepareProject({ inputs: sample });
      assert(
        loaded.residence.price === 0 && loaded.futureYears === null && !loaded.buyLater,
        "Options héritées.",
      );
    });
    check("Fiche sans identité ni budget du foyer", () => {
      const d = Finance.analyze({
        ...sample,
        salary: 123457,
        city: "PRIVE",
        initial_liquidity: 190003,
        afterTax: true,
        fiscal: { regime: "micro", household: { wage: 78543 } },
      });
      const text = LolaProjects.sheetHTML(d).replace(/\s/g, "");
      assert(!/PRIVE|123457|190003|78543/.test(text), "Donnée privée imprimée.");
      assert(text.includes("Micro-foncier"), "Périmètre fiscal absent.");
    });
    check("Fiche de conservation et gain réconcilié", () => {
      const d = Finance.analyze({ ...sample, sell: false });
      const html = LolaProjects.sheetHTML(d);
      assert(
        html.includes("Valeur nette conservée") && html.includes(LolaApp.format.signed(18000)),
        "Valeur terminale ambiguë.",
      );
      close(d.result.gain, d.result.exit + d.result.distributions - d.result.effort - d.result.equity);
    });
  }

  function testSimplification() {
    const check = (title, fn) => test("V7 · Décision", title, fn);
    const data = Finance.analyze({
      price: 180000, rent: 850, equity: 35000, years: 20, horizon: 10, rate: 3.2,
      salary: 3200, growth: 1, fiscal: {regime:"micro", household:{wage:37000}}, afterTax:true,
    });
    check("Une seule vue de flux détaillés", () => {
      assert(document.querySelectorAll("#expert").length === 1 && document.querySelector("#ledger-host #expert"), "Comptes absents ou répétés");
    });
    check("Les zéros acceptés restent propres au projet", () => {
      const p = data.inputs;
      assert(LolaApp.reviewFields(p, data.result).some(([k]) => k === "tax"), "Taxe omise");
      assert(!LolaApp.reviewFields({...p, confirmedZeros:["tax"]}, data.result).some(([k]) => k === "tax"), "Confirmation ignorée");
    });
    check("Négociation · les travaux ne sont pas comptés deux fois", () => {
      const ref = Finance.analyze({price:100000, rent:500, equity:150000, horizon:1});
      const x = LolaTools.offer(ref,90000,500,true,4000);
      const f = LolaBid.facts(ref,x);
      close(f.difference,10000);
      close(f.discount,10);
      close(f.acquisition,-6000);
      close(f.gain,6000);
      close(f.gain, f.exit + f.flows - f.equity);
      close(LolaBid.facts(ref,LolaTools.offer(ref,90000,500,false,4000)).gain,-4000);
    });
    check("Négociation · mensualité et capital restant dû sans intérêts", () => {
      const ref = Finance.analyze({price:120000, years:10, rent:900, horizon:1});
      const f = LolaBid.facts(ref,LolaTools.offer(ref,108000,900));
      close(f.cash,100);
      close(f.exit,10800);
      close(f.gain,12000);
    });
    check("Négociation · référence manuelle et protection du foyer", () => {
      const ref = Finance.analyze({price:100000, rent:450, salary:987654, city:"CONFIDENTIEL", surface:40, referenceSqm:3000});
      const x = LolaTools.offer(ref,96000,450);
      const f = LolaBid.facts(ref,x);
      close(f.market.deviation,-20);
      const text = LolaBid.memo(ref,x);
      assert(text.includes("Référence saisie") && !/987654|CONFIDENTIEL|endettement|fiscalité|salaire/i.test(text.replace(/\s/g,"")), "Note non conforme");
    });
    check("Négociation · loyer modifié indépendant de l’annonce", () => {
      const ref = Finance.analyze({...data.inputs,rentProvision:40});
      const changed = LolaTools.offer(ref,170000,870,false,1000);
      assert(changed.inputs.rentProvision == null && ref.inputs.rentProvision===40, "Charges héritées");
      close(ref.inputs.works,0);
    });
    check("Offre à valeur constante sans modifier le projet", () => {
      const v = LolaTools.offer(data, 170000, 850);
      close(v.result.market, 180000);
      close(data.inputs.price, 180000);
      close(v.inputs.price, 170000);
      close(v.result.gain, v.result.exit + v.result.distributions - v.result.effort - v.result.equity);
    });
    check("Offre avec révision de la valeur de marché", () => {
      const v = LolaTools.offer(data, 170000, 850, false);
      close(v.result.market, 170000);
      close(v.inputs.horizon, data.inputs.horizon);
    });
    check("Écart de gain dû à l’impôt, revente comprise", () => {
      const before = Finance.analyze({...data.inputs, afterTax:false});
      close(data.result.gain + data.result.taxTotal, before.result.gain);
    });
    check("Courbe de cession uniquement quand la vente est prévue", () => {
      assert(LolaProjects.sheetHTML(data).includes("mini-sale"), "Courbe de vente absente");
      const keep = Finance.analyze({...data.inputs, sell:false});
      assert(!LolaProjects.sheetHTML(keep).includes("mini-sale"), "Courbe de vente inattendue");
    });
  }

  function testIntegratedProjects() {
    const check = (title, fn) => test("Intégration V34.0.0", title, fn);
    const sample = { inputs: { price: 210000.55, rent: 912.32, vacancy: 0.25, capex_events: [[2, 912.65]] } };
    check("V34 · Les lignes client restent indépendantes du budget commun",()=>{
      const inputs={price:150000,rent:760,rate:3,years:20,horizon:12};
      const study=LolaProjects.compareMany([inputs,{...inputs,horizon:18,rent:850}]);
      const rows=Villa.metricRows(study,[0,30,4]);
      assert(study.horizon===12 && rows.length===3,"Horizon ou sélection modifié");
      study.columns.forEach(({d},i)=>{
        close(rows[0].values[i],d.result.gain);
        close(rows[1].values[i],Math.max(0,-d.result.cf_month));
        close(rows[2].values[i],d.result.equity);
      });
    });
    check("V33 · Le plafond couvre le mois des travaux, même après la première année",()=>{
      const a=Finance.projection({price:100000,equity:100000,rent:500,
        exceptional:32000,exceptional_year:3,horizon:5,effort_target:300});
      const k=LolaDecision.reading(a);
      close(k.peak,31500);close(k.gap,-31200);close(k.average,0);
      assert(k.above && k.month===36 && k.year===3,"Pic mal daté");
    });
    check("V33 · La date de sortie borne le pic",()=>{
      const a=Finance.projection({price:100000,equity:100000,rent:500,
        exceptional:32000,exceptional_year:3,horizon:2});
      const k=LolaDecision.reading(a);
      assert(!k.above && !k.month && !k.peak,"Travaux après terme");
    });
    check("V33 · Le taux zéro confirmé ne bloque pas la synthèse",()=>{
      const a=Finance.projection({price:200000,rent:1100});
      const k=LolaDecision.reading(a);
      close(a.gross_price,6.6);
      assert(k.missing.some(([key])=>key==="rate"),"Taux non saisi");
      const b=Finance.projection({...a.inputs,confirmedZeros:["rate"]});
      assert(!LolaDecision.reading(b).missing.some(([key])=>key==="rate"),"Taux confirmé oublié");
    });
    check("V33 · La fiche prévient des hypothèses non renseignées",()=>{
      const d=Finance.analyze({price:200000,rent:1100});
      assert(LolaProjects.sheetHTML(d).includes("ESTIMATION PROVISOIRE"),"Statut absent de la fiche");
    });
    test("Parcours V12", "Une intention n’active ni l’impôt ni des frais", () => {
      const base = Finance.projection(sample.inputs);
      for (const [lease, regime] of [["bare", "micro"], ["bare", "real"], ["furnished", "lmnp"], ["furnished", "bic"]]) {
        const entry = { building: "new", lease, regime };
        const result = Finance.projection({ ...sample.inputs, entry });
        assert(!result.inputs.afterTax && !result.ledger && !result.inputs.fiscal, "Impôt activé sans foyer");
        close(result.notary, base.notary, 1e-6);
        close(result.gain, base.gain, 1e-6);
        const file = LolaStorage.createExport({ inputs: result.inputs });
        const [project] = LolaStorage.parseTransfer(JSON.stringify(file));
        const restored = LolaEntry.read(project.data.inputs);
        assert(restored.regime === regime && restored.building === "new" && restored.lease === lease, "Choix perdu");
      }
    });
    test("Parcours V12", "Le régime validé prime sur les préférences et les clés inconnues sont ignorées", () => {
      const entry = { building: "unknown", lease: "furnished", regime: "real" };
      const pending = LolaEntry.read({ entry });
      assert(!pending.building && !pending.regime, "Préférence incohérente retenue");
      const old = LolaEntry.read({ entry, fiscal: { regime: "micro" } });
      assert(old.lease === "bare" && old.regime === "micro", "Configuration masquée");
    });
    test("Parcours V12", "Loyer meublé et référence vide distingués avant saisie des revenus", () => {
      const result = LolaMarket.nearby(["Ville", "12345", 15, 0], "A", {
        surface: 52, price: 150000, entry: { lease: "furnished" },
      }, null);
      assert(result.notes.some(line => line.includes("meublé")), "Bail du projet ignoré");
    });
    check("Fiscalité · salaires mensuels et annuels équivalents", () => {
      const month = Fiscality.household({ period: "monthly", wage: 3000.5 });
      const year = Fiscality.household({ period: "annual", wage: 36006 });
      close(month.first.gross, 36006, 1e-6);
      close(Fiscality.incomeTax(month).tax, Fiscality.incomeTax(year).tax, 1e-6);
    });
    check("Fiscalité · réconcilier la première année et la sortie", () => {
      for (const regime of ["micro", "real", "bic", "lmnp"]) {
        const input = { price: 210000, rent: 980, horizon: 10, sell: true, equity: 30000,
          fiscal: { regime, household: { wage: 46000 }, accounting: 410 } };
        const before = Finance.projection({ ...input, afterTax: false });
        const after = Finance.projection({ ...input, afterTax: true });
        const first = after.ledger.rows[0];
        close(12 * (before.cf_month - after.cf_month), first.ir + first.ps, 1e-5);
        const rental = after.ledger.rows.slice(0, 10).reduce((total, y) => total + y.ir + y.ps, 0);
        close(before.gain - after.gain, rental + after.saleTax, 1e-5);
        close(after.van, referenceNPV(after.flows, after.inputs.required_return), 1e-5);
      }
    });
    check("Cash-flow moyen sur la détention · hors apport et cession", () => {
      const a = Finance.projection({ price: 200000, rent: 950, equity: 50000, horizon: 8, capex_events: [[2, 9200]] });
      const cash = a.flows.slice(1).reduce((sum, v) => sum + v, 0) - a.exit;
      close(cash / 96, (a.distributions - a.effort) / 96, 1e-6);
    });
    check("Collage des montants avec unité et centimes", () => {
      const amount = v => LolaInterface.projectNumber(v, "€").replace(/\s/g, "");
      for (const v of ["210 000,50 €", "210.000,50 EUR", "210,000.50", "210000.50"])
        assert(amount(v) === "210000,50", "Format non compris · " + v);
      assert(amount("210.000") === "210,000", "Séparateur ambigu interprété");
    });
    check("Les unités ne sont retirées que du champ compatible", () => {
      const normal = LolaInterface.projectNumber;
      assert(normal("3,2 %", "%") === "3,2" && normal("20 ans", "ans") === "20", "Unité conservée");
      assert(normal("€", "€") === "€", "Une unité seule serait traitée comme un zéro");
      assert(normal("10 %", "€").includes("%") && normal("50 €", "%").includes("€"), "Unité confondue");
    });
    check("Formats historiques · données brutes, state et data", () => {
      for (const record of [sample, { state: sample }, { data: sample }]) {
        const parsed = LolaStorage.parseImport(JSON.stringify(record));
        const p = LolaApp.prepareProject(parsed.data).inputs;
        close(p.price, 210000.55, 1e-6);
        close(p.rent, 912.32, 1e-6);
        close(p.vacancy, 0.25, 1e-6);
        close(p.capex_events[0][1], 912.65, 1e-6);
      }
    });
    check("Refus des formats futurs et des bibliothèques à la place d’un projet", () => {
      for (const record of [
        { version: LolaStorage.version + 1 },
        { format: "lola-library" },
        { application: "Externe" },
      ]) {
        let failed = false;
        try {
          LolaStorage.parseImport(JSON.stringify({ ...record, data: sample }));
        } catch {
          failed = true;
        }
        assert(failed, "Import incompatible accepté.");
      }
    });
    check("Deux projets ouverts ne partagent pas leurs options de risque et d’optimisation", () => {
      const a = LolaApp.prepareProject(sample);
      a.risk.works = 9000;
      a.optimization.rent_increase = 450;
      const b = LolaApp.prepareProject(sample);
      close(b.risk.works, 15000);
      close(b.optimization.rent_increase, 100);
    });
    check("Précision des montants et de la vacance, échéances en années entières", () => {
      for (const id of ["project-price", "project-rent", "project-vacancy", "project-salary"])
        close(Number(document.getElementById(id).step), 0.01, 1e-8);
      close(Number(document.getElementById("project-years").step), 1);
    });
  }

  function testRefonte() {
    const check = (name, fn) => test("Refonte V6.4", name, fn);
    test("Fiche V6.8", "Moyennes avec travaux à échéance et vacance", () => {
      const d = Finance.analyze({
        price: 120000, equity: 120000, horizon: 2, rent: 1200, vacancy: 1,
        charges: 40, tax: 720, management: 5, cost_growth: 10,
        capex_events: [[2, 2400], [3, 9000]],
      });
      const report = LolaProjects.expenseReport(d);
      // 1 100 € de loyers par mois, gestion 55 €, charges 100 puis 110 €.
      close(report.rows.at(-3).first, 155);
      close(report.average, 260);
      close(report.averageCash, 840);
      close(report.rows.at(-3).full, 6240);
      close(report.peakMonth, 24);
    });
    test("Fiche V6.8", "Prêt soldé avant la vente, sans double compte du capital", () => {
      const d = Finance.analyze({ price: 120000, rate: 0, years: 10, rent: 800, horizon: 20 });
      const r = LolaProjects.expenseReport(d);
      close(r.rows.at(-3).first, 1000);
      close(r.average, 500);
      close(r.averageCash, 300);
      close(r.peak, 200);
      close(d.result.effort / r.months, 100);
    });
    test("Fiche V6.8", "IR locatif inclus et impôt de revente exclu des dépenses", () => {
      const d = Finance.analyze({
        price: 100000, equity: 100000, rent: 1000, horizon: 3, growth: 15,
        afterTax: true, fiscal: { regime: "micro", tmi: 30 },
      });
      const report = LolaProjects.expenseReport(d);
      assert(d.result.saleTax > 0, "Cession imposable attendue");
      close(report.average * 36, d.result.taxTotal - d.result.saleTax);
      close(report.averageCash, 1000 - report.average);
      close(report.averageCash * 36, d.result.distributions - d.result.effort);
    });
    test("Fiche V6.8", "Réserves du bien sur le document sans revenus personnels", () => {
      const html = LolaProjects.sheetHTML(Finance.analyze({ price: 100000, rent: 800 }));
      assert(html.includes("Estimation provisoire") && html.includes("Taxe foncière"), "Réserves absentes");
      assert(!html.includes("Revenus du foyer"), "Information privée");
    });
    check("Charges locatives exclues une seule fois du rendement", () => {
      const { net, provision } = LolaTools.splitRent("1 200,29", "80,17");
      close(net, 1120.12);
      close(provision, 80.17);
      const result = Finance.analyze({ price: 100000, equity: 100000, rent: net, rentProvision: provision });
      close(result.result.cf_month, 1120.12);
      close(result.result.gross_yield, 13.44144);
      close(LolaTools.splitRent("975", "0").net, 975);
    });
    check("Provision manquante, excessive ou imprécise refusée", () => {
      for (const value of ["", "-5", "80,999", "800", "812.50", "9e1"]) {
        let rejected = false;
        try { LolaTools.splitRent("800", value); } catch { rejected = true; }
        assert(rejected, "Charges invalides acceptées");
      }
    });
    check("Pas de provision négative héritée d’un ancien fichier", () => {
      const project = LolaApp.prepareProject({ inputs: { price: 100000, rentProvision: -50 } });
      assert(project.inputs.rentProvision === undefined, "Donnée invalide conservée.");
    });
    const energy = (name, fn) => test("DPE et rénovation V8.5", name, fn);
    const status = (event, label, other = {}) => LolaEnergy.assess({
      event, label, report: "2024-01-01", zone: "metro", lease: "home", ...other,
    }, "2026-12-21");
    energy("Décence métropolitaine aux changements de seuil", () => {
      for (const [date, limit, firstBlocked] of [["2025-01-01","F","G"],["2027-12-31","F","G"],
        ["2028-01-01","E","F"],["2033-12-31","E","F"],["2034-01-01","D","E"]]) {
        assert(status(date,limit).blocked === false && status(date,firstBlocked).blocked === true,
          "Borne de classe incorrecte au " + date);
      }
    });
    energy("Gel de révision distinct du critère de décence", () => {
      const r = status("2026-12-01","F");
      assert(r.freeze && r.blocked === false && r.next === 2028, "Confusion gel et interdiction");
      assert(!status("2026-12-01","E").freeze, "Gel non justifié");
    });
    energy("Contrats et territoires non couverts", () => {
      for (const extra of [{zone:"dom"}, {zone:"other"}, {lease:"other"}])
        assert(status("2026-12-01","G",extra).blocked === null, "Conclusion injustifiée");
      assert(status("2026-12-01","F",{zone:"dom"}).freeze, "Révision outre-mer");
      assert(status("2024-12-31","G").blocked === null && status("2025-01-01","").blocked === null, "Hors champ");
    });
    energy("Date de diagnostic et anniversaire des dix ans", () => {
      for (const [event, report, expected] of [
        ["2026-12-01","2021-06-30","expired"], ["2031-06-30","2021-07-01","current"],
        ["2031-07-01","2021-07-01","expired"], ["2026-10-10","2026-12-10","inconsistent"],
        ["2027-01-01","","unknown"], ["2027-04-01","2027-02-28","inconsistent"]
      ]) assert(status(event,"A",{report}).validity === expected, "Validité " + report);
    });
    energy("Budget et délai remplacés une seule fois", () => {
      const ref = Finance.analyze({price:100000, rent:800, works:5000, letting_delay:1, equity:150000, horizon:1});
      const r = LolaEnergy.simulate(ref,{works:9000,delay:3,rent:1000,growth:0});
      close(r.before.result.annual[0].rent,8800);
      close(r.after.result.annual[0].rent,9000);
      close(r.after.result.equity,109000);
      close(r.gap,-3800);
      close(r.after.result.value,100000);
      close(ref.inputs.works,5000);
    });
    energy("Chantier et mois vacants superposés", () => {
      const ref = Finance.analyze({price:100000,rent:1000,vacancy_actual:true,vacancy_start:2,vacancy:2,horizon:1});
      const r = LolaEnergy.simulate(ref,{works:0,delay:3,rent:1000,growth:0});
      close(r.after.result.annual[0].rent,9000);
      let invalid = false;
      try { LolaEnergy.simulate(ref,{works:0,delay:13,rent:1000,growth:0}); } catch { invalid=true; }
      assert(invalid, "Chantier au-delà de la projection");
    });
    energy("LMNP réel · aucun nouveau devis amorti automatiquement", () => {
      const ref = Finance.analyze({price:100000,rent:500,afterTax:true,fiscal:{regime:"lmnp",tmi:30}});
      const r = LolaEnergy.simulate(ref,{works:10000,delay:0,rent:500,growth:0});
      assert(r.preTax && !r.before.inputs.afterTax && !r.after.inputs.afterTax && ref.inputs.afterTax, "Mélange fiscal");
    });
    energy("Foncier réel · charges déductibles inchangées", () => {
      const ref = Finance.analyze({price:100000,rent:500,works:3000,afterTax:true,fiscal:{regime:"real",tmi:30,eligibleWorks:2000}});
      const r = LolaEnergy.simulate(ref,{works:10000,delay:0,rent:500,growth:0});
      close(r.after.inputs.fiscal.eligibleWorks,2000);
      let invalid = false;
      try { LolaEnergy.simulate(ref,{works:500,delay:0,rent:500,growth:0}); } catch { invalid=true; }
      assert(invalid, "Travaux déductibles supérieurs au devis");
    });
    const holdings = (title, fn) => test("Portefeuille V8.6", title, fn);
    const heldAsset = (id, age = 0, options = {}) => ({
      id, age, name: id, inputs: { price: 120000, equity: 120000, rent: 500, horizon: 2, ...options }
    });
    const aggregate = LolaPortfolio.combine;
    holdings("Achat et prêt à taux nul décalés de six mois", () => {
      const r = aggregate([heldAsset("A", 6, { equity: 0, years: 10 }), heldAsset("B")]);
      close(r.debt, 114000);
      close(r.value, 240000);
      close(r.remaining, 96000);
      close(r.assets[0].share, 50);
      close(r.months, 18);
      close(r.annual[1].end, 18);
      close(r.average, 0);
      close(r.reserve, 0);
      assert(r.margin === null, "Aucun budget commun fourni");
    });
    holdings("Échéances de travaux distinctes et compensation par les loyers", () => {
      const a = { exceptional: 3000, exceptional_year: 1 };
      const r = aggregate([heldAsset("A", 0, a), heldAsset("B", 1, a)]);
      close(r.peak, 2000);
      close(r.peakMonth, 11);
      close(r.annual[0].flow, 6000);
      close(r.cumulative, 17000);
      close(r.reserve, 0);
    });
    holdings("Déficits simultanés, un seul budget et une seule réserve", () => {
      const a = { exceptional: 3000, exceptional_year: 1, salary: 5000, initial_liquidity: 80000 };
      const r = aggregate([heldAsset("A", 11, a), heldAsset("B", 11, a)], { cash: 6000, floor: 2000, monthly: 500 });
      close(r.peak, 5000);
      close(r.reserve, 4500);
      close(r.margin, -500);
      close(r.breach, 1);
      close(r.cumulative, 7000);
    });
    holdings("Horizon résiduel d’un mois, sans vente ni second apport", () => {
      const r = aggregate([heldAsset("A", 23, { sell: true, sale_fee: 9, growth: 10 })]);
      close(r.months, 1);
      close(r.average, 500);
      close(r.cumulative, 500);
      close(r.future, 145200);
      close(r.value, 120000 * 1.1 ** (23 / 12));
      assert(r.peakMonth === null, "Pas de déficit");
    });
    holdings("La réserve peut manquer dès le départ", () => {
      const r = aggregate([heldAsset("A")], { cash: 100, floor: 150, monthly: -550 });
      close(r.reserve, 1200);
      close(r.margin, -1250);
      assert(r.breach === 0, "Plancher initial");
    });
    holdings("Consolidation avant impôt sans modifier le mode de la copie", () => {
      const a = heldAsset("A", 0, { afterTax: true, fiscal: { regime: "micro", tmi: 30 } });
      const r = aggregate([a, heldAsset("B")]);
      close(r.average, 1000);
      assert(a.inputs.afterTax && r.assets.every(x => !x.r.inputs.afterTax), "Aucun mélange de fiscalités");
    });
    holdings("Les frais comptables du meublé sont maintenus", () => {
      const a = heldAsset("A", 0, { afterTax: true, fiscal: { regime: "lmnp", tmi: 30, accounting: 600, cfe: 240 } });
      const r = aggregate([a]);
      close(r.average, 450);
      close(r.flows[12], 430);
    });
    holdings("Aucune sélection invalide n’est consolidée partiellement", () => {
      for (const entries of [[], [heldAsset("A"), heldAsset("A")], [heldAsset("A", 24)],
        [heldAsset("B", -1)], [heldAsset("C", 1.2)], [heldAsset("A"), heldAsset("B", 0, { price: 0 })]]) {
        let refused = false;
        try { aggregate(entries); } catch { refused = true; }
        assert(refused, "Sélection ambiguë ou achat hors horizon");
      }
    });
    holdings("Pas d’hypothèse implicite pour un budget incomplet", () => {
      let refused = false;
      try { aggregate([heldAsset("A")], { cash: 5000, floor: 0 }); } catch { refused = true; }
      assert(refused, "Le solde mensuel manque");
    });
    const dvf = (label, fn) => test("Marché local V8.3", label, fn);
    const header = "id_mutation,date_mutation,nature_mutation,valeur_fonciere,code_commune,nombre_lots,type_local,surface_reelle_bati,nom_commune";
    const row = (id, price = 100000, type = "Appartement", area = 50, lots = 1, code = "33063") =>
      '2025-' + id + ',2025-01-01,Vente,' + price + ',' + code + ',' + lots + ',' + type + ',' + area + ',"X, Y"';
    const read = lines => {
      const file = LolaMarket.collector("33063", "A", 52);
      file.add(header);
      for (const line of lines) file.add(line);
      return file.finish();
    };
    dvf("Une mutation multilignes est exclue avant le tri", () => {
      const result = read([row(1), row(2), row(3, 110000), row(1, 100000, "Dépendance", 0),
        row(2, 100000, "Maison", 50, 0, "33100"), row(4), row(4)]);
      assert(result.count === 1 && result.stats === null, "Dépendance, doublon ou autre commune comptée");
    });
    dvf("Exclure lots multiples, autres biens, VEFA et surfaces dissemblables", () => {
      const r = read([row(1, 90000, "Appartement", 55, 2), row(2, 90000, "Maison"),
        row(3, 90000, "Appartement", 65), row(4, 0), row(5).replace("Vente", "Vente en l’état futur d’achèvement")]);
      assert(r.count === 0 && r.stats === null, "Vente non comparable retenue");
    });
    dvf("Médiane des prix unitaires, pas ratio des sommes", () => {
      const r = read(Array.from({length: 10}, (_, i) => row(i + 1, (i + 1) * 1000 * (50 + i), "Appartement", 50 + i)));
      assert(r.count === 10 && r.year === "2025", "Échantillon incorrect");
      close(r.stats[1], 3250);
      close(r.stats[2], 5500);
      close(r.stats[3], 7750);
    });
    dvf("Neuf ventes ne déclenchent aucune extrapolation", () => {
      assert(read(Array.from({length: 9}, (_, i) => row(i + 1))).stats === null, "Médiane affichée");
    });
    dvf("Fichiers incomplets, dates impossibles et années mélangées", () => {
      for (const invalid of [row(1).replace("2025-01-01","2025-02-30"), row(1).replaceAll("2025","2024"),
        "colonne manquante", row(1).slice(0,-1)]) {
        let rejected = false;
        try { read([row(2), invalid]); } catch { rejected = true; }
        assert(rejected, "Fichier douteux accepté");
      }
    });
    dvf("Saisie · médiane sous condition et absence de prix fictif", () => {
      const row = ["Commune test", "12345", 13, 0];
      const p = { surface: 52, price: 0 };
      const sales = { "12345A3": [10, 1000, 2000, 3000] };
      const view = () => LolaMarket.nearby(row, "A", p, { sales, rents: {} });
      assert(view().lines.length === 2 && view().lines[0][0].includes("10 ventes"), "Achat à zéro affiché");
      sales["12345A3"][0] = 9;
      assert(view().lines.length === 1, "Médiane sur un groupe trop petit");
      sales["12345A3"] = [20, 2500, 2000, 3000];
      assert(view().lines.length === 1, "Quartiles incohérents");
    });
    dvf("Saisie · le loyer de repli des appartements ne vaut pas pour une maison", () => {
      const row = ["Commune test", "12345", 13, 0];
      const p = { surface: 0, price: 200000 };
      assert(!LolaMarket.nearby(row, "M", p, null).lines.length, "Loyer non comparable");
      assert(LolaMarket.nearby(row, "A", p, null).lines.length === 1, "Loyer de repli absent");
    });
    dvf("Bornes des surfaces et code INSEE corse", () => {
      const id = LolaMarket.segment;
      assert(id("2A004","M",49.99) === "2A004M2" && id("2A004","M",50) === "2A004M3" &&
        id("2A004","M",65) === "2A004M4", "Tranches ambiguës");
    });
    check("Le repère de loyer n’accepte pas un tableau partiel", () => {
      let invalid = false;
      try { LolaTools.rentIndex({ fields: ["commune", "insee", "euros_m2_cc"], rows: [] }); }
      catch { invalid = true; }
      assert(invalid, "Carte incomplète acceptée");
    });
    check("V34 · Un champ par hypothèse dans les quatre volets",()=>{
      const fields=[...document.querySelectorAll("#settings-panel [data-field]")];
      assert(fields.length>=50 && new Set(fields.map(f=>f.dataset.field)).size===fields.length,"Saisie en double ou incomplète");
      for(const field of fields)assert(field.closest("#bay-fields .bay-row") && field.labels.length,field.id);
    });
    check("V34 · Budget et objectifs dans les volets",()=>{
      for(const [id,key] of [["salary","financing"],["initial_liquidity","financing"],["effort_target","resale"],["charges","rental"],["notary","acquisition"]])
        assert(document.getElementById("project-"+id)?.closest("#row-"+key),"Champ absent : "+id);
    });
    check("Projet · Les quatre rubriques restent dans l’ordre du dossier", () => {
      const ids = [...document.querySelectorAll("#bay-fields .bay-row")].map(row => row.id);
      assert(ids.join(",")==="row-acquisition,row-financing,row-rental,row-resale","Rubrique manquante ou déplacée");
      assert(!document.querySelector("#bay-trial [data-field]"),"Un essai pourrait écraser le brouillon");
    });
    check("V31 · Six questions et leurs annexes accessibles", () => {
      const keys = [...document.querySelectorAll("#dossier-nav [data-vue]")].map(b=>b.dataset.vue);
      assert(keys.join(",")==="funding,accounts,fiscal,performance,sale,risk","Navigation de lecture incomplète");
      for(const key of keys)assert(document.getElementById("analysis-"+key),"Rubrique absente");
    });
    check("V31 · Une seule ville et un seul type de bien", () => {
      for(const key of ["city","propertyType"])assert(document.querySelectorAll('#settings-panel [data-field="'+key+'"]').length===1,key);
    });
    check("V31 · Rendements intermédiaires réconciliés avec les reventes", () => {
      const p = {price:200000, rent:1100, equity:40000, works:8000, notary:7.5, years:20,
        rate:3.2, insurance:0.25, charges:60, tax:1200, pno:120, vacancy:0.5,
        rent_growth:1, growth:1.5, sale_fee:4, horizon:15, afterTax:true, fiscal:{regime:"micro",tmi:30}};
      const a=Finance.projection(p);
      for(const y of [1,5,10,15]){
        const end=a.annual[y-1], flows=[-a.equity,...a.cf.slice(0,y*12)];
        flows[y*12]+=end.terminal;
        const sale=Finance.projection({...p,horizon:y});
        close(Finance.irr(flows),sale.irr,1e-6);
        close(end.van,sale.van);
        close(end.gain,sale.gain);
      }
    });
    check("Projet · Le mois moyen concorde avec le solde de l’année", () => {
      const inputs = { price:200000, rent:1100, equity:40000, works:8000, notary:7.5, years:20,
        rate:3.2, insurance:0.25, charges:60, tax:1200, pno:120, vacancy:0.5,
        rent_growth:1, growth:1.5, sale_fee:4, horizon:15 };
      const a = Finance.projection(inputs);
      const m = Finance.periodStatement(inputs,a,"monthly");
      close(m.opex*12,2040);
      close(m.noi*12,1100*11.5-2040);
      close(m.cash,-187.29);
      const alt = Finance.projection({...inputs,equity:50000});
      close(alt.cf_month,-128.74);
      close(a.debt-alt.debt,10000);
      close(a.gain,122983.91);
      close(alt.gain,126649.84);
    });
    const sample18 = {price:100000, equity:100000, rent:500, horizon:1, sell:true};
    const micro18 = {...sample18, rent:1000, afterTax:true,
      fiscal:{regime:"micro", tmi:30, scope:"other", outside:3000}};
    check("V18 · Micro-foncier, autres loyers et plafond exact", () => {
      close(Finance.projection(micro18,{limit:1}).ledger.rows[0].base,8400);
    });
    check("V18 · Micro, dépassement du foyer en année 2", () => {
      let rejected = false;
      try { Finance.projection({...micro18,horizon:2,rent_growth:1},{limit:2}); }
      catch(e) { rejected = /autres loyers/i.test(e.message) && /2/.test(e.message); }
      assert(rejected,"Plafond du foyer ignoré");
    });
    check("V18 · Import incompatible, copie préservée", () => {
      const inputs = {...micro18, rent:1001};
      const next = LolaApp.prepareProject({inputs});
      assert(!next.inputs.afterTax && next.taxNotice && inputs.afterTax,"Import non protégé");
      close(next.inputs.fiscal.outside,3000);
    });
    check("V18 · Placement à 0 % et réconciliation du gain", () => {
      const a=Finance.projection(sample18), z=Villa.balance(a,120000,200,0);
      close(z.account,28400);
      close(z.wealth,128400);
      close(z.wealth-z.invested,a.gain);
    });
    check("V18 · Placement au taux annuel effectif et flux en fin de mois", () => {
      const a=Finance.projection({...sample18,rent:0});
      close(Villa.balance(a,120000,0,4).wealth,120800);
      close(Villa.balance({...a,cf:[...Array(11).fill(0),100]},120000,0,4).wealth,120900);
    });
    check("V18 · Besoin temporaire non financé", () => {
      const a=Finance.projection(sample18);
      assert(Villa.balance(a,99999,0,0).first===0,"Apport non couvert ignoré");
      const b=Villa.balance({...a,cf:[0,-2,...Array(10).fill(50)]},100001,0,0);
      assert(b.wealth===null && b.first===2,"Déficit masqué par des revenus futurs");
    });
    check("V18 · Même sens des écarts en duo et en matrice", () => {
      const b={...sample18,rent:600}, pair=LolaProjects.compare(sample18,b);
      close(pair.gap,1200);
      close(LolaProjects.compareMany([sample18,b]).columns[1].delta,1200);
      close(LolaProjects.keyRows(pair)[0].diff,1200);
    });
    check("V18 · Pas de classement entre vente et conservation", () => {
      const m=LolaProjects.compareMany([sample18,{...sample18,sell:false}]);
      const b=Villa.forecast(m,{initial:120000,monthly:200,rate:1});
      assert(!b.valid && !b.order.length,"Comparaison trompeuse");
    });
    check("V18 · Les revenus restent dans le dossier privé", () => {
      const d=Finance.analyze({...sample18,salary:5123.45});
      assert(!JSON.stringify(VillaDocs.catalog(d)).includes("5123.45"),"Revenu dans le dossier client");
      assert(JSON.stringify(VillaDocs.catalog(d,true)).includes("5123.45"),"Revenu privé absent");
    });
    check("V18 · Dossier, référence stable et versions indépendantes", () => {
      const dossier=Villa.nextRecord("A","Bien",[]);
      const b=Villa.nextRecord("A","Bien",[{dossier}]), c=Villa.nextRecord("B","Bien",[{dossier}]);
      assert(dossier.rev===1 && b.rev===2 && b.ref===dossier.ref && c.ref!==b.ref,"Version erronée");
    });
    const offer19={price:100000,rent:600,years:20,horizon:2,equity:25000,rate:0};
    check("V31 · Neuf analyses dans le même cadre",()=>{
      assert(document.querySelector("#page-analysis > #page-strategy") &&
        document.querySelectorAll("#topics button").length===9,"Navigation dissociée");
    });
    check("V20 · Même tracé mensuel sur la fiche et dans le simulateur",()=>{
      const d=Finance.analyze({...sample18,horizon:2});
      const plot=Trajectoire.curve(d.result);
      const points=plot.match(/points="([^"]+)"/)[1].split(" ");
      const exported=LolaProjects.sheetHTML(d).match(/class="ink-base" points="([^"]+)"/)[1].split(" ");
      const values=LolaStudio.seriesOf(d.result);
      const all=[0,...values,...LolaStudio.seriesOf(d.flat)];
      const lo=Math.min(...all),hi=Math.max(...all);
      assert(points.length===25 && exported.length===25,"Tracé incomplet");
      exported.forEach((pt,i)=>{
        const [x,y]=pt.split(",").map(Number);
        assert(Math.abs(x-(318+228*i/24))<.006 && Math.abs(y-(659-101*(values[i]-lo)/(hi-lo||1)))<.006,"Tracé incohérent");
      });
    });
    check("V20 · Trajectoire sur deux ans avec frais de sortie",()=>{
      const d=Finance.analyze({price:100000,rent:500,equity:100000,notary:0,
        rate:0,growth:0,rent_growth:0,years:10,sell:true,sale_fee:5,horizon:2});
      const tab=VillaDocs.catalog(d).find(x=>x.id==="path").tabs[0];
      assert(tab.rows.length===3,"Achat et deux anniversaires attendus");
      close(tab.rows[0][6],-5000);
      close(tab.rows[1][6],1000);
      close(tab.rows[2][5],12000);
      close(tab.rows[2][6],7000);
      close(tab.rows[2][7],7000);
    });
    check("V20 · Détention sans vente, sans soustraction des frais de cession",()=>{
      const d=Finance.analyze({price:100000,rent:500,equity:100000,notary:0,
        growth:0,rate:0,horizon:1,sale_fee:5,sell:false});
      const tab=VillaDocs.catalog(d).find(x=>x.id==="path").tabs[0];
      close(tab.rows[1][3],100000);
      close(tab.rows[1][6],6000);
      assert(LolaProjects.sheetHTML(d).includes("Gain sans revente"),"Conservation absente");
    });
    check("V20 · Vente improbable, absence de seuil et série finie",()=>{
      const d=Finance.analyze({...sample18,rent:0,sell:true,sale_fee:8,growth:-5});
      assert(!/NaN|Infinity/.test(Trajectoire.curve(d.result)) &&
        LolaProjects.sheetHTML(d).includes("non atteint sur"),"Seuil fictif");
    });
    check("V24 · Le comparateur appartient à la navigation principale",()=>{
      const tab=document.querySelector('#spaces [data-page="compare"]');
      assert(tab && !tab.hasAttribute("aria-haspopup"),"Onglet absent");
      assert(document.querySelector("#page-compare #multi-panel") && !document.querySelector("#library #multi-panel"),"Comparateur détaché");
    });
    check("V24 · Les quatre modèles utilisent les lignes du comparateur",()=>{
      const m=LolaProjects.compareMany([sample18,{...sample18,rent:1900}]);
      m.budget=Villa.forecast(m,{initial:120000,monthly:2000,rate:1});
      for (const name of ["Essentiel","Trésorerie","Rendement","Patrimoine"]) {
        const keys=Villa.presets[name], rows=Villa.metricRows(m,keys);
        assert(new Set(keys).size===keys.length && rows.every(r=>r.label && r.values.length===2),name);
      }
      const lines=Villa.metricRows(m,[4,0,24]);
      assert(lines[0]===m.rows[4] && lines[1]===m.rows[0] && lines[2].values[0]===m.budget.base[0].wealth,"Sélection incohérente");
    });
    check("V24 · Écart choisi en tête du comparateur",()=>{
      const m=LolaProjects.compareMany([sample18,{...sample18,rent:1900}]);
      m.budget=Villa.forecast(m,{initial:120000,monthly:2000,rate:1});
      m.lead=0;
      m.rows[0].values=[5800,5500];
      assert(Villa.metricHeadline(m)[1]===LolaApp.format.signed(-300),"Sens de l’écart");
      m.budget.valid=false;
      assert(Villa.metricHeadline(m)[1]==="Écart suspendu","Modes incompatibles");
    });
    check("V23 · Écart sur la référence affichée, indépendamment du classement",()=>{
      const m={budget:{valid:true,base:[10000,10500,12000].map(wealth=>({wealth,first:null}))}};
      assert(Villa.spread(m)===LolaApp.format.signed(500),"Écart hors paire");
      assert(Villa.spread(m,2)===LolaApp.format.signed(2000),"Écart hors sélection PDF");
    });
    check("V23 · Aucun écart sur des budgets incompatibles ou insuffisants",()=>{
      const m={budget:{valid:false,base:[{first:null,wealth:123},{first:0,wealth:null}]}};
      assert(Villa.spread(m)==="Écart suspendu","Modes incompatibles");
      m.budget.valid=true;
      assert(Villa.spread(m)==="Budget insuffisant","Déficit à l’achat");
    });
    check("V23 · Six lignes, effort positif uniquement en déficit",()=>{
      const m=LolaProjects.compareMany([sample18,{...sample18,rent:1900}]);
      m.budget=Villa.forecast(m,{initial:120000,monthly:2000,rate:1});
      m.rows[2].values=[-223.64,74.55];
      const e=Villa.essentials(m);
      assert(e.length===6 && e[3].values[0]===223.64 && e[3].values[1]===0,"Effort erroné");
      assert(m.rows[2].values[1]===74.55 && m.rows.length===24,"Détail altéré");
    });
    check("V20.2 · Le bilan sépare les quatre valeurs et leurs légendes",()=>{
      const buttons=[...document.querySelectorAll("#secondary-results>button")];
      assert(buttons.length===4 && buttons.every(b=>b.querySelector("strong") && b.querySelector("small")),
        "Le libellé et la note doivent accompagner leur valeur.");
    });
    check("V20.2 · Taux arrondi distinct de la valeur de calcul",()=>{
      const root=document.createElement("div");
      root.innerHTML='<span>4,14 %</span><input type="number" value="4.14">';
      Trajectoire.roundRates(root);
      assert(root.querySelector("abbr").title==="4,14 %" && !root.textContent.includes(","),
        "L’arrondi doit rester explicite");
      close(root.querySelector("input").valueAsNumber,4.14);
    });
    check("V20.2 · Fiche mensuelle arrondie sans toucher aux flux",()=>{
      const d=Finance.analyze({price:100000,rent:654.32,charges:15.10,equity:100000,notary:0});
      const report=LolaProjects.sheetHTML(d);
      assert(!/\d,\d+\s*€/.test(report),"Centimes visibles sur la fiche");
      close(d.result.cf_month,639.22);
    });
    check("V20.1 · Coût de l’achat, frais et financement",()=>{
      const d=Finance.analyze({price:210000,notary:7.5,works:8600,bank:1250,equity:48000});
      const rows=Trajectoire.readings(d,false).acquisition[2].filter(Boolean);
      assert(rows.length===5 && rows.at(-1).total,"Postes nuls ou total absent");
      close(rows.at(-1).amount,235600);
      close(rows.slice(0,-1).reduce((s,r)=>s+r.amount,0),235600);
      close(d.result.debt,187600);
    });
    check("V20.1 · Mois moyen sans emprunt, travaux et impôts absents",()=>{
      const d=Finance.analyze({price:100000,rent:600,charges:50,equity:100000,notary:0});
      const rows=Trajectoire.readings(d,false).operating[2].filter(Boolean);
      assert(rows.length===3,"Décomposition inattendue");
      close(rows[2].amount,550);
    });
    check("V20.1 · Horizon, excédents et déficits réconciliés",()=>{
      const d=Finance.analyze({price:100000,rent:500,equity:100000,notary:0,capex_events:[[2,10000]],
        growth:0,rent_growth:0,years:10,sell:true,sale_fee:5,horizon:2});
      const rows=Trajectoire.readings(d,false).wealth[2].filter(Boolean);
      close(rows.slice(0,-1).reduce((s,r)=>s+r.amount,0),-3000);
      close(rows.at(-1).amount,-3000);
    });
    check("V20.1 · Le budget inconnu reste à compléter",()=>{
      const d=Finance.analyze({price:100000,equity:100000,notary:0,salary:2800,living:900,rent:500,housing_rent:600});
      const empty=Trajectoire.readings(d,false).personal[2].filter(Boolean);
      assert(!empty.length,"Épargne inventée");
      const rows=Trajectoire.readings(d,true).personal[2];
      close(rows[0].amount+rows[1].amount,rows[2].amount);
    });

    check("V20 · Une seule réponse visible et un seul repère de navigation",()=>{
      assert(document.querySelectorAll("#summary-navigation [aria-current]").length===1 &&
        document.querySelectorAll("#cap-questions > section:not([hidden])").length===1,"Ouverture multiple");
    });
    check("V19 · Offre à valeur initiale constante",()=>{
      const v=VillaMeeting.trial(offer19,{price:90000});
      close(v.market,100000);
      close(v.debt,65000);
      close(offer19.price,100000);
      assert(!Object.hasOwn(offer19,"market_value"),"Original modifié");
    });
    check("V19 · Apport plafonné lorsque le prix baisse",()=>{
      const v=VillaMeeting.trial({...offer19,equity:100000},{price:80000});
      close(v.equity,80000);
      close(v.debt,0);
    });
    check("V19 · Moyenne arrêtée à la revente malgré 20 ans de prêt",()=>{
      const a=Finance.projection({...offer19,rent_growth:10});
      const z=Arbitrages.flow(a);
      close(z.rev,630);close(z.net,317.5);
      close(Arbitrages.flow(a,2).net,347.5);
    });
    check("V19 · Mensualité décomposée, travaux et impôt",()=>{
      const d=Finance.projection({...offer19,rate:3,insurance:.26,exceptional:1100,
        afterTax:true,fiscal:{regime:"micro",tmi:11}});
      const z=Arbitrages.flow(d,1);
      close(z.principal+z.interest+z.insurance,z.loan);
      close(z.rev-z.operating-z.extra-z.loan-z.tax,d.cf_month);
    });
    check("V19 · Absence de loyers et de charges",()=>{
      const z=Arbitrages.flow(Finance.projection({...sample18,rent:0}));
      close(z.share,0);close(z.net,0);
    });
    const asset19=(equity,exit,cf=Array(12).fill(0))=>({inputs:{horizon:1},equity,exit,cf});
    const pool19={initial:50000,monthly:200,rate:3};
    check("V19 · Égalité à 3 % net",()=>{
      const s=Arbitrages.sensitivity(asset19(0,0),asset19(10000,10300),pool19);
      close(s.roots[0],3);
      close(s.points[0],300);close(s.points[100],-200);
    });
    check("V19 · Pas de taux unique sur deux flux identiques",()=>{
      const v=asset19(16000,22000);
      const s=Arbitrages.sensitivity(v,v,pool19);
      assert(s.equal&&s.roots.length===0,"Taux artificiel");
    });
    check("V19 · Aucun croisement entre 0 et 5 %",()=>{
      const s=Arbitrages.sensitivity(asset19(0,0),asset19(10000,11000),pool19);
      assert(!s.roots.length&&!s.equal,"Croisement artificiel");
    });
    check("V19 · Plusieurs points de bascule",()=>{
      // Écart final = 10000 (x − 1,001)(x − 1,003), x facteur mensuel.
      const cf=Array(12).fill(0);
      cf[9]=10000;cf[10]=-20040;cf[11]=10040.03;
      const s=Arbitrages.sensitivity(asset19(0,0),asset19(0,0,cf),pool19);
      assert(s.roots.length===2,"Une racine manque");
      close(s.roots[0],100*(1.001**12-1));
      close(s.roots[1],100*(1.003**12-1));
    });
    check("V19 · Exclure les budgets non finançables",()=>{
      const s=Arbitrages.sensitivity(asset19(0,0),asset19(10000,10300),{...pool19,initial:5000});
      assert(s.blocked&&!s.roots.length,"Classement non financé");
    });
    check("V19 · Comparatif sans consentement au partage du budget",()=>{
      const m=LolaProjects.compareMany([sample18,{...sample18,rent:620}]);
      m.options={...pool19,initial:127456};
      m.budget=Villa.forecast(m,m.options);
      m.sensitivities=Arbitrages.analyze(m);
      const html=VillaReport.overview(m);
      assert(!/127.456|Patrimoine final à budget égal/.test(html)&&!Arbitrages.sheets(m).length,"Divulgation");
      m.includeBudget=true;
      assert(Arbitrages.sheets(m)[0].rows.length===101&&VillaReport.overview(m).includes("Patrimoine final à budget égal"),"Étude absente");
    });
    check("V19 · Pas de placement comparé entre horizons différents",()=>{
      let thrown=false;
      try{Arbitrages.sensitivity(asset19(0,0),{...asset19(0,0),inputs:{horizon:2}},pool19);}
      catch{thrown=true;}
      assert(thrown,"Durées incompatibles");
    });

    const fixture17 = {price:180000,equity:188000,works:8000,charges:100,
      rent:1200,rent_growth:5,horizon:3,afterTax:true,
      fiscal:{regime:"micro",tmi:30,switchReal:true,eligibleWorks:8000,scope:"new"}};
    check("V17 · Dépassement en année 2, aucune déduction rétroactive", () => {
      const a = Finance.projection(fixture17);
      const rows = a.ledger.rows;
      close(rows[0].base,10080);
      close(rows[1].base,13900);
      close(rows[2].base,14656);
      close(rows[1].total,6560.80);
      const x = FiscalDecision.milestones(a).find(e=>e.kind==="regime");
      assert(x?.year===2 && rows[2].appliedRegime==="real","Transition incorrecte");
    });
    check("V17 · Dépassement immédiat ou transition non demandée", () => {
      for (const [pricePerMonth, opt, year] of [[1251,true,1],[1200,false,2]]) {
        const c = FiscalDecision.compare({...fixture17,rent:pricePerMonth},{...fixture17.fiscal,switchReal:opt});
        assert(c.outcomes[0].error?.includes("Année "+year) && !c.preferred,"Micro incohérent");
      }
    });
    check("V17 · Autres loyers du foyer et plafond inclusif", () => {
      const p = {...fixture17,rent_growth:0};
      for (const outside of [600,601]) {
        const c = FiscalDecision.compare(p,{...p.fiscal,scope:"other",outside});
        assert(!c.preferred && c.good.length===(outside===600?2:1),"Seuil ou conseil injustifié");
      }
    });
    check("V17 · Comparer sans modifier le dossier ni le foyer", () => {
      const p = Finance.normalize(fixture17), before = JSON.stringify(p);
      const c = FiscalDecision.compare(p,p.fiscal);
      assert(c.good.length===2 && before===JSON.stringify(p),"Mutation ou simulation manquante");
      close(c.good[1].result.ledger.rows[0].base,5180);
      close(c.spread,c.good[0].result.taxTotal-c.good[1].result.taxTotal);
    });
    check("V17 · Provisions récupérées et honoraires par régime", () => {
      const q = {regime:"bic",tmi:30,provisions:100,feesByRegime:{bic:120,lmnp:600}};
      const c = FiscalDecision.compare(fixture17,q);
      close(c.good[0].result.ledger.rows[0].base,7800);
      close(c.good[0].result.inputs.fiscal.accounting,120);
      close(c.good[1].result.inputs.fiscal.accounting,600);
      const same = FiscalDecision.compare(fixture17,{...q,accounting:120},true);
      close(same.good[1].result.inputs.fiscal.accounting,120);
    });
    check("V17 · Priorité à une provision personnalisée, y compris zéro", () => {
      const p = {rentProvision:100,fiscal:{regime:"bic",provisions:0}};
      assert(FiscalDecision.needsProvisionReview(p),"Ancienne provision à revoir");
      close(FiscalDecision.provision(p).value,100);
      p.fiscal.manualProvision=true;
      close(FiscalDecision.provision(p).value,0);
      assert(!FiscalDecision.needsProvisionReview(p),"Montant validé remplacé");
    });
    check("V17 · Essai meublé isolé du projet nu", () => {
      const draft = {rent:1100,charges:50,vacancy:1,furniture:5000,provisions:100,lmnp:600};
      const c = FiscalDecision.lab(fixture17,fixture17.fiscal,draft,true);
      close(c.good[0].result.ledger.rows[0].base,6600);
      close(c.good[0].result.debt,5000);
      close(fixture17.rent,1200);
    });
    check("V16 · Émolument HT de vente au barème", () => {
      close(Notaire.saleFee(200000),1995.25);
      close(Notaire.saleFee(6500),251.55);
      close(Notaire.saleFee(60000),876.65);
    });
    check("V16 · Droits de mutation et frais complets", () => {
      const t = Notaire.estimate(200000,{mode:"4.5",costs:1000});
      close(t.rights,11613.30);
      close(t.total,15207.60);
      close(Notaire.estimate(200000,{mode:"5"}).rights,12637);
      close(Notaire.estimate(200000,{mode:"reduced",base:150000}).rights,1072.47);
    });
    check("V16 · Pas de total sans assiette ou formalités", () => {
      assert(!Notaire.estimate(200000,{mode:"reduced"}),"Assiette manquante");
      assert(Notaire.estimate(200000,{mode:"5"}).total === null,"Débours manquants");
    });
    check("V16 · Référence DVF avec effectif suffisant et quartiles ordonnés", () => {
      assert(!LolaMarket.validSales([9,1000,1200,1500]),"Trop peu de ventes");
      assert(!LolaMarket.validSales([12,1000,1700,1500]),"Médiane hors intervalle");
      assert(LolaMarket.validSales([10,1000,1200,1500]),"Échantillon exploitable");
    });
    check("V15 · Chaque question commande son propre volet", () => {
      const buttons = [...document.querySelectorAll(".question button")];
      assert(buttons.length === 4 && buttons.every(b =>
        document.getElementById(b.getAttribute("aria-controls"))?.hidden ===
        (b.getAttribute("aria-expanded") !== "true")), "Volet incohérent");
    });
    check("V15 · Comparaison sans écraser les projets et sans copier le régime", () => {
      const projects = [
        {price:210000, rent:890, salary:3600, growth:2, sell:true},
        {price:220000, rent:950, salary:2400, growth:1, sell:false, fiscal:{regime:"real"}}
      ];
      const before = JSON.stringify(projects);
      const aligned = LolaProjects.alignInputs(projects);
      assert(aligned[1].salary === 3600 && aligned[1].growth === 2 && aligned[1].sell &&
        aligned[1].price === 220000 && aligned[1].rent === 950 && aligned[1].fiscal.regime === "real" &&
        JSON.stringify(projects) === before, "Altération de la simulation");
    });
    check("V15 · Les huit analyses et la fiscalité restent accessibles par famille", () => {
      const groups = [...document.querySelectorAll("#topics .analysis-group")];
      const keys = groups.flatMap(group => [...group.querySelectorAll("button")].map(b => b.dataset.analysis));
      assert(groups.length === 4 && new Set(keys).size === 9 && keys.includes("fiscal"), "Analyse manquante");
    });
    check("Quatre espaces et quatre questions de synthèse", () => {
      assert(document.querySelectorAll("#spaces [data-page]").length === 4, "Navigation incomplète.");
      for (const section of ["acquisition", "operating", "wealth", "personal"])
        assert(
          document.querySelector("#section-" + section + " h2.question button[aria-controls]"),
          "Section absente : " + section,
        );
    });
    test("Navigation V6.5", "Liens directs vers les hypothèses du projet", () => {
      for (const button of document.querySelectorAll("[data-edit]")) {
        const key = button.dataset.edit;
        assert(
          document.getElementById("project-" + key)?.dataset.field === key,
          "Champ introuvable : " + key,
        );
      }
    });
    test("Navigation V6.5", "Aller-retour pour chacune des quatre questions", () => {
      const links = [...document.querySelectorAll("#summary-navigation [data-scroll^='section-']")];
      assert(links.length === 4, "Le sommaire doit donner accès aux quatre questions.");
      for (const link of links) {
        const id = link.dataset.scroll,
          root = document.getElementById(id);
        assert(
          root?.querySelector("[data-contents]")?.dataset.contents === id &&
            root.querySelector("[data-edit]"),
          "Raccourci absent : " + id,
        );
      }
    });
    test("Navigation V6.5", "Aucun zéro signé après arrondi à l’euro", () => {
      const { money, signed } = window.LolaApp.format;
      for (const amount of [-0.49, -1e-9, 0, 0.49])
        assert(signed(amount) === money(0), "Signe trompeur après arrondi.");
      assert(
        signed(-0.5) === money(-1) && signed(0.5) === "+" + money(1),
        "Arrondi des demi-euros incorrect.",
      );
    });
    check("V34 · Éditeur intégré à Analyse",()=>{
      assert(document.querySelector("#page-analysis section#tax-dialog #tax-form"),"Éditeur absent");
      assert(!document.querySelector("#vue-bilan .vc-modes"),"Sélecteur en double");
    });
    const project = {
      price: 210000,
      notary: 7.5,
      works: 8600,
      bank: 1250,
      equity: 48000,
      rent: 1120,
      rate: 3.2,
      years: 20,
      horizon: 15,
    };
    check("Financement et rendement sur coût hors banque", () => {
      const a = Finance.projection(project);
      close(a.debt, 187600);
      close(a.gross_yield, (13440 / 234350) * 100, 1e-8);
    });
    check("IR du salaire une seule fois, avec et sans fiscalité du bien", () => {
      for (const afterTax of [false, true]) {
        const d = Finance.analyze({
          ...project,
          salary: 3650,
          afterTax,
          fiscal: { regime: "micro", household: { wage: 46000 } },
        });
        // Une part, 41 400 € après frais ; tranches de 11 % et de 30 %.
        close(d.personal.tax_income, 5524 / 12);
        close(d.personal.savings_after, 3650 - 5524 / 12 + d.result.cf_month);
      }
    });
    check("Seuil absent en cas de perte permanente", () => {
      const a = Finance.projection({
        price: 100000,
        equity: 100000,
        notary: 8,
        rent: 0,
        growth: 0,
        rate: 0,
        horizon: 1,
      });
      assert(a.be === null && a.gain < 0, "Un gain ou un seuil fictif est annoncé.");
    });
  }

  function testIntegration(state) {
    test(
      "Intégration",

      "Module graphique disponible",

      () => {
        assert(
          typeof window.LolaCharts?.render === "function",

          "Le fichier charts.js n'est pas chargé.",
        );
      },
    );

    test(
      "Intégration",

      "État de simulation accessible",

      () => {
        if (!state) {
          skip("L'état de l'application n'est pas exposé.");
        }

        assert(
          !!state.inputs,

          "Les hypothèses sont indisponibles.",
        );
      },
    );

    test(
      "Intégration",

      "Résultats financiers accessibles",

      () => {
        if (!state?.result?.result) {
          skip("Aucune projection financière accessible.");
        }

        assert(
          typeof state.result.result === "object",

          "Format de projection invalide.",
        );
      },
    );
  }

  /* =====================================================
       11 — RAPPORT DE VALIDATION
       ===================================================== */

  function report() {
    const passed = results.filter((item) => item.status === "OK").length;

    const failed = results.filter((item) => item.status === "ERREUR").length;

    const skipped = results.filter((item) => item.status === "NON TESTÉ").length;

    return {
      version: VERSION,

      date: new Date().toISOString(),

      total: results.length,

      passed,

      failed,

      skipped,

      success: failed === 0 && skipped === 0,

      results: results.map((item) => ({ ...item })),
    };
  }

  function printReport() {
    const summary = report();

    console.group("LOLA — Rapport de validation financière");

    console.table(summary.results);

    console.log(
      `${summary.passed} réussis — ` + `${summary.failed} erreurs — ` + `${summary.skipped} non testés`,
    );

    if (summary.failed > 0) {
      console.error("Des incohérences doivent être examinées.");
    } else if (summary.skipped > 0) {
      console.warn("Validation partielle : certains contrôles n'ont pas pu être exécutés.");
    } else {
      console.info("Tous les contrôles exécutés ont réussi.");
    }

    console.groupEnd();

    return summary;
  }

  /* =====================================================
       12 — EXÉCUTION DES TESTS
       ===================================================== */

  function testFiscalReading() {
    const sample = { price: 120000, equity: 120000, horizon: 2, rent: 1000, sell: true,
      afterTax: true, fiscal: { regime: "micro", tmi: 30 } };
    // Vérification indépendante de la reconstitution des montants avant impôt.
    function compare(changes) {
      const p = { ...sample, ...changes };
      const ref = Finance.projection({ ...p, afterTax: false });
      const after = Finance.projection(p);
      const t = LolaApp.taxReading(after);
      close(t.beforeMonth, ref.cf_month);
      close(t.afterMonth, after.cf_month);
      close(t.beforeGain, ref.gain);
      close(t.afterGain, after.gain);
      close(t.gainChange, after.gain - ref.gain);
      close(t.rentChange + (t.saleChange ?? 0), t.gainChange);
      return t;
    }
    test("Lecture fiscale", "Aucun résultat simulé sans activation ou sans prix", () => {
      assert(LolaApp.taxReading(Finance.projection({ ...sample, afterTax: false })) === null, "Fiscalité inactive");
      assert(LolaApp.taxReading({ inputs: { afterTax: true, price: 0 } }) === null, "Bien absent");
    });
    test("Lecture fiscale", "Micro-foncier, moyenne de la première année et cumul", () => {
      const t = compare({});
      close(t.monthlyChange, -1000 * .7 * .472);
      close(t.rentChange, -24000 * .7 * .472);
      close(t.saleChange, 0);
    });
    test("Lecture fiscale", "Déficit imputé, économie signée et bien conservé", () => {
      const t = compare({ sell: false, rent: 0, works: 9000,
        fiscal: { regime: "real", tmi: 30, globalIncome: 40000, eligibleWorks: 9000 } });
      assert(t.monthlyChange > 0 && t.rentChange > 0, "Économie fiscale inversée");
      assert(t.saleChange === null, "Vente fictive");
    });
    test("Lecture fiscale", "LMNP, charges maintenues et cession imposable", () => {
      const t = compare({ horizon: 4, growth: 10,
        fiscal: { regime: "lmnp", tmi: 30, accounting: 420, cfe: 250 } });
      assert(t.saleChange < 0, "Impôt de cession absent");
    });
  }

  function testPeriods() {
    const d = Finance.analyze({
      price: 120000, equity: 120000, horizon: 2, rent: 1000, rent_growth: 10,
      charges: 100, capex_events: [[2, 2400], [3, 9000]],
    });
    const read = (period, year) => LolaApp.cashStatement(d.inputs, d.result, period, year);
    test("Flux par période", "Loyer révisé et travaux de deuxième année", () => {
      close(read("monthly", 1).cash, 900);
      close(read("monthly", 2).cash, 800);
      close(read("annual", 2).rent, 13200);
      close(read("annual", 2).capex, 2400);
      close(read("annual", 2).cash, 9600);
    });
    test("Flux par période", "Moyennes et cumul hors travaux après la vente", () => {
      close(read("monthly", 0).cash, 850);
      close(read("annual", 0).cash, 10200);
      close(read("cumulative", 0).cash, 20400);
      close(read("monthly", 0).expenses.reduce((sum, [, v]) => sum + v, 0), 100);
    });
    test("Flux par période", "Fin de crédit et fiscalité sur des années différentes", () => {
      const t = Finance.analyze({ price: 120000, rate: 0, years: 10, rent: 1000,
        afterTax: true, fiscal: { regime: "micro", tmi: 30 }, horizon: 12 });
      const y = n => LolaApp.cashStatement(t.inputs, t.result, "annual", n);
      close(y(10).principal, 12000);
      close(y(11).principal, 0);
      close(y(11).incomeTax, 12000 * .7 * .472);
      close(y(11).cash - y(10).cash, 12000);
    });
    test("Fiche A4", "Crédit soldé en cours de projection, moyennes et cumul après impôt", () => {
      const t = Finance.analyze({ price: 120000, rate: 0, years: 10, rent: 1000,
        afterTax: true, fiscal: { regime: "micro", tmi: 30 }, horizon: 12 });
      const lines = Encre.cashRows(t.result);
      const net = lines.at(-1), tax = 1000 * .7 * .472;
      close(net.first, -tax);
      close(net.full, 24000 - 144 * tax);
      close(net.mean, net.full / 144);
      close(lines.find(x => x.label === "Total crédit et assurance").full, -120000);
    });
    test("Fiche A4", "Travaux en deuxième année hors moyenne de première année", () => {
      const t = Finance.analyze({ price: 100000, equity: 100000, rent: 500,
        horizon: 2, exceptional: 2400, exceptional_year: 2 });
      const net = Encre.cashRows(t.result).at(-1);
      close(net.first, 500);
      close(net.mean, 400);
      close(net.full, 9600);
    });
    test("Fiche A4", "Postes vides masqués, travaux futurs conservés", () => {
      const html = LolaProjects.sheetHTML(d);
      assert(!html.includes("Assurance emprunteur") && !html.includes("Frais bancaires"), "Poste nul imprimé");
      assert(html.includes("Travaux exceptionnels") && html.includes("Sans emprunt"), "Poste actif absent");
      assert(!/,00\s*€/.test(html), "Décimales superflues");
      assert(/12,50/.test(LolaProjects.precise(12.5)), "Centimes perdus");
    });
  }

  // La courbe va du mois d’achat à l’horizon choisi.
  function testStudio() {
    if (!window.LolaStudio) return;
    for (const sell of [true, false]) {
      test("Projection interactive", sell ? "Cession nette de frais" : "Conservation hors frais de vente", () => {
        const a = Finance.projection({
          price: 100000, equity: 100000, rent: 500, years: 10, horizon: 2,
          sale_fee: 5, sell, growth: 0, notary: 0, rate: 0
        });
        const points = LolaStudio.seriesOf(a);
        assert(points.length === 25, "Achat ou dernière mensualité absente");
        close(points[0], sell ? -5000 : 0);
        close(points[12], sell ? 1000 : 6000);
        close(points[24], sell ? 7000 : 12000);
        close(points[24], a.gain);
      });
    }
    test("Projection interactive", "Travaux à la fin de la première année sans loyer", () => {
      const a = Finance.projection({ price: 100000, equity: 100000, rent: 0, horizon: 1,
        sale_fee: 0, sell: true, growth: 0, notary: 0, capex_events: [[1, 1500]] });
      const points = LolaStudio.seriesOf(a);
      close(points[11], 0);
      close(points[12], -1500);
      close(points[12], a.gain);
    });
  }

  function run(state = window.LolaApp?.state) {
    results = [];

    testReferenceCalculations();
    v6Tests();

    testStorage();

    testIntegration(state);
    testRefonte();
    testScenarios();
    testLibrary();
    testIntegratedProjects();
    testSimplification();
    testStudio();
    testPeriods();
    testFiscalReading();
    test("Reprise", "Échéancier synchronisé après modification de prix puis de durée", () => {
      const host = document.createElement("section");
      const base = { price: 120000, years: 5, horizon: 2 };
      LolaCredit.render(Finance.analyze(base), host);
      host.querySelector("#credit-step").value = "1";
      host.querySelector("#credit-scope").value = "held";
      LolaCredit.render(Finance.analyze({ ...base, price: 144000 }), host);
      close(host.querySelectorAll("tbody tr").length, 24);
      assert(host.querySelector("#credit-caption").textContent.includes("24 mois sur 60"), "Horizon incorrect");
      LolaCredit.render(Finance.analyze({ ...base, horizon: 7 }), host);
      close(host.querySelectorAll("tbody tr").length, 60);
      assert(host.querySelector("#credit-scope").value === "all", "Durée devenue impossible");
    });
    test("Reprise", "Scénario d’impayé préservé et dates devenues impossibles signalées", () => {
      const box = document.createElement("section");
      const base = { price: 120000, years: 5, horizon: 2, rent: 800 };
      LolaResistance.render(Finance.analyze(base), box);
      const fields = box.querySelector("form").elements;
      fields.start.value = "10";
      fields.months.value = "6";
      fields.delay.value = "3";
      LolaResistance.render(Finance.analyze({ ...base, rent: 900 }), box);
      assert(box.querySelector('[role="status"]').textContent.includes("mois 18"), "Règlement perdu");
      LolaResistance.render(Finance.analyze({ ...base, horizon: 1 }), box);
      assert(box.querySelector('[role="status"]').textContent.includes("Vérifiez"), "Dépassement ignoré");
    });
    test("Impayés", "Revenu nul confirmé et liquidités connues", () => {
      const d = Finance.analyze({ price: 100000, equity: 100000, horizon: 1, living: 500,
        initial_liquidity: 101200, salary: 0, confirmedZeros: ["salary"] });
      const t = LolaResistance.simulate(d, 1, 1, 0);
      assert(t.known && t.first === 3, "Réserve du foyer ignorée");
      close(t.minimum, -4800);
    });
    test("Comparaison multiple", "Référence, sens des écarts, durée et non-mutation", () => {
      const base = { price: 100000, equity: 100000, rent: 500, horizon: 10, sell: true };
      const inputs = [base, { ...base, horizon: 5, rent: 600 }, { ...base, sell: false },
        { ...base, afterTax: true, fiscal: { regime: "micro", tmi: 11 } }];
      const original = JSON.stringify(inputs);
      const m = LolaProjects.compareMany(inputs);
      close(m.columns[1].delta, 12000);
      assert(m.columns[1].durationChanged && m.columns[1].d.inputs.horizon === 10, "Horizon incohérent");
      assert(m.columns[2].delta === null && m.columns[3].delta === null, "Écart trompeur");
      assert(JSON.stringify(inputs) === original, "Modification d’un projet");
    });
    test("Comparaison multiple", "Foyers différents et seuil non atteint", () => {
      const base = { price: 100000, rent: 0, horizon: 1, notary: 7, afterTax: true };
      const m = LolaProjects.compareMany([11,30].map(tmi => ({ ...base, fiscal: { regime: "micro", tmi } })));
      assert(m.columns[1].delta === null, "Tranches non comparables");
      assert(m.rows[6].cells.every(v => v === "Non atteint"), "Seuil fictif");
    });
    test("Impayés", "Retard et perte, sans double comptage des mois vacants", () => {
      const d = { inputs: { horizon: 1, salary: 2000, initial_liquidity: 1500 },
        result: { rent_series: [0, ...Array(11).fill(1000)], cf: Array(12).fill(0) },
        personal: { available_liquidity: 1500, savings_before: 0 } };
      const t = LolaResistance.simulate(d, 1, 3, 1);
      close(t.blocked, 2000);
      close(t.minimum, -500);
      close(t.first, 3);
      close(t.recovery, 4);
      d.result.cf[6] = -1400;
      close(LolaResistance.simulate(d, 2, 1, 1).minimum, 100);
      close(LolaResistance.simulate(d, 2, 1, 0).minimum, -900);
    });
    test("Impayés", "Sortie avant recouvrement et budget absent", () => {
      const d = Finance.analyze({ price: 100000, equity: 100000, rent: 1000, horizon: 1 });
      const t = LolaResistance.simulate(d, 1, 12, 1);
      assert(!t.known && t.recovery > t.n, "Budget ou délai incorrect");
      close(t.blocked, 12000);
      close(t.minimum, 0);
    });
    test("Crédit", "Annuités sans intérêts et remboursement intégral", () => {
      const d = Finance.analyze({ price: 120000, years: 10, horizon: 15, rate: 0 });
      const [annual, monthly] = LolaCredit.schedule(d, true);
      close(annual.rows[0][2], 12000);
      close(monthly.rows[0][5], 1000);
      close(monthly.totals[6], 0);
      assert(monthly.rows.length === 120, "Mensualités fictives après extinction");
    });
    test("Crédit", "Sortie anticipée et assurance dégressive", () => {
      const d = Finance.analyze({ price: 120000, years: 20, horizon: 10, rate: 3, insurance: .3, insurance_on_balance: true });
      const [annual, monthly] = LolaCredit.schedule(d, true);
      close(annual.totals[6], d.result.remaining);
      close(annual.totals[2] + annual.totals[6], 120000);
      close(monthly.rows[0][4], 30);
      assert(monthly.rows[1][4] < 30, "Assurance constante inattendue");
      close(annual.totals[5], Finance.sum(d.result.service_series.slice(0, 120)));
    });

    const p = state?.inputs;

    const a = state?.result?.result;

    if (p && a && p.price > 0 && Number.isInteger(p.horizon) && p.horizon > 0) {
      testFinancing(p, a);

      testCashflow(p, a);

      testWealth(p, a);

      testAlternative(
        p,

        a,

        state.result.alternative,
      );
    } else {
      test(
        "Simulation",

        "Validation du projet immobilier",

        () => skip("Renseigner un projet immobilier avant de lancer les contrôles financiers."),
      );
    }

    testStrategies(state?.strategyResult);

    return printReport();
  }

  /* =====================================================
       13 — INTERFACE DE DIAGNOSTIC
       ===================================================== */

  function showReport() {
    const summary = run();

    const previous = document.getElementById("lola-test-report");

    if (previous) previous.remove();

    const dialog = document.createElement("dialog");

    dialog.id = "lola-test-report";

    dialog.style.cssText = `

            width: min(850px, 92vw);

            max-height: 85vh;

            padding: 26px;

            border: 1px solid #D8DFDB;

            border-radius: 12px;

            background: #FFFFFF;

            color: #24372F;

            font-family: system-ui, sans-serif;

            overflow: auto;

            box-shadow: 0 20px 80px rgba(0,0,0,.15);

        `;

    const title = document.createElement("h2");

    title.textContent = "Validation financière — LOLA";

    dialog.appendChild(title);

    const description = document.createElement("p");

    description.textContent =
      `${summary.passed} réussis · ` + `${summary.failed} erreurs · ` + `${summary.skipped} non testés`;

    dialog.appendChild(description);

    const notice = document.createElement("p");

    notice.style.fontSize = "13px";

    notice.textContent =
      "Ces contrôles vérifient les identités financières et les résultats accessibles. Ils ne remplacent pas un audit complet du moteur.";

    dialog.appendChild(notice);

    for (const item of summary.results) {
      const row = document.createElement("div");

      row.style.cssText = `

                padding: 12px 0;

                border-bottom: 1px solid #E5E9E7;

                font-size: 13px;

            `;

      const status = document.createElement("strong");

      status.style.color =
        item.status === "OK" ? "#397565" : item.status === "ERREUR" ? "#A65353" : "#88764F";

      status.textContent = item.status + " — ";

      row.appendChild(status);

      row.appendChild(document.createTextNode(item.test));

      if (item.detail) {
        const detail = document.createElement("p");

        detail.style.cssText = "margin:6px 0 0;color:#68756E;";

        detail.textContent = item.detail;

        row.appendChild(detail);
      }

      dialog.appendChild(row);
    }

    const closeButton = document.createElement("button");

    closeButton.textContent = "Fermer le rapport";

    closeButton.style.cssText = `

            margin-top: 22px;

            padding: 12px 20px;

            border: 0;

            border-radius: 6px;

            background: #244B3D;

            color: white;

            cursor: pointer;

        `;

    closeButton.addEventListener(
      "click",

      () => dialog.close(),
    );

    dialog.appendChild(closeButton);

    dialog.addEventListener(
      "close",

      () => dialog.remove(),
    );

    document.body.appendChild(dialog);

    dialog.showModal();

    return summary;
  }

  /* =====================================================
       14 — INTERFACE PUBLIQUE
       ===================================================== */

  window.LolaTests = {
    version: VERSION,

    run,

    report,

    showReport,

    reference: {
      payment: referencePayment,

      loan: referenceLoan,

      npv: referenceNPV,

      futureValue: referenceFutureValue,
    },
  };

  // Aucun test automatique pendant une simulation normale.
  // Le diagnostic peut être activé avec ?tests=1.

  function initialize() {
    const params = new URLSearchParams(window.location.search);

    if (params.get("tests") === "1") {
      const button = document.createElement("button");

      button.textContent = "Vérifier les calculs";

      button.style.cssText = `

                position: fixed;

                bottom: 18px;

                right: 18px;

                z-index: 9999;

                padding: 12px 18px;

                background: #244B3D;

                color: white;

                border: 0;

                border-radius: 7px;

                box-shadow: 0 4px 18px rgba(0,0,0,.15);

                cursor: pointer;

            `;

      button.addEventListener(
        "click",

        showReport,
      );

      document.body.appendChild(button);
    }
  }

  if (document.readyState === "loading") {
    document.addEventListener(
      "DOMContentLoaded",

      initialize,

      { once: true },
    );
  } else {
    initialize();
  }
})();
