/* Accueil statique. Chaque module peut déclarer son propre accès de reprise.
   Ne jamais insérer sur l’accueil les noms de projets, les revenus ou la ville. */
(() => {
  "use strict";
  const modules = {
    achat: {
      resume: "./simulateur.html",
      hasDraft: () => Boolean(window.LolaStorage?.load()?.inputs),
    },
  };

  // Conserver le point d’entrée du diagnostic des anciennes versions.
  if (new URLSearchParams(location.search).get("tests") === "1") {
    location.replace("./simulateur.html?tests=1");
    return;
  }

  for (const [name, module] of Object.entries(modules)) {
    const links = [...document.querySelectorAll('[data-start="' + name + '"]')].map(link => {
      const label = link.querySelector(".action span, :scope > span");
      return { link, label, initial: label.textContent, href: link.getAttribute("href") };
    });
    function refresh() {
      const resume = module.hasDraft();
      for (const link of document.querySelectorAll("[data-quick-start]"))
        link.href = resume ? module.resume : "./simulateur.html?parcours=achat";
      for (const item of links) {
        item.label.textContent = resume ? "Reprendre mon projet" : item.initial;
        item.link.setAttribute("href", resume ? module.resume : item.href);
      }
    }
    // Y compris le retour via l’historique et une saisie dans un autre onglet.
    refresh();
    window.addEventListener("pageshow", refresh);
    window.addEventListener("storage", refresh);
  }

  const header = document.querySelector("header");
  const cover = document.querySelector(".cover");
  function syncHeader() {
    const bounds = cover.getBoundingClientRect();
    header.classList.toggle("shaded", bounds.top < -40);
    header.classList.toggle("solid", bounds.bottom <= header.offsetHeight + 1);
  }
  syncHeader();
  addEventListener("scroll", syncHeader, { passive: true });
  addEventListener("resize", syncHeader);
  addEventListener("pageshow", syncHeader);

  // Les deux dispositifs restent des présentations. Aucune hypothèse de
  // simulation ne doit passer de LOLA aux futurs modules.
  const dialog = document.querySelector("#univers");
  const presentation = document.querySelector("#presentation");
  for (const trigger of document.querySelectorAll("[data-fiche]")) {
    trigger.setAttribute("aria-haspopup", "dialog");
    trigger.addEventListener("click", event => {
      event.preventDefault();
      const id = trigger.dataset.fiche;
      const source = document.querySelector(".choices .scene-" + id);
      const poster = source.cloneNode(true);
      poster.querySelector("h3").id = "nom";
      poster.append(source.nextElementSibling.cloneNode(true));
      const status = document.createElement("strong");
      status.textContent = "Prochainement";
      poster.append(status);
      presentation.replaceChildren(poster);
      for (const button of dialog.querySelectorAll("[data-fiche]"))
        button.setAttribute("aria-pressed", String(button.dataset.fiche === id));
      if (!dialog.open) dialog.showModal();
    });
  }
  dialog.addEventListener("click", event => {
    if (event.target === dialog) dialog.close();
  });
})();
