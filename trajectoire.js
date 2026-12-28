/* V20 · Une seule série mensuelle pour la synthèse, le rendez-vous et les documents.
   L’exploration ne modifie ni les données enregistrées ni l’horizon des exports. */
"use strict";
window.Trajectoire = (() => {
  const $ = id => document.getElementById(id);
  const limit = a => a.inputs.horizon * 12;

  function curve(a, interactive = false) {
    const values = LolaStudio.seriesOf(a), n = limit(a);
    if (!n || values.length !== n + 1 || !values.every(Number.isFinite)) return "";
    const lo = Math.min(...values, 0), hi = Math.max(...values, 0);
    const x = m => 8 + 484 * m / n;
    const y = v => hi === lo ? 82 : 150 - 138 * (v-lo) / (hi-lo);
    const path = values.map((v,m) => x(m).toFixed(2)+","+y(v).toFixed(2)).join(" ");
    const point = m => `<circle cx="${x(m)}" cy="${y(values[m])}" r="5" fill="#efd4a1" stroke="#432e19"/>`;
    const threshold = a.inputs.sell && a.be != null && a.be <= n ? point(a.be) : "";
    const {duration,signed} = LolaApp.format;
    const title = a.inputs.sell ? "Gain net si revente" : "Gain net sans revente";
    return `<div class="cap-chart" style="position:relative">
      <svg viewBox="0 0 500 190" role="img" style="width:100%;display:block;overflow:visible" aria-label="${title} à ${duration(n)} · ${signed(values[n])}">
        <path d="M8 ${y(0)} H492" stroke="currentColor" opacity=".65" stroke-dasharray="4 5"/>
        <polyline points="${path}" fill="none" stroke="#f4d395" stroke-width="2.6" stroke-linejoin="round"/>
        ${threshold}${point(n)}
        <g class="cap-marker" transform="translate(492 0)"><path d="M0 ${y(values[n])} V161" stroke="currentColor"/>
        <circle cy="${y(values[n])}" r="5.5" fill="currentColor"/></g>
        <g font-size="14" fill="currentColor"><text x="8" y="${y(0)<24?y(0)+18:y(0)-7}">0 €</text>
        <text x="8" y="185">Achat</text><text x="250" y="185" text-anchor="middle">${duration(n/2)}</text>
        <text x="492" y="185" text-anchor="end">${duration(n)}</text></g>
      </svg>
      ${interactive ? `<input aria-label="Explorer le gain mois par mois, sans modifier la durée du projet" type="range" min="0" max="${n}" value="${n}" step="1">` : ""}
    </div>`;
  }

  function draw(d,f) {
    const a=d.result, p=d.inputs, n=limit(a);
    $("panorama20").hidden=!p.price;
    $("summary-title").textContent=[p.city,p.surface?LolaApp.format.number(p.surface)+" m²":""].filter(Boolean).join(" · ") || "Ma synthèse";
    $("cap-context").textContent=p.price ? "Synthèse   /   "+f.duration(n)+"   /   "+
      (p.afterTax ? Fiscality.label(p.fiscal)+" · estimation après impôt" : "Avant impôt") : "";
    if (!p.price) return;
    const host=$("overview-curve"), dates=$("cap-dates");
    const values=LolaStudio.seriesOf(a);
    host.innerHTML=curve(a,true);
    const steps=new Map([[n/2,"Mi-parcours"], [n,f.duration(n)]]);
    if(p.sell && a.be!=null && a.be>0 && a.be<n)steps.set(a.be,"Au seuil");
    dates.innerHTML=[...steps].sort((a,b)=>a[0]-b[0]).map(([m,t])=>
      `<button type="button" data-month="${m}">${t}</button>`).join("");
    const input=host.querySelector("input");
    const line=host.querySelector(".cap-marker");
    const points=host.querySelector("polyline").points;
    function select(m) {
      const t=m===0?"à l’achat":"à "+f.duration(m);
      $("cap-label").textContent=(p.sell?"Gain si revente ":"Gain sans revente ")+t;
      $("kpi-net-wealth").textContent=f.signed(values[m]);
      $("kpi-gain-note").textContent=m===n?"":"Lecture ponctuelle · bilan et exports à "+f.duration(n);
      const pt=points.getItem(m);
      line.setAttribute("transform","translate("+pt.x+" 0)");
      line.querySelector("circle").setAttribute("cy",pt.y);
      line.querySelector("path").setAttribute("d","M0 "+pt.y+" V161");
      input.value=m;
      input.setAttribute("aria-valuetext",t+" · "+f.signed(values[m]));
      for(const b of dates.children)b.setAttribute("aria-pressed",Number(b.dataset.month)===m);
    }
    dates.onclick=e=>{if(e.target.dataset.month)select(Number(e.target.dataset.month));};
    input.oninput=e=>{e.stopPropagation();select(input.valueAsNumber);};
    select(n);
    host.resetHorizon=()=>select(n);
  }

  // Les quatre lectures reprennent les flux non arrondis du même calcul que la fiche.
  function readings(d, budget) {
    const {inputs:p, result:a, personal:h} = d;
    const {money, duration} = LolaApp.format;
    const term = duration(limit(a)), year = a.annual[0];
    const row = (label, amount, total = false) => ({label, amount, total});
    const optional = (label, amount) => Math.abs(amount) >= .005 ? row(label, amount) : null;
    const gap = -a.cf_month - p.effort_target;
    const amount = v => v < .5 ? "moins de 1 €" : money(v);
    const vacancy = p.vacancy ? (p.vacancy_actual ? " La vacance suit le calendrier saisi." : " La vacance est lissée.") : "";
    const monthly = gap > .005 ? "Il faut verser " + amount(gap) + " de plus que le plafond de " +
      money(p.effort_target) + " par mois." : a.cf_month >= 0 ? "Les recettes couvrent les dépenses en moyenne sur l’année." :
      "L’effort moyen respecte le plafond de " + money(p.effort_target) + " par mois.";
    const peak = a.worst_effort > p.effort_target && a.worst_effort + a.cf_month > .005
      ? " Le pic atteint " + money(a.worst_effort) +
        (gap <= .005 ? " pour un plafond de " + money(p.effort_target) : "") + " sur la durée du projet." : "";
    const funding = !a.debt ? "L’achat est entièrement financé par votre apport."
      : !a.equity ? "Le prêt couvre la totalité du coût du projet."
      : "L’apport de " + money(a.equity) + " et le prêt de " + money(a.debt) + " couvrent le coût total.";
    const sale = !p.sell ? "La valeur conservée exclut les frais et impôts de revente."
      : a.be == null || a.be > limit(a) ? "Aucune revente sans perte sur la période."
      : a.be === 0 ? "Une vente immédiate couvrirait la mise."
      : "Première revente sans perte après " + duration(a.be) + ".";
    const savings = !p.initial_liquidity ? "Renseignez vos liquidités pour vérifier la réserve après l’achat."
      : h.available_liquidity < 0 ? "Il manque " + amount(-h.available_liquidity) + " pour préserver votre réserve à l’achat."
      : "La réserve de " + money(p.minimum_reserve) + " est préservée à l’achat.";
    return {
      acquisition: ["01   /   Financement", "Le coût de l’achat", [
        row("Prix d’achat",p.price), optional("Frais de notaire",a.notary), optional("Frais d’agence",p.agency),
        optional("Travaux",p.works), optional("Mobilier",p.furniture), optional("Frais de financement",p.bank),
        row("Coût total",a.total,true)
      ], funding],
      operating: ["02   /   Année 1", "Le mois moyen", [
        row("Loyers encaissés",year.rent/12), optional("Charges",-year.operating_costs/12),
        optional("Travaux ponctuels",-year.exceptional/12), optional("Prêt et assurance",-year.debt_service/12),
        p.afterTax && optional(year.incomeTax<0?"Économie fiscale":"IR et prélèvements sociaux",-year.incomeTax/12),
        row("Solde mensuel",a.cf_month,true)
      ], monthly + peak + vacancy],
      wealth: ["03   /   Horizon de " + term, p.sell ? "Le gain à la revente" : "Le gain sans revente", [
        row(p.sell?"Produit net de cession":"Valeur nette conservée",a.exit), optional("Apport",-a.equity),
        optional("Effort cumulé",-a.effort), optional("Excédents cumulés",a.distributions), row("Gain net",a.gain,true)
      ], sale + " À prix stable, le gain à " + term + " serait de " + money(d.flat.gain) + "."],
      personal: ["04   /   Année 1", "Le budget du foyer", budget ? [
        row("Épargne avant achat",h.savings_before), row("Solde locatif",a.cf_month),
        row("Épargne après achat",h.savings_after,true),
        p.initial_liquidity && row("Liquidités hors réserve à l’achat",h.available_liquidity)
      ] : [], budget ? (h.savings_after<0 ? "Le budget mensuel devient déficitaire. " : "") + savings :
        "Ajoutez vos revenus et vos dépenses pour connaître votre épargne mensuelle après achat."]
    };
  }

  function showReadings(d,budget) {
    const sections = readings(d,budget);
    const {money} = LolaApp.format;
    for (const [id,[caption,title,rows,conclusion]] of Object.entries(sections)) {
      const node = $("brief-"+id);
      // Seuls des libellés internes et des chiffres formatés sont insérés ici.
      const list = rows.filter(Boolean).map(({label,amount,total}) =>
        `<tr${total?' class="brief-total"':""}><th scope="row">${label}</th><td>${money(amount).replace("-","−")}</td></tr>`).join("");
      node.innerHTML = `<div class="brief-index">${caption}</div><h2 id="brief-title-${id}">${title}</h2>
        ${list?`<table aria-labelledby="brief-title-${id}"><tbody>${list}</tbody></table>`:""}<p>${conclusion}</p>`;
    }
    const heading = $("section-personal").querySelector(".question");
    heading.hidden = !budget;
    if (!budget) {
      heading.querySelector("button").setAttribute("aria-expanded","false");
      $("answer-personal").hidden = true;
    }
    $("summary-navigation").querySelector('[data-scroll="section-wealth"]').textContent =
      "Gain à " + LolaApp.format.duration(limit(d.result));
  }


  function metrics(d,budget) {
    showReadings(d,budget);
    const {money,signed,percent,duration}=LolaApp.format;
    const {result:a,inputs:p}=d;
    const term=duration(limit(a));
    const metric=(attr,title,value,note)=>`<button type="button" ${attr}>
      <span>${title}</span><strong>${value}</strong><small>${note}</small></button>`;
    $("key-results").innerHTML=
      metric('data-metric="cashflow"',a.cf_month<0?"Effort mensuel":"Excédent mensuel",money(Math.abs(a.cf_month)),"Année 1")+
      metric('data-metric="irr"',"TRI investisseur",Number.isFinite(a.irr)?percent(a.irr):"Indéterminé","Sur "+term)+
      metric('data-scroll="section-wealth"',"Gain si prix stable",signed(d.flat.gain),"Sur "+term)+
      (budget?metric('data-scroll="section-personal"',"Épargne restante",money(d.personal.savings_after),"Par mois · année 1"):
       metric('data-scroll="section-personal"',"Budget du foyer","À préciser","Renseigner mes revenus →"));
    $("decision-more").querySelector("summary").textContent="Bilan, fiscalité et hypothèses" +
      (p.afterTax && FiscalDecision.needsProvisionReview(p) ? " · Charges récupérables à vérifier" : "");
    $("cap-gross").textContent=percent(a.gross_yield);
    const reached = a.be != null && a.be <= limit(a);
    $("kpi-break-even-note").textContent = reached
      ? (a.be === 0 ? "Revente sans perte" : "Première revente sans perte après") : "Seuil de revente";
    $("kpi-break-even").textContent = reached
      ? (a.be === 0 ? "dès l’achat" : duration(a.be)) + (a.stable!==a.be ? " · perte ultérieure possible." : ".")
      : "non atteint sur "+term+".";
    const action = $("decision-next");
    action.removeAttribute("title");
    if (a.worst_effort>p.effort_target && action.dataset.edit==="effort_target") {
      action.title = "Vérifier le plafond mensuel";
      action.textContent = "L’effort dépasse votre plafond.";
      const gap = -a.cf_month - p.effort_target;
      const note = gap >= .5 ? "En année 1, comptez "+money(gap)+" de plus par mois que prévu."
        : "Le mois le plus coûteux demande "+money(a.worst_effort)+" pour un plafond de "+money(p.effort_target)+".";
      const target = percent(p.required_return);
      $("decision-title").textContent="L’effort dépasse votre plafond.";
      $("decision-note").textContent=note+" "+(Number.isFinite(a.irr)
        ? "Le TRI "+(a.irr<p.required_return?"reste inférieur à":"atteint")+" votre objectif de "+target+"."
        : "Le TRI est indéterminé.");
    }
  }

  function update(d) {
    if(!d.inputs.price)return;
    $("overview-curve").resetHorizon();
    $("summary-title").title=$("summary-title").textContent;
    const hint=$("tax-orientation");
    if (hint.firstElementChild && d.inputs.afterTax && !FiscalDecision.needsProvisionReview(d.inputs)) {
      const el=hint.querySelector("strong");
      if(el) el.textContent="Comparaison fiscale · "+el.textContent;
    }
    const nav=$("summary-navigation");
    for(const b of nav.children){
      const id=b.dataset.scroll.slice(8);
      b.setAttribute("aria-controls", b.dataset.scroll);
      const val=$("answer-value-"+id);
      b.title=val.textContent;
    }
  }

  document.addEventListener("DOMContentLoaded",()=>{
    $("export-analysis").onclick=()=>VillaDocs.openAnalysis();
    const sel=$("cap-topic");
    for (const b of document.querySelectorAll("#topics button"))sel.add(new Option(b.textContent,b.dataset.analysis));
    sel.onchange=()=>LolaApp.showAnalysis(sel.value);
  });
  // Texte de lecture uniquement. Les paramètres saisis et les données de calcul restent exacts.
  function roundRates(root) {
    const scan = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
    const targets = [];
    while (scan.nextNode()) {
      const node = scan.currentNode;
      if (!node.parentElement.closest("svg,select,option,abbr,#summary-title,#project-identity,#vc-matrix thead b") &&
          /\d,\d+\s*%/.test(node.data)) targets.push(node);
    }
    for (const node of targets) {
      const frag = document.createDocumentFragment();
      let start = 0;
      for (const m of node.data.matchAll(/[+−-]?\d+,\d+\s*%/g)) {
        const rate = parseFloat(m[0].replace("−","-").replace(",","."));
        const text = Math.abs(rate)<1 && rate !== 0
          ? (rate<0 ? "entre −1 et 0" : "< 1") : String(Math.sign(rate)*Math.round(Math.abs(rate)));
        const tag = document.createElement("abbr");
        tag.title = m[0];
        tag.setAttribute("aria-label",m[0]);
        tag.textContent = (Number.isInteger(rate) || Math.abs(rate)<1 ? "" : "≈ ") + text + " %";
        frag.append(node.data.slice(start,m.index),tag);
        start = m.index + m[0].length;
      }
      frag.append(node.data.slice(start));
      node.replaceWith(frag);
    }
  }
  return {curve,draw,metrics,readings,update,roundRates};
})();
