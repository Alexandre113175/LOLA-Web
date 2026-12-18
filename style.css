/* LOLA 6.7.1 · base commune */
:root {
  --ink: #192a31;
  --muted: #53636a;
  --border: #dfdfd9;
  --surface-soft: #f2f5f3;
  --paper: #fffefa;
  --sage: #335f52;
  --gold: #967342;
  --positive: #21654f;
  --negative: #9d4038;
  --serif: Georgia, "Times New Roman", serif;
  --pad: clamp(22px, 2.55vw, 38px);
  color: var(--ink);
  background: #f6f4ee;
  font:
    15px/1.5 Manrope,
    "Segoe UI",
    system-ui,
    sans-serif;
  font-variant-numeric: tabular-nums;
  overflow-wrap: anywhere;
}
* {
  box-sizing: border-box;
}
[hidden] {
  display: none !important;
}
body,
h1,
h2,
h3,
h4,
p,
dl,
dd {
  margin: 0;
}
p,
ul,
dl {
  margin-block: 10px;
}
h1,
h2 {
  font: 400 clamp(36px, 3.8vw, 55px)/1.1 var(--serif);
  letter-spacing: -0.04em;
}
h2 {
  font-size: clamp(27px, 2.25vw, 36px);
  letter-spacing: -0.032em;
}
h3 {
  font-size: 19px;
  line-height: 1.35;
  letter-spacing: -0.025em;
  margin: 28px 0 14px;
}
h4 {
  font-size: 16px;
  margin: 20px 0 8px;
}
small,
.caption,
.field-help,
.visual-note,
.statement-note,
.section-description {
  display: block;
  font-size: 13px;
  color: var(--muted);
  line-height: 1.55;
}
a {
  color: var(--sage);
}
button,
input,
select {
  font: inherit;
  color: inherit;
  font-variant-numeric: tabular-nums;
}
button,
summary {
  cursor: pointer;
  transition:
    background 0.16s,
    color 0.16s,
    border-color 0.16s;
  touch-action: manipulation;
}
button {
  background: white;
  border: 1px solid var(--border);
  font-weight: 600;
  font-size: 14px;
  padding: 10px 15px;
  border-radius: 10px;
  min-height: 42px;
}
button:hover,
summary:hover {
  background: #ecf1ed;
  color: var(--sage);
}
button:disabled {
  opacity: 0.65;
  cursor: default;
}
:focus-visible {
  outline: 3px solid #aa7027;
  outline-offset: 3px;
}
main:focus,
[tabindex="-1"]:focus {
  outline: 0;
}
.skip {
  position: absolute;
  left: 8px;
  top: -12em;
  z-index: 15;
  background: white;
  padding: 12px;
}
.skip:focus {
  top: 8px;
}
.button-primary {
  background: var(--sage);
  color: white;
  border: none;
  padding: 14px 22px;
  min-height: 50px;
}
.button-primary:hover {
  color: white;
  background: #214a40;
}
summary {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  font-weight: 600;
  list-style: none;
  min-height: 46px;
  padding: 12px 4px;
}
summary::-webkit-details-marker {
  display: none;
}
summary:after {
  content: "";
  flex: none;
  width: 7px;
  height: 7px;
  border: solid currentColor;
  border-width: 0 1.5px 1.5px 0;
  transform: rotate(45deg);
  margin: 0 6px 4px 4px;
}
details[open] > summary:after {
  transform: rotate(225deg);
  margin: 4px 6px 0 4px;
}
details {
  border-block-start: 1px solid var(--border);
  min-width: 0;
}
details[open] {
  padding-bottom: 15px;
}
details[open] > summary {
  color: var(--sage);
}
/* Navigation principale */
.mast {
  background: var(--paper);
  border-bottom: 1px solid var(--border);
}
.mast-inner,
main,
.utilities,
.wordmark,
#spaces,
.mode-switch,
.intro,
.tool,
.overview-heading,
.section-heading,
.dialog-header,
.section-toolbar,
.cross-links {
  display: flex;
  align-items: center;
}
main {
  display: block;
  width: min(1180px, 92%);
  margin: auto;
  min-height: 80vh;
}
.mast-inner {
  width: min(1360px, 93%);
  margin: auto;
  gap: 24px;
  justify-content: space-between;
  min-height: 84px;
}
.wordmark {
  font: normal 31px var(--serif);
  letter-spacing: 0.15em;
  gap: 12px;
}
.wordmark svg {
  color: var(--gold);
}
#spaces {
  gap: clamp(14px, 2.4vw, 38px);
}
#spaces button,
.mode-switch button,
.tool,
.section-navigation button,
.analysis-navigation button {
  background: transparent;
  border: none;
  padding: 0;
  color: var(--muted);
  border-radius: 0;
}
#spaces button {
  height: 84px;
  font-size: 15px;
  border-bottom: 3px solid transparent;
  padding-top: 3px;
}
#spaces button:hover,
#spaces button.active,
.section-navigation button.active,
.analysis-navigation button.active {
  color: var(--sage);
  border-bottom-color: var(--sage);
}
.utilities {
  gap: 9px;
}
.mode-switch {
  border-radius: 24px;
  padding: 4px;
  background: #efeee8;
}
.mode-switch button {
  padding: 0 13px;
  min-height: 35px;
  font-size: 13px;
  border-radius: 20px;
}
.mode-switch button[aria-pressed="true"] {
  background: white;
  color: var(--ink);
  box-shadow: 0 1px 5px #1b2a3121;
}
.tool {
  height: 42px;
  width: 42px;
  justify-content: center;
  border: 1px solid var(--border);
  border-radius: 50%;
  color: var(--ink);
  min-height: 42px;
}
.tool:hover,
#files[open] .tool {
  background: var(--surface-soft);
}
.tool:after {
  display: none;
}
#files {
  position: relative;
  border: 0;
  padding: 0;
}
#files > div {
  position: absolute;
  right: 0;
  top: 50px;
  padding: 7px;
  width: 225px;
  background: white;
  border-radius: 14px;
  box-shadow: 0 6px 30px #19252d22;
  z-index: 10;
}
#files button {
  width: 100%;
  text-align: left;
  border: 0;
}
#reset-project,
.negative,
.kpi-loss {
  color: var(--negative);
}
#tax-summary {
  padding: 13px 0;
  border-bottom: 1px solid var(--border);
}
.intro,
#page-analysis > h1,
#page-summary > h1 {
  margin: clamp(26px, 3.2vw, 48px) 0 26px;
  justify-content: space-between;
}
#settings-save-status {
  font-size: 13px;
  color: var(--muted);
}
#settings-save-status:before {
  content: "";
  display: inline-block;
  background: #638675;
  border-radius: 50%;
  width: 7px;
  height: 7px;
  margin-right: 8px;
  vertical-align: 2px;
}
#settings-save-status[data-status="pending"]::before {
  background: var(--gold);
}
#settings-save-status[data-status="error"] {
  color: var(--negative);
}
#settings-save-status[data-status="error"]::before {
  background: currentColor;
}
#tax-summary.tax-fallback {
  color: #76432c;
  border-bottom-color: #bc8d5b;
  font-weight: 600;
}
.site-footer {
  border-top: 1px solid var(--border);
  margin: 50px 0 24px;
  padding-top: 20px;
  font-size: 13px;
  color: var(--muted);
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 7px;
}
.site-footer p {
  margin: 0 0 0 auto;
}
/* Projet · les six entrées, puis la même source de données détaillée */
#settings-panel {
  display: grid;
  grid-template-columns: minmax(0, 1.25fr) minmax(0, 1fr);
  gap: 32px clamp(25px, 3vw, 48px);
  align-items: start;
}
.paper,
#overview,
.financial-section,
#strategy-results {
  border-radius: 22px;
  box-shadow:
    0 5px 20px #25291d06,
    0 0 0 1px #2930290d;
  background: var(--paper);
  padding: var(--pad);
  min-width: 0;
}
.basics > p {
  color: var(--muted);
  font-size: 14px;
  margin: 8px 0 24px;
}
.form-grid,
.tax-grid,
.two-columns,
.diagnostic-grid,
.analysis-lead,
.acquisition-ledgers {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 20px 24px;
}
.form-field,
label,
.input-wrapper,
.tax-grid > *,
.form-grid > * {
  min-width: 0;
}
label {
  display: block;
  font-weight: 600;
  font-size: 14px;
}
.input-wrapper {
  position: relative;
}
input:not([type="checkbox"]),
select {
  display: block;
  margin-top: 7px;
  padding: 12px 14px;
  max-width: 100%;
  width: 100%;
  min-height: 47px;
  border: 1px solid #c6ccc6;
  border-radius: 10px;
  background: white;
  font-size: 16px;
  font-weight: 500;
  line-height: 1.35;
}
input:disabled,
select:disabled {
  color: var(--muted);
  background: #eaece7;
}
.input-wrapper:has(.input-unit) input {
  padding-right: 80px;
}
.input-unit {
  position: absolute;
  right: 14px;
  top: 50%;
  transform: translateY(-50%);
  font-size: 14px;
  color: var(--muted);
  pointer-events: none;
}
#inputs-quick input {
  font-size: 20px;
  font-weight: 550;
  height: 55px;
  padding-left: 17px;
  padding-right: 48px;
  background: #fcfcf9;
}
#inputs-quick input:focus,
input:focus,
select:focus {
  background: white;
  outline: 2px solid var(--sage);
  outline-offset: 1px;
}
#inputs-quick input[aria-invalid="true"],
input[aria-invalid="true"] {
  border-color: var(--negative);
}
.form-group-title,
.full-width,
.ir-full {
  grid-column: 1/-1;
}
.form-group-title {
  margin: 12px 0 -6px;
  color: var(--sage);
}
.checkbox-label {
  display: flex;
  align-items: center;
  gap: 10px;
  min-height: 44px;
}
input[type="checkbox"] {
  width: 19px;
  height: 19px;
  flex: none;
  accent-color: var(--sage);
}
.field-help {
  margin-top: 5px;
}
.options {
  grid-column: 1;
  padding: 5px 4px;
}
.options h2 {
  margin-bottom: 18px;
}
.options summary,
#tax-project {
  gap: 17px;
  padding: 18px 8px;
  display: flex;
  align-items: center;
  font-size: 16px;
}
.options svg {
  color: var(--sage);
  flex: none;
  width: 23px;
  height: 23px;
}
.options summary span,
#tax-project span {
  flex: 1;
  text-align: left;
}
.options small {
  font-weight: 400;
  margin-top: 1px;
}
.options details[open] {
  padding-bottom: 26px;
}
.options details[open] > summary {
  border-bottom: 1px solid var(--border);
  margin-bottom: 16px;
}
#tax-project {
  border-radius: 0;
  border-width: 1px 0;
  background: transparent;
  width: 100%;
}
#tax-project:hover {
  background: #ecf1ed;
}
#capex-editor {
  padding: 0;
  background: transparent;
  box-shadow: none;
}
#preview {
  grid-column: 2;
  grid-row: 1/3;
  position: sticky;
  top: 24px;
  padding: 0 0 30px;
  overflow: hidden;
  background: white;
}
.panorama {
  padding: 30px var(--pad);
  background:
    linear-gradient(95deg, #13242cef 3%, #152832c9 46%, #17283336),
    linear-gradient(0deg, #16283278, transparent),
    url("paris.jpg") center top/cover;
  color: #fff;
}
.panorama > div {
  color: #ffedce;
  font-size: 14px;
  font-weight: 600;
  margin-bottom: 28px;
}
.panorama button,
.estimate-row {
  display: flex;
  gap: 10px;
  align-items: center;
  padding: 0;
  border: 0;
  background: none;
  min-height: 34px;
  color: inherit;
}
.panorama button:hover {
  color: #ffedce;
}
.panorama strong {
  font: normal clamp(38px, 3.7vw, 56px)/1.12 var(--serif);
  letter-spacing: -0.028em;
  display: block;
  margin: 0 0 10px;
}
.panorama small {
  color: #fff;
}
#preview i,
.metric-help {
  font: 600 12px/1 system-ui;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  min-height: 0;
  border: 1px solid #abb8b2;
  border-radius: 50%;
  width: 20px;
  height: 20px;
  flex: none;
  color: var(--muted);
  vertical-align: middle;
  padding: 0;
  background: transparent;
}
#preview .panorama i,
.overview-primary .metric-help {
  color: #fff;
  border-color: #ffffff8c;
}
.estimate {
  padding: 12px var(--pad) 22px;
}
.estimate-row {
  width: 100%;
  border-radius: 0;
  min-height: 51px;
  padding: 9px 0;
  border-bottom: 1px solid var(--border);
  justify-content: space-between;
  text-align: left;
  font-size: 14px;
  font-weight: 500;
}
.estimate-row b {
  font-size: 16px;
  text-align: right;
}
#preview .estimate-row i {
  margin-left: 4px;
  width: 17px;
  height: 17px;
  font-size: 11px;
}
button.estimate-row:hover {
  color: var(--sage);
  background: var(--surface-soft);
}
.estimate small,
.estimate p {
  font-size: 12px;
  margin: 12px 0 0;
  color: var(--muted);
}
.estimate p:empty,
#project-error:empty,
#tax-error:empty {
  display: none;
}
#quick-apply {
  display: flex;
  margin: auto;
  width: calc(100% - var(--pad) * 2);
  align-items: center;
  justify-content: space-between;
  font-size: 15px;
}
#project-error,
#tax-error,
#startup-error,
.dirty #quick-preview {
  color: var(--negative);
  margin: 16px 0 0;
}
.dirty #quick-preview:not(:has(.estimate)),
#startup-error {
  padding: 20px;
}
.dirty #quick-preview:has(.estimate) {
  color: inherit;
  margin: 0;
}
/* Synthèse et analyse */
.dashboard-navigation {
  background: #f6f4ee;
  position: sticky;
  top: 0;
  z-index: 4;
}
.section-navigation,
.analysis-navigation,
.segmented-control,
.cross-links {
  display: flex;
  gap: 10px 25px;
  flex-wrap: wrap;
}
.section-navigation,
.analysis-navigation {
  border-bottom: 1px solid #d3d4cc;
}
.section-navigation button,
.analysis-navigation button {
  min-height: 50px;
  border-bottom: 2px solid transparent;
}
.reading-progress span {
  display: block;
  height: 2px;
  background: #b5a48a;
}
#overview,
.financial-section,
#strategy-results {
  margin: 26px 0;
  scroll-margin-top: 75px;
}
#overview {
  padding-top: 28px;
}
.overview-heading {
  justify-content: space-between;
  margin-bottom: 20px;
  gap: 12px;
  flex-wrap: wrap;
}
.eyebrow,
.overview-group > h3 {
  display: none;
}
.overview-primary,
.overview-pair,
.overview-trio {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 24px;
}
.overview-primary,
.analysis-lead,
.strategy-winner {
  background: linear-gradient(115deg, #18272f, #233e41);
  color: white;
  padding: var(--pad);
  border-radius: 16px;
  grid-template-columns: 1.1fr 1fr;
}
.overview-primary small,
.analysis-lead .caption {
  color: #e0e9e6;
}
.overview-primary strong,
.analysis-lead strong,
.reading-main strong {
  display: block;
  font: normal clamp(32px, 3.4vw, 50px)/1.16 var(--serif);
  margin: 7px 0;
  letter-spacing: -0.025em;
}
.overview-break-even {
  border-left: 1px solid #ffffff40;
  padding-left: var(--pad);
}
.overview-break-even strong {
  color: #eed6b1;
  font-size: clamp(30px, 3vw, 44px);
}
.overview-primary .kpi-loss {
  color: #ffb9ab;
}
.overview-metric-label {
  display: flex;
  align-items: center;
  gap: 10px;
  font-weight: 600;
  font-size: 14px;
}
.metric-help {
  height: 28px;
  width: 28px;
}
.metric-help:hover,
.overview-primary .metric-help:hover {
  background: #dceae3;
  color: #1c3d33;
}
.overview-detail strong {
  display: block;
  font-size: clamp(22px, 2vw, 29px);
  letter-spacing: -0.03em;
  margin: 6px 0;
}
.overview-group {
  padding: 24px 8px 10px;
}
.overview-group + .overview-group {
  margin-top: 10px;
  border-top: 1px solid var(--border);
}
.section-heading {
  gap: 20px;
  margin-bottom: 24px;
}
.section-heading p {
  margin: 6px 0 0;
  color: var(--muted);
}
.section-number {
  flex: none;
  white-space: nowrap;
  font: italic 28px var(--serif);
  color: #866538;
  border-right: 1px solid var(--border);
  padding-right: 18px;
}
.reading-lead,
.visual-block,
.interpretation,
.metric-formula,
.performance-visual,
.ir-tip {
  padding: 22px 26px;
  background: var(--surface-soft);
  border-radius: 13px;
  margin: 18px 0;
}
.reading-lead {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 24px;
  align-items: center;
}
.reading-main strong {
  color: var(--sage);
  font-size: 38px;
}
.reading-secondary > div,
.diagnostic-item,
.return-row > div:first-child,
.return-conclusion,
.ir-lines > div,
.metric-calculation dl > div,
.contribution-labels {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  gap: 12px;
  padding: 10px 0;
}
.reading-secondary b,
.diagnostic-item strong,
dd,
.return-row strong {
  font-weight: 650;
  text-align: right;
}
.reading-secondary > div + div,
.diagnostic-item,
.return-conclusion,
.ir-lines > div,
.metric-calculation dl > div {
  border-top: 1px solid var(--border);
}
.interpretation ul {
  padding-left: 18px;
}
.interpretation li + li {
  margin-top: 6px;
}
.interpretation,
.statement,
.chart-row,
.cross-links,
.section-description {
  font-size: 14px;
}
.interpretation h3,
.visual-block h3,
.performance-visual h3,
.metric-formula h3,
.strategy-winner h3 {
  margin-top: 0;
}
#empty-project,
.section-toolbar,
.cross-links {
  margin: 20px 0;
  flex-wrap: wrap;
  gap: 8px;
}
.segmented-control {
  gap: 4px;
}
.segmented-control .active {
  background: var(--ink);
  color: white;
}
.positive,
.kpi-gain:not(.overview-primary *) {
  color: var(--positive);
}
/* Tableaux et graphiques */
.table-container,
.lc-table,
.statement {
  overflow: auto;
  max-width: 100%;
  overscroll-behavior-x: contain;
}
.table-container,
.statement {
  margin: 18px 0;
}
table {
  border-collapse: collapse;
  width: 100%;
  font-size: 14px;
  line-height: 1.45;
}
th,
td {
  padding: 12px 14px;
  text-align: right;
  border-bottom: 1px solid var(--border);
  font-weight: 500;
  vertical-align: middle;
}
th:first-child,
td:first-child {
  text-align: left;
}
td:not(:first-child) {
  white-space: nowrap;
}
.financial-table th {
  white-space: nowrap;
}
thead th {
  background: #edf0ee;
  font-size: 13px;
  color: #47575e;
  font-weight: 600;
}
.financial-table thead th {
  background: var(--ink);
  color: white;
}
.statement-title {
  margin: 0 0 14px;
}
.statement-group th,
.subtotal > * {
  background: #eeeee6;
  font-weight: 650;
}
.total > * {
  background: #20333b;
  color: white;
  font-weight: 650;
}
.total .metric-help {
  color: white;
}
.statement-value {
  font-weight: 600;
}
.statement-row .metric-help {
  margin-left: 4px;
}
tbody tr:hover:not(.total) > * {
  background: #f0f4ee;
}
tbody tr:hover:not(.total) .metric-help {
  color: var(--ink);
}
.visual-total {
  font-size: 25px;
  font-weight: 650;
  margin-bottom: 16px;
}
.contribution-bar,
.stacked-bar,
.return-track,
.chart-track {
  display: flex;
  overflow: hidden;
  background: #dedfd7;
  height: 32px;
  border-radius: 6px;
}
.contribution-tenant,
.bar-tenant,
.contribution-owner,
.bar-owner {
  display: flex;
  align-items: center;
  justify-content: center;
  background: #456d61;
  color: white;
  font-size: 13px;
}
.contribution-owner,
.bar-owner {
  background: #263842;
}
.contribution-labels > div:last-child {
  text-align: right;
}
.contribution-labels strong {
  display: block;
  font-size: 19px;
}
.return-track,
.chart-track {
  height: 10px;
  position: relative;
}
.return-track i,
.return-track b {
  position: absolute;
  height: 100%;
  background: var(--sage);
}
.return-track i {
  width: 2px;
  background: #111;
  z-index: 1;
}
.chart-fill,
.legend-dot {
  background: var(--sage);
}
.loss,
.negative-fill,
.return-track .loss {
  background: var(--negative);
}
.return-row,
.chart-row,
.return-conclusion {
  margin: 14px 0;
}
.chart-row {
  display: grid;
  align-items: center;
  grid-template-columns: 1fr 2fr 1fr;
  gap: 16px;
}
.chart-amount {
  text-align: right;
}
.chart-legend,
.legend-item {
  display: flex;
  gap: 12px;
  align-items: center;
  flex-wrap: wrap;
}
.legend-dot {
  width: 12px;
  height: 12px;
  border-radius: 50%;
}
/* Explications et calcul du foyer */
dialog {
  color: var(--ink);
  width: min(94vw, 640px);
  max-width: 94vw;
  max-height: 90dvh;
  padding: 0 var(--pad) var(--pad);
  border: 0;
  border-radius: 20px;
  overscroll-behavior: contain;
  box-shadow: 0 20px 80px #101c2545;
  font-size: 14px;
}
dialog::backdrop {
  background: #11232b88;
  backdrop-filter: blur(4px);
}
body:has(dialog[open]) {
  overflow: hidden;
}
.dialog-header {
  position: sticky;
  top: 0;
  background: white;
  padding: 20px 0;
  justify-content: space-between;
  gap: 12px;
  z-index: 3;
  border-bottom: 1px solid var(--border);
  margin-bottom: 15px;
}
.dialog-header h2 {
  font-size: 29px;
}
.icon-button {
  padding: 0;
  width: 42px;
  font-size: 23px;
  border-radius: 50%;
  flex: none;
}
#tax-dialog {
  width: min(94vw, 1050px);
}
#tax-form {
  display: grid;
  gap: 20px 32px;
  grid-template-columns: repeat(2, minmax(0, 1fr));
}
#tax-form > :not(section) {
  grid-column: 1/-1;
  margin: 0;
}
#tax-form h3 {
  margin: 0 0 12px;
  font: normal 25px var(--serif);
}
#tax-dialog details {
  margin-top: 10px;
}
#tax-dialog summary {
  font-size: 14px;
}
#tax-dialog input,
#tax-dialog select {
  padding: 10px;
  font-size: 16px;
}
.tax-grid {
  margin: 14px 0;
  gap: 12px;
  align-items: end;
}
.tax-grid small {
  margin: 6px 0;
  font-weight: 400;
}
#tax-fields .tax-grid {
  align-items: start;
}
.ir-hero {
  background: var(--ink);
  color: white;
  border-radius: 14px;
  display: flex;
  flex-direction: column;
  padding: 18px;
  margin-top: 15px;
}
.ir-hero strong {
  font: normal 28px var(--serif);
  margin: 5px 0;
}
#ir-live,
#ir-lesson,
#ir-check {
  margin: 15px 0;
}
#ir-check button {
  display: block;
  margin-top: 8px;
}
#ir-next {
  width: 100%;
}
#tax-error {
  scroll-margin-top: 100px;
}
.notification {
  position: fixed;
  bottom: 16px;
  left: 50%;
  transform: translateX(-50%);
  background: var(--ink);
  color: white;
  z-index: 11;
  padding: 12px 20px;
  border-radius: 13px;
  pointer-events: none;
  width: max-content;
  max-width: 90%;
}
@media (min-width: 930px) {
  #tax-form > section {
    min-width: 0;
  }
  #ir-property {
    border-left: 1px solid var(--border);
    padding-left: 25px;
  }
}
@media (max-width: 1100px) {
  .mast-inner {
    gap: 12px;
    width: 96%;
  }
  .wordmark {
    font-size: 26px;
    gap: 7px;
  }
  #spaces {
    gap: 14px;
  }
  #spaces button {
    font-size: 14px;
  }
  main {
    width: 94%;
  }
  .form-grid {
    gap: 16px;
  }
  #settings-panel {
    grid-template-columns: minmax(0, 1.12fr) minmax(0, 1fr);
    gap: 24px;
  }
  .estimate-row b {
    font-size: 15px;
  }
}
@media (max-width: 929px) {
  .mast-inner {
    flex-wrap: wrap;
    gap: 0;
    padding-top: 13px;
    width: 92%;
  }
  #spaces {
    order: 3;
    flex-basis: 100%;
    justify-content: center;
    gap: 6vw;
  }
  #spaces button {
    height: 55px;
  }
  #tax-form {
    display: block;
  }
  #tax-form > section {
    margin: 22px 0;
  }
  #tax-form .ir-actions {
    margin: 15px 0;
  }
  .form-grid:not(#inputs-quick .form-grid),
  .two-columns,
  .acquisition-ledgers {
    grid-template-columns: minmax(0, 1fr);
  }
  #settings-panel {
    grid-template-columns: minmax(0, 1fr);
  }
  #preview {
    grid-column: 1;
    grid-row: 2;
    position: static;
    display: grid;
    grid-template-columns: 1fr 1.1fr;
    padding: 0;
  }
  .panorama {
    grid-row: 1/3;
  }
  #quick-preview:has(.panorama) {
    display: contents;
  }
  #quick-apply {
    margin-bottom: 22px;
  }
  .section-navigation,
  .analysis-navigation {
    column-gap: 15px;
  }
  .overview-metric-label {
    font-size: 13px;
  }
  .overview-pair,
  .overview-trio {
    gap: 14px;
  }
  .reading-lead,
  .visual-block,
  .interpretation,
  .metric-formula,
  .performance-visual,
  .ir-tip {
    padding: 18px;
  }
  .reading-lead,
  .analysis-lead {
    gap: 12px;
  }
}
@media (max-width: 720px) {
  :root {
    --pad: 19px;
    font-size: 14px;
  }
  main {
    width: calc(100% - 30px);
  }
  .mast-inner {
    width: calc(100% - 28px);
    gap: 9px 0;
  }
  .wordmark {
    font-size: 21px;
    letter-spacing: 0.09em;
  }
  .wordmark svg {
    width: 20px;
    height: 27px;
  }
  .tool {
    width: 36px;
    height: 36px;
    min-height: 36px;
  }
  .mode-switch button {
    font-size: 12px;
    padding: 0 9px;
  }
  .utilities {
    gap: 6px;
  }
  #spaces {
    justify-content: space-between;
    gap: 8px;
  }
  #spaces button {
    font-size: 13px;
    height: 44px;
  }
  #settings-save-status {
    font-size: 11px;
    max-width: 43%;
    text-align: right;
  }
  .intro,
  #page-analysis > h1,
  #page-summary > h1 {
    margin: 20px 2px;
  }
  .intro h1 {
    font-size: 33px;
  }
  .basics h2,
  .options h2 {
    font-size: 24px;
  }
  .basics > p {
    font-size: 13px;
    margin: 6px 0 18px;
  }
  #inputs-quick label {
    font-size: 13px;
  }
  #inputs-quick input {
    font-size: 17px;
    padding-left: 10px;
    height: 47px;
  }
  .input-unit {
    right: 11px;
    font-size: 13px;
  }
  .form-grid,
  .tax-grid,
  .two-columns {
    gap: 14px 12px;
    align-items: end;
  }
  .tax-grid {
    grid-template-columns: minmax(0, 1fr);
  }
  #inputs-quick input {
    padding-right: 36px;
  }
  #settings-panel {
    gap: 18px;
  }
  #preview {
    display: block;
    padding-bottom: 20px;
  }
  #quick-apply {
    margin: 0 auto;
  }
  .panorama {
    padding-block: 20px;
  }
  .panorama > div {
    margin-bottom: 10px;
  }
  .estimate-row {
    min-height: 47px;
  }
  .estimate-row b {
    max-width: 50%;
  }
  .section-navigation,
  .analysis-navigation,
  .cross-links {
    gap: 4px 14px;
    justify-content: flex-start;
  }
  .analysis-navigation button,
  .section-navigation button {
    min-height: 42px;
    font-size: 13px;
  }
  .dashboard-navigation {
    position: static;
  }
  #overview,
  .financial-section,
  #strategy-results {
    scroll-margin-top: 14px;
    margin: 18px 0;
    padding: 16px;
    border-radius: 16px;
  }
  .overview-primary,
  .reading-lead,
  .analysis-lead,
  .diagnostic-grid,
  .overview-pair,
  .overview-trio {
    grid-template-columns: minmax(0, 1fr);
    gap: 14px;
  }
  .overview-break-even {
    border: 0;
    border-top: 1px solid #ffffff40;
    padding: 13px 0 0;
  }
  .overview-primary strong {
    font-size: 31px;
  }
  .overview-break-even strong {
    font-size: 26px;
  }
  .overview-detail .overview-metric {
    display: grid;
    grid-template-columns: 1fr auto;
    align-items: center;
    column-gap: 8px;
  }
  .overview-detail small {
    grid-column: 1/-1;
    font-size: 12px;
  }
  .overview-detail strong {
    font-size: 17px;
    margin: 0;
  }
  .overview-metric-label {
    gap: 6px;
  }
  .overview-group {
    padding: 16px 0 6px;
  }
  .section-number {
    border: none;
    font-size: 20px;
    padding: 0;
  }
  .section-heading {
    gap: 10px;
    align-items: flex-start;
  }
  .section-heading p,
  .contribution-labels,
  .reading-secondary,
  .reading-main {
    font-size: 13px;
  }
  .contribution-labels strong {
    font-size: 16px;
  }
  .section-heading h2 {
    font-size: 24px;
  }
  .chart-row {
    grid-template-columns: 1fr auto;
    gap: 6px;
  }
  .chart-track {
    grid-row: 2;
    grid-column: 1/-1;
  }
  .statement-table {
    font-size: 13px;
  }
  th,
  td {
    padding: 10px 7px;
  }
  .segmented-control button {
    padding: 8px;
    font-size: 13px;
  }
  .dialog-header {
    padding: 13px 0;
  }
  .dialog-header h2 {
    font-size: 25px;
  }
  .site-footer p {
    margin: 0;
  }
}
@media (max-width: 490px) {
  .utilities {
    display: contents;
  }
  .wordmark {
    margin-right: auto;
  }
  .mode-switch {
    order: 4;
    flex-basis: 100%;
    margin-bottom: 10px;
  }
  .mode-switch button {
    flex: 1;
    font-size: 13px;
    min-height: 36px;
  }
  #files {
    margin-left: 9px;
  }
  #spaces {
    margin-top: -4px;
  }
  .intro h1 {
    font-size: 30px;
  }
  .basics .form-grid {
    align-items: stretch;
  }
  .basics .form-field {
    display: flex;
    flex-direction: column;
    justify-content: space-between;
  }
  #inputs-quick input {
    font-size: 16px;
  }
  .reading-secondary > div,
  .diagnostic-item,
  .ir-lines > div,
  .metric-calculation dl > div {
    flex-wrap: wrap;
    gap: 5px;
  }
  .reading-secondary b,
  .diagnostic-item strong,
  dd {
    margin-left: auto;
  }
  .overview-detail .overview-metric {
    grid-template-columns: 1fr;
  }
  .overview-detail strong {
    font-size: 21px;
  }
  .overview-detail .overview-metric-label {
    justify-content: space-between;
  }
}
@media (max-width: 355px) {
  #spaces button {
    font-size: 12px;
  }
  .wordmark {
    font-size: 20px;
  }
  .intro h1 {
    font-size: 27px;
  }
  .estimate-row {
    font-size: 13px;
  }
  .estimate-row b {
    max-width: 44%;
    font-size: 14px;
  }
  .basics {
    padding: 15px;
  }
  .segmented-control button {
    padding: 6px;
  }
  .panorama strong {
    font-size: 32px;
  }
}
@media (prefers-reduced-motion: no-preference) {
  main > section:not([hidden]) {
    animation: appear 0.18s ease-out;
  }
  @keyframes appear {
    from {
      transform: translateY(3px);
      opacity: 0.75;
    }
  }
}
@media (prefers-reduced-motion: reduce) {
  * {
    transition: none !important;
    animation: none !important;
    scroll-behavior: auto !important;
  }
}
@media print {
  .mast,
  .dashboard-navigation,
  .analysis-navigation,
  #quick-apply,
  #settings-save-status,
  .metric-help,
  .skip {
    display: none;
  }
  main {
    width: 100%;
  }
  #preview {
    position: static;
  }
  .table-container,
  .statement {
    overflow: visible;
  }
  * {
    print-color-adjust: exact;
  }
  tr,
  .reading-lead,
  .overview-primary {
    break-inside: avoid;
  }
}
#provisional:empty {
  display: none;
}
#provisional,
#empty-analysis {
  color: #79522f;
}
@media (min-width: 930px) and (min-height: 740px) {
  .mast {
    position: sticky;
    top: 0;
    z-index: 7;
  }
  .dashboard-navigation {
    top: 85px;
  }
  #overview,
  .financial-section,
  #strategy-results {
    scroll-margin-top: 156px;
  }
  #preview {
    top: 106px;
  }
  input,
  select,
  button,
  summary,
  svg[tabindex] {
    scroll-margin-top: 148px;
  }
}
@media (max-height: 810px) {
  #preview {
    position: static;
  }
}
/* V6.5 • Navigation contextuelle. La synthèse reste une lecture continue. */
.review {
  margin-top: 14px;
  border-top: 1px solid var(--border);
  color: #785429;
}
.review summary {
  scroll-margin-top: 20px;
  font-size: 14px;
}
.review small {
  margin: 0 0 10px;
  max-width: 62ch;
}
.review button,
.section-tools button,
#field-return {
  color: var(--sage);
  background: transparent;
  border: 0;
  font-size: 13px;
  padding: 8px 4px;
  min-height: 44px;
}
.review button {
  display: flex;
  justify-content: space-between;
  align-items: center;
  border-radius: 0;
  border-bottom: 1px solid var(--border);
  width: 100%;
  text-align: left;
  gap: 8px;
}
.review button:hover,
.section-tools button:hover,
#field-return:hover {
  background: #eaf0eb;
}
.section-tools {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  flex-wrap: wrap;
  margin: -8px 0 18px;
  border-bottom: 1px solid var(--border);
}
#field-return {
  line-height: 1.3;
  text-align: left;
  margin-top: 4px;
}
#field-error {
  color: var(--negative);
  font-weight: 600;
  margin-top: 6px;
}
:is(#overview, .summary-stack section, #preview, h1)[tabindex="-1"]:focus-visible {
  outline: 2px solid var(--gold);
  outline-offset: 3px;
}
#preview:has(.review[open]) {
  position: static;
}
@media (max-width: 720px) {
  #summary-navigation {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: 0 16px;
    border-block: 1px solid #d2d5cf;
    counter-reset: questions;
  }
  #summary-navigation [data-scroll="overview"],
  .wide-label {
    display: none;
  }
  #summary-navigation button {
    text-align: left;
    min-height: 46px;
    display: flex;
    align-items: center;
    gap: 9px;
    counter-increment: questions;
  }
  #summary-navigation button:before {
    content: counter(questions, decimal-leading-zero);
    color: #846239;
    font: italic 16px var(--serif);
  }
  #summary-navigation button:nth-child(2),
  #summary-navigation button:nth-child(3) {
    border-bottom: 1px solid var(--border);
  }
  #summary-navigation button.active {
    color: var(--sage);
  }
  .section-tools {
    gap: 2px;
    margin-bottom: 14px;
  }
  .section-tools button {
    font-size: 12px;
  }
  .basics .form-field:has(#field-return),
  .basics .form-field:has(#field-error) {
    justify-content: flex-start;
  }
}
@media (prefers-reduced-motion: no-preference) {
  .options details[open] > div,
  .review[open] button,
  #field-return {
    animation: appear 0.16s ease-out;
  }
  .button-primary svg,
  .review button span {
    transition: transform 0.16s ease;
  }
  .button-primary:hover svg {
    transform: translateX(3px);
  }
  .review button:hover span {
    transform: translate(2px, -2px);
  }
  .form-field:has(#field-return) input:focus {
    animation: target-field 0.4s ease-out;
  }
  @keyframes target-field {
    from {
      box-shadow: 0 0 0 6px #52756830;
    }
    to {
      box-shadow: 0 0 0 0 transparent;
    }
  }
}
@media print {
  .section-tools,
  #field-return,
  .review button span {
    display: none;
  }
}

