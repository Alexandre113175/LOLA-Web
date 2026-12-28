// LOLA • France • paramètres 2026 figés pour la projection (17 décembre 2026).
// Personne physique résidente, un logement ordinaire en direct, activité nouvelle
// au 1er janvier. Les liens de contrôle figurent dans le panneau fiscal.
// CGI 32, 31, 50-0, 39 C, 155 IV, 156 I, 150 U à VC, 1609 nonies G.
// Les flux locatifs restent non arrondis. Le barème IR utilise des arrondis à l’euro. IR estimé et provisions, pas une déclaration.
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
  const regimes = { micro: "Micro-foncier", real: "Foncier réel", bic: "LMNP micro-BIC", lmnp: "LMNP réel" };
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
  // Barème de l'IR liquidé en 2026 sur les revenus 2025. CGI 83, 194, 197.
  // Projection à législation constante, hors cas particuliers et IFI.
  // Service Public F1419, F1989, F2705, F34328, F2329, vérifiés le 17/12/2026.
  const scale = Object.freeze({
    bounds: [0, 11600, 29579, 84577, 181917],
    rates: [0, 11, 30, 41, 45],
    minCosts: 509,
    maxCosts: 14555,
    halfPart: 1807,
    isolated: 4262,
    singleDiscount: 897,
    coupleDiscount: 1483,
    discountRate: 0.4525,
    collection: 61,
    csg: 0.068,
  });
  function household(input) {
    const h = {
      family: "single",
      children: 0,
      period: "annual",
      partner: 0,
      other: 0,
      deductions: 0,
      reductions: 0,
      credits: 0,
      actual: null,
      partnerActual: null,
      ...input,
    };
    if (!["single", "couple", "isolated"].includes(h.family) || !["annual", "monthly"].includes(h.period))
      throw Error("Vérifiez la situation familiale et la période.");
    const couple = h.family === "couple";
    if (!couple) {
      h.partner = 0;
      h.partnerActual = null;
    }
    for (const key of [
      "children",
      "wage",
      "partner",
      "other",
      "deductions",
      "reductions",
      "credits",
      "actual",
      "partnerActual",
    ]) {
      if (h[key] === null && ["actual", "partnerActual"].includes(key)) continue;
      if (typeof h[key] !== "number" || !Number.isFinite(h[key]) || h[key] < 0)
        throw Error("Saisissez des montants positifs ou nuls pour le foyer.");
    }
    if (!Number.isInteger(h.children) || h.children > 20 || (h.family === "isolated" && !h.children))
      throw Error("Précisez le nombre d’enfants à charge exclusive. Un parent isolé en a au moins un.");
    const salary = (amount, actual) => {
      const gross = Math.round(amount * (h.period === "monthly" ? 12 : 1));
      if (actual !== null && actual > gross)
        throw Error("Les frais réels dépassant le salaire sont hors périmètre.");
      const costs =
        actual === null
          ? Math.min(gross, scale.maxCosts, Math.max(scale.minCosts, Math.round(gross * 0.1)))
          : Math.round(actual);
      return { gross, costs, net: gross - costs };
    };
    const first = salary(h.wage, h.actual),
      second = salary(h.partner, h.partnerActual);
    const professional = first.net + second.net;
    const income = Math.round(professional + h.other - h.deductions);
    if (income < 0) throw Error("Le déficit global antérieur au projet n’est pas couvert.");
    const adults = couple ? 2 : 1,
      isolated = h.family === "isolated";
    const parts = adults + Math.min(h.children, 2) / 2 + Math.max(0, h.children - 2) + (isolated ? 0.5 : 0);
    const cap = isolated
      ? scale.isolated + (parts - adults - 1) * 2 * scale.halfPart
      : (parts - adults) * 2 * scale.halfPart;
    return { input: h, first, second, professional, income, parts, adults, cap };
  }
  // L'avantage familial est mesuré en comparant deux liquidations avant décote.
  function incomeTax(home, delta = 0) {
    const income = Math.max(0, Math.round(home.income + delta));
    function progressive(parts) {
      const quotient = income / parts;
      const bands = scale.bounds.map((low, i) => {
        const high = scale.bounds[i + 1] ?? Infinity,
          rate = scale.rates[i];
        const amount = Math.max(0, Math.min(quotient, high) - low) * parts;
        return { low, high, rate, amount, tax: (amount * rate) / 100 };
      });
      return {
        quotient,
        bands,
        rate: bands.filter((b) => b.amount > 0).at(-1)?.rate ?? 0,
        gross: Math.round(bands.reduce((s, b) => s + b.tax, 0)),
      };
    }
    const full = progressive(home.parts),
      ordinary = progressive(home.adults);
    const gross = Math.max(full.gross, ordinary.gross - home.cap);
    const capped = gross > full.gross;
    const discount = Math.min(
      gross,
      Math.max(
        0,
        Math.round(
          (home.adults === 2 ? scale.coupleDiscount : scale.singleDiscount) - gross * scale.discountRate,
        ),
      ),
    );
    const reduction = Math.min(gross - discount, Math.round(home.input.reductions));
    const due = gross - discount - reduction;
    const waived = due < scale.collection ? due : 0;
    const credits = Math.round(home.input.credits);
    const tax = due - waived - credits;
    return {
      income,
      parts: home.parts,
      quotient: full.quotient,
      bands: full.bands,
      rate: capped ? ordinary.rate : full.rate,
      gross,
      uncapped: full.gross,
      capped,
      discount,
      reduction,
      waived,
      credits,
      tax,
      average: income ? (tax * 100) / income : null,
    };
  }
  function config(input) {
    const q = { ...defaults, ...input };
    // Deux honoraires possibles. Les projets antérieurs gardent leur montant commun.
    if (["bic","lmnp"].includes(q.regime) && q.feesByRegime) {
      const cost = q.feesByRegime[q.regime];
      if (!Number.isFinite(cost) || cost < 0) throw Error("Frais de comptabilité invalides.");
      q.accounting = cost;
    }
    // Les sauvegardes sans foyer gardent le mode TMI initial.
    if (q.household) {
      const home = household(q.household);
      q.household = home.input;
      q.tmi = incomeTax(home).rate;
      q.globalIncome = home.income;
      q.professionalIncome = home.professional;
    }
    if (
      (!Object.hasOwn(regimes, q.regime) && !(q.household && q.regime === "")) ||
      ![0, 11, 30, 41, 45].includes(Number(q.tmi)) ||
      q.tmi === "" ||
      q.tmi == null
    )
      throw Error("Choisissez un régime et une tranche marginale.");
    for (const key of Object.keys(defaults).slice(1)) {
      q[key] = Number(q[key]);
      if (!Number.isFinite(q[key]) || q[key] < 0) throw Error("Paramètre fiscal invalide.");
    }
    if (
      q.land > 100 ||
      [q.buildingYears, q.furnitureYears, q.worksYears].some((n) => !Number.isInteger(n) || n < 1)
    )
      throw Error("Vérifiez la part du terrain et les durées d’amortissement.");
    return q;
  }
  // Barème continu par tranches de lissage, pour un cédant unique.
  function surcharge(x) {
    if (x <= 50000) return 0;
    const i = Math.min(4, Math.ceil(x / 50000) - 2);
    return (x * (i + 2)) / 100 - Math.max(0, 60000 + 50000 * i - x) * [0.05, 0.1, 0.15, 0.2, 0.25][i];
  }
  // Cessions à partir du 15/02/2025. Hors résidences services dérogatoires.
  // Immobilier seul, hors mobilier. Frais du vendeur supposés justifiés.
  function sale(price, value, fees, month, recapture = 0) {
    const years = Math.floor(month / 12);
    const basis = price * (1 + rules.purchase + (month > 60 ? rules.works : 0)) - recapture;
    const gross = Math.max(0, value - fees - basis);
    const n = Math.max(0, Math.min(years, 21) - 5);
    const irBase = value <= 15000 || years >= 22 ? 0 : gross * (1 - 0.06 * n);
    const psBase =
      value <= 15000 || years >= 30
        ? 0
        : gross * (1 - 0.0165 * n - (years >= 22 ? 0.016 : 0) - 0.09 * Math.max(0, years - 22));
    const ir = irBase * rules.saleIR,
      ps = psBase * rules.salePS,
      extra = surcharge(irBase);
    return { basis, gross, irBase, psBase, ir, ps, extra, total: ir + ps + extra, recapture };
  }
  // Douze encaissements peuvent donner 15 000,000000000002 € pour 15 000 €.
  // Neutraliser uniquement le bruit numérique, sans arrondir les flux fiscaux.
  function exceeds(amount, limit) {
    return amount - limit > 32 * Number.EPSILON * Math.max(1, Math.abs(limit));
  }
  // Stocks séparés par millésime, les plus anciens sont consommés en premier.
  function ledger(q) {
    let globals = [],
      losses = [],
      pending = [0, 0, 0],
      recapture = 0;
    const receipts = [];
    let realFrom = 0;
    const home = q.household ? household(q.household) : null;
    const baseline = home ? incomeTax(home) : null;
    let previousBase = 0;
    return function year({ year, rent, expenses, interest, assets = [0, 0, 0], works = 0 }) {
      const furnished = ["bic", "lmnp"].includes(q.regime);
      // Scénario facultatif, logement nu unique. CGI art. 32, Service Public F1991.
      // Au premier dépassement après l'an 1, réel pour toute la suite. On garde
      // le même grand livre (notamment la CSG de N-1). Pas de travaux rétroactifs.
      // Contrôler le plafond du foyer à chaque projection, y compris import et optimisation.
      const outside = q.scope === "other" ? Number(q.outside ?? 0) : 0;
      if (q.regime === "micro" && (!Number.isFinite(outside) || outside < 0))
        throw Error("Autres loyers du foyer invalides.");
      const over = q.regime === "micro" && exceeds(rent + outside, rules.bareLimit);
      if (q.scope !== "other" && q.switchReal === true && year > 1 && over && !realFrom) realFrom = year;
      const appliedRegime = realFrom ? "real" : q.regime;
      const warning =
        furnished && exceeds(rent, rules.professional) && exceeds(rent, q.professionalIncome)
          ? "LMP possible. Vérifiez les autres revenus professionnels du foyer. Le LMP est exclu."
          : over && !realFrom
            ? (outside ? "Micro-foncier dépassé avec les autres loyers du foyer (" +
              (rent + outside).toLocaleString("fr-FR",{maximumFractionDigits:2}) +
              " € pour un plafond de 15 000 €). Examinez le réel." : "Micro-foncier dépassé. Simulez le réel.")
            : q.regime === "bic" &&
                receipts.length >= 2 &&
                receipts.slice(-2).every((r) => exceeds(r, rules.furnishedLimit))
              ? "Deux dépassements du micro-BIC. Simulez le réel."
              : "";
      receipts.push(rent);
      losses = losses.filter((x) => year - x.year <= rules.carryYears);
      let base = 0,
        globalCreated = 0,
        global = 0,
        used = 0,
        loss = 0,
        amort = 0;
      let currentSources = [];
      const previous = recapture;
      if (appliedRegime === "micro") base = rent * (1 - rules.bareAllowance);
      else if (q.regime === "bic")
        base = Math.max(0, rent - Math.max(rules.minimumAllowance, rent * rules.furnishedAllowance));
      else {
        const net = rent - expenses - interest - works;
        base = Math.max(0, net);
        const deficit = Math.max(0, -net);
        if (!furnished)
          globalCreated = Math.min(rules.globalLimit, Math.max(0, deficit - Math.max(0, interest - rent)));
        // Le déficit global non absorbé ne devient pas un déficit foncier.
        loss = deficit - globalCreated;
        globals = globals.filter((x) => year - x.year <= 6);
        if (globalCreated) globals.push({ year, amount: globalCreated });
        if (loss) losses.push({ year, amount: loss });
        // Amortissements courants plafonnés au résultat avant reports.
        // Répartition proportionnelle bâtiment / travaux immobilisés / meubles.
        function deduct(pool) {
          const total = pool.reduce((s, x) => s + x, 0);
          const take = Math.min(base, total);
          const part = total ? take / total : 0;
          amort += take;
          recapture += (pool[0] + pool[1]) * part;
          base -= take;
          return pool.map((x) => x * (1 - part));
        }
        const unused = furnished ? deduct(assets) : [0, 0, 0];
        for (const line of losses) {
          const amount = Math.min(base, line.amount);
          used += amount;
          base -= amount;
          line.amount -= amount;
        }
        pending = deduct(pending).map((x, i) => x + unused[i]);
      }
      // Convention N+1 pour la fraction déductible de la CSG payée.
      const csg = home ? Math.min(q.globalIncome + base, Math.round(previousBase * scale.csg)) : 0;
      previousBase = base;
      const sources = [];
      for (const line of globals) {
        const amount = Math.min(Math.max(0, q.globalIncome + base - csg - global), line.amount);
        line.amount -= amount;
        global += amount;
        sources.push({ year: line.year, amount });
      }
      currentSources = sources;
      // Après utilisation des déficits catégoriels, le solde global
      // s'impute sur le revenu disponible. La base PS reste catégorielle.
      const withProject = home ? incomeTax(home, base - global - csg) : null;
      const ir = home ? withProject.tax - baseline.tax : ((base - global) * q.tmi) / 100,
        ps = base * (furnished ? rules.furnishedPS : rules.barePS);
      return {
        year,
        appliedRegime,
        rent,
        base,
        ir,
        ps,
        total: ir + ps,
        global,
        globalCreated,
        currentSources,
        csg,
        baseline,
        withProject,
        globalStock: globals.reduce((s, x) => s + x.amount, 0),
        loss,
        used,
        stock: losses.reduce((s, x) => s + x.amount, 0),
        amort,
        pending: pending.reduce((s, x) => s + x, 0),
        previous,
        recapture,
        warning,
      };
    };
  }
  // Reprise prudente limitée à l'économie d'IR des millésimes encore engagés.
  function reversal(r, year, m, q) {
    const amount = r.currentSources
      .filter((x) => year - x.year < (m === 12 ? 3 : 4))
      .reduce((s, x) => s + x.amount, 0);
    if (!amount) return 0;
    return q.household
      ? incomeTax(household(q.household), r.base - r.global - r.csg + amount).tax - r.withProject.tax
      : (amount * q.tmi) / 100;
  }
  function project(p, rents, opex, loan, excluded) {
    if (!p.fiscal?.regime) throw Error("Choisis le bail et le régime du bien.");
    const q = config(p.fiscal),
      next = ledger(q),
      rows = [],
      taxes = [],
      recoveries = [0],
      rebates = [0];
    const furnished = ["bic", "lmnp"].includes(q.regime);
    let validYears = rents.length / 12;
    const annual = (x, n, y) => (y <= n ? x / n : 0);
    if (q.regime === "real" && q.eligibleWorks > p.works)
      throw Error("Travaux déductibles supérieurs aux travaux saisis.");
    for (let i = 0; i < rents.length; i += 12) {
      const year = i / 12 + 1;
      const sum = (a) => a.slice(i, i + 12).reduce((s, x) => s + x, 0);
      const rent = sum(rents);
      const charges = furnished
        ? (q.provisions * rent) / (p.rent * (1 + p.rent_growth / 100) ** (year - 1) || 1)
        : 0;
      const row = next({
        year,
        rent: rent + charges,
        expenses: sum(opex) - sum(excluded) + (furnished ? charges : 20),
        interest: sum(loan.interest) + sum(loan.insurance),
        works: q.regime === "real" && year === 1 ? q.eligibleWorks : 0,
        assets: [
          annual(p.price * (1 - q.land / 100), q.buildingYears, year),
          annual(p.works, q.worksYears, year),
          annual(p.furniture, q.furnitureYears, year),
        ],
      });
      if (row.warning) {
        if (year <= p.horizon) throw new RangeError("Année " + year + " · " + row.warning);
        validYears = Math.min(validYears, year - 1);
      }
      rows.push(row);
      // Provision uniforme. En cas de sortie anticipée, reprise prudente des
      // économies de déficit non sécurisées, sans reconstitution de reports.
      for (let m = 1; m <= 12; m++) {
        taxes.push(row.total / 12);
        recoveries.push(row.previous + ((row.recapture - row.previous) * m) / 12);
        rebates.push(
          rows
            .slice(m === 12 ? -3 : -4)
            .reduce((s, r) => s + reversal(r, year, m, q) * (r === row ? m / 12 : 1), 0),
        );
      }
    }
    return { rows, taxes, recoveries, rebates, validYears };
  }
  function label(q) {
    return q?.regime === "micro" && q.switchReal === true
      ? "Micro puis réel si dépassement" : regimes[q?.regime] || "";
  }
  return { label, exceeds, rules, scale, household, incomeTax, regimes, defaults, config, ledger, project, sale, surcharge };
})();
if (typeof module !== "undefined") module.exports = Fiscality;
