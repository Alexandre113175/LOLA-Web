/* LOLA V10.0.0 · Consolidation de biens détenus, sans nouvelle convention fiscale. */
"use strict";
window.LolaPortfolio = (() => {
  const sum = Finance.sum;
  const total = (items, get) => sum(items.map(get));
  const safe = value => Number.isFinite(value) && Number.isSafeInteger(Math.round(value * 100));
  const dateIndex = () => {
    const parts = new Intl.DateTimeFormat("fr-FR", {
      year: "numeric", month: "numeric", timeZone: "Europe/Paris"
    }).formatToParts(new Date());
    const get = type => Number(parts.find(p => p.type === type).value);
    return get("year") * 12 + get("month") - 1;
  };

  // Les séries de valeur sont indexées à partir de la fin du premier mois.
  // Le tableau de dette commence à l'acquisition, avant toute échéance.
  function combine(entries, budget = null) {
    if (!entries.length) throw Error("Cochez au moins un bien détenu.");
    if (budget && (![budget.cash, budget.floor, budget.monthly].every(safe) ||
        budget.cash < 0 || budget.floor < 0))
      throw Error("Vérifiez les trois montants du foyer. Seul le solde mensuel peut être négatif.");
    const seen = new Set();
    const assets = entries.map(({ id, name, age, inputs }) => {
      if (!id || seen.has(id)) throw Error("Chaque simulation doit figurer une seule fois.");
      seen.add(id);
      if (!(inputs?.price > 0)) throw Error(name + " · prix manquant.");
      if (!Number.isInteger(age) || age < 0 || age >= inputs.horizon * 12)
        throw Error(name + " · indiquez les mois écoulés depuis l’achat, de 0 à " +
          (inputs.horizon * 12 - 1) + ". Si la durée est dépassée, actualisez la simulation.");
      // Conserver les frais du meublé, y compris quand la copie était après impôt.
      const r = Finance.projection({ ...inputs, afterTax: false }, { limit: inputs.horizon });
      const value = age ? r.value_series[age - 1] : r.market;
      const debt = r.balance[age];
      return { id, name, age, r, value, debt, left: inputs.horizon * 12 - age };
    });
    const months = Math.min(...assets.map(a => a.left));
    const windowSize = Math.min(12, months);
    const value = total(assets, a => a.value), debt = total(assets, a => a.debt);
    const flows = Array(months).fill(0);
    for (const a of assets) {
      for (let i = 0; i < months; i++) flows[i] += a.r.cf[a.age + i];
      a.share = value > 0 ? 100 * a.value / value : null;
      a.average = Finance.mean(a.r.cf.slice(a.age, a.age + windowSize));
      a.future = a.r.value_series[a.age + months - 1];
      a.remaining = a.r.balance[a.age + months];
    }
    const future = total(assets, a => a.future), remaining = total(assets, a => a.remaining);
    const average = Finance.mean(flows.slice(0, windowSize));
    const annual = [];
    for (let i = 0; i < months; i += 12) {
      const series = flows.slice(i, i + 12);
      annual.push({ start: i + 1, end: i + series.length, flow: sum(series), low: Math.min(...series) });
    }
    const peak = Math.max(0, -Math.min(...flows));
    const peakMonth = peak ? flows.indexOf(-peak) + 1 : null;
    const reserve = Finance.personalReserve(flows, budget?.monthly ?? 0);
    const margin = budget ? budget.cash - budget.floor - reserve : null;
    let breach = null;
    if (budget) {
      let balance = budget.cash - budget.floor;
      if (balance < -1e-8) breach = 0;
      for (let i = 0; i < months && breach === null; i++) {
        balance += flows[i] + budget.monthly;
        if (balance < -1e-8) breach = i + 1;
      }
    }
    const cumulative = sum(flows);
    if (![value, debt, value - debt, future, remaining, future - remaining, average, reserve,
      cumulative, margin ?? 0, ...flows, ...annual.map(x => x.flow)].every(safe))
      throw Error("Montants hors limites. Vérifiez les données de chaque bien.");
    return { assets, months, windowSize, value, debt, future, remaining, flows, annual,
      average, peak, peakMonth, reserve, margin, breach, cumulative };
  }

  const $ = id => document.getElementById(id);
  const escape = s => String(s).replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;");
  function summary(data) {
    const { money, signed, percent, duration } = LolaApp.format;
    const { assets, value, debt, windowSize, months, average, peak, peakMonth, reserve,
      margin, breach, future, remaining, annual, cumulative } = data;
    const count = assets.length === 1 ? "1 bien" : assets.length + " biens";
    const largest = assets.reduce((x, y) => x.value >= y.value ? x : y);
    const allocation = assets.length === 1 ? "Un seul bien sélectionné." :
      value <= 0 ? "Répartition indisponible avec une valeur totale nulle." :
      assets.every(a => a.value === largest.value) ? "Chaque bien représente " + percent(largest.share) + " de la valeur brute." :
      escape(largest.name) + " représente " + percent(largest.share) + " de la valeur brute.";
    const period = windowSize === 1 ? "1 mois" : windowSize + " mois";
    const notes = [];
    const similar = new Set();
    const lines = assets.map(a => {
      const p = a.r.inputs;
      const key = JSON.stringify([p.city, p.price, p.surface]);
      if (similar.has(key)) notes.push("Ville, surface et prix identiques pour plusieurs lignes. Vérifiez qu’il s’agit bien de logements distincts.");
      similar.add(key);
      const review = LolaApp.reviewFields(p, a.r).filter(([key]) => key !== "salary");
      if (review.length) notes.push(a.name + " · à confirmer à zéro ou compléter dans le projet pour " +
        review.map(([, label]) => label.toLowerCase()).join(", ") + ".");
      return '<tr><th scope="row">' + escape(a.name) + '<small>' +
        (a.share === null ? "Part indisponible" : percent(a.share) + " du total") + '</small></th><td>' +
        money(a.value) + '<small>Dette ' + money(a.debt) + '</small></td><td>' + signed(a.average) + '</td></tr>';
    }).join("");
    const alert = breach === null ? "Plancher respecté sur la période." :
      breach === 0 ? "Réserve déjà sous le plancher au départ." : "Premier passage sous le plancher au mois " + breach + ".";
    return `
      <h3 id="hold-result-title" tabindex="-1">${count} · avant fiscalité</h3>
      <div class="hold-totals">
        <div>Valeur nette estimée<strong>${money(value - debt)}</strong></div>
        <div>Flux moyen / mois<strong>${signed(average)}</strong>sur les ${period} à venir</div>
      </div>
      <p>Valeur brute ${money(value)} · Dette ${money(debt)}. ${allocation}</p>
      <p>Sur ${duration(months)}, ${peak ? "le plus grand déficit immobilier atteint <strong>" + money(peak) +
        "</strong> au mois " + peakMonth : "aucun mois ne présente de déficit immobilier"}.</p>
      <div class="hold-reserve">${margin === null ?
        "Trésorerie nécessaire sans apport mensuel du foyer · <strong>" + money(reserve) +
        "</strong>. Ajoutez le budget commun pour tester vos liquidités." :
        "<strong>" + alert + "</strong> " + (breach === null ? "Marge minimale " : "Manque maximal ") +
        money(Math.abs(margin)) + ". Besoin de départ en plus du plancher · " + money(reserve) + "."}</div>
      ${notes.length ? '<details open><summary>Résultat provisoire · vérifications</summary><ul>' +
        [...new Set(notes)].map(s => "<li>" + escape(s) + "</li>").join("") + "</ul></details>" : ""}
      <details><summary>Répartition par bien et durée commune</summary>
        <p>Valeurs et emprunts estimés à ce jour. Flux mensuels moyens sur ${period}.</p>
        <div class="hold-table" tabindex="0" role="region" aria-label="Répartition par bien">
          <table><thead><tr><th>Bien</th><th>Valeur brute</th><th>Flux / mois</th></tr></thead>
          <tbody>${lines}</tbody><tfoot><tr><th>Total</th><td>${money(value)}<small>Dette ${money(debt)}</small></td>
          <td>${signed(average)}</td></tr></tfoot></table>
        </div>
        <p>La projection s’arrête à la première fin de détention prévue, pour ${assets.filter(a => a.left === months)
          .map(a => escape(a.name)).join(", ")}. Aucun bien sélectionné n’est vendu dans ce calcul.</p>
      </details>
      <details><summary>Trésorerie et patrimoine à ${duration(months)}</summary>
        <p>Flux cumulés ${signed(cumulative)}. Valeur nette à terme <strong>${money(future - remaining)}</strong>
        pour ${money(future)} de biens et ${money(remaining)} de dette.</p>
        <div class="hold-table" tabindex="0" role="region" aria-label="Flux immobiliers avant impôt">
          <table><thead><tr><th>Mois</th><th>Flux cumulé<br>de la période</th><th>Mois le<br>plus bas</th></tr></thead>
          <tbody>${annual.map(x => '<tr><th scope="row">' + x.start + (x.start === x.end ? "" : " à " + x.end) +
            '</th><td>' + signed(x.flow) + '</td><td>' + signed(x.low) + '</td></tr>').join("")}</tbody></table>
        </div>
      </details>
      <details><summary>Méthode et limites</summary>
        <p>Les valeurs suivent la revalorisation saisie depuis l’achat. Vérifiez-les avec vos estimations et relevés bancaires.
        La valeur nette déduit la dette, hors frais et impôts de cession. Les apports passés sont déjà versés.</p>
        <p>Chaque mois, LOLA additionne les loyers diminués des charges, travaux et échéances. Les excédents restent disponibles
        sans rendement. La réserve nécessaire couvre le déficit cumulé maximal, avec le solde du foyer une seule fois si renseigné.
        Le calcul ne vérifie pas les dates de paiement à l’intérieur du mois.</p>
        <p>Pas de TRI ni d’impôt consolidé. Les seuils fiscaux, charges partagées et reports nécessitent une étude commune.
        Vérifiez les éventuels doublons de CFE et de frais comptables du meublé, conservés par bien.</p>
      </details>`;
  }

  // Mémorisation facultative des références seulement, jamais du budget du foyer.
  function open(snapshot, back) {
    const store = window.LolaStorage, host = $("holdings"), library = $("library");
    const items = store.listProjects();
    const remembered = store.loadPreferences().holdings;
    const saved = Array.isArray(remembered) ? remembered : [];
    const month = dateIndex();
    const rows = items.map(item => {
      const prior = saved.find(p => p?.id === item.id && p.updated === item.updatedAt &&
        Number.isSafeInteger(p.start) && p.start <= month && month - p.start < 1200);
      return { ...item, age: prior ? month - prior.start : null };
    });
    const missed = saved.length - rows.filter(r => r.age !== null).length;
    host.innerHTML = `
      <button type="button" id="hold-back">← Retour</button>
      <p id="hold-intro" class="hold-reserve"><strong>Avant fiscalité</strong> pour tous les biens. Sélectionnez les logements détenus, sans leurs variantes.</p>
      ${missed > 0 ? '<p class="library-warning">' + missed + ' sélection(s) modifiée(s) ou indisponible(s). Vérifiez la liste avant de poursuivre.</p>' : ""}
      <form id="hold-form" autocomplete="off">
        <details id="hold-choices" open>
          <summary>Biens détenus <span id="hold-count"></span></summary>
          <p>Mois écoulés depuis chaque achat · 0 si vous venez d’acheter.</p>
          <div id="hold-list">${rows.map((a, i) => `
            <div class="hold-row">
              <label><input type="checkbox" id="held-${i}" ${a.age === null ? "" : "checked"}>${escape(a.name)}</label>
              <label ${a.age === null ? "hidden" : ""}>Mois écoulés
                <input inputmode="numeric" id="age-${i}" value="${a.age ?? ""}" aria-label="Mois écoulés pour le bien ${i+1}">
              </label>
            </div>`).join("")}</div>
          <label class="hold-confirm"><input type="checkbox" id="hold-confirm">Je confirme qu’il s’agit de biens distincts, détenus en totalité.</label>
        </details>
        <details id="hold-house">
          <summary>Budget commun du foyer · facultatif</summary>
          <p>Indiquez une seule fois les liquidités après achats, votre minimum à préserver et le solde mensuel après impôt et dépenses personnelles.
          Excluez les loyers, charges et crédits des biens cochés. Ces montants restent temporaires.</p>
          <div class="hold-budget">
            <label>Liquidités (€)<input id="hold-cash" inputmode="decimal"></label>
            <label>Plancher (€)<input id="hold-floor" inputmode="decimal"></label>
            <label>Solde / mois (€)<input id="hold-monthly" type="text"></label>
          </div>
        </details>
        <p id="hold-error" role="alert" tabindex="-1"></p>
        <div class="hold-actions">
          <button class="button-primary" id="hold-run">Évaluer le portefeuille</button>
          <button type="button" id="hold-clear" ${saved.length ? "" : "hidden"}>Oublier la sélection</button>
        </div>
      </form>
      <div id="hold-result" hidden></div>
      <button type="button" id="hold-save" hidden>Mémoriser les biens et leur ancienneté</button>
      <p role="status" id="hold-status"></p>`;
    const form = $("hold-form"), choices = $("hold-choices"), house = $("hold-house");
    const result = $("hold-result"), save = $("hold-save"), forget = $("hold-clear");
    const message = $("hold-status"), error = $("hold-error");
    form.before(result, save, message);
    const selected = () => rows.filter((a, i) => $("held-" + i).checked);
    function invalidate() {
      $("hold-intro").hidden = false;
      result.hidden = save.hidden = true;
      result.replaceChildren();
      save.onclick = null;
      error.textContent = message.textContent = "";
      $("hold-count").textContent = "· " + selected().length + " / " + rows.length;
    }
    function fail(e) {
      error.textContent = e.message;
      error.focus();
    }
    function persist(data) {
      if (!store.savePreferences({ holdings: data })) {
        fail(Error("Stockage local indisponible. La sélection n’a pas été modifiée sur cet appareil."));
        return false;
      }
      forget.hidden = !data.length;
      return true;
    }
    $("hold-back").onclick = back;
    form.oninput = e => {
      const top = e.target.getBoundingClientRect().top;
      if (e.target.id.startsWith("held-")) {
        $("age-" + e.target.id.slice(5)).parentElement.hidden = !e.target.checked;
        $("hold-confirm").checked = false;
      }
      invalidate();
      library.scrollTop += e.target.getBoundingClientRect().top - top;
    };
    forget.onclick = () => {
      if (!persist([])) return;
      invalidate();
      message.textContent = "Sélection locale oubliée. Les simulations et les cases à l’écran restent intactes.";
      $("hold-run").focus();
    };
    form.onsubmit = event => {
      event.preventDefault();
      invalidate();
      try {
        const entries = rows.flatMap((a, i) => {
          if (!$("held-" + i).checked) return [];
          const raw = $("age-" + i).value.trim();
          const age = /^\d+$/.test(raw) ? Number(raw) : NaN;
          return [{ ...a, age, inputs: snapshot(a.id).inputs }];
        });
        if (!entries.length || !$("hold-confirm").checked) {
          choices.open = true;
          throw Error("Choisissez au moins un bien et confirmez que chaque ligne désigne un logement distinct.");
        }
        const raw = ["cash", "floor", "monthly"].map(k => $("hold-" + k).value.trim().replace(",", "."));
        let budget = null;
        if (raw.some(Boolean)) {
          house.open = true;
          if (raw.some(s => !/^[+-]?(?:\d+|\d{1,3}(?:[ \u00a0\u202f]\d{3})+)(?:\.\d{1,2})?$/.test(s)))
            throw Error("Complétez les trois montants du foyer, en euros, ou laissez les trois champs vides.");
          const [cash, floor, monthly] = raw.map(s => Number(s.replace(/\s/g, "")));
          budget = { cash, floor, monthly };
        }
        const data = combine(entries, budget);
        result.innerHTML = summary(data);
        $("hold-intro").hidden = true;
        choices.open = house.open = result.hidden = save.hidden = false;
        $("hold-result-title").focus({ preventScroll: true });
        library.scrollTop = 0;
        save.onclick = () => {
          if (persist(entries.map(a => ({ id: a.id, updated: a.updatedAt, start: month - a.age }))))
            message.textContent = "Sélection enregistrée sur cet appareil. Les mois écoulés avanceront chaque mois. Le budget reste privé et temporaire.";
        };
      } catch (e) {
        choices.open = true;
        fail(e);
      }
    };
    invalidate();
    $("library-main").hidden = true;
    host.hidden = false;
    $("library-title").textContent = "Portefeuille";
    library.scrollTop = 0;
    $("hold-back").focus({ preventScroll: true });
  }

  function close() {
    $("holdings").hidden = true;
    $("holdings").replaceChildren();
    $("library-main").hidden = false;
  }
  return Object.freeze({ combine, open, close });
})();
