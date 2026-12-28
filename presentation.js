/* V19 · Une séance conserve ses essais en mémoire. Seul « Enregistrer »
   crée une nouvelle copie. Les identifiants clients restent hors de l’écran. */
"use strict";
window.VillaMeeting=(()=>{
  const {flow,years,months,euro,signed}=Arbitrages;
  const esc=Villa.esc;
  function trial(raw,patch){
    const p=Finance.normalize(raw);
    const base=Finance.acquisition(p);
    const changed=["price","rent"].some(k=>patch[k]!==undefined&&patch[k]!==p[k]);
    const next={...p,...patch,market_value:base.market,market_before_works:base.market_before_works};
    if(changed&&p.fiscal)next.fiscal={...p.fiscal,checked:false};
    if(next.rent!==p.rent)delete next.rentProvision;
    return Finance.projection(next,{limit:next.horizon});
  }
  function save(raw,result,label,series){
    const list=LolaStorage.listProjects({summary:true});
    const name=label.trim().slice(0,60);
    if(!name||list.some(p=>p.name.localeCompare(name,"fr",{sensitivity:"base"})===0))
      throw Error("Donnez un nom distinct à la variante.");
    const old=Villa.record(raw.dossier);
    const dossier=Villa.nextRecord(old?.folder||"",old?.series||series||name,list);
    const next=LolaApp.prepareProject({...raw,inputs:result.inputs,dossier});
    if(next.inputs.afterTax!==result.inputs.afterTax)throw Error("Vérifiez la fiscalité avant la sauvegarde.");
    const record=LolaStorage.saveProject(name,{...raw,inputs:next.inputs,dossier});
    if(!record?.persisted)throw Error("Stockage indisponible. Exportez vos projets avant de poursuivre.");
    return record;
  }
  function start(copies,options={}){
    const dlg=document.getElementById("meeting19");
    const host=dlg.firstElementChild;
    const root=host.shadowRoot||host.attachShadow({mode:"open"});
    root.replaceChildren(document.getElementById("meeting-design").content.cloneNode(true));
    const $=id=>root.getElementById(id);
    const {percent,number}=LolaApp.format;
    const labels="ABCD";
    const text=(key,value)=>$(key).textContent=value;
    const mark=(id,on)=>$(id).setAttribute("aria-pressed",String(!!on));
    const note=s=>`<div class="note">${s}</div>`;
    const row=(k,v,total="")=>`<div class="row ${total}"><dt>${esc(k)}</dt><dd>${esc(v)}</dd></div>`;
    const keys=["price","equity","rent","rate","years","horizon"];
    const cases=copies.map(c=>{
      const p=Finance.normalize(c.inputs);
      const values=Object.fromEntries(keys.map(k=>[k,String(p[k])]));
      return {raw:c,p,values,after:p.afterTax};
    });
    let i=0,current,r,pre,post,error,timer,dirty=false;
    const after=()=>r.inputs.afterTax?"Après impôt estimé":"Avant impôt";
    const origin=()=>cases[i].p;
    const details=(title,body,period=false)=>{
      text("heading",title);
      text("where","LOLA   /   Projet "+labels[i]+" · "+euro(r.price));
      $("period").hidden=$("periodTitle").hidden=!period;
      $("content").innerHTML=body;
      if(!$("sheet").open)$("sheet").showModal();
      $("sheet").scrollTop=0;
    };
    function cash(n){
      const z=flow(r,n);
      const {net,rev,cost,share}=z;
      mark("first",n===1);mark("mean",!n);
      $("year").value=n>1?String(n):"";
      text("periodTitle","Moyenne mensuelle "+(n?"en année "+n:"sur "+years(r.inputs.horizon))+" · "+after());
      const surplus=net>0.004;
      const split=(surplus||cost>0)&&cost>=0 ? `<div class="bar"><i style="width:${100*share}%"></i></div>
        <div class="row key"><span>${surplus?"Dépenses":"Loyers"} · ${percent(100*share)}</span>
        <span>${surplus?"Excédent":"Votre effort"} · ${percent(100*(1-share))}</span></div>`:"";
      details(surplus?"Votre excédent mensuel":Math.abs(net)<.005?"Budget équilibré":"D’où vient votre effort ?",
        `<div id="mainSum" class="serif">${euro(Math.abs(net),2)} <small>${surplus?"d’excédent par mois":"à financer par mois"}</small></div>
        ${split}<dl>${row("Loyer potentiel hors charges",euro(z.rent,2))}
        ${z.rent-rev>.004?row("Vacance et délai de location",signed(rev-z.rent,2)):""}
        ${row("Loyers encaissés",euro(rev,2),"total")}
        ${row("Charges d’exploitation",signed(-z.operating,2))}
        ${z.extra?row("Travaux exceptionnels",signed(-z.extra,2)):""}
        ${z.loan?`<details id="loan"><summary><span>Crédit et assurance</span><b>${signed(-z.loan,2)}</b></summary>
        <dl class="sub">${row("Capital remboursé",euro(z.principal,2))}${row("Intérêts",euro(z.interest,2))}${row("Assurance",euro(z.insurance,2))}</dl></details>`:""}
        ${r.inputs.afterTax?row("IR et prélèvements sociaux",signed(-z.tax,2)):""}
        <div class="row" id="net"><dt>Solde mensuel</dt><dd>${signed(net,2)}</dd></div></dl>
        ${z.principal?note(`La mensualité comprend <strong>${euro(z.principal,2)} de capital remboursé</strong>. Cette somme réduit votre dette. Elle figure déjà dans les sorties de trésorerie.`):""}
        <p class="caption">Moyennes hors apport et sortie. Un mois réel peut être plus coûteux. Les arrondis peuvent créer un écart d’un centime.</p>`,true);
    }
    $("year").onchange=e=>cash(+e.target.value);
    $("mean").onclick=()=>cash(0);
    $("first").onclick=$("detail").onclick=()=>cash(1);
    $("effect").onclick=()=>{
      if(!post)return details("Fiscalité à vérifier",note(esc(error||"Configurez le régime et le foyer dans le projet pour afficher l’impact fiscal.")));
      details("Ce que change l’impôt",`<p>${esc(Fiscality.label(post.inputs.fiscal))} · ${years(post.inputs.horizon)}</p>
        <dl>${row("Gain avant impôt",signed(pre.gain))}${row("Fiscalité locative cumulée",signed(post.saleTax-post.taxTotal))}
        ${post.inputs.sell?row("Fiscalité de la revente",signed(-post.saleTax)):""}
        ${row("Gain après impôt",signed(post.gain),"total")}</dl><h3>Chaque mois en année 1</h3>
        <dl>${row("Solde avant impôt",signed(pre.cf_month))}${row("Solde après impôt",signed(post.cf_month))}</dl>
        ${note("Règles constantes. "+(post.inputs.fiscal.household?"Calcul différentiel du foyer au barème 2026 sur les revenus 2025.":"Estimation à tranche marginale constante.")+" Les impôts du projet sont déjà inclus dans le gain après impôt.")}`);
    };
    $("tri").onclick=()=>details("Le rendement de votre apport",`<p>${after()} · ${years(r.inputs.horizon)}</p>
      <dl>${row("TRI investisseur",percent(r.irr),"total")}${row("Objectif annuel",percent(r.inputs.required_return))}
      ${row("Valeur actuelle nette",signed(r.van))}</dl>
      ${note((r.irr==null?"Le TRI ne donne pas de taux unique exploitable ici. ":"Le TRI annualise les flux de l’investisseur, apport et valeur nette de sortie compris. ")+"La valeur actuelle nette "+(r.van>=0?"indique que la cible est atteinte.":"reste négative au taux cible."))}`);
    $("breakeven").onclick=()=>details("Quand récupérez-vous la mise ?",`<p>${after()} · Cession hypothétique</p>
      <dl>${row("Première vente sans perte",months(r.be,r.inputs.horizon),"total")}</dl><h3>À ${years(r.inputs.horizon)}</h3>
      <dl>${row(r.inputs.sell?"Produit net de vente":"Valeur nette conservée",euro(r.exit))}
      ${row("Soldes locatifs cumulés",signed(r.distributions-r.effort))}${row("Apport à récupérer",signed(-r.equity))}
      ${row("Gain net",signed(r.gain),"total")}</dl>
      ${note("Première revente simulée couvrant l’apport et les déficits nets des excédents. Cet équilibre nominal ne garantit pas un bénéfice futur.")}`);
    function disabled(flag){
      for(const id of ["detail","tri","breakeven","effect","save","against","papers","comparison"])$(id).disabled=flag;
    }
    function draw(){
      clearTimeout(timer);
      r=pre=post=null;error="";
      const p=origin();
      $("sheet").close();
      text("msg","");text("conditions","");
      try{
        const patch={};
        for(const k of keys){
          const el=$("try-"+k);
          if(!el.validity.valid||!Number.isFinite(el.valueAsNumber))throw Error("Vérifiez les montants et les durées.");
          patch[k]=el.valueAsNumber;
        }
        pre=trial(p,{...patch,afterTax:false});
        if(p.fiscal?.regime){
          try{post=trial(p,{...patch,afterTax:true});}catch(e){error=e.message;}
        }
        if(current.after&&!post)throw Error(error||"Configurez la fiscalité dans le projet.");
        r=current.after?post:pre;
        const ref=Finance.projection({...p,afterTax:current.after},{limit:p.horizon});
        const delta=r.gain-ref.gain;
        const sameHorizon=r.inputs.horizon===p.horizon;
        const changed=keys.some(k=>patch[k]!==p[k]);
        const mode=current.after?"Après impôt estimé · "+Fiscality.label(p.fiscal):"Avant impôt";
        text("target","Gain net estimé à "+years(patch.horizon));
        $("meeting-curve").innerHTML=Trajectoire.curve(r);
        text("gain",signed(r.gain));
        text("legend",mode+" · "+(p.sell?"Revente":"Conservation sans vente"));
        text("effect",post?"Impact de la fiscalité sur le gain   "+signed(post.gain-pre.gain)+"   →":"Fiscalité à vérifier →");
        text("kind",(r.cf_month>0?"Excédent":"Effort")+" mensuel · an 1");
        text("month",euro(Math.abs(r.cf_month)));text("irr",percent(r.irr));text("be",months(r.be,patch.horizon));
        text("impactLabel",changed&&sameHorizon?"Écart de gain à terme":"Apport mobilisé");
        text("impact",changed&&sameHorizon?signed(delta):euro(r.equity));
        text("conditions",changed?(sameHorizon?"Écart de solde mensuel en année 1 · "+signed(r.cf_month-ref.cf_month)+". ":"Horizon modifié, écart de gain suspendu. ")+
          "Apport retenu · "+euro(r.equity)+".":"Loyer hors charges de "+euro(p.rent)+" par mois. "+(r.debt?"Emprunt sur "+years(p.years)+" à "+percent(p.rate)+", hors assurance.":"Aucun emprunt."));
        text("msg",error||current.raw.taxNotice||(LolaApp.reviewFields(r.inputs,r).some(([k])=>k!=="salary")?"Estimation provisoire. Des postes à zéro restent à vérifier.":""));
        text("mean","Moyenne "+years(patch.horizon));
        $("year").hidden=patch.horizon<2;
        $("year").innerHTML='<option disabled value="">Autre année</option>'+Array.from({length:patch.horizon-1},(_,j)=>`<option value="${j+2}">Année ${j+2}</option>`).join("");
        disabled(false);
        $("against").disabled=!changed||!sameHorizon;
        $("save").disabled=!changed&&current.after===p.afterTax;
      }catch(e){
        r=null;disabled(true);$("meeting-curve").replaceChildren();
        ["gain","month","irr","be","impact"].forEach(k=>text(k,"—"));
        text("target","Estimation suspendue");text("legend","");text("effect","");text("msg",e.message);
      }
    }
    function setPrice(){
      const input=$("try-price"),price=input.valueAsNumber;
      const slider=$("price");
      slider.value=price;
      slider.setAttribute("aria-valuetext",euro(price));
    }
    function switchCase(index){
      i=index;current=cases[i];const p=origin();
      for(const k of keys)$("try-"+k).value=current.values[k];
      const min=Math.max(.01,Math.floor(p.price*.6)),max=Math.ceil(p.price*1.15);
      Object.assign($("price"),{min,max,step:"any"});
      text("min",euro(min));text("max",euro(max));
      text("prop",[p.city,p.surface?number(p.surface)+" m²":"",p.fiscal?.regime?Fiscality.label(p.fiscal):"Investissement locatif"].filter(Boolean).join("   /   "));
      text("initial","Prix initial · "+euro(p.price));
      cases.forEach((v,j)=>mark("choice"+j,i===j));
      mark("before",!current.after);mark("after",current.after);
      $("after").disabled=!p.fiscal?.regime;
      setPrice();draw();
    }
    $("choices").innerHTML=cases.map((_,j)=>`<button id="choice${j}" aria-label="Projet ${labels[j]}"><span class="mobileHide">Projet </span>${labels[j]}</button>`).join("");
    cases.forEach((c,j)=>$("choice"+j).onclick=()=>switchCase(j));
    [$("before"),$("after")].forEach((el,k)=>el.onclick=()=>{current.after=!!k;switchCase(i);});
    $("reset").onclick=()=>{for(const k of keys)current.values[k]=String(origin()[k]);switchCase(i);};
    $("price").onkeydown=e=>{
      if(!["ArrowLeft","ArrowRight","ArrowDown","ArrowUp"].includes(e.key))return;
      e.preventDefault();
      const direction=["ArrowLeft","ArrowDown"].includes(e.key)?-1:1;
      e.target.value=e.target.valueAsNumber+direction*(e.shiftKey?1000:100);
      e.target.dispatchEvent(new Event("input"));
    };
    $("price").oninput=e=>{
      const price=Math.max(.01,Math.round(e.target.valueAsNumber*100)/100);
      $("try-price").value=price;
      $("try-price").dispatchEvent(new Event("input"));
    };
    for(const k of keys)$("try-"+k).oninput=e=>{
      current.values[k]=e.target.value;
      if(k==="price")setPrice();
      disabled(true);text("msg","Actualisation…");
      clearTimeout(timer);timer=setTimeout(draw,100);
    };
    $("against").onclick=()=>{
      const a=Finance.projection({...origin(),afterTax:current.after},{limit:r.inputs.horizon});
      const line=(name,v,w)=>`<tr><th>${name}</th><td>${v}</td><td>${w}</td></tr>`;
      details("L’effet de votre offre",`<p>${after()} · ${years(r.inputs.horizon)}</p><table><thead><tr><th></th><th>Initial</th><th>Essai</th></tr></thead><tbody>
        ${line("Prix",euro(a.price),euro(r.price))}
        ${line("Emprunt",euro(a.debt),euro(r.debt))}
        ${line("Solde / mois · an 1",signed(a.cf_month),signed(r.cf_month))}
        ${line("Gain net",signed(a.gain),signed(r.gain))}
        ${line("TRI",percent(a.irr),percent(r.irr))}
        ${line("Équilibre",months(a.be,a.inputs.horizon),months(r.be,r.inputs.horizon))}</tbody></table>
        ${note("Écart de gain · "+signed(r.gain-a.gain)+". La valeur initiale du bien reste fixe et les autres modifications de l’essai sont incluses.")}`);
    };
    $("save").onclick=()=>{
      details("Enregistrer une variante",`<p>La copie reprend les hypothèses du foyer. Seule la nouvelle version est enregistrée, dans le dossier d’origine s’il existe.</p>
        <form><label>Nom de la variante<input required maxlength="60" id="variant" value="Offre ${labels[i]} · ${euro(r.price)}"></label>
        <button class="solid">Enregistrer une copie</button><p id="error" role="alert"></p></form>`);
      $("variant").select();
      $("content").querySelector("form").onsubmit=e=>{
        e.preventDefault();
        try{
          const copy=save(current.raw,r,$("variant").value,current.series);
          current.series=copy.data.dossier.series;
          dirty=true;$("sheet").close();
          text("msg","Copie enregistrée · "+Villa.code(copy.data.dossier));
        }catch(e){text("error",e.message);}
      };
    };
    $("papers").onclick=()=>VillaDocs.open({inputs:r.inputs});
    $("comparison").hidden=cases.length<2;
    $("comparison").onclick=()=>{
      try{
        const inputs=cases.map((c,k)=>{
          if(Object.values(c.values).some(v=>v.trim()===""))throw Error("Vérifiez les données du projet "+labels[k]+".");
          const patch=Object.fromEntries(keys.map(key=>[key,Number(c.values[key])]));
          return trial(c.p,{...patch,afterTax:c.after}).inputs;
        });
        if(inputs.some(p=>p.horizon!==inputs[0].horizon))throw Error("Choisissez la même durée de détention pour chaque essai.");
        const m=LolaProjects.compareMany(inputs);
        m.options={...options.budget,years:m.horizon};
        m.budget=Villa.forecast(m,m.options);
        m.sensitivities=Arbitrages.analyze(m);
        m.warning="Essais de rendez-vous à valeur immobilière initiale constante.";
        details("Comparer les essais",`<p>Prix proposés sur ${years(m.horizon)}. Seules les lettres identifieront les biens.</p>
          <dl>${inputs.map((p,j)=>row("Projet "+labels[j],euro(p.price))).join("")}</dl>
          <p><label><input id="include" type="checkbox"> Inclure le budget commun, le patrimoine et le graphique de sensibilité</label></p>
          <p id="assumptions" hidden></p><button id="print19" class="solid">Imprimer / PDF · 2 pages</button>`);
        $("include").onchange=e=>{
          m.includeBudget=e.target.checked;
          $("assumptions").hidden=!m.includeBudget;
          text("assumptions",euro(m.options.initial)+" hors réserve et "+euro(m.options.monthly)+"/mois à "+percent(m.options.rate)+" net par an.");
        };
        $("print19").onclick=()=>LolaProjects.printMeeting(m);
      }catch(e){text("msg",e.message);}
    };
    $("close").onclick=()=>$("sheet").close();
    $("sheet").onclick=e=>{if(e.target===$("sheet")&&e.clientX<$("sheet").getBoundingClientRect().left)$("sheet").close();};
    $("finish").onclick=()=>dlg.close();
    dlg.addEventListener("close",()=>{
      clearTimeout(timer);root.replaceChildren();
      if(dirty)options.onSave?.();
    },{once:true});
    switchCase(0);dlg.showModal();dlg.scrollTop=0;
  }
  return {start,trial,save};
})();
