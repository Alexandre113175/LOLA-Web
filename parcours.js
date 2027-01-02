/* LOLA · Parcours d'entrée. Les intentions ne constituent pas un dossier fiscal.
   Aucun calcul d’impôt, frais ou loyer n'est déduit de ces réponses. */
"use strict";
window.LolaEntry = (() => {
  const $ = id => document.getElementById(id);
  const leases = { bare: "Location nue", furnished: "Location meublée" };
  const buildings = { existing: "Ancien", new: "Neuf" };
  const regimes = { bare: ["micro", "real"], furnished: ["bic", "lmnp"] };
  const leaseOf = regime => Object.keys(regimes).find(k => regimes[k].includes(regime)) || "";

  // La configuration validée dans Revenus et fiscalité prévaut toujours, y
  // compris pour une sauvegarde antérieure à l'existence de ce parcours.
  function read(p) {
    const entry = p.entry || {};
    const building = Object.hasOwn(buildings, entry.building) ? entry.building : "";
    const lease = leaseOf(p.fiscal?.regime) || (Object.hasOwn(leases, entry.lease) ? entry.lease : "");
    const requested = p.fiscal?.regime || entry.regime;
    return { building, lease, regime: lease && regimes[lease].includes(requested) ? requested : "" };
  }

  function describe(p) {
    const { building, lease, regime } = read(p);
    const list = [buildings[building], leases[lease], p.fiscal?.regime ? Fiscality.label(p.fiscal) : Fiscality.regimes[regime]].filter(Boolean);
    $("entry-label").textContent = list.join(" · ") || "Neuf ou ancien, location et fiscalité";
    $("entry-edit").textContent = list.length ? "Modifier" : "Me guider";
    const hint = $("entry-building");
    hint.hidden = !building;
    hint.textContent = building === "new"
      ? "Neuf · Vérifiez les frais et finitions à votre charge. Si la livraison est différée, précisez le délai avant le premier loyer dans Exploitation."
      : "Ancien · Vérifiez les frais d’acquisition, les travaux à prévoir et la classe énergétique du logement.";
    const pending = regime && !p.fiscal?.regime;
    $("entry-tax").hidden = !pending;
    if (pending) $("entry-tax").textContent = p.fiscal?.household
      ? "Vérifier le régime avec mon foyer →" : "Compléter mes revenus pour estimer l’impôt →";
  }

  const drawings = {
    existing: "M3 34h34M7 34V13h26v21M4 13l16-9 16 9ZM11 17v5m6-5v5m6-5v5m6-5v5M11 27v3m18-3v3m-12 4v-6a3 3 0 0 1 6 0v6",
    new: "M3 34h34M6 34V10l18-6v30M24 14h10v20M11 15h8m-8 6h8m-8 6h8m9-7h2m-2 6h2",
    bare: "M4 34h32M8 34V15a12 12 0 0 1 24 0v19M14 34V15a6 6 0 0 1 12 0v19m-4-10h1",
    furnished: "M7 21v-5a5 5 0 0 1 5-5h16a5 5 0 0 1 5 5v5M7 32v3m26-3v3M20 11v14M4 29v-6a3 3 0 0 1 6 0v2h20v-2a3 3 0 0 1 6 0v6q0 3-3 3H7q-3 0-3-3Z",
  };

  // DGFiP, fiches location vide, meublée et revente LMNP, Entreprendre F23267.
  // Seuils du moteur 2026, sources détaillées dans le panneau et le journal.
  function options(lease) {
    const r = Fiscality.rules;
    const amount = value => value.toLocaleString("fr-FR") + " €";
    if (lease === "bare") return [
      ["micro", "Micro-foncier", "Forfait de " + r.bareAllowance * 100 + " %",
        "Pour 100 € de loyers, 70 € entrent dans la base imposable. Jusqu’à " + amount(r.bareLimit) +
        " de loyers annuels hors charges pour le foyer, sauf exclusions."],
      ["real", "Foncier réel", "Charges déductibles",
        "Les frais et intérêts admis réduisent le revenu imposable. À étudier si vos charges dépassent le forfait. L’option engage en principe trois ans."],
    ];
    return [
      ["bic", "Micro-BIC", "Forfait de " + r.furnishedAllowance * 100 + " %",
        "Recettes charges comprises. Plafond 2026 de " + amount(r.furnishedLimit) +
        " sur au moins une des deux années précédentes."],
      ["lmnp", "LMNP réel", "Charges et amortissements",
        "L’amortissement peut réduire le revenu imposable et augmenter l’impôt à la revente."],
    ];
  }

  function bind({ inputs, apply, save, tax }) {
    const dialog = $("entry-dialog");
    const title = $("entry-title");
    const choices = $("entry-choices");
    let pending, step, origin;

    function guidance() {
      const p = inputs();
      const changed = p.fiscal?.regime && p.fiscal.regime !== pending.regime;
      const furnished = pending.lease === "furnished";
      const selected = pending.regime;
      for (const button of choices.children)
        button.setAttribute("aria-pressed", String(button.dataset.choice === selected));
      const warnings = [];
      if (changed && !selected) warnings.push("Choisissez un régime pour remplacer celui du projet ou annulez pour conserver vos choix.");
      else if (changed) warnings.push("Changer de régime conserve vos revenus et repasse avant impôt. Vérifiez les charges et les options du nouveau régime.");
      else if (p.afterTax) warnings.push("Votre calcul après impôt reste actif.");
      else if (selected) warnings.push(p.fiscal?.household || p.fiscal?.regime
        ? "Vous pourrez vérifier les paramètres enregistrés avant d’activer l’impôt."
        : "Vous pourrez estimer l’impôt à partir des revenus du foyer, sans connaître votre tranche.");
      else warnings.push("Vous pouvez continuer avant impôt et décider plus tard.");
      if (selected === "micro" && inputs().price) {
        const income = LolaApp.state.result.result.rent_series.slice(0, 12).reduce((sum, x) => sum + x, 0);
        if (Fiscality.exceeds(income, Fiscality.rules.bareLimit))
          warnings.unshift("Les loyers prévus dépassent déjà le plafond en première année. Examinez le réel foncier.");
      }
      $("entry-note").textContent = warnings.join(" ");
      $("entry-review").hidden = !selected && !!p.fiscal?.regime;
      $("entry-review").textContent = !selected ? "Comparer les régimes" : p.fiscal?.regime || p.fiscal?.household ? "Vérifier la fiscalité" : "Renseigner mes revenus";
      $("entry-next").disabled = !!p.fiscal?.regime && !selected;
      $("entry-next").textContent = changed ? "Valider avant impôt" :
        p.afterTax ? "Conserver mes choix" : selected ? "Continuer avant impôt" : "Choisir plus tard";
      $("entry-more").innerHTML = furnished
        ? '<p>Location meublée non professionnelle (LMNP), hors tourisme. Au micro, l’abattement minimal de 305 € est limité aux recettes. Au réel, les amortissements immobiliers admis en déduction augmentent en principe la plus-value imposable depuis le 15 février 2025, sauf exceptions.</p>' +
          '<a href="https://www.impots.gouv.fr/particulier/location-meublee" target="_blank" rel="noopener noreferrer">DGFiP · Meublé</a> · ' +
          '<a href="https://entreprendre.service-public.gouv.fr/vosdroits/F23267" target="_blank" rel="noopener noreferrer">Seuils 2026</a> · ' +
          '<a href="https://www.impots.gouv.fr/particulier/questions/je-vends-un-bien-immobilier-donne-en-location-meublee-comment-se-calcule-la" target="_blank" rel="noopener noreferrer">DGFiP · Revente</a>'
        : '<p>Au micro, le forfait couvre déjà les charges. Au réel, le remboursement du capital ne se déduit pas. Vérifiez vos autres loyers fonciers et les exclusions liées à certains dispositifs.</p>' +
          '<a href="https://www.impots.gouv.fr/particulier/location-vide-de-meubles" target="_blank" rel="noopener noreferrer">DGFiP · Location vide</a>';
    }

    function show(index) {
      step = index;
      const property = index === 0, rental = index === 1, taxStep = index === 2;
      const furnished = pending.lease === "furnished";
      const rows = property ? [
        ["existing", "Ancien", "Logement existant", "Prévoyez les travaux éventuels et vérifiez le diagnostic énergétique."],
        ["new", "Neuf", "Livré ou sur plan", "Pensez aux frais de finition et au délai avant le premier loyer."],
      ] : rental ? [
        ["bare", "Location nue", "Sans mobilier", "Vos loyers relèvent des revenus fonciers."],
        ["furnished", "Location meublée", "Avec mobilier", "Prévoyez le coût des meubles. Les recettes relèvent des bénéfices industriels et commerciaux."],
      ] : options(pending.lease);
      $("entry-stage").textContent = ["Le bien", "La location", "La fiscalité"][index] + " · " + (step + 1) + " sur 2";
      $("entry-progress").style.setProperty("--progress", ((step + 1) * 100 / 2) + "%");
      title.textContent = ["Quel bien achetez-vous ?", "Quel type de location ?", "Quel régime étudier ?"][index];
      $("entry-intro").textContent = property
        ? "Ce choix guide la saisie. Vous indiquerez vous-même les frais d’achat."
        : rental ? "Location longue durée en France, hors tourisme et meublé professionnel."
        : (furnished ? "Meublé non professionnel" : "Location nue") + " · Le forfait réduit le revenu imposable. Au réel, les dépenses admises sont déduites. Vous pouvez comparer avant de choisir.";
      choices.replaceChildren();
      for (const [value, name, highlight, help] of rows) {
        const button = document.createElement("button");
        button.type = "button";
        button.dataset.choice = value;
        const icon = taxStep ? "" : '<svg width="40" height="40" viewBox="0 0 40 40" stroke="currentColor" fill="none" stroke-width="1.45" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="' + drawings[value] + '"/></svg>';
        button.innerHTML = icon + "<strong>" + name + "</strong><b>" + highlight + "</b><span>" + help + "</span>";
        button.setAttribute("aria-pressed", String(value === (property ? pending.building : rental ? pending.lease : pending.regime)));
        button.onclick = () => {
          if (property) {
            pending.building = value;
            if(autoGuide)show(1);else finish();
          } else if (rental) {
            if (pending.lease !== value) {
              const initial = read(inputs());
              pending.regime = initial.lease === value ? initial.regime : "";
            }
            pending.lease = value;
            finish();
          } else {
            pending.regime = pending.regime === value && !inputs().fiscal?.regime ? "" : value;
            guidance();
          }
        };
        choices.append(button);
      }
      $("entry-back").hidden = property || !autoGuide;
      $("entry-details").hidden = $("entry-note").hidden = !taxStep;
      $("entry-details").open = false;
      $("entry-review").hidden = true;
      $("entry-next").disabled = false;
      $("entry-next").textContent = property ? "Passer cette question" : "Préciser plus tard";
      $("entry-next").hidden = !taxStep && !!(property ? pending.building : pending.lease);
      if (taxStep) guidance();
      $("entry-error").textContent = "";
      dialog.scrollTop = 0;
      if (dialog.open) title.focus({ preventScroll: true });
    }

    let autoGuide=false;
    function start(auto = false, first = 0, trigger = $("entry-open")) {
      if (!apply() || document.querySelector("dialog[open]")) return;
      autoGuide=auto;
      pending = read(inputs());
      origin = auto ? $("project-price") : trigger;
      $("entry-close").textContent = auto ? "Saisie directe" : "Annuler";
      show(first);
      dialog.showModal();
      title.focus({ preventScroll: true });
    }
    function finish(review = false) {
      try {
        save(pending);
      } catch (error) {
        $("entry-error").textContent = error.message;
        return;
      }
      dialog.close();
      origin.focus({ preventScroll: true });
      if (review) tax();
    }
    $("bay-building").onclick = e => start(false, 0, e.currentTarget);
    $("bay-lease").onclick = e => inputs().fiscal?.regime ? $("configure-tax").click() : start(false, 1, e.currentTarget);
    $("entry-open").onclick = () => start();
    $("entry-tax").onclick = () => tax();
    $("entry-back").onclick = () => show(step - 1);
    $("entry-close").onclick = () => {
      dialog.close();
      origin.focus({ preventScroll: true });
    };
    $("entry-next").onclick = () => step === 0 && autoGuide ? show(1) : finish();
    $("entry-review").onclick = () => finish(true);
    dialog.oncancel = () => requestAnimationFrame(() => origin.focus({ preventScroll: true }));

    const url = new URL(location.href);
    if (url.searchParams.get("parcours") === "achat") {
      url.searchParams.delete("parcours");
      if (location.protocol !== "file:") history.replaceState(history.state, "", url);
      if (!LolaStorage.hasSavedProject() && !url.searchParams.has("ouvrir")) start(true);
    }
  }
  return Object.freeze({ bind, read, describe });
})();
