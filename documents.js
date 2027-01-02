/* Une liste blanche de lignes par document. Les données de travail ne sont
   ajoutées que sur demande explicite. Aucun projet JSON dans le ZIP client. */
"use strict";
window.VillaDocs = (() => {
  const $=id=>document.getElementById(id);
  const esc=Villa.esc;
  const dialog=()=>$("vc-dialog");
  const stamp=()=>new Date().toLocaleDateString("fr-FR");
  const app=()=>window.LolaApp;
  const printable=s=>typeof s==="number"?s.toLocaleString("fr-FR",{maximumFractionDigits:2}):s??"—";
  const article=(name,title,headings,rows,note,widths)=>({
    name,title:"Villa Candia   /   LOLA   ·   "+title,headings,rows,note,
    widths:widths||headings.map((_,i)=>i?19:30)
  });

  function catalog(d,privateMode=false) {
    const {inputs:p,result:a,personal:h}=d, n=p.horizon;
    const years=a.annual.slice(0,n);
    const mode=(p.afterTax?Fiscality.label(p.fiscal)+" · après impôt estimé":"Avant impôt")+
      " · "+n+" ans · "+(p.sell?"Revente":"Conservation sans frais de vente");
    const missing=app().reviewFields(p,a).filter(([k])=>k!=="salary").map(([,label])=>label);
    const note=mode+". Montants en euros, arrondis à l’affichage."+
      (missing.length?" Estimation provisoire. À vérifier · "+missing.join(", ")+".":"");
    const rows=(...pairs)=>pairs.map(([label,value,unit])=>[label,value,unit||"€"]);
    const header=["Indicateur","Valeur","Unité"];
    const summary=article("Décision","Fiche de décision",header,rows(
      ["Gain net",a.gain],["Solde mensuel moyen en année 1",a.cf_month,"€/mois"],
      ["Effort moyen sur la détention",a.effort/(12*n),"€/mois"],
      ["Effort mensuel maximal simulé",a.worst_effort],
      ["Date du pic",LolaDecision.when(LolaDecision.reading(a).month)," "],...(p.vacancy && !p.vacancy_actual?[["Pic en vacance regroupée",Villa.stress(d)]]:[]),
      ["TRI investisseur",a.irr,"%/an"],["Objectif de rendement",p.required_return,"%/an"],
      ["Valeur actuelle nette",a.van],["Équilibre à la revente",a.be!=null&&a.be<=n*12?a.be:"Non atteint","mois"],
      ["Rendement locatif brut",a.gross_yield,"%"],["Rendement net de charges · an 1",a.net_yield,"%"],
      ["Gain à prix stable",d.flat.gain],[p.sell?"Produit net de cession":"Valeur nette conservée",a.exit],
      ["Solde cumulé hors sortie",a.distributions-a.effort],["Apport mobilisé",a.equity]
    ),note,[48,28,18]);
    const cash=Encre.cashRows(a);
    const expenses=article("Dépenses","Trésorerie locative",["Poste","An 1 / mois","Moyenne / mois","Cumul"],
      cash.map(r=>[r.label,r.first,r.mean,r.full]),mode+". Hors apport et cession. Sorties négatives. Soldes après sous-totaux.",[45,20,20,20]);
    expenses.levels=cash.map(r=>r.level);
    const finance=article("Financement","Plan de financement",["Emplois et ressources","Valeur","Unité"],rows(
      ["Prix d’achat",p.price],["Frais de notaire",a.notary],["Agence",p.agency],["Travaux",p.works],
      ["Mobilier",p.furniture],["Coût d’investissement immobilier",a.acquisition_cost],["Frais bancaires",p.bank],
      ["Coût initial du projet",a.total],["Apport mobilisé",a.equity],["Capital emprunté",a.debt],
      ["Total des ressources",a.equity+a.debt],["Durée du prêt",a.debt?p.years:null,"ans"],
      ["Taux nominal",a.debt?p.rate:null,"%/an"],["Assurance",a.debt?p.insurance:null,"%/an"],
      ["Première échéance, assurance comprise",a.payment+a.ins],["Intérêts sur la détention",a.interest_paid],
      ["Assurance sur la détention",a.insurance_paid],["Capital restant dû à terme",a.remaining]
    ),note,[48,26,18]);
    const flows=article("Flux","Trésorerie annuelle",["An","Loyers","Charges","Travaux","Crédit","Impôts locatifs","Solde","Dette","Gain net"],
      years.map(y=>[y.year,y.rent,y.operating_costs,y.exceptional,y.debt_service,p.afterTax?y.incomeTax:null,y.cashflow,y.remaining,y.gain]),
      mode+". Solde hors sortie. Gain cumulé avec sortie selon le mode retenu.",[7,15,14,13,15,19,15,15,15]);
    const fiscal=a.ledger?[article("Fiscalité","Annexe fiscale",["An","Régime","Recettes","Base","Écart IR","PS","Amort. déduit","Total locatif"],
      a.ledger.rows.slice(0,n).map(y=>[y.year,Fiscality.regimes[y.appliedRegime],y.rent,y.base,y.ir,y.ps,y.amort,y.total]),
      mode+". Barème 2026 sur revenus 2025 ou tranche fixe, règles constantes. PS = prélèvements sociaux.",[7,25,15,15,14,14,17,17]),
      article("Sortie","Fiscalité à la sortie",header,rows(
        ["Fiscalité locative cumulée",a.taxTotal-a.saleTax],["Impôt de cession et reprises",p.sell?a.saleTax:null],
        ["Fiscalité totale",a.taxTotal],["Gain avant impôt",a.gain+a.taxTotal],["Gain après impôt",a.gain]),
        "Impôts déjà déduits des flux. "+(p.fiscal.household?"Calcul différentiel du foyer.":"Estimation à tranche fixe.")+" IFI et situations complexes exclus.")]:[];
    const changes=[["Projet",{}],["Prix stable",{growth:0}],["Vacance + 1 mois",{vacancy:Math.min(12,p.vacancy+1)}],
      ["Vacance regroupée",{vacancy_actual:true}],["Loyer −10 %",{rent:p.rent*.9}]];
    if(a.debt) changes.push(["Taux + 1 point",{rate:p.rate+1}]);
    const stress=article("Sensibilité","Sensibilité des résultats",["Hypothèse","Gain net","Écart","Solde / mois an 1","Pic mensuel","TRI (%)","VAN"],
      changes.map(([name,params])=>{
        try{
          const x=Finance.projection({...p,...params},{limit:n});
          return [name,x.gain,x.gain-a.gain,x.cf_month,x.worst_effort,x.irr,x.van];
        }catch{return [name,"Indisponible",null,null,null,null,null];}
      }),mode+". Hypothèses testées séparément. Écart par rapport au projet. Hors probabilité.",[27,16,15,22,18,14,15]);
    const method=article("Méthode","Hypothèses et conventions",header,rows(
      ["Durée de détention",n,"ans"],["Surface",p.surface||null,"m²"],["Loyer hors charges",p.rent,"€/mois"],
      ["Vacance annuelle",p.vacancy,"mois"],["Répartition",p.vacancy_actual?"Calendaire":"Lissée"," "],
      ["Délai de location",p.letting_delay,"mois"],["Indexation du loyer",p.rent_growth,"%/an"],
      ["Évolution des charges",p.cost_growth,"%/an"],["Évolution de la valeur",p.growth,"%/an"],
      ["Valeur initiale après travaux",a.market],["Frais de revente",p.sell?p.sale_fee:null,"%"],
      ["Taux d’actualisation",p.required_return,"%/an"],["Gain net","Sortie + soldes cumulés − apport"," "],
      ["TRI investisseur","Flux mensuels annualisés"," "],["Équilibre","Première vente sans perte nominale"," "],
      ["Fiscalité","Barème 2026 sur revenus 2025, figé"," "],
      ["Références Service Public","F1991, F32744, F10864, F1419"," "]
    ),mode+". Détention directe en métropole. Vérifier les justificatifs, la fiscalité et le financement.",[38,53,14]);
    const series=LolaStudio.seriesOf(a);
    const path=article("Trajectoire","Trajectoire du gain net",
      ["An","Valeur","Dette","Sortie nette","Solde annuel","Solde cumulé","Gain net","Prix stable¹"],
      [[0,a.market,a.debt,a.initial_exit,0,0,series[0],d.flat.initial_gain],
        ...years.map((y,i)=>[y.year,y.value,y.remaining,y.terminal,y.cashflow,
          y.gain-y.terminal+a.equity,series[12*(i+1)],d.flat.annual[i]?.gain])],
      note+" ¹ Gain du projet à prix stable. Sortie selon le mode choisi. Les soldes excluent la sortie et l’apport.",[8,17,17,19,19,19,18,18]);
    const split=Notaire.estimate(p.price,p.feeGuide);
    if(split && split.total===a.notary)finance.rows.splice(2,0,...rows(
      ["dont taxes et contributions",split.taxes],["dont émolument de vente HT",split.fee],["dont formalités et débours",p.feeGuide.costs]));
    const list=[
      ["decision","Fiche de décision","Synthèse et dépenses mensuelles",[summary,expenses]],
      ["finance","Plan de financement","Coût, apport, emprunt et assurance",[finance]],
      ["credit","Échéancier du crédit","Annuités et mensualités du prêt complet",LolaCredit.schedule(d)||[]],
      ["flows","Flux de trésorerie","Recettes et dépenses année par année",[flows]],
      ["tax","Annexe fiscale","Base, IR, prélèvements et cession",fiscal],
      ["stress","Analyse de sensibilité","Effet d’une variation de prix, de loyer ou de vacance",[stress]],
      ["path","Trajectoire du gain","Dette, valeur de sortie et gain à prix stable par année",[path]],
      ["method","Hypothèses et méthode","Paramètres et conventions du calcul",[method]]
    ];
    if(privateMode) list.push(["private","Budget privé","Revenus et liquidités du foyer · confidentiel",[
      article("Privé","Document de travail confidentiel",header,rows(
        ["Revenu avant IR",p.salary,"€/mois"],["IR hors location",h.tax_income,"€/mois"],["Dépenses courantes",p.living,"€/mois"],
        ["Épargne avant projet",h.savings_before,"€/mois"],["Épargne après projet",h.savings_after,"€/mois"],
        ["Liquidités après apport",h.remaining_liquidity],["Réserve cible",p.minimum_reserve],
        ["Endettement estimé",d.borrowing.debt_ratio,"%"]), "Document privé. Ne pas transmettre sans vérification.",[42,25,18])]]);
    return list.map(([id,title,sub,tabs])=>({id,title,sub,tabs:tabs.map(t=>({...t,
      title:t.title.replace(/^LOLA +\//,"Villa Candia / LOLA /"),note:t.note+" · "+stamp()}))}));
  }

  // Exports propres à la vue active. Ils utilisent le dernier calcul validé à l’écran.
  function context(d,key){
    const state=app().state, a=d.result, p=d.inputs;
    const note=(p.afterTax?Fiscality.label(p.fiscal)+" · après impôt":"Avant impôt")+
      " · "+p.horizon+" ans · "+(p.sell?"Revente":"Conservation")+" · "+stamp();
    const scenarios=(title,pairs,detail)=>article("Variantes",title,
      ["Hypothèse","Gain net","Écart","Solde / mois an 1","Pic mensuel","Impôt¹","TRI (%)","VAN"],
      pairs.map(([label,r])=>r?[label,r.gain,r.gain-a.gain,r.cf_month,r.worst_effort,
        p.afterTax?r.taxTotal:null,r.irr,r.van]:[label,"Indisponible",null,null,null,null,null,null]),
      note+". ¹ Impôts cumulés du projet si activés. "+detail,[36,16,15,20,16,16,14,16]);
    if(key==="scenarios"){
      const pairs=LolaScenarios.exportRows();
      if(pairs.length)return scenarios("Scénarios testés",[["Projet",a],...pairs],"Ensemble combine les hypothèses saisies.");
    }
    if(key==="risk" && state.riskResult){
      const pairs=LolaScenarios.stressRows(d,state.riskResult).map(x=>[x.label.replace("¹",""),x.a]);
      return scenarios("Résistance aux chocs",pairs,$("risk-outlook").querySelector("small")?.textContent||"");
    }
    if(key==="optimization" && state.optimizationResult?.length){
      const {money,percent}=app().format;
      const tests=state.optimizationResult.map(v=>{
        const c=v.changes;
        const t="price" in c?money(c.price):"rent" in c?money(c.rent)+" HC":"rate" in c?percent(c.rate):
          "years" in c?c.years+" ans":money(v.equity);
        return [v.label,t,v.delta_cashflow,v.delta_van,v.van,v.delta_equity];
      });
      return article("Leviers","Négociation",["Levier","Hypothèse","Écart / mois an 1","Écart VAN","VAN","Écart d’apport"],tests,
        note+". Leviers validés, valeur de marché constante pour le prix. Hors simulation ponctuelle d’offre.",[30,22,22,20,20,20]);
    }
    if(key==="strategy" && state.strategyResult && state.residence.price && p.price){
      const c=state.strategyResult,A=c.strategies.A,B=c.strategies[c.alternative_key];
      const data=(name,get)=>[name,get(A),get(B)];
      return article("Résidence","Résidence principale",["À ressources égales","RP immédiate",B.name],[
        data("Capital commun",()=>c.initial),data("Budget commun / mois",()=>c.budget),
        data("Apport initial",x=>x.acquisition[0]),data("Coût net / mois an 1",x=>x.monthly_first_year),
        data("Patrimoine immobilier net",x=>x.final_property),data("Placement",x=>x.feasible?x.final_portfolio:null),
        data("Patrimoine final",x=>x.feasible?x.final_wealth:null),data("Réserve respectée",x=>x.feasible?"Oui":"Non")
      ],note+". Confidentiel. Derniers paramètres validés. Comparaison indicative sous réserve du financement.",[40,25,42]);
    }
    return null;
  }

  function openAnalysis(){
    if(!app().applySettings())return;
    const key=app().state.analysis;
    const groups={
      fiscal:["tax"], funding:["finance","credit"], accounts:["flows","path"], performance:["path","flows","stress"],
      sale:["path","tax"], optimization:["study","finance"], risk:["study","stress"],
      scenarios:["study","stress"], strategy:["study"]
    };
    open(null,key==="strategy",{key,ids:groups[key]||["path"],title:$("analysis-title").textContent});
  }

  function clientSheet(d) {
    const tpl=document.createElement("template");
    tpl.innerHTML=LolaProjects.sheetHTML(d);
    tpl.content.querySelectorAll(".sheet-local,.expense-period").forEach(x=>x.remove());
    tpl.content.querySelectorAll("[id]").forEach(x=>x.removeAttribute("id"));
    tpl.content.querySelectorAll(".sheet-index").forEach((x,i)=>x.textContent=(i+1)+" / 2");
    return tpl.innerHTML;
  }
  function table(t) {
    const line=(r,tag,i)=>((t.levels?.[i] || /^(Total |Coût initial|Gain après impôt|Fiscalité totale)/.test(r[0]))?'<tr class="ink-total">':"<tr>")+r.map(v=>`<${tag}>${esc(printable(v))}</${tag}>`).join("")+"</tr>";
    return `<section class="vc-page"><header>Villa Candia &nbsp; / &nbsp; LOLA</header>
      <h2>${esc(t.title.split("·").slice(1).join("·")||t.name)}</h2><p>${esc(t.note)}</p>
      <table><thead>${line(t.headings,"th")}</thead><tbody>${t.rows.map((r,i)=>line(r,"td",i)).join("")}
      ${t.totals?line(t.totals,"th"):""}</tbody></table>
      <p>Étude indicative · Montants en euros sauf indication contraire. Les scénarios ne garantissent ni rendement ni financement.</p></section>`;
  }
  function printPages(d,selection){
    const paper=$("print-copy");
    paper.replaceChildren();
    for(const entry of selection) {
      if(entry.id==="comparison")VillaReport.mount(paper,entry.study,true);
      else if(entry.id!=="decision")paper.insertAdjacentHTML("beforeend",entry.tabs.map(table).join(""));
      else paper.insertAdjacentHTML("beforeend",clientSheet(d));
    }
    document.documentElement.classList.add("print-sheet-only","print-villa");
    window.print();
  }
  window.addEventListener("afterprint",()=>document.documentElement.classList.remove("print-villa"));
  // Même identité dans le dossier autonome, sans dépendance réseau.
  const fileCSS=`body{font:14px/1.5 Arial,sans-serif;color:#192e40;font-variant-numeric:tabular-nums;margin:0}
    header{font:22px Georgia;color:#192e40;border-bottom:1px solid #245861;padding:10px 0}
    h2{font:30px Georgia}p{color:#535e66}table{border-collapse:collapse;width:100%}
    td,th{text-align:right;border-bottom:1px solid #d3dadc;padding:7px}tr>*:first-child{text-align:left}
    thead th{background:#192e40;color:white}.ink-total,tbody th{background:#e4ebed;font-weight:bold;color:#245861}
    section{margin:0 auto 1em;max-width:820px}section+section{break-before:page}
    .ink-page svg{width:100%;display:block}
    @media screen{.vc-page{padding:16px;overflow:auto}.ink-page{overflow:auto}.ink-page svg{min-width:630px}}
    @page{size:A4;margin:13mm}@page ink{size:A4;margin:0}
    @media print{body{font-size:9pt;print-color-adjust:exact}tr{break-inside:avoid}td,th{padding:4pt 2pt}
    .ink-page{page:ink;width:209.8mm;margin:0}.ink-page svg{height:296.6mm}}`;
  const confidential=s=>s.id==="private"||s.confidential;
  async function bundle(selection,d){
    const files={};
    for(const [i,s] of selection.entries()){
      files[(i+1)+"-"+s.id+".html"]='<!doctype html><html lang="fr"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Villa Candia · '+esc(s.title)+'</title><style>'+fileCSS+'</style><body>'+(s.id==='decision'?clientSheet(d):s.tabs.map(table).join(""))+"</body></html>";
    }
    files["Villa-Candia.xlsx"]=new Uint8Array(await LolaWorkbook.create(selection.flatMap(x=>x.tabs)).arrayBuffer());
    const link=document.createElement("a");
    link.href=URL.createObjectURL(LolaWorkbook.archive(files).slice(0,undefined,"application/zip"));
    link.download="Villa-Candia-LOLA-"+(selection.some(confidential)?"PRIVE-":"")+"Dossier.zip";
    link.click();
    setTimeout(()=>URL.revokeObjectURL(link.href),30000);
  }
  function show(title,html,wide=false) {
    const el=dialog();
    el.classList.toggle("vc-stage",wide);
    $("vc-content").innerHTML=`<h2 id="vc-title" tabindex="-1">${esc(title)}</h2>`+html;
    if(!el.open)el.showModal();
    el.scrollTop=0;
    $("vc-title").focus({preventScroll:true});
  }
  function open(saved=null,privateMode=false,focus=null) {
    if(!saved && !app().applySettings())return;
    const data=saved||app().projectData();
    const d=Finance.analyze(data.inputs);
    const has=!!d.inputs.price;
    const list=has?catalog(d,privateMode):[];
    const study=has && focus && (privateMode||focus.key!=="strategy") ? context(d,focus.key):null;
    if(study)list.unshift({id:"study",title:study.title.split("·").at(-1).trim(),sub:"Détail de l’analyse en cours",tabs:[study],confidential:focus.key==="strategy"});
    const available=focus?.ids.filter(id=>list.some(x=>x.id===id&&x.tabs.length));
    const compare={id:"comparison",title:"Comparaison des projets",tabs:[]};
    const alternatives=has && !$("meeting19").open ? LolaStorage.listProjects({summary:true}):[];
    let active=null;
    if(!saved && has && !$("meeting19").open) {
      try {active=LolaProjects.documentComparison(data);} catch { /* Ancien comparatif indisponible. */ }
    }
    const canCompare=active || alternatives.length;
    const selectedIds=focus?available:["decision"];
    show(focus?"Exporter · "+focus.title:"Documents",`
      <p class="vc-note">${has?esc([Villa.code(data.dossier),Villa.caption(d.inputs)].filter(Boolean).join(" · ")):"Saisissez un prix ou ouvrez une simulation pour préparer un dossier."}</p>
      ${data.taxNotice?`<p class="vc-note" role="alert">${esc(data.taxNotice)}</p>`:""}
      ${has?`<div class="vc-tabs"><button id="vc-client" aria-pressed="${!privateMode}">Dossier client</button>
        <button id="vc-private" aria-pressed="${privateMode}">Travail privé</button></div>
        <p class="vc-note">${privateMode?"Le budget et les comparaisons de résidence sont confidentiels. Vérifiez la sélection avant tout envoi.":"Sans noms, adresse ni revenus du foyer. Les résultats fiscaux restent visibles."}</p>
        ${focus?`<p class="vc-note">Sélection adaptée à la rubrique. Les exports reprennent la durée du projet, indépendamment du curseur.${focus.ids.includes("study")&&!study?" Détail indisponible. Vérifiez les paramètres de l’analyse et le mode de confidentialité.":""}</p>`:""}
        <div class="cap-pack" role="group" aria-label="Pièces à inclure">
          <button id="vc-simple">Fiche seule</button><button id="vc-meeting">Rendez-vous</button>
          <button id="vc-all">Dossier complet</button>
        </div>
        ${canCompare?`<details id="vc-pairing">
          <summary>Comparaison des projets <span id="vc-pair-count"></span></summary>
          ${active?`<label><input id="vc-use-current" type="checkbox"> Reprendre le comparateur · ${active.study.columns.length} projets sur ${active.study.horizon} ans</label>`:""}
          <div id="vc-alternatives"><small>A · Dossier ouvert · ${d.inputs.horizon} ans. Choisissez jusqu’à trois variantes.</small>
          ${alternatives.map(x=>`<label><input type="checkbox" value="${esc(x.id)}">${esc(x.name)}</label>`).join("")}</div>
          <small id="vc-pair-info" role="status"></small></details>`:""}
        <details id="vc-pieces" ${privateMode||focus?"open":""}>
          <summary><span id="vc-count"></span><span>Personnaliser</span></summary>
          <div id="vc-list">${list.map((x,i)=>`<div class="vc-line"><label><input type="checkbox" value="${x.id}" ${selectedIds.includes(x.id)&&x.tabs.length?"checked":""} ${!x.tabs.length?"disabled":""}>
          <span><b>${x.title}</b><small>${x.tabs.length?x.sub:x.id==="credit"?"Sans emprunt":"Configurez la vue après impôt"}</small></span></label>
          ${x.tabs.length?`<button data-look="${i}" aria-label="Aperçu · ${esc(x.title)}">Aperçu</button>`:""}</div>`).join("")}</div>
        </details>
        <p class="vc-note" id="vc-message" role="status"></p>
        <div class="vc-actions"><button id="vc-print">Imprimer / PDF</button><button id="vc-excel">Excel</button><button id="vc-pack">ZIP · HTML + Excel</button></div>`:""}
      <button id="vc-comparison-doc">Comparaison des investissements · PDF et Excel →</button>
      ${!saved?`<button id="vc-raw">Sauvegarde JSON privée · revenus inclus →</button>`:""}
      <div id="vc-preview"></div>`);
    $("vc-comparison-doc").onclick=()=>{dialog().close();LolaProjects.openComparator();};
    if($("meeting19").open){
      $("vc-comparison-doc").hidden=true;
      if(has)$("vc-private").hidden=true;
    }
    if(!saved)$("vc-raw").onclick=()=>{dialog().close();$("export-project").click();};
    if(!has)return;
    const presets={
      "vc-simple":["decision"],
      "vc-meeting":["decision","finance","flows","tax","stress"],
      "vc-all":list.filter(x=>!confidential(x)).map(x=>x.id)
    };
    for(const id of Object.keys(presets))$(id).onclick=()=>{
      if(id==="vc-simple" && canCompare){
        for(const box of $("vc-pairing").querySelectorAll("input"))box.checked=false;
        syncCompare();
      }
      for (const field of $("vc-list").querySelectorAll("input")) {
        const item=list.find(s=>s.id===field.value);
        field.checked=!field.disabled && presets[id].includes(item.id) && !confidential(item);
      }
      syncSelection();
    };
    function syncCompare(){
      const reuse=$("vc-use-current")?.checked;
      const choices=[...$("vc-alternatives").querySelectorAll("input")];
      const ids=choices.filter(x=>x.checked).map(x=>x.value);
      choices.forEach(x=>x.disabled=!x.checked && ids.length>=3);
      $("vc-alternatives").hidden=!!reuse;
      compare.tabs=[];compare.invalid=false;
      let info="";
      if(reuse || ids.length) {
        try {
          const picked=LolaProjects.documentComparison(data,reuse?null:ids);
          if(!picked)throw Error("Ouvrez Comparer pour actualiser les projets.");
          Object.assign(compare,picked);
          info=picked.labels.map((v,i)=>"ABCD"[i]+" · "+v).join("  /  ")+" — "+picked.study.horizon+" ans · hors budget du foyer.";
        } catch(e){info=e.message;compare.invalid=true;}
      }
      $("vc-pair-info").textContent=info;
      $("vc-pair-count").textContent=compare.tabs.length?compare.study.columns.length+" projets inclus":"Facultatif";
    }
    if(canCompare){
      if(active && app().state.page==="compare"){
        $("vc-use-current").checked=true;
        $("vc-pairing").open=true;
      }
      $("vc-pairing").onchange=()=>{syncCompare();syncSelection();};
      syncCompare();
    }
    const selected=()=>list.filter(x=>$("vc-list").querySelector('[value="'+x.id+'"]').checked).concat(compare.tabs.length?[compare]:[]);
    function syncSelection(){
      const items=selected();
      $("vc-count").textContent=items.length+(items.length>1?" pièces":" pièce");
      $("vc-message").textContent=items.length?items.map(x=>x.title).join(" · "):"Choisissez une pièce à exporter.";
      for(const [id,ids] of Object.entries(presets)){
        const active=!(id==="vc-simple" && compare.tabs.length) && list.every(x=>!x.tabs.length || items.includes(x)===ids.includes(x.id));
        $(id).setAttribute("aria-pressed",String(active));
      }
      for(const id of ["vc-print","vc-excel","vc-pack"])$(id).disabled=!items.length || !!compare.invalid;
      $("vc-preview").replaceChildren();
    }
    $("vc-list").onchange=syncSelection;
    syncSelection();
    const choose=async(fn,items=selected())=>{
      if(!items.length){$("vc-message").textContent="Choisissez au moins une pièce.";return;}
      if(items.some(confidential)&&!confirm("Cette sélection contient des données de budget privées. Continuer ?"))return;
      try{await fn(items);}catch(e){$("vc-message").textContent=e.message;}
    };
    const xls=items=>LolaWorkbook.download(items.flatMap(x=>x.tabs),"Villa-Candia-LOLA-"+(items.some(confidential)?"PRIVE-":"")+items.map(x=>x.id).join("-"));
    $("vc-client").onclick=()=>open(saved,false,focus);
    $("vc-private").onclick=()=>open(saved,true,focus);
    $("vc-pack").onclick=()=>choose(items=>bundle(items,d));
    $("vc-print").onclick=()=>choose(items=>printPages(d,items));
    $("vc-excel").onclick=()=>choose(xls);
    $("vc-list").onclick=e=>{
      const target=e.target.closest("button");if(!target)return;
      const item=list[target.dataset.look];
      $("vc-preview").innerHTML='<button id="vc-up">↑ Documents</button>'+(item.id==="decision"?clientSheet(d):item.tabs.map(table).join(""));
      $("vc-up").onclick=()=>dialog().scrollTop=0;
      $("vc-up").focus();$("vc-preview").scrollIntoView({block:"start"});
    };
  }


  function present(){
    if(!app().applySettings())return;
    $("files").open=false;
    if(!app().state.inputs.price)return open();
    VillaMeeting.start([app().projectData()]);
  }
  window.addEventListener("DOMContentLoaded",()=>{
    $("vc-close").onclick=()=>dialog().close();
    $("vc-docs").onclick=()=>{
      if (LolaApp.state.page==="compare" && window.LolaProjects?.comparisonDocuments()) return;
      open();
    };
    dialog().addEventListener("close",()=>{$("vc-content").replaceChildren();dialog().classList.remove("vc-stage");});
    document.querySelectorAll(".vc-present").forEach(b=>b.onclick=present);
  });
  return {open,openAnalysis,present,catalog};
})();
