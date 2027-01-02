/* Villa Candia · LOLA V31. La fiche utilise les champs et la validation du
   formulaire de référence. Un essai ne modifie aucun champ avant validation. */
"use strict";
window.Bay = (() => {
  const $ = id => document.getElementById(id);
  const groups = [
    ["acquisition","Achat", [["price","Prix du bien"],["works","Travaux initiaux"]],
      [["surface","Surface"],["notary","Taux indicatif"],["agency","Agence hors prix"],["furniture","Mobilier"],["acquisition_fee","Frais de notaire fixes"]],
      "Frais de notaire","Détails du bien","Bien et frais d’achat"],
    ["financing","Financement", [["equity","Apport"],["years","Durée"],["rate","Taux nominal"]],
      [["insurance","Assurance","% / an"],["bank","Frais bancaires et garantie"]],
      "Emprunt","Frais de financement","Conditions du prêt"],
    ["rental","Location", [["rent","Loyer hors charges","€/mois"],["vacancy","Vacance","mois / an"]],
      [["charges","Copropriété non récupérable","€/mois"],
       ["tax","Taxe foncière nette","€/an"],["pno","Assurance propriétaire","€/an"],
       ["upkeep","Entretien"],["management","Gestion locative"],["rent_growth","Évolution du loyer"],["cost_growth","Évolution des charges"]],
      "Charges du bien · an 1","Détail des charges","Détail de la location"],
    ["resale","Revente", [["horizon","Horizon"],["growth","Évolution du prix","% / an"]],
      [["sale_fee","Frais de vente"]],"Frais de vente","Hypothèses de revente","Détail de la revente"]
  ];
  let section = "", trialBase = null, origin = null;
  const set = (id, value) => { $(id).textContent = value; };
  const button = (attrs,text) => '<button type="button" '+attrs+'>'+text+'</button>';

  function fields(definitions, draft, fieldHtml, essentials) {
    resetView();
    const input = ([key,label,unit]) => {
      const def = definitions.find(f => f.key === key);
      return fieldHtml({...def,label,unit:unit || def.unit,help:""},draft,essentials.includes(key) ? "project" : "bay-input");
    };
    $("bay-fields").innerHTML = groups.map(([id,title,main,extra,link,more,heading],i) =>
      `<section class="bay-row" id="row-${id}">
        <h2><span>0${i+1}</span><b id="bay-title-${id}">${title}</b></h2>
        <div class="bay-recap"><span id="sum-${id}"></span>
          ${button(`data-expand="${id}" aria-label="Modifier · ${title}"`,"Modifier ›")}</div>
        <div class="bay-content">
          <h3>${heading}</h3>
          <div class="bay-cells">${main.map(input).join("")}
          ${i===2?'<div class="bay-charge"><span>Charges · an 1</span><button type="button" data-expand="rental" data-focus="charges" aria-label="Détailler les charges annuelles"><b id="bay-cost"></b> €/an ›</button></div>':""}
          </div>
          <div class="bay-links">
            <button type="button" data-expand="${id}" aria-label="Détails · ${title}">
              <span>${link} <b id="link-${id}"></b></span><span>Détails ⌄</span>
            </button>
          </div>
          <div class="bay-subfields">${extra.map(input).join("")}</div>
          ${i===2?'<small id="bay-rest" hidden></small>':""}
          <div class="bay-sumrow"><span>${["Coût total","Mensualité moyenne · an 1","Total annuel des charges","Valeur du bien à terme"][i]}</span><b id="amount-${id}"></b></div>
          <div class="bay-finish">
            ${button(`data-target="${id}"`,["Marché local, DPE et notaire","Autres conditions","Autres charges et travaux","Options de cession"][i]+" ›")}
            ${button('data-finish class="bay-keep"',"Replier ⌃")}
          </div>
        </div>
      </section>`).join("")+`
      <div class="bay-foot">
        ${button('data-target="personal"','<svg viewBox="0 0 24 24"><path d="M16 8a4 4 0 1 1-8 0 4 4 0 1 1 8 0M4 21a8 7 0 0 1 16 0"/></svg>Budget et objectifs ›')}
        ${button('id="bay-test" aria-controls="bay-trial"','<svg viewBox="0 0 24 24"><path d="M3 6h5c4 0 4 12 9 12h4m-4-4 4 4-4 4M3 18h4c1 0 2-1 3-3M14 9c1-2 2-3 3-3h4m-4-4 4 4-4 4"/></svg>Tester une hypothèse')}
      </div>`;
    const fee = $("bay-input-acquisition_fee");
    fee.closest(".form-field").insertAdjacentHTML("beforeend",'<small id="bay-fee-note">Vide = taux du bien.</small>');
    fee.setAttribute("aria-describedby","bay-fee-note");
  }

  // Déplacer les contrôles eux-mêmes conserve la liste des villes, le code
  // INSEE et les gestionnaires d’événements. Il n’existe qu’une commune.
  const relocated = [];
  function placeLocalFields(row) {
    for (const id of ["project-propertyType","project-city"]) {
      const field = $(id).closest(".form-field");
      const marker = document.createComment(id);
      field.before(marker);
      row.querySelector(".bay-subfields").prepend(field);
      relocated.push([marker,field]);
    }
  }
  function resetView() {
    for(const [marker,field] of relocated.splice(0)) marker.replaceWith(field);
    trialBase = null;
    section = "";
    $("bay-paper").removeAttribute("data-open");
    $("bay-fields").querySelectorAll("[data-expand]").forEach(b=>b.setAttribute("aria-expanded","false"));
    $("bay-paper").querySelectorAll(".expanded").forEach(el => el.classList.remove("expanded"));
    $("bay-trial").hidden = true;
    $("bay-trial").replaceChildren();
    $("bay-results").classList.remove("testing");
    $("bay-test")?.setAttribute("aria-expanded","false");
  }
  function finish() {
    if (!LolaApp.applySettings()) return;
    resetView();
    if (origin?.getClientRects().length) origin.focus();
    origin = null;
  }
  function expand(btn) {
    resetView();
    origin = btn.closest(".bay-recap") ? $("row-"+btn.dataset.expand).querySelector(".bay-links button") : btn;
    section = btn.dataset.expand;
    const row = $("row-"+section);
    $("bay-paper").dataset.open = section;
    row.classList.add("expanded");
    if (section==="acquisition") placeLocalFields(row);
    row.querySelectorAll("[data-expand]").forEach(b=>b.setAttribute("aria-expanded","true"));
    $("bay-more").open = false;
    const focus = btn.dataset.focus && $("bay-input-"+btn.dataset.focus);
    const target = focus && !focus.disabled ? focus : row.querySelector("input");
    target.focus({preventScroll:true});
    row.scrollIntoView({block:"nearest"});
  }
  function result(id,label,value,ready) {
    const target = $("bay-"+id);
    target.firstElementChild.textContent = label;
    target.lastElementChild.textContent = ready ? value : "—";
    target.disabled = !ready;
  }
  function render(p,a,checks) {
    const {money, percent, signed, duration, number} = LolaApp.format;
    if (trialBase && trialBase !== LolaApp.state.result) resetView();
    const ready = p.price > 0;
    const entry = LolaEntry.read(p);
    const term = duration(p.horizon*12);
    const incomplete = checks.filter(([key])=>key!=="salary");
    const m = Finance.periodStatement(p,a,"monthly");
    const expenses = m.opex * 12;
    set("bay-city",(p.city || "Choisir la ville")+(p.surface ? " · "+number(p.surface)+" m²":""));
    set("bay-building",({existing:"Ancien",new:"Neuf"})[entry.building] || "Neuf ou ancien");
    set("bay-lease",({bare:"Location nue",furnished:"Location meublée"})[entry.lease] || "Mode de location");
    const otherCosts = expenses - (12*p.charges + p.tax + p.pno);
    const rest = $("bay-rest");
    rest.hidden = Math.abs(otherCosts)<0.5;
    rest.textContent = "Autres charges comprises · "+money(otherCosts);
    const fixed = $("bay-input-acquisition_fee");
    fixed.placeholder = ready ? money(a.notary).replace(/\s*€$/,"") : "0";
    fixed.closest(".form-field").querySelector("label").textContent =
      p.acquisition_fee == null ? "Forfait facultatif" : "Frais fixes retenus";
    $("bay-input-notary").closest(".form-field").querySelector("label").textContent =
      p.acquisition_fee == null ? "Frais de notaire" : "Taux non appliqué";
    set("bay-title-resale",p.sell?"Revente":"Horizon");
    $("bay-input-sale_fee").disabled = !p.sell;
    set("bay-cost",number(Math.round(expenses)));
    const links = [money(a.notary),money(a.debt),money(expenses),p.sell?percent(p.sale_fee):"sans vente"];
    const sums = [money(p.price)+" · Travaux "+money(p.works),a.debt ? money(a.debt)+" sur "+duration(p.years*12)+" · "+percent(p.rate):"Sans emprunt",
      money(p.rent)+" par mois · "+money(expenses)+" de charges par an",term+" · "+percent(p.growth)+" par an"];
    const amounts = [a.total,m.service,expenses,a.value];
    groups.forEach(([id],i)=>{
      set("link-"+id,links[i]);
      set("sum-"+id,sums[i]);
      set("amount-"+id,money(amounts[i]));
    });

    // Une annonce seule ne justifie pas une projection de gain. Conserver
    // l'accès aux simulations provisoires et à la confirmation des zéros.
    const early = !ready || !p.rent && incomplete.some(([k])=>k==="rent") ||
      incomplete.some(([k])=>k==="rate") || ["charges","tax"].every(k=>incomplete.some(([key])=>key===k));
    set("bay-total",ready ? money(a.total) : "—");
    const plan = $("bay-plan");
    plan.replaceChildren();
    line(plan,"Apport personnel",ready ? money(a.equity) : "—");
    line(plan,"Capital emprunté",ready ? money(a.debt) : "—");
    const loanKnown=!incomplete.some(([k])=>k==="rate" || k==="insurance");
    line(plan,"Prêt assuré · mois moyen en an 1",ready ? loanKnown ? money(m.service) : "À préciser" : "—");
    const limit=$("bay-limit");
    limit.hidden=early;
    limit.textContent="Plafond "+money(p.effort_target)+" / mois  ·  Modifier →";
    const flow = $("bay-flow");
    flow.replaceChildren();
    const add = (name,val) => line(flow,name,money(val));
    $("bay-exit").hidden = early;
    $("bay-results").classList.toggle("early",early);
    const hint = $("bay-hint");
    hint.hidden = !early && !incomplete.length;
    hint.textContent = !ready ? "Commencez par le prix et le loyer hors charges." :
      early ? "À préciser · "+incomplete.slice(0,3).map(([,label])=>label).join(" · ") : "Estimation provisoire · Hypothèses à vérifier";
    if (early) {
      result("month","Rendement brut sur prix",percent(a.gross_price),ready && !!p.rent);
      $("bay-month").disabled = true;
      if (p.rent) add("Loyer annuel théorique",p.rent*12);
      if (ready) add("Prix du bien",p.price);
    } else {
      result("month",m.cash<=0?"Effort mensuel · Année 1":"Excédent mensuel · Année 1",money(Math.abs(m.cash)),true);
      add("Loyer net de charges",m.noi);
      if (m.service) add("Prêt et assurance",-m.service);
      if (m.capex) add("Travaux ponctuels",-m.capex);
      if (p.afterTax) add("IR et prélèvements sociaux",-m.incomeTax);
    }
    result("gain",(p.sell?"Gain à la revente · ":"Gain hors vente · ")+term,signed(a.gain),ready);
    set("bay-flat",signed(LolaApp.state.result.flat.gain));
    result("irr","TRI sur "+term,percent(a.irr),ready);
    result("be",p.sell?"Revente sans perte":"Seuil si vente",duration(a.be<=p.horizon*12?a.be:null),ready);
    set("bay-summary",ready?"Voir la synthèse":"Saisir le prix");
    $("bay-test").disabled = !ready;
    const review = $("bay-review");
    review.hidden = !ready || (!incomplete.length && p.equity<=a.equity);
    review.textContent = p.equity>a.equity ? "Apport retenu · "+money(a.equity) :
      "Vérifier les hypothèses ("+incomplete.length+") →";
  }
  function suspend(message) {
    resetTrial();
    document.querySelectorAll("#bay-results strong,#bay-extra strong,.bay-sumrow b,#bay-cost").forEach(el=>el.textContent="—");
    $("bay-flow").replaceChildren();
    $("bay-exit").hidden = true;
    $("bay-hint").hidden = false;
    set("bay-hint","Estimation suspendue");
    $("bay-limit").hidden=true;
    set("bay-total","—");
    $("bay-plan").replaceChildren();
    $("bay-month").disabled = $("bay-test").disabled = true;
    set("bay-summary","Corriger la saisie");
    $("bay-review").hidden = true;
    if (!$("project-error").textContent && !$("bay-fields").querySelector('[aria-invalid="true"]'))
      set("project-error",message);
  }
  function resetTrial() {
    if (trialBase) resetView();
  }
  function detail(title, hint) {
    $("bay-dialog-title").textContent = title;
    const body = $("bay-detail");
    const intro = document.createElement("p");
    intro.textContent = hint;
    body.replaceChildren(intro);
    return body;
  }
  function line(body, name, value, total = false) {
    const row = document.createElement("div");
    row.className = total ? "bay-line bay-sum" : "bay-line";
    const amount = document.createElement("b");
    amount.textContent = value;
    row.append(name, amount);
    body.append(row);
  }
  const scope = p => p.afterTax ? "Après impôt estimé" : "Avant impôt";
  function month() {
    if (!LolaApp.applySettings()) return;
    const { inputs:p, result:a } = LolaApp.state.result;
    const {money} = LolaApp.format;
    const m = Finance.periodStatement(p, a, "monthly");
    const body = detail("Un mois moyen", "Année 1 · " + scope(p) + " · Montants arrondis");
    const add = (name, value, total) => line(body, name, money(value), total);
    add("Loyer hors charges", m.potential);
    if (m.vacancy) add("Vacance et délai de location", -m.vacancy);
    add("Loyer encaissé", m.rent, true);
    for (const [name, cost] of m.expenses) if (cost) add(name, -cost);
    if (m.capex) add("Travaux ponctuels", -m.capex);
    if (m.service) add("Prêt et assurance", -m.service);
    if (p.afterTax) add("Impôt et prélèvements liés au bien", -m.incomeTax);
    add("Solde mensuel", m.cash, true);
    $("bay-dialog").showModal();
  }
  // La saisie temporaire est hors du contrat data-field et du brouillon.
  // Les contraintes de l'essai sont empruntées au véritable champ du projet.
  const tests = {
    equity: ["Apport personnel", "Nouvel apport", 10000],
    price: ["Prix d’achat", "Nouveau prix", -5000],
    rent: ["Loyer hors charges", "Nouveau loyer", 50],
    years: ["Durée du prêt", "Nouvelle durée", 5],
    rate: ["Taux nominal", "Nouveau taux", 0.5],
    vacancy: ["Vacance", "Nouvelle vacance", 1],
    growth: ["Évolution du prix", "Nouvelle évolution", 0]
  };
  function trial() {
    if (!LolaApp.applySettings() || !LolaApp.state.inputs.price) return;
    resetView();
    origin = $("bay-test");
    trialBase = LolaApp.state.result;
    $("bay-paper").dataset.open = "trial";
    $("bay-test").setAttribute("aria-expanded","true");
    $("bay-results").classList.add("testing");
    const box = $("bay-trial");
    box.hidden = false;
    box.innerHTML = `
      <div class="bay-between"><div><small>Projet · ${scope(trialBase.inputs)}</small>
        <h3>Tester une hypothèse</h3></div>
        <select id="trial-key" aria-label="Hypothèse à tester">${Object.entries(tests)
          .map(([k,[name]])=>'<option value="'+k+'">'+name+'</option>').join("")}</select></div>
      <div class="bay-cells">
        <div class="form-field"><label for="trial-before">Valeur actuelle</label><div class="input-wrapper"><output id="trial-before"></output></div></div>
        <div id="trial-host" class="form-field"></div>
      </div>
      <div id="trial-table" aria-live="polite"></div>
      <p id="trial-warning" role="status"></p>
      <div class="bay-between"><span>Projet initial conservé</span><div class="bay-actions">
        ${button('data-finish',"Annuler")}${button('id="trial-apply" class="bay-keep"',"Retenir l’essai →")}
      </div></div>`;
    if (!trialBase.result.debt) $("trial-key").value = "rent";
    $("trial-key").onchange = prepareTrial;
    $("trial-apply").onclick = acceptTrial;
    prepareTrial();
    box.scrollIntoView({block:"nearest"});
  }
  function prepareTrial() {
    const key = $("trial-key").value;
    const source = $("project-"+key);
    const [,label,delta] = tests[key];
    const input = source.cloneNode(false);
    input.id = "trial-value";
    input.removeAttribute("data-field");
    input.removeAttribute("aria-invalid");
    input.removeAttribute("aria-describedby");
    input.setAttribute("aria-label",label+" ("+source.dataset.unit+")");
    const p = trialBase.inputs;
    const max = key==="equity" ? trialBase.result.total : source.max ? Number(source.max) : Infinity;
    const min = key==="price"?1:Number(source.min);
    let proposed = Math.min(max,Math.max(min,key==="growth"?0:p[key]+delta));
    if (proposed===p[key]) proposed = Math.max(min,delta?proposed-delta:1);
    const format = n=>n.toLocaleString("fr-FR",{maximumFractionDigits:6});
    set("trial-before",format(p[key])+" "+source.dataset.unit);
    $("trial-host").innerHTML = '<label for="trial-value">'+label+'</label><div class="input-wrapper"><span class="input-unit"></span></div>';
    $("trial-host").querySelector("span").textContent = source.dataset.unit;
    $("trial-host").querySelector(".input-wrapper").prepend(input);
    input.value = format(proposed);
    input.oninput = updateTrial;
    input.onkeydown = e=>{
      if (e.key==="Enter") { e.preventDefault(); if (updateTrial()) $("trial-apply").focus(); }
    };
    updateTrial();
    input.focus({preventScroll:true});
    input.select();
  }
  function updateTrial() {
    const {inputs:p,result:a} = trialBase;
    const key = $("trial-key").value;
    const {money,signed,percent,duration,number} = LolaApp.format;
    const input = $("trial-value");
    const apply = $("trial-apply");
    apply.disabled = true;
    set("trial-apply",key==="equity"?"Retenir cet apport →":"Retenir l’essai →");
    try {
      if (!input.value.trim()) throw Error("Indiquez une valeur.");
      const v = LolaApp.readField(input);
      if (key==="price" && !v) throw Error("Le prix doit être positif.");
      if (key==="equity" && v>a.total) throw Error("Apport maximal · "+money(a.total));
      const q = {...p,[key]:v};
      if (key==="rent" && q.fiscal?.manualProvision===false)
        q.fiscal = {...q.fiscal,provisions:0,checked:false};
      const b = Finance.projection(q);
      const warning = [];
      if (LolaApp.reviewFields(q,b).some(([k])=>k!=="salary")) warning.push("Hypothèses provisoires");
      if (p.initial_liquidity && p.initial_liquidity-b.equity<p.minimum_reserve) warning.push("Réserve insuffisante");
      if (q.equity>b.equity) warning.push("Apport plafonné à "+money(b.equity));
      if (p.afterTax && ["price","rent"].includes(key)) warning.push("Paramètres fiscaux à vérifier");
      set("trial-warning",warning.join(" · "));
      const deficit = a.cf_month<=0 && b.cf_month<=0;
      const irrDiff = Number.isFinite(a.irr) && Number.isFinite(b.irr) ? b.irr-a.irr : null;
      // Calculer les écarts sur les montants présentés au client.
      // Les projections, la saisie et la sauvegarde gardent leur précision.
      const round = x => Math.sign(x)*Math.round(Math.abs(x));
      const delta = (x,y) => signed(round(y)-round(x));
      const rows = [
        ["Capital emprunté",money(a.debt),money(b.debt),delta(a.debt,b.debt)],
        [deficit?"Effort mensuel · an 1":"Solde mensuel · an 1",
          deficit?money(-a.cf_month):signed(a.cf_month),deficit?money(-b.cf_month):signed(b.cf_month),
          deficit?delta(-a.cf_month,-b.cf_month):delta(a.cf_month,b.cf_month)],
        ["Gain à "+duration(p.horizon*12),money(a.gain),money(b.gain),delta(a.gain,b.gain)],
        ["TRI investisseur",percent(a.irr),percent(b.irr),irrDiff==null?"—":(irrDiff>0.005?"+":"")+number(irrDiff)+" pt"]
      ];
      $("trial-table").innerHTML='<table><thead><tr><th>Indicateur</th><th>Projet actuel</th><th>Essai</th><th>Écart</th></tr></thead><tbody>'+
        rows.map(([name,...cells])=>'<tr><th scope="row">'+name+'</th>'+cells.map(c=>'<td>'+c+'</td>').join("")+'</tr>').join("")+'</tbody></table>';
      apply.disabled = v===p[key];
      return !apply.disabled;
    } catch (error) {
      $("trial-table").replaceChildren();
      set("trial-warning",error.message);
      return false;
    }
  }
  function acceptTrial() {
    if (!LolaApp.applySettings() || !trialBase || trialBase!==LolaApp.state.result || !updateTrial()) return;
    const field = $("project-"+$("trial-key").value);
    const value = $("trial-value").value;
    resetView();
    field.value = value;
    field.dispatchEvent(new Event("input",{bubbles:true}));
    if (LolaApp.applySettings()) $("bay-test").focus();
  }
  function reveal(target) {
    for (let box = target.closest("details"); box; box = box.parentElement.closest("details")) box.open = true;
    target.focus({preventScroll:true});
    target.scrollIntoView({block:"center", behavior:"instant"});
  }
  function bind() {
    $("bay-more").addEventListener("toggle", () => {
      if ($("bay-more").open && section==="acquisition") resetView();
    });
    $("bay-close").onclick = () => $("bay-dialog").close();
    $("bay-month").onclick = month;
    $("bay-summary").onclick = () => {
      if (!LolaApp.applySettings()) return;
      if (!LolaApp.state.inputs.price) resetView();
      $("quick-apply").click();
    };
    $("bay-review").onclick = () => {
      if (!LolaApp.applySettings()) return;
      resetView();
      if (!LolaApp.state.inputs.price) return reveal($("project-price"));
      reveal($("preview").querySelector(".review summary") || $("quick-apply"));
    };
    $("bay-settings").onclick = () => {
      if (!LolaApp.applySettings()) return;
      LolaApp.showPage("project", false);
      $("bay-more").open = true;
      reveal($("bay-more").querySelector("summary"));
    };
    for (const [target, original] of [["bay-search","finder-open"],["bay-help","mode-help"],["bay-fiscal","configure-tax"]])
      $(target).onclick = () => $(original).click();
    $("bay-paper").addEventListener("keydown",event=>{
      if (!event.defaultPrevented && event.key==="Escape" && (trialBase || section)) {
        event.preventDefault();
        finish();
      }
    });
    $("page-project").addEventListener("click",event=>{
      const btn = event.target.closest("button");
      if (!btn) return;
      if (btn.id==="bay-test") return trial();
      if (btn.hasAttribute("data-finish")) return finish();
      if (!btn.dataset.target && !btn.dataset.expand) return;
      if (!LolaApp.applySettings()) return;
      if (btn.id==="bay-city") {
        if(section!=="acquisition") expand($("row-acquisition").querySelector(".bay-links button:last-child"));
        origin=btn;
        reveal($("project-city"));
        return;
      }
      if (btn.dataset.expand) return expand(btn);
      const box = $("settings-"+btn.dataset.target);
      if (!box) return;
      resetView();
      $("bay-more").open = true;
      for (const other of document.querySelectorAll("#hypotheses > details")) other.open = other === box;
      reveal(box.querySelector("summary"));
    });
  }
  return {fields,render,suspend,bind,resetView};
})();
