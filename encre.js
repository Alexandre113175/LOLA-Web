/* Villa Candia · fiches de rendez-vous. Les deux moteurs fournissent les flux
 * mensuels. Toute agrégation précède l'arrondi. Aucune hypothèse de foyer
 * ni donnée libre dans les exports anonymes. */
"use strict";
window.Encre = (() => {
  const N = "#192E40", P = "#245861", G = "#876B43", T = "#99AFB3";
  const D = "#D3DADC", M = "#535E66", W = "#914A34";
  const esc = v => String(v ?? "").replaceAll("&","&amp;").replaceAll("<","&lt;")
    .replaceAll(">","&gt;").replaceAll('"',"&quot;").replaceAll("'","&#39;");
  const fmt = new Intl.NumberFormat("fr-FR", {maximumFractionDigits:0});
  const number = v => fmt.format(Math.abs(v)<.5 ? 0 : v);
  const money = v => Number.isFinite(v) ? number(v)+" €" : "—";
  const signed = v => (v>=.5 ? "+" : "")+money(v);
  const pct = v => Number.isFinite(v) ? v.toLocaleString("fr-FR",{maximumFractionDigits:2})+" %" : "—";
  const years = v => v === 1 ? "1 an" : v+" ans";
  const duration = m => m === 0 ? "Achat" : [m>=12 ? years(Math.floor(m/12)) : "",m%12 ? m%12+" mois":""].filter(Boolean).join(" et ");
  const sum = a => a.reduce((x,y)=>x+y,0);

  // La fiscalité locative est distincte de celle de la cession. La réduction
  // ROMÉO n'est passée en trésorerie que le mois du versement simulé.
  function cashRows(a, romeo = null) {
    const n = a.inputs.horizon * 12;
    const rows = [];
    function add(label, series, factor = 1, level = "", required = false) {
      const flow = series.slice(0,n).map(x=>factor*x);
      if (!required && !flow.some(x=>Math.abs(x)>1e-8)) return;
      const full = sum(flow);
      rows.push({label, level, first:sum(flow.slice(0,12))/12, mean:full/n, full});
    }
    const before = a.cf.slice(0,n).map((v,i)=>v+a.taxes[i]);
    add("Loyer hors charges",a.potential_series);
    add("Vacance et délai de location",a.rent_series.map((v,i)=>v-a.potential_series[i]));
    add("Loyers encaissés",a.rent_series,1,"sub",true);
    for (const [label,series] of Object.entries(a.operating_detail)) add(label,series,-1);
    add("Total des charges",a.opex_series,-1,"sub");
    add("Travaux exceptionnels",a.capex_series,-1);
    add("Solde avant financement",before.map((v,i)=>v+a.service_series[i]),1,"balance",true);
    add("Capital remboursé",a.principal_series,-1);
    add("Intérêts du prêt",a.interest_series,-1);
    add("Assurance emprunteur",a.insurance_series,-1);
    add("Total crédit et assurance",a.service_series,-1,"sub");
    if (a.inputs.afterTax) {
      add("Cash-flow avant impôt",before,1,"balance",true);
      for (const [key,label] of [["ir","Impôt sur le revenu"],["ps","Prélèvements sociaux"]])
        add(label,before.map((_,i)=>a.ledger.rows[Math.floor(i/12)][key]/12),-1);
      add("Total fiscalité locative",a.taxes,-1,"sub",true);
      if (romeo) add("Réduction Malraux encaissée",romeo.cf.map((v,i)=>v-a.cf[i]),1,"sub",true);
    }
    add(a.inputs.afterTax ? "Cash-flow après impôt" : "Cash-flow avant impôt",romeo?.cf || a.cf,1,"final",true);
    return rows;
  }

  // Canevas A4 en points. Les textes restent sélectionnables dans le PDF.
  const measure = document.createElement("canvas").getContext("2d");
  function text(x,y,value,size=10,color=N,weight=500,anchor="start",max=510,serif=false,cls="") {
    const face = serif ? "Newsreader, Georgia, serif" : "Manrope, Arial, sans-serif";
    measure.font = weight+" "+size+"px "+face;
    const width = measure.measureText(String(value)).width;
    const fit = width>max*.96 ? ' textLength="'+max+'" lengthAdjust="spacingAndGlyphs"' : '';
    return '<text class="'+cls+'" x="'+x+'" y="'+y+'" text-anchor="'+anchor+'" style="font:'+weight+' '+size+'px '+face+';fill:'+color+'"'+fit+'>'+esc(value)+'</text>';
  }
  const end = (x,y,v,s=10,c=N,b=650,w=240) => text(x,y,v,s,c,b,"end",w);
  const rect = (x,y,w,h,fill) => '<rect x="'+x+'" y="'+y+'" width="'+w+'" height="'+h+'" fill="'+fill+'"/>';
  const line = (x,y,u,v,c=D,w=.7,dash="none") => '<path d="M'+x+' '+y+' L'+u+' '+v+'" stroke="'+c+'" stroke-width="'+w+'" stroke-dasharray="'+dash+'"/>';
  const dot = (x,y,r,c) => '<circle cx="'+x+'" cy="'+y+'" r="'+r+'" fill="'+c+'" stroke="white" stroke-width=".8"/>';
  const rule = y => line(43,y,552,y);
  const icon = '<path transform="translate(43,31) scale(.54)" d="M2 33V15a13.5 13.5 0 1 1 27 0v18H2Zm5-1V15a8.5 8.5 0 0 1 17 0v13H12V15a3.5 3.5 0 1 1 7 0v8" stroke="'+G+'" stroke-width="1.7" fill="none"/>';
  function page(i,rom,content) {
    const title = (rom?"ROMÉO   /   Malraux":"LOLA")+"   /   "+(i===1?"Investissement locatif":"Trésorerie locative");
    const header = icon+text(66,49,"Villa Candia",18,N,420,"start",180,true)+end(552,47,title,9.3)+rule(65)+line(43,65,93,65,P,1.8);
    const footer = rule(782)+text(43,802,new Date().toLocaleDateString("fr-FR"),8.5,M)+
      text(119,802,"",8.5,M,600,"start",158,false,"sheet-ref")+
      text(372,802,"Simulation indicative",8.6,M,500,"middle",158)+
      text(552,802,i+" / 2",9,N,700,"end",72,false,"sheet-index");
    return '<section class="ink-page '+(i===1?'decision-page':'expense-page')+'"'+(i===2?' id="expense-page"':'')+' aria-label="'+title+'"><svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 595 842" role="group" aria-label="'+title+'">'+header+content+footer+'</svg></section>';
  }
  function chart(a,flat,p,rom) {
    const n=p.horizon*12;
    const series = r => rom && p.sell ? r.series.slice(0,n+1) :
      rom ? [r.core.initial_gain,...r.core.gain_series.slice(0,n).map((v,i)=>v+r.cf.slice(0,i+1).reduce((s,c,j)=>s+c-r.core.cf[j],0))] :
      LolaStudio.seriesOf(r);
    const ref=series(a), test=flat?series(flat):[];
    const vals=[...ref,...test].filter(Number.isFinite);
    const lo=Math.min(0,...vals), hi=Math.max(0,...vals);
    const x=i=>318+228*i/n, y=v=>659-101*(v-lo)/(hi-lo||1);
    const title=p.sell?"Première revente sans perte":"Gain sans revente";
    let out=text(285,519,title,10,N,750)+line(318,y(0),546,y(0),"#9CA5AB")+
      end(311,y(0)+3,"0 €",8,M,500,30);
    for (const v of [hi,lo]) if (Math.abs(y(v)-y(0))>18)
      out+=line(318,y(v),546,y(v),D,.45)+end(311,y(v)+3,Math.abs(v)>9999?number(v/1000)+" k€":money(v),8,M,500,38);
    function draw(s,c,alt) {
      const pts=s.map((v,i)=>v==null?"":x(i).toFixed(2)+","+y(v).toFixed(2)).filter(Boolean);
      out+='<polyline class="'+(alt?'ink-stable':'ink-base')+'" points="'+pts.join(' ')+'" fill="none" stroke="'+c+'" stroke-linejoin="round" stroke-width="'+(alt?1.6:2.1)+'" stroke-dasharray="'+(alt?'4 3':'none')+'"/>'+dot(x(n),y(s[n]),3,c);
      const m=s.findIndex(v=>v!=null && v>=-1e-7);
      if (p.sell && m>=0) out+=dot(x(m),y(s[m]),3.4,c);
      const u=alt?423:285;
      out+=line(u,695,u+14,695,c,1.7,alt?"4 3":"none")+text(u+19,698,alt?"Prix stable":"Prix "+pct(p.growth)+" / an",8.8,M,550,"start",105);
      if(p.sell) out+=text(u,715,m<0?"non atteint sur "+years(p.horizon):duration(m),9.2,c,720,"start",126);
    }
    const same=!p.growth;
    draw(ref,P,false);
    if(test.length&&!same)draw(test,G,true);
    for(const i of [0,Math.floor(n/2),n]) out+=text(x(i),677,i?duration(i):"Achat",8.1,M,500,i===n?"end":i?"middle":"start",95);
    return '<g class="'+(p.sell?"mini-sale":"mini-keep")+'">'+out+'</g>';
  }
  function effortChart(cf,p) {
    const h=p.horizon, target=p.effort_target;
    const values=Array.from({length:h},(_,i)=>Math.max(0,-sum(cf.slice(i*12,i*12+12))/12));
    let out=text(285,358,"Effort moyen par mois",10,N,750);
    const has=Number.isFinite(target), max=Math.max(...values,has?target:0,1);
    if(has)out+=line(450,355,464,355,N,1,"3 2")+end(552,358,"Plafond "+money(target),8.8,M,550,84);
    const step=h>1?246/(h-1):0, w=Math.min(12,step*.65||12);
    values.forEach((v,i)=>{
      const x=h===1?415:295+i*step, height=65*v/max;
      out+=rect(x-w/2,451-height,w,height,!i||i===h-1?P:T);
      if(!i||i===h-1){
        const anchor=h===1?"middle":i?"end":"start", k=h===1?x:i?552:285;
        out+=text(k,378,money(v),9.2,N,750,anchor,110)+text(k,467,"An "+(i+1),8.5,M,500,anchor);
      }
    });
    if(has)out+=line(285,451-65*target/max,552,451-65*target/max,N,1.1,"3 2");
    return out;
  }

  function render({inputs:p,result:a,flat}, rom=null) {
    if(!p.price) throw Error("Renseignez un prix dans Projet avant de générer la fiche.");
    const label=rom?"ROMÉO · Malraux":"Investissement locatif";
    const h=years(p.horizon), n=12*p.horizon, cf=(rom?.cf||a.cf).slice(0,n);
    const net=sum(cf), first=sum(cf.slice(0,12))/12;
    const gain=rom?.gain??a.gain, irr=rom?rom.irr:a.irr;
    const mode=p.afterTax?Fiscality.label(p.fiscal)+"   ·   Après impôt estimé":"Avant impôt";
    const caution=rom?[]:LolaApp.reviewFields(p,a).filter(([k])=>k!=="salary").map(([,s])=>s);
    const lease=rom?"Location nue":({bare:"Location nue",furnished:"Location meublée"})[LolaEntry.read(p).lease];
    const type=p.propertyType==="A"?"Appartement":p.propertyType==="M"?"Maison":"Bien immobilier";
    const asset=[type+(p.surface?" · "+p.surface+" m²":""),lease].filter(Boolean).join("   ·   ");
    const part=(i,y,title,amount,co=N)=>text(43,y,"0"+i,9,G,750)+
      text(66,y,title,16,N,500,"start",200,true)+text(66,y+44,amount,28,co,440,"start",203,true);
    const status=rom ? (!p.afterTax?"Avantage fiscal exclu":!rom.confirmed?"Éligibilité à confirmer · avantage exclu":
      !rom.secure?"Engagement de location incomplet · avantage exclu":
      (rom.p.illustration?"Illustration":"Éligibilité déclarative")+" · réduction encaissée "+money(rom.saving)) :
      caution.length?"Estimation provisoire · À vérifier : "+caution.join(", "):"";
    const ratio=a.total?a.equity/a.total:0;
    let cover=(caution.length?end(552,84,"ESTIMATION PROVISOIRE",8.6,W,750):"")+text(43,105,label,25,N,425,"start",274,true,"ink-place")+
      text(43,127,asset,10,M,500,"start",252)+end(552,104,(p.sell?"Revente à ":"Conservation sur ")+h,12,N,700,221)+
      end(552,127,mode,9.5,M,550,237)+text(43,147,"",8.6,M,500,"start",510,false,"sheet-local")+rule(157)+
      part(1,189,"Apport initial",money(a.equity))+
      text(66,257,"Coût total de "+money(a.total),10,N,600,"start",201)+
      text(66,281,"Prix du bien   "+money(p.price),9.5,M,500,"start",201)+
      text(66,298,"Frais, travaux et mobilier   "+money(a.total-p.price),9.2,M,500,"start",201)+
      text(285,189,"Plan de financement",10,N,750)+rect(285,210,267,10,T)+rect(285,210,267*ratio,10,P)+
      dot(288,247,3.3,P)+text(300,250,"Apport",9.6,M)+end(552,250,number(100*ratio)+" %")+
      dot(288,270,3.3,T)+text(300,273,a.debt?"Emprunt sur "+years(p.years):"Sans emprunt",9.6,M)+
      end(552,273,(100-Math.round(100*ratio))+" %")+
      text(300,298,"Capital emprunté",9.6,M)+end(552,298,money(a.debt)) +rule(322);
    const peak=Math.max(0,...cf.map(v=>-v));
    const peakAt=cf.findIndex(v=>-v===peak)+1;
    const budget = peak>p.effort_target+.49
      ? "Pic "+money(peak)+" · an "+Math.ceil(peakAt/12)+" · mois "+((peakAt-1)%12+1)
      : first>0 && !peak ? "Excédent moyen en année 1" : "Marge au pic   "+money(p.effort_target-peak);
    cover+=part(2,355,first>0?"Solde mensuel":"Effort mensuel",money(Math.abs(first)))+
      text(66,424,"Année 1   ·   Plafond de "+money(p.effort_target),9.7,M,550,"start",200)+
      text(66,451,budget,10,peak>p.effort_target+.49?W:P,730,"start",204)+effortChart(cf,p)+rule(484);
    const target=a.be!=null && a.be<=n && a.stable!==a.be && !rom && p.sell?"Retour en perte après le premier seuil":"";
    const flatNote=flat?"À prix stable    "+signed(flat.gain):"Prix stable non calculable";
    cover+=part(3,518,p.sell?"Gain à la revente":"Gain sans revente",signed(gain),gain<0?W:P)+
      text(66,585,"À "+h+"   ·   Prix "+pct(p.growth)+" par an",9.6,M,550,"start",202)+
      text(66,615,"TRI investisseur",9.8,M)+text(66,638,Number.isFinite(irr)?pct(irr):"Indéterminé",15.5,N,500,"start",89,true)+
      text(161,638,"Cible de "+pct(p.required_return),9.5,M,550,"start",100)+
      text(66,668,flatNote,10,N,700,"start",202)+text(66,689,target,8.4,W,620,"start",208)+
      chart(rom||a,flat,p,!!rom);
    cover+=rect(43,729,509,32,"#F4F5F5")+rect(43,729,2,32,P)+
      text(54,749,(p.sell?"Vente nette ":"Valeur nette conservée ")+money(a.exit)+"    −    Apport "+money(a.equity)+
        (net<0?"    −    Effort net ":"    +    Flux nets ")+money(Math.abs(net))+"    ≈    "+signed(gain),10,N,680,"start",485)+
      text(43,775,status,8.2,rom?P:W,650);
    const rows=cashRows(a,rom);
    let cash=text(43,106,"Du loyer au cash-flow",25,N,430,"start",360,true)+
      text(43,129,mode,9.5,M,500,"start",310)+end(552,129,"Hors apport et revente",9.5,M)+
      text(52,181,"Montants en euros",9.2,M)+rule(192);
    const xs=[340,442,542];
    xs.forEach((x,i)=>cash+=end(x,167,i?"Sur "+h:"Année 1",9.5,i?N:P,750)+end(x,182,i===2?"cumul":"par mois",9,M,500));
    const scale=Math.min(1.25,441/rows.reduce((s,r)=>s+({sub:24,balance:33,final:35}[r.level]||23),0));
    let y=193;
    for(const r of rows){
      const last=r.level==="final", bal=r.level==="balance", key=!!r.level;
      const height=(last?35:bal?28:key?24:23)*scale;
      const size=Math.min(last?11.2:bal?10:9.55,height*.55);
      const base=y+height/2+size*.35;
      if(key) cash+=rect(43,y,509,height,last?N:bal?"#E4EBED":"#F4F5F5");
      else cash+=rule(y+height);
      if(bal||last) cash+=rect(43,y,2,height,last?T:P);
      cash+='<g role="row">'+text(key?52:62,base,r.label,size,last?"white":key?N:M,key?730:500,"start",190);
      [r.first,r.mean,r.full].forEach((v,i)=>cash+=end(xs[i],base,number(v),size,last?"white":bal?P:N,key?740:550,92));
      cash+='</g>';
      y+=height+(bal?5*scale:0);
    }
    const taxMode=!p.afterTax?"Impôts exclus":p.fiscal.household?"IR différentiel":"TMI "+pct(p.fiscal.tmi);
    [["Vacance annuelle",p.vacancy.toLocaleString("fr-FR")+" mois"],["Loyer initial HC",money(p.rent)],["Hausse du loyer",pct(p.rent_growth)+" / an"],["Fiscalité",taxMode]].forEach(([k,v],i)=>{
      const x=43+i*132;
      cash+=text(x,662,k,9,M)+text(x,680,v,10.6,N,700,"start",113);
    });
    const loan=a.debt?"Crédit sur "+years(p.years)+" à "+pct(p.rate)+" · Assurance "+pct(p.insurance)+(p.insurance_on_balance?" sur capital restant":" sur capital initial"):"Sans emprunt";
    const taxNote=p.afterTax?"Fiscalité locative estimée à droit constant · hors IFI.":"Fiscalité des loyers et de la vente exclue.";
    const note=rom ? (p.afterTax && rom.confirmed && rom.secure?
      "Malraux · Droit calculé "+money(rom.advantage.right)+" · Encaissé "+money(rom.saving)+" · Gain hors réduction "+signed(rom.gainWithout):status):
      (p.afterTax?FiscalUI.sheet({result:a,inputs:p}):"");
    const detail=rom?"Travaux "+rom.p.duration+" mois · Délai avant location "+rom.start+" mois · Engagement de location 9 ans.":
      "VAN à "+pct(p.required_return)+" : "+signed(a.van)+" · Rendement brut sur coût "+pct(a.gross_yield)+" · Pic mensuel "+money(peak)+".";
    cash+=rule(694)+text(43,709,loan+" · "+(p.vacancy_actual?"Vacance regroupée":"Vacance lissée")+".",8.7,M)+
      text(43,724,detail,8.7,M)+text(43,739,note,8.7,P,620)+
      text(43,754,taxNote+" Totaux avant arrondi à l’euro. Projection non garantie.",8.5,M)+
      text(43,769,p.sell?"Prix de vente "+money(a.value)+" · Frais et indemnités "+money(a.sale_fee+a.ira)+" · Dette "+money(a.remaining)+(p.afterTax?" · Impôt de cession "+money(a.saleTax):""):"Bien conservé · Hors frais et impôts de vente.",8.5,M);
    return page(1,!!rom,cover)+page(2,!!rom,cash);
  }

  function malraux(a) {
    let flat=null;
    try { flat=a.p.change===0?a:Malraux.project({...a.p,change:0}); }
    catch { /* Pas de substitution d'un résultat si la variante est hors périmètre. */ }
    return render({inputs:a.inputs,result:a.core,flat},a);
  }
  return {render,malraux,cashRows};
})();
