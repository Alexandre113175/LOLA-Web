/* Villa Candia · vues de décision LOLA V31.
   Le dossier ne conserve aucune donnée financière propre. Les vues courtes et
   leurs annexes lisent la même analyse et les mêmes flux que les exports. */
"use strict";
window.Dossier = (() => {
  const $ = id => document.getElementById(id);
  const esc = s => String(s).replaceAll("&","&amp;").replaceAll("<","&lt;").replaceAll(">","&gt;");
  const topics = {funding:"Achat et crédit", accounts:"Trésorerie", fiscal:"Fiscalité",
    performance:"Rendement", sale:"Revente", risk:"Risques"};
  const related = {optimization:"funding", scenarios:"risk", strategy:"sale"};
  const cmd = (key,label,style="") => '<button type="button" class="'+style+'" data-vue="'+key+'">'+label+'</button>';
  const help = (key,label) => '<button class="vc-term" type="button" data-metric="'+key+'">'+label+'</button>';
  const mode = p => p.afterTax ? "Après impôt estimé" : "Avant impôt";
  const horizon = p => LolaApp.format.duration(p.horizon*12);
  const threshold = a => LolaApp.format.duration(a.be != null && a.be <= a.inputs.horizon*12 ? a.be : null);
  const city = p => esc([p.city, p.surface ? LolaApp.format.number(p.surface)+" m²":""].filter(Boolean).join(" · ") || "Mon investissement");
  const list = rows => '<dl class="vc-lines">'+rows.filter(Boolean).map(([label,value,sum])=>
    '<div'+(sum?' class="vc-sum"':'')+'><dt>'+label+'</dt><dd>'+value+'</dd></div>').join("")+'</dl>';
  function table(head, rows, highlight=-1) {
    return '<div class="vc-scroll" role="region" aria-label="Tableau détaillé" tabindex="0"><table><thead><tr>'+
      head.map((v,i)=>'<th scope="col"'+(i===highlight?' class="vc-key"':'')+'>'+v+'</th>').join("")+
      '</tr></thead><tbody>'+rows.filter(Boolean).map(([label,vals,sum])=>'<tr'+(sum?' class="vc-sum"':'')+'><th scope="row">'+label+'</th>'+
        vals.map((v,i)=>'<td'+(i+1===highlight?' class="vc-key"':'')+'>'+v+'</td>').join("")+'</tr>').join("")+
      '</tbody></table></div>';
  }
  function context(p, study) {
    const entry = LolaEntry.read(p);
    const caption = [entry.building==="existing"?"Ancien":entry.building==="new"?"Neuf":"",
      p.afterTax ? esc(Fiscality.label(p.fiscal)) : ({bare:"Location nue",furnished:"Location meublée"})[entry.lease], horizon(p)];
    const toggle = '<div class="vc-modes" role="group" aria-label="Fiscalité">'+["before","after"].map((id,i)=>
      '<button type="button" data-vue="'+id+'" aria-pressed="'+(Boolean(i)===p.afterTax)+'">'+(i?"Après":"Avant")+' impôt</button>').join("")+'</div>';
    return '<div class="vc-top"><div class="vc-name"><h1 tabindex="-1">'+(study ? topics[study] : city(p))+'</h1><span>'+
      (study ? [city(p),horizon(p),mode(p)].join(" &nbsp; / &nbsp; ") : caption.filter(Boolean).join(" &nbsp; · &nbsp; "))+
      '</span></div><div class="vc-commands">'+(study ?
        cmd("configure-tax","Fiscalité","vc-quiet")+cmd("export-analysis","Documents ↗","vc-pill") :
        toggle+cmd("present","Présenter","vc-pill")+cmd("open-sheet","Fiche A4","vc-pill"))+'</div></div>';
  }
  function plot(d) {
    const {inputs:p,result:a,flat}=d, end=p.horizon*12;
    const series = r => [r.initial_gain,...r.gain_series.slice(0,end)];
    const base=series(a), stable=series(flat);
    const min=Math.min(0,...base,...stable), max=Math.max(0,...base,...stable);
    const step=Math.pow(10,Math.floor(Math.log10(Math.max(1,max-min)))-1);
    const hi=Math.ceil(max/step)*step, lo=Math.floor(min/step)*step;
    const x=i=>68+397*i/end, y=v=>19+(hi-v)*172/Math.max(1,hi-lo);
    const label=v=> Intl.NumberFormat("fr-FR",{notation:"compact",maximumFractionDigits:1}).format(v)+" €";
    const line=(s,alt)=>'<polyline points="'+s.map((v,i)=>x(i).toFixed(2)+','+y(v).toFixed(2)).join(" ")+
      '" stroke="'+(alt?"#ab652c":"#423224")+'" fill="none" stroke-width="2.4" '+(alt?'stroke-dasharray="6 5"':'')+'/>';
    const be=p.sell && a.be!=null && a.be<=end ? a.be : null;
    const tag=be==null?"":'<circle cx="'+x(be)+'" cy="'+y(base[be])+'" r="5" fill="#432e22" stroke="white" stroke-width="2"/>';
    const middle = Math.round(p.horizon/2);
    return '<svg class="vc-plot" viewBox="0 0 480 235" role="img" aria-label="Gain du projet et à prix stable, sur '+horizon(p)+'"><g fill="#61564c" font-size="12">'+
      [...new Set([lo,0,hi,hi>0?hi/2:lo/2])].filter(v=>v===0 || Math.abs(y(v)-y(0))>18)
        .map(v=>'<text x="58" y="'+(y(v)+4)+'" text-anchor="end">'+label(v)+'</text><path d="M68 '+y(v)+'h397" stroke="'+(v===0?"#ae9c8b":"#e4dfd6")+'" />').join("")+
      '<text x="68" y="221">Achat</text>'+(middle<p.horizon?'<text text-anchor="middle" x="'+x(middle*12)+'" y="221">'+LolaApp.format.duration(middle*12)+'</text>':'')+
      '<text x="465" y="221" text-anchor="end">'+horizon(p)+'</text></g>'+line(stable,true)+line(base,false)+tag+'</svg>';
  }
  function monthly(d) {
    const {inputs:p,result:a}=d, m=Finance.periodStatement(p,a);
    const {money,signed}=LolaApp.format;
    return list([
      ["Loyer potentiel hors charges",money(m.potential)],
      m.vacancy!==0 && ["Vacance et délai",money(-m.vacancy)],
      ["Charges du bien",money(-m.opex)],
      ["Loyer net de charges",money(m.noi),true],
      m.service>0 && ["Prêt et assurance",money(-m.service)],
      m.capex>0 && ["Travaux ponctuels",money(-m.capex)],
      p.afterTax && ["IR et prélèvements sociaux",money(-m.incomeTax)],
      [help("cashflow","Solde mensuel"),signed(m.cash),true]
    ]);
  }
  function summary(d,known) {
    const {inputs:p,result:a,personal:h,flat}=d, {money,number,signed,percent}=LolaApp.format;
    const key=(to,title,value,sub)=>cmd(to,'<span>'+title+'</span><strong>'+value+'</strong><small>'+sub+'</small>');
    const margin=(to,label,value)=>cmd(to,'<span>'+label+'</span><b>'+value+'</b>');
    const effort=Math.max(0,-a.cf_month), gap=p.effort_target-effort;
    const spare=h.available_liquidity, diff=a.irr==null?null:a.irr-p.required_return;
    const missing=LolaApp.reviewFields(p,a).filter(([k])=>k!=="salary");
    return context(p)+
      (missing.length?cmd("review","Estimation provisoire · "+missing.map(([,n])=>n).join(" · ")+" →","vc-pending"):"")+
      '<div class="vc-strip">'+
      key("funding","Coût total",money(a.total),"Apport de "+money(a.equity))+
      key("accounts",a.cf_month>0?"Excédent mensuel":"Effort mensuel",money(Math.abs(a.cf_month)),"Moyenne · année 1")+
      key("sale",(p.sell?"Gain à ":"Gain hors vente à ")+horizon(p),signed(a.gain),"TRI investisseur "+percent(a.irr))+
      key(known?"personal":"budget","Épargne après projet",known?money(h.savings_after):"À préciser",known?"Par mois · année 1":"Saisir le budget →")+'</div>'+
      '<div class="vc-split"><div><div class="vc-between"><h2>'+cmd("accounts","Le mois moyen ↗")+'</h2><small>Année 1</small></div>'+
      monthly(d)+'<div class="vc-between"><small>'+ (p.afterTax?"Impôt estimé inclus":"Hors impôt sur les revenus")+'</small>'+cmd("accounts","Tous les flux →")+'</div></div>'+
      '<div><div class="vc-between"><h2>'+cmd("sale",p.sell?"Gain à la revente ↗":"Gain hors vente ↗")+'</h2><small class="vc-keyline">Projet <i></i> Prix stable</small></div>'+
      plot(d)+'<div class="vc-between">'+help("breakeven",(p.sell?"Sans perte":"Seuil si vente")+" · "+threshold(a))+
      cmd("performance","Gain à prix stable <b>"+signed(flat.gain)+"</b>")+'</div></div></div>'+
      '<div class="vc-margins">'+margin("risk",gap<0?"Plafond dépassé · an 1":"Marge mensuelle · an 1",money(Math.abs(gap)))+
      margin("savings",!p.initial_liquidity?"Réserve disponible":spare<0?"Manque sur la réserve":"Au-delà de la réserve",p.initial_liquidity?money(Math.abs(spare)):"À préciser")+
      margin("performance","TRI vs cible de "+percent(p.required_return),diff===null?"Indisponible":(diff>=0?"+":"")+number(diff)+" pts")+'</div>'+
      '<div class="vc-links">'+cmd("review-inputs","Hypothèses du projet ↗")+
      cmd("fiscal",p.afterTax?"Impact fiscal · "+signed(-a.taxTotal):"Étudier la fiscalité")+
      cmd("full","Les quatre questions")+cmd("performance","Analyse détaillée →")+'</div>';
  }
  function cashTable(d) {
    const {inputs:p,result:a}=d;
    const periods=["monthly","year","cumulative"].map(t=>Finance.periodStatement(p,a,t));
    const row=(name,fn,total=false)=>[name,periods.map(m=>LolaApp.format.money(fn(m))),total];
    return table(["Poste","Mois moyen · an 1","Année 1","Cumul · "+horizon(p)],[
      row("Loyers encaissés",m=>m.rent),row("Charges du bien",m=>-m.opex),
      row("Résultat avant crédit et travaux",m=>m.noi,true),
      periods[2].capex>0 && row("Travaux ponctuels",m=>-m.capex),
      a.debt && row("Capital remboursé",m=>-m.principal),
      a.debt && row("Intérêts et assurance",m=>-m.interest-m.insurance),
      p.afterTax && row("IR et prélèvements sociaux",m=>-m.incomeTax),
      row(help("cashflow","Solde de trésorerie"),m=>m.cash,true)
    ],1);
  }
  function fiscal(d) {
    const {inputs:p,result:a}=d, {money,signed,percent}=LolaApp.format;
    if(!p.fiscal?.regime || p.fiscal.checked===false && !p.afterTax || FiscalDecision.needsProvisionReview(p))
      return ["Quelle fiscalité retenir ?","À préciser","Aucun impôt déduit par défaut","Paramètres nécessaires",
        list([["Mode de location",cmd("lease","Choisir ou modifier →")],["Régime et foyer",cmd("configure-tax","Configurer →")]]),
        "La comparaison utilise les revenus ou la tranche marginale renseignés.",["configure-tax","Configurer la fiscalité"],["project","Revoir le projet"]];
    const comp=FiscalDecision.compare(p,p.fiscal);
    const before = !p.afterTax ? a : Finance.projection({...p,afterTax:false},{limit:p.horizon});
    const options = comp.supported ? comp.good : [];
    const selected = options.find(o=>o.regime===p.fiscal.regime);
    if (!selected && p.afterTax) options.unshift({regime:p.fiscal.regime,fiscal:p.fiscal,result:a});
    const focus=options.findIndex(o=>o.regime===p.fiscal.regime);
    const col = [before,...options.map(o=>o.result)];
    const row = (title,read,total)=>[title,col.map(read),total];
    const delta=focus<0?null:col[focus+1].gain-before.gain;
    return ["Quel effet sur le gain ?",delta===null?"À vérifier":signed(delta),
      "Régime choisi · "+esc(Fiscality.label(p.fiscal))+" · "+horizon(p),
      p.fiscal.household?"Calcul différentiel du foyer":"Estimation à TMI fixe de "+percent(p.fiscal.tmi),
      table(["Indicateur","Avant impôt",...options.map(o=>esc(Fiscality.label(o.fiscal)))],[
        row("Solde mensuel · an 1",r=>signed(r.cf_month)),
        row("Impôts locatifs cumulés",r=>r.ledger?money(r.taxTotal-r.saleTax):"Hors calcul"),
        p.sell && row("Impôt à la vente",r=>r.ledger?money(r.saleTax):"Hors calcul"),
        row("Gain à "+horizon(p),r=>signed(r.gain),true),row("TRI investisseur",r=>percent(r.irr)),
        row("Première vente sans perte",threshold)
      ],focus<0?1:focus+2),
      !comp.supported || comp.good.length<2?"Comparaison incomplète. Vérifiez le périmètre et les plafonds.":"À droit constant · frais propres à chaque régime. Vérifiez les conditions d’éligibilité.",
      ["analyse-taxes","Vérifier le calcul"],["configure-tax","Modifier la fiscalité"]];
  }
  // Chaque ligne réutilise la valeur terminale de cette année. Le dernier
  // flux ne doit jamais cumuler les produits de deux cessions différentes.
  function returns(d) {
    const {inputs:p,result:a}=d, {money,percent,signed,duration}=LolaApp.format;
    const years = [...new Set([a.be==null?0:Math.ceil(a.be/12),1,5,10,20,p.horizon])]
      .filter(y=>y && y<=p.horizon).sort((a,b)=>a-b);
    const rows=years.map(y=>{
      const year=a.annual[y-1], flows=[-a.equity,...a.cf.slice(0,y*12)];
      flows[y*12]+=year.terminal;
      return [duration(y*12),[signed(year.gain),percent(Finance.irr(flows)),signed(year.van)],y===p.horizon];
    });
    return ["Le projet atteint-il ma cible ?",help("irr",percent(a.irr)),"TRI annuel sur "+horizon(p)+" · cible de "+percent(p.required_return),
      "Rendement selon la durée de détention",
      table(["Durée","Gain nominal",help("irr","TRI investisseur"),help("van","VAN à "+percent(p.required_return))],rows,2),
      "VAN à terme · "+signed(a.van)+" en euros d’aujourd’hui. "+(p.sell?"Vente aux dates indiquées.":"Bien conservé, hors frais et impôt de vente."),
      ["full","Rendements et levier"],["objectives","Modifier la cible"]];
  }
  function stress(d) {
    const {inputs:p,result:a}=d, {money,signed,percent,number}=LolaApp.format;
    const more=Math.min(12,p.vacancy+1), higher=p.rate+1;
    const variants=[["Projet retenu",null]];
    if(more>p.vacancy)variants.push(["Vacance · "+number(more)+" mois / an",{vacancy:more}]);
    if(a.debt && higher<=100){
      variants.push(["Taux du crédit · "+percent(higher),{rate:higher}]);
      if(more>p.vacancy) variants.push(["Les deux chocs réunis",{vacancy:more,rate:higher}]);
    }
    let peak=0,invalid=false;
    const rows=variants.map(([title,patch],i)=>{
      try {
        const r=patch?Finance.projection({...p,...patch},{limit:p.horizon}):a;
        if(patch && (r.inputs.vacancy!==(patch.vacancy??p.vacancy)||r.inputs.rate!==(patch.rate??p.rate)))
          throw Error("Hors limites");
        const cost=Math.max(0,-r.cf_month);
        peak=Math.max(peak,cost);
        return [title,[money(cost),signed(p.effort_target-cost),percent(r.irr)],i===variants.length-1];
      } catch {
        invalid=true;
        return [title,["Hors périmètre","—","—"]];
      }
    });
    const delta=peak-p.effort_target;
    return ["Le plafond de "+money(p.effort_target)+" tient-il ?",money(Math.abs(delta))+(delta>0?" de plus":" de marge"),
      "Effort mensuel · scénario le plus coûteux en an 1","Effort en année 1 et rendement sur "+horizon(p),
      table(["Hypothèse","Effort par mois","Marge par mois","TRI annuel"],rows,2),
      (invalid?"Certains scénarios sont exclus. ":"")+"Projet retenu · pic sur la détention de "+money(a.worst_effort)+" sur un mois, travaux inclus.",
      ["scenarios","Tester d’autres hypothèses"],["objectives","Modifier le plafond"]];
  }
  function study(d,key) {
    const {inputs:p,result:a}=d,{money,percent,signed}=LolaApp.format;
    const line=(label,val,sum)=>[label,money(val),sum];
    switch(key) {
      case "accounts":return [a.cf_month>0?"Quel excédent chaque mois ?":"Que dois-je verser chaque mois ?",
        money(Math.abs(a.cf_month)),"Moyenne en année 1 · plafond d’effort de "+money(p.effort_target),
        "Recettes et dépenses",cashTable(d),"Hors apport et cession. Le capital remboursé réduit la dette.",
        ["years","Voir les flux annuels"],["rental","Modifier les loyers et charges"]];
      case "funding":return ["Combien faut-il emprunter ?",money(a.debt),a.debt?"Sur "+horizon({horizon:p.years})+" · taux nominal de "+percent(p.rate):"Achat sans crédit",
        "Du prix du bien au financement",list([line("Prix du bien",a.price),line("Frais de notaire",a.notary),
          a.agency && line("Agence",a.agency), a.works && line("Travaux initiaux",a.works),a.furniture && line("Mobilier",a.furniture),
          a.bank && line("Frais bancaires",a.bank),line("Coût total de l’opération",a.total,true),
          line(help("equity","Apport personnel"),-a.equity),line("Emprunt nécessaire",a.debt,true)]),
        a.debt?"Première mensualité · "+money(a.payment+a.ins)+" dont "+money(a.ins)+" d’assurance.":"L’apport couvre le coût de l’opération.",
        a.debt?["schedule","Ouvrir l’échéancier"]:["optimization","Tester une offre"],["financing","Modifier le financement"]];
      case "sale":return [p.sell?"Combien reste-t-il à la vente ?":"Quelle valeur nette à terme ?",signed(a.exit),
        (p.sell?"Produit net de cession":"Valeur nette conservée")+" à "+horizon(p),
        "De la valeur du bien au gain",list([line("Valeur estimée",a.value),p.sell && line("Frais de vente",-a.sale_fee),
          p.sell && a.ira && line("Remboursement anticipé · indemnité",-a.ira),line("Capital restant dû",-a.remaining),
          p.sell && p.afterTax && line("Fiscalité de cession",-a.saleTax),
          line(p.sell?"Produit net de cession":help("propertynet","Valeur nette immobilière"),a.exit,true),
          line("Apport personnel",-a.equity),line("Flux cumulés hors sortie",a.distributions-a.effort),
          [help("gain","Gain à "+horizon(p)),signed(a.gain),true]]),
        "À prix stable · "+signed(d.flat.gain)+" de gain. Première vente sans perte · "+threshold(a)+".",
        ["full","Étudier la valeur de sortie"],["resale","Modifier la revente"]];
      case "performance":return returns(d);
      case "risk":return stress(d);
      case "fiscal":return fiscal(d);
    }
  }
  function analysis(d,key) {
    const [question,value,caption,name,body,note,cta,edit]=study(d,key);
    const choices={funding:["optimization","Négociation"],accounts:["full","Tous les postes"],sale:["strategy","Résidence principale"],
      performance:["risk","Tester les risques"],risk:["full","Marché, DPE et impayés"],fiscal:["review-inputs","Hypothèses"]};
    return context(d.inputs,key)+
      '<div class="vc-lead"><div><small>'+topics[key]+'</small><h2 tabindex="-1">'+question+'</h2></div><div><strong>'+value+'</strong><span>'+caption+'</span></div></div>'+
      '<div class="vc-paper"><h3>'+name+'</h3>'+body+'</div>'+
      '<div class="vc-footnote"><span>'+note+'</span>'+cmd(cta[0],cta[1]+" →")+'</div>'+
      '<div class="vc-links">'+cmd("summary","← Synthèse")+cmd(...choices[key])+cmd(edit[0],edit[1]+" ↗")+'</div>';
  }
  function annual(d) {
    const {inputs:p,result:a}=d,{money,signed}=LolaApp.format;
    return context(p,"accounts")+'<div class="vc-lead"><h2 tabindex="-1">Flux annuels</h2>'+cmd("accounts","← Trésorerie")+'</div>'+
      '<div class="vc-paper">'+table(["Année","Loyers","Charges et travaux","Crédit assuré",...(p.afterTax?["IR et PS"]:[]),"Solde",p.sell?"Gain si vente":"Gain hors vente"],
        a.annual.slice(0,p.horizon).map((r,i)=>[i+1,[money(r.rent),money(r.operating_costs+r.exceptional),money(r.debt_service),
          ...(p.afterTax?[money(r.incomeTax)]:[]),signed(r.cashflow),signed(r.gain)],i+1===p.horizon]),p.afterTax?5:4)+'</div>'+
      '<div class="vc-footnote">Solde hors apport et cession. Dépenses présentées en positif.'+cmd("full","Détail des flux →")+'</div>';
  }

  // La vue client utilise une liste blanche. Aucun revenu ni budget
  // personnel, même caché, ne fait partie de son contenu.
  const meeting=document.createElement("dialog");
  meeting.id="vc-show";
  meeting.setAttribute("aria-label","Présentation au client");
  $("main-content").append(meeting);
  function present(second=false) {
    const d=LolaApp.state.result;
    const {inputs:p,result:a,flat}=d, {money,percent,signed}=LolaApp.format;
    const title=second?"Le mois moyen en année 1":"L’investissement en quatre repères";
    const note=LolaApp.reviewFields(p,a).some(([k])=>k!=="salary")?"Hypothèses à vérifier":"Simulation indicative";
    const main=second?
      '<div class="vc-paper">'+monthly(d)+'<div class="vc-footnote">Solde de l’année 1 · '+signed(a.annual[0].cashflow)+' &nbsp; / &nbsp; Vacance · '+LolaApp.format.number(p.vacancy)+' mois par an</div></div>':
      '<div class="vc-strip"><span>Gain estimé · '+(p.sell?"vente à ":"hors vente à ")+horizon(p)+'</span><strong>'+signed(a.gain)+'</strong><span>'+signed(flat.gain)+' à prix stable</span></div>'+
      list([["Coût total de l’opération<small>Apport de "+money(a.equity)+" · prêt de "+money(a.debt)+"</small>",money(a.total)],
        [a.cf_month>0?"Excédent mensuel · an 1":"Effort mensuel · an 1",money(Math.abs(a.cf_month))],
        ["TRI investisseur · "+horizon(p),percent(a.irr)],["Première revente sans perte",threshold(a)]]);
    meeting.innerHTML='<div class="dossier"><div class="vc-top"><h2>Villa Candia &nbsp; / &nbsp; LOLA</h2><small>'+
      horizon(p)+' · '+mode(p)+'</small>'+cmd("leave","Quitter","vc-pill")+'</div>'+
      '<div class="vc-between"><h1 tabindex="-1">'+title+'</h1><span>'+(second?2:1)+' / 2</span></div>'+
      main+'<div class="vc-links">'+cmd("interactive","Tester une variante")+'<small>'+note+' · données personnelles masquées</small>'+
      (second?cmd("present","← Retour aux repères"):cmd("month","Le mois moyen →"))+'</div></div>';
    for(const button of meeting.querySelectorAll("[data-metric]"))button.replaceWith(button.textContent);
    if(!meeting.open)meeting.showModal();
    meeting.scrollTop=0;
    meeting.querySelector("h1").focus({preventScroll:true});
  }
  let expanded=false, yearly=false, lastRoute="", lastData=null;
  // Le défilement horizontal se limite aux tableaux qui le nécessitent.
  const tableObserver = new ResizeObserver(items=>{
    for(const {target} of items) {
      const wide=target.scrollWidth>target.clientWidth+2;
      target.parentElement?.classList.toggle("vc-wide-rows",wide);
    }
  });
  function paint(state) {
    tableObserver.disconnect();
    const {page,analysis:key,result:d}=state;
    const isStudy=page==="analysis", active=!!d.inputs.price && (page==="summary" || isStudy && topics[key]);
    const host=isStudy?$("vue-etude"):$("vue-bilan");
    const compact=Boolean(active && !expanded);
    document.body.classList.toggle("vc-reading",compact);
    document.body.classList.toggle("vc-annex",Boolean(expanded && active));
    for(const id of ["vue-bilan","vue-etude"]) $(id).hidden=!(compact && host.id===id);
    const nav=$("dossier-nav");
    nav.hidden=page!=="analysis" && page!=="strategy";
    for(const b of nav.children) {
      if(b.dataset.vue===(related[key]||key)) b.setAttribute("aria-current","page");
      else b.removeAttribute("aria-current");
    }
    if (!nav.hidden) $("vc-topic").value=related[key]||key;
    $("vc-topic").hidden=nav.hidden;
    $("vc-less").hidden=!expanded || !active;
    if(!compact)return;
    host.dataset.question=isStudy?key:"";
    const {inputs:p,result:a}=d;
    const todo=LolaApp.reviewFields(p,a);
    const focused=host.contains(document.activeElement)?document.activeElement.dataset.vue:null;
    const warning = !$("tax-warning").hidden ? esc($("tax-warning").textContent) :
      p.afterTax && FiscalDecision.needsProvisionReview(p)?"Vérifiez les provisions sur charges.":
      isStudy && todo.some(([k])=>k!=="salary")?"Estimation provisoire · Hypothèses à vérifier":"";
    host.innerHTML=(warning?cmd(!$("tax-warning").hidden || p.afterTax && FiscalDecision.needsProvisionReview(p)?"configure-tax":"review",warning,"vc-pending"):"")+
      (isStudy?(yearly?annual(d):analysis(d,key)):summary(d,!todo.some(([k])=>k==="salary")));
    for(const b of host.querySelectorAll("button[data-vue]")) {
      if(b.textContent.endsWith("↗")){
        b.textContent=b.textContent.slice(0,-1);
        b.insertAdjacentHTML("beforeend",'<svg class="vc-arrow" aria-hidden="true" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5"><path d="M3 13 13 3M5 3h8v8"/></svg>');
      }
    }
    for(const node of host.querySelectorAll(".vc-scroll")) tableObserver.observe(node);
    if(focused)host.querySelector('[data-vue="'+focused+'"]')?.focus({preventScroll:true});
  }
  function refresh(state) {
    if(lastRoute===state.page+"/"+state.analysis && lastData!==state.result) {
      lastData=state.result;
      paint(state);
    }
  }
  function route(state,direct) {
    lastRoute=state.page+"/"+state.analysis;
    lastData=state.result;
    yearly=false;
    expanded=direct && (state.page==="summary" || state.page==="analysis" && state.analysis!=="fiscal");
    paint(state);
  }
  function focusView(){
    const target=document.querySelector(".dossier:not([hidden]) h1");
    target?.focus({preventScroll:true});
    window.scrollTo({top:0,behavior:"instant"});
  }
  function edit(key){
    const app=LolaApp;
    app.showPage("project",false);
    if(app.state.page!=="project")return;
    if(key==="review")return $("bay-review").click();
    if(key==="budget" || key==="savings")key="personal";
    if(key==="lease")return $("bay-lease").click();
    if(["rental","resale","financing"].includes(key)){
      const button=$("row-"+key).querySelector(".bay-links button:last-child");
      button.click();
      return;
    }
    $("bay-more").open=true;
    const target=$("settings-"+key);
    target.open=true;
    target.querySelector("summary").focus();
    target.scrollIntoView({block:"start"});
  }
  function action(key) {
    const app=LolaApp, state=app.state;
    if(topics[key] || related[key]){
      app.showAnalysis(key);
      focusView();
    } else if(key==="summary" || key==="project"){
      app.showPage(key);
      focusView();
    } else if(key==="present" || key==="month")present(key==="month");
    else if(key==="leave")meeting.close();
    else if(key==="interactive"){meeting.close();VillaDocs.present();}
    else if(["full","less","schedule","years","personal"].includes(key)){
      expanded=key!=="less" && key!=="years";
      yearly=key==="years";
      paint(state);
      if(!expanded)return focusView();
      if(key==="personal")document.querySelector('[data-scroll="section-personal"]').click();
      const el=key==="schedule"?$("credit-plan"):$("vc-less");
      el.setAttribute("tabindex","-1");
      el.focus({preventScroll:true});
      el.scrollIntoView({block:"start"});
      window.dispatchEvent(new Event("resize"));
    } else if(["lease","budget","objectives","savings","financing","rental","resale","review"].includes(key))edit(key);
    else $(key)?.click();
  }
  const nav=$("dossier-nav");
  nav.innerHTML=Object.entries(topics).map(([id,name])=>cmd(id,name)).join("");
  const pick=document.createElement("select");
  pick.id="vc-topic";
  pick.hidden=true;
  pick.setAttribute("aria-label","Choisir une analyse");
  for(const [id,title] of Object.entries({...topics, optimization:"Négociation",scenarios:"Scénarios",strategy:"Résidence principale"}))pick.add(new Option(title,id));
  pick.onchange=()=>action(pick.value);
  $("page-analysis").before(pick);
  pick.insertAdjacentHTML("beforebegin",cmd("less","← Retour à la vue courte","vc-less"));
  document.querySelector(".vc-less").id="vc-less";
  $("vc-less").hidden=true;
  $("page-summary").before($("vc-less"));
  document.addEventListener("click",event=>{
    const button=event.target.closest("[data-vue]");
    if(button)action(button.dataset.vue);
  });
  return {route,refresh};
})();
