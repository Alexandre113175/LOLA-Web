/* V16 · Lecture locale du référentiel. Seul un libellé officiel non ambigu
   est imprimable. La recherche ne transmet aucune saisie à un service distant. */
window.Secteur = (() => {
  "use strict";
  const $ = id => document.getElementById(id);
  const key = value => String(value).normalize("NFD").replace(/[\u0300-\u036f]/g,"")
    .toLowerCase().replaceAll("œ","oe").replace(/[^a-z0-9]/g,"");
  let catalogue, data, request;
  function load() {
    if (!request) request = Promise.all([LolaTools.localIndex(), LolaMarket.load().catch(() => null)])
      .then(([index, archive]) => {
        catalogue = index;
        data = archive;
        if (!data) request = null;
      }).catch(() => { request = null; });
    return request;
  }
  function selected(p) {
    if (!catalogue || !p.city || /^[0-9]{5}$/.test(String(p.city).trim())) return null;
    const matches = LolaTools.rentMatches(catalogue, p.city);
    return matches.length === 1 ? matches[0] : null;
  }
  function read(p) {
    const row = selected(p);
    if (!row) return null;
    const [city, code] = row;
    const type = ["A","M"].includes(p.propertyType) ? p.propertyType : null;
    const stats = type && data?.sales[LolaMarket.segment(code,type,p.surface)];
    const sale = LolaMarket.validSales(stats) ? stats : null;
    const reason = !type ? "Précisez le type de bien." : !p.surface ? "Renseignez la surface habitable." :
      !data ? "Données DVF indisponibles." : p.surface < 1 || p.surface >= 201 ? "Surface hors des tranches étudiées." :
      !sale ? "Moins de dix ventes retenues ou secteur non couvert." : "";
    const price = p.price > 0 && p.surface > 0 ? p.price / p.surface : null;
    const delta = sale && price ? (price / sale[2] - 1) * 100 : null;
    const target = sale && Math.round(sale[2] * p.surface);
    return {row,city,code,type,sale,reason,price,delta,target};
  }
  function gap(n) {
    return n == null ? "—" : Math.abs(n)<.05 ? "À la médiane" :
      (n>0 ? "+" : "−") + LolaApp.format.number(Math.round(Math.abs(n)*10)/10) + " %";
  }
  function suggestions(index, value) {
    const term = key(value);
    if (term.length < 2) return [];
    const exact = LolaTools.rentMatches(index,value);
    if (exact.length) return exact;
    const found = [];
    if (/^[0-9]/.test(term)) {
      for (const [code,r] of index.codes) {
        if (code.toLowerCase().startsWith(term)) found.push(r);
        if (found.length === 10) break;
      }
    } else {
      for (const [name,rows] of index.names) {
        if (name.startsWith(term)) found.push(...rows);
        if (found.length >= 12) break;
      }
    }
    return found.slice(0,12);
  }
  function autocomplete(input) {
    const list = document.createElement("div");
    list.id = "city-list";
    list.setAttribute("role","listbox");
    list.setAttribute("aria-label","Communes et arrondissements");
    const flag = document.createElement("small");
    flag.id = "city-status";
    flag.setAttribute("role","status");
    input.closest(".form-field").append(flag,list);
    input.setAttribute("autocomplete","off");
    input.setAttribute("role","combobox");
    input.setAttribute("aria-controls", list.id);
    input.setAttribute("aria-autocomplete","list");
    input.placeholder = "Bordeaux, Paris 11…";
    let rows = [], pos, seq = 0;
    function close() {
      pos = -1;
      list.hidden = true;
      input.setAttribute("aria-expanded","false");
      input.removeAttribute("aria-activedescendant");
    }
    close();
    function pick(i) {
      const row = rows[i];
      if (!row) return;
      const [city,code] = row;
      const unique = LolaTools.rentMatches(catalogue,city).length === 1;
      input.value = unique ? city : city + " · " + code;
      input.dispatchEvent(new Event("input",{bubbles:true}));
      seq++;
      close();
      LolaApp.applySettings();
      input.focus({preventScroll:true});
    }
    async function show() {
      const n = ++seq;
      close();
      if (key(input.value).length < 2) return;
      if (!catalogue) await load();
      if (!catalogue || seq !== n || document.activeElement !== input) return;
      rows = suggestions(catalogue,input.value);
      if (!rows.length) return;
      list.replaceChildren();
      rows.forEach(([town,code],i) => {
        const el = document.createElement("div");
        el.setAttribute("role","option");
        el.setAttribute("aria-selected","false");
        el.id = "city-pick-" + i;
        el.textContent = town + " · " + code;
        el.onmousedown = e => e.preventDefault();
        el.onclick = () => pick(i);
        list.append(el);
      });
      list.hidden = false;
      input.setAttribute("aria-expanded","true");
    }
    input.addEventListener("input",()=>{
      flag.textContent="";
      $("nearby").hidden=true;
      show();
    });
    input.addEventListener("focus",() => { if (!catalogue) load(); });
    input.addEventListener("blur",()=>{seq++;setTimeout(close,180)});
    input.addEventListener("keydown",event=>{
      if (list.hidden) {
        if(event.key === "ArrowDown") {event.preventDefault();show();}
        return;
      }
      if(event.key === "Escape"){event.preventDefault();close();return;}
      if(event.key === "Enter" && !event.isComposing){
        event.preventDefault();
        if(pos >= 0 || rows.length===1) pick(Math.max(0,pos));
        return;
      }
      if(!["ArrowUp","ArrowDown"].includes(event.key)) return;
      event.preventDefault();
      pos = event.key === "ArrowDown" ? (pos+1)%rows.length : pos <= 0 ? rows.length-1 : pos-1;
      for(const node of list.children) node.setAttribute("aria-selected",String(node===list.children[pos]));
      const active = list.children[pos];
      input.setAttribute("aria-activedescendant",active.id);
      active.scrollIntoView({block:"nearest"});
    });
  }

  function bindNearby(box) {
    autocomplete($("project-city"));
    let sequence=0;
    return async p => {
      const ticket = ++sequence;
      $("city-status").textContent="";
      box.hidden = !p.city;
      if(!p.city) return;
      if (!catalogue || !data) {
        box.textContent = "Recherche des repères locaux…";
        await load();
      }
      if(ticket!==sequence || !box.isConnected || $("project-city").value.trim()!==String(p.city).trim()) return;
      const info = read(p);
      if(!info) {
        box.textContent = !catalogue ? "Référentiel indisponible. La simulation reste utilisable." :
          "Sélectionnez une commune ou un arrondissement dans les suggestions. Les codes sont ceux de l’INSEE.";
        return;
      }
      const {money,signed} = LolaApp.format;
      const {city,code,row,sale,type,price,delta,target,reason}=info;
      const title=document.createElement("strong");
      $("city-status").textContent="✓ Commune retenue · "+code;
      title.textContent=city+" · Marché local";
      box.replaceChildren(title);
      const para = text => {
        const el=document.createElement("p");
        el.textContent=text;
        box.append(el);
      };
      if(reason) para(reason);
      if(sale) {
        const items=[["Médiane DVF",money(sale[2])+"/m²"],["Votre prix",price?money(price)+"/m²":"—"],["Écart",gap(delta)]];
        const dl=document.createElement("dl");
        for (const [name,value] of items) {
          const item=document.createElement("div");
          const dt=document.createElement("dt"),dd=document.createElement("dd");
          dt.textContent=name;dd.textContent=value;
          item.append(dt,dd);dl.append(item);
        }
        box.append(dl);
        para(sale[0]+" ventes en 2025 · "+(type==="M"?"maisons":"appartements")+" · "+LolaMarket.range(p.surface)+".");
        para("À surface égale, la médiane représente "+money(target)+
          (p.price ? " (écart du prix demandé de "+signed(p.price-target)+")." : "."));
        if(p.price !== target) {
          const tryPrice=document.createElement("button");
          tryPrice.type="button";
          tryPrice.textContent="Tester ce prix sans modifier mon projet →";
          tryPrice.onclick=()=>{
            if(!LolaApp.applySettings() || ticket!==sequence) return;
            try {
              const base=LolaApp.state.result.result;
              const test=Finance.projection({...p,price:target});
              para("Au prix médian, solde mensuel en an 1 de "+signed(test.cf_month)+
                " ("+signed(test.cf_month-base.cf_month)+" par rapport au projet). Gain de "+signed(test.gain)+
                " à "+p.horizon+" ans ("+signed(test.gain-base.gain)+"). "+(p.market_value==null && p.market_before_works==null?
                "La valeur de départ suit le nouveau prix.":"La valeur de marché saisie est conservée."));
              tryPrice.hidden=true;
            } catch {para("Essai indisponible pour les hypothèses saisies.");}
          };
          box.append(tryPrice);
        }
      }
      if(type) {
        const near=LolaMarket.nearby(row,type,p,data);
        const rent=near.lines.find(([label])=>label.startsWith("Loyer"));
        if(rent) {
          const scope = near.notes.find(note=>note.startsWith("ANIL"))?.split(". ")[0];
          para((scope || "ANIL 2025")+" · "+rent[1]+" charges comprises. Loyer hors charges à saisir séparément.");
        }
        for (const note of near.notes.slice(1)) if (!note.startsWith("ANIL")) para(note);
      }
      if(sale) para("L’état et le quartier peuvent expliquer l’écart.");
    };
  }
  // Les fiches n'affichent que le nom public issu du référentiel, jamais le texte libre.
  function line(p,identify=true) {
    const s=read(p),m=LolaApp.format.money;
    const price=p.surface && p.price ? m(p.price/p.surface)+"/m²" : "";
    if(!s && !price)return "";
    return [identify && s?.city,
      identify && p.surface && (s?.type === "A" ? "Appartement · " : s?.type === "M" ? "Maison · " : "")+LolaApp.format.number(p.surface)+" m²",
      price && "Achat "+price,
      s?.sale ? "Médiane DVF 2025 · "+m(s.sale[2])+"/m² · "+s.sale[0]+" ventes · "+gap(s.delta) : (s?.reason || "Médiane DVF indisponible")
    ].filter(Boolean).join("   /   ");
  }
  return {load,read,line,bindNearby,suggestions,gap};
})();
