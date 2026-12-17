// LOLA • France • paramètres 2026 figés pour la projection (17 décembre 2026).
// Personne physique résidente, un logement ordinaire en direct, activité nouvelle
// au 1er janvier. Les liens de contrôle figurent dans le panneau fiscal.
// CGI 32, 31, 50-0, 39 C, 155 IV, 156 I, 150 U à VC, 1609 nonies G.
// Aucun arrondi intermédiaire. IR marginal et provisions, pas une déclaration.
const Fiscality = (() => {
  const rules = Object.freeze({
    bareLimit: 15000,
    furnishedLimit: 83600,
    professional: 23000,
    bareAllowance: 0.3,
    furnishedAllowance: 0.5,
    minimumAllowance: 305,
    globalLimit: 10700,
    carryYears: 10,
    barePS: 0.172,
    furnishedPS: 0.186,
    salePS: 0.172,
    saleIR: 0.19,
    purchase: 0.075,
    works: 0.15,
  });

  const regimes = {
    micro: "Micro-foncier",
    real: "Foncier réel",
    bic: "LMNP micro-BIC",
    lmnp: "LMNP réel",
  };

  const defaults = {
    regime: "",
    tmi: "",
    land: 15,
    buildingYears: 35,
    furnitureYears: 7,
    worksYears: 15,
    eligibleWorks: 0,
    globalIncome: 0,
    professionalIncome: 0,
    cfe: 0,
    accounting: 0,
    provisions: 0,
  };

  function config(input) {
    const q = { ...defaults, ...input };

    if (
      !Object.hasOwn(regimes, q.regime) ||
      ![0, 11, 30, 41, 45].includes(Number(q.tmi)) ||
      q.tmi === "" ||
      q.tmi == null
    )
      throw Error("Choisissez un régime et une tranche marginale.");

    for (const key of Object.keys(defaults).slice(1)) {
      q[key] = Number(q[key]);

      if (!Number.isFinite(q[key]) || q[key] < 0)
        throw Error("Paramètre fiscal invalide.");
    }

    if (
      q.land > 100 ||
      [q.buildingYears, q.furnitureYears, q.worksYears].some(
        (n) => !Number.isInteger(n) || n < 1
      )
    )
      throw Error(
        "Vérifiez la part du terrain et les durées d’amortissement."
      );

    return q;
  }

  // Barème continu par tranches de lissage, pour un cédant unique.
  function surcharge(x) {
    if (x <= 50000) return 0;

    const i = Math.min(4, Math.ceil(x / 50000) - 2);

    return (
      (x * (i + 2)) / 100 -
      Math.max(0, 60000 + 50000 * i - x) *
        [0.05, 0.1, 0.15, 0.2, 0.25][i]
    );
  }

  // Cessions à partir du 15/02/2025.
  // Hors résidences services dérogatoires.
  // Immobilier seul, hors mobilier.
  // Frais du vendeur supposés justifiés.
  function sale(price, value, fees, month, recapture = 0) {
    const years = Math.floor(month / 12);

    const basis =
      price * (1 + rules.purchase + (month > 60 ? rules.works : 0)) -
      recapture;

    const gross = Math.max(0, value - fees - basis);

    const n = Math.max(0, Math.min(years, 21) - 5);

    const irBase =
      value <= 15000 || years >= 22
        ? 0
        : gross * (1 - 0.06 * n);

    const psBase =
      value <= 15000 || years >= 30
        ? 0
        : gross *
          (1 -
            0.0165 * n -
            (years >= 22 ? 0.016 : 0) -
            0.09 * Math.max(0, years - 22));

    const ir = irBase * rules.saleIR,
      ps = psBase * rules.salePS,
      extra = surcharge(irBase);

    return {
      basis,
      gross,
      irBase,
      psBase,
      ir,
      ps,
      extra,
      total: ir + ps + extra,
      recapture,
    };
  }

  // Stocks séparés par millésime.
  // Les plus anciens sont consommés en premier.
  function ledger(q) {
    let globals = [],
      losses = [],
      pending = [0, 0, 0],
      recapture = 0;

    const receipts = [];

    return function year({
      year,
      rent,
      expenses,
      interest,
      assets = [0, 0, 0],
      works = 0,
    }) {
      const furnished = ["bic", "lmnp"].includes(q.regime);

      const warning =
        furnished &&
        rent > rules.professional &&
        rent > q.professionalIncome
          ? "LMP possible. Vérifiez les autres revenus professionnels du foyer. Le LMP est exclu."
          : q.regime === "micro" && rent > rules.bareLimit
            ? "Micro-foncier dépassé. Simulez le réel."
            : q.regime === "bic" &&
                receipts.length >= 2 &&
                receipts
                  .slice(-2)
                  .every((r) => r > rules.furnishedLimit)
              ? "Deux dépassements du micro-BIC. Simulez le réel."
              : "";

      receipts.push(rent);

      losses = losses.filter(
        (x) => year - x.year <= rules.carryYears
      );

      let base = 0,
        globalCreated = 0,
        global = 0,
        used = 0,
        loss = 0,
        amort = 0;

      let currentSources = [];

      const previous = recapture;

      if (q.regime === "micro")
        base = rent * (1 - rules.bareAllowance);

      else if (q.regime === "bic")
        base = Math.max(
          0,
          rent -
            Math.max(
              rules.minimumAllowance,
              rent * rules.furnishedAllowance
            )
        );

      else {
        const net = rent - expenses - interest - works;

        base = Math.max(0, net);

        const deficit = Math.max(0, -net);

        if (!furnished)
          globalCreated = Math.min(
            rules.globalLimit,
            Math.max(
              0,
              deficit - Math.max(0, interest - rent)
            )
          );

        // Le déficit global non absorbé ne devient pas
        // un déficit foncier.
        loss = deficit - globalCreated;

        globals = globals.filter(
          (x) => year - x.year <= 6
        );

        if (globalCreated)
          globals.push({
            year,
            amount: globalCreated,
          });

        if (loss)
          losses.push({
            year,
            amount: loss,
          });

        // Amortissements courants plafonnés au résultat
        // avant reports.
        // Répartition proportionnelle bâtiment /
        // travaux immobilisés / meubles.
        function deduct(pool) {
          const total = pool.reduce(
            (s, x) => s + x,
            0
          );

          const take = Math.min(base, total);

          const part = total ? take / total : 0;

          amort += take;

          recapture += (pool[0] + pool[1]) * part;

          base -= take;

          return pool.map(
            (x) => x * (1 - part)
          );
        }

        const unused = furnished
          ? deduct(assets)
          : [0, 0, 0];

        for (const line of losses) {
          const amount = Math.min(
            base,
            line.amount
          );

          used += amount;
          base -= amount;
          line.amount -= amount;
        }

        pending = deduct(pending).map(
          (x, i) => x + unused[i]
        );
      }

      const sources = [];

      for (const line of globals) {
        const amount = Math.min(
          Math.max(
            0,
            q.globalIncome + base - global
          ),
          line.amount
        );

        line.amount -= amount;

        global += amount;

        sources.push({
          year: line.year,
          amount,
        });
      }

      currentSources = sources;

      // Après utilisation des déficits catégoriels,
      // le solde global s'impute sur le revenu disponible.
      // La base PS reste catégorielle.
      const ir =
          ((base - global) * q.tmi) / 100,

        ps =
          base *
          (furnished
            ? rules.furnishedPS
            : rules.barePS);

      return {
        year,
        rent,
        base,
        ir,
        ps,
        total: ir + ps,
        global,
        globalCreated,
        currentSources,

        globalStock: globals.reduce(
          (s, x) => s + x.amount,
          0
        ),

        loss,
        used,

        stock: losses.reduce(
          (s, x) => s + x.amount,
          0
        ),

        amort,

        pending: pending.reduce(
          (s, x) => s + x,
          0
        ),

        previous,
        recapture,
        warning,
      };
    };
  }

  function project(p, rents, opex, loan, excluded) {
    const q = config(p.fiscal),
      next = ledger(q),
      rows = [],
      taxes = [],
      recoveries = [0],
      rebates = [0];

    const furnished = ["bic", "lmnp"].includes(
      q.regime
    );

    let validYears = rents.length / 12;

    const annual = (x, n, y) =>
      y <= n ? x / n : 0;

    if (
      q.regime === "real" &&
      q.eligibleWorks > p.works
    )
      throw Error(
        "Travaux déductibles supérieurs aux travaux saisis."
      );

    for (let i = 0; i < rents.length; i += 12) {
      const year = i / 12 + 1;

      const sum = (a) =>
        a
          .slice(i, i + 12)
          .reduce((s, x) => s + x, 0);

      const rent = sum(rents);

      const charges = furnished
        ? (q.provisions * rent) /
          (p.rent *
            (1 + p.rent_growth / 100) **
              (year - 1) || 1)
        : 0;

      const row = next({
        year,

        rent: rent + charges,

        expenses:
          sum(opex) -
          sum(excluded) +
          (furnished ? charges : 20),

        interest:
          sum(loan.interest) +
          sum(loan.insurance),

        works:
          q.regime === "real" && year === 1
            ? q.eligibleWorks
            : 0,

        assets: [
          annual(
            p.price * (1 - q.land / 100),
            q.buildingYears,
            year
          ),

          annual(
            p.works,
            q.worksYears,
            year
          ),

          annual(
            p.furniture,
            q.furnitureYears,
            year
          ),
        ],
      });

      if (row.warning) {
        if (year <= p.horizon)
          throw new RangeError(
            "Année " + year + " · " + row.warning
          );

        validYears = Math.min(
          validYears,
          year - 1
        );
      }

      rows.push(row);

      // Provision uniforme.
      // En cas de sortie anticipée, reprise prudente
      // des économies de déficit non sécurisées,
      // sans reconstitution de reports.
      for (let m = 1; m <= 12; m++) {
        taxes.push(row.total / 12);

        recoveries.push(
          row.previous +
            ((row.recapture - row.previous) * m) /
              12
        );

        rebates.push(
          rows
            .slice(m === 12 ? -3 : -4)
            .reduce(
              (s, r) =>
                s +
                ((r.currentSources
                  .filter(
                    (x) =>
                      year - x.year <
                      (m === 12 ? 3 : 4)
                  )
                  .reduce(
                    (u, x) => u + x.amount,
                    0
                  ) *
                  q.tmi) /
                  100) *
                  (r === row ? m / 12 : 1),
              0
            )
        );
      }
    }

    return {
      rows,
      taxes,
      recoveries,
      rebates,
      validYears,
    };
  }

  return {
    rules,
    regimes,
    defaults,
    config,
    ledger,
    project,
    sale,
    surcharge,
  };
})();

if (typeof module !== "undefined")
  module.exports = Fiscality;
