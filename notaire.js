/* Vente de gré à gré d'un logement en métropole, hors régimes particuliers.
   A444-91, barème de vente et TVA · Service Public F17701, vérifié le 05/08/2026.
   TPF, CSI et frais d'assiette · economie.gouv.fr, fiche du 06/06/2025.
   Les taux locaux doivent être confirmés à la date de signature. */
window.Notaire = (() => {
  "use strict";
  const $ = id => document.getElementById(id);
  const round = x => Math.round((x + Number.EPSILON) * 100) / 100;
  const euro = new Intl.NumberFormat("fr-FR", {style:"currency",currency:"EUR"});
  const money = n => euro.format(n);
  function saleFee(base) {
    if(!Number.isFinite(base) || base<0) throw RangeError("Assiette invalide");
    return round(Math.min(base,6500)*.03870 +
      Math.max(0,Math.min(base,17000)-6500)*.01596 +
      Math.max(0,Math.min(base,60000)-17000)*.01064 +
      Math.max(0,base-60000)*.00799);
  }
  function estimate(price, opt) {
    if (!(price>0) || !Number.isFinite(price)) return null;
    if(!opt || [opt.base,opt.quote,opt.costs].some(n => n!=null && (!Number.isFinite(n)||n<0)))return null;
    const reduced=opt.mode==="reduced";
    const rate=Number(opt.mode);
    if(!reduced && ![3.8,4.5,5].includes(rate))return null;
    if(reduced && !(opt.base>0 && opt.base<=price))return null;
    const taxable=reduced?opt.base:price;
    const rights=round(taxable*(reduced ? .007*1.0214 : .012 + rate/100*1.0237));
    const security=round(Math.max(15,price*.001));
    const scale=saleFee(price);
    const fee=opt.quote ?? scale;
    const vat=round(fee*.2);
    const taxes=round(rights+security+vat);
    const subtotal=round(taxes+fee);
    const total=opt.costs==null ? null : round(subtotal+opt.costs);
    return {rights,security,fee,scale,vat,taxes,subtotal,total};
  }
  const sources = '<a href="https://www.service-public.gouv.fr/particuliers/vosdroits/F17701" target="_blank" rel="noopener">Service Public · émoluments</a> · '+
    '<a href="https://www.economie.gouv.fr/particuliers/gerer-mon-argent/investir-dans-limmobilier/achat-dun-bien-immobilier-quels-frais-de-notaire-devez-vous-payer" target="_blank" rel="noopener">Bercy · droits et taxes</a>';
  function bind(p) {
    const host=$("inputs-acquisition");
    const box=document.createElement("details");
    box.id="fee-helper";
    box.innerHTML=`<summary>Décomposer les frais de notaire</summary>
      <p>Vente ordinaire en métropole. Vérifiez le taux applicable à la signature sur le devis. Le choix « neuf » ne suffit pas à établir le taux réduit.</p>
      <div class="fee-fields">
        <label>Droits de mutation<select id="fee-rate">
          <option value="">Choisir le taux du devis</option>
          <option value="3.8">Part départementale · 3,80 %</option>
          <option value="4.5">Part départementale · 4,50 %</option>
          <option value="5">Part départementale · 5 %</option>
          <option value="reduced">Vente soumise au taux réduit</option>
        </select></label>
        <label hidden id="fee-base-row">Base de publicité foncière HT (€)<input id="fee-base" inputmode="decimal" placeholder="Sur l’acte"></label>
        <label>Émolument de vente HT du devis (€)<input id="fee-quote" inputmode="decimal" placeholder="Barème si vide"></label>
        <label>Formalités TTC et débours (€)<input id="fee-costs" inputmode="decimal" placeholder="À renseigner pour appliquer"></label>
      </div>
      <div role="status" id="fee-lines"></div>
      <button type="button" id="fee-use" hidden></button>
      <p>Le prix saisi sert de base à l’acte de vente et à la contribution de sécurité immobilière. Taux normal avec part communale de 1,20 %. Taux réduit sur la base HT indiquée. Hors exonérations, plafonnements, ventes complexes et territoires à tarification spécifique.</p>
      <small>${sources}</small>`;
    host.querySelectorAll(".form-grid")[1]?.after(box);
    if(!box.isConnected)host.lastElementChild.before(box);
    const saved=p.feeGuide || {};
    $("fee-rate").value=saved.mode || "";
    for(const k of ["base","quote","costs"]) {
      if(Number.isFinite(saved[k]) && saved[k]>=0) $("fee-"+k).value=String(saved[k]).replace(".",",");
    }
    $("fee-use").onclick=()=>{
      if(!LolaApp.applySettings())return;
      const p=LolaApp.state.inputs;
      const t=estimate(p.price,settings());
      if(t?.total==null)return;
      const fixed=$("project-acquisition_fee");
      if(p.acquisition_fee!=null && p.acquisition_fee!==t.total &&
        !confirm("Remplacer les frais fixes de "+money(p.acquisition_fee)+" par "+money(t.total)+" ?"))return;
      fixed.value=String(t.total).replace(".",",");
      fixed.dispatchEvent(new Event("input",{bubbles:true}));
      LolaApp.applySettings();
    };
  }
  function settings() {
    const read=k=>{
      const raw=$("fee-"+k).value.replace(/\s/g,"").replace(",",".");
      return !raw?null:/^\d{1,10}(\.\d{0,2})?$/.test(raw)?Number(raw):NaN;
    };
    const mode=$("fee-rate").value;
    return {mode,base:mode==="reduced" ? read("base") : null,quote:read("quote"),costs:read("costs")};
  }
  function refresh(p,a) {
    const out=$("fee-lines"),use=$("fee-use");
    if(!out)return;
    const opts=settings();
    $("fee-base-row").hidden=opts.mode!=="reduced";
    use.hidden=true;
    if(!p.price){out.textContent="Indiquez le prix d’achat.";return;}
    if(Object.values(opts).some(Number.isNaN)){out.textContent="Utilisez des montants positifs avec deux décimales au maximum.";return;}
    const scale=saleFee(p.price);
    const quote=opts.quote;
    const diff=quote==null?null:round(quote-scale);
    const note=quote==null?"Comparez uniquement la ligne « vente HT » du devis, sans les formalités.":
      diff===0?"Montant conforme au barème de référence.":
      money(Math.abs(diff))+(diff>0?" au-dessus du barème. Vérifiez l’assiette et les prestations incluses avant de conclure.":" en dessous du barème. Vérifiez la remise et l’assiette appliquées.");
    const t=estimate(p.price,opts);
    const row=(term,value)=>`<div><dt>${term}</dt><dd>${money(value)}</dd></div>`;
    out.innerHTML=`<p>Barème réglementé de vente · <b>${money(scale)} HT</b></p><p>${note}</p>`;
    if(!t){
      out.insertAdjacentHTML("beforeend","<p>"+(opts.mode==="reduced"?"Indiquez une base HT positive au plus égale au prix.":"Précisez le taux pour calculer les droits.")+"</p>");
      return;
    }
    const balance=round(a.notary-t.subtotal);
    out.insertAdjacentHTML("beforeend",`<dl>
      ${row("Impôts et contributions",t.taxes)}
      ${row("dont droits de mutation et collecte",t.rights)}
      ${row("dont sécurité immobilière",t.security)}
      ${row("dont TVA sur émolument de vente",t.vat)}
      ${row("Rémunération de vente HT",t.fee)}
      ${t.total==null?"":row("Formalités TTC et débours",opts.costs)}
      ${row(t.total==null?"Sous-total hors formalités":"Total estimé",t.total??t.subtotal)}
      </dl><p>Frais retenus dans le projet · <b>${money(a.notary)}</b>. ${t.total==null?
        (balance<0?"Il manque déjà "+money(-balance)+" avant les formalités.":"Il reste "+money(balance)+" pour les autres postes. Ce solde ne constitue pas un devis.") :
        a.notary===t.total?"Montant identique au calcul.":"Écart avec l’estimation de "+money(Math.abs(a.notary-t.total))+"."}</p>`);
    use.hidden=t.total==null || a.notary===t.total;
    if(!use.hidden)use.textContent="Retenir "+money(t.total)+" de frais fixes";
  }
  return {bind,settings,refresh,saleFee,estimate};
})();