/* V6.7.1 · Décision et comparaison de simulations en lecture seule */
#decision {
  margin: 20px 0 24px;
  padding: 20px 24px;
  display: flex;
  align-items: center;
  gap: 20px;
  background: #f2f4ee;
  border-left: 3px solid #9a8059;
  border-radius: 0 12px 12px 0;
}
#decision h3 {
  margin: 0;
  font-size: 17px;
  color: #24483c;
}
#decision-note {
  max-width: 83ch;
  font-size: 14px;
  color: #394c47;
  margin: 6px 0 0;
}
#compare-assumptions {
  flex: none;
  margin-left: auto;
  color: var(--sage);
  border-color: #c2cdc1;
}
#page-analysis {
  scroll-margin-top: 112px;
}
.scenario-head {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 16px;
  flex-wrap: wrap;
}
#scenario-context {
  margin: 12px 0 22px;
  color: var(--muted);
  font-size: 14px;
}
#scenario-return,
#reset-variants {
  padding: 6px 10px;
  min-height: 42px;
  font-size: 13px;
  color: var(--sage);
}
.scenario-layout {
  display: grid;
  grid-template-columns: minmax(265px, 34%) minmax(0, 1fr);
  gap: clamp(24px, 4vw, 55px);
  align-items: start;
  border-top: 1px solid var(--border);
  padding-top: 24px;
}
.scenario-layout h3 {
  margin: 0 0 9px;
}
#scenario-fields {
  padding: 10px 0;
}
#scenario-fields label {
  display: grid;
  grid-template-columns: 1fr 96px;
  align-items: center;
  gap: 0 8px;
  padding: 12px 0;
  border-top: 1px solid var(--border);
}
#scenario-fields input {
  grid-row: 1/3;
  grid-column: 2;
  text-align: right;
  margin: 0;
  padding: 9px 11px;
  background: #fff;
}
#scenario-fields input:disabled {
  background: var(--surface-soft);
}
#scenario-fields input[aria-invalid="true"] {
  border: 2px solid var(--negative);
}
#scenario-fields small {
  font-size: 12px;
  font-weight: 500;
}
#scenario-error:not(:empty) {
  color: var(--negative);
  margin: 12px 0;
  font-weight: 600;
}
#scenario-choices {
  margin-top: 28px;
}
#scenario-list button {
  display: grid;
  grid-template-columns: 1fr auto;
  align-items: baseline;
  width: 100%;
  gap: 10px;
  border: 0;
  border-radius: 8px;
  text-align: left;
  padding: 14px 13px;
  background: transparent;
  font-size: 13px;
}
#scenario-list button + button {
  margin-top: 5px;
}
#scenario-list button:hover {
  background: var(--surface-soft);
}
#scenario-list button[aria-pressed="true"] {
  box-shadow: inset 0 0 0 1.5px var(--sage);
  background: #edf2ed;
}
#scenario-list strong {
  font-size: 14px;
}
.impact-axis {
  position: relative;
  height: 8px;
  grid-column: 1/-1;
  background: #e3e5df;
  border-radius: 3px;
}
.impact-axis::after {
  content: "";
  position: absolute;
  left: 50%;
  top: -3px;
  bottom: -3px;
  border-left: 1px solid var(--ink);
}
.impact-axis i {
  position: absolute;
  background: var(--sage);
  height: 100%;
  border-radius: 2px;
}
.impact-axis i.down {
  background: #a65948;
}
#scenario-report {
  min-width: 0;
  scroll-margin-top: 16px;
}
#scenario-report:focus-visible,
#scenarios-title:focus-visible {
  outline: 2px solid var(--gold);
  outline-offset: 5px;
}
#variant-conclusion {
  font-size: 14px;
  color: #384b45;
  margin-bottom: 18px;
}
.variant-table {
  table-layout: fixed;
  overflow-wrap: anywhere;
}
#variant-edit {
  display: none;
}
.variant-table th:first-child {
  width: 42%;
}
.variant-table th,
.variant-table td {
  padding: 10px;
  white-space: normal;
}
.variant-table thead th {
  background: var(--ink);
  color: white;
}
.variant-table tr.key-result > * {
  background: #e9f0ea;
  color: #1d4437;
  font-weight: 700;
}
.variant-table .variant-group th {
  color: var(--sage);
  font-size: 13px;
  font-weight: 700;
  padding-top: 24px;
}
.variant-budget p {
  font-size: 14px;
  line-height: 1.6;
}
.scenario-method {
  margin-top: 26px;
  font-size: 14px;
}
@media (max-width: 900px) {
  #decision {
    display: block;
    padding: 16px;
  }
  #compare-assumptions {
    margin: 14px 0 0;
  }
  .scenario-layout {
    grid-template-columns: minmax(0, 1fr);
    gap: 32px;
  }
  #scenario-fields label {
    grid-template-columns: 1fr min(32%, 150px);
  }
  #variant-edit {
    display: block;
    margin: 18px 0 0;
    color: var(--sage);
  }
  #scenario-report {
    border-top: 1px solid var(--border);
    padding-top: 18px;
  }
  #page-analysis {
    scroll-margin-top: 16px;
  }
}
@media (max-width: 560px) {
  .scenario-head {
    gap: 10px;
  }
  #scenarios-title {
    font-size: 25px;
  }
  #scenario-context {
    font-size: 13px;
  }
  .scenario-layout h3 {
    font-size: 17px;
  }
  .variant-table th,
  .variant-table td {
    font-size: 13px;
    padding: 10px 4px;
  }
  .variant-table th:first-child {
    width: 37%;
  }
  .variant-table thead th {
    font-size: 12px;
    padding: 10px 6px;
  }
  #scenario-list button {
    font-size: 13px;
    padding: 14px 9px;
    gap: 6px 4px;
  }
  #scenario-list strong {
    font-size: 13px;
  }
  #scenario-fields input {
    padding: 8px;
  }
}
@media print {
  #compare-assumptions,
  #scenario-return,
  #reset-variants {
    display: none;
  }
  .scenario-layout {
    display: block;
  }
  .variant-table tr {
    break-inside: avoid;
  }
}

