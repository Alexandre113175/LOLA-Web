/* Villa Candia · arbitrages à ressources constantes. Les projections immobilières
   restent celles du module concerné. Les versements financiers ont lieu à terme échu. */
"use strict";
window.Villa = (() => {
  const $ = id => document.getElementById(id);
  const esc = s => String(s ?? "").replaceAll("&","&amp;").replaceAll("<","&lt;")
    .replaceAll(">","&gt;").replaceAll('"',"&quot;").replaceAll("'","&#39;");
  const clean = (x,n) => typeof x === "string" ? x.trim().slice(0,n) : "";
  function record(data) {
    if (!data || !Number.isSafeInteger(data.rev) || data.rev < 1 ||
        !/^VC-[A-Z0-9-]{5,32}$/.test(data.ref)) return null;
    return {folder:clean(data.folder,58), series:clean(data.series,60),
      ref:data.ref, rev:data.rev, module:"LOLA"};
  }
  function nextRecord(folder, series, records) {
    const list = records.map(x=>record(x.dossier)).filter(Boolean);
    const previous = list.filter(d=>d.folder===folder && d.series===series)
      .sort((a,b)=>b.rev-a.rev)[0];
    const ref = previous?.ref || ("VC-"+new Date().getFullYear()+"-"+
      Array.from(crypto.getRandomValues(new Uint8Array(4)),x=>x.toString(16).padStart(2,"0")).join("").toUpperCase());
    return {folder,series,ref,rev:(previous?.rev || 0)+1,module:"LOLA"};
  }
  const code = d => d ? d.ref+" · V"+d.rev : "";
  // L'enveloppe disponible exclut la réserve de sécurité. Un solde négatif
  // suspend le résultat, y compris si un excédent ultérieur comblerait le trou.
  function balance(a, initial, monthly, rate) {
    if (![initial,monthly,rate].every(Number.isFinite) || initial<0 || monthly<0 || rate<=-100)
      throw Error("Vérifiez les ressources et le taux annuel.");
    const factor=1+Finance.monthlyRate(rate);
    let account=initial-a.equity, low=account, first=account<-.005?0:null;
    const n=a.inputs.horizon*12;
    for(let i=0;i<n;i++) {
      account=account*(account>0?factor:1)+monthly+a.cf[i];
      low=Math.min(low,account);
      if(first===null && account<-.005) first=i+1;
    }
    const wealth=account+a.exit;
    if(wealth<-.005 && first===null) first=n;
    return {first,low:Math.min(low,wealth),invested:initial+monthly*n,
      account:first===null?account:null, wealth:first===null?wealth:null};
  }
  function forecast(m, options) {
    const {initial,monthly,rate}=options;
    const base=m.columns.map(c=>balance(c.d.result,initial,monthly,rate));
    const stable=m.columns.map(c=>balance(c.d.flat,initial,monthly,rate));
    const zero=m.columns.map(c=>balance(c.d.result,initial,monthly,0));
    const valid=m.columns.every(c=>c.comparable);
    const order=rows=>valid && rows.every(x=>x.wealth!=null) ?
      rows.map((r,i)=>({...r,label:m.columns[i].label})).sort((a,b)=>b.wealth-a.wealth) : [];
    return {base,stable,zero,order:order(base),flatOrder:order(stable),zeroOrder:order(zero),valid};
  }
  function stress(d) {
    const p=d.inputs, a=d.result;
    let peak=a.worst_effort;
    if(p.vacancy && !p.vacancy_actual) {
      try {peak=Finance.projection({...p,vacancy_actual:true},{limit:p.horizon}).worst_effort;}
      catch {peak=null;}
    }
    return peak;
  }
  const caption = p => [p.city, p.surface ? p.surface+" m²":"",p.horizon+" ans",
    p.afterTax?Fiscality.label(p.fiscal)+" · après impôt":"Avant impôt"].filter(Boolean).join(" · ");
  function context(state) {
    const p=state.inputs, line=$("vc-context");
    line.hidden=!p.price;
    if(!line.hidden) {
      const current=record(state.dossier);
      line.textContent=(current?"Brouillon issu de "+code(current)+"   /   ":"")+"LOLA    /    "+caption(p);
    }
    const box=$("vc-insight");
    box.hidden=!p.price || state.page!=="summary";
    if(box.hidden)return;
    const {money,signed}=LolaApp.format,d=state.result, a=d.result;
    const peak=stress(d);
    const stressText=p.vacancy && !p.vacancy_actual ?
      `Pic d’effort mensuel avec vacance lissée · ${money(a.worst_effort)}. Vacance regroupée · ${peak==null?"à vérifier":money(peak)}.` :
      `Pic d’effort mensuel simulé · ${money(a.worst_effort)}.`;
    box.innerHTML=`<b>Si le prix reste stable</b><strong>${signed(d.flat.gain)}</strong>
      <p>${a.gain>0 && d.flat.gain<0?"Le gain dépend d’une hausse du prix. ":""}${stressText}</p>`;
  }

  const compareControls = (p,fmt) => {
    const available=Math.max(0,p.initial_liquidity-p.minimum_reserve);
    return `<section id="vc-budget">
      <div class="vc-settings">
        <label>Horizon commun (ans)<input id="vc-years" type="number" step="1" min="1" max="50" value="${p.horizon}"></label>
        <label>Capital disponible (€)<input id="vc-capital" type="number" min="0" step="any" value="${+available.toFixed(2)}"></label>
        <label>Budget mensuel (€)<input id="vc-month" type="number" min="0" step="any" value="${p.effort_target}"></label>
        <label>Placement net (% / an)<input id="vc-rate" type="number" min="-99" max="100" step="any" value="${p.savings_rate}"></label>
        <label>Fiscalité<select id="vc-tax"><option value="keep">Selon les projets</option><option value="before">Avant impôt</option><option value="after">Après impôt</option></select></label>
      </div>
      <p class="vc-note" id="vc-origin">Capital proposé hors réserve de sécurité de A. Budget proposé selon son plafond d’effort. Vérifiez ces montants avant de conclure.</p>
      <div class="vc-switches">
        <label><input type="checkbox" id="vc-diff"> Différences seulement</label>
        <label><input type="checkbox" id="vc-guide" checked> Lecture guidée</label>
        <label><input type="checkbox" id="vc-public"> Masquer les identités</label>
      </div>
    </section>`;
  };
  function readBudget() {
    const nums=["years","capital","month","rate"].map(k=>$("vc-"+k));
    for (const n of nums) if(n.value==="" || !n.validity.valid || Math.abs(n.valueAsNumber)>1e12)
      throw Error("Vérifiez le champ « "+n.parentNode.textContent.trim()+" ».");
    const [years,initial,monthly,rate]=nums.map(n=>n.valueAsNumber);
    return {years,initial,monthly,rate,tax:$("vc-tax").value};
  }

  function orientation(m) {
    const b=m.budget,{money}=LolaApp.format;
    if(!b.valid)return ["Écarts suspendus","Alignez les foyers, la fiscalité et le mode de sortie avant de rapprocher les montants."];
    const short=b.base.flatMap((x,i)=>x.first===null?[]:[m.columns[i].label+" · "+(x.first?"mois "+x.first:"à l’achat")]);
    if(short.length)return ["Budget insuffisant","Besoin non couvert dès la première échéance indiquée pour "+short.join(", ")+". Revoir les apports ou les ressources."];
    const [head,second]=b.order, diff=head.wealth-second.wealth;
    const blocked=m.columns.some(c=>c.provisional||c.issues.length||!c.d.objectives.passed||
      (c.d.inputs.afterTax && FiscalDecision.checks(c.d.inputs,c.d.inputs.fiscal).length));
    let reason=b.flatOrder[0]?.label!==head.label?"À prix stable, l’ordre change ou un financement manque. ":"";
    if(b.zeroOrder[0]?.label!==head.label) reason+="Sans rendement du placement, le résultat change. ";
    const lead=diff<.5?"Égalité à l’euro près":head.label+" devant "+second.label+" de "+money(diff);
    return [lead,reason+(blocked?"Vérifiez les objectifs, les hypothèses et la faisabilité avant de choisir.":
      "Les contraintes testées sont respectées. Vérifiez les devis et le financement avant décision.")];
  }

  function budgetRows(m) {
    const {money,signed}=LolaApp.format, b=m.budget;
    const row=(label,get,fmt=money)=>{
      const values=b.base.map(get);
      return {label,unit:"€",values,cells:values.map(v=>v==null?"—":fmt(v))};
    };
    return [row("Patrimoine final à budget commun",z=>z.wealth),
      row("Écart de patrimoine avec A",(z,i)=>i && b.valid && z.wealth!=null && b.base[0].wealth!=null ? z.wealth-b.base[0].wealth:null,signed),
      row("Placement complémentaire final",z=>z.account),
      row("Valeur nette à la sortie",(_,i)=>m.columns[i].d.result.exit,signed),
      row("Patrimoine à prix immobilier stable",(_,i)=>b.stable[i].wealth),
      row("Patrimoine si placement à 0 %",(_,i)=>b.zero[i].wealth)];
  }
  function comparison(m,names) {
    const {money,percent}=LolaApp.format, b=m.budget, mask=$("vc-public").checked;
    const rows=[...budgetRows(m),...m.rows];
    const [headline,reason]=orientation(m);
    const different=r=>new Set(r.cells).size>1;
    const shown=rows.filter(r=>!$("vc-diff").checked || different(r));
    const cols=m.columns.map((c,i)=>{
      const flag=b.base[i].first!==null?"Budget insuffisant":!c.comparable?"Écart suspendu":
        c.provisional||c.issues.length||!c.d.objectives.passed?"À vérifier":"Repères respectés";
      const full=mask?"":esc(names[i]);
      return `<th scope="col"><b>${c.label} ${full}</b><small>${esc(m.rows.find(r=>r.label==="Fiscalité").cells[i])}</small>
        <span>${flag}</span></th>`;
    });
    const details=shown.map(r=>`<tr class="${[rows[0],m.rows[0],m.rows[5]].includes(r)?"vc-strong":""}"><th scope="row">${esc(r.label)}</th>${r.cells.map(v=>`<td>${esc(v)}</td>`).join("")}</tr>`).join("");
    return `<div id="multi-reading" aria-live="polite" ${!$("vc-guide").checked?"hidden":""}><strong>${esc(headline)}</strong><span>${esc(reason)}</span></div>
      <div class="pair-tools" id="tools19"><button id="multi-meeting">Présenter</button>
        <button id="multi-xlsx">Télécharger Excel</button><button id="multi-print">Comparatif PDF · 2 pages</button></div>
      <label class="vc-consent"><input type="checkbox" id="vc-export-budget"> Inclure le budget, le patrimoine et la sensibilité au placement dans les exports</label>
      ${m.columns.length>2 && b.valid?`<label id="focus-label">Graphique du PDF avec budget <select id="focus19">${m.columns.slice(1).map((c,k)=>`<option value="${k+1}">${c.label} face à A</option>`).join("")}</select></label>`:""}
      <p class="vc-note">Lettres seules, sans noms ni revenus. Les résultats immobiliers et fiscaux restent visibles.</p>
      ${Arbitrages.interactive(m)}
      <div id="vc-matrix" tabindex="0" role="region" aria-label="Comparaison côte à côte">
        <table><thead><tr><th scope="col">Sur ${m.horizon} ans<small>Écarts par rapport à A</small></th>${cols.join("")}</tr></thead>
        <tbody>${details||`<tr><td colspan="${cols.length+1}">Aucune différence visible à cette précision.</td></tr>`}</tbody></table>
      </div>
      <p class="vc-note">${esc(m.warning)} Les écarts sont calculés avant arrondi.</p>
      <details class="vc-notes"><summary>Faisabilité et méthode</summary>
      ${m.columns.map((c,i)=>`<p><b>${c.label}</b> · ${esc([...c.issues,...c.notes,...(c.d.inputs.afterTax ? FiscalDecision.checks(c.d.inputs,c.d.inputs.fiscal):[]),
        ...(b.base[i].first!==null?["Besoin non couvert "+(b.base[i].first?"au mois "+b.base[i].first:"à l’achat")]:[])].join(" · ")||"Aucune alerte sur les critères testés.")}</p>`).join("")}
      <p>Capital hors réserve moins apport, placé à ${percent(m.options.rate)} net annuel. En fin de mois, ajout du budget commun et du solde du bien, impôts inclus si actifs. Si le placement ne couvre plus le déficit, le patrimoine est suspendu. À terme s’ajoute la valeur nette du bien ou le produit net de vente. La réserve et les autres actifs sont exclus. Projection à taux constant, rendement non garanti. Le budget commun reste à confronter aux ressources réelles.</p></details>
      `;
  }
  return {esc,record,nextRecord,code,caption,context,balance,forecast,stress,compareControls,readBudget,orientation,budgetRows,comparison};
})();
