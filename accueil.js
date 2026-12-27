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
      document.querySelector("#resume").hidden = !resume;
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

  const method = document.querySelector("#methode");
  document.querySelector("#method-link").onclick = () => {
    method.open = true;
    method.querySelector("summary").focus();
  };
  if (location.hash === "#methode") method.open = true;
})();
