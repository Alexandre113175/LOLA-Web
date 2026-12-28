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
      <div class="matrix-controls">
        <button type="button" aria-controls="multi-options" aria-expanded="false" id="pick-projects">Projets</button>
        <button type="button" aria-controls="edit-budget" aria-expanded="false" id="pick-budget">Budget et durée</button>
        <button type="button" aria-controls="matrix-view" aria-expanded="false" id="pick-view">Affichage</button>
      </div>
      <div id="edit-budget" class="matrix-settings" hidden>
        <div class="vc-settings">
          <label>Horizon (ans)<input id="vc-years" type="number" step="1" min="1" max="50" value="${p.horizon}"></label>
          <label>Capital hors réserve (€)<input id="vc-capital" type="number" min="0" step="any" value="${+available.toFixed(2)}"></label>
          <label>Budget mensuel (€)<input id="vc-month" type="number" min="0" step="any" value="${p.effort_target}"></label>
          <label>Placement net (% / an)<input id="vc-rate" type="number" min="-99" max="100" step="any" value="${p.savings_rate}"></label>
          <label>Fiscalité<select id="vc-tax"><option value="keep">Selon les projets</option><option value="before">Avant impôt</option><option value="after">Après impôt</option></select></label>
        </div>
        <p class="vc-note" id="vc-origin">Capital et plafond mensuel issus de A. Ces réglages restent propres à la comparaison.</p>
        <label class="alignment"><input type="checkbox" id="align-matrix">
          <span>Aligner sur A le foyer, les objectifs, les critères bancaires, la croissance et la sortie. Chaque projet garde son apport, son crédit et son régime fiscal.</span></label>
      </div>
      <div id="matrix-view" class="matrix-settings" hidden>
        <div class="vc-switches">
          <label><input type="checkbox" id="vc-diff"> Différences seulement</label>
          <label><input type="checkbox" id="vc-guide" checked> Lecture guidée</label>
          <label><input type="checkbox" id="vc-public"> Masquer les identités</label>
        </div>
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
    if(!b.valid)return ["Écarts suspendus","Vérifiez le foyer, la fiscalité et la sortie."];
    const short=b.base.flatMap((x,i)=>x.first===null?[]:[m.columns[i].label+" · "+(x.first?"mois "+x.first:"à l’achat")]);
    if(short.length)return ["Budget insuffisant","Manque de fonds pour "+short.join(", ")+"."];
    const [head,second]=b.order, diff=head.wealth-second.wealth;
    const blocked=m.columns.some(c=>c.provisional||c.issues.length||!c.d.objectives.passed||
      (c.d.inputs.afterTax && FiscalDecision.checks(c.d.inputs,c.d.inputs.fiscal).length));
    let reason=b.flatOrder[0]?.label!==head.label?"À prix stable, l’ordre change ou un financement manque. ":"";
    if(b.zeroOrder[0]?.label!==head.label) reason+="Sans rendement du placement, le résultat change. ";
    const lead=diff<.5?"Égalité à l’euro près":head.label+" devant "+second.label+" de "+money(diff);
    return [lead,reason+(blocked?"Contraintes à vérifier.":
      "Contraintes simulées respectées.")];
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
    const budget = budgetRows(m), r = m.rows;
    const [headline,reason]=orientation(m);
    // Les rubriques ne changent que la lecture. Le modèle et les exports gardent toutes les lignes.
    const groups = [
      ["Synthèse",[budget[0],budget[1],r[0],r[4],r[2],r[5],r[6]]],
      ["Financement",[r[13],r[4],r[16],r[17],r[14],r[15],r[2],r[3],r[7]]],
      ["Rendement",[r[0],r[1],r[5],r[11],r[10],r[12],r[9],r[8],r[18],r[6]]],
      ["Patrimoine",budget],
      ["Tout",[...budget,...r]]
    ];
    const rows = groups[4][1];
    const shown=rows.filter(row=>!$("vc-diff").checked || new Set(row.cells).size>1);
    const cols=m.columns.map((c,i)=>{
      const flag=b.base[i].first!==null?"Budget insuffisant":!c.comparable?"Écart suspendu":
        c.provisional||c.issues.length||!c.d.objectives.passed?"À vérifier":"Repères respectés";
      const full=mask?"":esc(names[i]);
      return `<th scope="col"><b>${c.label} ${full}</b><small>${esc(m.rows.find(r=>r.label==="Fiscalité").cells[i])}</small>
        <span>${flag}</span></th>`;
    });
    const details = shown.map(row => {
      const strong = row === budget[0] || row === r[0];
      const cells = row.cells.map((v,i) => {
        // La vacance en fraction de mois est exprimée en jours équivalents de 30 jours.
        if (row === r[15] && !Number.isInteger(row.values[i]))
          v = "≈ " + Math.round(30*row.values[i]) + " j";
        else if (row === r[15]) v += " mois";
        const value = row.values[i], ref = row.values[0];
        const diff = row.unit.startsWith("%") && i && Number.isFinite(value) && Number.isFinite(ref)
          ? Math.round((value-ref)*100) : 0;
        const spread = diff ? `<small class="rate-gap" title="Écart avec A en points de base">${diff>0?"+":""}${diff} pb</small>` : "";
        return `<td>${esc(v)}${spread}</td>`;
      });
      return `<tr data-row="${rows.indexOf(row)}" class="${strong?"vc-strong":""}"><th scope="row">${esc(row.label)}</th>${cells.join("")}</tr>`;
    }).join("");
    const view = groups.map(([label,items],i)=>`<button type="button" data-view-index="${i}" data-items="${items.map(row=>rows.indexOf(row)).join(" ")}" aria-controls="vc-matrix">${label}</button>`).join("");
    const term=LolaApp.format.duration(m.horizon*12);
    const recap=[term,money(m.options.initial),money(m.options.monthly)+"/mois",percent(m.options.rate)+" net",
      $("vc-tax").value!=="keep" ? $("vc-tax").selectedOptions[0].textContent : "",
      $("align-matrix").checked ? "Aligné sur A" : "", $("vc-diff").checked ? "Écarts seuls" : ""
    ].filter(Boolean).join(" · ");
    const pair = m.columns.length>2 ? `<div class="matrix-pair" role="group" aria-label="Projet à afficher face à A">
        <span>A face à</span>${m.columns.slice(1).map(c=>`<button data-peer="${c.label}" type="button" aria-controls="vc-matrix">${c.label}</button>`).join("")}
      </div>` : "";
    return `<div class="matrix-recap"><span>Budget commun</span> ${esc(recap)}</div>
      <div id="multi-reading" aria-live="polite" ${!$("vc-guide").checked?"hidden":""}>
        <strong>${esc(headline)}</strong><span>${esc(reason)}</span>
        ${pair ? '<strong class="pair-head"></strong><span class="pair-head"></span>' : ""}</div>
      ${!$("vc-guide").checked && (!b.order.length) ? `<p class="matrix-caution">${esc(headline+" · "+reason)}</p>` : ""}
      <div class="matrix-tabs" role="group" aria-label="Indicateurs à comparer">${view}</div>
      <div class="matrix-mobile">
        <select id="matrix-select" aria-label="Indicateurs à comparer">${groups.map(([name],i)=>`<option value="${i}">${name}</option>`).join("")}</select>
        ${pair}
      </div>
      <div id="vc-matrix" tabindex="0" role="region" aria-label="Comparaison côte à côte">
        <table><thead><tr><th scope="col">Sur ${term}<small>Référence A</small></th>${cols.join("")}</tr></thead>
        <tbody>${details}<tr id="matrix-empty" hidden><td colspan="${cols.length+1}">Aucune différence dans cette rubrique.</td></tr></tbody></table>
      </div>
      <p class="rate-key">Écarts avec A en points de base · 100 pb = 1 point de pourcentage</p>
      <div class="pair-tools" id="tools19">
        <button id="multi-meeting">Présenter</button>
        <button id="multi-xlsx">Excel</button><button id="multi-print">PDF · 2 pages</button>
        <label class="vc-consent"><input type="checkbox" id="vc-export-budget"> Inclure le budget et la sensibilité</label>
        ${m.columns.length>2 && b.valid?`<label id="focus-label">Graphique PDF <select id="focus19">${m.columns.slice(1).map((c,k)=>`<option value="${k+1}">${c.label} face à A</option>`).join("")}</select></label>`:""}
      </div>
      ${Arbitrages.interactive(m)}
      <details class="vc-notes"><summary>Faisabilité et méthode</summary>
      <p>${esc(m.warning)} Les écarts utilisent les valeurs avant arrondi. Les fractions de mois de vacance sont présentées en jours sur une base de 30 jours. Les taux marqués ≈ sont arrondis. Le classeur conserve les chiffres précis.</p>
      <p>Les exports utilisent des lettres et excluent noms et revenus. Le budget et le placement exigent une sélection explicite.</p>
      ${m.columns.map((c,i)=>`<p><b>${c.label}</b> · ${esc([...c.issues,...c.notes,...(c.d.inputs.afterTax ? FiscalDecision.checks(c.d.inputs,c.d.inputs.fiscal):[]),
        ...(b.base[i].first!==null?["Besoin non couvert "+(b.base[i].first?"au mois "+b.base[i].first:"à l’achat")]:[])].join(" · ")||"Aucune alerte sur les critères testés.")}</p>`).join("")}
      <p>Capital hors réserve moins apport, placé à ${percent(m.options.rate)} net annuel. En fin de mois, ajout du budget commun et du solde du bien, impôts inclus si actifs. Si le placement ne couvre plus le déficit, le patrimoine est suspendu. À terme s’ajoute la valeur nette du bien ou le produit net de vente. La réserve et les autres actifs sont exclus. Projection à taux constant, rendement non garanti. Le budget commun reste à confronter aux ressources réelles.</p></details>
      `;
  }
  return {esc,record,nextRecord,code,caption,context,balance,forecast,stress,compareControls,readBudget,orientation,budgetRows,comparison};
})();
