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
(() => {
  const film=document.querySelector(".coast video");
  const swap=document.getElementById("change-scene");
  const play=document.getElementById("pause-sea");
  const reduce=matchMedia("(prefers-reduced-motion: reduce)");
  let scene="portlligat", stopped=reduce.matches || !!navigator.connection?.saveData;
  try { if (localStorage.getItem("vc.background")==="cadaques") scene="cadaques"; } catch {}
  function sync(){
    play.textContent=film.paused?"▷":"Ⅱ";
    play.setAttribute("aria-label",film.paused?"Animer l’eau":"Mettre en pause");
  }
  function start(){
    if(!film.hasAttribute("src"))film.src="./assets/"+scene+".mp4";
    film.muted=true;
    film.play().catch(sync);
  }
  function display(){
    film.pause();
    film.removeAttribute("src");
    film.poster="./assets/"+scene+".jpg";
    film.parentElement.style.backgroundImage='url("'+film.poster+'")';
    film.load();
    swap.textContent=scene==="portlligat"?"Portlligat":"Cadaqués";
    swap.setAttribute("aria-label",swap.textContent+" · Voir "+(scene==="portlligat"?"Cadaqués":"Portlligat"));
    play.hidden=false;
    if(!stopped)start();
  }
  swap.onclick=()=>{
    scene=scene==="portlligat"?"cadaques":"portlligat";
    try { localStorage.setItem("vc.background",scene); } catch {}
    display();
  };
  play.onclick=()=>{stopped=!film.paused; if(stopped)film.pause();else start();};
  film.onpause=film.onplay=sync;
  film.onerror=()=>{play.hidden=true;film.style.visibility="hidden";};
  film.onloadeddata=()=>{film.style.visibility="visible";};
  reduce.addEventListener("change",()=>{if(reduce.matches){stopped=true;film.pause();}});
  document.addEventListener("visibilitychange",()=>{
    if(document.hidden)film.pause();else if(!stopped)start();
  });
  display();
})();
