/* LOLA V13.0.0 · Repères de décence et variante de rénovation.
   Service Public F2042, F16096 et F13723, ministère de la Transition écologique,
   consultés le 21/12/2026. Ces vérifications ne valent pas attestation.
   Le bail et les travaux testés restent indépendants du brouillon enregistré. */
(() => {
  "use strict";
  const $ = id => document.getElementById(id);
  const classes = "ABCDEFG";
  const grade = value => /^[A-G]$/.test(value || "");
  const iso = value => /^\d{4}-\d{2}-\d{2}$/.test(value) &&
    Number.isFinite(Date.parse(value)) && new Date(value).toISOString().slice(0, 10) === value;
  const french = value => value.split("-").reverse().join("/");
  function parisDate() {
    const parts = new Intl.DateTimeFormat("fr-FR", {
      timeZone: "Europe/Paris", year: "numeric", month: "2-digit", day: "2-digit",
    }).formatToParts(new Date());
    const value = part => parts.find(x => x.type === part).value;
    return [value("year"), value("month"), value("day")].join("-");
  }

  // La date est celle de l'événement juridique, et non celle de la vente.
  // Hors du champ métropolitain, ne pas conclure à partir d'une grille inadaptée.
  function assess({ zone, lease, event, report, label }, today = parisDate()) {
    const notes = [];
    const info = { notes, minimum: null, blocked: null, validity: "unknown", freeze: null, next: null };
    if (lease !== "home" || !["metro", "dom"].includes(zone)) {
      notes.push("Situation hors périmètre. Vérifiez les règles du territoire et du contrat. Une location touristique suit des règles spécifiques.");
      return info;
    }
    if (!iso(event) || event < "2025-01-01") {
      notes.push("Précisez une date de bail à partir de 2025. Les contrôles des baux antérieurs ne sont pas couverts.");
      return info;
    }
    if (grade(label)) {
      info.freeze = ["F", "G"].includes(label);
      if (info.freeze) notes.push("Classe " + label + " · révision annuelle du loyer interdite pour ce bail. Vérifiez aussi le loyer à la relocation.");
    }
    if (zone === "dom") {
      notes.push("En Guadeloupe, Guyane, Martinique, à La Réunion et à Mayotte, vérifiez les échéances de 2028 et 2031. Faites vérifier le diagnostic et le seuil local. La grille métropolitaine n’est pas appliquée.");
      return info;
    }
    info.minimum = event < "2028-01-01" ? "F" : event < "2034-01-01" ? "E" : "D";
    if (grade(label)) {
      info.blocked = classes.indexOf(label) > classes.indexOf(info.minimum);
      const cutoff = { E: 2034, F: 2028, G: 2025 }[label];
      if (!info.blocked && cutoff) info.next = cutoff;
    }
    if (!report) {
      notes.push("Date du diagnostic manquante. Vérifiez sa validité et la dernière attestation disponible.");
    } else if (!iso(report) || report > today || report > event) {
      info.validity = "inconsistent";
      notes.push("Le DPE doit avoir été établi au plus tard à la date du bail étudié et ne peut pas être daté dans le futur.");
    } else {
      const anniversary = String(Number(report.slice(0, 4)) + 10) + report.slice(4);
      const expiry = iso(anniversary) ? anniversary : anniversary.slice(0, 4) + "-02-28";
      if (report < "2021-07-01" || event >= expiry) {
        info.validity = "expired";
        notes.push("Diagnostic à renouveler pour cette date. La classe affichée reste indicative.");
      } else {
        info.validity = "current";
        notes.push("Le diagnostic a moins de dix ans à cette date. Vérifiez son échéance sur le document, autour du " +
          french(expiry) + ".");
        if (report < "2024-07-01")
          notes.push("Si la surface de référence du DPE est de 40 m² ou moins, vérifiez l’attestation petites surfaces.");
        if (report < "2026-01-01")
          notes.push("Le coefficient électrique a changé en 2026. Consultez l’attestation de l’ADEME avant de retenir une meilleure classe.");
      }
    }
    if (info.next) notes.push("À classe inchangée, le critère ne sera plus rempli lors d’une signature, reconduction ou d’un renouvellement à partir de " + info.next + ".");
    return info;
  }

  // Le chantier et le délai sont des montants totaux de remplacement.
  // La projection de référence n'est jamais modifiée, même en cas d'échec.
  function simulate(base, { works, delay, rent, growth }) {
    const p = base.inputs;
    if (![works, rent].every(x => Number.isFinite(x) && x >= 0 && Number.isSafeInteger(Math.round(x * 100))) ||
        !Number.isInteger(delay) || delay < 0 || delay > p.horizon * 12 ||
        !Number.isFinite(growth) || growth <= -100)
      throw Error("Vérifiez les montants, le taux et la durée du chantier en mois entiers dans la détention.");
    // Le moteur LMNP réel amortit le budget initial. Ne pas appliquer cet
    // amortissement à un nouveau devis dont la ventilation n'est pas connue.
    const preTax = Boolean(p.afterTax && p.fiscal?.regime === "lmnp" && works !== p.works);
    const before = preTax ? Finance.analyze({ ...p, afterTax: false }) : base;
    const after = Finance.analyze({
      ...before.inputs, works, letting_delay: delay, rent, rent_growth: growth,
      ...(rent === p.rent ? {} : { rentProvision: undefined }),
    });
    const a = before.result, b = after.result;
    if (![a.gain, b.gain, a.cf_month, b.cf_month, a.worst_effort, b.worst_effort].every(Number.isFinite))
      throw Error("Hypothèses hors limites numériques.");
    return { before, after, preTax, gap: b.gain - a.gain, monthly: b.cf_month - a.cf_month };
  }

  const sources = `
    <details class="energy-help">
      <summary>Hypothèses, limites et sources</summary>
      <p>En métropole, la classe minimale exigée pour le critère énergétique d’un bail d’habitation est F en 2025, E en 2028 et D en 2034. La date à retenir est celle de la signature, du renouvellement ou de la reconduction tacite. Le franchissement d’une échéance ne met pas fin au bail en cours.</p>
      <p>La révision des loyers F et G est interdite pour les baux concernés depuis le 24 août 2022 en métropole et le 1ᵉʳ juillet 2024 en Guadeloupe, Guyane, Martinique, à La Réunion et à Mayotte. Les autres critères de décence, l’encadrement local, les dérogations et les contraintes de copropriété exigent une vérification séparée.</p>
      <p>Le calcul utilise la classe renseignée, sans recalcul énergétique. Les loyers simulés restent conditionnels. Aucun revenu n’est automatiquement retiré du projet. Un devis ne garantit ni un saut de classe ni une hausse du loyer.</p>
      <p>Sources consultées le 21 décembre 2026 ·
        <a href="https://www.service-public.gouv.fr/particuliers/vosdroits/F2042" target="_blank" rel="noopener noreferrer">Décence</a> ·
        <a href="https://www.service-public.gouv.fr/particuliers/vosdroits/F16096" target="_blank" rel="noopener noreferrer">Validité du DPE</a> ·
        <a href="https://www.service-public.gouv.fr/particuliers/vosdroits/F13723" target="_blank" rel="noopener noreferrer">Révision du loyer</a> ·
        <a href="https://www.ecologie.gouv.fr/politiques-publiques/location-gel-loyers-passoires-energetiques" target="_blank" rel="noopener noreferrer">FAQ du ministère</a>.</p>
    </details>`;

  function heading(summary, label) {
    if (summary.minimum === null) return "Vérification locale nécessaire";
    if (!grade(label)) return "Classe à renseigner · minimum " + summary.minimum;
    if (summary.blocked) return "Classe " + label + " sous le minimum " + summary.minimum + " à cette date";
    return "Classe " + label + " dans la plage A à " + summary.minimum + " à cette date";
  }

  let draft = {};
  function reset() { draft = {}; }
  function bind(base) {
    const p = base.inputs, box = $("energy-content");
    const { signed, money, percent, duration } = LolaApp.format;
    const today = parisDate();
    const gradeText = grade(p.dpe) ? "Classe " + p.dpe : "DPE à renseigner";
    $("energy-title").textContent = gradeText + " · bail et rénovation";
    box.innerHTML = `
      <div class="energy-label"><strong>${gradeText} du projet</strong>
        <button type="button" id="energy-edit">Modifier dans Acquisition →</button>
      </div>
      <div class="energy-fields">
        <label>Territoire<select id="energy-zone">
          <option value="metro">France métropolitaine</option>
          <option value="dom">Outre-mer · DROM</option>
          <option value="other">Autre territoire</option>
        </select></label>
        <label>Type de bail · nu ou meublé<select id="energy-lease">
          <option value="home">Résidence principale</option>
          <option value="other">Tourisme, mobilité, autre</option>
        </select></label>
        <label>Signature ou reconduction<input id="energy-event" type="date" value="${today}" min="2025-01-01"></label>
        <label>Date du DPE · facultative<input id="energy-report" type="date" max="${today}"></label>
      </div>
      <div id="energy-check" role="status"></div>
      <details id="energy-renovation" class="energy-help">
        <summary>Simuler un chantier avant location</summary>
        <p>Test temporaire sur ${duration(p.horizon * 12)}. Remplacez les totaux initiaux, sans les additionner. Les travaux futurs et la vacance courante restent ceux du projet.</p>
        <form id="energy-test">
          <div class="energy-fields">
            <label>Travaux totaux (€)<input id="energy-works" inputmode="decimal" required></label>
            <label>Délai total avant location (mois)<input id="energy-delay" inputmode="numeric" required></label>
            <label>Loyer envisagé HC / mois (€)<input id="energy-rent" inputmode="decimal" required></label>
            <label>Indexation annuelle (%)<input id="energy-growth" inputmode="decimal" required></label>
            <label>Classe visée · hypothèse<select id="energy-target">
              <option value="">Non établie</option>
              ${[...classes].map(c => "<option>" + c + "</option>").join("")}
            </select></label>
          </div>
          <div class="offer-actions">
            <button type="button" id="energy-reset">Reprendre le projet</button>
            <button class="button-primary">Comparer les deux budgets</button>
          </div>
        </form>
        <div id="energy-out" role="status"></div>
      </details>
      ${sources}`;
    const field = key => $("energy-" + key);
    const keys = ["zone", "lease", "event", "report"];
    const defaults = { works: p.works, delay: p.letting_delay, rent: p.rent, growth: p.rent_growth, target: "" };
    const val = key => field(key).value;
    for (const key of keys) if (draft[key] !== undefined) field(key).value = draft[key];
    const profile = () => Object.fromEntries(keys.map(k => [k, val(k)]));
    const read = label => assess({ ...profile(), label }, today);
    function verify() {
      Object.assign(draft, profile());
      const state = read(p.dpe);
      const h = document.createElement("strong");
      h.textContent = heading(state, p.dpe);
      const status = field("check");
      status.replaceChildren(h);
      const notes = [...state.notes];
      if (state.blocked) notes.unshift("Ne retenez pas les loyers projetés comme acquis. Faites vérifier les travaux et le diagnostic avant la mise en location.");
      if (state.freeze && p.rent_growth > 0)
        notes.push("Le projet retient " + percent(p.rent_growth) + " de hausse annuelle. Testez aussi une indexation nulle.");
      for (const text of notes) {
        const line = document.createElement("p");
        line.textContent = text;
        status.append(line);
      }
      field("out").replaceChildren();
    }
    for (const key of keys) field(key).onchange = verify;
    field("edit").onclick = () => {
      LolaApp.showPage("project", false);
      $("bay-more").open = true;
      $("settings-acquisition").open = true;
      const el = $("project-dpe");
      el.focus({ preventScroll: true });
      el.scrollIntoView({ block: "center", behavior: "instant" });
    };
    function fill() {
      for (const [key, value] of Object.entries(defaults)) {
        field(key).value = draft[key] ?? String(value).replace(".", ",");
      }
      field("out").replaceChildren();
    }
    field("reset").onclick = () => {
      for (const key of Object.keys(defaults)) delete draft[key];
      fill();
      field("works").focus();
    };
    field("test").oninput = () => {
      for (const [key, value] of Object.entries(defaults)) {
        if (val(key) === String(value).replace(".", ",")) delete draft[key];
        else draft[key] = val(key);
      }
      field("out").replaceChildren();
    };
    function numeric(key) {
      const raw = val(key).replace(/\s/g, "").replace(",", ".");
      if (!/^-?\d+(?:\.\d{1,2})?$/.test(raw)) throw Error("Indiquez des montants et taux à deux décimales au plus.");
      return Number(raw);
    }
    field("test").onsubmit = e => {
      e.preventDefault();
      const out = field("out");
      out.replaceChildren();
      try {
        const options = Object.fromEntries(["works","delay","rent","growth"].map(k => [k, numeric(k)]));
        const { before, after, preTax, gap, monthly } = simulate(base, options);
        const initial = read(p.dpe), target = read(val("target"));
        const a = before.result, b = after.result;
        const rows = [
          ["Travaux initiaux", a.works, b.works],
          ["Délai initial", p.letting_delay, options.delay, x => x + " mois"],
          ["Loyer HC / mois", p.rent, options.rent],
          ["Apport", a.equity, b.equity],
          ["Emprunt", a.debt, b.debt],
          ["Loyers encaissés · an 1", a.annual[0].rent, b.annual[0].rent],
          ["Cash-flow / mois · an 1", a.cf_month, b.cf_month, signed],
          ["Pic d’effort", a.worst_effort, b.worst_effort],
          ["Gain net", a.gain, b.gain, signed],
          ["VAN", a.van, b.van, signed],
        ];
        const warnings = ["Comparaison conditionnelle à la même date de bail. Aucun changement de classe ni loyer n’est garanti."];
        if (initial.blocked || target.blocked) warnings.push("Critère énergétique non rempli dans au moins un cas. Les montants supposent une location possible.");
        if (initial.minimum === null) warnings.push("Réglementation à contrôler séparément.");
        else if (grade(val("target"))) warnings.push("Hypothèse après travaux · " + heading(target, val("target")) + ". Un nouveau DPE est nécessaire pour justifier la classe.");
        else warnings.push("Classe après travaux inconnue. Vérifiez la possibilité de louer.");
        if ((target.freeze || (!val("target") && initial.freeze)) && (options.growth > 0 || options.rent > p.rent))
          warnings.push("Hausse de loyer à revoir. La révision annuelle est interdite pour les classes F et G dans ce périmètre.");
        if (preTax) warnings.push("LMNP réel · les deux budgets sont affichés avant impôt pour éviter d’amortir automatiquement le nouveau devis.");
        if (p.afterTax && p.fiscal.regime === "real") warnings.push("Montant de travaux déductibles maintenu à celui du projet. Aucune déduction supplémentaire automatique.");
        out.innerHTML = `<h4>Écart de gain sur ${duration(p.horizon * 12)} · ${signed(gap)}</h4>
          <p>Trésorerie mensuelle en première année · ${signed(monthly)} d’écart.
            ${before.inputs.afterTax ? "Après fiscalité estimée" : "Avant fiscalité"}. Valeur initiale inchangée.</p>
          <p class="energy-warning"></p>
          <table class="variant-table"><thead><tr><th scope="col">Indicateur</th><th scope="col">Projet</th><th scope="col">Essai</th></tr></thead>
            <tbody>${rows.map(([name,x,y,fmt=money]) =>
              '<tr><th scope="row">' + name + '</th><td>' + fmt(x) + '</td><td>' + fmt(y) + '</td></tr>').join("")}</tbody></table>
          <p class="caption">Le délai inclut les mois de chantier sans loyers. Les mois déjà vacants ne sont pas comptés deux fois. Financement et frais suivent les hypothèses du projet.</p>`;
        out.querySelector(".energy-warning").textContent = warnings.join(" ");
      } catch (error) {
        out.textContent = error.message;
      }
      out.tabIndex = -1;
      out.focus({ preventScroll: true });
      out.scrollIntoView({ block: "start", behavior: "instant" });
    };
    fill();
    verify();
  }

  window.LolaEnergy = Object.freeze({ assess, simulate, reset, bind, heading, parisDate });
})();
