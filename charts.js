
/* =========================================================
   LOLA — IMMOBILIER & PATRIMOINE
   Moteur graphique SVG natif
   Web V1.0
   ========================================================= */

(function () {

    "use strict";

    /* =====================================================
       01 — CONFIGURATION VISUELLE
       ===================================================== */

    const NS = "http://www.w3.org/2000/svg";

    const PALETTES = {

        neutral: {
            primary: "#244B3D",
            secondary: "#B39A6D",
            tertiary: "#819B91",
            negative: "#B66B65"
        },

        paris: {
            primary: "#253C55",
            secondary: "#B79B69",
            tertiary: "#8799AD",
            negative: "#B66B65"
        },

        toulouse: {
            primary: "#874D3C",
            secondary: "#B99A70",
            tertiary: "#789386",
            negative: "#A65353"
        },

        montpellier: {
            primary: "#416B65",
            secondary: "#C2A66E",
            tertiary: "#93B4A5",
            negative: "#B66B65"
        },

        london: {
            primary: "#263E4C",
            secondary: "#B69B69",
            tertiary: "#8099A8",
            negative: "#B66B65"
        },

        geneva: {
            primary: "#2E514C",
            secondary: "#A99166",
            tertiary: "#8AA9A2",
            negative: "#B66B65"
        }

    };

    let currentState = null;

    let resizeFrame = null;

    let chartCounter = 0;

    const observed = new Set();

    const euro = new Intl.NumberFormat("fr-FR", {
        style: "currency",
        currency: "EUR",
        maximumFractionDigits: 0
    });

    const compact = new Intl.NumberFormat("fr-FR", {
        notation: "compact",
        maximumFractionDigits: 1
    });

    const decimal = new Intl.NumberFormat("fr-FR", {
        maximumFractionDigits: 2
    });


    /* =====================================================
       02 — OUTILS GÉNÉRAUX
       ===================================================== */

    function finite(value) {

        return typeof value === "number" &&
            Number.isFinite(value);
    }

    function money(value) {

        return finite(value)
            ? euro.format(value)
            : "—";
    }

    function signed(value) {

        return finite(value)
            ? (value > 0 ? "+" : "") + money(value)
            : "—";
    }

    function sum(values) {

        return values.reduce(
            (total, value) =>
                total + (finite(value) ? value : 0),
            0
        );
    }

    function mean(values) {

        return values.length
            ? sum(values) / values.length
            : 0;
    }

    function sequence(value) {

        if (
            Array.isArray(value) ||
            ArrayBuffer.isView(value)
        ) {

            return Array.from(value);
        }

        return [];
    }

    function svgElement(name, attributes = {}, content) {

        const element = document.createElementNS(NS, name);

        for (const [key, value] of Object.entries(attributes)) {

            if (value !== null && value !== undefined) {
                element.setAttribute(key, String(value));
            }
        }

        if (content !== undefined) {
            element.textContent = content;
        }

        return element;
    }

    function element(name, className, content) {

        const node = document.createElement(name);

        if (className) node.className = className;

        if (content !== undefined) {
            node.textContent = content;
        }

        return node;
    }

    function cssValue(name, fallback) {

        return getComputedStyle(document.body)
            .getPropertyValue(name)
            .trim() || fallback;
    }

    function palette(state) {

        const theme = state?.inputs?.theme || "neutral";

        return PALETTES[theme] || PALETTES.neutral;
    }

    function formatAxis(value, unit = "€") {

        if (!finite(value)) return "—";

        if (unit === "%") {
            return decimal.format(value) + " %";
        }

        return compact.format(value) + " €";
    }

    function visible(node) {

        return node &&
            node.getClientRects().length > 0 &&
            node.clientWidth > 0;
    }


    /* =====================================================
       03 — STYLE GRAPHIQUE
       ===================================================== */

    function installStyles() {

        if (document.getElementById("lola-chart-styles")) {
            return;
        }

        const style = document.createElement("style");

        style.id = "lola-chart-styles";

        style.textContent = `

            .lc-chart {
                position: relative;
                width: 100%;
                min-width: 0;
                margin: 34px 0;
                padding: 24px 0;
                border-top: 1px solid rgba(130,145,140,.25);
                color: inherit;
            }

            .lc-header {
                display: flex;
                justify-content: space-between;
                align-items: flex-start;
                flex-wrap: wrap;
                gap: 16px;
                margin-bottom: 22px;
            }

            .lc-heading {
                flex: 1;
                min-width: 180px;
            }

            .lc-title {
                margin: 0 0 7px;
                font-size: 18px;
                font-weight: 650;
                line-height: 1.4;
                letter-spacing: -.025em;
                color: inherit;
            }

            .lc-description {
                margin: 0;
                font-size: 13px;
                line-height: 1.65;
                color: inherit;
                opacity: .75;
            }

            .lc-highlight {
                text-align: right;
                min-width: 120px;
            }

            .lc-highlight-value {
                display: block;
                font-size: clamp(23px, 3vw, 34px);
                line-height: 1.15;
                font-weight: 650;
                letter-spacing: -.04em;
                font-variant-numeric: tabular-nums;
            }

            .lc-highlight-label {
                display: block;
                margin-top: 5px;
                font-size: 11px;
                color: inherit;
                opacity: .7;
            }

            .lc-plot {
                position: relative;
                width: 100%;
                min-width: 0;
                overflow: hidden;
                touch-action: pan-y;
            }

            .lc-plot svg {
                display: block;
                width: 100%;
                height: auto;
                overflow: visible;
                font-family: inherit;
            }

            .lc-axis {
                fill: currentColor;
                opacity: .7;
                font-size: 10px;
                font-variant-numeric: tabular-nums;
            }

            .lc-legend {
                display: flex;
                align-items: center;
                flex-wrap: wrap;
                gap: 10px 20px;
                margin: 16px 0 6px;
            }

            .lc-legend-item {
                display: inline-flex;
                align-items: center;
                gap: 8px;
                font-size: 12px;
                line-height: 1.5;
                color: inherit;
            }

            .lc-legend-dot {
                display: inline-block;
                width: 19px;
                height: 3px;
                border-radius: 3px;
                flex-shrink: 0;
            }

            .lc-tooltip {
                position: absolute;
                z-index: 5;
                min-width: 150px;
                max-width: calc(100% - 16px);
                pointer-events: none;
                background: #172B26;
                color: #FFFFFF;
                padding: 12px 15px;
                border-radius: 8px;
                box-shadow: 0 8px 28px rgba(0,0,0,.15);
                font-size: 12px;
                line-height: 1.5;
            }

            .lc-tooltip-title {
                font-size: 11px;
                opacity: .75;
                margin-bottom: 8px;
            }

            .lc-tooltip-row {
                display: flex;
                align-items: center;
                justify-content: space-between;
                gap: 18px;
                margin: 5px 0;
            }

            .lc-tooltip-row strong {
                white-space: nowrap;
                font-variant-numeric: tabular-nums;
            }

            .lc-note {
                font-size: 12px;
                line-height: 1.65;
                color: inherit;
                opacity: .75;
                margin: 16px 0 0;
            }

            .lc-insight {
                border-left: 2px solid currentColor;
                padding: 3px 0 3px 14px;
                margin: 22px 0 0;
                font-size: 13px;
                line-height: 1.7;
            }

            .lc-controls {
                display: flex;
                flex-wrap: wrap;
                gap: 5px;
                margin: 0 0 18px;
            }

            .lc-control {
                appearance: none;
                border: 1px solid rgba(130,145,140,.35);
                background: transparent;
                color: inherit;
                border-radius: 5px;
                padding: 8px 13px;
                font: inherit;
                font-size: 12px;
                cursor: pointer;
            }

            .lc-control.active {
                background: var(--lc-primary, #244B3D);
                color: white;
                border-color: transparent;
            }

            .lc-empty {
                padding: 25px 0;
                font-size: 13px;
                line-height: 1.6;
                opacity: .7;
            }

            .lc-data-table {
                width: 100%;
                margin-top: 16px;
                font-size: 12px;
                border-collapse: collapse;
                font-variant-numeric: tabular-nums;
            }

            .lc-data-table th,
            .lc-data-table td {
                padding: 9px 6px;
                text-align: right;
                border-bottom: 1px solid rgba(130,145,140,.2);
            }

            .lc-data-table th:first-child,
            .lc-data-table td:first-child {
                text-align: left;
            }

            .lc-data-details {
                margin-top: 18px;
                font-size: 12px;
            }

            .lc-data-details summary {
                cursor: pointer;
            }

            .lc-table-scroll {
                overflow-x: auto;
            }

            @media (max-width: 600px) {

                .lc-chart {
                    margin: 24px 0;
                    padding: 20px 0;
                }

                .lc-header {
                    gap: 12px;
                }

                .lc-heading {
                    min-width: 100%;
                }

                .lc-title {
                    font-size: 16px;
                }

                .lc-highlight {
                    text-align: left;
                }

                .lc-legend {
                    gap: 8px 14px;
                }

                .lc-legend-item {
                    font-size: 11px;
                }

                .lc-description,
                .lc-insight {
                    font-size: 12px;
                }

            }

            @media print {

                .lc-chart {
                    break-inside: avoid;
                }

                .lc-tooltip,
                .lc-controls {
                    display: none !important;
                }

            }

        `;

        document.head.appendChild(style);
    }


    /* =====================================================
       04 — CONTENEURS ET RESPONSIVE
       ===================================================== */

    const observer = typeof ResizeObserver !== "undefined"

        ? new ResizeObserver(() => {

            cancelAnimationFrame(resizeFrame);

            resizeFrame = requestAnimationFrame(() => {

                if (currentState) {
                    render(currentState);
                }
            });

        })

        : null;

    function observe(node) {

        if (!observer || observed.has(node)) return;

        observer.observe(node);

        observed.add(node);
    }

    function cleanupObservers() {

        for (const node of observed) {

            if (!node.isConnected) {

                observer?.unobserve(node);

                observed.delete(node);
            }
        }
    }

    function container(id, parentId, afterId = null) {

        let node = document.getElementById(id);

        if (!node) {

            const parent = document.getElementById(parentId);

            if (!parent) return null;

            node = element("div", "chart-container");

            node.id = id;

            const anchor = afterId
                ? document.getElementById(afterId)
                : null;

            if (anchor && anchor.parentNode) {

                anchor.insertAdjacentElement(
                    "afterend",
                    node
                );

            } else {

                parent.appendChild(node);
            }
        }

        return node;
    }

    function clear(node) {

        if (node) node.replaceChildren();
    }

    function empty(node, message) {

        if (!node) return;

        clear(node);

        node.appendChild(
            element("p", "lc-empty", message)
        );
    }


    /* =====================================================
       05 — ÉCHELLES ET AXES
       ===================================================== */

    function niceStep(raw) {

        if (!finite(raw) || raw <= 0) return 1;

        const magnitude = Math.pow(
            10,
            Math.floor(Math.log10(raw))
        );

        const fraction = raw / magnitude;

        let nice;

        if (fraction <= 1) nice = 1;

        else if (fraction <= 2) nice = 2;

        else if (fraction <= 2.5) nice = 2.5;

        else if (fraction <= 5) nice = 5;

        else nice = 10;

        return nice * magnitude;
    }

    function domain(values, includeZero = true) {

        const clean = values.filter(finite);

        let min = clean.length
            ? Math.min(...clean)
            : 0;

        let max = clean.length
            ? Math.max(...clean)
            : 1;

        if (includeZero) {

            min = Math.min(min, 0);

            max = Math.max(max, 0);
        }

        if (min === max) {

            const padding = Math.max(
                Math.abs(min) * .1,
                1
            );

            min -= padding;

            max += padding;
        }

        const step = niceStep((max - min) / 5);

        min = Math.floor(min / step) * step;

        max = Math.ceil(max / step) * step;

        const ticks = [];

        for (
            let value = min;
            value <= max + step * .00001;
            value += step
        ) {

            ticks.push(
                Math.abs(value) < step * .00001
                    ? 0
                    : value
            );

            if (ticks.length > 30) break;
        }

        return { min, max, ticks };
    }

    function yearTicks(max, mobile) {

        const count = mobile ? 4 : 8;

        const step = Math.max(
            1,
            Math.ceil(max / count)
        );

        const result = [];

        for (let year = 0; year <= max; year += step) {

            result.push(year);
        }

        if (result[result.length - 1] !== max) {

            const last = result[result.length - 1];

            if (max - last < step * .6 && result.length > 1) {
                result.pop();
            }

            result.push(max);
        }

        return result;
    }


    /* =====================================================
       06 — STRUCTURE COMMUNE DES GRAPHIQUES
       ===================================================== */

    function frame(node, config) {

        clear(node);

        const root = element("section", "lc-chart");

        root.style.setProperty(
            "--lc-primary",
            config.primary || "#244B3D"
        );

        const header = element("div", "lc-header");

        const heading = element("div", "lc-heading");

        heading.appendChild(
            element("h3", "lc-title", config.title)
        );

        if (config.description) {

            heading.appendChild(
                element(
                    "p",
                    "lc-description",
                    config.description
                )
            );
        }

        header.appendChild(heading);

        if (config.highlight !== undefined) {

            const highlight = element(
                "div",
                "lc-highlight"
            );

            highlight.appendChild(
                element(
                    "strong",
                    "lc-highlight-value",
                    config.highlight
                )
            );

            if (config.highlightLabel) {

                highlight.appendChild(
                    element(
                        "span",
                        "lc-highlight-label",
                        config.highlightLabel
                    )
                );
            }

            header.appendChild(highlight);
        }

        root.appendChild(header);

        const plot = element("div", "lc-plot");

        root.appendChild(plot);

        const legend = element("div", "lc-legend");

        root.appendChild(legend);

        node.appendChild(root);

        return { root, plot, legend };
    }

    function addLegend(parent, series) {

        for (const item of series) {

            const entry = element(
                "span",
                "lc-legend-item"
            );

            const dot = element(
                "span",
                "lc-legend-dot"
            );

            dot.style.background = item.color;

            entry.appendChild(dot);

            entry.appendChild(
                document.createTextNode(item.name)
            );

            parent.appendChild(entry);
        }
    }

    function addInsight(root, message) {

        if (!message) return;

        root.appendChild(
            element("p", "lc-insight", message)
        );
    }

    function addNote(root, message) {

        if (!message) return;

        root.appendChild(
            element("p", "lc-note", message)
        );
    }


    /* =====================================================
       07 — TABLEAU DES DONNÉES
       ===================================================== */

    function dataTable(root, series, unit = "€") {

        const details = element(
            "details",
            "lc-data-details"
        );

        details.appendChild(
            element(
                "summary",
                "",
                "Consulter les données du graphique"
            )
        );

        const scroll = element(
            "div",
            "lc-table-scroll"
        );

        const table = element(
            "table",
            "lc-data-table"
        );

        const head = document.createElement("thead");

        const header = document.createElement("tr");

        ["Année", ...series.map(s => s.name)]
            .forEach(label => {

                header.appendChild(
                    element("th", "", label)
                );
            });

        head.appendChild(header);

        table.appendChild(head);

        const body = document.createElement("tbody");

        const years = [...new Set(

            series.flatMap(s =>
                s.points.map(p => p.x)
            )

        )].sort((a, b) => a - b);

        const format = unit === "%"

            ? value => finite(value)
                ? decimal.format(value) + " %"
                : "—"

            : money;

        for (const year of years) {

            const row = document.createElement("tr");

            row.appendChild(
                element("td", "", String(year))
            );

            for (const item of series) {

                const point = item.points.find(
                    p => p.x === year
                );

                row.appendChild(
                    element(
                        "td",
                        "",
                        format(point?.y)
                    )
                );
            }

            body.appendChild(row);
        }

        table.appendChild(body);

        scroll.appendChild(table);

        details.appendChild(scroll);

        root.appendChild(details);
    }


    /* =====================================================
       08 — GRAPHIQUE LINÉAIRE INTERACTIF
       ===================================================== */

    function lineChart(node, config) {

        if (!visible(node)) return;

        const series = config.series

            .map(item => ({

                ...item,

                points: item.points.filter(
                    p => finite(p.x) && finite(p.y)
                )

            }))

            .filter(item => item.points.length);

        if (!series.length) {

            empty(
                node,
                "Les hypothèses ne permettent pas encore de tracer ce graphique."
            );

            return;
        }

        const width = Math.max(
            260,
            node.clientWidth
        );

        const mobile = width < 550;

        const height = mobile ? 260 : 340;

        const margin = {

            top: 24,

            right: mobile ? 12 : 25,

            bottom: 40,

            left: mobile ? 56 : 76

        };

        const plotWidth =
            width - margin.left - margin.right;

        const plotHeight =
            height - margin.top - margin.bottom;

        const { root, plot, legend } =
            frame(node, config);

        const allPoints = series.flatMap(s => s.points);

        const maxYear = Math.max(
            1,
            ...allPoints.map(p => p.x)
        );

        const range = domain(
            allPoints.map(p => p.y),
            config.includeZero !== false
        );

        const x = value =>
            margin.left + value / maxYear * plotWidth;

        const y = value =>
            margin.top +
            (range.max - value) /
            (range.max - range.min) *
            plotHeight;

        const svg = svgElement("svg", {

            viewBox: `0 0 ${width} ${height}`,

            role: "img",

            "aria-label": config.title

        });

        svg.appendChild(
            svgElement("title", {}, config.title)
        );

        const defs = svgElement("defs");

        const clipId = "lc-clip-" + (++chartCounter);

        const clip = svgElement("clipPath", {
            id: clipId
        });

        clip.appendChild(
            svgElement("rect", {

                x: margin.left,

                y: margin.top,

                width: plotWidth,

                height: plotHeight

            })
        );

        defs.appendChild(clip);

        svg.appendChild(defs);

        // Grille horizontale et axe vertical.

        for (const tick of range.ticks) {

            svg.appendChild(
                svgElement("line", {

                    x1: margin.left,

                    x2: width - margin.right,

                    y1: y(tick),

                    y2: y(tick),

                    stroke: "currentColor",

                    "stroke-opacity":
                        tick === 0 ? .35 : .12,

                    "stroke-dasharray":
                        tick === 0 ? "none" : "3 5"

                })
            );

            svg.appendChild(
                svgElement("text", {

                    x: margin.left - 9,

                    y: y(tick) + 3,

                    "text-anchor": "end",

                    class: "lc-axis"

                }, formatAxis(tick, config.unit))
            );
        }

        // Axe temporel.

        for (const year of yearTicks(maxYear, mobile)) {

            svg.appendChild(
                svgElement("text", {

                    x: x(year),

                    y: height - 14,

                    "text-anchor": "middle",

                    class: "lc-axis"

                }, year === 0
                    ? "Achat"
                    : `${year} a.`
                )
            );
        }

        const chartLayer = svgElement("g", {

            "clip-path": `url(#${clipId})`

        });

        // Repères : fin du crédit, achat différé, horizon.

        for (const marker of config.markers || []) {

            if (
                marker.year < 0 ||
                marker.year > maxYear
            ) continue;

            chartLayer.appendChild(
                svgElement("line", {

                    x1: x(marker.year),

                    x2: x(marker.year),

                    y1: margin.top,

                    y2: height - margin.bottom,

                    stroke: marker.color || "currentColor",

                    "stroke-opacity": .45,

                    "stroke-dasharray": "4 5"

                })
            );

            const labelX = Math.min(
                width - margin.right - 5,
                Math.max(
                    margin.left + 5,
                    x(marker.year)
                )
            );

            svg.appendChild(
                svgElement("text", {

                    x: labelX,

                    y: 12,

                    class: "lc-axis",

                    "text-anchor":
                        marker.year > maxYear * .8
                            ? "end"
                            : "middle"

                }, marker.label)
            );
        }

        // Courbes et surfaces.

        for (const item of series) {

            const points = item.points;

            const path = points.map(

                (point, index) =>
                    `${index === 0 ? "M" : "L"} ` +
                    `${x(point.x)} ${y(point.y)}`

            ).join(" ");

            if (item.area) {

                const gradientId =
                    "lc-gradient-" + (++chartCounter);

                const gradient = svgElement(
                    "linearGradient",
                    {
                        id: gradientId,
                        x1: "0%",
                        y1: "0%",
                        x2: "0%",
                        y2: "100%"
                    }
                );

                gradient.appendChild(
                    svgElement("stop", {

                        offset: "0%",

                        "stop-color": item.color,

                        "stop-opacity": .18

                    })
                );

                gradient.appendChild(
                    svgElement("stop", {

                        offset: "100%",

                        "stop-color": item.color,

                        "stop-opacity": .02

                    })
                );

                defs.appendChild(gradient);

                const first = points[0];

                const last = points[points.length - 1];

                const base = y(
                    Math.max(
                        range.min,
                        Math.min(0, range.max)
                    )
                );

                chartLayer.appendChild(
                    svgElement("path", {

                        d: path +
                            ` L ${x(last.x)} ${base}` +
                            ` L ${x(first.x)} ${base} Z`,

                        fill: `url(#${gradientId})`,

                        stroke: "none"

                    })
                );
            }

            chartLayer.appendChild(
                svgElement("path", {

                    d: path,

                    fill: "none",

                    stroke: item.color,

                    "stroke-width": item.width || 2.5,

                    "stroke-linecap": "round",

                    "stroke-linejoin": "round",

                    "stroke-dasharray":
                        item.dashed ? "6 5" : null,

                    "vector-effect": "non-scaling-stroke"

                })
            );

            const last = points[points.length - 1];

            chartLayer.appendChild(
                svgElement("circle", {

                    cx: x(last.x),

                    cy: y(last.y),

                    r: 3.5,

                    fill: item.color

                })
            );
        }

        svg.appendChild(chartLayer);


        /* -------------------------------------------------
           Interaction souris, tactile et clavier
           ------------------------------------------------- */

        const cursor = svgElement("line", {

            y1: margin.top,

            y2: height - margin.bottom,

            stroke: "currentColor",

            "stroke-opacity": .4,

            "stroke-dasharray": "3 4",

            visibility: "hidden"

        });

        svg.appendChild(cursor);

        const markers = svgElement("g");

        svg.appendChild(markers);

        const hitbox = svgElement("rect", {

            x: margin.left,

            y: margin.top,

            width: plotWidth,

            height: plotHeight,

            fill: "transparent",

            tabindex: 0,

            "aria-label":
                "Utilisez les flèches pour consulter les années"

        });

        svg.appendChild(hitbox);

        plot.appendChild(svg);

        const tooltip = element("div", "lc-tooltip");

        tooltip.hidden = true;

        plot.appendChild(tooltip);

        const years = [...new Set(

            allPoints.map(p => p.x)

        )].sort((a, b) => a - b);

        let selectedIndex = years.length - 1;

        function showTooltip(year) {

            const position = x(year);

            cursor.setAttribute("x1", position);

            cursor.setAttribute("x2", position);

            cursor.setAttribute(
                "visibility",
                "visible"
            );

            markers.replaceChildren();

            tooltip.replaceChildren();

            tooltip.appendChild(
                element(
                    "div",
                    "lc-tooltip-title",
                    year === 0
                        ? "À l'acquisition"
                        : `Année ${year}`
                )
            );

            for (const item of series) {

                const point = item.points.find(
                    p => p.x === year
                );

                if (!point) continue;

                markers.appendChild(
                    svgElement("circle", {

                        cx: position,

                        cy: y(point.y),

                        r: 4.5,

                        fill: item.color,

                        stroke: "#FFFFFF",

                        "stroke-width": 1.5

                    })
                );

                const row = element(
                    "div",
                    "lc-tooltip-row"
                );

                row.appendChild(
                    element("span", "", item.name)
                );

                row.appendChild(
                    element(

                        "strong",

                        "",

                        config.unit === "%"

                            ? decimal.format(point.y) + " %"

                            : money(point.y)

                    )
                );

                tooltip.appendChild(row);
            }

            tooltip.hidden = false;

            const tooltipWidth = tooltip.offsetWidth;

            tooltip.style.left = Math.max(

                4,

                Math.min(

                    width - tooltipWidth - 4,

                    position + 12

                )

            ) + "px";

            tooltip.style.top = "18px";
        }

        function hideTooltip() {

            tooltip.hidden = true;

            cursor.setAttribute(
                "visibility",
                "hidden"
            );

            markers.replaceChildren();
        }

        hitbox.addEventListener(
            "pointermove",
            event => {

                const rect = svg.getBoundingClientRect();

                const relativeX =
                    (event.clientX - rect.left) /
                    rect.width * width;

                const targetYear =
                    (relativeX - margin.left) /
                    plotWidth * maxYear;

                selectedIndex = years.reduce(

                    (best, year, index) =>

                        Math.abs(year - targetYear) <
                        Math.abs(years[best] - targetYear)

                            ? index

                            : best,

                    0

                );

                showTooltip(years[selectedIndex]);
            }
        );

        hitbox.addEventListener(
            "pointerleave",
            hideTooltip
        );

        hitbox.addEventListener(
            "focus",
            () => showTooltip(years[selectedIndex])
        );

        hitbox.addEventListener(
            "blur",
            hideTooltip
        );

        hitbox.addEventListener(
            "keydown",
            event => {

                if (
                    event.key !== "ArrowLeft" &&
                    event.key !== "ArrowRight"
                ) return;

                event.preventDefault();

                selectedIndex = Math.max(

                    0,

                    Math.min(

                        years.length - 1,

                        selectedIndex +

                        (event.key === "ArrowRight"
                            ? 1
                            : -1)

                    )

                );

                showTooltip(years[selectedIndex]);
            }
        );

        addLegend(legend, series);

        addInsight(root, config.insight);

        addNote(root, config.note);

        dataTable(root, series, config.unit);
    }


    /* =====================================================
       09 — CONVERSION DES PROJECTIONS MENSUELLES
       ===================================================== */

    function annualPoints(values, horizon, includesInitial) {

        const source = sequence(values);

        const result = [];

        for (let year = 0; year <= horizon; year++) {

            const index = includesInitial

                ? year * 12

                : year * 12 - 1;

            if (index < 0) continue;

            const value = source[index];

            if (finite(value)) {

                result.push({
                    x: year,
                    y: value
                });
            }
        }

        return result;
    }

    function annualAverage(values, horizon) {

        const source = sequence(values);

        const result = [];

        for (let year = 1; year <= horizon; year++) {

            const period = source.slice(
                (year - 1) * 12,
                year * 12
            );

            if (period.length !== 12) break;

            result.push({

                x: year,

                y: mean(period)

            });
        }

        return result;
    }

    function annualCumulative(values, horizon, initial = 0) {

        const source = sequence(values);

        const result = [{
            x: 0,
            y: initial
        }];

        let cumulative = initial;

        for (let year = 1; year <= horizon; year++) {

            const period = source.slice(
                (year - 1) * 12,
                year * 12
            );

            if (period.length !== 12) break;

            cumulative += sum(period);

            result.push({

                x: year,

                y: cumulative

            });
        }

        return result;
    }


    /* =====================================================
       10 — ÉVOLUTION DU PATRIMOINE IMMOBILIER
       ===================================================== */

    function renderProperty(state) {

        const p = state.inputs;

        const a = state.result.result;

        const colors = palette(state);

        const node = container(

            "property-wealth-chart",

            "page-summary",

            "wealth-statement"

        );

        if (!node || !visible(node)) return;

        if (p.price <= 0) {

            clear(node);

            return;
        }

        const horizon = p.horizon;

        const property = annualPoints(
            a.value_series,
            horizon,
            false
        );

        if (finite(a.market)) {

            property.unshift({
                x: 0,
                y: a.market
            });
        }

        const balance = annualPoints(
            a.balance,
            horizon,
            true
        );

        const net = annualPoints(
            a.terminal_series,
            horizon,
            true
        );

        lineChart(node, {

            title: "Évolution du patrimoine immobilier",

            description:
                "Valeur du bien, dette restante et patrimoine net sur la durée de détention.",

            primary: colors.primary,

            highlight: money(a.exit),

            highlightLabel:
                `Valeur nette à ${horizon} ans`,

            series: [

                {

                    name: "Valeur du bien",

                    color: colors.secondary,

                    points: property,

                    dashed: true

                },

                {

                    name: "Dette restante",

                    color: colors.negative,

                    points: balance

                },

                {

                    name: "Patrimoine net",

                    color: colors.primary,

                    points: net,

                    area: true

                }

            ],

            markers: [

                {

                    year: p.years,

                    label: "Fin du crédit"

                }

            ],

            insight:
                `À ${horizon} ans, la valeur nette immobilière projetée atteint ${money(a.exit)}, après déduction de la dette restante et des éventuels frais de sortie.`,

            note:
                "Montants nominaux, avant fiscalité immobilière. La valeur nette n'est pas assimilable à l'enrichissement net."

        });

        observe(node);
    }


    /* =====================================================
       11 — ENRICHISSEMENT ET SEUIL DE RENTABILITÉ
       ===================================================== */

    function renderEnrichment(state) {

        const p = state.inputs;

        const a = state.result.result;

        const colors = palette(state);

        const node = container(

            "enrichment-chart",

            "page-summary",

            "property-wealth-chart"

        );

        if (!node || !visible(node)) return;

        if (p.price <= 0) {

            clear(node);

            return;
        }

        const terminal = sequence(a.terminal_series);

        const cf = sequence(a.cf);

        const availableYears = Math.min(

            Math.floor(cf.length / 12),

            Math.floor((terminal.length - 1) / 12)

        );

        const horizon = Math.min(

            availableYears,

            Math.max(p.horizon, p.years)

        );

        const points = [];

        let cumulative = 0;

        for (let month = 0; month <= horizon * 12; month++) {

            if (month > 0) {

                cumulative += cf[month - 1];
            }

            if (month % 12 !== 0) continue;

            if (!finite(terminal[month])) continue;

            points.push({

                x: month / 12,

                y: terminal[month] +
                    cumulative -
                    a.equity

            });
        }

        const breakEven = finite(a.be)

            ? a.be / 12

            : null;

        const markers = [

            {

                year: p.horizon,

                label: "Horizon choisi"

            }

        ];

        lineChart(node, {

            title: "À partir de quand le projet crée-t-il de la valeur ?",

            description:
                "Enrichissement net en fonction de la durée de détention.",

            primary: colors.primary,

            highlight: signed(a.gain),

            highlightLabel:
                `Gain net à ${p.horizon} ans`,

            series: [

                {

                    name: "Enrichissement net",

                    color: colors.primary,

                    points,

                    area: true

                }

            ],

            markers,

            insight: breakEven === null

                ? "Aucun premier seuil de gain nominal non négatif n'est identifié dans la projection."

                : `Le premier seuil de rentabilité nominale est atteint après ${Math.floor(a.be / 12)} an(s) et ${a.be % 12} mois. Le gain peut redevenir négatif par la suite.`,

            note:
                "Enrichissement = valeur nette terminale + cash-flows cumulés − apport initial. Le seuil ne tient pas compte du coût d'opportunité du capital."

        });

        observe(node);
    }


    /* =====================================================
       12 — CASH-FLOW ET EXTINCTION DU CRÉDIT
       ===================================================== */

    function renderCashflow(state) {

        const p = state.inputs;

        const a = state.result.result;

        const colors = palette(state);

        const node = container(

            "cashflow-evolution-chart",

            "page-summary",

            "operating-statement"

        );

        if (!node || !visible(node)) return;

        if (p.price <= 0) {

            clear(node);

            return;
        }

        const horizon = Math.min(

            Math.floor(sequence(a.cf).length / 12),

            Math.max(p.horizon, p.years + 2)

        );

        const cashflow = annualAverage(
            a.cf,
            horizon
        );

        const rental = annualAverage(
            a.rent_series,
            horizon
        );

        const service = annualAverage(
            a.service_series,
            horizon
        );

        lineChart(node, {

            title: "Évolution de la trésorerie mensuelle",

            description:
                "Moyenne mensuelle de chaque année, intégrant la vacance et les dépenses prévues.",

            primary: colors.primary,

            highlight: signed(a.cf_month),

            highlightLabel:
                "Cash-flow mensuel — année 1",

            series: [

                {

                    name: "Loyers encaissés",

                    color: colors.tertiary,

                    points: rental,

                    dashed: true

                },

                {

                    name: "Échéances bancaires",

                    color: colors.secondary,

                    points: service

                },

                {

                    name: "Cash-flow net",

                    color: colors.primary,

                    points: cashflow,

                    area: true

                }

            ],

            markers: [

                {

                    year: p.years,

                    label: "Fin du crédit"

                }

            ],

            insight: finite(a.post_cf)

                ? `Après extinction du crédit, le cash-flow mensuel moyen projeté atteint ${signed(a.post_cf)} sur la première année sans échéance.`

                : "La projection présente la trésorerie disponible pendant la période simulée.",

            note:
                "Les moyennes annuelles peuvent masquer des déficits ponctuels. Les stress tests permettent d'étudier ces besoins de liquidité."

        });

        observe(node);
    }


    /* =====================================================
       13 — AMORTISSEMENT DU CRÉDIT
       ===================================================== */

    function renderLoan(state) {

        const p = state.inputs;

        const a = state.result.result;

        const colors = palette(state);

        const node = container(

            "loan-amortization-chart",

            "analysis-performance",

            "leverage-statement"

        );

        if (!node || !visible(node)) return;

        if (a.debt <= 0) {

            clear(node);

            return;
        }

        const horizon = Math.min(

            p.years,

            Math.floor(
                (sequence(a.balance).length - 1) / 12
            )

        );

        lineChart(node, {

            title: "Amortissement du financement bancaire",

            description:
                "Capital restant dû et coût cumulé du financement.",

            primary: colors.primary,

            highlight: money(a.remaining),

            highlightLabel:
                `Dette restante à ${p.horizon} ans`,

            series: [

                {

                    name: "Capital restant dû",

                    color: colors.primary,

                    points: annualPoints(
                        a.balance,
                        horizon,
                        true
                    ),

                    area: true

                },

                {

                    name: "Capital remboursé",

                    color: colors.tertiary,

                    points: annualCumulative(
                        a.principal_series,
                        horizon
                    )

                },

                {

                    name: "Intérêts cumulés",

                    color: colors.secondary,

                    points: annualCumulative(
                        a.interest_series,
                        horizon
                    )

                },

                {

                    name: "Assurance cumulée",

                    color: colors.negative,

                    points: annualCumulative(
                        a.insurance_series,
                        horizon
                    ),

                    dashed: true

                }

            ],

            insight:
                `Sur la durée contractuelle, le coût total du crédit, frais bancaires inclus, atteint ${money(a.interest_contract + a.insurance_contract + a.bank)}.`,

            note:
                "Le capital remboursé réduit la dette et constitue du patrimoine. Les intérêts, l'assurance et les frais bancaires constituent des coûts."

        });

        observe(node);
    }


    /* =====================================================
       14 — IMMOBILIER OU PLACEMENT FINANCIER
       ===================================================== */

    function renderAlternative(state) {

        const p = state.inputs;

        const a = state.result.result;

        const alt = state.result.alternative;

        const colors = palette(state);

        const node = container(

            "alternative-wealth-chart",

            "analysis-performance",

            "alternative-statement"

        );

        if (!node || !visible(node)) return;

        if (p.price <= 0 || !alt) {

            clear(node);

            return;
        }

        const terminal = sequence(a.terminal_series);

        const cf = sequence(a.cf);

        const horizon = Math.min(

            p.horizon,

            Math.floor(cf.length / 12),

            Math.floor((terminal.length - 1) / 12)

        );

        const rate = alt.rate;

        if (!finite(rate) || rate <= -100) {

            clear(node);

            return;
        }

        const factor = Math.pow(
            1 + rate / 100,
            1 / 12
        );

        let financial = a.equity;

        let surplus = 0;

        const propertyPoints = [];

        const financialPoints = [];

        if (finite(terminal[0])) {

            propertyPoints.push({

                x: 0,

                y: terminal[0]

            });
        }

        financialPoints.push({

            x: 0,

            y: financial

        });

        for (let month = 1; month <= horizon * 12; month++) {

            const flow = cf[month - 1];

            financial =
                financial * factor +
                Math.max(-flow, 0);

            surplus =
                surplus * factor +
                Math.max(flow, 0);

            if (month % 12 !== 0) continue;

            propertyPoints.push({

                x: month / 12,

                y: terminal[month] + surplus

            });

            financialPoints.push({

                x: month / 12,

                y: financial

            });
        }

        // Contrôle de cohérence avec le moteur financier.
        // Le graphique ne doit pas afficher une comparaison
        // différente de celle du tableau de résultats.

        const lastProperty =
            propertyPoints[propertyPoints.length - 1];

        const lastFinancial =
            financialPoints[financialPoints.length - 1];

        if (

            !lastProperty ||

            !lastFinancial ||

            Math.abs(
                lastProperty.y - alt.property_wealth
            ) > .05 ||

            Math.abs(
                lastFinancial.y - alt.alternative
            ) > .05

        ) {

            empty(

                node,

                "Graphique indisponible : les séries doivent être réconciliées avec le moteur financier."

            );

            return;
        }

        lineChart(node, {

            title: "Immobilier et placement à capitaux identiques",

            description:
                `Comparaison sur ${horizon} ans avec un rendement financier annuel de ${decimal.format(rate)} %. `,

            primary: colors.primary,

            highlight: money(Math.abs(alt.difference)),

            highlightLabel:

                Math.abs(alt.difference) < .005

                    ? "Écart de patrimoine nul"

                    : alt.difference > 0

                        ? "En faveur de l'immobilier"

                        : "En faveur du placement financier",

            series: [

                {

                    name: "Stratégie immobilière",

                    color: colors.primary,

                    points: propertyPoints,

                    area: true

                },

                {

                    name: "Placement financier",

                    color: colors.secondary,

                    points: financialPoints

                }

            ],

            insight:
                "Les deux stratégies mobilisent le même apport et les mêmes efforts personnels aux mêmes dates. Les excédents immobiliers sont également capitalisés.",

            note:
                "Comparaison nominale avant fiscalité, sans équivalence supposée des risques ni de la liquidité."

        });

        observe(node);
    }


    /* =====================================================
       15 — STRATÉGIES PATRIMONIALES
       ===================================================== */

    function getStrategySeries(strategy, keys) {

        for (const key of keys) {

            const values = sequence(strategy[key]);

            if (values.length) return values;
        }

        return [];
    }

    function renderStrategyWealth(state) {

        const comparison = state.strategyResult;

        if (!comparison) return;

        const colors = palette(state);

        const node = document.getElementById(
            "strategy-wealth-chart"
        );

        if (!node || !visible(node)) return;

        if (
            state.inputs.price <= 0 ||
            state.residence.price <= 0
        ) {

            clear(node);

            return;
        }

        const A = comparison.strategies.A;

        const B = comparison.strategies[
            comparison.alternative_key
        ];

        const horizon = comparison.horizon;

        function wealthPoints(strategy) {

            if (!strategy.feasible) return [];

            let values = getStrategySeries(

                strategy,

                [
                    "wealth_series",
                    "wealth",
                    "total_wealth"
                ]

            );

            if (!values.length) {

                const assets = getStrategySeries(

                    strategy,

                    [
                        "assets",
                        "asset_series",
                        "property_series"
                    ]

                );

                const portfolio = getStrategySeries(

                    strategy,

                    [
                        "portfolio",
                        "portfolio_series",
                        "port"
                    ]

                );

                if (
                    assets.length &&
                    assets.length === portfolio.length
                ) {

                    values = assets.map(

                        (value, index) =>
                            value + portfolio[index]

                    );
                }
            }

            const points = annualPoints(
                values,
                horizon,
                true
            );

            const last = points[points.length - 1];

            if (

                !last ||

                last.x !== horizon ||

                Math.abs(
                    last.y - strategy.final_wealth
                ) > .05

            ) {

                return [];
            }

            return points;
        }

        const pointsA = wealthPoints(A);

        const pointsB = wealthPoints(B);

        if (

            (A.feasible && !pointsA.length) ||

            (B.feasible && !pointsB.length)

        ) {

            empty(

                node,

                "Les séries patrimoniales doivent être réconciliées avec les résultats du moteur financier."

            );

            return;
        }

        const difference = comparison.difference;

        lineChart(node, {

            title: "Évolution comparée du patrimoine",

            description:
                "Valeur immobilière nette et épargne financière, à ressources personnelles identiques.",

            primary: colors.primary,

            highlight: finite(difference)

                ? money(Math.abs(difference))

                : "—",

            highlightLabel:

                !finite(difference)

                    ? "Comparaison non réalisable"

                    : Math.abs(difference) < .005

                        ? "Stratégies équivalentes"

                        : difference > 0

                            ? B.name

                            : A.name,

            series: [

                {

                    name: A.name,

                    color: colors.primary,

                    points: pointsA,

                    area: true

                },

                {

                    name: B.name,

                    color: colors.secondary,

                    points: pointsB

                }

            ],

            markers:

                comparison.alternative_key === "C"

                    ? [

                        {

                            year: state.delay,

                            label: "Achat de la RP"

                        }

                    ]

                    : [],

            insight:
                "L'écart entre les courbes mesure la différence de patrimoine constitué, en tenant compte des différences d'effort financier et de leur capitalisation.",

            note:
                "Les stratégies ne respectant pas les contraintes de trésorerie sont exclues du classement patrimonial."

        });

        observe(node);
    }


    /* =====================================================
       16 — EFFORT FINANCIER DES STRATÉGIES
       ===================================================== */

    function renderStrategyBudget(state) {

        const comparison = state.strategyResult;

        if (!comparison) return;

        const colors = palette(state);

        const node = document.getElementById(
            "strategy-budget-chart"
        );

        if (!node || !visible(node)) return;

        if (
            state.inputs.price <= 0 ||
            state.residence.price <= 0
        ) {

            clear(node);

            return;
        }

        const A = comparison.strategies.A;

        const B = comparison.strategies[
            comparison.alternative_key
        ];

        const horizon = comparison.horizon;

        function budgetPoints(strategy) {

            const values = getStrategySeries(

                strategy,

                [
                    "out",
                    "outflow",
                    "outflows",
                    "monthly_outflow",
                    "monthly_costs",
                    "budget_series"
                ]

            );

            const points = annualAverage(
                values,
                horizon
            );

            if (

                !points.length ||

                Math.abs(
                    points[0].y -
                    strategy.monthly_first_year
                ) > .05 ||

                Math.abs(
                    points[points.length - 1].y -
                    strategy.monthly_last_year
                ) > .05

            ) {

                return [];
            }

            return points;
        }

        const pointsA = budgetPoints(A);

        const pointsB = budgetPoints(B);

        if (!pointsA.length || !pointsB.length) {

            empty(

                node,

                "Les séries de dépenses doivent être réconciliées avec les résultats du moteur financier."

            );

            return;
        }

        const budget = pointsA.map(point => ({

            x: point.x,

            y: comparison.budget

        }));

        lineChart(node, {

            title: "Effort financier mensuel comparé",

            description:
                "Coût net du logement et des investissements, en moyenne mensuelle de chaque année.",

            primary: colors.primary,

            highlight: money(comparison.budget),

            highlightLabel:
                "Budget mensuel commun",

            series: [

                {

                    name: A.name,

                    color: colors.primary,

                    points: pointsA

                },

                {

                    name: B.name,

                    color: colors.secondary,

                    points: pointsB

                },

                {

                    name: "Budget disponible",

                    color: colors.tertiary,

                    points: budget,

                    dashed: true

                }

            ],

            markers:

                comparison.alternative_key === "C"

                    ? [

                        {

                            year: state.delay,

                            label: "Achat de la RP"

                        }

                    ]

                    : [],

            insight:
                "Une courbe située sous le budget disponible permet de dégager une capacité d'épargne. Au-dessus, la stratégie nécessite de mobiliser des liquidités.",

            note:
                "Les apports immobiliers ponctuels ne sont pas inclus dans les dépenses mensuelles récurrentes de ce graphique."

        });

        observe(node);
    }


    /* =====================================================
       17 — RENDU CENTRALISÉ
       ===================================================== */

    function safeRender(callback, state) {

        try {

            callback(state);

        } catch (error) {

            console.error(
                "LOLA — Erreur graphique",
                callback.name,
                error
            );
        }
    }

    function render(state) {

        if (!state || !state.result) return;

        currentState = state;

        installStyles();

        cleanupObservers();

        if (state.page === "summary") {

            safeRender(renderProperty, state);

            safeRender(renderEnrichment, state);

            safeRender(renderCashflow, state);
        }

        if (

            state.page === "analysis" &&

            state.analysis === "performance"

        ) {

            safeRender(renderLoan, state);

            safeRender(renderAlternative, state);
        }

        if (state.page === "strategy") {

            safeRender(renderStrategyWealth, state);

            safeRender(renderStrategyBudget, state);
        }
    }

    window.addEventListener("resize", () => {

        cancelAnimationFrame(resizeFrame);

        resizeFrame = requestAnimationFrame(() => {

            if (currentState) {
                render(currentState);
            }
        });

    }, { passive: true });

    window.LolaCharts = {

        render,

        version: "1.0"

    };

    // Permet également le chargement du fichier après app.js.

    if (window.LolaApp?.state?.result) {

        render(window.LolaApp.state);
    }

})();
