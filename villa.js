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

  const compareControls = (p) => {
    const available=Math.max(0,p.initial_liquidity-p.minimum_reserve);
    return `<section id="vc-budget" hidden aria-label="Réglages">
      <div class="compose-tabs" role="group" aria-label="Personnaliser">
        <button type="button" aria-controls="multi-options" aria-pressed="true">Projets</button>
        <button type="button" aria-controls="metric-editor" aria-pressed="false">Indicateurs</button>
        <button type="button" aria-controls="edit-budget" aria-pressed="false">Budget</button>
      </div>
      <div id="metric-editor" hidden></div>
      <div id="multi-options">
        <label class="multi-pick">Référence<select id="multi-reference"></select></label>
        <fieldset><legend>Alternatives · 3 maximum</legend><div id="multi-list"></div></fieldset>
      </div>
      <div id="edit-budget" hidden>
        <div class="vc-settings">
          <label>Horizon (ans)<input id="vc-years" type="number" step="1" min="1" max="50" value="${p.horizon}"></label>
          <label>Capital hors réserve (€)<input id="vc-capital" type="number" min="0" step="any" value="${+available.toFixed(2)}"></label>
          <label>Budget mensuel (€)<input id="vc-month" type="number" min="0" step="any" value="${p.effort_target}"></label>
          <label>Placement net (% / an)<input id="vc-rate" type="number" min="-99" max="100" step="any" value="${p.savings_rate}"></label>
          <label>Fiscalité<select id="vc-tax"><option value="keep">Selon les projets</option><option value="before">Avant impôt</option><option value="after">Après impôt</option></select></label>
        </div>
        <p class="vc-note" id="vc-origin">Budget de la référence · hors réserve.</p>
        <label class="alignment"><input type="checkbox" id="align-matrix">
          <span>Aligner foyer, objectifs, critères bancaires, croissance et sortie sur la référence</span></label>
        <div class="vc-switches">
          <label><input type="checkbox" id="vc-diff"> Différences seulement</label>
          <label><input type="checkbox" id="vc-compact"> Masquer la photo</label>
          <label><input type="checkbox" id="vc-public"> Masquer les identités</label>
        </div>
      </div>
      <div class="compose-footer"><button id="vc-done" type="button">Voir la comparaison</button></div>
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
  // Les six lignes de lecture ne modifient jamais les données du classeur.
  function essentials(m) {
    const {money}=LolaApp.format;
    const r=m.rows;
    const effort=r[2].values.map(value=>Math.max(0,-value));
    return [
      {...budgetRows(m)[0],label:"Patrimoine final"},
      r[0], {...r[4],label:"Apport"},
      {label:"Effort mensuel",values:effort,cells:effort.map(n=>money(n))},
      {...r[5],label:"TRI"}, {...r[6],label:"Rentable après"}
    ];
  }

  // La première colonne est la référence. Le bandeau suit la deuxième,
  // même si une autre colonne présente le patrimoine le plus élevé.
  function spread(m,index=1) {
    const a=m.budget.base[0], b=m.budget.base[index];
    if (!m.budget.valid) return "Écart suspendu";
    if (a.first!==null || b.first!==null) return "Budget insuffisant";
    const delta=b.wealth-a.wealth;
    return Math.abs(delta)<.5 ? "0 €" : LolaApp.format.signed(delta);
  }

  // Les clés de présentation pointent vers des lignes existantes du modèle.
  // Une sélection ne contient ni identifiant de projet ni montant du foyer.
  const metrics = [
    ["Patrimoine", [24,25,26,27,28,29]],
    ["Achat et crédit", [13,4,16,17]],
    ["Trésorerie", [14,15,2,30,3,7]],
    ["Rendement", [0,1,5,10,11,12]],
    ["Revente", [6,8,18,20]],
    ["Fiscalité et hypothèses", [9,21,19,22,23]]
  ];
  const presets = {
    Essentiel: [24,0,4,30,5,6],
    Trésorerie: [4,14,2,30,3,7],
    Rendement: [10,5,11,12,0,8],
    Patrimoine: [24,25,26,27,28,29,6]
  };
  function metricRows(m,keys) {
    const pool=[...m.rows];
    if(m.budget)pool.push(...budgetRows(m));
    const values=m.rows[2].values.map(v=>Math.max(0,-v));
    pool[30]={label:"Effort mensuel · an 1",unit:"€/mois",values,cells:values.map(v=>LolaApp.format.money(v))};
    return keys.map(k=>pool[k]);
  }
  function metricEditor(m,selected) {
    const rows=metricRows(m,Array.from({length:31},(_,i)=>i));
    return `<div class="metric-top">
      <label>Modèle<select id="metric-preset">
        ${Object.keys(presets).map(name=>`<option>${name}</option>`).join("")}
        <option disabled>Personnalisé</option></select></label>
      <label>Écart affiché<select id="metric-lead">
        <option value="24">Patrimoine final</option><option value="0">Gain net</option>
        <option value="4">Apport</option><option value="2">Solde mensuel · an 1</option>
        <option value="30">Effort mensuel · an 1</option>
      </select></label>
      <output id="metric-count" aria-live="polite"></output>
    </div><div class="metric-list">${metrics.map(([title,keys])=>`<fieldset>
      <legend>${title}</legend>${keys.map(k=>`<label>
        <input type="checkbox" data-metric="${k}" ${selected.includes(k)?"checked":""}>
        ${esc(rows[k].label)}</label>`).join("")}</fieldset>`).join("")}</div>`;
  }
  function metricHeadline(m,index=1) {
    const key=m.lead??24;
    if(key===24)return ["Écart de patrimoine à "+m.horizon+(m.horizon===1?" an":" ans"),spread(m,index)];
    const row=metricRows(m,[key])[0];
    const a=row.values[0], b=row.values[index];
    const label=key===0 ? "Gain net à "+m.horizon+(m.horizon===1?" an":" ans") : row.label;
    return ["Écart · "+label, m.budget.valid && Number.isFinite(a) && Number.isFinite(b)
      ? LolaApp.format.signed(b-a)+(row.unit==="€/mois"?" / mois":"") : "Écart suspendu"];
  }

  function comparison(m,names) {
    const anonymous=$("vc-public").checked, diffOnly=$("vc-diff").checked;
    const {columns,rows:r,budget:b}=m;
    const namesUsed=columns.map((c,i)=>anonymous?"Bien "+c.label:names[i]);
    const labels=namesUsed.map((name,i)=>esc(namesUsed.indexOf(name)===namesUsed.lastIndexOf(name)
      ?name:columns[i].label+" · "+name));
    const regimes=new Set(columns.map(c=>c.d.inputs.afterTax));
    const tax=regimes.size>1?"Fiscalités mixtes":regimes.has(true)?"Après impôt":"Avant impôt";
    const base=budgetRows(m);
    const groups=[
      ["Acquisition et crédit",[13,4,16,17]],
      ["Exploitation",[14,15,2,3,7,10]],
      ["Fiscalité et rendement",[21,9,0,1,5,11,12]],
      ["Revente",[20,18,6,8]],
      ["Patrimoine",base],
      ["Hypothèses",[19,22,23]]
    ];
    const renderRows=(items,technical=false)=>{
      return items.map(x=>typeof x==="number"?r[x]:x)
        .filter(row=>!diffOnly||new Set(row.values).size>1)
        .map(row=>{
          const cells=row.cells.map((cell,i)=>{
            const val=row.values[i];
            if(row===r[15])cell=Number.isInteger(val)?val+" mois":"≈ "+Math.round(val*30)+" j";
            if(technical && row.unit?.startsWith("%") && Number.isFinite(val))
              return `<td><abbr title="Taux avant arrondi à l’unité">${esc(cell)}</abbr></td>`;
            return `<td>${esc(cell)}</td>`;
          }).join("");
          return `<tr class="${row.label.startsWith("Patrimoine final")?"vc-strong":""}"><th scope="row">${esc(row.label)}</th>${cells}</tr>`;
        }).join("");
    };
    const count=columns.length+1;
    const empty=`<tr><td colspan="${count}">Aucune différence</td></tr>`;
    const all=groups.map(([name,items])=>{
      const content=renderRows(items,true);
      return content?`<tr class="vc-group"><th scope="rowgroup" colspan="${count}">${name}</th></tr>${content}`:"";
    }).join("");
    const cols=columns.map((c,i)=>`<th scope="col">
      <div class="column-name"><b>${labels[i]}</b><select aria-label="${i?"Alternative "+c.label:"Référence"} · ${labels[i]}" data-col="${i}"></select></div>
      <small class="vc-col-price">${c.label}${i?"":" · Réf."} · ${esc(LolaApp.format.money(c.d.inputs.price))}</small>
      <small class="col-ref" hidden>${c.label}${i?"":" · Référence"}</small></th>`).join("");
    const flags=columns.map((c,i)=>{
      const start=b.base[i].first;
      const p=c.d.inputs;
      const info=[...c.issues,...c.notes,...(p.afterTax?FiscalDecision.checks(p,p.fiscal):[])];
      if (start!==null) info.unshift(start?"Budget insuffisant · mois "+start:"Budget insuffisant à l’achat");
      if (c.provisional) info.push("Postes à confirmer");
      if (!c.d.objectives.passed) info.push("Objectifs non atteints");
      return info.length?`<li><b>${c.label} · ${labels[i]}</b><ul>${[...new Set(info)].map(s=>`<li>${esc(s)}</li>`).join("")}</ul></li>`:"";
    }).join("");
    const alerts=columns.flatMap((c,i)=>{
      const first=b.base[i].first;
      if(first!==null)return [labels[i]+" · Budget insuffisant "+(first?"au mois "+first:"à l’achat")];
      if(!c.comparable)return [labels[i]+" · "+(c.d.inputs.sell!==columns[0].d.inputs.sell?"Sorties différentes":"Fiscalité ou foyers différents")];
      const over=c.d.result.worst_effort-c.d.inputs.effort_target;
      if(over>.5)return [labels[i]+" · Pic hors plafond de "+LolaApp.format.money(over)];
      return [];
    });
    const study=Arbitrages.interactive(m);
    const [heading,amount]=metricHeadline(m);
    const custom=m.selection && m.selection.join()!==presets.Essentiel.join();
    const short=custom?metricRows(m,m.selection):essentials(m);
    // Garder les excédents visibles même si l’effort exigé est nul.
    if(!custom && r[2].values.some(v=>v>0))short[3]=r[2];
    const multi=columns.length>2;
    const differences=columns.slice(1).map((c,i)=>
      '<span>'+esc(c.label)+' − A <b>'+esc(metricHeadline(m,i+1)[1])+'</b></span>').join("");
    const hint=m.warning?.startsWith("Vue A et B")?'<small class="vc-only-two">'+esc(m.warning)+'</small>':"";
    const top=multi?'<div class="vc-deltas">'+differences+'</div><div>Référence A · '+labels[0]+'</div>':
      '<strong class="'+(!b.valid||b.base.slice(0,2).some(x=>x.first!==null)?"no-gap":"")+'">'+esc(amount)+'</strong><div>'+labels[1]+' moins '+labels[0]+'</div>';
    return `<div id="multi-reading" aria-live="polite">
        <span>${esc(heading)}</span>
        ${top}${hint}
      </div>
      <div class="matrix-tabs" role="group" aria-label="Niveau de détail">
        <button type="button" data-view-index="0" aria-controls="vc-short">${custom?"Ma sélection":"Essentiel"}</button>
        <button type="button" data-view-index="1" aria-controls="vc-long">Analyse détaillée</button>
        <span>Budget égal · ${tax}${diffOnly?" · Écarts seuls":""}${$("align-matrix").checked?" · Aligné sur A":""}</span>
      </div>
      ${alerts.length?`<div class="vc-alerts" role="status">${alerts.join(" &nbsp; / &nbsp; ")}</div>`:""}
      <div id="vc-matrix" tabindex="0" role="region" aria-label="Comparaison sur ${m.horizon} ${m.horizon===1?"an":"ans"}">
        <table aria-label="Projets à budget commun">
          <thead><tr><th scope="col"><span class="sr-only">Indicateur</span></th>${cols}</tr></thead>
          <tbody id="vc-short">${renderRows(short)||empty}</tbody>
          <tbody id="vc-long" hidden>${all||empty}</tbody>
        </table>
      </div>
      <div class="vc-analysis" hidden>
        ${study}
        <details class="vc-notes"><summary>Faisabilité et hypothèses</summary>
          ${flags?`<ul>${flags}</ul>`:""}
          <p>${esc(m.warning)}</p>
          <p>Effort mensuel · déficit moyen en année 1. Excédent éventuel dans le solde.</p>
          <p>Patrimoine final · valeur de sortie et épargne placée, hors réserve.</p>
          <p>Solde et budget versés en fin de mois. Taux constant, rendement non garanti.</p>
          <p>Écarts calculés avant arrondi. Vacance · 30 jours par mois.</p>
        </details>
      </div>`;
  }
  return {esc,record,nextRecord,code,caption,context,balance,forecast,stress,compareControls,readBudget,orientation,budgetRows,comparison,essentials,spread,presets,metricRows,metricHeadline,metricEditor};
})();
