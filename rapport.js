/* Comparatif client. Les deux pages sont isolées des styles des tableaux de travail.
   Ni nom, ni adresse, ni valeur du placement sans inclusion explicite du budget. */
"use strict";
window.VillaReport=(()=>{
  const {euro,signed,months,years}=Arbitrages;
  const esc=Villa.esc;
  // L’échelle et les dates sont communes. Ces lignes excluent le placement externe,
  // même lorsque le tableau suivant détaille aussi le patrimoine du foyer.
  function paths(columns, horizon) {
    const n=12*horizon;
    const series=columns.map(x=>LolaStudio.seriesOf(x.d.result));
    if(!n || series.some(v=>v.length!==n+1 || !v.every(Number.isFinite)))return "";
    const lo=Math.min(0,...series.flat()), hi=Math.max(0,...series.flat());
    const y=v=>80-68*(v-lo)/(hi-lo||1);
    const paths=series.map((v,i)=>{
      const points=v.map((t,m)=>(22+m*232/n).toFixed(1)+","+y(t).toFixed(1)).join(" ");
      const stroke=`stroke="${["#ffdf9a","#fff","#87e1df","#ffab98"][i]}" stroke-width="2" stroke-dasharray="${["none","7 3","2 2","7 2 2 2"][i]}"`;
      const x=18+63*i;
      return `<polyline fill="none" points="${points}" ${stroke}/><path d="M${x} 109h23" ${stroke}/>
        <text x="${x+28}" y="113">${columns[i].label}</text>`;
    });
    return `<div class="paths">Gain immobilier sur ${years(horizon)}
      <svg viewBox="0 0 264 117" role="img" aria-label="Gains immobiliers de l’achat à l’horizon commun, hors placement" fill="white" font-size="11">
      <path d="M22 ${y(0)} H254" stroke="white" opacity=".6" stroke-dasharray="2 3"/>
      <text x="0" y="${y(0)+3}">0 €</text>${paths.join("")}
      <text x="22" y="95">Achat</text><text x="254" y="95" text-anchor="end">${years(horizon)}</text></svg></div>`;
  }
  function overview(m){
    const c=m.columns, b=m.budget, n=m.horizon;
    const valid=c.every(x=>x.comparable);
    const show=m.includeBudget===true;
    const {percent,number}=LolaApp.format;
    const row=(name,get,cls="")=>`<tr class="${cls}"><td>${name}</td>${c.map(({d},i)=>`<td>${esc(get(d.result,d.inputs,i,d))}</td>`).join("")}</tr>`;
    const heads=title=>`<tr class="group"><th>${title}</th>${c.map(x=>`<th>Projet ${x.label}</th>`).join("")}</tr>`;
    const group=(i,t)=>`<tr class="group"><th colspan="${c.length+1}"><em>0${i}</em>${t}</th></tr>`;
    const common=get=>new Set(c.map(x=>get(x.d.inputs))).size===1;
    const sale=common(p=>p.sell)?(c[0].d.inputs.sell?"Revente":"Conservation"):"Sorties différentes";
    const mode=common(p=>p.afterTax)?(c[0].d.inputs.afterTax?"Après impôt estimé":"Avant impôt"):"Fiscalités différentes";
    const title=show?"Patrimoine final à budget égal":"Gain immobilier sur "+years(n);
    const lead=c.map(({label,d},i)=>{
      const item=show?b.base[i]:null;
      const val=show?item.wealth:d.result.gain;
      const caption=show?(val==null?"Budget insuffisant "+(item.first?"au mois "+item.first:"à l’achat"):
        "Dont "+euro(item.account)+" placés"):"Apport de "+euro(d.result.equity);
      return `<div><b><span class="dot ${i?"b":""}">${label}</span>${euro(d.inputs.price)}</b>
        <div class="serif">${euro(val)}</div><small>${caption}</small></div>`;
    }).join("");
    const check=c.some(x=>x.provisional)?"Des postes à zéro restent à confirmer. ":"";
    const flagged=c.filter(x=>x.issues.length||!x.d.objectives.passed).map(x=>x.label);
    let message=show?Villa.orientation(m)[0]+".":
      "Le gain immobilier exclut le rendement de l’épargne disponible. Comparez aussi les apports et les mensualités.";
    if(!valid)message="Écarts suspendus. Vérifiez le mode de sortie, les foyers et la fiscalité.";
    else if(show&&b.order.length&&c.length===2){
      const [x,y]=c.map(k=>k.d.result);
      const gap=b.base[1].wealth-b.base[0].wealth;
      const note=(v,text)=>Math.abs(v)<.5?"":(v>0?"B":"A")+" "+text+" "+euro(Math.abs(v))+". ";
      message=(Math.abs(gap)<.5?"Patrimoines équivalents à l’euro près. ":euro(Math.abs(gap))+" d’avance pour "+(gap>0?"B":"A")+" à terme. ")+
        note(x.equity-y.equity,"réduit l’apport de")+note(y.cf_month-x.cf_month,"améliore le solde mensuel en année 1 de");
    }
    if(flagged.length)message+=" Objectifs ou contraintes à vérifier pour "+flagged.join(", ")+".";
    const funding=show?`Hors réserve, ${euro(m.options.initial)} puis ${euro(m.options.monthly)}/mois. Placement net de ${percent(m.options.rate)} par an. Le patrimoine additionne le placement et la valeur nette de sortie.`:
      "Le budget du foyer et le placement de l’épargne sont exclus de ce document.";
    const note=`${funding} Les écarts sont calculés avant arrondi. Vérifier la faisabilité bancaire et le budget séparément.`;
    const first=`
      <div class="hero"><div><div class="eyebrow">Investissement locatif &nbsp; / &nbsp; ${c.length} projets</div>
      <h1>${["","","Deux","Trois","Quatre"][c.length]} façons d’investir</h1>
      <p>${sale} à ${years(n)} &nbsp; · &nbsp; ${mode}</p></div>${valid?paths(c,n):""}</div>
      <h2>${title}</h2><div class="lead" style="grid-template-columns:repeat(${c.length},minmax(0,1fr))">${lead}</div>
      <p class="notice">${esc(check+message)}</p>
      <table>${heads("<em>01</em>À l’achat")}
      ${row("Coût initial du projet",a=>euro(a.total))}
      ${row("Apport personnel",a=>euro(a.equity),"imp")}
      ${row("Capital emprunté",a=>euro(a.debt))}
      ${group(2,"Chaque mois")}
      ${row("Loyer hors charges prévu",(_,p)=>euro(p.rent))}
      ${row("Solde moyen en année 1",a=>signed(a.cf_month),"imp")}
      ${row("Effort moyen sur "+years(n),a=>euro(a.effort/(12*n)))}
      ${group(3,"À l’horizon retenu")}
      ${row("Gain net immobilier",a=>signed(a.gain),"imp")}
      ${row("TRI investisseur annualisé",a=>percent(a.irr))}
      ${row("Première revente sans perte",a=>months(a.be,n))}
      </table><p class="footnote"><strong>Convention.</strong> ${note}</p>`;

    const rates=m.sensitivities||[];
    const compare=(i,s)=>`<div class="chart"><strong>Écart de patrimoine final (${c[i].label} − A) selon le rendement du placement</strong>
      ${Arbitrages.chart(s,c[i].label)}</div>`;
    const net=v=>v==null?"—":euro(v);
    let visual="",explanation="",bridge="";
    if(show && valid && rates.length){
      const j=m.focusIndex||1;
      const s=rates[j-1];
      visual=compare(j,s);
      explanation=rates.map((item,k)=>`<strong>${c[k+1].label} / A</strong> &nbsp; ${esc(Arbitrages.summary(item,c[k+1].label))}`).join("<br>");
      if(rates.length>1&&rates.every(t=>!t.blocked&&!t.equal&&!t.roots.length)){
        explanation="Aucun point d’égalité identifié entre A et les autres projets sur les scénarios finançables entre 0 et 5 % net par an.";
      }
      const decomp=[["Valeur nette à la sortie",c.map(x=>x.d.result.exit)],
        ["Placement financier",b.base.map(x=>x.account)],["Patrimoine final",b.base.map(x=>x.wealth)]];
      bridge=`<h2>D’où vient l’écart à ${percent(m.options.rate)} net par an ?</h2><table>
        ${c.length===2?'<tr><th>À la sortie</th><th>Projet A</th><th>Projet B</th><th>B − A</th></tr>':heads("À la sortie")}
        ${decomp.map(([name,v],i)=>`<tr class="${i===2?"imp":""}"><td>${name}</td>${v.map(t=>`<td>${net(t)}</td>`).join("")}
          ${c.length===2?`<td>${v.every(Number.isFinite)?signed(v[1]-v[0]):"—"}</td>`:""}</tr>`).join("")}</table>
        <h2>Si les hypothèses changent</h2><table class="case">${heads("Patrimoine final")}
        ${row("Placement à 0 %",(_,p,i)=>net(b.zero[i].wealth))}
        ${row("Placement à 5 %",a=>net(Villa.balance(a,m.options.initial,m.options.monthly,5).wealth))}
        ${row("Prix stables",(_,p,i)=>net(b.stable[i].wealth))}</table>`;
    }else{
      visual=`<h2>De la sortie au gain net</h2><table>${heads("Sur "+years(n))}
        ${row("Valeur nette à la sortie",a=>signed(a.exit))}
        ${row("Soldes cumulés",a=>signed(a.distributions-a.effort))}
        ${row("Apport soustrait",a=>signed(-a.equity))}
        ${row("Gain net",a=>signed(a.gain),"imp")}
        ${row("Écart de gain avec A",(a,p,i)=>i&&valid?signed(a.gain-c[0].d.result.gain):"—")}</table>`;
      explanation=valid?"Le gain net inclut les flux locatifs et la valeur de sortie, déduction faite de l’apport. Le capital remboursé réduit la dette et ne se déduit pas une seconde fois.":"Modes de sortie ou fiscalités incompatibles. Aucun classement ne peut être retenu.";
      bridge=`<h2>Hypothèses et points de vigilance</h2><table>${heads("Projet")}
        ${row("Taux du crédit",(a,p)=>a.debt?percent(p.rate):"—")}
        ${row("Durée du prêt",(a,p)=>a.debt?years(p.years):"—")}
        ${row("Vacance annuelle",(_,p)=>number(p.vacancy)+" mois")}
        ${row("Variation du prix / an",(_,p)=>percent(p.growth))}
        ${row("Taux cible",(_,p)=>percent(p.required_return))}
        ${row("Valeur actuelle nette",a=>signed(a.van))}
        ${row("Gain à prix stable",(_,p,i,d)=>signed(d.flat.gain),"imp")}
        ${row("Effort mensuel maximal",a=>euro(a.worst_effort))}
        ${row("Impôts du projet",(a,p)=>p.afterTax?euro(a.taxTotal):"—")}</table>`;
    }
    const infos=c.map(({label,d:{inputs:p,result:a}})=>label+" · "+(p.afterTax?Fiscality.label(p.fiscal):"Avant impôt")+
      (p.sell?", vente":", conservation")+(show?(a.debt?", prêt "+years(p.years)+" à "+percent(p.rate):", sans prêt")+
      ", prix "+percent(p.growth)+"/an":"")).join("  /  ");
    const second=`<h1>${show&&valid?"Ce qui fait basculer le choix":"Comprendre les résultats"}</h1>
      <p>${esc(infos)}</p>${visual}<p class="notice">${explanation}</p>${bridge}
      <p class="footnote">${show&&valid?"Versements en fin de mois. Absence de courbe ou tiret en cas de besoin non couvert. ":""}${esc(m.warning||"")} Simulation à règles constantes, barème 2026 sur les revenus 2025 si applicable. Effort moyen calculé sur les déficits seuls. Aucune garantie de rendement.</p>`;
    return [first,second].map((page,i)=>`<article class="${i?"second":""} size-${c.length}">
      <header class="row"><span class="brand"><svg width="32" height="37" viewBox="0 0 31 36" fill="none" stroke="currentColor" stroke-width="1.6" aria-hidden="true">
              <path d="M2 33V15a13.5 13.5 0 1 1 27 0v18H2Zm5-1V15a8.5 8.5 0 0 1 17 0v13H12V15a3.5 3.5 0 1 1 7 0v8" />
            </svg>Villa Candia</span><div class="logo"><svg class="seal" aria-hidden="true" viewBox="0 0 80 80" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"><path d="M15 64V35a25 25 0 1 1 50 0V64M9 69H71M15 47Q24 41 40 47T65 47M15 54Q24 48 40 54T65 54M15 61Q24 55 40 61T65 61"/><circle cx="47" cy="32" r="7"/></svg> LOLA <i></i> ${i?"Analyse des écarts":"Étude comparative"}</div></header>
      <section>${page}</section><footer class="row"><span>Villa Candia &nbsp; / &nbsp; LOLA &nbsp; · &nbsp; ${new Date().toLocaleDateString("fr-FR")} &nbsp; · &nbsp; V20 &nbsp; · &nbsp; Estimations indicatives</span><strong>0${i+1} &nbsp; / &nbsp; 02</strong></footer></article>`).join("");
  }
  function mount(paper,m){
    const el=document.createElement("div");
    el.className="report19";
    const root=el.attachShadow({mode:"open"});
    root.append(document.getElementById("report-design").content.cloneNode(true));
    root.querySelector(".frame").innerHTML=overview(m);
    paper.replaceChildren(el);
    document.documentElement.classList.add("print-sheet-only","print-arbitrage");
    for(const article of root.querySelectorAll("article")){
      const content=article.querySelector("section");
      const limit=article.querySelector("footer").getBoundingClientRect().top-10;
      let scale=1;
      while(limit>0 && content.getBoundingClientRect().bottom>limit && scale>.65){
        scale-=.025;
        content.style.zoom=scale;
      }
    }
  }
  return {mount,overview};
})();
