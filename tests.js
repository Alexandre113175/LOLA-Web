/* =========================================================
   LOLA — IMMOBILIER & PATRIMOINE
   Contrôles financiers et tests de cohérence
   Web V1.0
   ========================================================= */

(function () {

    "use strict";

    const VERSION = "1.0";

    const TOLERANCE = 0.05;

    let results = [];


    /* =====================================================
       01 — OUTILS DE VALIDATION
       ===================================================== */

    function finite(value) {

        return typeof value === "number" &&
            Number.isFinite(value);
    }

    function sequence(value) {

        return Array.isArray(value) ||
            ArrayBuffer.isView(value)

            ? Array.from(value)

            : [];
    }

    function sum(values) {

        return values.reduce(

            (total, value) => total + value,

            0

        );
    }

    function close(actual, expected, tolerance = TOLERANCE) {

        if (!finite(actual) || !finite(expected)) {

            throw new Error(

                "Valeur numérique invalide."

            );
        }

        if (Math.abs(actual - expected) > tolerance) {

            throw new Error(

                `Obtenu : ${actual} ; attendu : ${expected}`

            );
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

                detail: ""

            });

        } catch (error) {

            results.push({

                category,

                test: name,

                status: error.skipped

                    ? "NON TESTÉ"

                    : "ERREUR",

                detail: error.message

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

            `Valeur non numérique dans ${key}.`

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

            "Durée de crédit invalide."

        );

        const rate = annualRate / 100 / 12;

        if (capital === 0) return 0;

        if (rate === 0) {

            return capital / months;
        }

        return capital * rate /

            (1 - Math.pow(1 + rate, -months));
    }

    function referenceLoan(capital, annualRate, months) {

        const payment = referencePayment(

            capital,

            annualRate,

            months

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

                Math.max(0, payment - cost)

            );

            remaining = Math.max(

                0,

                remaining - repayment

            );

            interest.push(cost);

            principal.push(repayment);

            balance.push(remaining);
        }

        return {

            payment,

            principal,

            interest,

            balance

        };
    }

    function referenceNPV(flows, annualRate) {

        assert(

            annualRate > -100,

            "Taux d'actualisation invalide."

        );

        const monthlyFactor = Math.pow(

            1 + annualRate / 100,

            1 / 12

        );

        return flows.reduce(

            (total, flow, month) =>

                total + flow /

                Math.pow(monthlyFactor, month),

            0

        );
    }

    function referenceFutureValue(

        initial,

        monthlyContribution,

        annualRate,

        months

    ) {

        const factor = Math.pow(

            1 + annualRate / 100,

            1 / 12

        );

        let wealth = initial;

        for (let month = 0; month < months; month++) {

            wealth = wealth * factor +

                monthlyContribution;
        }

        return wealth;
    }


    /* =====================================================
       03 — TESTS DES CALCULS DE RÉFÉRENCE
       ===================================================== */

    function testReferenceCalculations() {

        test("Financement", "Taux d'effort : assurance comprise et décote sur loyer brut", () => {
            const p = { ...Finance.defaults(), price: 100000, notary: 8,
                rent: 700, equity: 20000, salary: 2500, other_loans: 100,
                years: 20, rate: 3.5, insurance: 0.3, bank_rent_share: 70,
                vacancy: 2, letting_delay: 3, insurance_on_balance: true };
            const d = Finance.analyze(p);
            const debt = 88000, r = p.rate / 1200;
            const monthly = referencePayment(debt, p.rate, p.years * 12);
            let balance = debt, service = 0;
            for(let i = 0; i < 12; i++) {
                service += monthly + balance * p.insurance / 1200;
                balance -= monthly - balance * r;
            }
            const expectedPayments = p.other_loans + service / 12;
            close(d.borrowing.existing_payments, expectedPayments);
            close(d.borrowing.recognized_rent, 490);
            close(d.borrowing.debt_ratio, expectedPayments / 2990 * 100);
            close(d.borrowing.remaining_payment, Math.max(0, 2990 * 0.35 - expectedPayments));
            const noVacancy = Finance.analyze({...p, vacancy: 0, letting_delay: 0});
            close(d.borrowing.debt_ratio, noVacancy.borrowing.debt_ratio);
            close(d.result.gross_yield, 8400 / 108000 * 100);
            assert(d.result.cf_month < noVacancy.result.cf_month,
                "La vacance doit continuer à dégrader la trésorerie.");
        });

        test("Financement", "Taux d'effort sans revenus retenus", () => {
            const d = Finance.analyze({...Finance.defaults(), price: 100000, salary: 0, rent: 0});
            assert(d.borrowing.debt_ratio === null, "Un ratio sans dénominateur est indéfini.");
            close(d.borrowing.remaining_payment, 0);
        });

        test("Financement", "Service annuel maximal et capacité après extinction", () => {
            const service = [...Array(12).fill(100), ...Array(12).fill(150), ...Array(12).fill(0)];
            close(Finance.maximumAnnualPayment(service), 150);
            close(Finance.maximumAnnualPayment(service, 24), 0);
        });

        test("Patrimoine", "Seuil à l'achat, après horizon ou non atteint", () => {
            const p = {...Finance.defaults(), price: 100000, equity: 100000, rent: 500, horizon: 1};
            const atStart = Finance.projection(p);
            close(atStart.be, 0);
            const later = Finance.projection({...p, equity: 110000, notary: 10});
            close(later.be, 20);
            assert(later.be > p.horizon * 12, "Le seuil peut dépasser la détention choisie.");
            const never = Finance.projection({...p, equity: 110000, notary: 10, rent: 0});
            assert(never.be === null, "Le seuil non atteint doit rester indéfini.");
        });


        test(

            "Références",

            "Crédit de 200 000 € à 4 % sur 20 ans",

            () => {

                close(

                    referencePayment(200000, 4, 240),

                    1211.960658

                );
            }
        );

        test(

            "Références",

            "Crédit à taux zéro",

            () => {

                close(

                    referencePayment(120000, 0, 120),

                    1000

                );
            }
        );

        test(

            "Références",

            "Extinction du capital emprunté",

            () => {

                const loan = referenceLoan(

                    200000, 4, 240

                );

                close(sum(loan.principal), 200000);

                close(loan.balance[240], 0);
            }
        );

        test(

            "Références",

            "VAN d'un investissement à 10 %",

            () => {

                const flows = [

                    -1000,

                    ...Array(11).fill(0),

                    1100

                ];

                close(referenceNPV(flows, 10), 0);
            }
        );

        test(

            "Références",

            "Capitalisation sans rendement",

            () => {

                close(

                    referenceFutureValue(

                        20000, 300, 0, 240

                    ),

                    92000

                );
            }
        );

        test(

            "Références",

            "Capitalisation composée sur dix ans",

            () => {

                close(

                    referenceFutureValue(

                        10000, 0, 5, 120

                    ),

                    10000 * Math.pow(1.05, 10)

                );
            }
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

                    requireNumber(a, "equity") +

                    requireNumber(a, "debt")

                );
            }
        );

        test(

            "Financement",

            "Dette initiale cohérente",

            () => {

                const balance = requireSeries(

                    a, "balance"

                );

                close(

                    balance[0],

                    requireNumber(a, "debt")

                );
            }
        );

        test(

            "Financement",

            "Capital restant dû toujours positif ou nul",

            () => {

                const balance = requireSeries(

                    a, "balance"

                );

                assert(

                    balance.every(value => value >= -TOLERANCE),

                    "Une dette négative a été détectée."

                );
            }
        );

        test(

            "Financement",

            "Échéance bancaire conforme à la formule actuarielle",

            () => {

                const principal = requireSeries(

                    a, "principal_series"

                );

                const interest = requireSeries(

                    a, "interest_series"

                );

                const expected = referencePayment(

                    requireNumber(a, "debt"),

                    requireNumber(p, "rate"),

                    requireNumber(p, "years") * 12

                );

                close(

                    principal[0] + interest[0],

                    expected

                );
            }
        );

        test(

            "Financement",

            "Réconciliation mensuelle du capital restant dû",

            () => {

                const balance = requireSeries(

                    a, "balance", 2

                );

                const principal = requireSeries(

                    a, "principal_series"

                );

                const months = Math.min(

                    principal.length,

                    balance.length - 1

                );

                for (let i = 0; i < months; i++) {

                    close(

                        balance[i] - principal[i],

                        balance[i + 1]

                    );
                }
            }
        );

        test(

            "Financement",

            "Extinction de la dette à la fin du crédit",

            () => {

                const months = p.years * 12;

                const balance = requireSeries(

                    a, "balance", months + 1

                );

                close(balance[months], 0);
            }
        );

        test(

            "Financement",

            "Absence de remboursement après extinction",

            () => {

                const months = p.years * 12;

                const principal = requireSeries(

                    a, "principal_series", months + 1

                );

                const interest = requireSeries(

                    a, "interest_series", months + 1

                );

                const insurance = requireSeries(

                    a, "insurance_series", months + 1

                );

                close(sum(principal.slice(months)), 0);

                close(sum(interest.slice(months)), 0);

                close(sum(insurance.slice(months)), 0);
            }
        );

        test(

            "Financement",

            "Réconciliation des échéances bancaires",

            () => {

                const principal = requireSeries(

                    a, "principal_series"

                );

                const interest = requireSeries(

                    a, "interest_series"

                );

                const insurance = requireSeries(

                    a, "insurance_series"

                );

                const service = requireSeries(

                    a, "service_series"

                );

                for (let i = 0; i < service.length; i++) {

                    close(

                        service[i],

                        principal[i] +

                        interest[i] +

                        insurance[i]

                    );
                }
            }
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

                    sum(cf.slice(0, 12)) / 12

                );
            }
        );

        test(

            "Trésorerie",

            "Loyers cumulés sur la détention",

            () => {

                const months = p.horizon * 12;

                const rent = requireSeries(

                    a, "rent_series", months

                );

                close(

                    requireNumber(a, "rent_total"),

                    sum(rent.slice(0, months))

                );
            }
        );

        test(

            "Trésorerie",

            "Effort personnel cumulé",

            () => {

                const months = p.horizon * 12;

                const cf = requireSeries(

                    a, "cf", months

                );

                const effort = sum(

                    cf.slice(0, months).map(

                        value => Math.max(-value, 0)

                    )

                );

                close(

                    requireNumber(a, "effort"),

                    effort

                );
            }
        );

        test(

            "Trésorerie",

            "Excédents distribués",

            () => {

                const months = p.horizon * 12;

                const cf = requireSeries(

                    a, "cf", months

                );

                const distributions = sum(

                    cf.slice(0, months).map(

                        value => Math.max(value, 0)

                    )

                );

                close(

                    requireNumber(a, "distributions"),

                    distributions

                );
            }
        );

        test(

            "Trésorerie",

            "Réconciliation des flux positifs et négatifs",

            () => {

                const months = p.horizon * 12;

                const cf = requireSeries(

                    a, "cf", months

                );

                close(

                    sum(cf.slice(0, months)),

                    requireNumber(a, "distributions") -

                    requireNumber(a, "effort")

                );
            }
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

                const balance = requireSeries(

                    a, "balance", months + 1

                );

                close(

                    requireNumber(a, "remaining"),

                    balance[months]

                );
            }
        );

        test(

            "Patrimoine",

            "Valeur nette terminale",

            () => {

                const months = p.horizon * 12;

                const terminal = requireSeries(

                    a, "terminal_series", months + 1

                );

                close(

                    requireNumber(a, "exit"),

                    terminal[months]

                );
            }
        );

        test(

            "Patrimoine",

            "Enrichissement net sans double comptage",

            () => {

                const months = p.horizon * 12;

                const cf = requireSeries(

                    a, "cf", months

                );

                const expected =

                    requireNumber(a, "exit") +

                    sum(cf.slice(0, months)) -

                    requireNumber(a, "equity");

                close(

                    requireNumber(a, "gain"),

                    expected

                );
            }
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

                    requireNumber(a, "equity")

                );
            }
        );

        test(

            "Patrimoine",

            "Capital financé par le propriétaire et les locataires",

            () => {

                const months = p.horizon * 12;

                const principal = requireSeries(

                    a, "principal_series", months

                );

                close(

                    requireNumber(a, "tenant_principal") +

                    requireNumber(a, "owner_principal"),

                    sum(principal.slice(0, months))

                );
            }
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

                    "Mois de rentabilité invalide."

                );

                const terminal = requireSeries(

                    a, "terminal_series", month + 1

                );

                const cf = requireSeries(

                    a, "cf", Math.max(1, month)

                );

                const equity = requireNumber(a, "equity");

                let cumulative = 0;

                for (let i = 0; i <= month; i++) {

                    if (i > 0) cumulative += cf[i - 1];

                    const gain = terminal[i] +

                        cumulative - equity;

                    if (i < month) {

                        assert(

                            gain < TOLERANCE,

                            "Un seuil antérieur a été détecté."

                        );

                    } else {

                        assert(

                            gain >= -TOLERANCE,

                            "Le gain reste négatif au seuil annoncé."

                        );
                    }
                }
            }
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

                const cf = requireSeries(

                    a, "cf", months

                );

                const rate = requireNumber(

                    alternative, "rate"

                );

                assert(

                    rate > -100,

                    "Rendement alternatif invalide."

                );

                const factor = Math.pow(

                    1 + rate / 100,

                    1 / 12

                );

                let financial = requireNumber(

                    a, "equity"

                );

                let surplus = 0;

                for (let i = 0; i < months; i++) {

                    financial = financial * factor +

                        Math.max(-cf[i], 0);

                    surplus = surplus * factor +

                        Math.max(cf[i], 0);
                }

                close(

                    requireNumber(

                        alternative, "alternative"

                    ),

                    financial

                );

                close(

                    requireNumber(

                        alternative, "property_wealth"

                    ),

                    requireNumber(a, "exit") + surplus

                );
            }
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

                    requireNumber(

                        alternative, "property_wealth"

                    ) -

                    requireNumber(

                        alternative, "alternative"

                    )

                );
            }
        );

        test(

            "Placement financier",

            "VAN au taux du placement alternatif",

            () => {

                if (!alternative) {

                    skip("Comparaison financière indisponible.");
                }

                const months = p.horizon * 12;

                const cf = requireSeries(

                    a, "cf", months

                );

                const rate = requireNumber(

                    alternative, "rate"

                );

                const flows = [

                    -requireNumber(a, "equity"),

                    ...cf.slice(0, months)

                ];

                flows[months] += requireNumber(a, "exit");

                const npv = referenceNPV(flows, rate);

                const expected = npv *

                    Math.pow(

                        1 + rate / 100,

                        p.horizon

                    );

                close(

                    requireNumber(alternative, "difference"),

                    expected

                );
            }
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

                () => skip(

                    "Ouvrir la page Stratégie patrimoniale et renseigner les hypothèses."

                )

            );

            return;
        }

        for (const [key, strategy] of Object.entries(

            comparison.strategies

        )) {

            test(

                "Stratégies",

                `${key} — Réconciliation du patrimoine final`,

                () => {

                    if (!strategy.feasible) {

                        skip("Stratégie non réalisable.");
                    }

                    const assets = findSeries(

                        strategy,

                        [

                            "asset",
                            "assets",

                            "asset_series",

                            "property_series"

                        ]

                    );

                    const portfolio = findSeries(

                        strategy,

                        [

                            "portfolio",

                            "portfolio_series",

                            "port"

                        ]

                    );

                    const month = comparison.horizon * 12;

                    if (

                        assets.length <= month ||

                        portfolio.length <= month

                    ) {

                        skip("Séries patrimoniales indisponibles.");
                    }

                    close(

                        requireNumber(

                            strategy, "final_wealth"

                        ),

                        assets[month] + portfolio[month]

                    );
                }
            );

            test(

                "Stratégies",

                `${key} — Respect de la contrainte de liquidité`,

                () => {

                    const portfolio = findSeries(

                        strategy,

                        [

                            "portfolio",

                            "portfolio_series",

                            "port"

                        ]

                    );

                    const month = comparison.horizon * 12;

                    if (portfolio.length <= month) {

                        skip("Série de liquidités indisponible.");
                    }

                    if (strategy.feasible) {

                        assert(

                            portfolio.slice(0, month + 1)

                                .every(value =>

                                    value >= -TOLERANCE

                                ),

                            "Une stratégie réalisable présente un déficit de liquidité."

                        );
                    }
                }
            );
        }

        test(

            "Stratégies",

            "Écart entre les deux stratégies comparées",

            () => {

                const A = comparison.strategies.A;

                const B = comparison.strategies[

                    comparison.alternative_key

                ];

                if (!A?.feasible || !B?.feasible) {

                    skip("Les deux stratégies ne sont pas réalisables.");
                }

                close(

                    requireNumber(comparison, "difference"),

                    requireNumber(B, "final_wealth") -

                    requireNumber(A, "final_wealth")

                );
            }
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

                    "Le fichier storage.js n'est pas chargé."

                );
            }
        );

        if (!storage) return;

        test(

            "Sauvegarde",

            "Disponibilité du stockage local",

            () => {

                assert(

                    storage.available(),

                    "Le navigateur refuse le stockage local."

                );
            }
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

                        horizon: 15

                    },

                    result: {

                        temporary: true

                    }

                };

                const exported = storage.createExport(

                    original,

                    "Test LOLA"

                );

                const imported = storage.parseImport(

                    JSON.stringify(exported)

                );

                close(imported.data.inputs.price, 150000);

                close(imported.data.inputs.rent, 850);

                assert(

                    imported.data.result === undefined,

                    "Les résultats temporaires ont été sauvegardés."

                );
            }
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

                    "Un fichier invalide a été accepté."

                );
            }
        );

        test(

            "Sauvegarde",

            "Protection contre les propriétés dangereuses",

            () => {

                const data = JSON.parse(

                    '{"inputs":{"price":100000,"__proto__":{"polluted":true}}}'

                );

                const clean = storage.validateState(data);

                assert(

                    !Object.prototype.hasOwnProperty.call(

                        clean.inputs, "__proto__"

                    ),

                    "Une propriété dangereuse a été conservée."

                );
            }
        );

        test(

            "Sauvegarde",

            "Restauration avec valeurs par défaut",

            () => {

                const defaults = {

                    price: 0,

                    rent: 0,

                    years: 20

                };

                const saved = {

                    price: 150000,

                    rent: 850,

                    unknown: 999

                };

                const merged = storage.merge(

                    defaults,

                    saved

                );

                close(merged.price, 150000);

                close(merged.rent, 850);

                close(merged.years, 20);

                assert(

                    merged.unknown === undefined,

                    "Un paramètre inconnu a été restauré."

                );
            }
        );
    }


    /* =====================================================
       10 — CONTRÔLES D'INTÉGRATION
       ===================================================== */

    function testIntegration(state) {

        test(

            "Intégration",

            "Module graphique disponible",

            () => {

                assert(

                    typeof window.LolaCharts?.render === "function",

                    "Le fichier charts.js n'est pas chargé."

                );
            }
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

                    "Les hypothèses sont indisponibles."

                );
            }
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

                    "Format de projection invalide."

                );
            }
        );
    }


    /* =====================================================
       11 — RAPPORT DE VALIDATION
       ===================================================== */

    function report() {

        const passed = results.filter(

            item => item.status === "OK"

        ).length;

        const failed = results.filter(

            item => item.status === "ERREUR"

        ).length;

        const skipped = results.filter(

            item => item.status === "NON TESTÉ"

        ).length;

        return {

            version: VERSION,

            date: new Date().toISOString(),

            total: results.length,

            passed,

            failed,

            skipped,

            success: failed === 0 && skipped === 0,

            results: results.map(item => ({ ...item }))

        };
    }

    function printReport() {

        const summary = report();

        console.group(

            "LOLA — Rapport de validation financière"

        );

        console.table(summary.results);

        console.log(

            `${summary.passed} réussis — ` +

            `${summary.failed} erreurs — ` +

            `${summary.skipped} non testés`

        );

        if (summary.failed > 0) {

            console.error(

                "Des incohérences doivent être examinées."

            );

        } else if (summary.skipped > 0) {

            console.warn(

                "Validation partielle : certains contrôles n'ont pas pu être exécutés."

            );

        } else {

            console.info(

                "Tous les contrôles exécutés ont réussi."

            );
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

        testStorage();

        testIntegration(state);

        const p = state?.inputs;

        const a = state?.result?.result;

        if (

            p &&

            a &&

            p.price > 0 &&

            Number.isInteger(p.horizon) &&

            p.horizon > 0

        ) {

            testFinancing(p, a);

            testCashflow(p, a);

            testWealth(p, a);

            testAlternative(

                p,

                a,

                state.result.alternative

            );

        } else {

            test(

                "Simulation",

                "Validation du projet immobilier",

                () => skip(

                    "Renseigner un projet immobilier avant de lancer les contrôles financiers."

                )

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

        const previous = document.getElementById(

            "lola-test-report"

        );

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

            `${summary.passed} réussis · ` +

            `${summary.failed} erreurs · ` +

            `${summary.skipped} non testés`;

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

                item.status === "OK"

                    ? "#397565"

                    : item.status === "ERREUR"

                        ? "#A65353"

                        : "#88764F";

            status.textContent = item.status + " — ";

            row.appendChild(status);

            row.appendChild(

                document.createTextNode(item.test)

            );

            if (item.detail) {

                const detail = document.createElement("p");

                detail.style.cssText =

                    "margin:6px 0 0;color:#68756E;";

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

            () => dialog.close()

        );

        dialog.appendChild(closeButton);

        dialog.addEventListener(

            "close",

            () => dialog.remove()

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

            futureValue: referenceFutureValue

        }

    };

    // Aucun test automatique pendant une simulation normale.
    // Le diagnostic peut être activé avec ?tests=1.

    function initialize() {

        const params = new URLSearchParams(

            window.location.search

        );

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

                showReport

            );

            document.body.appendChild(button);
        }
    }

    if (document.readyState === "loading") {

        document.addEventListener(

            "DOMContentLoaded",

            initialize,

            { once: true }

        );

    } else {

        initialize();
    }

})();
