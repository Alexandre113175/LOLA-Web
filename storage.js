/* =========================================================
   LOLA — IMMOBILIER & PATRIMOINE
   Sauvegarde locale et gestion des simulations
   Web V1.0
   ========================================================= */

(function () {

    "use strict";

    /* =====================================================
       01 — CONFIGURATION
       ===================================================== */

    const VERSION = 1;

    const PREFIX = "lola.web.";

    const KEYS = {

        current: PREFIX + "current",

        projects: PREFIX + "projects",

        profile: PREFIX + "taxProfile",
        preferences: PREFIX + "preferences"

    };

    const MAX_PROJECTS = 100;

    const MAX_FILE_SIZE = 2 * 1024 * 1024;

    const SAVE_DELAY = 350;

    let saveTimer = null;

    let pendingState = null;

    let lastError = null;

    let memory = new Map();


    /* =====================================================
       02 — OUTILS GÉNÉRAUX
       ===================================================== */

    function clone(value) {

        if (value === undefined) return undefined;

        return JSON.parse(JSON.stringify(value));
    }

    function isObject(value) {

        return value !== null &&
            typeof value === "object" &&
            !Array.isArray(value);
    }

    function now() {

        return new Date().toISOString();
    }

    function uniqueId() {

        if (window.crypto?.randomUUID) {

            return window.crypto.randomUUID();
        }

        return Date.now().toString(36) +
            "-" +
            Math.random().toString(36).slice(2);
    }

    function cleanName(name) {

        return String(name || "Nouveau projet")

            .trim()

            .slice(0, 100) ||

            "Nouveau projet";
    }

    function emit(name, detail = {}) {

        window.dispatchEvent(

            new CustomEvent(

                "lola:storage:" + name,

                { detail }

            )

        );
    }

    function reportError(error) {

        lastError = error.message || String(error);

        console.warn(

            "LOLA — Sauvegarde",

            lastError

        );

        emit("error", {

            message: lastError

        });
    }


    /* =====================================================
       03 — VALIDATION ET SÉCURITÉ DES DONNÉES
       ===================================================== */

    function sanitize(value, depth = 0) {

        if (depth > 20) {

            throw new Error(

                "Structure de données trop complexe."

            );
        }

        if (value === null) return null;

        if (typeof value === "number") {

            return Number.isFinite(value)
                ? value
                : null;
        }

        if (typeof value === "boolean") {

            return value;
        }

        if (typeof value === "string") {

            return value.slice(0, 10000);
        }

        if (Array.isArray(value)) {

            if (value.length > 10000) {

                throw new Error(

                    "Tableau de données trop volumineux."

                );
            }

            return value.map(

                item => sanitize(item, depth + 1)

            );
        }

        if (isObject(value)) {

            const result = {};

            for (const key of Object.keys(value)) {

                if (

                    key === "__proto__" ||

                    key === "constructor" ||

                    key === "prototype"

                ) continue;

                if (

                    typeof value[key] === "function" ||

                    value[key] === undefined

                ) continue;

                result[key] = sanitize(

                    value[key],

                    depth + 1

                );
            }

            return result;
        }

        return null;
    }

    function extractState(state) {

        if (!isObject(state)) {

            throw new Error(

                "Les hypothèses du projet sont invalides."

            );
        }

        // Ne sauvegarde pas les résultats calculés.
        // Ils seront recalculés à chaque ouverture.

        const excluded = new Set([

            "result",

            "results",

            "strategyResult",

            "projection",

            "computed",

            "charts",

            "cache",

            "loading",

            "error"

        ]);

        const data = {};

        for (const key of Object.keys(state)) {

            if (excluded.has(key)) continue;

            if (

                typeof state[key] === "function" ||

                state[key] === undefined

            ) continue;

            data[key] = state[key];
        }

        return sanitize(data);
    }

    function validateState(state) {

        if (!isObject(state)) {

            throw new Error(

                "Le fichier ne contient pas de simulation valide."

            );
        }

        const clean = extractState(state);

        if (!Object.keys(clean).length) {

            throw new Error(

                "La simulation est vide."

            );
        }

        return clean;
    }

    function merge(defaults, saved) {

        if (!isObject(defaults)) {

            return saved === undefined

                ? clone(defaults)

                : clone(saved);
        }

        const result = clone(defaults);

        if (!isObject(saved)) return result;

        for (const key of Object.keys(defaults)) {

            if (!Object.prototype.hasOwnProperty.call(

                saved, key

            )) continue;

            const original = defaults[key];

            const incoming = saved[key];

            if (isObject(original)) {

                result[key] = merge(

                    original,

                    incoming

                );

            } else if (Array.isArray(original)) {

                if (Array.isArray(incoming)) {

                    result[key] = clone(incoming);
                }

            } else if (original === null) {

                result[key] = clone(incoming);

            } else if (

                typeof original === typeof incoming

            ) {

                result[key] = clone(incoming);
            }
        }

        return result;
    }


    /* =====================================================
       04 — ACCÈS AU STOCKAGE LOCAL
       ===================================================== */

    function available() {

        try {

            const testKey = PREFIX + "test";

            localStorage.setItem(testKey, "1");

            localStorage.removeItem(testKey);

            return true;

        } catch {

            return false;
        }
    }

    function read(key, fallback = null) {

        try {

            const raw = localStorage.getItem(key);

            if (raw !== null) {

                return JSON.parse(raw);
            }

        } catch (error) {

            reportError(error);
            if (key === KEYS.projects) {
                throw new Error("Lecture des simulations impossible. Aucune modification effectuée.");
            }
        }

        if (key !== KEYS.projects && memory.has(key)) {

            return clone(memory.get(key));
        }

        return clone(fallback);
    }

    function write(key, value) {

        const safe = sanitize(value);

        // Une simulation nommée doit avoir été écrite sur disque avant
        // d’être annoncée dans la liste, même lors du premier enregistrement.
        if (key !== KEYS.projects) memory.set(key, clone(safe));

        try {

            localStorage.setItem(

                key,

                JSON.stringify(safe)

            );

            lastError = null;

            return true;

        } catch (error) {

            reportError(error);

            return false;
        }
    }

    function remove(key) {

        memory.delete(key);

        try {

            localStorage.removeItem(key);

            return true;

        } catch (error) {

            reportError(error);

            return false;
        }
    }


    /* =====================================================
       05 — PROJET EN COURS
       ===================================================== */

    function save(state) {

        try {

            const data = extractState(state);

            const record = {

                format: "LOLA",

                version: VERSION,

                updatedAt: now(),

                data

            };

            const persisted = write(

                KEYS.current,

                record

            );

            emit("saved", {

                updatedAt: record.updatedAt,

                persisted

            });

            return persisted;

        } catch (error) {

            reportError(error);

            return false;
        }
    }

    function load(defaults) {

        const record = read(KEYS.current);

        if (!record) {

            return defaults === undefined

                ? null

                : clone(defaults);
        }

        try {

            if (record.version != null && (!Number.isInteger(record.version) || record.version < 0 || record.version > VERSION)) {

                throw new Error(

                    "Cette simulation utilise une version plus récente de LOLA."

                );
            }

            const data = validateState(

                record.data || record

            );

            return defaults === undefined

                ? data

                : merge(defaults, data);

        } catch (error) {

            reportError(error);

            return defaults === undefined

                ? null

                : clone(defaults);
        }
    }

    function hasSavedProject() {

        return read(KEYS.current) !== null;
    }

    function lastSavedAt() {

        return read(KEYS.current)?.updatedAt || null;
    }

    function reset() {

        clearTimeout(saveTimer);

        pendingState = null;

        const removed = remove(KEYS.current);

        emit("reset");

        return removed;
    }


    /* =====================================================
       06 — SAUVEGARDE AUTOMATIQUE
       ===================================================== */

    function autoSave(state) {

        try {

            pendingState = extractState(state);

            clearTimeout(saveTimer);

            saveTimer = setTimeout(

                flush,

                SAVE_DELAY

            );

            emit("pending");

        } catch (error) {

            reportError(error);
        }
    }

    function flush() {

        clearTimeout(saveTimer);

        if (pendingState === null) return;

        const state = pendingState;

        pendingState = null;

        return save(state);
    }

    window.addEventListener(

        "pagehide",

        flush

    );

    document.addEventListener(

        "visibilitychange",

        () => {

            if (document.visibilityState === "hidden") {

                flush();
            }
        }

    );


    /* =====================================================
       07 — BIBLIOTHÈQUE DE SIMULATIONS
       ===================================================== */

    function getProjects() {

        const projects = read(

            KEYS.projects,

            []

        );

        // Éviter de réécrire une bibliothèque corrompue en perdant les entrées illisibles.
        if (!Array.isArray(projects) || !projects.every(project =>
            isObject(project) &&
            typeof project.id === "string" && project.id &&
            isObject(project.data)
        ) || new Set(projects.map(project => project.id)).size !== projects.length) {
            throw new Error("Simulations locales illisibles. Aucun enregistrement modifié.");
        }
        return projects;
    }

    function listProjects({ summary = false } = {}) {

        return getProjects()

            .map(project => ({

                id: project.id,

                name: project.name,

                createdAt: project.createdAt,

                updatedAt: project.updatedAt,

                // Lecture facultative en une passe, sans charger le foyer dans la liste.
                ...(summary ? {
                    city: String(project.data.inputs?.city || ""),
                    dossier: project.data.dossier || null,
                    price: Number(project.data.inputs?.price) || null
                } : {})

            }))

            .sort(

                (a, b) =>

                    String(b.updatedAt).localeCompare(

                        String(a.updatedAt)

                    )

            );
    }

    function saveProject(name, state, existingId = null) {

        const projects = getProjects();

        const data = validateState(state);

        const index = projects.findIndex(

            project => project.id === existingId

        );

        if (

            index < 0 &&

            projects.length >= MAX_PROJECTS

        ) {

            throw new Error(

                "La limite de simulations enregistrées est atteinte."

            );
        }

        const record = {

            id: index >= 0

                ? projects[index].id

                : uniqueId(),

            name: cleanName(name),

            createdAt: index >= 0

                ? projects[index].createdAt

                : now(),

            updatedAt: now(),

            version: VERSION,

            data

        };

        if (index >= 0) {

            projects[index] = record;

        } else {

            projects.push(record);
        }

        const persisted = write(

            KEYS.projects,

            projects

        );

        emit("projects-changed", {

            persisted

        });

        return {

            ...clone(record),

            persisted

        };
    }

    function loadProject(id, defaults) {

        const project = getProjects().find(

            item => item.id === id

        );

        if (!project) return null;

        const data = validateState(project.data);

        return defaults === undefined

            ? data

            : merge(defaults, data);
    }

    function renameProject(id, name) {

        const projects = getProjects();

        const project = projects.find(

            item => item.id === id

        );

        if (!project) return false;

        project.name = cleanName(name);

        project.updatedAt = now();

        const persisted = write(

            KEYS.projects,

            projects

        );

        emit("projects-changed", {

            persisted

        });

        return persisted;
    }

    function duplicateProject(id, name) {

        const project = getProjects().find(

            item => item.id === id

        );

        if (!project) return null;

        return saveProject(

            name || project.name + " — Copie",

            project.data

        );
    }

    function deleteProject(id) {

        const projects = getProjects();

        const remaining = projects.filter(

            project => project.id !== id

        );

        if (remaining.length === projects.length) {

            return false;
        }

        const persisted = write(

            KEYS.projects,

            remaining

        );

        emit("projects-changed", {

            persisted

        });

        return persisted;
    }


    /* =====================================================
       08 — EXPORTATION DES SIMULATIONS
       ===================================================== */

    function createExport(state, name = "Projet immobilier") {

        return {

            application: "LOLA",

            format: "lola-project",

            version: VERSION,

            name: cleanName(name),

            exportedAt: now(),

            data: validateState(state)

        };
    }

    function downloadJSON(data, filename) {

        const content = JSON.stringify(

            data,

            null,

            2

        );

        const blob = new Blob(

            [content],

            {

                type: "application/json;charset=utf-8"

            }

        );

        if (blob.size > MAX_FILE_SIZE) {
            throw Error("Export supérieur à 2 Mo. Exportez les simulations en plusieurs fichiers.");
        }
        const url = URL.createObjectURL(blob);

        const anchor = document.createElement("a");

        anchor.href = url;

        anchor.download = filename;

        document.body.appendChild(anchor);

        anchor.click();

        anchor.remove();

        setTimeout(

            () => URL.revokeObjectURL(url),

            1000

        );
    }

    function safeFilename(name) {

        return cleanName(name)

            .normalize("NFD")

            .replace(/[\u0300-\u036f]/g, "")

            .replace(/[^a-zA-Z0-9_-]+/g, "-")

            .replace(/^-+|-+$/g, "")

            .toLowerCase() ||

            "projet";
    }

    function exportProject(

        state,

        name = "Projet immobilier"

    ) {

        const record = createExport(

            state,

            name

        );

        const date = now().slice(0, 10);

        downloadJSON(

            record,

            "LOLA-" +

                safeFilename(name) +

                "-" +

                date +

                ".json"

        );

        emit("exported", {

            name: record.name

        });

        return record;
    }

    // Les archives de simulations utilisent le format historique v1. Les
    // anciennes clés current et preferences ne sont jamais restaurées.
    function transferItem(item) {
        if (!isObject(item) || !isObject(item.data?.inputs) ||
            typeof item.name !== "string" || !item.name.trim()) {
            throw Error("Simulation absente ou mal formée dans le fichier.");
        }
        if (item.version != null && (!Number.isInteger(item.version) ||
            item.version < 0 || item.version > VERSION)) {
            throw Error("Version de simulation incompatible avec LOLA.");
        }
        const data = validateState(item.data);
        if (!Number.isFinite(data.inputs.price) || data.inputs.price <= 0) {
            throw Error("Une simulation ne contient pas de prix d’achat valide.");
        }
        return { name: cleanName(item.name), version: VERSION, data };
    }

    function createLibrary(items) {
        if (!Array.isArray(items) || !items.length || items.length > MAX_PROJECTS) {
            throw Error("Choisissez entre 1 et " + MAX_PROJECTS + " simulations.");
        }
        return {
            application: "LOLA",
            format: "lola-library",
            version: VERSION,
            exportedAt: now(),
            projects: items.map(transferItem)
        };
    }

    function exportLibrary(ids) {
        const projects = getProjects();
        const selected = ids === undefined ? projects : ids.map(id => projects.find(p => p.id === id));
        if (selected.some(p => !p) || new Set(selected).size !== selected.length) {
            throw Error("La sélection a changé. Rouvrez Mes simulations.");
        }
        const record = createLibrary(selected);
        downloadJSON(record, "LOLA-simulations-" + now().slice(0, 10) + ".json");
        return record;
    }

    // Lit aussi les anciens projets individuels sans toucher au brouillon.
    function parseTransfer(content) {
        if (typeof content !== "string" || new Blob([content]).size > MAX_FILE_SIZE) {
            throw Error("Sélectionnez un fichier JSON de 2 Mo maximum.");
        }
        let record;
        try {
            record = JSON.parse(content);
        } catch {
            throw Error("Fichier JSON illisible. Sélectionnez une sauvegarde LOLA.");
        }
        if (record?.format !== "lola-library") {
            if (record?.format && !["LOLA", "lola-project"].includes(record.format)) {
                throw Error("Format de sauvegarde non reconnu.");
            }
            return [transferItem(parseImport(content))];
        }
        if (record.application !== "LOLA" || !Number.isInteger(record.version) ||
            record.version < 0 || record.version > VERSION) {
            throw Error("Version ou origine de bibliothèque incompatible.");
        }
        return createLibrary(record.projects).projects;
    }

    // L'ordre des propriétés d'un objet JSON n'est pas significatif. L'ordre
    // des tableaux (notamment les échéances de travaux) est en revanche conservé.
    function canonical(data) {
        return JSON.stringify(data, (_, value) => isObject(value)
            ? Object.fromEntries(Object.keys(value).sort().map(key => [key, value[key]]))
            : value);
    }

    const nameOrder = new Intl.Collator("fr", { sensitivity: "base" });
    const namesMatch = (a, b) => nameOrder.compare(a, b) === 0;

    function planImport(items, existing = getProjects()) {
        const taken = existing.map(p => ({ name: cleanName(p.name), data: p.data }));
        return createLibrary(items).projects.map(item => {
            const original = item.name;
            let name = original;
            let copy = 1;
            let signature;
            while (true) {
                const matches = taken.filter(p => namesMatch(p.name, name));
                if (!matches.length) break;
                signature ??= canonical(item.data);
                if (matches.some(p => (p.signature ??= canonical(p.data)) === signature)) {
                    return { ...item, name, original, duplicate: true };
                }
                const suffix = " (" + (++copy) + ")";
                name = original.slice(0, 100 - suffix.length).trimEnd() + suffix;
            }
            taken.push({ name, data: item.data, signature });
            return { ...item, name, original, duplicate: false };
        });
    }

    // Une seule écriture après la validation de tout le lot. Relecture au
    // dernier moment pour refuser un conflit apparu pendant la prévisualisation.
    function addProjects(selection) {
        const items = createLibrary(selection).projects;
        const existing = getProjects();
        if (existing.length + items.length > MAX_PROJECTS) {
            throw Error("Limite de " + MAX_PROJECTS + " simulations. Réduisez la sélection.");
        }
        const timestamp = now();
        const added = [];
        for (const item of items) {
            if (existing.concat(added).some(p => namesMatch(cleanName(p.name), item.name))) {
                throw Error("Ce nom vient d’être utilisé. Relisez le fichier avant de continuer.");
            }
            added.push({ ...item, id: uniqueId(), createdAt: timestamp, updatedAt: timestamp });
        }
        const persisted = write(KEYS.projects, existing.concat(added));
        if (persisted) emit("projects-changed", { persisted });
        return {
            persisted,
            count: persisted ? added.length : 0,
            ids: persisted ? added.map(p => p.id) : []
        };
    }

    /* =====================================================
       09 — IMPORTATION DES SIMULATIONS
       ===================================================== */

    function parseImport(content) {

        if (typeof content !== "string") {

            throw new Error(

                "Le contenu du fichier est invalide."

            );
        }

        if (content.length > MAX_FILE_SIZE) {

            throw new Error(

                "Le fichier dépasse la taille maximale autorisée."

            );
        }

        let record;

        try {

            record = JSON.parse(content);

        } catch {

            throw new Error(

                "Le fichier sélectionné n'est pas un fichier JSON valide."

            );
        }

        if (!isObject(record)) {

            throw new Error(

                "Format de simulation non reconnu."

            );
        }

        if (record.version != null && (!Number.isInteger(record.version) || record.version < 0 || record.version > VERSION)) {

            throw new Error(

                "Ce fichier nécessite une version plus récente de LOLA."

            );
        }

        if (record.format === "lola-library") {
            const error = new Error("Utilisez Mes simulations pour importer ces copies.");
            error.code = "LOLA_LIBRARY";
            throw error;
        }

        if (

            record.application &&

            record.application !== "LOLA"

        ) {

            throw new Error(

                "Ce fichier ne provient pas de LOLA."

            );
        }

        const data = record.data ||

            record.state ||

            record;

        return {

            name: cleanName(record.name),

            data: validateState(data),

            version: VERSION

        };
    }

    async function readFile(file) {

        if (!file) {

            throw new Error(

                "Aucun fichier sélectionné."

            );
        }

        if (file.size > MAX_FILE_SIZE) {

            throw new Error(

                "Le fichier dépasse 2 Mo."

            );
        }

        return file.text();
    }

    async function importProject(file, defaults) {

        const content = typeof file === "string"

            ? file

            : await readFile(file);

        const record = parseImport(content);

        const data = defaults === undefined

            ? record.data

            : merge(defaults, record.data);

        emit("imported", {

            name: record.name

        });

        return data;
    }

    async function importLibrary(file) {
        const content = typeof file === "string" ? file : await readFile(file);
        const items = planImport(parseTransfer(content)).filter(p => !p.duplicate);
        return items.length ? addProjects(items) : { count: 0, persisted: true, ids: [] };
    }

    function chooseFile() {

        return new Promise((resolve, reject) => {

            const input = document.createElement("input");

            input.type = "file";

            input.accept = ".json,application/json";

            input.style.display = "none";

            document.body.appendChild(input);

            input.addEventListener(

                "change",

                () => {

                    const file = input.files?.[0];

                    input.remove();

                    resolve(file || null);
                },

                { once: true }

            );

            input.addEventListener(

                "cancel",

                () => {

                    input.remove();

                    resolve(null);
                },

                { once: true }

            );

            try {

                input.click();

            } catch (error) {

                input.remove();

                reject(error);
            }

        });
    }


    /* =====================================================
       10 — PRÉFÉRENCES D'AFFICHAGE
       ===================================================== */

    function loadPreferences(defaults = {}) {

        const saved = read(

            KEYS.preferences,

            {}

        );

        return {

            ...clone(defaults),

            ...sanitize(saved || {})

        };
    }

    function savePreferences(preferences) {

        if (!isObject(preferences)) return false;

        const current = loadPreferences();

        const next = {

            ...current,

            ...sanitize(preferences)

        };

        return write(

            KEYS.preferences,

            next

        );
    }

    function resetPreferences() {

        return remove(KEYS.preferences);
    }


    /* =====================================================
       11 — INFORMATIONS DE SAUVEGARDE
       ===================================================== */

    function status() {

        return {

            available: available(),

            pending: pendingState !== null,

            saved: hasSavedProject(),

            lastSavedAt: lastSavedAt(),

            projectCount: getProjects().length,

            error: lastError

        };
    }

    function updateStatus(message) {

        const node = document.getElementById(

            "settings-save-status"

        );

        if (!node) return;

        node.textContent = message;
    }

    window.addEventListener(

        "lola:storage:pending",

        () => {

            updateStatus(

                "Enregistrement en cours…"

            );
        }

    );

    window.addEventListener(

        "lola:storage:saved",

        event => {

            if (!event.detail.persisted) {

                updateStatus(

                    "Sauvegarde locale indisponible"

                );

                return;
            }

            const time = new Date(

                event.detail.updatedAt

            ).toLocaleTimeString(

                "fr-FR",

                {

                    hour: "2-digit",

                    minute: "2-digit"

                }

            );

            updateStatus(

                "Hypothèses enregistrées à " + time

            );
        }

    );

    window.addEventListener(

        "lola:storage:error",

        () => {

            updateStatus(

                "Sauvegarde indisponible — export conseillé"

            );
        }

    );


    /* =====================================================
       12 — SUPPRESSION DES DONNÉES
       ===================================================== */

    function clearAll() {

        clearTimeout(saveTimer);

        pendingState = null;

        const results = [

            remove(KEYS.current),

            remove(KEYS.projects),

            remove(KEYS.profile),
            remove(KEYS.preferences)

        ];

        emit("cleared");

        return results.every(Boolean);
    }


    /* =====================================================
       13 — INTERFACE PUBLIQUE
       ===================================================== */

    window.LolaStorage = {

        version: VERSION,
        projectLimit: MAX_PROJECTS,

        available,

        status,

        save,

        load,

        reset,

        autoSave,

        flush,

        hasSavedProject,

        lastSavedAt,

        listProjects,

        saveProject,

        loadProject,

        renameProject,

        duplicateProject,

        deleteProject,

        createExport,

        exportProject,

        importProject,

        createLibrary,
        exportLibrary,
        parseTransfer,
        planImport,
        addProjects,

        importLibrary,

        parseImport,

        chooseFile,

        loadPreferences,

        savePreferences,

        resetPreferences,

        // Une seule référence volontaire. Jamais jointe à la bibliothèque ou à ses exports.
        loadProfile: () => read(KEYS.profile),
        saveProfile: household => write(KEYS.profile, household),
        forgetProfile: () => remove(KEYS.profile),
        clearAll,

        merge,

        validateState,

        // Alias pour faciliter l'intégration.

        saveState: save,

        loadState: load,

        clear: reset,

        export: exportProject,

        import: importProject

    };

})();
