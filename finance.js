/* =========================================================
   LOLA — IMMOBILIER & PATRIMOINE
   Moteur financier indépendant
   Web V1.0
   ========================================================= */

"use strict";

const Finance = (() => {

    const EPS = 1e-8;

    const sum = values =>
        values.reduce((total, value) => total + value, 0);

    const mean = values =>
        values.length ? sum(values) / values.length : 0;

    const clamp = (value, min, max) =>
        Math.min(max, Math.max(min, value));

    const ratio = (numerator, denominator) =>
        denominator > EPS ? numerator / denominator : null;

    const zeros = length => Array(length).fill(0);

    const close = (a, b) =>
        Math.abs(a - b) <=
        0.00001 + 1e-9 * Math.max(Math.abs(a), Math.abs(b));

    function assert(condition, message) {
        if (!condition) {
            throw new Error(message);
        }
    }


    /* =====================================================
       01 — HYPOTHÈSES PAR DÉFAUT
       ===================================================== */

    const DEFAULTS = Object.freeze({

        city: "",
        theme: "neutral",

        // Acquisition
        price: 0,
        surface: 0,
        notary: 0,
        acquisition_fee: null,
        agency: 0,
        works: 0,
        furniture: 0,
        market_before_works: null,
        market_value: null,

        // Financement
        bank: 0,
        equity: 0,
        years: 20,
        rate: 0,
        insurance: 0,
        insurance_on_balance: false,

        // Revenus locatifs
        rent: 0,
        vacancy: 0,
        vacancy_actual: false,
        vacancy_start: 12,
        letting_delay: 0,
        rent_growth: 0,

        // Charges
        charges: 0,
        tax: 0,
        upkeep: 0,
        pno: 0,
        management: 0,
        gli: 0,
        extra_annual: 0,
        vacancy_charges: 0,
        cost_growth: 0,

        // Travaux futurs
        exceptional: 0,
        exceptional_year: 5,
        capex_events: [],

        // Patrimoine et sortie
        horizon: 10,
        growth: 0,
        sale_fee: 0,
        ira: 0,
        sell: true,

        // Situation personnelle
        salary: 0,
        tax_income: 0,
        living: 0,
        other_loans: 0,

        // Logement personnel
        housing_rent: 0,
        housing_charges: 0,
        housing_energy: 0,
        housing_insurance: 0,
        housing_growth: 0,

        // Épargne et liquidités
        initial_liquidity: 0,
        savings_rate: 0,
        minimum_reserve: 0,

        // Hypothèses bancaires
        bank_rent_share: 70,
        max_debt_ratio: 35,

        // Objectifs
        required_return: 5,
        inflation: 2,
        effort_target: 300,
        equity_target: null,
        gross_yield_target: 0,
        require_self_financing: false

    });

    function defaults() {
        return JSON.parse(JSON.stringify(DEFAULTS));
    }


    /* =====================================================
       02 — VALIDATION DES HYPOTHÈSES
       ===================================================== */

    function normalize(input = {}) {

        const p = {
            ...defaults(),
            ...input
        };

        const nonNegative = [
            "price", "surface", "notary", "agency",
            "works", "furniture", "bank", "equity",
            "rate", "insurance", "rent", "vacancy",
            "letting_delay", "charges", "tax", "upkeep",
            "pno", "management", "gli", "extra_annual",
            "vacancy_charges", "exceptional",
            "sale_fee", "ira", "salary", "tax_income",
            "living", "other_loans", "housing_rent",
            "housing_charges", "housing_energy",
            "housing_insurance", "initial_liquidity",
            "minimum_reserve", "bank_rent_share",
            "max_debt_ratio", "effort_target",
            "gross_yield_target"
        ];

        for (const key of nonNegative) {

            p[key] = Number(p[key]);

            assert(
                Number.isFinite(p[key]) && p[key] >= 0,
                `Hypothèse invalide : ${key}`
            );
        }

        const growthRates = [
            "growth",
            "rent_growth",
            "cost_growth",
            "housing_growth",
            "required_return",
            "savings_rate",
            "inflation"
        ];

        for (const key of growthRates) {

            p[key] = Number(p[key]);

            assert(
                Number.isFinite(p[key]) && p[key] > -100,
                `Taux invalide : ${key}`
            );
        }

        const optionalAmounts = [
            "market_value",
            "market_before_works",
            "acquisition_fee",
            "equity_target"
        ];

        for (const key of optionalAmounts) {

            if (p[key] === null || p[key] === "") {
                p[key] = null;
            } else {

                p[key] = Number(p[key]);

                assert(
                    Number.isFinite(p[key]) && p[key] >= 0,
                    `Montant invalide : ${key}`
                );
            }
        }

        for (const key of [
            "years",
            "horizon",
            "letting_delay",
            "exceptional_year",
            "vacancy_start"
        ]) {

            p[key] = Number(p[key]);

            assert(
                Number.isInteger(p[key]),
                `Nombre entier attendu : ${key}`
            );
        }

        assert(
            p.years >= 1 && p.years <= 50,
            "Durée du crédit : 1 à 50 ans."
        );

        assert(
            p.horizon >= 1 && p.horizon <= 50,
            "Horizon : 1 à 50 ans."
        );

        assert(
            p.vacancy <= 12,
            "La vacance ne peut dépasser 12 mois par an."
        );

        assert(
            p.vacancy_start >= 1 &&
            p.vacancy_start <= 12,
            "Mois de vacance invalide."
        );

        assert(
            p.exceptional_year >= 1,
            "Année des travaux invalide."
        );

        assert(
            p.management + p.gli <= 100,
            "Gestion et GLI dépassent les loyers."
        );

        assert(
            p.sale_fee <= 100 &&
            p.bank_rent_share <= 100 &&
            p.max_debt_ratio <= 100,
            "Pourcentage invalide."
        );

        assert(
            Array.isArray(p.capex_events),
            "Calendrier de travaux invalide."
        );

        p.capex_events = p.capex_events.map(event => {

            const year = Number(
                Array.isArray(event) ? event[0] : event.year
            );

            const amount = Number(
                Array.isArray(event) ? event[1] : event.amount
            );

            assert(
                Number.isInteger(year) &&
                year >= 1 &&
                Number.isFinite(amount) &&
                amount >= 0,
                "Échéance de travaux invalide."
            );

            return [year, amount];
        });

        return p;
    }


    /* =====================================================
       03 — ACTUALISATION ET CAPITALISATION
       ===================================================== */

    function monthlyRate(annualRate) {

        assert(
            Number.isFinite(annualRate) &&
            annualRate > -100,
            "Taux annuel invalide."
        );

        return Math.expm1(
            Math.log1p(annualRate / 100) / 12
        );
    }

    function npv(flows, annualRate) {

        const logFactor =
            Math.log1p(annualRate / 100) / 12;

        assert(
            Number.isFinite(logFactor),
            "Taux d'actualisation invalide."
        );

        return sum(
            flows.map((flow, month) =>
                flow * Math.exp(-logFactor * month)
            )
        );
    }

    function futureValue(
        initial,
        monthlyContribution,
        annualRate,
        months
    ) {

        const r = monthlyRate(annualRate);

        let value = initial;

        for (let i = 0; i < months; i++) {
            value = value * (1 + r) +
                monthlyContribution;
        }

        return value;
    }


    /* =====================================================
       04 — TRI : CONTRÔLE DE L'UNICITÉ
       ===================================================== */

    function irrStatus(flows) {

        if (!flows.every(Number.isFinite)) {
            return {
                rate: null,
                status: "Flux non finis."
            };
        }

        const nonzero = flows
            .map((value, index) => ({ value, index }))
            .filter(item => Math.abs(item.value) > EPS);

        if (nonzero.length < 2) {
            return {
                rate: null,
                status: "Flux insuffisants."
            };
        }

        const first = nonzero[0];
        const last = nonzero[nonzero.length - 1];

        if (first.value >= 0 || last.value <= 0) {
            return {
                rate: null,
                status:
                    "TRI investisseur non établi. Privilégier la VAN."
            };
        }

        const f = flows.slice(
            first.index,
            last.index + 1
        );

        let signChanges = 0;

        for (let i = 1; i < nonzero.length; i++) {

            if (
                Math.sign(nonzero[i].value) !==
                Math.sign(nonzero[i - 1].value)
            ) {
                signChanges++;
            }
        }

        function discountedValue(z) {

            const maxExponent = Math.max(
                0,
                -z * (f.length - 1)
            );

            return sum(
                f.map((value, t) =>
                    value * Math.exp(
                        -z * t - maxExponent
                    )
                )
            );
        }

        let lo = -1;
        let hi = 1;

        while (discountedValue(lo) <= 0 && lo > -32) {
            lo *= 2;
        }

        while (discountedValue(hi) >= 0 && hi < 32) {
            hi *= 2;
        }

        if (
            discountedValue(lo) <= 0 ||
            discountedValue(hi) >= 0
        ) {
            return {
                rate: null,
                status: "Racine hors domaine numérique."
            };
        }

        for (let i = 0; i < 85; i++) {

            const mid = (lo + hi) / 2;

            if (discountedValue(mid) > 0) {
                lo = mid;
            } else {
                hi = mid;
            }
        }

        const root = (lo + hi) / 2;

        // Pour les flux atypiques, vérification
        // d'une condition suffisante d'unicité.

        if (signChanges !== 1) {

            let prefix = 0;
            let absolute = 0;

            const maxExponent = Math.max(
                0,
                -root * (f.length - 1)
            );

            for (let i = 0; i < f.length - 1; i++) {

                const term = f[i] * Math.exp(
                    -root * i - maxExponent
                );

                prefix += term;
                absolute += Math.abs(term);

                if (!(prefix < -1e-12 * absolute)) {

                    return {
                        rate: null,
                        status:
                            "Unicité du TRI non établie. " +
                            "Privilégier la VAN."
                    };
                }
            }
        }

        const rate = Math.expm1(12 * root) * 100;

        if (!Number.isFinite(rate)) {
            return {
                rate: null,
                status: "TRI hors domaine numérique."
            };
        }

        return {
            rate,
            status: "TRI unique établi."
        };
    }

    function irr(flows) {
        return irrStatus(flows).rate;
    }


    /* =====================================================
       05 — STRUCTURE DE L'ACQUISITION
       ===================================================== */

    function acquisition(input) {

        const p = normalize(input);

        const notary = p.acquisition_fee === null
            ? p.price * p.notary / 100
            : p.acquisition_fee;

        const acquisitionCost =
            p.price +
            notary +
            p.agency +
            p.works +
            p.furniture;

        const total = acquisitionCost + p.bank;

        const equity = Math.min(p.equity, total);

        const debt = total - equity;

        const marketBefore =
            p.market_before_works ?? p.price;

        const market =
            p.market_value ?? marketBefore;

        return {

            price: p.price,
            notary,
            agency: p.agency,
            works: p.works,
            furniture: p.furniture,
            bank: p.bank,

            acquisition_cost: acquisitionCost,
            total,
            equity,
            debt,

            market_before_works: marketBefore,
            market,

            purchase_discount:
                marketBefore - p.price,

            value_created_by_works:
                market - marketBefore,

            initial_value_gap:
                market - acquisitionCost,

            price_per_sqm:
                ratio(p.price, p.surface),

            total_per_sqm:
                ratio(total, p.surface)

        };
    }


    /* =====================================================
       06 — ÉCHÉANCIER BANCAIRE
       ===================================================== */

    function loanSchedule(
        debt,
        years,
        rate,
        insurance,
        insuranceOnBalance = false,
        projectionMonths = years * 12
    ) {

        assert(
            Number.isFinite(debt) && debt >= 0,
            "Montant emprunté invalide."
        );

        assert(
            Number.isInteger(years) && years > 0 &&
            Number.isInteger(projectionMonths) &&
            projectionMonths >= 0 &&
            Number.isFinite(rate) && rate >= 0 &&
            Number.isFinite(insurance) && insurance >= 0,
            "Conditions de crédit invalides."
        );

        const n = years * 12;

        // Taux bancaire nominal, et non taux
        // annuel de capitalisation financière.

        const r = rate / 1200;

        const payment = r === 0
            ? debt / n
            : debt * r /
              (-Math.expm1(-n * Math.log1p(r)));

        const principal = zeros(projectionMonths);
        const interest = zeros(projectionMonths);
        const insuranceSeries = zeros(projectionMonths);
        const service = zeros(projectionMonths);
        const balance = zeros(projectionMonths + 1);

        balance[0] = debt;

        for (
            let i = 0;
            i < Math.min(n, projectionMonths);
            i++
        ) {

            interest[i] = balance[i] * r;

            principal[i] = i === n - 1
                ? balance[i]
                : Math.min(
                    balance[i],
                    Math.max(0, payment - interest[i])
                );

            insuranceSeries[i] = (
                insuranceOnBalance
                    ? balance[i]
                    : debt
            ) * insurance / 1200;

            balance[i + 1] = Math.max(
                0,
                balance[i] - principal[i]
            );

            service[i] =
                principal[i] +
                interest[i] +
                insuranceSeries[i];
        }

        assert(
            close(
                debt - sum(principal),
                balance[projectionMonths]
            ),
            "Échéancier bancaire incohérent."
        );

        return {
            payment,
            principal,
            interest,
            insurance: insuranceSeries,
            service,
            balance
        };
    }


    /* =====================================================
       07 — OCCUPATION ET VACANCE LOCATIVE
       ===================================================== */

    function occupancySeries(input, months) {

        const p = normalize(input);

        const occupation = [];

        for (let i = 0; i < months; i++) {

            let empty;

            if (p.vacancy_actual) {

                // Vacance calendaire personnalisable.
                // Par défaut : fin de chaque année.

                const month = i % 12;

                const end = p.vacancy_start - 1;

                const distance =
                    (end - month + 12) % 12;

                empty = clamp(
                    p.vacancy - distance,
                    0,
                    1
                );

            } else {

                // Vacance lissée sur les douze mois.

                empty = p.vacancy / 12;
            }

            // Le délai de mise en location ne
            // s'ajoute pas à une vacance existante.

            if (i < p.letting_delay) {
                empty = 1;
            }

            occupation.push(1 - empty);
        }

        return occupation;
    }


    /* =====================================================
       08 — VALEUR NETTE DE SORTIE
       ===================================================== */

    function exitComponents(input, value, balance) {

        const p = input;

        const saleFee = p.sell
            ? value * p.sale_fee / 100
            : 0;

        // Convention française de plafonnement :
        // six mois d'intérêts et 3 % du capital.
        // À adapter si contrat ou juridiction différents.

        const penaltyRate = Math.min(
            p.ira / 100,
            p.rate / 200,
            0.03
        );

        const penalty = p.sell
            ? balance * penaltyRate
            : 0;

        return {
            value,
            balance,
            sale_fee: saleFee,
            ira: penalty,
            net: value - balance - saleFee - penalty
        };
    }


    /* =====================================================
       09 — PROJECTION IMMOBILIÈRE MENSUELLE
       ===================================================== */

    function projection(input, options = {}) {

        const p = normalize(input);
        const acq = acquisition(p);

        const limit = Math.max(
            options.limit ?? 40,
            p.years,
            p.horizon
        );

        assert(
            Number.isInteger(limit) && limit <= 100,
            "Horizon de projection invalide."
        );

        const months = limit * 12;
        const k = p.horizon * 12;

        const loan = loanSchedule(
            acq.debt,
            p.years,
            p.rate,
            p.insurance,
            p.insurance_on_balance,
            months
        );

        const occupancy = occupancySeries(p, months);

        const outageMonths = options.outage_months ?? 0;
        const outageStart = options.outage_start ?? 0;

        assert(
            Number.isInteger(outageMonths) &&
            Number.isInteger(outageStart) &&
            outageMonths >= 0 &&
            outageStart >= 0 &&
            outageStart + outageMonths <= k,
            "Période de stress locatif invalide."
        );

        for (
            let i = outageStart;
            i < outageStart + outageMonths;
            i++
        ) {
            occupancy[i] = 0;
        }

        const potential = zeros(months);
        const rents = zeros(months);
        const opex = zeros(months);
        const capex = zeros(months);
        const noi = zeros(months);
        const costs = zeros(months);
        const cf = zeros(months);

        const value = zeros(months);
        const saleFees = zeros(months);
        const penalties = zeros(months);

        const terminal = zeros(months + 1);

        const gainSeries = zeros(months);
        const paidSeries = zeros(months);
        const receivedSeries = zeros(months);
        const personalSeries = zeros(months);
        const distributionsSeries = zeros(months);
        const vanSeries = zeros(months + 1);

        const efforts = zeros(months);
        const distributions = zeros(months);

        const tenantOps = zeros(months);
        const tenantFinance = zeros(months);
        const tenantPrincipal = zeros(months);

        const ownerOps = zeros(months);
        const ownerFinance = zeros(months);
        const ownerPrincipal = zeros(months);

        const details = {
            "Copropriété non récupérable": zeros(months),
            "Taxe foncière": zeros(months),
            "Entretien et réparations": zeros(months),
            "Assurance propriétaire": zeros(months),
            "Gestion locative": zeros(months),
            "Garantie loyers impayés": zeros(months),
            "Charges complémentaires": zeros(months),
            "Charges pendant la vacance": zeros(months)
        };

        const initialExit = exitComponents(
            p,
            acq.market,
            acq.debt
        ).net;

        terminal[0] = initialExit;

        const initialGain = initialExit - acq.equity;

        vanSeries[0] = initialGain;

        const events = [
            [p.exceptional_year, p.exceptional],
            ...p.capex_events
        ];

        let cumulativeEffort = 0;
        let cumulativeDistributions = 0;
        let discountedCashflow = 0;

        const discountFactor =
            1 + monthlyRate(p.required_return);

        for (let i = 0; i < months; i++) {

            const t = i + 1;
            const year = Math.floor(i / 12);

            const rentIndex =
                (1 + p.rent_growth / 100) ** year;

            const costIndex =
                (1 + p.cost_growth / 100) ** year;

            potential[i] = p.rent * rentIndex;

            rents[i] =
                potential[i] * occupancy[i];

            const empty = 1 - occupancy[i];

            details["Copropriété non récupérable"][i] =
                p.charges * costIndex;

            details["Taxe foncière"][i] =
                p.tax / 12 * costIndex;

            details["Entretien et réparations"][i] =
                p.upkeep / 12 * costIndex;

            details["Assurance propriétaire"][i] =
                p.pno / 12 * costIndex;

            details["Gestion locative"][i] =
                rents[i] * p.management / 100;

            details["Garantie loyers impayés"][i] =
                rents[i] * p.gli / 100;

            details["Charges complémentaires"][i] =
                p.extra_annual / 12 * costIndex;

            details["Charges pendant la vacance"][i] =
                p.vacancy_charges * empty * costIndex;

            opex[i] = sum(
                Object.values(details)
                    .map(series => series[i])
            );

            // Travaux futurs saisis en euros nominaux
            // à la date prévue de leur réalisation.

            capex[i] = sum(
                events
                    .filter(event => event[0] * 12 === t)
                    .map(event => event[1])
            );

            noi[i] = rents[i] - opex[i];

            costs[i] = opex[i] + capex[i];

            cf[i] =
                noi[i] -
                capex[i] -
                loan.service[i];

            value[i] =
                acq.market *
                (1 + p.growth / 100) ** (t / 12);

            const exit = exitComponents(
                p,
                value[i],
                loan.balance[t]
            );

            terminal[t] = exit.net;
            saleFees[i] = exit.sale_fee;
            penalties[i] = exit.ira;

            efforts[i] = Math.max(0, -cf[i]);

            distributions[i] = Math.max(0, cf[i]);

            cumulativeEffort += efforts[i];

            cumulativeDistributions += distributions[i];

            personalSeries[i] =
                acq.equity + cumulativeEffort;

            distributionsSeries[i] =
                cumulativeDistributions;

            paidSeries[i] =
                personalSeries[i] +
                (p.sell ? Math.max(0, -exit.net) : 0);

            receivedSeries[i] =
                cumulativeDistributions +
                (p.sell ? Math.max(0, exit.net) : exit.net);

            gainSeries[i] =
                receivedSeries[i] - paidSeries[i];

            // Convention d'affectation des loyers :
            // charges, intérêts, assurance, capital.

            tenantOps[i] = Math.min(
                rents[i],
                costs[i]
            );

            tenantFinance[i] = Math.min(
                Math.max(0, rents[i] - tenantOps[i]),
                loan.interest[i] + loan.insurance[i]
            );

            tenantPrincipal[i] = Math.min(
                Math.max(
                    0,
                    rents[i] -
                    tenantOps[i] -
                    tenantFinance[i]
                ),
                loan.principal[i]
            );

            ownerOps[i] =
                costs[i] - tenantOps[i];

            ownerFinance[i] =
                loan.interest[i] +
                loan.insurance[i] -
                tenantFinance[i];

            ownerPrincipal[i] =
                loan.principal[i] -
                tenantPrincipal[i];

            assert(
                close(
                    ownerOps[i] +
                    ownerFinance[i] +
                    ownerPrincipal[i],
                    efforts[i]
                ),
                "Ventilation des efforts incohérente."
            );

            assert(
                close(
                    tenantOps[i] +
                    tenantFinance[i] +
                    tenantPrincipal[i] +
                    distributions[i],
                    rents[i]
                ),
                "Ventilation des loyers incohérente."
            );

            discountedCashflow +=
                cf[i] / discountFactor ** t;

            vanSeries[t] =
                -acq.equity +
                discountedCashflow +
                terminal[t] / discountFactor ** t;
        }


        /* ---------------------------------------------
           Réconciliation économique
           --------------------------------------------- */

        const s = series => sum(series.slice(0, k));

        const j = k - 1;

        const groups = {

            "Acquisition": [
                ["Frais d'acquisition", acq.notary],
                ["Travaux initiaux", p.works],
                ["Mobilier et équipements", p.furniture],
                ["Frais d'agence", p.agency]
            ],

            "Financement": [
                ["Frais bancaires et garantie", p.bank],
                ["Intérêts payés", s(loan.interest)],
                ["Assurance emprunteur", s(loan.insurance)]
            ],

            "Détention et occupation":
                Object.entries(details).map(
                    ([label, series]) => [label, s(series)]
                ),

            "Dépenses exceptionnelles": [
                ["Travaux exceptionnels", s(capex)]
            ]

        };

        if (p.sell) {

            groups["Revente"] = [
                ["Frais de cession", saleFees[j]],
                ["Remboursement anticipé", penalties[j]]
            ];
        }

        const costTotal = sum(
            Object.values(groups)
                .flat()
                .map(row => row[1])
        );

        const economicGain =
            value[j] -
            p.price +
            s(rents) -
            costTotal;

        assert(
            close(economicGain, gainSeries[j]),
            "Réconciliation économique impossible."
        );


        /* ---------------------------------------------
           Flux investisseurs et flux économiques
           --------------------------------------------- */

        const flows = [
            -acq.equity,
            ...cf.slice(0, k)
        ];

        flows[k] += terminal[k];

        const assetFlows = [
            -acq.acquisition_cost,
            ...noi.slice(0, k).map(
                (amount, i) => amount - capex[i]
            )
        ];

        assetFlows[k] += value[j] - saleFees[j];

        assert(
            close(sum(flows), economicGain),
            "Les flux et l'enrichissement divergent."
        );

        const irrResult = irrStatus(flows);

        const assetIrr = irr(assetFlows);

        const fullGain = [
            initialGain,
            ...gainSeries
        ];

        const breakEvenIndex = fullGain.findIndex(
            gain => gain >= -1e-7
        );

        let stableBreakEven = 0;

        fullGain.forEach((gain, index) => {

            if (gain < -1e-7) {
                stableBreakEven = index + 1;
            }
        });

        if (stableBreakEven >= fullGain.length) {
            stableBreakEven = null;
        }


        /* ---------------------------------------------
           Agrégation annuelle
           --------------------------------------------- */

        const annual = [];

        for (let year = 1; year <= limit; year++) {

            const start = (year - 1) * 12;
            const end = year * 12;

            const ys = series =>
                sum(series.slice(start, end));

            annual.push({

                year,

                rent: ys(rents),
                potential_rent: ys(potential),

                operating_costs: ys(opex),
                exceptional: ys(capex),

                noi: ys(noi),

                principal: ys(loan.principal),
                interest: ys(loan.interest),
                insurance: ys(loan.insurance),

                debt_service: ys(loan.service),

                cashflow: ys(cf),

                remaining: loan.balance[end],

                value: value[end - 1],

                gain: gainSeries[end - 1],

                terminal: terminal[end],

                van: vanSeries[end]

            });
        }


        /* ---------------------------------------------
           Indicateurs financiers
           --------------------------------------------- */

        const firstNoi = sum(noi.slice(0, 12));

        const firstService =
            sum(loan.service.slice(0, 12));

        const firstRent = sum(rents.slice(0, 12));

        const firstCf = sum(cf.slice(0, 12));

        const afterLoan = acq.debt > EPS
            ? p.years * 12
            : 0;

        const postCf = afterLoan + 12 <= months
            ? mean(cf.slice(afterLoan, afterLoan + 12))
            : null;

        const realIrr = irrResult.rate === null
            ? null
            : (
                (1 + irrResult.rate / 100) /
                (1 + p.inflation / 100) - 1
            ) * 100;

        return {

            ...acq,

            inputs: p,
            limit,

            payment: loan.payment,

            ins: acq.debt * p.insurance / 1200,

            cf_month: firstCf / 12,

            recurring_cf: mean(
                cf.slice(0, 12).map(
                    (amount, i) => amount + capex[i]
                )
            ),

            principal_first_year:
                mean(loan.principal.slice(0, 12)),

            first_interest:
                mean(loan.interest.slice(0, 12)),

            first_ins:
                mean(loan.insurance.slice(0, 12)),

            first_service: firstService,

            base_cost: sum(opex.slice(0, 12)),

            noi: firstNoi,

            gross_yield: acq.total > EPS
                ? p.rent * 12 / acq.total * 100
                : null,

            net_yield: acq.acquisition_cost > EPS
                ? firstNoi / acq.acquisition_cost * 100
                : null,

            cap_rate: acq.market > EPS
                ? firstNoi / acq.market * 100
                : null,

            operating_margin:
                ratio(firstNoi, firstRent),

            debt_yield: acq.debt > EPS
                ? firstNoi / acq.debt * 100
                : null,

            dscr: ratio(firstNoi, firstService),

            ltv: acq.market > EPS
                ? acq.debt / acq.market * 100
                : null,

            ltc: acq.total > EPS
                ? acq.debt / acq.total * 100
                : null,

            cash_on_cash: acq.equity > EPS
                ? firstCf / acq.equity * 100
                : null,

            self_financing: (
                s(costs) + s(loan.service)
            ) > EPS
                ? s(rents) /
                  (s(costs) + s(loan.service)) * 100
                : null,

            groups,

            cost_total: costTotal,
            economic_gain: economicGain,

            property_equity:
                value[j] - loan.balance[k],

            rent_total: s(rents),

            principal_paid: s(loan.principal),

            interest_paid: s(loan.interest),

            insurance_paid: s(loan.insurance),

            interest_contract: Math.max(
                0,
                loan.payment * p.years * 12 -
                acq.debt
            ),

            insurance_contract:
                sum(loan.insurance),

            remaining: loan.balance[k],

            value: value[j],

            sale_fee: saleFees[j],

            ira: penalties[j],

            exit: terminal[k],

            paid: paidSeries[j],

            received: receivedSeries[j],

            effort: s(efforts),

            distributions: s(distributions),

            gain: gainSeries[j],

            funding: [
                [
                    "Charges et travaux",
                    s(tenantOps),
                    s(ownerOps)
                ],
                [
                    "Intérêts et assurance",
                    s(tenantFinance),
                    s(ownerFinance)
                ],
                [
                    "Capital remboursé",
                    s(tenantPrincipal),
                    s(ownerPrincipal)
                ]
            ],

            tenant_principal: s(tenantPrincipal),

            owner_principal: s(ownerPrincipal),

            tenant_spent:
                s(tenantOps) +
                s(tenantFinance) +
                s(tenantPrincipal),

            irr: irrResult.rate,

            irr_status: irrResult.status,

            asset_irr: assetIrr,

            real_irr: realIrr,

            leverage_spread:
                irrResult.rate !== null &&
                assetIrr !== null
                    ? irrResult.rate - assetIrr
                    : null,

            van: npv(flows, p.required_return),

            real_gain: npv(flows, p.inflation),

            multiple: ratio(
                receivedSeries[j],
                paidSeries[j]
            ),

            flows,
            asset_flows: assetFlows,

            annual,

            initial_gain: initialGain,

            initial_exit: initialExit,

            be: breakEvenIndex < 0
                ? null
                : breakEvenIndex,

            stable: stableBreakEven,

            post_cf: postCf,

            worst_effort:
                Math.max(...efforts.slice(0, k)),

            worst_month:
                Math.min(...cf.slice(0, k)),

            potential_series: potential,

            occupancy_series: occupancy,

            rent_series: rents,

            costs_series: costs,

            opex_series: opex,

            capex_series: capex,

            noi_series: noi,

            service_series: loan.service,

            principal_series: loan.principal,

            interest_series: loan.interest,

            insurance_series: loan.insurance,

            balance: loan.balance,

            cf,

            value_series: value,

            terminal_series: terminal,

            gain_series: gainSeries,

            paid_series: paidSeries,

            received_series: receivedSeries,

            personal_series: personalSeries,

            distributions_series: distributionsSeries,

            van_series: vanSeries,

            operating_detail: details,

            property_series: value.map(
                (amount, i) =>
                    amount - loan.balance[i + 1]
            )

        };
    }


    /* =====================================================
       10 — COMPTE D'EXPLOITATION PAR PÉRIODE
       ===================================================== */

    function periodStatement(
        input,
        result,
        period = "monthly"
    ) {

        const p = normalize(input);

        const months = period === "cumulative"
            ? p.horizon * 12
            : 12;

        const divisor = period === "monthly"
            ? 12
            : 1;

        const s = series =>
            sum(series.slice(0, months)) / divisor;

        const potential = s(result.potential_series);
        const rent = s(result.rent_series);

        const opex = s(result.opex_series);
        const capex = s(result.capex_series);

        const principal = s(result.principal_series);
        const interest = s(result.interest_series);
        const insurance = s(result.insurance_series);

        const noi = rent - opex;

        const service =
            principal + interest + insurance;

        const cash = noi - capex - service;

        assert(
            close(cash, s(result.cf)),
            "Compte d'exploitation incohérent."
        );

        return {

            period,
            months,

            potential,
            vacancy: potential - rent,
            rent,

            expenses: Object.entries(
                result.operating_detail
            ).map(
                ([label, series]) => [label, s(series)]
            ),

            opex,
            noi,
            capex,

            principal,
            interest,
            insurance,

            service,
            cash,

            margin: ratio(noi, rent),

            dscr: ratio(noi, service)

        };
    }


    /* =====================================================
       11 — ORIGINE ÉCONOMIQUE DU GAIN
       ===================================================== */

    function economicBridge(input, result) {

        const p = normalize(input);

        const rows = [

            [
                "Variation de la valeur du bien",
                result.value - p.price
            ],

            [
                "Loyers encaissés",
                result.rent_total
            ]

        ];

        for (
            const [label, costs] of
            Object.entries(result.groups)
        ) {

            rows.push([
                label,
                -sum(costs.map(row => row[1]))
            ]);
        }

        const total = sum(
            rows.map(row => row[1])
        );

        assert(
            close(total, result.gain),
            "Origine économique du gain incohérente."
        );

        return {

            rows,

            positive: sum(
                rows.map(row => Math.max(0, row[1]))
            ),

            negative: sum(
                rows.map(row => Math.min(0, row[1]))
            ),

            total

        };
    }


    /* =====================================================
       12 — IMMOBILIER OU PLACEMENT FINANCIER
       ===================================================== */

    function actualCapitalComparison(
        input,
        result,
        annualRate = input.savings_rate ?? 0
    ) {

        const p = normalize(input);

        const k = p.horizon * 12;

        const factor = 1 + monthlyRate(annualRate);

        let alternative = result.equity;
        let investedSurplus = 0;
        let contributions = 0;

        const alternativeSeries = [alternative];

        const propertySeries = [
            result.initial_exit
        ];

        for (let i = 0; i < k; i++) {

            const deficit = Math.max(
                0,
                -result.cf[i]
            );

            const surplus = Math.max(
                0,
                result.cf[i]
            );

            alternative =
                alternative * factor + deficit;

            investedSurplus =
                investedSurplus * factor + surplus;

            contributions += deficit;

            alternativeSeries.push(alternative);

            propertySeries.push(
                result.terminal_series[i + 1] +
                investedSurplus
            );
        }

        const extra = p.sell
            ? Math.max(0, -result.exit)
            : 0;

        alternative += extra;

        const propertyNet = result.exit + extra;

        const propertyWealth =
            propertyNet + investedSurplus;

        const difference =
            propertyWealth - alternative;

        const contributed =
            result.equity +
            contributions +
            extra;

        const expected =
            npv(result.flows, annualRate) *
            factor ** k;

        assert(
            close(difference, expected),
            "Comparaison patrimoniale incohérente."
        );

        alternativeSeries[k] = alternative;
        propertySeries[k] = propertyWealth;

        return {

            rate: annualRate,
            horizon: p.horizon,

            initial: result.equity,

            contributed,

            monthly_effort: contributions / k,

            extra,

            property_net: propertyNet,

            invested_surplus: investedSurplus,

            property_wealth: propertyWealth,

            alternative,

            difference,

            property_gain:
                propertyWealth - contributed,

            alternative_gain:
                alternative - contributed,

            alternative_series: alternativeSeries,

            property_series: propertySeries

        };
    }


    /* =====================================================
       13 — SITUATION FINANCIÈRE PERSONNELLE
       ===================================================== */

    function personalBudget(input, result) {

        const p = normalize(input);

        const housing =
            p.housing_rent +
            p.housing_charges +
            p.housing_energy +
            p.housing_insurance;

        const disposableIncome =
            p.salary - p.tax_income;

        const savingsBefore =
            disposableIncome -
            p.living -
            p.other_loans -
            housing;

        const savingsAfter =
            savingsBefore + result.cf_month;

        const remainingLiquidity =
            p.initial_liquidity - result.equity;

        return {

            salary: p.salary,

            tax_income: p.tax_income,

            disposable_income: disposableIncome,

            living: p.living,

            housing,

            other_loans: p.other_loans,

            savings_before: savingsBefore,

            project_cashflow: result.cf_month,

            savings_after: savingsAfter,

            annual_savings_after:
                savingsAfter * 12,

            initial_liquidity:
                p.initial_liquidity,

            equity: result.equity,

            remaining_liquidity:
                remainingLiquidity,

            minimum_reserve:
                p.minimum_reserve,

            available_liquidity:
                remainingLiquidity -
                p.minimum_reserve

        };
    }


    /* =====================================================
       14 — CAPACITÉ D'EMPRUNT
       ===================================================== */

    // Mensualité équivalente aux charges annuelles maximales sur la durée
    // restante du prêt. Les échéances incluent capital, intérêts et assurance.
    // Avec les prêts amortissables de LOLA (assurance constante ou décroissante),
    // la première période de 12 mois est normalement la plus coûteuse.
    function maximumAnnualPayment(serviceSeries, startMonth = 0) {
        let maximum = 0;
        // Fenêtres annuelles à partir de la date d'évaluation bancaire.
        for (let i = startMonth; i < serviceSeries.length; i += 12) {
            maximum = Math.max(maximum, sum(serviceSeries.slice(i, i + 12)) / 12);
        }
        return maximum;
    }

    function borrowingCapacity(
        income,
        existingDebtPayments,
        rentalIncome,
        rentShare,
        maxDebtRatio,
        years,
        rate,
        insurance
    ) {

        const recognizedRent =
            rentalIncome * rentShare / 100;

        const recognizedIncome =
            income + recognizedRent;

        const debtLimit =
            recognizedIncome * maxDebtRatio / 100;

        const availablePayment = Math.max(
            0,
            debtLimit - existingDebtPayments
        );

        // Assurance sur capital initial.
        // Calcul indicatif de capacité bancaire.

        const unitLoan = loanSchedule(
            1,
            years,
            rate,
            insurance,
            false,
            1
        );

        const unitPayment = unitLoan.service[0];

        const capital = unitPayment > EPS
            ? availablePayment / unitPayment
            : 0;

        return {

            income: recognizedIncome,

            recognized_rent: recognizedRent,

            debt_limit: debtLimit,

            existing_payments: existingDebtPayments,

            gross_rental_income: rentalIncome,

            remaining_payment: availablePayment,

            debt_ratio: recognizedIncome > EPS
                ? existingDebtPayments /
                  recognizedIncome * 100
                : null,

            capital

        };
    }


    /* =====================================================
       15 — STRESS TESTS
       ===================================================== */

    function stressCase(input, shock = {}) {

        const p = normalize(input);

        const rentCut = Number(shock.rent_cut ?? 0);
        const costUp = Number(shock.cost_up ?? 0);
        const exitCut = Number(shock.exit_cut ?? 0);

        const works = Number(shock.works ?? 0);

        const start = Number(shock.start ?? 0);
        const months = Number(shock.months ?? 0);

        assert(
            rentCut >= 0 && rentCut <= 100 &&
            costUp >= 0 &&
            exitCut >= 0 && exitCut < 100 &&
            works >= 0,
            "Hypothèses de stress invalides."
        );

        assert(
            Number.isInteger(start) &&
            Number.isInteger(months) &&
            start >= 0 &&
            start < p.horizon * 12 &&
            months >= 0 &&
            start + months <= p.horizon * 12,
            "Calendrier de stress invalide."
        );

        const factor = 1 + costUp / 100;

        const q = {

            ...p,

            rent: p.rent * (1 - rentCut / 100),

            charges: p.charges * factor,
            tax: p.tax * factor,
            upkeep: p.upkeep * factor,
            pno: p.pno * factor,

            extra_annual:
                p.extra_annual * factor,

            vacancy_charges:
                p.vacancy_charges * factor,

            growth: shock.growth ?? p.growth,

            capex_events: [
                ...p.capex_events,
                [
                    Math.floor(start / 12) + 1,
                    works
                ]
            ]

        };

        // Convention V110 :
        // la décote terminale est répartie
        // sur la trajectoire de valorisation.

        if (exitCut > 0) {

            q.growth = (
                (1 + q.growth / 100) *
                (1 - exitCut / 100) **
                (1 / q.horizon) - 1
            ) * 100;
        }

        return projection(q, {
            outage_start: start,
            outage_months: months
        });
    }

    function personalReserve(cashflows, monthlyBudget) {

        let balance = 0;
        let minimum = 0;

        for (const flow of cashflows) {

            balance += flow + monthlyBudget;

            minimum = Math.min(minimum, balance);
        }

        return Math.max(0, -minimum);
    }

    function riskAnalysis(input, shock = {}) {

        const p = normalize(input);

        const central = projection(p);

        const assumptions = {

            start: 0,
            months: 6,

            rent_cut: 10,
            cost_up: 20,

            works: 15000,
            exit_cut: 15,

            ...shock

        };

        const neutral = {
            start: assumptions.start,
            months: 0
        };

        const variants = [

            [
                "Vacance supplémentaire",
                { months: assumptions.months }
            ],

            [
                "Baisse des loyers",
                { rent_cut: assumptions.rent_cut }
            ],

            [
                "Hausse des charges",
                { cost_up: assumptions.cost_up }
            ],

            [
                "Travaux imprévus",
                { works: assumptions.works }
            ],

            [
                "Décote immobilière",
                { exit_cut: assumptions.exit_cut }
            ]

        ];

        const sensitivity = variants.map(
            ([label, variation]) => {

                const result = stressCase(p, {
                    ...neutral,
                    ...variation
                });

                return {
                    label,
                    van: result.van,
                    delta_van:
                        result.van - central.van,
                    delta_gain:
                        result.gain - central.gain,
                    delta_cashflow:
                        result.cf_month -
                        central.cf_month
                };
            }
        ).sort(
            (a, b) => a.delta_van - b.delta_van
        );

        const prudent = stressCase(p, {

            start: assumptions.start,

            months: Math.floor(
                assumptions.months / 2
            ),

            rent_cut: assumptions.rent_cut / 2,

            cost_up: assumptions.cost_up / 2,

            works: assumptions.works / 3,

            exit_cut: assumptions.exit_cut / 2,

            growth: Math.min(p.growth, 0)

        });

        const degraded = stressCase(
            p,
            assumptions
        );

        const budget = personalBudget(p, central);

        const scenarios = [

            ["Central", central],
            ["Prudent", prudent],
            ["Dégradé", degraded]

        ].map(([label, result]) => ({

            label,

            cashflow: result.cf_month,

            worst_month: result.worst_month,

            irr: result.irr,

            van: result.van,

            gain: result.gain,

            reserve: personalReserve(
                result.cf.slice(0, p.horizon * 12),
                budget.savings_before
            )

        }));

        return {
            assumptions,
            central,
            prudent,
            degraded,
            sensitivity,
            scenarios
        };
    }


    /* =====================================================
       16 — SEUILS DE RENTABILITÉ À LA SORTIE
       ===================================================== */

    function resaleThresholds(input, result) {

        const p = normalize(input);

        const k = p.horizon * 12;

        const cumulativeCashflow =
            sum(result.cf.slice(0, k));

        const penalty = result.ira;

        const saleFactor = p.sell
            ? 1 - p.sale_fee / 100
            : 1;

        if (saleFactor <= EPS) {
            return null;
        }

        const nominalPrice = Math.max(
            0,
            (
                result.equity -
                cumulativeCashflow +
                result.remaining +
                penalty
            ) / saleFactor
        );

        const operatingFlows = [
            -result.equity,
            ...result.cf.slice(0, k)
        ];

        const targetFactor =
            (1 + p.required_return / 100) **
            p.horizon;

        const targetPrice = Math.max(
            0,
            (
                -npv(
                    operatingFlows,
                    p.required_return
                ) * targetFactor +
                result.remaining +
                penalty
            ) / saleFactor
        );

        return {

            nominal_price: nominalPrice,

            target_price: targetPrice,

            current_value: result.value,

            nominal_margin:
                result.value - nominalPrice,

            target_margin:
                result.value - targetPrice,

            nominal_margin_pct:
                result.value > EPS
                    ? (
                        result.value - nominalPrice
                    ) / result.value * 100
                    : null,

            target_margin_pct:
                result.value > EPS
                    ? (
                        result.value - targetPrice
                    ) / result.value * 100
                    : null

        };
    }


    /* =====================================================
       17 — OBJECTIFS D'INVESTISSEMENT
       ===================================================== */

    function objectiveCheck(input, result) {

        const p = normalize(input);

        const checks = [

            {
                label: "Rendement cible",
                value: result.van,
                target: 0,
                passed: result.van >= -0.00001
            },

            {
                label: "Effort mensuel maximal",
                value: Math.max(0, -result.cf_month),
                target: p.effort_target,
                passed:
                    result.cf_month >=
                    -p.effort_target - EPS
            }

        ];

        if (p.equity_target !== null) {

            checks.push({

                label: "Apport maximal",

                value: result.equity,

                target: p.equity_target,

                passed:
                    result.equity <=
                    p.equity_target + EPS

            });
        }

        if (p.gross_yield_target > 0) {

            checks.push({

                label: "Rendement brut minimal",

                value: result.gross_yield,

                target: p.gross_yield_target,

                passed:
                    result.gross_yield !== null &&
                    result.gross_yield >=
                    p.gross_yield_target - EPS

            });
        }

        if (p.require_self_financing) {

            checks.push({

                label: "Autofinancement cumulé",

                value: result.self_financing,

                target: 100,

                passed:
                    sum(
                        result.cf.slice(
                            0,
                            p.horizon * 12
                        )
                    ) >= -EPS

            });
        }

        return {
            checks,
            passed: checks.every(check => check.passed)
        };
    }


    /* =====================================================
       18 — OPTIMISATION ET NÉGOCIATION
       ===================================================== */

    function optimization(input, options = {}) {

        const p = normalize(input);

        const base = projection(p);

        const priceReduction =
            options.price_reduction ?? 10000;

        const rentIncrease =
            options.rent_increase ?? 100;

        const rateReduction =
            options.rate_reduction ?? 0.5;

        const durationIncrease =
            options.duration_increase ?? 5;

        const equityIncrease =
            options.equity_increase ?? 10000;

        const variants = [

            [
                "Négocier le prix d'achat",
                {
                    price: Math.max(
                        0,
                        p.price - priceReduction
                    ),

                    // La valeur de marché ne diminue
                    // pas mécaniquement avec le prix.

                    market_value: base.market,

                    market_before_works:
                        base.market_before_works
                }
            ],

            [
                "Augmenter le loyer",
                {
                    rent: p.rent + rentIncrease
                }
            ],

            [
                "Réduire le taux bancaire",
                {
                    rate: Math.max(
                        0,
                        p.rate - rateReduction
                    )
                }
            ],

            [
                "Allonger la durée du crédit",
                {
                    years: Math.min(
                        50,
                        p.years + durationIncrease
                    )
                }
            ],

            [
                "Augmenter l'apport",
                {
                    equity: p.equity + equityIncrease
                }
            ]

        ];

        return variants.map(([label, changes]) => {

            const result = projection({
                ...p,
                ...changes
            });

            return {

                label,
                changes,

                cashflow: result.cf_month,

                van: result.van,

                equity: result.equity,

                gain: result.gain,

                delta_cashflow:
                    result.cf_month - base.cf_month,

                delta_van:
                    result.van - base.van,

                delta_equity:
                    result.equity - base.equity,

                delta_gain:
                    result.gain - base.gain

            };
        });
    }


    /* =====================================================
       19 — LOYER MINIMAL POUR ATTEINDRE LES OBJECTIFS
       ===================================================== */

    function requiredRent(input) {

        const p = normalize(input);

        function meets(rent) {

            const q = { ...p, rent };

            return objectiveCheck(
                q,
                projection(q)
            ).passed;
        }

        if (meets(0)) {
            return 0;
        }

        // L'apport est indépendant du loyer.
        // Un objectif d'apport incompatible
        // ne peut pas être résolu par le loyer.

        if (
            p.equity_target !== null &&
            acquisition(p).equity > p.equity_target
        ) {
            return null;
        }

        let low = 0;

        let high = Math.max(
            100,
            p.rent * 2
        );

        const ceiling = 10000000;

        high = Math.min(high, ceiling);

        while (!meets(high) && high < ceiling) {
            high = Math.min(ceiling, high * 2);
        }

        if (!meets(high)) {
            return null;
        }

        for (let i = 0; i < 45; i++) {

            const middle = (low + high) / 2;

            if (meets(middle)) {
                high = middle;
            } else {
                low = middle;
            }
        }

        return high;
    }


    /* =====================================================
       20 — RÉSIDENCE PRINCIPALE
       ===================================================== */

    function residenceProjection(
        input,
        occupancyCosts = 0,
        homeInsurance = 0
    ) {

        assert(
            Number.isFinite(occupancyCosts) &&
            occupancyCosts >= 0 &&
            Number.isFinite(homeInsurance) &&
            homeInsurance >= 0,
            "Charges d'occupation invalides."
        );

        const p = normalize({

            ...input,

            rent: 0,
            vacancy: 0,
            letting_delay: 0,

            management: 0,
            gli: 0,
            pno: 0,
            vacancy_charges: 0,

            extra_annual:
                (input.extra_annual ?? 0) +
                occupancyCosts * 12 +
                homeInsurance

        });

        const result = projection(p);

        return {

            ...result,

            owner_out: result.cf.map(
                value => -value
            ),

            occupancy_costs: occupancyCosts,

            home_insurance: homeInsurance

        };
    }


    /* =====================================================
       21 — COMPARAISON DES STRATÉGIES PATRIMONIALES
       ===================================================== */

    function residenceStrategies(
        rentalInput,
        residenceInput,
        options = {}
    ) {

        const p = normalize(rentalInput);

        const hp = normalize({

            ...residenceInput,

            horizon: p.horizon,
            sell: p.sell

        });

        const k = p.horizon * 12;

        const delay = Number(options.delay ?? 5);

        assert(
            Number.isInteger(delay) && delay >= 0,
            "Délai d'acquisition invalide."
        );

        const d = delay * 12;

        const rental = projection(p);

        const residence = residenceProjection(
            hp,
            options.occupancy_costs ?? 0,
            options.home_insurance ?? 0
        );

        const budgetData = personalBudget(p, rental);

        const initial = Number(
            options.initial ??
            p.initial_liquidity
        );

        const budget = Number(
            options.budget ??
            (
                budgetData.disposable_income -
                p.living -
                p.other_loans
            )
        );

        const savingsRate =
            options.savings_rate ?? p.savings_rate;

        const reserve =
            options.minimum_reserve ?? p.minimum_reserve;

        assert(
            Number.isFinite(initial) &&
            initial >= 0 &&
            Number.isFinite(budget) &&
            Number.isFinite(reserve) &&
            reserve >= 0,
            "Ressources personnelles invalides."
        );

        const factor =
            1 + monthlyRate(savingsRate);

        const housing =
            p.housing_rent +
            p.housing_charges +
            p.housing_energy +
            p.housing_insurance;

        const housingSeries = Array.from(
            { length: k },
            (_, i) =>
                housing *
                (1 + p.housing_growth / 100) **
                Math.floor(i / 12)
        );

        let future = null;

        if (d < k) {

            const growth =
                (1 + hp.growth / 100) ** delay;

            const index =
                (1 + hp.cost_growth / 100) ** delay;

            const futureInput = {

                ...hp,

                price: hp.price * growth,

                market_value:
                    residence.market * growth,

                market_before_works:
                    residence.market_before_works *
                    growth,

                works: hp.works * index,

                agency: hp.agency * index,

                furniture: hp.furniture * index,

                bank: hp.bank * index,

                charges: hp.charges * index,

                tax: hp.tax * index,

                upkeep: hp.upkeep * index,

                extra_annual:
                    hp.extra_annual * index,

                acquisition_fee:
                    hp.acquisition_fee === null
                        ? null
                        : hp.acquisition_fee * growth,

                horizon: p.horizon - delay,

                // Conditions futures indépendantes,
                // si renseignées.

                years:
                    options.future_years ?? hp.years,

                rate:
                    options.future_rate ?? hp.rate,

                insurance:
                    options.future_insurance ??
                    hp.insurance,

                equity:
                    options.future_equity ?? hp.equity

            };

            future = residenceProjection(
                futureInput,
                (options.occupancy_costs ?? 0) * index,
                (options.home_insurance ?? 0) * index
            );
        }

        function build(name, withRental, purchaseMonth) {

            const asset = zeros(k + 1);
            const out = [...housingSeries];
            const acquisition = zeros(k + 1);

            if (withRental) {

                acquisition[0] += rental.equity;

                for (let i = 0; i <= k; i++) {
                    asset[i] += rental.terminal_series[i];
                }

                for (let i = 0; i < k; i++) {
                    out[i] -= rental.cf[i];
                }
            }

            if (purchaseMonth !== null) {

                const home = purchaseMonth === 0
                    ? residence
                    : future;

                assert(
                    home !== null,
                    "Acquisition différée hors horizon."
                );

                acquisition[purchaseMonth] += home.equity;

                for (
                    let i = purchaseMonth;
                    i <= k;
                    i++
                ) {

                    asset[i] += home.terminal_series[
                        i - purchaseMonth
                    ];
                }

                for (
                    let i = purchaseMonth;
                    i < k;
                    i++
                ) {

                    out[i] +=
                        home.owner_out[i - purchaseMonth] -
                        housingSeries[i];
                }
            }

            const portfolio = zeros(k + 1);

            portfolio[0] = initial - acquisition[0];

            let firstDeficit = portfolio[0] < -EPS
                ? 0
                : null;

            let firstReserveBreach =
                portfolio[0] < reserve - EPS
                    ? 0
                    : null;

            let shortfall = Math.max(
                0,
                -portfolio[0]
            );

            for (let i = 0; i < k; i++) {

                portfolio[i + 1] =
                    portfolio[i] * factor +
                    budget -
                    out[i] -
                    acquisition[i + 1];

                if (
                    portfolio[i + 1] < -EPS &&
                    firstDeficit === null
                ) {
                    firstDeficit = i + 1;
                }

                if (
                    portfolio[i + 1] < reserve - EPS &&
                    firstReserveBreach === null
                ) {
                    firstReserveBreach = i + 1;
                }

                shortfall = Math.max(
                    shortfall,
                    -portfolio[i + 1]
                );
            }

            const wealth = asset.map(
                (value, i) => value + portfolio[i]
            );

            return {

                name,

                asset,
                out,
                port: portfolio,
                wealth,
                acquisition,

                short: shortfall,

                first: firstDeficit,

                first_reserve_breach:
                    firstReserveBreach,

                feasible:
                    firstDeficit === null &&
                    firstReserveBreach === null,

                loc: withRental,

                when: purchaseMonth,

                final_property: asset[k],

                final_portfolio: portfolio[k],

                final_wealth: wealth[k],

                total_personal_outflow:
                    sum(out) + sum(acquisition),

                monthly_first_year:
                    mean(out.slice(0, 12)),

                monthly_last_year:
                    mean(out.slice(k - 12, k))

            };
        }

        const strategies = {

            A: build(
                "Résidence principale immédiate",
                false,
                0
            ),

            B: build(
                "Investissement locatif + location",
                true,
                null
            )

        };

        if (d < k) {

            strategies.C = build(
                "Investissement locatif puis RP",
                true,
                d
            );

            strategies.D = build(
                "Location puis résidence principale",
                false,
                d
            );
        }

        const alternativeKey =
            options.buy_later && strategies.C
                ? "C"
                : "B";

        const alternative =
            strategies[alternativeKey];

        const eligible = [
            strategies.A,
            alternative
        ].filter(strategy => strategy.feasible);

        eligible.sort(
            (a, b) => b.final_wealth - a.final_wealth
        );

        const winner = eligible[0] ?? null;

        const difference =
            strategies.A.feasible &&
            alternative.feasible
                ? alternative.final_wealth -
                  strategies.A.final_wealth
                : null;

        return {

            strategies,

            rental,
            residence,
            future,

            alternative_key: alternativeKey,

            winner,
            difference,

            initial,
            budget,
            reserve,
            savings_rate: savingsRate,

            horizon: p.horizon

        };
    }


    /* =====================================================
       22 — DIAGNOSTIC FINANCIER GLOBAL
       ===================================================== */

    function analyze(input) {

        const p = normalize(input);

        const result = projection(p);

        const flat = projection({
            ...p,
            growth: 0
        });

        const alternative = actualCapitalComparison(
            p,
            result,
            p.savings_rate
        );

        const personal = personalBudget(p, result);

        const objectives = objectiveCheck(p, result);

        const resale = resaleThresholds(p, result);

        const reserve = personalReserve(
            result.cf.slice(0, p.horizon * 12),
            personal.savings_before
        );

        const borrowing = borrowingCapacity(

            p.salary,

            p.other_loans +
            maximumAnnualPayment(result.service_series),

            // Décote bancaire appliquée au loyer brut contractuel.
            // La vacance et le délai de location restent dans la trésorerie.
            p.rent,

            p.bank_rent_share,

            p.max_debt_ratio,

            p.years,

            p.rate,

            p.insurance

        );

        return {

            inputs: p,

            result,

            flat,

            alternative,

            personal,

            objectives,

            resale,

            borrowing,

            reserve,

            liquidity_margin:
                personal.available_liquidity - reserve,

            economic_bridge:
                economicBridge(p, result),

            monthly:
                periodStatement(p, result, "monthly"),

            annual:
                periodStatement(p, result, "annual"),

            cumulative:
                periodStatement(p, result, "cumulative")

        };
    }


    /* =====================================================
       23 — CONTRÔLES FINANCIERS INTERNES
       ===================================================== */

    function selfTest() {

        const tests = [];

        function check(label, condition) {

            assert(condition, label);

            tests.push({
                label,
                passed: true
            });
        }

        const loan = loanSchedule(
            120000,
            10,
            0,
            0
        );

        check(
            "Crédit sans intérêt",
            close(loan.payment, 1000)
        );

        check(
            "Extinction complète du crédit",
            close(loan.balance[120], 0)
        );

        const example = {

            ...defaults(),

            price: 200000,
            notary: 8,

            equity: 30000,

            rent: 1000,
            years: 20,
            rate: 3.5,
            insurance: 0.25,

            charges: 80,
            tax: 1200,
            upkeep: 300,
            pno: 150,

            growth: 2,
            horizon: 10,
            sale_fee: 5

        };

        const result = projection(example);

        check(
            "Réconciliation des flux",
            close(sum(result.flows), result.gain)
        );

        check(
            "Réconciliation économique",
            close(result.economic_gain, result.gain)
        );

        check(
            "Compte d'exploitation mensuel",
            close(
                periodStatement(
                    example,
                    result
                ).cash,
                result.cf_month
            )
        );

        const alternative = actualCapitalComparison(
            example,
            result,
            5
        );

        check(
            "Équivalence VAN et patrimoine alternatif",
            close(
                alternative.difference,
                npv(result.flows, 5) *
                1.05 ** example.horizon
            )
        );

        const stress = projection(example, {
            outage_start: 0,
            outage_months: 12
        });

        check(
            "Absence de loyers pendant le stress",
            close(
                sum(stress.rent_series.slice(0, 12)),
                0
            )
        );

        const noLoan = projection({

            ...example,

            equity: 1000000

        });

        check(
            "Achat comptant sans dette",
            close(noLoan.debt, 0)
        );

        check(
            "Achat comptant sans intérêts",
            close(noLoan.interest_paid, 0)
        );

        check(
            "TRI annuel sur flux mensuels",
            close(
                irr([
                    -100,
                    ...zeros(11),
                    110
                ]),
                10
            )
        );

        return tests;
    }


    /* =====================================================
       24 — INTERFACE PUBLIQUE DU MOTEUR
       ===================================================== */

    return Object.freeze({

        DEFAULTS,

        defaults,
        normalize,

        sum,
        mean,
        ratio,

        monthlyRate,
        npv,
        irr,
        irrStatus,
        futureValue,

        acquisition,
        loanSchedule,
        occupancySeries,
        exitComponents,

        projection,
        periodStatement,
        economicBridge,

        actualCapitalComparison,

        personalBudget,
        borrowingCapacity,
        maximumAnnualPayment,

        stressCase,
        personalReserve,
        riskAnalysis,

        resaleThresholds,
        objectiveCheck,
        optimization,
        requiredRent,

        residenceProjection,
        residenceStrategies,

        analyze,
        selfTest

    });

})();


// Accessible depuis les autres fichiers JavaScript.

if (typeof window !== "undefined") {
    window.Finance = Finance;
}


// Permet également les tests avec Node.js.

if (typeof module !== "undefined" && module.exports) {
    module.exports = Finance;
}
