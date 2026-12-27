/* LOLA V17 · Comparaisons sans mutation. Seuls Finance et Fiscality calculent
   les flux. Les lectures fiscales neutralisent les écarts de frais comptables.
   La lecture économique conserve les frais propres à chaque régime. */
"use strict";
const FiscalDecision = (() => {
  const furnished = key => ["lmnp", "bic"].includes(key);
  const keys = key => furnished(key) ? ["bic", "lmnp"] : ["micro", "real"];
  const firstYearOver = (annual, horizon, outside = 0) =>
    annual.slice(0,horizon).find(y => Fiscality.exceeds(y.rent + outside, Fiscality.rules.bareLimit))?.year || null;

  function checks(p, q) {
    const notes = [];
    if (!p.rent) notes.push("Loyer hors charges à préciser.");
    if (!q.household) notes.push("Estimation à tranche fixe, sans recalcul du foyer.");
    if (q.scope === "special") notes.push("Option ou reports antérieurs hors modèle. Vérifiez le régime avec un professionnel.");
    else if (q.scope === "other") notes.push("Activité existante. Les autres revenus locatifs et reports ne sont pas modélisés.");
    else if (q.scope !== "new") notes.push("Éligibilité du foyer et historique locatif à confirmer.");
    if (furnished(q.regime)) {
      if (needsProvisionReview(p)) notes.push("Charges de l’annonce non reprises dans cette ancienne simulation. Revoyez les provisions avant de décider.");
      if (!p.furniture) notes.push("Mobilier à zéro. Vérifiez le coût de l’équipement.");
      if (q.checked !== true) {
        const zero = [!q.provisions && "provisions", !q.cfe && "CFE", !q.accounting && "comptabilité"].filter(Boolean);
        if (zero.length) notes.push("À zéro · " + zero.join(", ") + ".");
        notes.push("Vérifiez les frais et les durées d’amortissement.");
      }
    } else if (p.works && !q.checked) notes.push("Part déductible des travaux à confirmer.");
    return notes;
  }

  function compare(p, q, sameCosts = false) {
    const outcomes = keys(q.regime).map(regime => {
      const fiscal = { ...q, regime, switchReal: regime === "micro" && q.switchReal === true };
      if (sameCosts) delete fiscal.feesByRegime;
      try {
        const normalized = Fiscality.config(fiscal);
        const result = Finance.projection({ ...p, afterTax:true, fiscal:normalized }, {limit:p.horizon});
        if (regime === "micro" && q.scope === "other" && q.outside > 0) {
          const year = firstYearOver(result.annual,p.horizon,q.outside);
          if (year) throw Error("Plafond du foyer dépassé en année " + year + " avec les autres loyers indiqués.");
        }
        return {regime, fiscal:normalized, result};
      } catch (e) {
        return {regime, fiscal, error:e.message};
      }
    });
    const good = outcomes.filter(x => x.result);
    const notes = checks({...p,fiscal:q},q);
    const supported = q.scope !== "other" && q.scope !== "special" && !!p.price && !!p.rent;
    const spread = good.length === 2 ? good[1].result.gain - good[0].result.gain : null;
    const best = spread == null || Math.abs(spread)<0.5 ? null : good[spread>0 ? 1 : 0];
    const goal = x => x.result.van >= -0.00001 && x.result.worst_effort <= p.effort_target + 1e-7;
    const meets = good.filter(goal);
    // Un gain élevé ne prime pas sur une contrainte explicite d'effort et de rendement.
    const preferred = !supported || good.length !== 2 ? null : meets.length === 1 ? meets[0] : best;
    return {outcomes, good, preferred, meets, best, spread, notes, supported};
  }

  function milestones(a) {
    const p = a.inputs, rows = a.ledger.rows.slice(0,p.horizon);
    const events = [];
    const put = (year,kind,value) => events.push({year,kind,value});
    put(1,"start",rows[0].total);
    const first = rows.find(row=>row.total > .005);
    if (first?.year > 1) put(first.year,"positive",first.total);
    const change = rows.find(row=>p.fiscal.regime==="micro" && row.appliedRegime==="real");
    if (change) put(change.year,"regime");
    const ended = rows.find((row,i)=>i && rows[i-1].stock+rows[i-1].globalStock+rows[i-1].pending>.005 &&
      row.stock+row.globalStock+row.pending<.005);
    if (ended) put(ended.year,"stock");
    if (a.debt && p.years < p.horizon) put(p.years,"paid");
    put(p.horizon,p.sell ? "sale":"hold",a.saleTax);
    return events.sort((l,r)=>l.year-r.year);
  }

  // Reprendre une provision d'annonce uniquement si aucune dérogation n'est connue.
  function provision(p) {
    const q = p.fiscal, known = Number.isFinite(p.rentProvision);
    const manual = q?.manualProvision === true ||
      (q?.manualProvision == null && q?.provisions > 0);
    return {manual, value:known && !manual ? p.rentProvision : (q?.provisions || 0)};
  }

  function needsProvisionReview(p) {
    return furnished(p.fiscal?.regime) && provision(p).value !== (p.fiscal.provisions || 0);
  }

  function lab(p, q, v, isFurnished) {
    // Une variante n'écrit ni dans le budget du projet, ni dans le foyer.
    const params = {...p, rent:v.rent, furniture:v.furniture, vacancy:v.vacancy, charges:v.charges};
    const options = {...q, regime:isFurnished?"bic":"micro", cfe:v.cfe || 0, provisions:v.provisions || 0,
      feesByRegime:{bic:v.bic || 0, lmnp:v.lmnp || 0}, checked:false};
    return compare(params,options);
  }
  return {compare,checks,milestones,lab,furnished,keys,firstYearOver,provision,needsProvisionReview};
})();
