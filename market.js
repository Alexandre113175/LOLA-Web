/* LOLA V13.0.0 · Ventes et loyers. Aucune adresse envoyée ou conservée.
   DVF géolocalisées, livraison du 20/10/2026 sur data.gouv.fr.
   Le fichier préagrégé et l’import appliquent les mêmes exclusions. */
(() => {
  "use strict";
  const $ = id => document.getElementById(id);
  const bins = [1, 25, 35, 50, 65, 80, 100, 130, 160, 201];
  const band = area => bins.findIndex((min, i) => area >= min && area < bins[i + 1]);
  const names = { A: "Appartement", M: "Maison" };
  // Convention de publication de LOLA, pas un seuil statistique de fiabilité.
  const minimum = 10;
  const limits = i => bins[i] + " à moins de " + bins[i + 1] + " m²";
  const segment = (code, type, surface) => code + type + band(surface);
  const fields = ["id_mutation", "date_mutation", "nature_mutation", "valeur_fonciere",
    "code_commune", "nombre_lots", "type_local", "surface_reelle_bati"];

  function distribution(values) {
    if (values.length < minimum) return null;
    const sorted = [...values].sort((a, b) => a - b);
    const quantile = p => {
      const at = (sorted.length - 1) * p, lo = Math.floor(at);
      return sorted[lo] + (at - lo) * (sorted[Math.ceil(at)] - sorted[lo]);
    };
    return [values.length, quantile(0.25), quantile(0.5), quantile(0.75)];
  }

  // Schéma officiel normalisé UTF-8. On refuse un enregistrement incomplet
  // plutôt que de perdre une ligne susceptible de faire partie d'une vente groupée.
  function columns(line) {
    if (!line.includes('"')) return line.split(",");
    const values = [];
    let quoted = false, end = false, cell = "";
    for (let i = 0; i < line.length; i++) {
      const c = line[i];
      if (quoted && c === '"' && line[i + 1] === '"') { cell += '"'; i++; }
      else if (quoted && c === '"') { quoted = false; end = true; }
      else if (!quoted && c === ",") { values.push(cell); cell = ""; end = false; }
      else if (!quoted && c === '"' && !cell && !end) quoted = true;
      else if (end || (!quoted && c === '"')) throw Error("Guillemets CSV invalides.");
      else cell += c;
    }
    if (quoted) throw Error("Ligne CSV incomplète ou multiligne.");
    return [...values, cell];
  }

  function collector(code, type, surface) {
    const group = band(surface);
    if (group < 0 || !names[type] || !/^[0-9A-B]{5}$/.test(code))
      throw Error("Vérifiez la commune, la nature du bien et la surface.");
    let length, index, year, rows = 0;
    // Une livraison annuelle seulement. Compter AVANT de filtrer la commune,
    // la surface ou le type pour exclure aussi la dépendance sur une autre ligne.
    const seen = new Uint8Array(3000000);
    const candidates = new Map();
    function add(raw) {
      const line = raw.replace(/\r$/, "");
      if (!line) return;
      const cells = columns(line);
      if (!index) {
        const header = cells.map(k => k.trim());
        index = fields.map(f => header.indexOf(f));
        if (index.includes(-1) || new Set(header).size !== header.length)
          throw Error("Choisissez un CSV annuel DVF géolocalisé, avec identifiant de mutation. Le TXT brut n’est pas compatible.");
        length = header.length;
        return;
      }
      if (++rows > 6000000 || cells.length !== length) throw Error("Nombre ou format des lignes incompatible.");
      const id = cells[index[0]], date = cells[index[1]];
      if (!/^20\d{2}-[1-9]\d{0,6}$/.test(id) || date.slice(0, 4) !== id.slice(0, 4) ||
          !/^20\d{2}-\d\d-\d\d$/.test(date) || !Number.isFinite(Date.parse(date)) ||
          new Date(date).toISOString().slice(0, 10) !== date || date > new Date().toISOString().slice(0, 10))
        throw Error("Identifiant ou date de mutation non valide.");
      if (!year) year = date.slice(0, 4);
      if (!date.startsWith(year)) throw Error("Importez un seul millésime à la fois.");
      const num = Number(id.slice(5));
      if (num >= seen.length) throw Error("Identifiant hors du format annuel pris en charge.");
      if (seen[num]) { seen[num] = 2; return; }
      seen[num] = 1;
      if (cells[index[4]] !== code || cells[index[2]] !== "Vente" ||
          cells[index[6]] !== names[type] || !/^[01]$/.test(cells[index[5]])) return;
      const v = cells[index[3]], s = cells[index[7]];
      if (!/^\d+(\.\d+)?$/.test(v) || !/^\d+(\.\d+)?$/.test(s) ||
          !(+v > 0 && Number.isFinite(+v)) || band(+s) !== group) return;
      candidates.set(num, { price: +v / +s, date });
    }
    function finish() {
      if (!rows) throw Error("Le fichier ne contient aucune mutation.");
      const values = [];
      let start, end;
      for (const [id, item] of candidates) {
        if (seen[id] !== 1) continue;
        values.push(item.price);
        if (!start || start > item.date) start = item.date;
        if (!end || end < item.date) end = item.date;
      }
      return { stats: distribution(values), count: values.length, rows, year, start, end };
    }
    return { add, finish };
  }

  // Lecture par blocs, y compris du fichier national compressé, sans copie complète en mémoire.
  async function readFile(file, filter, progress, active) {
    if (file.size > 1200000000) throw Error("Fichier trop volumineux. Utilisez un seul millésime annuel.");
    const parser = collector(...filter);
    let stream = file.stream();
    if (/\.gz$/i.test(file.name)) {
      if (!window.DecompressionStream) throw Error("Décompressez le fichier .gz puis sélectionnez le CSV.");
      stream = stream.pipeThrough(new DecompressionStream("gzip"));
    }
    const reader = stream.getReader(), decoder = new TextDecoder("utf-8", { fatal: true });
    let text = "", bytes = 0, lines = 0, last = performance.now();
    try {
      while (active()) {
        const { value, done } = await reader.read();
        if (done) {
          text += decoder.decode();
          if (text) parser.add(text);
          return parser.finish();
        }
        bytes += value.length;
        if (bytes > 1200000000) throw Error("Limite de lecture de 1,2 Go dépassée.");
        text += decoder.decode(value, { stream: true });
        const rows = text.split("\n");
        text = rows.pop();
        if (text.length > 16384) throw Error("Format CSV non reconnu.");
        for (const row of rows) parser.add(row);
        lines += rows.length;
        if (performance.now() - last >= 65) {
          progress(lines);
          await new Promise(resolve => setTimeout(resolve, 0));
          last = performance.now();
        }
      }
    } finally {
      await reader.cancel().catch(() => {});
    }
  }

  // Référence de consultation uniquement. Ne jamais transférer une recherche
  // étrangère au projet, une commune ambiguë ou un import local non vérifié.
  const references = new WeakMap();
  const reference = inputs => references.get(inputs) || null;
  let dataset;
  async function load() {
    if (location.protocol === "file:") throw Error("Fichier local");
    if (!dataset) dataset = fetch("./marche-2025.json?v=13.0.0").then(response => {
      if (!response.ok) throw Error("Fichier absent");
      return response.json();
    }).then(data => {
      if (data.year !== 2025 || String(data.bins) !== String(bins) || !data.sales || !data.rents)
        throw Error("Données non reconnues");
      return data;
    }).catch(error => { dataset = null; throw error; });
    return dataset;
  }

  // La saisie et l'étude DVF partagent les mêmes contrôles et les mêmes données.
  function validSales(stats) {
    return Array.isArray(stats) && stats.length === 4 && stats.every(Number.isFinite) &&
      Number.isInteger(stats[0]) && stats[0] >= minimum && 0 < stats[1] &&
      stats[1] <= stats[2] && stats[2] <= stats[3];
  }
  function validRent(data) {
    return Array.isArray(data) && data.length === 7 && data.every(Number.isFinite) &&
      data[0] > 0 && data[2] <= data[0] && data[0] <= data[3] && data[4] >= 0;
  }

  // Consultation en place, sans modifier la commune, le loyer ni la référence de négociation.
  function nearby(row, type, p, archive) {
    const [city, code, fallback, zone] = row;
    const { number } = LolaApp.format;
    const group = band(p.surface);
    const sales = archive?.sales[segment(code, type, p.surface)];
    const house = type === "M", size = house ? 92 : 52;
    const data = archive?.rents[code]?.[house ? 1 : 0];
    const valid = validRent(data);
    const rent = valid ? data[0] : house ? null : fallback;
    const expanded = valid ? data[1] : zone;
    const lines = [], notes = [];
    if (group < 0) {
      notes.push(p.surface ? "Surface hors des tranches DVF étudiées." : "Indiquez la surface pour voir les prix de vente.");
    } else if (validSales(sales)) {
      lines.push(["Vente médiane · " + number(sales[0]) + " ventes", number(sales[2]) + " €/m²"]);
      if (p.price > 0) lines.push(["Votre prix d’achat", number(p.price / p.surface) + " €/m²"]);
      notes.push("DVF 2025 · " + limits(group) + ". L’état du bien et le quartier peuvent expliquer un écart.");
    } else {
      notes.push(archive ? "Moins de dix ventes retenues ou secteur non couvert." : "Données DVF indisponibles.");
    }
    if (rent) {
      lines.push(["Loyer mensuel charges comprises", number(rent) + " €/m²"]);
      notes.push("ANIL 2025 · " + (house ? "maison vide" : "appartement vide") + " de " + size +
        " m²" + (expanded ? ", zone élargie" : "") + ". Ce loyer d’annonce ne fixe pas le loyer hors charges.");
      if (LolaEntry.read(p).lease === "furnished")
        notes.push("Projet meublé · le repère de location vide n’est pas directement comparable.");
      if (!valid || data[4] < 30 || data[6]) notes.push("Fiabilité du repère de loyer à vérifier.");
    } else notes.push("Loyer de référence indisponible pour les maisons.");
    return { title: city + " · INSEE " + code, lines, notes };
  }

  const markup = `
    <div class="market-fields">
      <label>Commune ou code INSEE<input type="text" id="rent-city" autocomplete="off"
        placeholder="Bordeaux, Paris 11e…" aria-describedby="rent-hint"></label>
      <label>Bien étudié<select id="market-type"><option value="A">Appartement</option><option value="M">Maison</option></select></label>
    </div>
    <small id="rent-hint">Choisissez une commune ou un arrondissement. Évitez les codes postaux. Ces filtres ne modifient pas le projet.</small>
    <select id="rent-choices" hidden aria-label="Choisir la commune ou l’arrondissement"></select>
    <section id="dvf-panel" hidden>
      <h3>Prix de vente observés</h3>
      <div id="dvf-results" role="status"></div>
      <details class="dvf-method">
        <summary>Comment ces ventes sont-elles retenues ?</summary>
        <p>DVF géolocalisées · DGFiP et data.gouv.fr, diffusion du 20 octobre 2026. Ventes de 2025 dans la commune ou l’arrondissement, de même type et tranche de surface. Une seule ligne par mutation, zéro ou un lot. Les ventes groupées identifiables sont exclues avant le filtrage.</p>
        <p>La médiane partage les prix au m² en deux. Les quartiles délimitent la moitié centrale. Chaque vente compte une fois. LOLA masque les groupes de moins de dix ventes par prudence. Ce choix interne ne garantit pas la représentativité des autres groupes.</p>
        <p>La surface bâtie fiscale peut différer de la surface habitable. Le quartier, l’état, le terrain, les annexes et les frais d’agence peuvent expliquer l’écart. Vérifiez les ventes une par une dans <a href="https://explore.data.gouv.fr/fr/immobilier" target="_blank" rel="noopener noreferrer">l’explorateur de l’État</a>. Ces données ne couvrent pas l’Alsace, la Moselle et Mayotte.</p>
        <a href="https://www.data.gouv.fr/datasets/demandes-de-valeurs-foncieres-geolocalisees" target="_blank" rel="noopener noreferrer">Données, schéma et millésimes</a>
      </details>
      <details class="dvf-method" id="dvf-import">
        <summary>Examiner un autre fichier DVF</summary>
        <p>Choisissez le <a href="https://www.data.gouv.fr/datasets/demandes-de-valeurs-foncieres-geolocalisees" target="_blank" rel="noopener noreferrer">CSV annuel géolocalisé de l’État</a>, brut ou compressé en .gz. Utilisez un seul millésime complet, sans préfiltrer les lignes de mutation. Le TXT initial de la DGFiP ne contient pas cet identifiant.</p>
        <p>Lecture locale, sans envoi ni sauvegarde. La source et l’exhaustivité de votre fichier ne sont pas certifiées. Le fichier national est volumineux. Privilégiez un ordinateur.</p>
        <label>Fichier annuel · CSV ou CSV.GZ<input type="file" id="dvf-file" accept=".gz,.csv"></label>
        <button type="button" id="dvf-reset" hidden>Revenir aux données intégrées</button>
        <p id="dvf-status" role="status"></p>
      </details>
    </section>
    <h3>Loyer d’annonce · ANIL 2025</h3>
    <div id="rent-local" role="status"></div>
    <button id="rent-setup" type="button" hidden></button>`;

  function bind(p) {
    const panel = $("dvf-panel"), out = $("dvf-results"), rent = $("rent-local");
    const file = $("dvf-file"), reset = $("dvf-reset"), status = $("dvf-status"), type = $("market-type");
    const { number, percent } = LolaApp.format;
    type.value = p.propertyType === "M" ? "M" : "A";
    let selected, version = 0, imported, archive, exact;
    function clear() {
      version++;
      references.delete(p);
      imported = selected = null;
      panel.hidden = true;
      status.textContent = "";
      out.replaceChildren();
      file.disabled = reset.hidden = true;
      file.value = "";
    }

    function sales() {
      references.delete(p);
      if (!selected) return;
      const [city, code] = selected, key = type.value, group = band(p.surface);
      const project = p.price / p.surface;
      out.replaceChildren();
      panel.hidden = false;
      file.disabled = group < 0;
      if (group < 0) {
        out.textContent = p.surface > 0 ? "Surface hors des tranches couvertes, de 1 à moins de 201 m²." :
          "Renseignez la surface dans Acquisition pour comparer les prix.";
        return;
      }
      const scope = document.createElement("p");
      scope.textContent = city + " · " + code + " · " + names[key] + " · " + limits(group) +
        (imported ? " · import " + imported.year : " · 2025");
      out.append(scope);
      const stats = imported ? imported.stats : archive?.sales[segment(code, key, p.surface)];
      if (!validSales(stats)) {
        const missing = document.createElement("p");
        missing.textContent = !archive && !imported
          ? "Données intégrées indisponibles. Importez un CSV ou vérifiez les ventes manuellement."
          : "Moins de dix ventes retenues ou secteur non couvert. Aucune médiane proposée.";
        out.append(missing);
        return;
      }
      const [count, low, center, high] = stats;
      if (exact && !imported) {
        references.set(p, Object.freeze({ code, city, type: names[key], range: limits(group),
          year: 2025, count, low, median: center, high }));
      }
      const perM = amount => number(amount) + " €/m²";
      const difference = (project / center - 1) * 100;
      const comparison = Math.abs(difference) < 0.005 ? "Au niveau de la médiane" :
        percent(Math.abs(difference)) + (difference > 0 ? " au-dessus" : " en dessous") + " de la médiane";
      const caution = exact ? "" : " Localisation à confirmer pour ce projet.";
      out.insertAdjacentHTML("beforeend", `
        <dl class="market-numbers">
          <div><dt>Achat envisagé</dt><dd>${perM(project)}</dd></div>
          <div><dt>Médiane · ${number(count)} ventes</dt><dd>${perM(center)}</dd></div>
        </dl>
        <p class="dvf-difference">${comparison}.</p>
        <p>La moitié centrale des ventes se situe entre ${number(low)} et ${perM(high)}.</p>
        <small>Repère descriptif du secteur. Aucune valeur d’expertise ni prévision de revente.${caution}</small>`);
    }

    function renderRent() {
      const [city, code, fallback, zone] = selected;
      const isHouse = type.value === "M";
      const data = archive?.rents[code]?.[isHouse ? 1 : 0];
      const valid = validRent(data);
      if (!valid && isHouse) {
        rent.textContent = "Repère maison indisponible. Vérifiez le fichier marche-2025.json.";
        return;
      }
      const [price, expanded, low, high, n, score, fragile] = valid ? data : [fallback, zone];
      rent.replaceChildren(city + " (" + code + ") · " + (expanded ? "Zone élargie" : "Commune ou arrondissement"));
      function line(label, amount) {
        const row = document.createElement("span"), value = document.createElement("strong");
        row.className = "rent-row";
        value.textContent = number(amount) + " €/m²";
        row.append(label, value);
        rent.append(row);
      }
      function note(text) {
        const el = document.createElement("small");
        el.textContent = text;
        rent.append(el);
      }
      line("Repère mensuel CC", price);
      const size = isHouse ? 92 : 52;
      const furnished = LolaEntry.read(p).lease === "furnished";
      if (p.surface > 0 && p.rent > 0 && Number.isFinite(p.rentProvision)) {
        const actual = (p.rent + p.rentProvision) / p.surface;
        line("Projet mensuel CC", actual);
        if (valid && exact && !expanded && n >= 30 && !fragile && !furnished && p.surface === size) {
          const gap = 100 * (actual / price - 1);
          const position = Math.abs(gap) < 0.005 ? "Loyer au niveau du repère." :
            "Loyer " + percent(Math.abs(gap)) + (gap > 0 ? " au-dessus" : " en dessous") + " du repère.";
          note(position + (actual > high || actual < low
            ? " Hors intervalle de prédiction. Vérifiez le quartier, l’état et les charges de l’annonce."
            : " Vérifiez la comparabilité et le plafond applicable."));
        }
      } else if (p.rent > 0 && !Number.isFinite(p.rentProvision)) {
        note("Votre loyer est hors charges. Renseignez les charges de l’annonce pour comparer deux montants charges comprises (CC).");
      } else if (!p.surface) note("La surface habitable est nécessaire pour comparer les montants au m².");
      note((isHouse ? "Maison" : "Appartement") + " de référence de " + size +
        " m², location vide, 3ᵉ trimestre 2025. Annonces charges comprises, hors loyers des baux en cours.");
      if (valid) {
        note(number(n) + " observations dans la commune sur 2019–2025 · intervalle de prédiction de " +
          number(low) + " à " + number(high) + " €/m² CC · R² ajusté " + number(score) + ".");
        if (n < 30 || fragile) note("Prudence selon la méthode ANIL. " +
          (n < 30 ? "Moins de 30 observations dans la commune. " : "") +
          (fragile ? "R² ajusté inférieur à 0,5." : ""));
      }
      if (p.surface && p.surface !== size) note("La surface du projet diffère du logement type.");
      if (furnished) note("Votre régime concerne un meublé. La référence porte sur le parc nu.");
      if (/^\d{5}$/.test($("rent-city").value.trim()))
        note("Vérifiez la commune affichée. Un code postal peut désigner une autre commune à l’INSEE.");
    }

    async function select(row, matched) {
      clear();
      selected = row;
      exact = matched;
      const id = version;
      rent.textContent = "Recherche dans les données locales…";
      try {
        const data = await load();
        if (id !== version || !out.isConnected) return;
        archive = data;
      } catch {
        if (id !== version || !out.isConnected) return;
        archive = null;
      }
      renderRent();
      sales();
      // Le visiteur peut avoir rejoint l’offre avant la fin du chargement local.
      if (LolaApp.state.analysis === "optimization") window.LolaTools?.refreshBidMarket();
    }
    type.onchange = () => { if (selected) select(selected, exact); };
    reset.onclick = () => {
      if (!selected) return;
      select(selected, exact);
      type.focus();
    };
    file.onchange = async () => {
      const current = file.files[0];
      if (!current || !selected) return;
      const id = ++version, active = () => id === version && out.isConnected;
      imported = null;
      sales();
      references.delete(p);
      file.disabled = true;
      reset.hidden = false;
      reset.textContent = "Annuler la lecture";
      status.textContent = "Lecture du fichier…";
      try {
        const result = await readFile(current, [selected[1], type.value, p.surface],
          n => { status.textContent = number(n) + " lignes lues…"; }, active);
        if (!active()) return;
        imported = result;
        sales();
        status.textContent = number(result.rows) + " lignes lues · " + number(result.count) +
          " ventes retenues." + (result.stats ? " Du " + result.start.split("-").reverse().join("/") + " au " + result.end.split("-").reverse().join("/") + "." : "");
      } catch (err) {
        if (active()) status.textContent = "Import refusé. " + (err instanceof TypeError ?
          "Vérifiez la compression et l’encodage UTF-8." : err.message) + " Aucun changement du projet.";
      } finally {
        if (active()) {
          file.value = "";
          file.disabled = false;
          reset.hidden = !imported;
          reset.textContent = "Revenir aux données intégrées";
        }
      }
    };
    return { select, clear };
  }

  window.LolaMarket = Object.freeze({ bind, markup, nearby, load, validSales, range: area => limits(band(area)), segment, distribution, collector, readFile, reference });
})();
