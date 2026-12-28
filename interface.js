/* LOLA V13.0.0 — ergonomie et échanges locaux, sans calcul financier. */
"use strict";
document.addEventListener("DOMContentLoaded", () => {
  const app = window.LolaApp;
  if (!app?.ready) return;
  const $ = (id) => document.getElementById(id),
    menu = $("files");
  // Le menu mobile déploie le bandeau à sa hauteur réelle. La navigation
  // et les actions du projet restent en dehors de la zone de saisie du menu.
  const mast = menu.closest(".mast");
  const actions = menu.querySelector("div");
  if (mast && actions && window.ResizeObserver) {
    const fitMenu = () => {
      if (menu.open) mast.style.setProperty("--menu-height", actions.offsetHeight + "px");
    };
    new ResizeObserver(fitMenu).observe(actions);
    menu.addEventListener("toggle", fitMenu);
  }
  // Le retour reste dans le flux : le clavier virtuel ne couvre pas la navigation.
  function reveal(element, block = "center") {
    if (!element.matches("button, input, summary, select, a")) element.tabIndex = -1;
    element.focus({ preventScroll: true });
    element.scrollIntoView({ block, behavior: "instant" });
  }
  // Accès direct après la saisie dans une rubrique longue, sans barre flottante.
  for (const section of document.querySelectorAll(".options > details")) {
    const back = document.createElement("button");
    back.className = "preview-link";
    back.type = "button";
    back.textContent = "Revoir mon estimation ↑";
    back.addEventListener("click", () => {
      if (app.applySettings()) reveal($("preview"), "start");
    });
    section.append(back);
  }
  function editFrom(link) {
    const key = link.dataset.edit;
    const origin = link.closest("#preview, #decision, #provisional, #empty-project, #project-identity, .financial-section");
    const fromSummary = app.state.page === "summary";
    if (!origin || !app.applySettings()) return;
    if (fromSummary) app.showPage("project", false);
    const field = $("project-" + key);
    if (!field) return;
    for (let group = field.closest("details"); group; group = group.parentElement.closest("details"))
      group.open = true;
    $("field-return")?.remove();
    const back = document.createElement("button");
    back.id = "field-return";
    back.type = "button";
    back.textContent = fromSummary ? "← Retour à la synthèse" : "← Retour à l’aperçu";
    // Entrée ou appui sur le bouton ramènent au point de départ après validation.
    field.closest(".form-field").append(back);
    function returnToOrigin() {
      if (!app.applySettings()) return;
      back.remove();
      if (fromSummary) app.showPage("summary", false);
      const target = origin.querySelector('[data-edit="' + key + '"]');
      if (target?.getClientRects().length) {
        if (origin.matches(".financial-section")) {
          target.focus({ preventScroll: true });
          origin.scrollIntoView({ block: "start", behavior: "instant" });
        } else reveal(target);
      } else if (origin.id === "preview") {
        reveal($("quick-preview").querySelector(".review summary") || $("quick-apply"));
      } else {
        reveal($("provisional").querySelector(".review summary") || $("overview"), "start");
      }
    }
    back.addEventListener("click", returnToOrigin);
    reveal(field);
    if (field.type === "text") field.select();
  }
  document.addEventListener("click", (e) => {
    if (!menu.contains(e.target) || e.target.closest("button")) menu.open = false;
    const edit = e.target.closest("[data-edit]");
    if (edit) return editFrom(edit);
    const contents = e.target.closest("[data-contents]");
    if (contents) {
      const current = links.find((el) => el.dataset.scroll === contents.dataset.contents);
      if (current) { $("chapters").open = true; reveal(current); }
      return;
    }
    const link = e.target.closest("[data-scroll]");
    if (!link) return;
    if (app.state.page !== "summary") app.showPage("summary", false);
    const section = $(link.dataset.scroll);
    // Le sommaire de bureau peut occuper deux lignes. Mesurer sa vraie
    // hauteur pour que le titre et la rubrique active correspondent.
    alignSummary();
    reveal(section, "start");
    requestProgress();
  });
  document.addEventListener("keydown", (e) => {
    if (
      e.key === "Enter" &&
      !e.isComposing &&
      e.target.matches("#settings-panel input:not([type=checkbox])") &&
      e.target.closest(".form-field")?.contains($("field-return"))
    ) {
      e.preventDefault();
      $("field-return").click();
      return;
    }
    if (e.key === "Escape" && menu.open) {
      menu.open = false;
      menu.querySelector("summary").focus();
    }
  });
  menu.addEventListener("focusout", (e) => {
    if (e.relatedTarget && !menu.contains(e.relatedTarget)) menu.open = false;
  });
  const links = [...$("summary-navigation").querySelectorAll("button")];
  const summaryMenu = document.querySelector(".dashboard-navigation");
  function alignSummary() {
    const sticky = getComputedStyle(summaryMenu).position === "sticky";
    const offset = sticky ? summaryMenu.offsetHeight : 0;
    $("page-summary").style.setProperty("--summary-offset", offset + "px");
  }
  if (window.ResizeObserver) new ResizeObserver(alignSummary).observe(summaryMenu);
  let pending = false;
  function requestProgress() {
    if (pending) return;
    pending = true;
    requestAnimationFrame(() => {
      pending = false;
      if (app.state.page !== "summary") return;
      const nav = document.querySelector(".dashboard-navigation");
      const top = getComputedStyle(nav).position === "sticky" ? nav.getBoundingClientRect().bottom + 30 : 30 + mast.getBoundingClientRect().bottom;
      const current =
        links.filter((b) => $(b.dataset.scroll).getBoundingClientRect().top <= top).pop() || links[0];
      $("current-chapter").textContent = current.textContent.trim();
      for (const b of links) {
        b.classList.toggle("active", b === current);
        if (b === current) b.setAttribute("aria-current", "location");
        else b.removeAttribute("aria-current");
      }
      $("reading-progress").firstElementChild.style.width =
        Math.min(100, (scrollY / Math.max(1, document.documentElement.scrollHeight - innerHeight)) * 100) +
        "%";
    });
  }
  window.addEventListener("scroll", requestProgress, { passive: true });
  window.addEventListener("resize", requestProgress);
  new MutationObserver(requestProgress).observe($("page-summary"), {
    attributes: true,
    attributeFilter: ["hidden"],
  });
  function format(v) {
    const s = v.replace(/\s/g, "").replace(".", ",");
    const m = s.match(/^(-?)(\d*)(,\d*)?$/);
    return m ? m[1] + m[2].replace(/\B(?=(\d{3})+(?!\d))/g, "\u202f") + (m[3] || "") : v;
  }
  // Une entrée clavier suit l’ordre visuel des six champs. Les raccourcis
  // depuis la synthèse conservent la priorité de leur bouton de retour.
  const quick = $("inputs-quick");
  function jumpToEstimate() {
    if (app.applySettings()) reveal($("preview"), "start");
  }
  $("jump-estimate").addEventListener("click", jumpToEstimate);
  quick.addEventListener("keydown", e => {
    if (e.key !== "Enter" || e.isComposing || !e.target.matches("input") ||
        e.target.closest(".form-field")?.querySelector("#field-return")) return;
    e.preventDefault();
    if (!app.applySettings()) return;
    const fields = [...quick.querySelectorAll("input")];
    const next = fields[fields.indexOf(e.target) + 1];
    if (next) {
      next.focus();
      next.select();
    } else jumpToEstimate();
  });
  // Premier clic sur un essentiel pour remplacer sa valeur. Un second clic
  // place le curseur. Ne pas écraser une sélection faite par glissement.
  let firstTap = null;
  quick.addEventListener("pointerdown", e => {
    firstTap = e.target.matches("input") && e.target !== document.activeElement ? e.target : null;
  });
  quick.addEventListener("click", e => {
    if (firstTap && firstTap === e.target && firstTap.selectionStart === firstTap.selectionEnd) firstTap.select();
    firstTap = null;
  });
  quick.addEventListener("focusin", e => {
    if (e.target.matches("input") && e.target !== firstTap) e.target.select();
  });
  quick.addEventListener("pointercancel", () => { firstTap = null; });

  // N’enlever que l’unité compatible. Deux séparateurs distincts sont
  // interprétables lorsque le dernier est suivi des centimes explicites.
  function projectNumber(value, unit) {
    let raw = value.trim();
    if (!/\d/.test(raw)) return raw;
    if (unit?.startsWith("€")) raw = raw.replace(/(?:€|EUR)$/i, "").trimEnd();
    if (unit === "%") raw = raw.replace(/%$/, "").trimEnd();
    if (unit === "ans") raw = raw.replace(/ans?$/i, "").trimEnd();
    if (unit?.startsWith("€") && /^\d{1,3}(?:\.\d{3})+,\d{1,2}$/.test(raw)) raw = raw.replaceAll(".", "");
    if (unit?.startsWith("€") && /^\d{1,3}(?:,\d{3})+\.\d{1,2}$/.test(raw)) raw = raw.replaceAll(",", "");
    return format(raw);
  }

  // Le focus n'est utile que si une partie du tableau est hors champ.
  // Observer la table et son conteneur couvre aussi les onglets réaffichés.
  const tableAreas = ".table-container, .lc-table, .statement";
  const tableSizes = new ResizeObserver(entries => {
    for (const entry of entries) {
      const node = entry.target;
      if (!node.isConnected) {
        tableSizes.unobserve(node);
        continue;
      }
      const area = node.closest(tableAreas);
      if (!area) continue;
      // Sur grand écran les 11 colonnes peuvent tenir, mais les années
      // restent à faire défiler. Garder la zone accessible au clavier.
      const horizontal = area.scrollWidth > area.clientWidth + 1;
      const vertical = area.scrollHeight > area.clientHeight + 1 &&
        /auto|scroll/.test(getComputedStyle(area).overflowY);
      if (area.clientWidth && (horizontal || vertical)) {
        const title = area.querySelector("h3, caption")?.textContent.trim() ||
          [...area.querySelectorAll("thead th")].slice(0, 3).map(th => th.textContent.trim()).join(", ");
        area.tabIndex = 0;
        area.setAttribute("role", "region");
        const axis = horizontal && vertical ? "dans les deux sens" : horizontal ? "horizontalement" : "verticalement";
        area.setAttribute("aria-label", "Tableau à faire défiler " + axis + (title ? " · " + title : ""));
      } else if (area.hasAttribute("data-scroll-table")) {
        area.removeAttribute("tabindex");
        area.removeAttribute("role");
        area.removeAttribute("aria-label");
      }
      area.toggleAttribute("data-scroll-table", area.tabIndex === 0);
    }
  });
  function prepare(root) {
    const tables = root.matches("table") ? [root] : root.querySelectorAll("table");
    for (const table of tables) {
      const area = table.closest(tableAreas);
      if (!area) continue;
      tableSizes.observe(area);
      tableSizes.observe(table);
    }
    const inputs = root.matches("input[type=number]") ? [root] : root.querySelectorAll("input[type=number]");
    for (const el of inputs) {
      if (el.closest("#vc-budget, #vc-demo")) continue; // Validation native et valueAsNumber.
      el.type = "text";
      el.dataset.grouped = "true";
      el.inputMode = "decimal";
      el.value = format(el.value);
      if (el.closest("#inputs-quick")) {
        el.classList.toggle("wide-number", el.value.length >= 10);
        el.enterKeyHint = el.dataset.field === "rate" ? "done" : "next";
        if (el.dataset.field === "years") el.inputMode = "numeric";
      }
    }
  }
  new MutationObserver((records) => {
    for (const r of records)
      for (const n of r.addedNodes)
        if (n.nodeType === 1 && n.namespaceURI === "http://www.w3.org/1999/xhtml") prepare(n);
  }).observe(document.body, { childList: true, subtree: true });
  prepare(document.body);
  document.addEventListener("input", (e) => {
    const el = e.target;
    if (el.dataset.grouped === "true") {
      const pos = el.selectionStart,
        count = el.value.slice(0, pos).replace(/\s/g, "").length;
      const unit = el.closest("#rent-helper") ? "€" : el.dataset.unit;
      const val = el.closest("#settings-panel") ? projectNumber(el.value, unit) : format(el.value);
      if (val !== el.value) {
        el.value = val;
        let i = 0,
          n = 0;
        while (i < val.length && n < count) {
          if (!/\s/.test(val[i])) n++;
          i++;
        }
        el.setSelectionRange(i, i);
      }
    }
  }, true); // Formater avant de synchroniser les deux vues du projet.

  $("export-project").addEventListener("click", () => {
    try {
      if (!app.applySettings()) return;
      // Éviter de relire une sauvegarde périmée lorsque le quota local est épuisé.
      window.LolaStorage.exportProject(app.projectData());
    } catch (error) {
      alert(error.message);
    }
  });
  $("import-project-button").addEventListener("click", () => $("import-project").click());
  $("import-project").addEventListener("change", async (e) => {
    try {
      const file = e.target.files[0];
      if (!file) return;
      if (file.size > 2 * 1024 * 1024) throw Error("Fichier trop volumineux");
      // Le lecteur partagé vérifie le format et sa version avant toute confirmation.
      // Il accepte les anciens objets bruts, ainsi que les enveloppes data et state.
      const content = await file.text();
      let project;
      try {
        project = window.LolaStorage.parseImport(content);
      } catch (error) {
        if (error.code === "LOLA_LIBRARY") return window.LolaProjects.importCopies(content);
        throw error;
      }
      const { data } = project;
      if (!data.inputs || typeof data.inputs !== "object" || Array.isArray(data.inputs))
        throw Error("Projet LOLA invalide");
      if (confirm("Remplacer le brouillon actuel par ce projet ? Les simulations nommées restent intactes."))
        app.openProject(data);
    } catch (err) {
      alert(err.message);
    } finally {
      e.target.value = "";
    }
  });
  document.addEventListener(
    "toggle",
    (e) => {
      if (e.target.open && e.target.querySelector(".chart-container"))
        requestAnimationFrame(() => window.LolaCharts?.render(app.state));
    },
    true,
  );
  window.LolaInterface = { projectNumber, version: "13.0.0" };
});
