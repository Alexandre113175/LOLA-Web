/* V17 · Le foyer de référence est indépendant du projet et de ses exports.
   La comparaison et l'annexe lisent un brouillon. Seule la validation modifie la simulation. */
"use strict";
window.FiscalUI = (() => {
  const $ = id => document.getElementById(id);
  const D = FiscalDecision;
  const houseKeys = ["family","period","children","wage","partner","actual","partnerActual","other","deductions","reductions","credits"];
  const names = {micro:"Micro-foncier",real:"Réel foncier",bic:"Micro-BIC",lmnp:"LMNP réel"};
  function sheet(d) {
    const {inputs:p,result:a} = d;
    const q = p.fiscal, c = D.compare(p,q);
    if (!c.supported || c.good.length !== 2)
      return "Fiscalité du bien seul. Vérifier les conditions du régime avant décision.";
    if (D.needsProvisionReview(p)) return "Ancienne simulation. Vérifier les provisions sur charges avant toute comparaison.";
    const other = c.good.find(x=>x.regime!==q.regime);
    const delta = a.gain - other.result.gain;
    return "Gain par rapport à « "+Fiscality.label(other.fiscal)+" » sur la durée · "+
      LolaApp.format.signed(delta)+(c.notes.length?" · hypothèses à confirmer.":" · frais propres à chaque régime.");
  }
  function bind(api) {
    const {state,form,control:f,amount,byRegime,readHome,liveHome,reviewTax,taxGlance,setTax,
      clearTaxError,showTaxError,taxFieldError,showPage,notify,escape:esc,money,number,percent,signed,duration,acceptPeriod} = api;
    const dlg = $("tax-dialog");
    const text = (id,str) => { $(id).textContent = str; };
    const hide = (id,yes) => { $(id).hidden = !!yes; };
    const val = name => f(name).value;
    const auto = () => val("method")==="auto";
    const furnished = () => val("lease")==="furnished";
    const threshold = a => a.be == null || a.be > a.inputs.horizon*12 ? "Non atteint" : duration(a.be);
    let phase, solo, compareBoth, selected, report, manualProvision, switchReal, cachedHome, labReady;
    const source = () => state.inputs.fiscal || Fiscality.defaults;

    function homeFields(h) {
      h = h || { family:"single", period:"annual", children:0 };
      for (const key of houseKeys) f(key).value = h[key] ?? "";
      acceptPeriod(val("period"));
    }
    function profileControls() {
      const has = !!LolaStorage.loadProfile();
      hide("profile-load",!has || !auto());
      hide("profile-delete",!has);
    }
    $("profile-load").onclick = () => {
      try {
        const h = Fiscality.household(LolaStorage.loadProfile()).input;
        if (val("wage") && !confirm("Remplacer la saisie du foyer par la référence locale dans ce brouillon ?")) return;
        homeFields(h);
        f("wage").dispatchEvent(new Event("input",{bubbles:true}));
        text("profile-message","Foyer repris. Le revenu disponible du budget reste propre à ce projet.");
      } catch { text("profile-message","Référence indisponible. Ressaisissez vos revenus."); }
    };
    $("profile-delete").onclick = () => {
      if (!confirm("Supprimer la référence de cet appareil ? Les revenus de chaque dossier restent dans leur projet.")) return;
      $("save-profile").checked=false;
      text("profile-message",LolaStorage.forgetProfile()?"Référence supprimée.":"Échec de la suppression.");
      profileControls();
    };
    function saveReference(h) {
      if (!h || !$("save-profile").checked) return;
      if (LolaStorage.loadProfile() && !confirm("Remplacer le foyer de référence enregistré sur cet appareil ?")) return;
      const clean = Object.fromEntries(houseKeys.map(key=>[key,h[key]]));
      notify(LolaStorage.saveProfile(clean) ? "Foyer de référence enregistré sur cet appareil." : "Référence non enregistrée sur disque.");
    }
    function fields(q) {
      const linked = D.provision(state.inputs);
      manualProvision = linked.manual;
      const fees = q.feesByRegime || {bic:q.accounting,lmnp:q.accounting};
      const make = ([types,key,label,help]) => {
        const v = key==="provisions"?linked.value:key==="accounting"?fees.lmnp:key==="microFees"?fees.bic:q[key];
        return `<label data-regimes="${types}">${label}
          <input type="text" inputmode="decimal" name="${key}" value="${esc(v??0)}"><small>${help}</small></label>`;
      };
      $("tax-fields").innerHTML=`<div class="tax-grid">
        ${byRegime.slice(0,6).map(make).join("")}
        ${make(["bic lmnp","microFees","Comptabilité au micro (€ / an)","Indiquez les honoraires payés sous ce régime."])}
      </div>
      <p id="ir-rent-costs">La CFE et les honoraires sont des dépenses dans les deux vues. Ne les comptez pas aussi dans les charges.</p>
      <details id="ir-amort"><summary>Terrain et durées d’amortissement</summary>
      <p>Estimations modifiables, à faire confirmer par un comptable. Le terrain est exclu de l’amortissement.</p>
      <div class="tax-grid">${byRegime.slice(6).map(make).join("")}</div></details>`;
    }
    function provisionNote() {
      const ad = state.inputs.rentProvision;
      const known = Number.isFinite(ad);
      hide("provision-reset",!furnished() || !known || !manualProvision);
      hide("provision-source",!furnished());
      text("provision-source",manualProvision ? "Provisions fiscales personnalisées."+(known?" Annonce · "+money(ad)+" par mois.":"") :
        known ? "Provisions reprises de l’annonce · "+money(ad)+" par mois. Modification possible." :
        "Aucune provision connue. Confirmez le montant récupéré auprès du locataire.");
    }
    $("provision-reset").onclick=()=>{
      f("provisions").value=state.inputs.rentProvision;
      manualProvision=false;
      $("checked-costs").checked=false;
      provisionNote();
    };
    function status() {
      const p=state.inputs, scope=val("scope"), lease=val("lease");
      const bare=lease==="bare", other=scope==="other";
      hide("other-rents",!bare||!other);
      const outside=other?Number(val("outside").replace(/\s/g,"").replace(",","."))||0:0;
      const annual=state.result?.result.annual || [];
      const over=bare && D.firstYearOver(annual,p.horizon,outside);
      const first=annual[0]?.rent||0;
      const risk=scope==="special"||other;
      text("scope-note",risk ? "Calcul du bien seul. Activité existante, autres loyers et reports à valider séparément. Orientation suspendue." : "");
      hide("scope-note",!risk);
      let msg="";
      if (lease && bare) {
        msg = first ? "An 1 · "+money(first)+" encaissés. Au micro, "+money(first*.7)+" seraient imposables avant calcul de l’impôt." :
          "Sur 100 € de loyers, 70 € sont imposables au micro. Au réel, le capital remboursé reste non déductible.";
        if (over) msg = "Plafond de 15 000 € dépassé dès l’année "+over+(outside?" avec les autres loyers renseignés.":".")+
          (over===1?" Le micro est exclu dès le départ.":" Comparez avec le réel dès l’achat.");
        else msg+=" Plafond du foyer · 15 000 € hors charges par an.";
      } else if (lease) {
        msg="Le forfait porte sur les recettes charges comprises. Plafond 2026 de 83 600 € sur au moins une des deux années précédentes. Activité nouvelle supposée au 1ᵉʳ janvier.";
        if (first>23000) msg+=" Statut professionnel à vérifier avec les revenus du foyer.";
      }
      $("regime-guide").classList.toggle("over-limit",!!over);
      text("regime-guide",msg);
      hide("regime-guide",!lease);
      return over;
    }

    function sync() {
      const lease=val("lease"), meublé=furnished(), keys=lease?D.keys(meublé?"bic":"micro"):[];
      if (!keys.includes(selected)) selected="";
      f("regime").innerHTML='<option value="">Comparer</option>'+keys.map(k=>`<option value="${k}">${names[k]}</option>`).join("");
      f("regime").value=selected;
      for(const b of form.querySelectorAll("[data-lease]"))
        b.setAttribute("aria-pressed",String(b.dataset.lease===lease));
      for(const b of form.querySelectorAll("[data-regime]")) {
        b.hidden=!keys.includes(b.dataset.regime);
        b.setAttribute("aria-pressed",String(b.dataset.regime===selected));
      }
      for(const key of ["regime-options","regime-terms","lease-check"]) hide(key,!lease);
      text("lease-explain",!lease?"Choisissez le type de bail, ou testez les deux possibilités." :
        (meublé?"Le LMNP est le statut du loueur en meublé non professionnel. ":"La location vide relève des revenus fonciers. ")+
        "Les deux régimes seront comparés. Vous pouvez choisir plus tard.");
      $("ir-lesson").innerHTML=meublé?
        "<p>Le micro-BIC déduit 50 % des recettes, avec un minimum de 305 € limité aux recettes. Au réel, l’amortissement déduit une partie du bâtiment et des meubles sans sortie de trésorerie. La déduction de l’amortissement est plafonnée. Les amortissements immobiliers admis augmentent en principe la plus-value taxable à la vente.</p><p>Au-delà de 23 000 € de recettes, le statut professionnel doit être examiné si elles dépassent les autres revenus professionnels retenus. Hors tourisme et LMP.</p>":
        "<p>Au micro, aucune dépense réelle ne s’ajoute à l’abattement. Le plafond de 15 000 € concerne le foyer, sauf exclusions. Au réel, les intérêts et les travaux justifiés peuvent réduire la base. L’option volontaire engage en principe trois ans.</p><p>Un déficit hors intérêts peut, sous conditions, s’imputer sur le revenu global dans la limite ordinaire de 10 700 €. Vérifiez la durée de mise en location.</p>";
      for (const node of form.querySelectorAll("[data-regimes]")) {
        const key=node.querySelector("input").name;
        node.hidden = !node.dataset.regimes.split(" ").some(k=>keys.includes(k)) ||
          (auto() && ["professionalIncome","globalIncome"].includes(key));
      }
      hide("ir-amort",!meublé);
      hide("ir-rent-costs",!meublé);
      hide("regime-settings",phase!=="home" || solo || !lease);
      text("regime-label",meublé?"Charges et amortissements · à vérifier":"Travaux déductibles et déficit foncier");
      text("chosen-regime",solo?"Impôt sans location":selected?names[selected]:"Comparaison des régimes");
      text("to-home",source().household ? "Vérifier mon foyer →" : "Continuer avec mon foyer →");
      $("to-home").disabled=!lease;
      hide("reuse-tax",!source().household || !state.inputs.price || !lease);
      hide("ir-selected",phase!=="home");
      text("to-regime",solo?"← Simuler une location":"← Modifier la location");
      hide("method-tabs",solo);
      hide("ir-save",!solo);
      hide("compare-tax",phase!=="home"||solo);
      text("compare-tax", state.inputs.price?"Voir mon bilan fiscal →":"Vérifier les paramètres →");
      provisionNote();
      profileControls();
      const over=status();
      const microButton=form.querySelector('[data-regime="micro"]');
      microButton.disabled=over===1;
      if (over===1 && selected==="micro") {
        selected="";f("regime").value="";
        microButton.setAttribute("aria-pressed","false");
        text("chosen-regime","Comparaison des régimes");
      }
    }
    function go(next,focus=true) {
      clearTaxError();
      phase=next;
      for(const [id,key] of [["ir-property","property"],["ir-home","home"],["ir-report","review"]]) hide(id,key!==phase);
      for(const node of $("fiscal-nav").children) {
        if(node.dataset.phase===phase) node.setAttribute("aria-current","step");
        else node.removeAttribute("aria-current");
      }
      hide("fiscal-nav",solo);
      text("tax-title",solo?"Impôt sur le revenu":"Revenus et fiscalité");
      sync();
      if (phase==="home") {
        $("ir-personal-result").open=solo;
        liveHome();
      }
      $("close-tax").hidden=!state.inputs.fiscal?.regime && !solo;
      if(!focus)return;
      dlg.scrollIntoView({block:"start",behavior:"instant"});
      dlg.querySelector("form > section:not([hidden]) > h3").focus({preventScroll:true});
    }
    let editing=null;
    function close(){
      dlg.hidden=true;
      editing=null;
      cleanup();report=null;cachedHome=null;
    }
    function route(active) {
      if (editing && editing!==state.inputs) close();
      dlg.hidden=!active || !editing;
      if (active && !editing && !state.inputs.fiscal?.regime && state.inputs.price) open("",false,"inline");
    }
    function open(error="",personal=false,review=false) {
      if (editing===state.inputs && !personal && !solo && !error) {
        dlg.hidden=false;
        if(review==="report") calculate();
        else go(review==="home" && val("lease") ? "home":"property");
        return;
      }
      editing=state.inputs;
      const q=source(),entry=LolaEntry.read(state.inputs);
      form.reset();
      dlg.querySelectorAll("details").forEach(d=>d.open=false);
      cachedHome=q.household || q.savedHousehold;
      homeFields(cachedHome);
      f("method").value=!personal && q.regime && !q.household?"manual":"auto";
      f("tmi").value=q.household ? (q.savedTmi??"") : q.tmi;
      f("cash").value=state.inputs.salary||"";
      f("lease").value=entry.lease;
      f("scope").value=q.scope||"";
      f("outside").value=q.outside||"";
      fields(q);
      $("checked-costs").checked=q.checked===true;
      text("profile-message","");
      text("ir-save",q.regime?"Actualiser mes revenus et garder ce régime":"Enregistrer mes revenus sans choisir de bien");
      solo=personal; compareBoth=false; selected=entry.regime; report=null; switchReal=q.switchReal===true;
      labReady=false;
      dlg.hidden=false;
      go(solo || (review && review!=="inline" && entry.lease) ? "home":"property",review!=="inline");
      if (review==="report" && entry.regime && q.regime) {
        if (D.needsProvisionReview(state.inputs)) {
          $("regime-settings").open=true;
          f("provisions").focus();
        } else calculate();
      }
      if(error) showTaxError(new Error(error));
    }

    function inputs() {
      const current=source();
      const q = {regime:selected || (furnished()?"bic":"micro"), scope:val("scope"),
        outside:val("scope")==="other" && !furnished()?amount("outside"):0,
        checked:$("checked-costs").checked, switchReal:!!switchReal && !furnished(),
        manualProvision, tmi:val("tmi")};
      if (auto()) {
        q.household=readHome().input;
        q.savedTmi=val("tmi");
      } else {
        if (!val("tmi")) throw taxFieldError("tmi","Indiquez une tranche ou utilisez vos revenus.");
        // Ne pas substituer à un foyer validé une saisie auto incomplète.
        q.savedHousehold=cachedHome || null;
        if (val("wage").trim()) {
          try { q.savedHousehold=readHome().input; } catch { /* Ancienne saisie conservée. */ }
        }
      }
      for(const [types,key] of byRegime) {
        const relevant=types.split(" ").some(k=>D.keys(q.regime).includes(k));
        if (relevant && !(auto() && ["professionalIncome","globalIncome"].includes(key))) q[key]=amount(key);
        else if (current[key]!=null) q[key]=current[key];
      }
      if (furnished()) {
        q.feesByRegime={bic:amount("microFees"),lmnp:amount("accounting")};
        if(q.land>100) throw taxFieldError("land","La part du terrain doit être comprise entre 0 et 100 %.");
        for (const key of ["buildingYears","worksYears","furnitureYears"])
          if(!Number.isInteger(q[key]) || q[key]<1) throw taxFieldError(key,"Indiquez une durée entière positive.");
      } else {
        if(current.feesByRegime) q.feesByRegime=current.feesByRegime;
        if(q.eligibleWorks>state.inputs.works)
          throw taxFieldError("eligibleWorks","La part déductible dépasse les travaux de l’achat.");
      }
      return Fiscality.config(q);
    }

    function compareTable(rows, mode="main") {
      const selectedRow=rows.find(x=>x.regime===selected);
      const matrix=[
        ["Solde mensuel · an 1",a=>signed(a.cf_month)],
        ["Pic d’effort / mois",a=>money(a.worst_effort)],
        ["Impôts locatifs cumulés",a=>money(a.taxTotal-a.saleTax)],
        ["Impôt de cession",a=>a.inputs.sell?money(a.saleTax):"Sans vente"],
        ["Fiscalité totale",a=>money(a.taxTotal)],
        ["Gain à terme",a=>signed(a.gain)],
        ["TRI investisseur",a=>percent(a.irr)],
        ["Premier équilibre",threshold],
      ];
      if (mode==="lab") matrix.unshift(["Apport mobilisé",a=>money(a.equity)],["Capital emprunté",a=>money(a.debt)]);
      const mark=x=>selectedRow===x && mode==="main"?' class="chosen"':"";
      return `<table class="fiscal-table"><caption>${mode==="same"?"À honoraires identiques":mode==="lab"?"Résultat de la variante":"Frais de chaque régime inclus"} · ${duration(state.inputs.horizon*12)}</caption>
        <thead><tr><th scope="col">Estimation</th>${rows.map(x=>`<th scope="col"${mark(x)}>${Fiscality.label(x.fiscal)}</th>`).join("")}</tr></thead>
        <tbody>${matrix.map(([label,render])=>`<tr><th scope="row">${label}</th>${rows.map(x=>`<td${mark(x)}>${x.result?render(x.result):"—"}</td>`).join("")}</tr>`).join("")}</tbody></table>
        ${rows.filter(x=>x.error).map(x=>`<p class="tax-alert">${names[x.regime]} · ${esc(x.error)}</p>`).join("")}`;
    }
    function verdict(c,p) {
      if (!c.supported) return ["Comparaison indicative",!p.price || !p.rent ?
        "Précisez le prix et le loyer pour mesurer les écarts." :
        "Votre historique peut changer le régime accessible. Les chiffres isolent ce bien, sans orientation sur le régime à retenir."];
      if (!c.good.length) return ["Hypothèses à revoir","Aucun scénario ne peut être simulé sur cet horizon."];
      if (!c.preferred) return c.good.length===1 ? ["Un seul scénario calculable",
        Fiscality.label(c.good[0].fiscal)+" peut être simulé sur cette durée. Vérifiez les conditions d’application."] :
        ["Gains proches à l’euro près","Départagez les régimes selon la trésorerie et les obligations comptables."];
      const best=c.preferred, a=best.result;
      const other=c.good.find(x=>x!==best);
      const diff=a.gain-other.result.gain;
      const delta=a.cf_month-other.result.cf_month;
      const fits=c.meets.includes(best);
      const title=Fiscality.label(best.fiscal)+(fits?" · rendement et effort conformes":" · gain supérieur");
      const lines=[
        (Math.abs(diff)<.5?"Gain comparable à ":diff<0?
          "Seul ce scénario respecte le rendement et l’effort visés, malgré un gain inférieur de ":"Gain supplémentaire de ")+
        (Math.abs(diff)<.5?"":money(Math.abs(diff))+" sur "+duration(p.horizon*12)+" face à ")+
        Fiscality.label(other.fiscal)+".",
        "Écart mensuel en année 1 · "+signed(delta)+".",
        "Cible de "+percent(p.required_return)+" par an "+(a.van>=-.00001?"atteinte.":"non atteinte.")+
        (a.worst_effort>p.effort_target+1e-7 ? " Le pic d’effort de "+money(a.worst_effort)+" dépasse votre plafond de "+money(p.effort_target)+" par mois." :
        " Pic d’effort dans la limite de "+money(p.effort_target)+".")
      ];
      return [title,lines.join(" ")];
    }
    function overview(d,effect,openReport) {
      const root=$("tax-orientation");
      const p=d.inputs;
      root.hidden=!p.price;
      if(root.hidden) return;
      const c=effect && D.compare(p,p.fiscal);
      const [headline,note]=c?verdict(c,p):["Quel régime choisir ?","Comparez l’effort mensuel et le gain après impôt."];
      if (effect && D.needsProvisionReview(p)) {
        root.innerHTML='<div><strong>Charges récupérables à vérifier</strong><p>Cette simulation conserve les anciennes provisions. Vérifiez le montant proposé à partir de l’annonce.</p></div><button type="button">Vérifier et comparer →</button>';
        root.querySelector("button").onclick=openReport;
        return;
      }
      const warning=c?.notes.length?"Hypothèses à confirmer · ":"";
      root.innerHTML=`<div><strong>${esc(warning+headline)}</strong>
        <p>${esc(note)}</p></div><button type="button">Comparer les régimes →</button>`;
      root.querySelector("button").onclick=openReport;
    }
    function timeline(a) {
      const labels={
        start:n=>"Fiscalité locative nette · "+signed(n),
        positive:n=>"Première fiscalité locative positive · "+money(n),
        regime:()=>"Plafond franchi · passage au réel pour la suite",
        stock:()=>"Reports simulés épuisés ou arrivés à échéance",
        paid:()=>"Dernière échéance du prêt",
        sale:n=>"Revente · impôt et reprises estimés à "+money(n),
        hold:()=>"Bien conservé · cession exclue du gain"
      };
      return `<h4>Les moments clés</h4><ol class="tax-years">${D.milestones(a).map(e=>
        `<li><b>An ${e.year}</b><span>${labels[e.kind](e.value)}</span></li>`).join("")}</ol>`;
    }
    function renderSelected() {
      const item=report.c.good.find(x=>x.regime===selected);
      const a=item?.result, p=state.inputs;
      hide("ir-review",!a || !p.price);
      hide("tax-annex",!a || !p.price);
      hide("ir-next",!a);
      $("ir-review").open=false;
      for(const key of ["ir-check","ir-result","tax-events"]) $(key).replaceChildren();
      if(!a) return;
      text("ir-next",p.price?"Appliquer à ma synthèse →":"Enregistrer ces paramètres");
      if(!p.price) return;
      const q=item.fiscal;
      const y=a.ledger.rows[0];
      const ratio=y.rent>0 ? Math.round(y.base/y.rent*100) : null;
      const fiscalText = y.baseline ?
        `IR du foyer de <b>${money(y.baseline.tax)}</b> sans location à <b>${money(y.withProject.tax)}</b> avec ce bien.` :
        `IR estimé à tranche fixe de ${percent(q.tmi)}.`;
      const reason = q.regime==="lmnp" ? "L’amortissement réduit la base de "+money(y.amort)+" sans dépense supplémentaire." :
        q.regime==="real" ? "Les intérêts et les frais admis réduisent la base. Le remboursement du capital en est exclu." :
        "Les dépenses réelles restent à payer malgré l’abattement.";
      $("ir-check").innerHTML=`<h4>${Fiscality.label(q)} · année 1</h4>
        <p>${money(y.rent)} de recettes donnent <b>${money(y.base)} imposables</b>${ratio===null?"":" ("+ratio+" %)"}. ${reason}</p>
        <p>${fiscalText}</p>`+api.lines([
          ["Variation d’IR",signed(y.ir)],["Prélèvements sociaux",money(y.ps)],
          ["Fiscalité nette sur douze mois",signed(y.total)],
          [y.total<0?"Économie mensuelle":"À provisionner par mois",money(Math.abs(y.total)/12)]
        ])+`<h4>Effet sur votre investissement</h4>`+taxGlance(a)+
        `<p>Écart de gain · <b>${signed(-a.taxTotal)}</b> sur ${duration(p.horizon*12)}. Les montants sont déjà intégrés. Moyennes calculées avant arrondi.</p>`;
      const table=$("ir-check").querySelector("table");
      if(table){
        const pre=Finance.projection({...a.inputs,afterTax:false},{limit:p.horizon});
        const be=(a.be!=null && pre.be!=null && a.be<=p.horizon*12 && pre.be<=p.horizon*12) ? a.be-pre.be : null;
        const pts=a.irr!=null && pre.irr!=null?a.irr-pre.irr:null;
        const delta=["Écart",signed(a.cf_month-pre.cf_month),signed(a.gain-pre.gain),
          pts==null?"—":(pts>0?"+":"")+number(pts)+" pts",be==null?"—":(be>0?"+":"")+be+" mois"];
        [...table.rows].forEach((row,i)=>{
          const cell=document.createElement(i?"td":"th"); cell.textContent=delta[i];cell.className="delta-col";row.append(cell);
        });
      }
      $("tax-events").innerHTML=timeline(a);
      reviewTax(q,a);
    }
    function renderReport() {
      const {p,q,c}=report;
      const [headline,note]=verdict(c,p);
      const level=c.notes.length?"Estimation à confirmer":"Simulation à règles constantes";
      $("tax-verdict").innerHTML=`<small>${level} · ${duration(p.horizon*12)}</small>
        <strong>${esc(headline)}</strong><p>${esc(note)}</p>`;
      let content=p.price?compareTable(c.outcomes):"<p>Les projections seront accessibles après saisie du prix.</p>";
      if(p.price && D.furnished(q.regime)){
        const fees=q.feesByRegime;
        content+=`<p>Comptabilité annuelle · ${money(fees.bic)} au micro, ${money(fees.lmnp)} au réel. La CFE de ${money(q.cfe)} est intégrée dès l’an 2.</p>`;
        if(fees.bic!==fees.lmnp){
          const same=D.compare(p,{...q,accounting:fees.bic},true);
          content+=`<details><summary>Isoler la fiscalité à frais identiques</summary><p>Les deux simulations reprennent les honoraires du micro.</p>${compareTable(same.outcomes,"same")}</details>`;
        }
      }
      if(!D.furnished(q.regime) && report.over>1 && q.scope!=="other")
        content+=`<button type="button" class="tax-link" id="try-switch">${switchReal?"Revenir au micro seul":"Tester le micro puis le réel dès l’année "+report.over}</button>
          <p>Après le dépassement, le scénario reste au réel jusqu’à la fin, sans déduction rétroactive des travaux.</p>`;
      const y0=c.outcomes[0].result?.ledger.rows[0], y1=c.outcomes[1].result?.ledger.rows[0];
      if(p.price && y0 && y1) content+=`<p>En année 1, la base imposable passe de ${money(y0.base)} au forfait à ${money(y1.base)} au réel. Le forfait simplifie la déclaration. Le réel exige des justificatifs${furnished()?" et une comptabilité":""}.</p>`;
      if(c.notes.length) content+=`<p class="tax-alert">${esc(c.notes.join(" "))}</p>`;
      $("tax-matrix").innerHTML=content;
      if($("try-switch")) $("try-switch").onclick=()=>{switchReal=!switchReal;selected=switchReal?"micro":"";calculate();};
      $("tax-decide").innerHTML=`<h4>${selected?"Votre choix":"Choisissez pour voir le détail"}</h4>
        <div class="tax-actions">${c.good.map(o=>`<button type="button" data-pick="${o.regime}" aria-pressed="${o.regime===selected}">${Fiscality.label(o.fiscal)}</button>`).join("")}</div>
        <button type="button" id="edit-fiscal">Revoir les hypothèses</button>`;
      $("edit-fiscal").onclick=()=>{go("home");$("regime-settings").open=true;$("regime-settings").scrollIntoView({block:"center"});};
      for(const btn of $("tax-decide").querySelectorAll("[data-pick]")){
        btn.onclick=()=>{
          selected=btn.dataset.pick;
          renderReport();
          $("tax-decide").querySelector('[aria-pressed=true]').focus({preventScroll:true});
          $("tax-decide").scrollIntoView({block:"start",behavior:"instant"});
        };
      }
      renderSelected();
      if(!labReady) prepareLab();
    }

    function prepareLab() {
      const {p,q}=report;
      const fields=[["rent","Loyer hors charges par mois (€)"],["vacancy","Vacance annuelle (mois)"],
        ["charges","Copropriété nette par mois (€)"],["furniture","Mobilier à l’achat (€)"],
        ["provisions","Provisions par mois (€)"],["cfe","CFE annuelle dès l’an 2 (€)"],
        ["bic","Comptabilité micro / an (€)"],["lmnp","Comptabilité réel / an (€)"]];
      $("lab-fields").innerHTML=["Vide","Meublé"].map((caption,i)=>{
        const defaults={...p, furniture:i?p.furniture:0,provisions:manualProvision?q.provisions:state.inputs.rentProvision??q.provisions,cfe:q.cfe,
          bic:q.feesByRegime?.bic??q.accounting,lmnp:q.feesByRegime?.lmnp??q.accounting};
        return `<fieldset><legend>${caption}</legend>${fields.slice(0,i?8:4).map(([key,title])=>
          `<label>${title}<input name="lab-${i}-${key}" value="${esc(defaults[key]??0)}" inputmode="decimal"></label>`).join("")}</fieldset>`;
      }).join("");
      text("lab-output","");
      labReady=true;
    }
    $("lab-run").onclick=()=>{
      try {
        const {p,q}=report;
        if(!p.price) throw Error("Renseignez le prix d’achat dans Projet.");
        const tables=[0,1].map(i=>{
          const variant={};
          for(const input of $("lab-fields").querySelectorAll('[name^="lab-'+i+'-"]')){
            const value=amount(input.name,null);
            if(value==null) throw taxFieldError(input.name,"Indiquez un montant ou zéro.");
            variant[input.name.slice(6)]=value;
          }
          if(variant.vacancy>12) throw taxFieldError("lab-"+i+"-vacancy","Douze mois au maximum.");
          const c=D.lab(p,q,variant,!!i);
          return `<h4>${i?"Meublé":"Vide"}</h4>`+compareTable(c.outcomes,"lab");
        });
        clearTaxError();
        $("lab-output").innerHTML=tables.join("")+
          "<p>Exercice à bien identique, hors coût du placement d’un éventuel écart d’apport. Confirmez le loyer, les travaux, l’équipement, le régime et les frais avant de conclure. Les valeurs d’essai ne sont pas sauvegardées.</p>";
        $("lab-output").scrollIntoView({block:"start"});
      } catch(e){text("lab-output","");showTaxError(e);}
    };
    function calculate() {
      solo=false;
      if(!val("lease")) {
        go("property");
        return showTaxError(new Error("Indiquez le bail de départ ou choisissez la comparaison des deux locations."));
      }
      if(phase!=="home") go("home");
      clearTaxError();
      try {
        const p=state.inputs, over=status();
        if (!over || over===1 || furnished() || val("scope")==="other") switchReal=false;
        if (val("scope")==="other" && !furnished()) amount("outside");
        const q=inputs();
        const c=D.compare(p,q);
        if (!c.good.some(x=>x.regime===selected)) selected="";
        report={p,q,c,over};
        go("review");
        renderReport();
        if(compareBoth) {
          compareBoth=false;
          $("lease-lab").open=true;
          $("lease-lab").scrollIntoView({block:"start"});
        }
      } catch(e){go(e.field==="outside"?"property":"home");showTaxError(e);}
    }
    function commit() {
      if(phase!=="review" || !report) return;
      const item=report.c.good.find(x=>x.regime===selected);
      if(!item) return showTaxError(new Error("Sélectionnez un régime disponible dans le bilan."));
      try {
        const salary=auto()?amount("cash"):state.inputs.salary;
        if(!setTax(true,item.fiscal,salary)) return;
        saveReference(item.fiscal.household);
        if(state.inputs.price) {
          showPage("summary");
          window.scrollTo({top:0,behavior:"instant"});
          const heading=$("page-summary").querySelector("h1");
          heading.tabIndex=-1;
          heading.focus({preventScroll:true});
        }
      } catch(e){go(e.field==="outside"?"property":"home");showTaxError(e);}
    }
    $("ir-save").onclick=()=>{
      try {
        const h=readHome().input;
        const next=Fiscality.config({...source(),household:h,savedHousehold:null,
          savedTmi:source().household?source().savedTmi:source().tmi});
        if(setTax(state.inputs.afterTax,next,amount("cash"))) saveReference(h);
      } catch(e){showTaxError(e);}
    };
    $("ir-review").addEventListener("toggle",()=>{
      if (!$("ir-review").open) return;
      const item=report?.c.good.find(x=>x.regime===selected);
      if(item) reviewTax(item.fiscal,item.result);
    });
    function move(next) {
      if(next==="review") return calculate();
      solo=false;go(next);
    }
    for (const b of $("fiscal-nav").children) b.onclick=()=>move(b.dataset.phase);
    for(const b of form.querySelectorAll("[data-lease]")) b.onclick=()=>{
      if(b.dataset.lease!==val("lease")){
        labReady=false;
        f("lease").value=b.dataset.lease;
        selected="";switchReal=false;
        $("checked-costs").checked=false;
        $("regime-terms").open=false;
        sync();
      }
    };
    for(const b of form.querySelectorAll("[data-regime]")) b.onclick=()=>{
      selected=selected===b.dataset.regime?"":b.dataset.regime;
      sync();
    };
    for(const b of form.querySelectorAll("[data-method]")) b.onclick=()=>{
      if(auto() && val("wage").trim()){
        try{cachedHome=readHome().input;}catch{ /* Garde le dernier foyer valide. */ }
      }
      f("method").value=b.dataset.method;
      f("method").dispatchEvent(new Event("input",{bubbles:true}));
    };
    $("to-regime").onclick=()=>move("property");
    $("to-home").onclick=()=>move("home");
    $("home-only").onclick=()=>{solo=true;f("method").value="auto";go("home");};
    $("both-leases").onclick=()=>{
      if(!val("lease")) f("lease").value="bare";
      compareBoth=true;
      move("home");
      text("chosen-regime","Essai vide et meublé · départ "+(furnished()?"meublé":"vide"));
    };
    $("reuse-tax").onclick=calculate;
    $("compare-tax").onclick=calculate;
    form.addEventListener("input",e=>{
      const target=e.target;
      clearTaxError();
      if(target.closest("#lease-lab")) {text("lab-output","");return;}
      if(target.closest("#regime-settings") && target.id!=="checked-costs") $("checked-costs").checked=false;
      if(target.name==="provisions") {manualProvision=true;provisionNote();}
      if(target.name==="scope") sync();
      if(target.name==="outside") sync();
      if(target.name==="method") sync();
      if(target.closest("#ir-home")) liveHome();
      labReady=false;
    });
    form.onsubmit=e=>{
      e.preventDefault();
      if(solo) return $("ir-save").click();
      if(phase==="property") return move("home");
      if(phase==="home") return calculate();
      if(e.target.ownerDocument.activeElement?.closest("#lease-lab")) return $("lab-run").click();
      commit();
    };
    form.addEventListener("keydown",event=>{
      if(event.key!=="Enter" || event.isComposing || event.target.tagName!=="INPUT") return;
      event.preventDefault();
      if(event.target.closest("#lease-lab")) return $("lab-run").click();
      form.requestSubmit();
    });
    // L'annexe utilise exclusivement des libellés contrôlés et des agrégats du bien.
    // Les revenus, données de foyer et libellés libres ne sont jamais imprimés.
    $("tax-annex").onclick=()=>{
      const item=report.c.good.find(x=>x.regime===selected);
      if(!item) return;
      const {result:a,fiscal:q}=item, p=state.inputs;
      const rows=a.ledger.rows.slice(0,p.horizon);
      $("fiscal-paper").innerHTML=`<header>LOLA · Villa Candia</header><h1>Annexe fiscale</h1>
        <p>${Fiscality.label(q)} · ${duration(p.horizon*12)} · ${p.sell?"Revente à terme":"Bien conservé"} ·
        ${q.household?"Calcul différentiel du foyer":"Tranche constante"}</p>
        <p>Prix ${money(p.price)} · Loyer mensuel hors charges ${money(p.rent)} · Vacance annuelle ${number(p.vacancy)} mois</p>
        <p>${furnished()?"Terrain "+percent(q.land)+" · Durées bâtiment / travaux / mobilier "+q.buildingYears+" / "+q.worksYears+" / "+q.furnitureYears+" ans · CFE dès l’an 2 "+money(q.cfe)+" · Comptabilité "+money(q.accounting)+" / an":"Travaux déductibles au réel dès l’achat · "+money(q.eligibleWorks)}</p>
        ${compareTable(report.c.outcomes,"paper")}
        <p>${esc(sheet({inputs:a.inputs,result:a}))}</p>
        ${timeline(a)}
        <p>Barème 2026 sur les revenus 2025, droit constant. Un bien en direct, hors IFI et régimes particuliers. Montants estimés à valider. Les autres loyers et reports antérieurs ne sont pas intégrés.</p>
        <section><h2>Imposition locative par année</h2>
        <table><thead><tr>${["An","Recettes","Base","Écart IR","PS","Amort. déduit","Déficits restants","Total"].map(k=>"<th>"+k+"</th>").join("")}</tr></thead>
        <tbody>${rows.map(r=>"<tr><td>"+r.year+"</td>"+[r.rent,r.base,r.ir,r.ps,r.amort,r.stock+r.globalStock,r.total].map(v=>"<td>"+money(v)+"</td>").join("")+"</tr>").join("")}</tbody></table>
        <p>IR et prélèvements sociaux locatifs · ${money(a.taxTotal-a.saleTax)}. Fiscalité de sortie · ${p.sell?money(a.saleTax):"exclue"}. Arrondis à l’euro.</p></section>`;
      $("fiscal-paper").hidden=false;
      document.documentElement.classList.add("print-fiscal");
      window.print();
    };
    function cleanup() {
      document.documentElement.classList.remove("print-fiscal");
      $("fiscal-paper").hidden=true;
      $("fiscal-paper").replaceChildren();
    }
    window.addEventListener("afterprint",cleanup);

    return {open,overview,close,route};
  }
  return {bind,sheet};
})();