/* V6.7.1 · bibliothèque locale et aperçu du document imprimé */
.intro {
  gap: 12px;
  flex-wrap: wrap;
}
.intro h1 {
  margin-right: auto;
}
#settings-save-status {
  order: 1;
  max-width: none;
  text-align: left;
}
#open-library {
  order: 2;
}
.project-action {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  color: var(--sage);
  background: var(--paper);
  font-size: 14px;
}
#files > div {
  max-height: 65dvh;
  overflow-y: auto;
}
#library {
  width: min(94vw, 800px);
}
#library input,
#library select {
  scroll-margin-top: 98px;
}
.library-input,
.library-select,
#saved-actions,
.sheet-tools,
.sheet-brand {
  display: flex;
  align-items: center;
  gap: 10px;
}
.library-input {
  margin: 7px 0 12px;
}
.library-input input:not([type="checkbox"]) {
  margin: 0;
  flex: 1;
  min-width: 0;
}
.library-input .button-primary,
.sheet-tools button {
  padding: 9px 18px;
  min-height: 47px;
  flex: none;
}
.library-select {
  gap: 18px;
  margin: 22px 0 10px;
  border-top: 1px solid var(--border);
  padding-top: 18px;
}
.library-select label {
  flex: 1;
}
#saved-actions {
  flex-wrap: wrap;
  gap: 5px;
}
#saved-actions button {
  font-size: 13px;
  padding: 6px 10px;
  min-height: 40px;
}
#load-saved {
  color: var(--sage);
  background: var(--surface-soft);
}
#delete-saved {
  color: var(--negative);
  margin-left: auto;
}
#library-alert:not(:empty),
#library-status:not(:empty) {
  font-weight: 600;
  margin: 12px 0;
  scroll-margin: 100px 0;
  color: var(--sage);
}
#library-alert:not(:empty) {
  color: var(--negative);
}
#saved-report {
  scroll-margin-top: 95px;
  margin-top: 24px;
}
.pair-names p {
  display: flex;
  justify-content: space-between;
  gap: 12px;
  margin: 0;
  padding: 7px 10px;
  background: var(--surface-soft);
  align-items: baseline;
}
.pair-names strong {
  color: var(--sage);
  flex: none;
  max-width: 52%;
  text-align: right;
}
.pair-names {
  margin: 8px 0 14px;
  color: var(--muted);
}
#saved-report td {
  vertical-align: top;
}
#saved-report .caption {
  margin-top: 12px;
}
.library-warning {
  border-left: 3px solid var(--gold);
  background: #faf6ec;
  color: #664718;
  margin: 8px 0 14px;
  padding: 10px 14px;
}
#sheet {
  width: min(94vw, 900px);
  background: #f5f3ee;
}
#sheet .dialog-header {
  background: #f5f3ee;
}
.sheet-tools {
  justify-content: space-between;
  margin: 15px 0 24px;
}
.sheet-tools p {
  font-size: 14px;
  color: var(--muted);
  max-width: 55ch;
}
#sheet-content {
  background: white;
  padding: 5%;
  font-size: 13px;
  line-height: 1.4;
  color: #192a31;
}
#sheet-content p {
  margin: 0;
  font-size: inherit;
  line-height: inherit;
  color: inherit;
}
.sheet-brand {
  justify-content: space-between;
  border-bottom: 1px solid var(--gold);
  padding-bottom: 10px;
  margin-bottom: 20px;
  font-size: 0.92em;
}
.sheet-brand strong {
  font: normal 1.9em var(--serif);
  letter-spacing: 0.16em;
}
#sheet-content h2 {
  font: normal 2.25em/1.15 var(--serif);
  letter-spacing: -0.025em;
  margin: 0 0 6px;
}
#sheet-content h3 {
  line-height: 1.3;
  font-family: inherit;
  font-size: 1.1em;
  color: #285344;
  margin: 0 0 9px;
}
.sheet-totals,
.sheet-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 1.9em;
}
.sheet-totals {
  grid-template-columns: 1.1fr 1.1fr 0.9fr 1.15fr;
  padding: 1.3em;
  margin: 1.6em 0 2em;
  gap: 0.65em;
  background: #192a31;
  color: white;
  border-radius: 8px;
}
.sheet-totals dt {
  font-size: 0.91em;
  color: #ede7da;
}
.sheet-totals dd {
  text-align: left;
  font-size: 1.28em;
  font-weight: 650;
  margin-top: 5px;
}
.sheet-grid dl div {
  display: flex;
  justify-content: space-between;
  gap: 6px;
  border-bottom: 1px solid var(--border);
  padding: 0.43em 0;
  font-size: 0.94em;
}
.sheet-grid dd {
  text-align: right;
  font-weight: 600;
  flex: none;
  max-width: 57%;
}
.sheet-grid dl div:last-child {
  font-weight: bold;
  border-color: #799486;
  color: #254d41;
}
.sheet-equation {
  margin: 1.8em 0 1.35em;
  padding: 1.15em 1.4em;
  border-left: 3px solid var(--gold);
  background: #f5f4ee;
}
.sheet-equation strong {
  display: block;
  margin-top: 0.28em;
  font-size: 1.15em;
}
.sheet-terms {
  font-size: 0.89em;
  color: var(--muted);
}
#sheet-content .sheet-terms p + p {
  margin-top: 0.5em;
}
@media screen and (max-width: 760px) {
  #settings-save-status {
    order: 3;
    flex-basis: 100%;
  }
  #sheet,
  #library {
    padding-inline: 16px;
  }
  .sheet-grid {
    grid-template-columns: 1fr;
  }
  .sheet-totals {
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: 14px;
  }
  .sheet-tools {
    display: block;
  }
  .sheet-tools button {
    margin-top: 12px;
  }
  #sheet-content {
    padding: 14px;
  }
  #sheet-content h2 {
    font-size: 1.85em;
  }
}
@media screen and (max-width: 560px) {
  .intro {
    gap: 6px;
  }
  .project-action {
    padding: 8px 10px;
    font-size: 13px;
    gap: 6px;
  }
  .library-input {
    flex-wrap: wrap;
  }
  .library-input input:not([type="checkbox"]) {
    flex-basis: 100%;
  }
  .library-select {
    display: grid;
    grid-template-columns: minmax(0, 1fr);
    gap: 10px;
  }
  #delete-saved {
    margin-left: 0;
  }
  #library .dialog-header h2,
  #sheet .dialog-header h2 {
    font-size: 23px;
  }
  #saved-actions {
    display: grid;
    grid-template-columns: 1fr 1fr;
  }
  #saved-actions button {
    padding: 5px;
  }
  #saved-actions button:first-child {
    font-size: 12px;
  }
}
@media screen and (max-width: 370px) {
  .project-action svg {
    display: none;
  }
  .project-action {
    padding: 6px;
    font-size: 12px;
  }
  .sheet-totals {
    grid-template-columns: 1fr;
  }
}
@page lola {
  size: A4 portrait;
  margin: 13mm 14mm;
}
@media print {
  .project-action,
  #library {
    display: none !important;
  }
  html:has(#sheet[open]),
  body:has(#sheet[open]) {
    background: white;
    overflow: visible;
    margin: 0;
    padding: 0;
    page: lola;
  }
  body:has(#sheet[open]) > :not(#sheet),
  #sheet .dialog-header,
  #sheet .sheet-tools {
    display: none !important;
  }
  #sheet::backdrop {
    display: none;
    background: transparent;
    backdrop-filter: none;
  }
  #sheet[open] {
    position: static;
    display: block;
    margin: 0;
    border: 0;
    padding: 0;
    width: 100%;
    height: auto;
    max-height: none;
    max-width: none;
    overflow: visible;
    box-shadow: none;
    background: white;
    page: lola;
  }
  #sheet-content {
    padding: 0;
    font-size: 9.1pt;
  }
}

/* Les intitulés restent lisibles quand les montants allongent le tableau. */
.financial-table tbody td:first-child {
  min-width: 9em;
  overflow-wrap: normal;
  hyphens: auto;
}
@media (max-width: 560px) {
  .analysis-navigation {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: 2px 12px;
  }
  .analysis-navigation button {
    text-align: left;
    border-bottom: 1px solid var(--border);
    min-height: 44px;
  }
  .analysis-navigation button.active {
    border-bottom: 2px solid var(--sage);
  }
  #optimization-statement > .table-container:first-of-type .financial-table :is(td, th) {
    font-size: 12px;
    padding: 10px 4px;
  }
  #optimization-statement > .table-container:first-of-type .financial-table td:first-child {
    min-width: 8em;
  }
  #optimization-statement > .table-container:first-of-type .financial-table td:last-child {
    white-space: normal;
    overflow-wrap: normal;
  }
}
