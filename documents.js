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
      ["Effort mensuel maximal simulé",a.worst_effort],...(p.vacancy && !p.vacancy_actual?[["Pic en vacance regroupée",Villa.stress(d)]]:[]),
      ["TRI investisseur",a.irr,"%/an"],["Objectif de rendement",p.required_return,"%/an"],
      ["Valeur actuelle nette",a.van],["Équilibre à la revente",a.be!=null&&a.be<=n*12?a.be:"Non atteint","mois"],
      ["Rendement locatif brut",a.gross_yield,"%"],["Rendement net de charges · an 1",a.net_yield,"%"],
      ["Gain à prix stable",d.flat.gain],[p.sell?"Produit net de cession":"Valeur nette conservée",a.exit],
      ["Solde cumulé hors sortie",a.distributions-a.effort],["Apport mobilisé",a.equity]
    ),note,[48,28,18]);
    const expenses=article("Dépenses","Budget locatif",["Poste","An 1 / mois","Moyenne / mois","Cumul"],
      LolaProjects.expenseReport(d).rows.filter(r=>r.active||["income","total"].includes(r.level))
        .map(r=>[r.label,r.first,r.mean,r.full]),mode+". Hors apport et cession. Les sous-totaux incluent les postes détaillés.",[45,20,20,20]);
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
    const list=[
      ["decision","Fiche de décision","Synthèse et dépenses mensuelles",[summary,expenses]],
      ["finance","Plan de financement","Coût, apport, emprunt et assurance",[finance]],
      ["credit","Échéancier du crédit","Annuités et mensualités du prêt complet",LolaCredit.schedule(d)||[]],
      ["flows","Flux de trésorerie","Recettes et dépenses année par année",[flows]],
      ["tax","Annexe fiscale","Base, IR, prélèvements et cession",fiscal],
      ["stress","Analyse de sensibilité","Effet d’une variation de prix, de loyer ou de vacance",[stress]],
      ["method","Hypothèses et méthode","Paramètres et conventions du calcul",[method]]
    ];
    if(privateMode) list.push(["private","Budget privé","Revenus et liquidités du foyer · confidentiel",[
      article("Privé","Document de travail confidentiel",header,rows(
        ["Revenu avant IR",p.salary,"€/mois"],["IR hors location",h.tax_income,"€/mois"],["Dépenses courantes",p.living,"€/mois"],
        ["Épargne avant projet",h.savings_before,"€/mois"],["Épargne après projet",h.savings_after,"€/mois"],
        ["Liquidités après apport",h.remaining_liquidity],["Réserve cible",p.minimum_reserve],
        ["Endettement estimé",d.borrowing.debt_ratio,"%"]), "Document privé. Ne pas transmettre sans vérification.",[42,25,18])]]);
    return list.map(([id,title,sub,tabs])=>({id,title,sub,tabs:tabs.map(t=>({...t,
      title:t.title.replace(/^LOLA +\//,"Villa Candia / LOLA /"),note:t.note+" · V19 · "+stamp()}))}));
  }

  function table(t) {
    const line=(r,tag)=>"<tr>"+r.map(v=>`<${tag}>${esc(printable(v))}</${tag}>`).join("")+"</tr>";
    return `<section class="vc-page"><header>Villa Candia &nbsp; / &nbsp; LOLA</header>
      <h2>${esc(t.title.split("·").slice(1).join("·")||t.name)}</h2><p>${esc(t.note)}</p>
      <table><thead>${line(t.headings,"th")}</thead><tbody>${t.rows.map(r=>line(r,"td")).join("")}
      ${t.totals?line(t.totals,"th"):""}</tbody></table>
      <p>Étude indicative · Montants en euros sauf indication contraire. Les scénarios ne garantissent ni rendement ni financement.</p></section>`;
  }
  function printPages(d,selection){
    const paper=$("print-copy");
    paper.replaceChildren();
    for(const entry of selection) {
      if(entry.id!=="decision")paper.insertAdjacentHTML("beforeend",entry.tabs.map(table).join(""));
      else {
        const tpl=document.createElement("template");
        tpl.innerHTML=LolaProjects.sheetHTML(d);
        tpl.content.querySelectorAll(".sheet-local,.expense-period").forEach(x=>x.remove());
        tpl.content.querySelectorAll("[id]").forEach(x=>x.removeAttribute("id"));
        tpl.content.querySelectorAll(".sheet-index").forEach((x,i)=>x.textContent=" · "+(i+1)+"/2");
        paper.append(tpl.content);
      }
    }
    document.documentElement.classList.add("print-sheet-only","print-villa");
    window.print();
  }
  window.addEventListener("afterprint",()=>document.documentElement.classList.remove("print-villa"));
  const fileCSS="body{font:15px/1.5 system-ui;color:#302821;margin:5%;font-variant-numeric:tabular-nums}header{border-bottom:1px solid #bca88f;padding:12px 0}h2{font:32px Georgia}p{font-size:.9em}table{border-collapse:collapse;width:100%}td,th{padding:8px;text-align:right;border-bottom:1px solid #ddd}tr>*:first-child{text-align:left}th{background:#f5f2eb}tr{break-inside:avoid}section+section{break-before:page;margin-top:3em}@media print{body{font-size:9pt;margin:0}td,th{padding:4pt}section+section{margin-top:0}}";
  async function bundle(selection){
    const files={};
    for(const [i,s] of selection.entries()){
      files[(i+1)+"-"+s.id+".html"]='<!doctype html><html lang="fr"><meta charset="utf-8"><title>Villa Candia · '+esc(s.title)+'</title><style>'+fileCSS+'</style><body>'+s.tabs.map(table).join("")+"</body></html>";
    }
    files["Villa-Candia.xlsx"]=new Uint8Array(await LolaWorkbook.create(selection.flatMap(x=>x.tabs)).arrayBuffer());
    const link=document.createElement("a");
    link.href=URL.createObjectURL(LolaWorkbook.archive(files).slice(0,undefined,"application/zip"));
    link.download="Villa-Candia-LOLA-"+(selection.some(s=>s.id==="private")?"PRIVE-":"")+"V19.zip";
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
  function open(saved=null,privateMode=false) {
    if(!saved && !app().applySettings())return;
    const data=saved||app().projectData();
    const d=Finance.analyze(data.inputs);
    const has=!!d.inputs.price;
    const list=has?catalog(d,privateMode):[];
    show("Documents",`
      <p class="vc-note">${has?esc([Villa.code(data.dossier),Villa.caption(d.inputs)].filter(Boolean).join(" · ")):"Saisissez un prix ou ouvrez une simulation pour préparer un dossier."}</p>
      ${data.taxNotice?`<p class="vc-note" role="alert">${esc(data.taxNotice)}</p>`:""}
      ${has?`<div class="vc-tabs"><button id="vc-client" aria-pressed="${!privateMode}">Dossier client</button>
        <button id="vc-private" aria-pressed="${privateMode}">Travail privé</button></div>
        <p class="vc-note">${privateMode?"Le budget privé inclut les revenus. Cochez-le uniquement pour votre usage.":"Sans noms, adresse ni revenus du foyer. Les résultats fiscaux restent visibles."}</p>
        <div id="vc-list">${list.map((x,i)=>`<div class="vc-line"><label><input type="checkbox" value="${x.id}" ${!i?"checked":""} ${!x.tabs.length?"disabled":""}>
          <span><b>${x.title}</b><small>${x.tabs.length?x.sub:x.id==="credit"?"Sans emprunt":"Configurez la vue après impôt"}</small></span></label>
          ${x.tabs.length?`<button data-look="${i}">Aperçu</button><button data-xls="${i}">Excel</button><button data-pdf="${i}">PDF</button>`:""}</div>`).join("")}</div>
        <div class="vc-actions"><button id="vc-pack">Télécharger le dossier</button><button id="vc-print">Imprimer / PDF</button><button id="vc-excel">Classeur Excel</button></div>
        <p class="vc-note" id="vc-message" role="status">Sélectionnez les pièces. Le ZIP contient les tableaux HTML autonomes et le classeur Excel. Pour un PDF, choisissez Imprimer.</p>`:""}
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
    const selected=()=>list.filter(x=>$("vc-list").querySelector('[value="'+x.id+'"]').checked);
    const choose=async(fn,items=selected())=>{
      if(!items.length){$("vc-message").textContent="Choisissez au moins une pièce.";return;}
      if(items.some(x=>x.id==="private")&&!confirm("Cette pièce contient les revenus privés du foyer. Continuer ?"))return;
      try{await fn(items);}catch(e){$("vc-message").textContent=e.message;}
    };
    const xls=items=>LolaWorkbook.download(items.flatMap(x=>x.tabs),"Villa-Candia-LOLA-"+(items.some(x=>x.id==="private")?"PRIVE-":"")+items.map(x=>x.id).join("-"));
    $("vc-client").onclick=()=>open(saved,false);
    $("vc-private").onclick=()=>open(saved,true);
    $("vc-pack").onclick=()=>choose(bundle);
    $("vc-print").onclick=()=>choose(items=>printPages(d,items));
    $("vc-excel").onclick=()=>choose(xls);
    $("vc-list").onclick=e=>{
      const target=e.target.closest("button");if(!target)return;
      const {pdf,look,xls:index}=target.dataset;
      const item=list[pdf??look??index];
      if(pdf!=null)return choose(items=>printPages(d,items),[item]);
      if(index!=null)return choose(xls,[item]);
      $("vc-preview").innerHTML='<button id="vc-up">↑ Documents</button>'+item.tabs.map(table).join("");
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
    $("vc-docs").onclick=()=>open();
    dialog().addEventListener("close",()=>{$("vc-content").replaceChildren();dialog().classList.remove("vc-stage");});
    document.querySelectorAll(".vc-present").forEach(b=>b.onclick=present);
  });
  return {open,present,catalog};
})();
