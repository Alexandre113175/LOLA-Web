/* =========================================================
   LOLA — IMMOBILIER & PATRIMOINE
   Contrôles financiers et tests de cohérence
   Web V8.0.0
   ========================================================= */

(function () {
  "use strict";

  const VERSION = "8.0.0";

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
      assert(d.gap > 0 && d.notes.some(n => n.includes("s’inverse")), "Inversion non signalée");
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
    check("Écart A − B à horizon commun et sans modification", () => {
      const pair = LolaProjects.compare(sample, { ...sample, rent: 400, horizon: 10 });
      close(pair.gap, 3600);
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
    const check = (title, fn) => test("Intégration V8.0.0", title, fn);
    const sample = { inputs: { price: 210000.55, rent: 912.32, vacancy: 0.25, capex_events: [[2, 912.65]] } };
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
    check("Le repère de loyer n’accepte pas un tableau partiel", () => {
      let invalid = false;
      try { LolaTools.rentIndex({ fields: ["commune", "insee", "euros_m2_cc"], rows: [] }); }
      catch { invalid = true; }
      assert(invalid, "Carte incomplète acceptée");
    });
    check("Six essentiels synchronisés et une seule clé par hypothèse", () => {
      const fields = [...document.querySelectorAll("#settings-panel [data-field]")].map(
        (e) => e.dataset.field,
      );
      assert(fields.length === new Set(fields).size + 6, "Nombre de vues inattendu.");
      for (const key of ["price", "rent", "equity", "works", "years", "rate"]) {
        const original = document.getElementById("project-" + key);
        const detail = document.getElementById("detail-" + key);
        assert(detail && original && detail.value === original.value, "Désynchronisation de " + key);
        assert(detail.labels.length && original.labels.length, "Libellé absent pour " + key);
      }
      const keys = [...document.querySelectorAll("#inputs-quick input")].map((e) => e.dataset.field);
      assert(
        keys.join(",") === "price,rent,equity,works,years,rate",
        "Essentiels absents ou dans le désordre.",
      );
    });
    check("Trois espaces et quatre questions de synthèse", () => {
      assert(document.querySelectorAll("#spaces [data-page]").length === 3, "Navigation incomplète.");
      for (const section of ["acquisition", "operating", "wealth", "personal"])
        assert(
          document.querySelector("#section-" + section + " .section-heading h2"),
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
    check("Sélecteur global synchronisé", () => {
      const active = document.querySelectorAll('.mode-switch [aria-pressed="true"]');
      assert(
        active.length === 1 && active[0].id === (window.LolaApp.state.inputs.afterTax ? "after" : "before"),
        "Mode fiscal incohérent.",
      );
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
