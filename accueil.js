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
      const label = link.querySelector("span");
      return { link, label, initial: label.textContent, href: link.getAttribute("href") };
    });
    function refresh() {
      const resume = module.hasDraft();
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
})();
