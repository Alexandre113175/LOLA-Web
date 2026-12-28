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
      $("cap-label").textContent=(p.sell?"Gain si revente ":"Gain sans revente ")+t+" ⓘ";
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

  function metrics(d,budget) {
    const {money,signed,percent,duration}=LolaApp.format;
    const {result:a,inputs:p}=d;
    const term=duration(limit(a));
    const metric=(attr,title,value,note)=>`<button type="button" ${attr}>
      <span>${title} <i aria-hidden="true">ⓘ</i></span><strong>${value}</strong><small>${note}</small></button>`;
    $("key-results").innerHTML=
      metric('data-metric="cashflow"',a.cf_month<0?"Effort mensuel":"Excédent mensuel",money(Math.abs(a.cf_month)),"Moyenne · année 1")+
      metric('data-metric="irr"',"TRI investisseur",Number.isFinite(a.irr)?percent(a.irr):"Indéterminé","Sur "+term+" · cible "+percent(p.required_return))+
      metric('data-scroll="section-wealth"',"Gain à prix stable",signed(d.flat.gain),"Sur "+term+" · sans hausse")+
      (budget?metric('data-scroll="section-personal"',"Épargne restante",signed(d.personal.savings_after),"Par mois · année 1"):
       metric('data-scroll="section-personal"',"Budget du foyer","À préciser","Renseigner mes revenus →"));
    $("decision-more").querySelector("summary").textContent="Comprendre le bilan · rendement brut "+percent(a.gross_yield);
    $("cap-gross").textContent=percent(a.gross_yield);
    $("kpi-break-even").textContent=a.be==null||a.be>limit(a)?"Non atteint sur "+term:duration(a.be);
    $("kpi-break-even-note").textContent="Équilibre si revente ⓘ";
    if(p.sell && a.be!=null && a.be<=limit(a) && a.stable!==a.be)
      $("kpi-break-even-note").textContent+=" · retour en perte possible";
    if(a.worst_effort>p.effort_target && $("decision-next").dataset.edit==="effort_target"){
      $("decision-title").textContent="L’effort dépasse le plafond";
      $("decision-note").textContent="Pic de "+money(a.worst_effort)+" pour "+money(p.effort_target)+" prévus par mois. "+
        "Cible de rendement "+(LolaScenarios.assess(d).objective?"atteinte.":"non atteinte.");
    }
  }

  function update(d) {
    if(!d.inputs.price)return;
    $("overview-curve").resetHorizon();
    $("summary-title").title=$("summary-title").textContent;
    const hint=$("tax-orientation");
    if (hint.firstElementChild && d.inputs.afterTax && !FiscalDecision.needsProvisionReview(d.inputs.fiscal)) {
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
  return {curve,draw,metrics,update};
})();
