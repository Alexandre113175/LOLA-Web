/* Villa Candia V19 · comparaison à budget commun et lecture de la trésorerie.
   Aucun accès au stockage. Le solde est celui du moteur, y compris les travaux. */
"use strict";
window.Arbitrages = (() => {
  const fmt=()=>LolaApp.format;
  const years=n=>n+" an"+(n>1?"s":"");
  const euro=(v,places=0)=>Number.isFinite(v)?v.toLocaleString("fr-FR",{
    minimumFractionDigits:places,maximumFractionDigits:places})+" €":"—";
  const signed=(v,d=0)=>Number.isFinite(v)?(Math.abs(v)<.5*10**-d?"":v>0?"+":"−")+euro(Math.abs(v),d):"—";
  const months=(m,n)=>m==null||m>12*n?"Non atteint":m===0?"Dès l’achat":fmt().duration(m);
  const esc=Villa.esc;
  function flow(a,year=0) {
    const n=a.inputs.horizon;
    if(!Number.isInteger(year)||year<0||year>n) throw Error("Période hors détention.");
    const rows=year?[a.annual[year-1]]:a.annual.slice(0,n);
    const mean=k=>rows.reduce((s,y)=>s+y[k],0)/(12*rows.length);
    const rev=mean("rent"), net=mean("cashflow"), cost=rev-net;
    const share=Math.max(0,Math.min(1,net>0?cost/rev:cost>0?rev/cost:0));
    return {rev,net,cost,share,rent:mean("potential_rent"),operating:mean("operating_costs"),
      extra:mean("exceptional"),principal:mean("principal"),interest:mean("interest"),
      insurance:mean("insurance"),loan:mean("debt_service"),tax:mean("incomeTax")};
  }

  // B − A est un polynôme du facteur de capitalisation mensuel x.
  // Isolation des racines entre les points critiques successifs. Le changement
  // de variable x=1+u garde les coefficients bien conditionnés près du taux nul.
  function zeros(c,lo,hi) {
    while(c.length && c.at(-1)===0)c.pop();
    if(c.length<2)return [];
    const evalAt=x=>c.reduceRight((s,k)=>s*x+k,0);
    const der=c.slice(1).map((v,i)=>v*(i+1));
    const turns=der.some(v=>v>0)&&der.some(v=>v<0)?zeros(der,lo,hi):[];
    const edges=[lo,...turns,hi], roots=[];
    for(let i=0;i<edges.length;i++){
      let l=edges[i], v=evalAt(l);
      if(Math.abs(v)<1e-7)roots.push(l);
      if(!i || Math.abs(v)<1e-7) continue;
      let a=edges[i-1],s=evalAt(a);
      if(Math.abs(s)<1e-7 || Math.sign(s)===Math.sign(v))continue;
      for(let j=0;j<52;j++){
        const mid=(a+l)/2;
        if(Math.sign(evalAt(mid))===Math.sign(s))a=mid;
        else l=mid;
      }
      roots.push((a+l)/2);
    }
    return roots.sort((a,b)=>a-b).filter((x,i,r)=>!i||x-r[i-1]>1e-10);
  }
  function sensitivity(a,b,options) {
    if(a.inputs.horizon!==b.inputs.horizon)throw Error("Horizons différents.");
    const n=a.inputs.horizon*12;
    const {initial,monthly}=options;
    const at=(obj,t)=>Villa.balance(obj,initial,monthly,t).wealth;
    const diff=t=>{
      const x=at(a,t), y=at(b,t);
      return x==null||y==null?null:y-x;
    };
    const points=Array.from({length:101},(_,i)=>diff(i/20));
    if(points.every(x=>x==null))return {points,roots:[],blocked:true};
    // Limiter la série de Taylor au-delà des termes négligeables.
    // 600 mois au maximum, |u| <= 0,0041. Le reste après 48 termes
    // est inférieur à 1e-35 du flux, avant le contrôle sur le moteur.
    const c=[a.equity-b.equity];
    for(let i=0;i<n;i++){
      for(let k=Math.min(48,c.length);k>=1;k--)c[k]=(c[k]||0)+c[k-1];
      c[0]+=b.cf[i]-a.cf[i];
    }
    c[0]+=b.exit-a.exit;
    const equal=points.every(x=>x!=null&&Math.abs(x)<1e-7);
    const roots=equal?[]:zeros(c,0,Finance.monthlyRate(5))
      .map(x=>100*Math.expm1(12*Math.log1p(x)))
      .filter(t=>{const gap=diff(t);return gap!=null&&Math.abs(gap)<.005;});
    return {points,roots,equal};
  }

  function analyze(m){
    if(!m.budget.valid)return [];
    const a=m.columns[0].d.result;
    return m.columns.slice(1).map(c=>sensitivity(a,c.d.result,m.options));
  }
  function summary(s,label){
    if(!s)return "Les hypothèses ne permettent pas de classer ces projets.";
    if(s.blocked)return "Budget insuffisant sur toute la plage étudiée.";
    if(s.equal)return "Même patrimoine à tous les taux étudiés.";
    const roots=s.roots.map(t=>fmt().percent(t)).join(" et ");
    const lead=v=>v<0?"A":label;
    if(!s.roots.length)return "Aucun point d’égalité identifié entre 0 et 5 % sur les scénarios finançables.";
    if(s.roots.length>1)return "Plusieurs taux d’égalité entre A et "+label+" · "+roots+".";
    const l=s.points[0],r=s.points.at(-1);
    const sides=l!=null && r!=null && Math.abs(l)>.005 && Math.abs(r)>.005 && l*r<0 ? " "+lead(l)+" devant en dessous, "+lead(r)+" au-dessus.":"";
    return "À environ "+roots+" net par an, A et "+label+" aboutissent au même patrimoine."+sides;
  }
  function chart(s,label){
    if(!s||s.blocked)return "";
    const pts=s.points;
    const x=i=>84+5.52*i;
    const max=Math.max(1,...pts.filter(v=>v!=null).map(Math.abs));
    const y=v=>105-v/max*78;
    const scale=v=>Math.abs(v)>=1e6?fmt().number(v/1e6)+" M€":Math.abs(v)>=10000?fmt().number(v/1000)+" k€":euro(v);
    // Un polygone continu par couleur évite les coutures dans les PDF.
    const areas=["",""], curves=["",""];
    for(let i=1;i<pts.length;i++){
      const a=pts[i-1],b=pts[i];
      if(a==null||b==null)continue;
      const segment=(l,r,u,v)=>{
        const k=(u+v)>0?1:0;
        areas[k]+=`M${l} 105 V${y(u)} L${r} ${y(v)} V105 Z`;
        curves[k]+=`M${l} ${y(u)} L${r} ${y(v)}`;
      };
      if(a*b<0){
        const mid=x(i-1+a/(a-b));
        segment(x(i-1),mid,a,0);
        segment(mid,x(i),0,b);
      }else segment(x(i-1),x(i),a,b);
    }
    const lines=["#204e45","#975339"].map((col,k)=>areas[k]?`
      <path d="${areas[k]}" fill="${col}" opacity=".13"/>
      <path d="${curves[k]}" fill="none" stroke="${col}" stroke-width="3" stroke-linecap="round"/>`:"").join("");
    return `<svg viewBox="0 0 660 244" role="img" aria-label="Écart de patrimoine ${label} moins A selon le taux de placement de 0 à 5 %. ${summary(s,label)}" font-family="Manrope,sans-serif" font-size="12" fill="#534d47">
      ${[-max,0,max].map(t=>`<text x="77" y="${y(t)+4}" text-anchor="end">${scale(t)}</text>
      <path d="M84 ${y(t)}H636" stroke="${t?"#dcd7cd":"#8c8173"}"/>`).join("")}
      ${lines}
      ${s.roots.map(t=>`<path d="M${x(t*20)} 26V192" stroke="#766952" stroke-dasharray="4 4"/><circle cx="${x(t*20)}" cy="105" r="5" fill="#26231e"/>`).join("")}
      ${s.roots.length===1?`<g transform="translate(${Math.max(124,Math.min(596,x(s.roots[0]*20)))} 79)">
        <rect x="-35" y="-15" width="70" height="22" rx="5" fill="#292622"/>
        <text text-anchor="middle" fill="#fff" font-weight="700">${fmt().percent(s.roots[0])}</text></g>`:""}
      <text x="84" y="15" font-weight="800" fill="#914729">Avantage ${label}</text>
      <text x="636" y="199" text-anchor="end" font-weight="800" fill="#224f43">Avantage A</text>
      ${[0,1,2,3,4,5].map(k=>`<text text-anchor="middle" x="${x(k*20)}" y="218">${k} %</text>`).join("")}
      <text x="360" y="240" text-anchor="middle">Rendement net annuel du placement</text></svg>`;
  }
  function interactive(m){
    m.sensitivities=analyze(m);
    if(!m.sensitivities.length)return "";
    return `<details id="rate-study"><summary>À quel taux le choix peut-il changer ?</summary>
      ${m.sensitivities.map((s,i)=>`<section><b>${m.columns[i+1].label} − A &nbsp; · &nbsp; ${summary(s,m.columns[i+1].label)}</b>
        ${chart(s,m.columns[i+1].label)}</section>`).join("")}
      <p>Les portions sans courbe signalent un budget insuffisant. Test de 0 à 5 % net annuel, hors réserve et à hypothèses immobilières constantes. Aucun rendement garanti.</p></details>`;
  }
  function sheets(m) {
    if(!m.includeBudget||!m.sensitivities?.length)return [];
    return [{name:"Sensibilité au placement",title:"Villa Candia   /   Écarts de patrimoine avec A",
      note:m.sensitivities.map((s,i)=>summary(s,m.columns[i+1].label)).join(" ")+" Taux nets annuels. Vide si budget insuffisant.",
      headings:["Taux net (%)",...m.columns.slice(1).map(c=>c.label+" − A (€)")],
      widths:[20,...m.columns.slice(1).map(()=>23)],
      rows:m.sensitivities[0].points.map((_,i)=>[i/20,...m.sensitivities.map(s=>s.points[i])])}];
  }
  return {euro,signed,months,years,flow,sensitivity,analyze,summary,chart,interactive,sheets};
})();
