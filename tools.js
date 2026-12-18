/* LOLA 7 · Outils à la demande. Les variantes utilisent les hypothèses du
   projet sans écrire dans le brouillon. Aucune adresse ne quitte le navigateur. */
(() => {
  "use strict";
  const $ = id => document.getElementById(id);
  const decimal = value => String(value).trim().replace(/\s/g, "").replace(",", ".");
  const format = () => LolaApp.format;
  const labels = { van: "VAN", irr: "TRI", gain: "Gain", cf_month: "Cash-flow / mois · an 1" };

  function offer(base, price, rent, fixed = true) {
    if (!Number.isFinite(price) || price <= 0 || !Number.isFinite(rent) || rent < 0)
      throw Error("Vérifiez le prix et le loyer.");
    const p = base.inputs;
    return Finance.analyze({
      ...p, price, rent,
      market_value: fixed ? base.result.market : null,
      market_before_works: fixed ? base.result.market_before_works : null,
    });
  }

  let pending;
  function negotiation(base) {
    clearTimeout(pending);
    const host = $("offer-lab");
    const {inputs: p, result: a} = base;
    const {money, percent, signed, duration} = format();
    if (!p.price) return host.replaceChildren();
    host.innerHTML = `<h3>Tester une offre</h3>
      <p class="caption">Projet inchangé · ${money(p.price)} · ${duration(p.horizon * 12)} · ${p.afterTax ? "après fiscalité estimée" : "avant fiscalité"}</p>
      <div class="offer-pair">
        <label>Prix proposé (€)<input id="bid-value" type="number" step="0.01" value="${p.price}"></label>
        <label>Loyer mensuel HC (€)<input id="bid-rent" type="number" step="0.01" value="${p.rent}"></label>
      </div>
      <input id="bid" type="range" min="${p.price * .6}" max="${p.price * 1.15}" step="any"
        aria-label="Ajuster le prix proposé" value="${p.price}">
      <label class="basis">Valeur initiale du bien
        <select id="bid-mode">
          <option value="fixed">Même bien · valeur conservée à ${money(a.market)}</option>
          <option value="price">Valeur égale au prix proposé</option>
        </select>
      </label>
      <div id="bid-result" role="status"></div>
      <details class="detail-panel" id="matrix">
        <summary>Croiser trois prix et trois loyers</summary>
        <label>Résultat affiché<select id="matrix-type">${Object.entries(labels).map(([k,label]) =>
          `<option value="${k}">${label}</option>`).join("")}</select></label>
        <div id="matrix-table"></div>
        <p class="caption">Chaque case recalcule le projet. ✓ indique une VAN positive ou nulle au taux cible. Les contraintes de budget et de loyer restent à vérifier. Les cases hors régime sont indisponibles.</p>
      </details>
      <div class="offer-actions"><button type="button" id="reset-bid">Revenir au projet</button>
        <button type="button" id="keep-bid" class="button-primary">Enregistrer une copie</button></div>
      <small id="bid-status" role="status"></small>`;
    const price = $("bid-value"), rent = $("bid-rent"), slider = $("bid"), mode = $("bid-mode");
    const cache = new Map();
    let chosen;
    const fixed = () => mode.value === "fixed";
    function trial(value, monthly) {
      const key = [value, monthly, mode.value].join("/");
      if (!cache.has(key)) {
        if (cache.size >= 12) cache.delete(cache.keys().next().value);
        cache.set(key, offer(base, value, monthly, fixed()));
      }
      return cache.get(key);
    }
    function matrix() {
      if (!$("matrix").open) return;
      const field = $("matrix-type").value;
      const rents = p.rent ? [.9, 1, 1.1].map(f => Math.round(p.rent * f * 100) / 100) : [];
      if (!rents.length) {
        $("matrix-table").textContent = "Renseignez le loyer de référence dans Projet.";
        return;
      }
      const rows = [.9, .95, 1].map(f => {
        const price = Math.round(p.price * f * 100) / 100;
        const cells = rents.map(rent => {
          try {
            const v = trial(price, rent).result;
            const fmt = field === "irr" ? percent : signed;
            return `<td><button type="button" data-price="${price}" data-rent="${rent}" class="${v.van >= 0 ? "attained" : ""}">${v.van >= 0 ? "✓ " : ""}${fmt(v[field])}</button></td>`;
          } catch {
            return '<td>Indisponible</td>';
          }
        });
        return `<tr><th scope="row">${money(price)}</th>${cells.join("")}</tr>`;
      });
      $("matrix-table").innerHTML = `<table><thead><tr><th>Prix ∕ loyer HC</th>${rents.map(n =>
        `<th scope="col">${money(n)}</th>`).join("")}</tr></thead><tbody>${rows.join("")}</tbody></table>`;
    }
    function refresh() {
      clearTimeout(pending);
      if (!host.contains(price)) return;
      const out = $("bid-result");
      const x = decimal(price.value), y = decimal(rent.value);
      try {
        if (![x,y].every(v => /^\d+(?:\.\d{0,2})?$/.test(v))) throw Error("Indiquez le prix et le loyer en euros.");
        const data = trial(Number(x), Number(y));
        const v = data.result;
        if (![v.van,v.gain,v.cf_month].every(Number.isFinite)) throw Error("Montants hors limites.");
        chosen = data;
        slider.min = Math.min(p.price * .6, Number(x));
        slider.max = Math.max(p.price * 1.15, Number(x));
        slider.value = x;
        slider.setAttribute("aria-valuetext", money(Number(x)));
        const figures = [
          ["Enrichissement", signed(v.gain)], ["Écart avec le projet", signed(v.gain - a.gain)],
          ["TRI investisseur", percent(v.irr)], ["VAN à " + percent(p.required_return), signed(v.van)],
          ["Cash-flow / mois · an 1", signed(v.cf_month)], ["Pic d’effort", money(v.worst_effort)],
          ["Seuil de revente", v.be === null || v.be > p.horizon * 12 ? "Hors horizon" : duration(v.be)],
          ["Endettement", p.salary ? percent(data.borrowing.debt_ratio) : "Revenus à vérifier"],
        ];
        out.innerHTML = `<dl class="bid-grid">${figures.map(([k,v]) =>
          `<div><dt>${k}</dt><dd>${v}</dd></div>`).join("")}</dl>`;
        const status = document.createElement("p");
        status.textContent = [v.van >= 0 ? "Rendement cible atteint" : "Sous le rendement cible",
          ...LolaScenarios.assess(data).notes].join(" · ");
        out.append(status);
        $("keep-bid").disabled = false;
      } catch (e) {
        chosen = null;
        out.textContent = e.message;
        $("keep-bid").disabled = true;
      }
    }
    function schedule() {
      clearTimeout(pending);
      $("bid-status").textContent = "";
      $("keep-bid").disabled = true;
      pending = setTimeout(refresh, 120);
    }
    price.oninput = rent.oninput = schedule;
    slider.oninput = () => {
      price.value = Math.max(1, Math.round(Number(slider.value))).toString();
      schedule();
    };
    mode.onchange = () => { schedule(); matrix(); };
    $("matrix-type").onchange = matrix;
    $("matrix").ontoggle = matrix;
    $("matrix-table").onclick = e => {
      const btn = e.target.closest("[data-price]");
      if (!btn) return;
      price.value = btn.dataset.price;
      rent.value = btn.dataset.rent;
      $("bid-status").textContent = "";
      refresh();
      price.focus();
    };
    $("reset-bid").onclick = () => {
      mode.value = "fixed";
      price.value = String(p.price);
      rent.value = String(p.rent);
      $("bid-status").textContent = "";
      refresh();
      matrix();
    };
    $("keep-bid").onclick = () => {
      if (!chosen || LolaApp.state.result !== base) return;
      try {
        const name = "Offre " + money(chosen.inputs.price) + " · " + money(chosen.inputs.rent) + "/mois";
        const existing = new Set(LolaStorage.listProjects().map(item => item.name));
        let label = name, n = 2;
        while (existing.has(label)) label = name + " (" + n++ + ")";
        const saved = LolaStorage.saveProject(label, {...LolaApp.projectData(), inputs: chosen.inputs});
        if (!saved?.persisted) throw Error("Stockage indisponible.");
        $("bid-status").textContent = label + " · ajoutée à Mes simulations sur cet appareil, revenus inclus.";
      } catch (e) { $("bid-status").textContent = e.message; }
    };
    refresh();
    matrix();
  }

  const normalize = value => String(value).normalize("NFD").replace(/[\u0300-\u036f]/g,"")
    .toLowerCase().replace(/[^a-z0-9]/g, "");
  let rents;
  async function localRent(input, out) {
    const key = normalize(input);
    if (!key) { out.textContent = "Indiquez la commune ou son code INSEE."; return; }
    try {
      rents ||= fetch("./loyers-2025.json?v=7.0.0").then(r => {
        if (!r.ok) throw Error();
        return r.json();
      });
      out.textContent = "Recherche dans les références locales…";
      const {rows} = await rents;
      const matches = rows.filter(r => normalize(r[0]) === key || normalize(r[1]) === key);
      if (matches.length !== 1) {
        out.textContent = matches.length ? "Plusieurs communes portent ce nom. Précisez le code INSEE." :
          "Commune introuvable. Essayez le code INSEE ou celui de l’arrondissement à Paris, Lyon et Marseille.";
        return;
      }
      const [city, code, value, expanded] = matches[0];
      out.textContent = city + " (" + code + ") · " + format().number(value) +
        " €/m² charges comprises · " + (expanded ? "zone élargie" : "commune ou arrondissement") + ".";
    } catch {
      rents = null;
      out.textContent = "Référence indisponible. Consultez la carte officielle ci-dessous.";
    }
  }

  function market(base) {
    const {money, number, percent} = format();
    const p = base.inputs;
    const box = $("local-check");
    const host = $("market-data");
    const hasReference = Number.isFinite(p.referenceSqm) && p.referenceSqm > 0;
    const target = /^[EFG]$/.test(p.dpe) ? {G:2025, F:2028, E:2034}[p.dpe] : null;
    host.innerHTML = `<h3>Prix et loyer du projet</h3>
      <p>${p.surface ? number(p.price / p.surface) + " €/m² à l’achat · " + number(p.rent / p.surface) +
        " €/m² par mois hors charges." : "Indiquez la surface dans Acquisition pour calculer les montants au m²."}</p>
      <p>${hasReference && p.surface ? "Écart à votre référence de ventes de " + money(p.referenceSqm) + "/m² · " +
        percent(100 * (p.price / p.surface / p.referenceSqm - 1)) + ". " : ""}Vérifiez les ventes comparables sur
        <a href="https://explore.data.gouv.fr/fr/immobilier" target="_blank" rel="noopener noreferrer">DVF</a>.
        La médiane peut être saisie dans Acquisition, avec le DPE.</p>
      <h3>Repère locatif · ANIL 2025</h3>
      <label>Commune ou code INSEE<input type="text" id="rent-city" autocomplete="off"></label>
      <p id="rent-local" role="status"></p>
      <p class="caption">Appartement type de 52 m² loué vide, annonces du 3ᵉ trimestre 2025. Les charges sont incluses.
        Ce repère ne fixe ni le loyer hors charges ni le plafond légal.
        <a href="https://www.data.gouv.fr/datasets/carte-des-loyers-indicateurs-de-loyers-dannonce-par-commune-en-2025/" target="_blank" rel="noopener noreferrer">Méthode et données</a> ·
        <a href="https://www.service-public.gouv.fr/particuliers/vosdroits/F1314" target="_blank" rel="noopener noreferrer">Encadrement des loyers</a></p>
      <h3>Location et énergie</h3>
      <p>${target ? "Classe " + p.dpe + " · échéance de décence en métropole en " + target +
        ". Vérifiez le bail et les exceptions. Prévoyez les travaux et la vacance dans Exploitation." :
        "Vérifiez la classe du logement et les travaux de copropriété avant de valider la projection."}
        Le modèle ne suspend pas les loyers automatiquement.
        <a href="https://www.service-public.gouv.fr/particuliers/vosdroits/F16096" target="_blank" rel="noopener noreferrer">Décence énergétique</a> ·
        <a href="https://www.georisques.gouv.fr/" target="_blank" rel="noopener noreferrer">Géorisques</a></p>`;
    const field = $("rent-city");
    field.value = p.city || "";
    const lookup = () => localRent(field.value, $("rent-local"));
    box.ontoggle = () => { if (box.open) lookup(); };
    field.oninput = lookup;
    if (box.open) lookup();
  }
  window.LolaTools = Object.freeze({ negotiation, offer, market });
})();
