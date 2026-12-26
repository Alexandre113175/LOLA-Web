/* LOLA 7 · Outils à la demande. Les variantes utilisent les hypothèses du
   projet sans écrire dans le brouillon. Aucune adresse ne quitte le navigateur. */
(() => {
  "use strict";
  const $ = id => document.getElementById(id);
  const decimal = value => String(value).trim().replace(/\s/g, "").replace(",", ".");
  const format = () => LolaApp.format;
  const labels = { van: "VAN", irr: "TRI", gain: "Gain", cf_month: "Cash-flow / mois · an 1" };

  function offer(base, price, rent, fixed = true, works = base.inputs.works) {
    if (!Number.isFinite(price) || price <= 0 || !Number.isFinite(rent) || rent < 0)
      throw Error("Vérifiez le prix et le loyer.");
    if (!Number.isFinite(works) || works < 0) throw Error("Vérifiez le budget de travaux.");
    const p = base.inputs;
    return Finance.analyze({
      ...p, price, rent, works,
      ...(rent === p.rent ? {} : { rentProvision: undefined }),
      market_value: fixed ? base.result.market : null,
      market_before_works: fixed ? base.result.market_before_works : null,
    });
  }

  // Durée de vie limitée à la simulation en cours. Le mode fiscal ne change pas le bien.
  let pending, trialDraft, syncMarket;
  function refreshBidMarket() { syncMarket?.(); }
  function resetOffer() {
    clearTimeout(pending);
    trialDraft = syncMarket = null;
  }
  function negotiation(base) {
    clearTimeout(pending);
    const host = $("offer-lab");
    const {inputs: p, result: a} = base;
    const {money, percent, signed, duration} = format();
    if (!p.price) return host.replaceChildren();
    host.innerHTML = `<h3>Tester une offre</h3>
      <p class="bid-asking">Prix demandé <strong>${money(p.price)}</strong> · hypothèse du projet</p>
      <div class="offer-pair">
        <label>Prix proposé (€)<input id="bid-value" type="number" step="0.01" value="${p.price}"></label>
        <label>Travaux initiaux (€)<input id="bid-works" type="number" step="0.01" value="${p.works}"></label>
        <label>Loyer HC / mois (€)<input id="bid-rent" type="number" step="0.01" value="${p.rent}"></label>
      </div>
      <input id="bid" type="range" min="${p.price * .6}" max="${p.price * 1.15}" step="any"
        aria-label="Ajuster le prix proposé" value="${p.price}">
      <label class="basis">Valeur initiale du bien
        <select id="bid-mode">
          <option value="fixed">Conserver la valeur du projet</option>
          <option value="price">Suivre le prix proposé</option>
        </select>
      </label>
      <p class="caption" id="bid-basis"></p>
      <p class="caption" id="bid-summary"></p>
      <div id="bid-result" role="status" aria-atomic="true"></div>
      <div id="bid-reading">
        <div class="bid-context">
          <p id="bid-reference"></p>
          <button id="bid-market" type="button">Consulter le marché local →</button>
        </div>
        <div class="offer-search">
          <button type="button" id="search-price" aria-controls="price-guide">Quel prix respecte mes objectifs ?</button>
          <div id="price-guide" role="status"></div>
        </div>
        <details class="detail-panel" id="bid-details">
          <summary>Expliquer l’écart et comparer les deux valeurs de départ</summary>
          <p id="bid-cost"></p>
          <p id="bid-other"></p>
          <div id="bid-table"></div>
          <p class="caption" id="bid-explain"></p>
        </details>
        <details class="detail-panel" id="bid-brief">
          <summary>Préparer ma négociation</summary>
          <p>Relisez la note avant de la partager. Elle indique le prix, le budget de travaux et les repères disponibles. Les données du foyer et vos limites financières restent privées.</p>
          <label>Note copiable<textarea id="bid-note" rows="10" readonly></textarea></label>
          <div class="offer-actions">
            <button type="button" id="bid-copy">Copier le texte</button>
            <button type="button" id="bid-download">Télécharger le TXT</button>
          </div>
          <small id="bid-copy-status" role="status"></small>
        </details>
      </div>
      <details class="detail-panel" id="matrix">
        <summary>Croiser trois prix et trois loyers</summary>
        <label>Résultat affiché<select id="matrix-type">${Object.entries(labels).map(([k,label]) =>
          `<option value="${k}">${label}</option>`).join("")}</select></label>
        <div id="matrix-table"></div>
        <p class="caption">Chaque case recalcule le projet. ✓ indique une VAN positive ou nulle au taux cible. Les contraintes de budget et de loyer restent à vérifier. Les cases hors régime sont indisponibles.</p>
      </details>
      <div class="offer-actions"><button type="button" id="reset-bid">Revenir au projet</button>
        <button type="button" id="keep-bid" class="button-primary">Enregistrer une copie</button></div>
      <small id="bid-status" role="status"></small>
      <button type="button" id="compare-offer" aria-haspopup="dialog" hidden>Comparer cette copie au projet →</button>`;
    const price = $("bid-value"), rent = $("bid-rent"), slider = $("bid"), mode = $("bid-mode");
    const works = $("bid-works");
    const cache = new Map();
    let chosen;
    syncMarket = () => {
      if (chosen && LolaApp.state.result === base && host.contains(price)) LolaBid.renderMarket(base, chosen);
    };
    $("bid-market").onclick = () => {
      LolaApp.showPage("analysis", false, "risk");
      const box = $("local-check");
      box.open = true;
      box.querySelector("summary").focus({preventScroll: true});
      box.scrollIntoView({block: "start", behavior: "instant"});
    };
    $("bid-download").onclick = () => {
      if (chosen && LolaApp.state.result === base) LolaBid.download(LolaBid.memo(base, chosen));
    };
    $("bid-copy").onclick = async () => {
      if (!chosen || LolaApp.state.result !== base) return;
      const field = $("bid-note"), status = $("bid-copy-status");
      try {
        await navigator.clipboard.writeText(field.value);
        status.textContent = "Note copiée.";
      } catch {
        field.focus();
        field.select();
        status.textContent = "Texte sélectionné. Utilisez la commande Copier de votre appareil.";
      }
    };
    // La valeur explicite de l’offre survit aux changements d’onglet et d’impôt.
    // Un montant laissé identique suit sa référence si celle-ci est modifiée.
    if (trialDraft) {
      mode.value = trialDraft.mode;
      for (const [key, el] of [["price", price], ["rent", rent], ["works", works]]) {
        if (trialDraft[key] == null) continue;
        el.type = "text";
        el.inputMode = "decimal";
        el.dataset.grouped = "true";
        el.value = trialDraft[key];
      }
    }
    function remember() {
      const changed = (value, initial) =>
        decimal(value) !== "" && Number(decimal(value)) === initial ? null : value;
      trialDraft = { mode: mode.value, price: changed(price.value, p.price),
        rent: changed(rent.value, p.rent), works: changed(works.value, p.works) };
      $("bid-copy-status").textContent = "";
      $("price-guide").replaceChildren();
      $("compare-offer").hidden = true;
      $("bid-status").textContent = "";
    }
    const fixed = () => mode.value === "fixed";
    function trial(value, monthly, constant = fixed()) {
      const raw = decimal(works.value);
      if (!/^\d+(?:\.\d{0,2})?$/.test(raw)) throw Error("Indiquez les travaux initiaux en euros, même s’ils sont nuls.");
      const budget = Number(raw);
      const key = [value, monthly, constant, budget].join("/");
      if (!cache.has(key)) {
        if (cache.size >= 12) cache.delete(cache.keys().next().value);
        cache.set(key, offer(base, value, monthly, constant, budget));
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
    function compareModes() {
      if (!$("bid-details").open || !chosen) return;
      const other = $("bid-other");
      try {
        const alt = trial(chosen.inputs.price, chosen.inputs.rent, !fixed()).result;
        const delta = alt.gain - chosen.result.gain;
        other.textContent = (fixed() ? "Si la valeur suit le prix proposé" : "Si la valeur du projet est conservée") +
          ", l’enrichissement atteint " + signed(alt.gain) + " (" + signed(delta) +
          " par rapport à l’essai affiché). Même loyer et même budget de travaux.";
      } catch { other.textContent = "L’autre hypothèse de valeur est indisponible."; }
    }
    $("bid-details").ontoggle = compareModes;
    function refresh() {
      clearTimeout(pending);
      if (!host.contains(price)) return;
      const out = $("bid-result");
      out.removeAttribute("aria-busy");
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
        LolaBid.render(base, data, fixed());
        $("bid-reading").hidden = false;
        compareModes();
        $("keep-bid").disabled = false;
      } catch (e) {
        chosen = null;
        $("bid-reading").hidden = true;
        $("bid-basis").textContent = $("bid-summary").textContent = $("bid-note").value = "";
        out.textContent = e.message;
        $("keep-bid").disabled = true;
      }
    }
    function schedule() {
      clearTimeout(pending);
      remember();
      chosen = null;
      $("keep-bid").disabled = true;
      $("bid-note").value = "";
      $("bid-result").setAttribute("aria-busy", "true");
      pending = setTimeout(() => {
        refresh();
        matrix();
      }, 120);
    }
    price.oninput = rent.oninput = works.oninput = schedule;
    slider.oninput = () => {
      price.value = Math.max(1, Math.round(Number(slider.value))).toString();
      schedule();
    };
    mode.onchange = schedule;
    $("matrix-type").onchange = matrix;
    $("matrix").ontoggle = matrix;
    $("matrix-table").onclick = e => {
      const btn = e.target.closest("[data-price]");
      if (!btn) return;
      price.value = btn.dataset.price;
      rent.value = btn.dataset.rent;
      remember();
      refresh();
      price.focus();
    };
    $("reset-bid").onclick = () => {
      mode.value = "fixed";
      price.value = String(p.price);
      rent.value = String(p.rent);
      works.value = String(p.works);
      remember();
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
        const compare = $("compare-offer");
        compare.hidden = false;
        compare.onclick = () => LolaProjects.compareOffer(saved.id, compare);
      } catch (e) { $("bid-status").textContent = e.message; }
    };
    // Garder les bornes autour du prix demandé et la valeur du bien fixe,
    // en tenant compte du loyer et des travaux réellement testés.
    function suggest() {
      if (!chosen) return;
      const host = $("price-guide");
      host.replaceChildren();
      if (!p.initial_liquidity || !(p.salary || p.confirmedZeros?.includes("salary"))) {
        host.textContent = "Vérifiez d’abord les revenus et les liquidités dans Projet pour tester le budget et la réserve.";
        return;
      }
      try {
        const budget = chosen.inputs.works, monthly = chosen.inputs.rent;
        const terms = Finance.feasibleTerms({ ...p, works: budget, rent: monthly });
        const value = terms.price;
        const equity = terms.equity === null ? "Aucun apport compatible repéré au prix initial."
          : "Au prix initial, apport minimal repéré de " + money(terms.equity) + ".";
        const scope = document.createElement("p");
        const missing = LolaApp.reviewFields(chosen.inputs, chosen.result).filter(([key]) => key !== "salary");
        scope.textContent = (missing.length ? "Estimation provisoire. Vérifiez les montants à zéro dans Projet. " : "") +
          "Loyer testé " + money(monthly) + " HC, travaux " + money(budget) + ", apport prévu " + money(p.equity) +
          ", valeur initiale maintenue à " + money(a.market) + ".";
        host.append(scope);
        if (value > 0) {
          const candidate = offer(base, value, monthly, true, budget);
          const verdict = LolaScenarios.assess(candidate);
          const summary = document.createElement("p");
          const amount = document.createElement("strong");
          amount.textContent = money(value);
          summary.append(amount, " · prix le plus élevé repéré. " +
            (value < p.price ? "Baisse de " + money(p.price - value) + " à tester." : "Aucune hausse de prix à en déduire.") +
            " VAN " + signed(candidate.result.van) + ", pic mensuel " + money(candidate.result.worst_effort) + ".");
          // Le point suivant décrit une contrainte locale, jamais une preuve de maximum global.
          if (value + 1 <= p.price * 1.5) {
            const next = offer(base, value + 1, monthly, true, budget);
            const failure = next.objectives.checks.find(c => !c.passed);
            if (failure) summary.append(" À un euro de plus, l’objectif « " +
              failure.label.toLowerCase() + " » n’est plus respecté avant arrondi.");
          }
          if (verdict.notes.length) summary.append(" À vérifier · " + verdict.notes.join(" · ") + ".");
          const use = document.createElement("button");
          use.type = "button";
          use.id = "preview-price";
          use.textContent = "Tester ce prix à valeur fixe ↓";
          use.onclick = () => {
            mode.value = "fixed";
            price.value = String(value);
            rent.value = String(monthly);
            remember();
            refresh();
            matrix();
            price.focus({preventScroll: true});
            price.select();
            price.scrollIntoView({block: "center"});
          };
          host.append(summary, use);
        } else {
          host.append("Aucun prix compatible repéré dans la plage testée. Examinez les objectifs et la réserve.");
        }
        const detail = document.createElement("p");
        detail.textContent = equity + " Les deux recherches sont indépendantes.";
        const note = document.createElement("small");
        note.textContent = "Estimation sur 33 points affinés entre 50 et 150 % du prix, susceptible de manquer une plage étroite. Vérifiez la valeur de marché, le loyer, la durée et l’accord de la banque.";
        host.append(detail, note);
      } catch (error) {
        host.textContent = error.message;
      }
    }
    $("search-price").onclick = suggest;
    refresh();
    matrix();
  }

  // Calcul en centimes pour ôter la provision une seule fois. Aucun mouvement
  // de trésorerie supplémentaire, même quand le logement est inoccupé.
  function splitRent(total, included) {
    function cents(raw) {
      const v = decimal(raw);
      if (!/^\d+(?:\.\d{1,2})?$/.test(v) || !Number.isSafeInteger(Math.round(Number(v) * 100)))
        throw Error("Saisissez des montants positifs ou nuls, au centime près.");
      return Math.round(Number(v) * 100);
    }
    const amount = cents(total), fees = cents(included);
    if (amount <= fees) throw Error("Le loyer total doit dépasser les charges incluses.");
    return { net: (amount - fees) / 100, provision: fees / 100 };
  }

  // Recherche locale uniquement. Une correspondance de nom ambiguë demande
  // toujours un choix. Les codes sont ceux de l’INSEE, distincts des codes postaux.
  const normalize = value => String(value).normalize("NFD").replace(/[\u0300-\u036f]/g, "")
    .toLowerCase().replaceAll("œ", "oe").replace(/[^a-z0-9]/g, "");
  function rentIndex(data) {
    if (data?.fields?.[2] !== "euros_m2_cc" || data?.rows?.length !== 34900)
      throw Error("Format de la carte des loyers 2025 non reconnu.");
    const codes = new Map(), names = new Map(), districts = new Map();
    for (const row of data.rows) {
      const [city, code, value, expanded] = row;
      if (typeof city !== "string" || !/^[0-9A-B]{5}$/.test(code) || codes.has(code) ||
          !Number.isFinite(value) || value <= 0 || ![0, 1].includes(expanded))
        throw Error("Carte des loyers 2025 incomplète.");
      codes.set(code, row);
      const key = normalize(city);
      if (!names.has(key)) names.set(key, []);
      names.get(key).push(row);
      const district = key.match(/^(paris|lyon|marseille)(\d+)(?:er|e)arrondissement$/);
      if (district) {
        const [, town, num] = district;
        districts.set(town + num, row);
      }
    }
    return { codes, names, districts };
  }
  function rentMatches(index, value) {
    const key = normalize(value);
    if (!key) return [];
    if (index.codes.has(key.toUpperCase())) return [index.codes.get(key.toUpperCase())];
    const district = key.replace(/^(paris|marseille|lyon)0*(\d+)(?:eme|er|e)?(?:arrondissement)?$/, "$1$2");
    if (index.districts.has(district)) return [index.districts.get(district)];
    if (["paris", "lyon", "marseille"].includes(key))
      return [...index.districts].filter(([name]) => name.startsWith(key))
        .map(([, row]) => row).sort((a, b) => a[1].localeCompare(b[1]));
    return index.names.get(key) || [];
  }
  // Un fichier local de secours doit être celui livré avec LOLA. Le contrôle
  // tolère les fins de ligne Windows et le retour final d'un éditeur de texte.
  const digest2025 = "9844b9ef06339dbf20933266180682187649d4afa0a155f02fe8a52e5634a670";
  async function loadBackup(file) {
    if (file.size > 1500000) throw Error("Fichier trop volumineux. Sélectionnez uniquement loyers-2025.json.");
    if (!crypto.subtle) throw Error("Ouvrez le site complet en HTTPS pour vérifier le fichier.");
    const content = (await file.text()).replaceAll("\r\n", "\n").trim();
    const bytes = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(content));
    const digest = Array.from(new Uint8Array(bytes), b => b.toString(16).padStart(2,"0")).join("");
    if (digest !== digest2025) throw Error("Sélectionnez le fichier loyers-2025.json extrait du ZIP de LOLA.");
    return rentIndex(JSON.parse(content));
  }
  let rents;
  async function localIndex() {
    if (!rents) {
      if (location.protocol === "file:") throw Error("Fichier local");
      rents = fetch("./loyers-2025.json?v=12.0.0").then(r => {
        if (!r.ok) throw Error("Référentiel indisponible");
        return r.json();
      }).then(rentIndex).catch(error => {
        rents = null;
        throw error;
      });
    }
    return rents;
  }
  function bindNearby(box) {
    const type = $("nearby-type"), choices = $("nearby-choices"), out = $("nearby-values");
    let lastCity, lastType, sequence = 0;
    async function refresh(p) {
      const current = ++sequence;
      if (!box.open || !box.isConnected) return;
      if (lastType !== p.propertyType) {
        type.value = p.propertyType === "M" ? "M" : "A";
        lastType = p.propertyType;
      }
      const city = (p.city || "").trim();
      const changed = city !== lastCity;
      if (changed) {
        choices.replaceChildren();
        choices.hidden = true;
        lastCity = city;
      }
      out.textContent = "Recherche des repères…";
      if (!city) {
        out.textContent = "Indiquez la commune ou son code INSEE juste au-dessus.";
        return;
      }
      try {
        const index = await localIndex();
        if (current !== sequence || !box.isConnected) return;
        const matches = rentMatches(index, city);
        if (!matches.length) {
          out.textContent = "Commune introuvable. Essayez le nom sans adresse ou le code INSEE.";
          return;
        }
        if (matches.length > 1 && choices.hidden) {
          choices.add(new Option("Préciser la commune ou l’arrondissement", ""));
          for (const [town, code] of matches) choices.add(new Option(town + " · " + code, code));
          choices.hidden = false;
        }
        const row = matches.length === 1 ? matches[0] : matches.find(match => match[1] === choices.value);
        if (!row) {
          out.textContent = "Plusieurs secteurs correspondent. Sélectionnez-en un pour voir ses repères.";
          return;
        }
        const archive = await LolaMarket.load().catch(() => null);
        if (current !== sequence || !box.isConnected) return;
        const {title, lines, notes} = LolaMarket.nearby(row, type.value, p, archive);
        const heading = document.createElement("strong"), list = document.createElement("dl");
        heading.textContent = title;
        out.replaceChildren(heading);
        if (/^\d{5}$/.test(city)) notes.unshift("Vérifiez la commune. Le code INSEE et le code postal peuvent différer.");
        for (const [label, value] of lines) {
          const term = document.createElement("dt"), amount = document.createElement("dd");
          term.textContent = label;
          amount.textContent = value;
          list.append(term, amount);
        }
        if (lines.length) out.append(list);
        for (const note of notes) {
          const text = document.createElement("p");
          text.textContent = note;
          out.append(text);
        }
      } catch {
        if (current === sequence && box.isConnected)
          out.textContent = "Repères indisponibles. Vous pouvez poursuivre la saisie sans les données locales.";
      }
    }
    box.ontoggle = type.onchange = choices.onchange = () => refresh(LolaApp.state.inputs);
    return refresh;
  }

  function bindMarket(box, p) {
    const field = $("rent-city"), out = $("rent-local"), choices = $("rent-choices");
    const fallback = $("rent-fallback"), file = $("rent-file");
    let sequence = 0;
    field.value = p.city || "";
    const study = LolaMarket.bind(p);
    function show(row, unambiguous = true) {
      const match = unambiguous && !/^\d{5}$/.test(field.value.trim()) && normalize(p.city || "") === normalize(field.value);
      study.select(row, match);
    }
    async function lookup() {
      const request = ++sequence;
      study.clear();
      const input = field.value.trim();
      choices.replaceChildren();
      choices.hidden = true;
      if (!normalize(input)) {
        out.textContent = "Indiquez une commune ou un code INSEE.";
        return;
      }
      try {
        const index = await localIndex();
        if (request !== sequence || !field.isConnected) return;
        fallback.hidden = true;
        const matches = rentMatches(index, input);
        if (matches.length === 1) return show(matches[0]);
        if (matches.length > 1) {
          out.textContent = "Choisissez la commune ou l’arrondissement pour afficher son loyer.";
          choices.add(new Option("Choisir parmi " + matches.length + " résultats", ""));
          for (const [town, code] of matches) choices.add(new Option(town + " · " + code, code));
          choices.hidden = false;
          choices.onchange = () => {
            const row = index.codes.get(choices.value);
            if (row) show(row, false);
            else { study.clear(); out.textContent = "Choisissez une commune ou un arrondissement."; }
          };
          return;
        }
        out.textContent = "Aucune correspondance exacte. Essayez le code INSEE ou le nom de la commune sans adresse.";
      } catch {
        if (request !== sequence || !field.isConnected) return;
        out.textContent = "Référence locale indisponible. Vos calculs restent utilisables.";
        fallback.hidden = false;
      }
    }
    file.onchange = async () => {
      const selected = file.files[0];
      if (!selected) return;
      file.disabled = true;
      try {
        rents = Promise.resolve(await loadBackup(selected));
        fallback.hidden = true;
        field.focus();
        lookup();
      } catch (error) {
        out.textContent = error.message;
      } finally {
        file.value = "";
        file.disabled = false;
      }
    };
    $("retry-rent").onclick = lookup;
    box.ontoggle = () => { if (box.open) lookup(); };
    field.oninput = lookup;
    if (box.open) lookup();
  }

  function market(base) {
    const {money, number, percent} = format();
    const p = base.inputs;
    const box = $("local-check");
    const host = $("market-data");
    const hasReference = Number.isFinite(p.referenceSqm) && p.referenceSqm > 0;
    host.innerHTML = `<h3>Prix et loyer du projet</h3>
      <p>${p.surface ? number(p.price / p.surface) + " €/m² à l’achat · " + number(p.rent / p.surface) +
        " €/m² par mois hors charges." : "Indiquez la surface dans Acquisition pour calculer les montants au m²."}</p>
      ${hasReference && p.surface ? "<p>Écart à votre référence manuelle de " + money(p.referenceSqm) + "/m² · " +
        percent(100 * (p.price / p.surface / p.referenceSqm - 1)) + ".</p>" : ""}
      ${LolaMarket.markup}
      <div id="rent-fallback" hidden>
        <p>Sur le site, placez <code>loyers-2025.json</code> à côté de <code>index.html</code>, puis réessayez. Si vous avez ouvert la page depuis votre ordinateur, chargez directement ce fichier pour la session.</p>
        <label>Fichier de loyers de LOLA<input id="rent-file" type="file" accept=".json,application/json"></label>
        <button type="button" id="retry-rent">Réessayer</button>
      </div>
      <p class="caption">Estimations ANIL, à partir des données du Groupe SeLoger et de leboncoin.
        Ce repère ne fixe ni le loyer hors charges ni le plafond légal.</p>
      <details class="dvf-method">
        <summary>Fiabilité et sources des loyers</summary>
        <p>Une zone élargie regroupe plusieurs communes. Le R² ajusté décrit la part des variations expliquée par le modèle. L’ANIL invite à la prudence sous 0,5, avec moins de 30 observations dans la commune ou un intervalle de prédiction très large. Les nombres publiés correspondent aux observations du modèle, sans garantir autant de logements distincts.</p>
        <a href="./loyers-2025.json" download="loyers-2025.json">Télécharger les loyers 2025 · appartements</a> ·
        <a href="https://www.data.gouv.fr/datasets/carte-des-loyers-indicateurs-de-loyers-dannonce-par-commune-en-2025/" target="_blank" rel="noopener noreferrer">Méthode et données</a> ·
        <a href="https://www.service-public.gouv.fr/particuliers/vosdroits/F1314" target="_blank" rel="noopener noreferrer">Encadrement des loyers</a></details>
      <p class="caption">Consultez les risques de la parcelle sur
        <a href="https://www.georisques.gouv.fr/" target="_blank" rel="noopener noreferrer">Géorisques</a></p>`;
    const setup = $("rent-setup");
    const needsRent = !Number.isFinite(p.rentProvision);
    setup.hidden = !needsRent && p.surface > 0;
    setup.textContent = needsRent ? "Renseigner le loyer de l’annonce →" : "Renseigner la surface →";
    setup.onclick = () => {
      LolaApp.showPage("project", false);
      const target = needsRent ? $("rent-all") : $("project-surface");
      target.closest("details").open = true;
      target.focus({ preventScroll: true });
      target.scrollIntoView({ block: "center", behavior: "instant" });
      target.select();
    };
    bindMarket(box, p);
  }
  window.LolaTools = Object.freeze({ negotiation, resetOffer, refreshBidMarket, offer, market, bindNearby, splitRent, rentIndex, rentMatches });
})();
