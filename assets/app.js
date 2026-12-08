/* ==========================================================================
   Riksbanken 2026 — Offline Penningpolitisk Översikt & Dokumentläsare
   ========================================================================== */

(function () {
  "use strict";

  const state = {
    appData: null,
    searchIndex: null,
    searchIndexPromise: null,
    excelCache: new Map(),

    // UI state
    activeView: "overview", // 'overview' | 'document' | 'excel' | 'search'
    sidebarAsc: true,
    expandedMeetings: new Set(),
    activeDocId: null,
    activePage: 1,
    docViewMode: "pdf", // 'pdf' | 'text' | 'split'
    docFindQuery: "",
    docFindMatches: [],
    docFindIdx: 0,

    // Chart state
    activeMetric: "styrranta",
    hiddenVintages: new Set(),

    // Global search state
    searchQuery: "",
    searchCategory: "all",
    searchMeeting: "all",

    // Lookup maps
    docsById: new Map(),
    meetingByDocId: new Map(),
    meetingsById: new Map(),
  };

  const VINTAGE_COLORS = {
    "2025:4": { stroke: "#8a96a6", dash: "4 4", width: 1.8 },
    "2026:1": { stroke: "#4c7aa8", dash: "", width: 2.1 },
    "2026:2": { stroke: "#95702c", dash: "", width: 2.3 },
    "2026:3": { stroke: "#9b2f26", dash: "", width: 2.8 },
    "2026:4": { stroke: "#0f223d", dash: "", width: 3.0 },
  };

  const SHORT_CAT_LABELS = {
    beslut: "Beslut",
    pressmeddelande: "Pressmeddelande",
    protokoll: "Protokoll",
    rapport: "Rapport",
    uppdatering: "Uppdatering",
    presstraff: "Pressträff",
    fordjupning: "Fördjupning",
    sifferunderlag: "Sifferunderlag",
    utfall_prognoser: "Utfall & prognoser",
    rostning: "Röstning",
    ovrigt: "Övrigt",
  };

  const MONTH_SHORT = {
    1: "Jan",
    2: "Feb",
    3: "Mar",
    4: "Apr",
    5: "Maj",
    6: "Jun",
    7: "Jul",
    8: "Aug",
    9: "Sep",
    10: "Okt",
    11: "Nov",
    12: "Dec",
  };

  /* ---------- Utilities ---------- */

  function esc(str) {
    if (str == null) return "";
    return String(str)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  function fmtNum(n, decimals = 2) {
    if (n == null || Number.isNaN(Number(n))) return "–";
    return Number(n).toFixed(decimals).replace(".", ",");
  }

  function fmtSize(bytes) {
    if (!bytes) return "";
    if (bytes >= 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(1).replace(".", ",")} MB`;
    return `${Math.round(bytes / 1024)} kB`;
  }

  function fmtDateSv(iso) {
    if (!iso) return "";
    const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso);
    if (!m) return iso;
    const months = [
      "jan", "feb", "mar", "apr", "maj", "jun",
      "jul", "aug", "sep", "okt", "nov", "dec",
    ];
    return `${parseInt(m[3], 10)} ${months[parseInt(m[2], 10) - 1]} ${m[1]}`;
  }

  function escapeRegex(s) {
    return s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  }

  function parseQueryTokens(raw) {
    const q = (raw || "").trim();
    if (!q) return [];
    const tokens = [];
    const re = /"([^"]+)"|(\S+)/g;
    let match;
    while ((match = re.exec(q)) !== null) {
      const tok = (match[1] || match[2] || "").trim();
      if (tok.length > 0) tokens.push(tok);
    }
    return tokens;
  }

  function highlightHtml(text, tokens) {
    if (!tokens || !tokens.length) return esc(text);
    const pattern = tokens.map(escapeRegex).join("|");
    const re = new RegExp(`(${pattern})`, "gi");
    const parts = String(text).split(re);
    return parts
      .map((p, idx) => (idx % 2 === 1 ? `<mark class="hl">${esc(p)}</mark>` : esc(p)))
      .join("");
  }

  async function ensureSearchIndex() {
    if (state.searchIndex) return state.searchIndex;
    if (!state.searchIndexPromise) {
      state.searchIndexPromise = fetch("data/search-index.json")
        .then((r) => {
          if (!r.ok) throw new Error(`HTTP ${r.status}`);
          return r.json();
        })
        .then((data) => {
          state.searchIndex = data;
          return data;
        });
    }
    return state.searchIndexPromise;
  }

  async function loadExcelData(doc) {
    if (state.excelCache.has(doc.id)) return state.excelCache.get(doc.id);
    const resp = await fetch(doc.excel_json_path);
    if (!resp.ok) throw new Error(`Kunde inte läsa ${doc.excel_json_path}`);
    const payload = await resp.json();
    state.excelCache.set(doc.id, payload);
    return payload;
  }

  /* ---------- Routing ---------- */

  function updateHash(params, replace = false) {
    const sp = new URLSearchParams();
    Object.entries(params).forEach(([k, v]) => {
      if (v !== null && v !== undefined && v !== "") sp.set(k, String(v));
    });
    const hash = "#" + sp.toString();
    if (replace) {
      history.replaceState(null, "", hash);
    } else if (location.hash !== hash) {
      history.pushState(null, "", hash);
    }
  }

  function applyHashRoute() {
    const raw = (location.hash || "").replace(/^#/, "");
    if (!raw || raw === "overview") {
      showOverview(null, true);
      return;
    }
    if (raw === "forecasts" || raw === "board") {
      showOverview(raw, true);
      return;
    }
    const sp = new URLSearchParams(raw);
    const docId = sp.get("doc");
    const q = sp.get("q");
    const section = sp.get("section");
    if (docId && state.docsById.has(docId)) {
      const page = parseInt(sp.get("page") || "1", 10) || 1;
      const mode = sp.get("view") || state.docViewMode;
      const find = sp.get("find") || "";
      openDocument(docId, { page, mode, find, skipHash: true });
      return;
    }
    if (sp.has("q") || sp.get("tab") === "search") {
      state.searchQuery = q || "";
      document.getElementById("global-search-input").value = state.searchQuery;
      showSearchView(true);
      return;
    }
    showOverview(section, true);
  }

  /* ---------- Sidebar Rendering ---------- */

  function renderSidebar() {
    const data = state.appData;
    const container = document.getElementById("sidebar-meetings");
    const meetings = [...data.meetings];
    if (!state.sidebarAsc) meetings.reverse();

    const sortBtn = document.getElementById("sort-meetings-btn");
    sortBtn.textContent = state.sidebarAsc ? "Jan → Nov" : "Nov → Jan";

    const parts = [];
    for (const m of meetings) {
      const expanded = state.expandedMeetings.has(m.id);
      const voting = m.voting || {};
      const isHike = voting.rate_change && Number(voting.rate_change) > 0;
      const rateLabel = isHike
        ? `+${fmtNum(voting.rate_change)} → ${fmtNum(voting.policy_rate)} %`
        : `${fmtNum(voting.policy_rate ?? 1.75)} %`;

      const docsHtml = m.documents
        .map((d) => {
          const isActive = state.activeDocId === d.id && (state.activeView === "document" || state.activeView === "excel");
          const shortLabel =
            d.category === "fordjupning"
              ? d.title.replace(/,\s*Analys i penningpolitisk rapport.*$/i, "")
              : SHORT_CAT_LABELS[d.category] || d.category_label;
          const meta =
            d.extension === "pdf" && d.page_count
              ? `${d.page_count} s.`
              : d.sheet_count
              ? `${d.sheet_count} blad`
              : "";
          return `
            <button class="doc-item-btn ${isActive ? "active" : ""}" data-doc-id="${esc(d.id)}" title="${esc(d.title)}">
              <span class="doc-ext-badge ${esc(d.extension)}">${esc(d.extension)}</span>
              <span class="doc-item-label">${esc(shortLabel)}</span>
              <span class="doc-item-meta">${esc(meta)}</span>
            </button>
          `;
        })
        .join("");

      parts.push(`
        <div class="meeting-group ${expanded ? "expanded" : ""}" data-meeting-group="${esc(m.id)}">
          <button class="meeting-group-header" data-toggle-meeting="${esc(m.id)}">
            <span class="meeting-header-left">
              <span class="chevron">▸</span>
              <span class="meeting-name">${esc(m.month_label)}</span>
              <span class="meeting-type-dot ${esc(m.meeting_type)}">${m.meeting_type === "rapport" ? "PPR" : "Uppd."}</span>
            </span>
            <span class="rate-chip ${isHike ? "hike" : "hold"}">${esc(rateLabel)}</span>
          </button>
          <div class="meeting-docs-list">${docsHtml}</div>
        </div>
      `);
    }

    for (const up of data.upcoming_meetings || []) {
      parts.push(`
        <div class="meeting-upcoming-card" title="${esc(up.note || "")}">
          <div style="display:flex;justify-content:space-between;align-items:center;gap:6px;">
            <strong>${esc(up.title)}</strong>
            <span class="rate-chip upcoming">Kommande</span>
          </div>
          <div style="margin-top:3px;color:var(--ink-500);font-size:11.5px;">
            Möte ${esc(fmtDateSv(up.meeting_date))} · Besked ${esc(fmtDateSv(up.published_date))}
          </div>
        </div>
      `);
    }

    container.innerHTML = parts.join("");

    // Shared documents
    const sharedEl = document.getElementById("sidebar-shared");
    sharedEl.innerHTML = (data.shared_documents || [])
      .map((d) => {
        const isActive = state.activeDocId === d.id && state.activeView === "excel";
        return `
          <button class="doc-item-btn ${isActive ? "active" : ""}" data-doc-id="${esc(d.id)}" title="${esc(d.title)}">
            <span class="doc-ext-badge ${esc(d.extension)}">${esc(d.extension)}</span>
            <span class="doc-item-label">${esc(d.title)}</span>
            <span class="doc-item-meta">${d.sheet_count ? `${d.sheet_count} blad` : ""}</span>
          </button>
        `;
      })
      .join("");

    // Meta footer
    const s = data.stats;
    document.getElementById("sidebar-meta").innerHTML = `
      <strong>${s.total_documents} filer</strong> (${s.pdf_count} PDF · ${s.excel_count} Excel)<br/>
      ${s.total_pages.toLocaleString("sv-SE")} sidor · ${s.total_words.toLocaleString("sv-SE")} ord indexerade lokalt
    `;

    // Active state on overview home button
    document
      .getElementById("nav-overview-btn")
      .classList.toggle("active", state.activeView === "overview");
  }

  function updateTopNavActive(tab) {
    document.querySelectorAll(".nav-pill").forEach((b) => {
      b.classList.toggle("active", b.dataset.nav === tab);
    });
  }

  function switchView(viewName) {
    state.activeView = viewName;
    document.querySelectorAll(".view").forEach((v) => v.classList.remove("active"));
    const target = document.getElementById(`view-${viewName}`);
    if (target) target.classList.add("active");
    renderSidebar();
  }

  /* ---------- Overview Page Rendering ---------- */

  function showOverview(scrollSection = null, skipHash = false) {
    switchView("overview");
    updateTopNavActive(scrollSection || "overview");
    if (!skipHash) {
      updateHash(scrollSection ? { section: scrollSection } : {});
    }
    if (scrollSection) {
      const el = document.getElementById(`sec-${scrollSection}`);
      if (el) {
        requestAnimationFrame(() => el.scrollIntoView({ behavior: "smooth", block: "start" }));
      }
    } else {
      document.getElementById("main-pane").scrollTop = 0;
    }
  }

  function renderOverview() {
    const data = state.appData;
    const syn = data.synopsis || {};
    const stats = data.stats;
    const voting = data.voting_2026 || {};
    const lastHeld = [...(voting.meetings || [])].reverse().find((m) => m.held);
    const currentRate = lastHeld ? fmtNum(lastHeld.policy_rate) : "2,00";

    const overviewParas = (syn.overview_paragraphs || [])
      .map((p) => `<p>${esc(p)}</p>`)
      .join("");

    const themesHtml = (syn.key_themes || [])
      .map((t) => `<li><strong>${esc(t.title)}</strong>${esc(t.body)}</li>`)
      .join("");

    const html = `
      <div class="hero">
        <div class="hero-kicker">Sveriges Riksbank · Penningpolitisk årsgenomgång</div>
        <h1>${esc(syn.title || "Riksbankens penningpolitik 2026")}</h1>
        <p class="hero-lead">${esc(syn.lead || "Samlat lokalt arkiv och översikt av Riksbankens penningpolitiska beslut, protokoll, rapporter, uppdateringar och sifferunderlag under 2026.")}</p>
        <div class="kpi-grid">
          <div class="kpi-card">
            <div class="kpi-label">Aktuell styrränta</div>
            <div class="kpi-value accent-hike">${currentRate} %</div>
            <div class="kpi-sub">Höjd +0,25 pe den 3 nov (gäller 11 nov)</div>
          </div>
          <div class="kpi-card">
            <div class="kpi-label">Genomförda möten</div>
            <div class="kpi-value">${stats.meetings_held} av ${stats.meetings_scheduled}</div>
            <div class="kpi-sub">3 rapporter · 4 uppdateringar · dec kommande</div>
          </div>
          <div class="kpi-card">
            <div class="kpi-label">Enhällighet &amp; reservationer</div>
            <div class="kpi-value">0 reservationer</div>
            <div class="kpi-sub">Enhälliga beslut i samtliga ${stats.meetings_held} möten</div>
          </div>
          <div class="kpi-card">
            <div class="kpi-label">Arkiverade underlag</div>
            <div class="kpi-value">${stats.total_documents} filer</div>
            <div class="kpi-sub">${stats.pdf_count} PDF (${stats.total_pages} s.) · ${stats.excel_count} Excel</div>
          </div>
        </div>
      </div>

      <!-- Synopsis -->
      <section class="section-block" id="sec-synopsis">
        <div class="section-header">
          <div>
            <div class="section-kicker">Sammanfattning av året</div>
            <h2>Penningpolitikens utveckling under 2026</h2>
          </div>
          <div style="display:flex;gap:8px;flex-wrap:wrap;">
            <button class="btn-subtle" data-quick-open-last="protokoll">Läs novemberprotokollet</button>
            <button class="btn-subtle" data-quick-open-last="beslut">Läs novemberbeslutet</button>
          </div>
        </div>
        <div class="synopsis-grid">
          <div class="prose">${overviewParas}</div>
          <div class="themes-box">
            <h3>Huvudteman i 2026 års beslut</h3>
            <ul class="theme-list">${themesHtml}</ul>
          </div>
        </div>
      </section>

      <!-- Interactive Forecast Charts -->
      <section class="section-block" id="sec-forecasts">
        <div class="section-header">
          <div>
            <div class="section-kicker">Sifferunderlag · Utfall och prognoser</div>
            <h2>Räntebana och makroekonomiska prognoser</h2>
            <p class="section-desc">Jämför hur Riksbankens prognoser reviderats mellan rapporterna från december 2025 till september 2026 (samt novemberhöjningen till 2,00 %).</p>
          </div>
          ${
            data.forecasts && data.forecasts.source_doc_id
              ? `<button class="btn-subtle" data-doc-id="${esc(data.forecasts.source_doc_id)}">Öppna källfil (${esc(data.forecasts.source_meeting)})</button>`
              : ""
          }
        </div>
        <div class="chart-controls">
          <div class="segmented" id="metric-tabs"></div>
          <div style="font-size:12px;color:var(--ink-500);">Klicka i förklaringen för att visa/dölja årgångar · för muspekaren över diagrammet</div>
        </div>
        <div class="vintage-legend" id="vintage-legend"></div>
        <div class="chart-stage" id="chart-stage"></div>
        <div class="chart-footnote" id="chart-footnote"></div>
      </section>

      <!-- Executive Board Voting & Stances -->
      <section class="section-block" id="sec-board">
        <div class="section-header">
          <div>
            <div class="section-kicker">Direktionen · Röstning &amp; nyanser</div>
            <h2>Röstningsmatris och ledamotsprofiler 2026</h2>
            <p class="section-desc">Klicka på valfri cell i tabellen för att hoppa direkt till ledamotens anförande i det penningpolitiska protokollet.</p>
          </div>
          ${
            data.shared_documents && data.shared_documents[0]
              ? `<button class="btn-subtle" data-doc-id="${esc(data.shared_documents[0].id)}">Öppna Direktionens röstning (Excel)</button>`
              : ""
          }
        </div>
        ${
          syn.unanimity_note
            ? `<div class="unanimity-banner"><div><strong>Formell enighet – men tydliga nyanser i protokollen:</strong> ${esc(syn.unanimity_note)}</div></div>`
            : ""
        }
        <div class="table-scroll" id="voting-matrix-wrap"></div>
        <div class="member-cards" id="member-cards-wrap"></div>
      </section>

      <!-- Meeting-by-meeting timeline -->
      <section class="section-block" id="sec-meetings">
        <div class="section-header">
          <div>
            <div class="section-kicker">Kronologisk genomgång</div>
            <h2>Möte för möte under 2026</h2>
            <p class="section-desc">Kort synops av varje möte, beslut, direktionens framåtblickande kommunikation och direktlänkar till alla tillhörande dokument.</p>
          </div>
        </div>
        <div class="meeting-cards" id="meeting-cards-wrap"></div>
      </section>
    `;

    document.getElementById("overview-content").innerHTML = html;

    renderChartSection();
    renderVotingMatrix();
    renderMemberCards();
    renderMeetingCards();
  }

  /* ---------- Interactive SVG Forecast Chart ---------- */

  function renderChartSection() {
    const forecasts = state.appData.forecasts;
    if (!forecasts || !forecasts.series) return;

    const seriesList = Object.values(forecasts.series);
    const tabsEl = document.getElementById("metric-tabs");
    tabsEl.innerHTML = seriesList
      .map(
        (s) => `
        <button class="seg-btn ${s.key === state.activeMetric ? "active" : ""}" data-metric="${esc(s.key)}">
          ${esc(s.title)}
        </button>
      `
      )
      .join("");

    const activeSeries = forecasts.series[state.activeMetric] || seriesList[0];
    const legendEl = document.getElementById("vintage-legend");
    legendEl.innerHTML = activeSeries.vintages
      .map((v) => {
        const style = VINTAGE_COLORS[v.code] || { stroke: "#234674" };
        const isHidden = state.hiddenVintages.has(v.code);
        return `
          <button class="legend-toggle ${isHidden ? "off" : ""}" data-vintage="${esc(v.code)}">
            <span class="legend-swatch" style="background:${style.stroke};"></span>
            <span>${esc(v.label)}</span>
          </button>
        `;
      })
      .join("");

    drawSvgChart(activeSeries);
  }

  function drawSvgChart(series) {
    const stage = document.getElementById("chart-stage");
    const visibleVintages = series.vintages.filter((v) => !state.hiddenVintages.has(v.code));
    const allDatesSet = new Set();
    let minVal = Infinity;
    let maxVal = -Infinity;

    for (const v of visibleVintages) {
      for (const pt of v.points) {
        allDatesSet.add(pt.date);
        if (pt.value < minVal) minVal = pt.value;
        if (pt.value > maxVal) maxVal = pt.value;
      }
    }
    if (series.target != null) {
      minVal = Math.min(minVal, series.target);
      maxVal = Math.max(maxVal, series.target);
    }
    if (series.key === "styrranta") {
      maxVal = Math.max(maxVal, 4.0);
      minVal = Math.min(minVal, 1.5);
    }

    const dates = [...allDatesSet].sort();
    if (!dates.length) {
      stage.innerHTML = `<div class="loading-card">Välj minst en prognosårgång för att visa diagrammet.</div>`;
      return;
    }

    const padVal = Math.max(0.25, (maxVal - minVal) * 0.14);
    const yMin = Math.floor((minVal - padVal) * 2) / 2;
    const yMax = Math.ceil((maxVal + padVal) * 2) / 2;

    const W = 960;
    const H = 360;
    const m = { top: 22, right: 28, bottom: 38, left: 52 };
    const plotW = W - m.left - m.right;
    const plotH = H - m.top - m.bottom;

    const tMin = new Date(dates[0]).getTime();
    const tMax = new Date(dates[dates.length - 1]).getTime();
    const xScale = (dStr) => m.left + ((new Date(dStr).getTime() - tMin) / Math.max(1, tMax - tMin)) * plotW;
    const yScale = (val) => m.top + plotH - ((val - yMin) / Math.max(0.001, yMax - yMin)) * plotH;

    // Gridlines Y
    const yStep = yMax - yMin > 6 ? 1.0 : yMax - yMin > 3 ? 0.5 : 0.25;
    const yTicks = [];
    for (let y = Math.ceil(yMin / yStep) * yStep; y <= yMax + 1e-6; y += yStep) {
      yTicks.push(Number(y.toFixed(2)));
    }

    // X year ticks (Jan 1 / Q1 of each year)
    const years = [...new Set(dates.map((d) => d.slice(0, 4)))];
    const xTicks = years.map((yr) => {
      const firstOfYr = dates.find((d) => d.startsWith(yr)) || `${yr}-01-01`;
      return { yr, x: xScale(firstOfYr) };
    });

    // Build SVG paths (solid for actuals + forecast line per vintage)
    const pathsHtml = visibleVintages
      .map((v) => {
        const st = VINTAGE_COLORS[v.code] || { stroke: "#234674", dash: "", width: 2.2 };
        const dPath = v.points
          .map((pt, i) => `${i === 0 ? "M" : "L"}${xScale(pt.date).toFixed(1)},${yScale(pt.value).toFixed(1)}`)
          .join(" ");
        return `<path d="${dPath}" fill="none" stroke="${st.stroke}" stroke-width="${st.width}" ${
          st.dash ? `stroke-dasharray="${st.dash}"` : ""
        } stroke-linejoin="round" stroke-linecap="round"/>`;
      })
      .join("");

    // Today / Nov 2026 actual policy rate callout for styrranta
    let novMarkerHtml = "";
    if (series.key === "styrranta") {
      const nx = xScale("2026-11-11");
      const ny = yScale(2.0);
      novMarkerHtml = `
        <line x1="${nx.toFixed(1)}" y1="${m.top}" x2="${nx.toFixed(1)}" y2="${(m.top + plotH).toFixed(1)}" stroke="#9b2f26" stroke-width="1" stroke-dasharray="3 3" opacity="0.55"/>
        <circle cx="${nx.toFixed(1)}" cy="${ny.toFixed(1)}" r="5.5" fill="#9b2f26" stroke="#ffffff" stroke-width="2"/>
        <rect x="${(nx + 10).toFixed(1)}" y="${(ny - 28).toFixed(1)}" width="164" height="24" rx="4" fill="#9b2f26"/>
        <text x="${(nx + 92).toFixed(1)}" y="${(ny - 12).toFixed(1)}" text-anchor="middle" fill="#ffffff" font-size="11" font-weight="700">Nov 2026: höjd till 2,00 %</text>
      `;
    }

    // Target line (2% inflation target)
    let targetHtml = "";
    if (series.target != null) {
      const ty = yScale(series.target);
      targetHtml = `
        <line x1="${m.left}" y1="${ty.toFixed(1)}" x2="${W - m.right}" y2="${ty.toFixed(1)}" stroke="#95702c" stroke-width="1.3" stroke-dasharray="6 4"/>
        <rect x="${(W - m.right - 122).toFixed(1)}" y="${(ty - 22).toFixed(1)}" width="120" height="18" rx="3" fill="#fcfbf8" opacity="0.92"/>
        <text x="${(W - m.right - 6).toFixed(1)}" y="${(ty - 9).toFixed(1)}" text-anchor="end" fill="#95702c" font-size="11" font-weight="700">Inflationsmål 2,0 %</text>
      `;
    }

    stage.innerHTML = `
      <svg class="chart-svg" viewBox="0 0 ${W} ${H}" role="img" aria-label="${esc(series.title)}">
        ${yTicks
          .map(
            (y) => `
          <line x1="${m.left}" y1="${yScale(y).toFixed(1)}" x2="${W - m.right}" y2="${yScale(y).toFixed(1)}" stroke="#e6e1d7" stroke-width="1"/>
          <text x="${m.left - 8}" y="${(yScale(y) + 4).toFixed(1)}" text-anchor="end" fill="#5d6a7b" font-size="11.5" class="tabular">${fmtNum(y, yStep < 0.5 ? 2 : 1)}</text>
        `
          )
          .join("")}
        ${xTicks
          .map(
            (t) => `
          <line x1="${t.x.toFixed(1)}" y1="${m.top}" x2="${t.x.toFixed(1)}" y2="${m.top + plotH}" stroke="#efece5" stroke-width="1"/>
          <text x="${t.x.toFixed(1)}" y="${H - 12}" text-anchor="middle" fill="#5d6a7b" font-size="12" font-weight="600">${t.yr}</text>
        `
          )
          .join("")}
        <line x1="${m.left}" y1="${m.top + plotH}" x2="${W - m.right}" y2="${m.top + plotH}" stroke="#c9c1b3" stroke-width="1.2"/>
        ${targetHtml}
        ${pathsHtml}
        ${novMarkerHtml}
        <line id="chart-hover-line" x1="0" y1="${m.top}" x2="0" y2="${m.top + plotH}" stroke="#0f223d" stroke-width="1" stroke-dasharray="2 2" opacity="0"/>
        <g id="chart-hover-dots"></g>
        <rect id="chart-overlay" x="${m.left}" y="${m.top}" width="${plotW}" height="${plotH}" fill="transparent" style="cursor:crosshair;"/>
      </svg>
      <div class="chart-tooltip" id="chart-tooltip" hidden></div>
    `;

    // Footnote
    document.getElementById("chart-footnote").innerHTML = `
      <span>Enhet: <strong>${esc(series.unit)}</strong> · Serie-ID: <code>${esc(series.id)}</code></span>
      <span>Källa: ${esc(state.appData.forecasts.source_file)}</span>
    `;

    // Interactive hover tooltip
    const svg = stage.querySelector("svg");
    const overlay = stage.querySelector("#chart-overlay");
    const hoverLine = stage.querySelector("#chart-hover-line");
    const hoverDots = stage.querySelector("#chart-hover-dots");
    const tooltip = stage.querySelector("#chart-tooltip");

    // Pre-index values by date
    const vintageMaps = visibleVintages.map((v) => ({
      v,
      st: VINTAGE_COLORS[v.code] || { stroke: "#234674" },
      map: new Map(v.points.map((p) => [p.date, p])),
    }));

    overlay.addEventListener("mousemove", (ev) => {
      const rect = svg.getBoundingClientRect();
      const svgX = ((ev.clientX - rect.left) / rect.width) * W;
      const frac = Math.max(0, Math.min(1, (svgX - m.left) / plotW));
      const targetTime = tMin + frac * (tMax - tMin);

      // Nearest date
      let nearestDate = dates[0];
      let bestDist = Infinity;
      for (const d of dates) {
        const dist = Math.abs(new Date(d).getTime() - targetTime);
        if (dist < bestDist) {
          bestDist = dist;
          nearestDate = d;
        }
      }

      const cx = xScale(nearestDate);
      hoverLine.setAttribute("x1", cx.toFixed(1));
      hoverLine.setAttribute("x2", cx.toFixed(1));
      hoverLine.setAttribute("opacity", "0.65");

      const rows = [];
      const dots = [];
      for (const vm of vintageMaps) {
        const pt = vm.map.get(nearestDate);
        if (!pt) continue;
        const cy = yScale(pt.value);
        dots.push(
          `<circle cx="${cx.toFixed(1)}" cy="${cy.toFixed(1)}" r="4" fill="${vm.st.stroke}" stroke="#ffffff" stroke-width="1.5"/>`
        );
        rows.push(`
          <div class="chart-tooltip-row">
            <span><span style="display:inline-block;width:8px;height:8px;border-radius:50%;background:${vm.st.stroke};margin-right:6px;"></span>${esc(vm.v.label)}</span>
            <strong>${fmtNum(pt.value)} %${pt.forecast ? "" : " (utfall)"}</strong>
          </div>
        `);
      }
      hoverDots.innerHTML = dots.join("");

      const dateLabel =
        series.freq === "quarterly"
          ? `${nearestDate.slice(0, 4)} Kv${Math.ceil(parseInt(nearestDate.slice(5, 7), 10) / 3)}`
          : fmtDateSv(nearestDate);

      tooltip.innerHTML = `<div class="chart-tooltip-date">${esc(dateLabel)}</div>${rows.join("")}`;
      tooltip.hidden = false;

      const stageRect = stage.getBoundingClientRect();
      let left = ev.clientX - stageRect.left + 16;
      if (left + 210 > stageRect.width) left = ev.clientX - stageRect.left - 210;
      let top = ev.clientY - stageRect.top - 14;
      if (top < 8) top = 8;
      tooltip.style.left = `${Math.max(8, left)}px`;
      tooltip.style.top = `${top}px`;
    });

    overlay.addEventListener("mouseleave", () => {
      hoverLine.setAttribute("opacity", "0");
      hoverDots.innerHTML = "";
      tooltip.hidden = true;
    });
  }

  /* ---------- Voting Matrix & Member Profiles ---------- */

  function renderVotingMatrix() {
    const voting = state.appData.voting_2026;
    if (!voting || !voting.meetings) return;

    const meetingByDate = new Map(state.appData.meetings.map((m) => [m.meeting_date, m]));
    const cols = voting.meetings;

    const headerCells = cols
      .map((c) => {
        const m = meetingByDate.get(c.meeting_date);
        const label = m ? `${MONTH_SHORT[m.month_num]}` : fmtDateSv(c.meeting_date);
        return `<th>${esc(label)}<br/><span style="font-weight:400;font-size:10.5px;color:var(--ink-500);">${esc(c.meeting_date.slice(5))}</span></th>`;
      })
      .join("");

    const bodyRows = (voting.members || [])
      .map((mem) => {
        const cells = mem.votes
          .map((v) => {
            const m = meetingByDate.get(v.meeting_date);
            if (v.rate_change === null || v.rate_change === undefined) {
              return `<td><span class="vote-na">${m ? "Ej tillträdd" : "Planerat"}</span></td>`;
            }
            const isHike = Number(v.rate_change) > 0;
            const txt = isHike ? `+${fmtNum(v.rate_change)}` : "0,00";
            const page = m && m.speaker_pages ? m.speaker_pages[mem.name] : null;
            const protId = m ? m.protokoll_doc_id : null;
            if (protId) {
              return `
                <td>
                  <button class="vote-cell-btn ${isHike ? "hike" : "hold"}"
                    data-jump-doc="${esc(protId)}"
                    data-jump-page="${page || 1}"
                    data-jump-member="${esc(mem.name)}"
                    title="Öppna ${esc(mem.name)}s anförande i ${esc(m.title)} (s. ${page || 1})">
                    <span>${txt}</span>
                    <span class="vote-cell-sub">${page ? `s. ${page}` : "protokoll"}</span>
                  </button>
                </td>
              `;
            }
            return `<td><span class="rate-chip ${isHike ? "hike" : "hold"}">${txt}</span></td>`;
          })
          .join("");

        return `
          <tr>
            <td>${esc(mem.name)}</td>
            ${cells}
            <td><strong>${mem.holds}</strong> oför. / <strong>${mem.hikes}</strong> höjn.</td>
          </tr>
        `;
      })
      .join("");

    const footerCells = cols
      .map((c) => {
        if (!c.held) return `<td style="color:var(--ink-400);font-weight:500;">15 dec</td>`;
        return `<td>${fmtNum(c.policy_rate)} %<br/><span style="font-size:10.5px;font-weight:500;color:var(--ink-500);">${c.votes_for}–${c.votes_against}</span></td>`;
      })
      .join("");

    document.getElementById("voting-matrix-wrap").innerHTML = `
      <table class="voting-table">
        <thead>
          <tr>
            <th>Direktionsledamot</th>
            ${headerCells}
            <th>Totalt 2026</th>
          </tr>
        </thead>
        <tbody>${bodyRows}</tbody>
        <tfoot>
          <tr>
            <td>Beslutad styrränta (för–mot)</td>
            ${footerCells}
            <td>0 reservationer</td>
          </tr>
        </tfoot>
      </table>
    `;
  }

  function renderMemberCards() {
    const members = (state.appData.synopsis && state.appData.synopsis.members) || [];
    const wrap = document.getElementById("member-cards-wrap");
    if (!members.length) {
      wrap.innerHTML = "";
      return;
    }

    wrap.innerHTML = members
      .map((mem) => {
        const jumps = state.appData.meetings
          .map((m) => {
            const page = m.speaker_pages && m.speaker_pages[mem.name];
            if (!page || !m.protokoll_doc_id) return "";
            return `
              <button class="jump-pill"
                data-jump-doc="${esc(m.protokoll_doc_id)}"
                data-jump-page="${page}"
                title="Öppna ${esc(mem.name)} i ${esc(m.title)} (s. ${page})">
                ${MONTH_SHORT[m.month_num]} s.${page}
              </button>
            `;
          })
          .filter(Boolean)
          .join("");

        return `
          <article class="member-card">
            <div class="member-card-head">
              <div>
                <div class="member-name">${esc(mem.name)}</div>
                <div class="member-role">${esc(mem.role || "")}</div>
              </div>
              ${mem.stance_tag ? `<span class="stance-badge">${esc(mem.stance_tag)}</span>` : ""}
            </div>
            <p class="member-summary">${esc(mem.summary || "")}</p>
            <div class="member-jumps">${jumps}</div>
          </article>
        `;
      })
      .join("");
  }

  /* ---------- Meeting-by-Meeting Timeline Cards ---------- */

  function renderMeetingCards() {
    const synMeetings = (state.appData.synopsis && state.appData.synopsis.meetings) || {};
    const wrap = document.getElementById("meeting-cards-wrap");

    const cards = state.appData.meetings.map((m) => {
      const ms = synMeetings[m.id] || {};
      const voting = m.voting || {};
      const isHike = voting.rate_change && Number(voting.rate_change) > 0;
      const rateBadge = isHike
        ? `Höjd +0,25 pe → ${fmtNum(voting.policy_rate)} %`
        : `Oförändrad ${fmtNum(voting.policy_rate ?? 1.75)} %`;

      const docButtons = m.documents
        .map((d) => {
          const label =
            d.category === "fordjupning"
              ? `Fördjupning: ${d.title.replace(/,\s*Analys i penningpolitisk rapport.*$/i, "")}`
              : SHORT_CAT_LABELS[d.category] || d.category_label;
          return `<button class="doc-pill" data-doc-id="${esc(d.id)}" title="${esc(d.title)}">${esc(label)}</button>`;
        })
        .join("");

      const quoteHtml =
        ms.quote && ms.quote.text
          ? `
        <blockquote class="meeting-quote">
          ”${esc(ms.quote.text)}”
          <span class="meeting-quote-attr">
            — ${esc(ms.quote.speaker)}${ms.quote.page ? `, protokoll s. ${ms.quote.page}` : ""}
            ${
              m.protokoll_doc_id && ms.quote.page
                ? ` · <button class="text-btn" data-jump-doc="${esc(m.protokoll_doc_id)}" data-jump-page="${ms.quote.page}" style="padding:0 4px;">Läs i protokollet →</button>`
                : ""
            }
          </span>
        </blockquote>
      `
          : "";

      return `
        <article class="meeting-card ${isHike ? "is-hike" : ""}">
          <div class="meeting-card-top">
            <div>
              <h3 class="meeting-card-title">${esc(m.title)}</h3>
              <div class="meeting-card-dates">
                Möte ${esc(fmtDateSv(m.meeting_date))} · Besked ${esc(fmtDateSv(m.published_date))}
                ${ms.vote_summary ? ` · ${esc(ms.vote_summary)}` : ""}
              </div>
            </div>
            <div class="meeting-card-badges">
              <span class="meeting-type-dot ${esc(m.meeting_type)}">${m.meeting_type === "rapport" ? "Penningpolitisk rapport" : "Penningpolitisk uppdatering"}</span>
              <span class="rate-chip ${isHike ? "hike" : "hold"}">${esc(rateBadge)}</span>
            </div>
          </div>
          ${ms.summary ? `<p class="meeting-card-summary">${esc(ms.summary)}</p>` : ""}
          ${
            ms.guidance
              ? `<div class="meeting-card-guidance"><strong>Räntebana &amp; kommunikation:</strong> ${esc(ms.guidance)}</div>`
              : ""
          }
          ${
            ms.nuances
              ? `<div class="meeting-card-guidance"><strong>Nyanser i direktionen:</strong> ${esc(ms.nuances)}</div>`
              : ""
          }
          ${quoteHtml}
          <div class="meeting-doc-pills">${docButtons}</div>
        </article>
      `;
    });

    for (const up of state.appData.upcoming_meetings || []) {
      cards.push(`
        <article class="meeting-card" style="border-left-color:var(--gold-600);border-style:dashed;background:rgba(246,239,224,0.45);">
          <div class="meeting-card-top">
            <div>
              <h3 class="meeting-card-title">${esc(up.title)} (kommande)</h3>
              <div class="meeting-card-dates">Planerat möte ${esc(fmtDateSv(up.meeting_date))} · Besked och Penningpolitisk rapport publiceras ${esc(fmtDateSv(up.published_date))}</div>
            </div>
            <span class="rate-chip upcoming">Ej publicerat ännu</span>
          </div>
          <p class="meeting-card-summary" style="margin-bottom:0;color:var(--ink-700);">
            ${esc(up.note || "")}
          </p>
        </article>
      `);
    }

    wrap.innerHTML = cards.join("");
  }

  /* ---------- Document & Excel Opening ---------- */

  function renderMeetingRibbon(containerId, doc) {
    const el = document.getElementById(containerId);
    const meeting = state.meetingByDocId.get(doc.id);
    if (!meeting) {
      el.innerHTML = `
        <div class="ribbon-tabs">
          <span class="ribbon-meeting-label">Gemensamma underlag</span>
          <span class="ribbon-tab active">${esc(doc.title)}</span>
        </div>
        <div class="ribbon-nav-arrows">
          <button class="btn-subtle" data-go-overview>← Tillbaka till översikten</button>
        </div>
      `;
      return;
    }

    const mIdx = state.appData.meetings.findIndex((m) => m.id === meeting.id);
    const prevM = mIdx > 0 ? state.appData.meetings[mIdx - 1] : null;
    const nextM = mIdx < state.appData.meetings.length - 1 ? state.appData.meetings[mIdx + 1] : null;

    const tabs = meeting.documents
      .map((d) => {
        const label =
          d.category === "fordjupning"
            ? d.title.replace(/,\s*Analys i penningpolitisk rapport.*$/i, "").slice(0, 28) + "…"
            : SHORT_CAT_LABELS[d.category] || d.category_label;
        return `
          <button class="ribbon-tab ${d.id === doc.id ? "active" : ""}" data-doc-id="${esc(d.id)}" title="${esc(d.title)}">
            ${esc(label)}
          </button>
        `;
      })
      .join("");

    // Helper: pick matching category doc in adjacent meeting, or first doc
    const pickCounterpart = (targetMeeting) => {
      if (!targetMeeting) return null;
      const same = targetMeeting.documents.find((d) => d.category === doc.category);
      if (same) return same.id;
      if (doc.category === "rapport" || doc.category === "uppdatering") {
        const alt = targetMeeting.documents.find((d) => d.category === "rapport" || d.category === "uppdatering");
        if (alt) return alt.id;
      }
      return targetMeeting.documents[0]?.id || null;
    };

    const prevDocId = pickCounterpart(prevM);
    const nextDocId = pickCounterpart(nextM);

    el.innerHTML = `
      <div class="ribbon-tabs">
        <span class="ribbon-meeting-label">${esc(meeting.title)}</span>
        ${tabs}
      </div>
      <div class="ribbon-nav-arrows">
        <button class="btn-subtle" ${prevDocId ? `data-doc-id="${esc(prevDocId)}"` : "disabled"} title="${prevM ? esc(prevM.title) : ""}">
          ← ${prevM ? esc(MONTH_SHORT[prevM.month_num]) : "Föreg."}
        </button>
        <button class="btn-subtle" ${nextDocId ? `data-doc-id="${esc(nextDocId)}"` : "disabled"} title="${nextM ? esc(nextM.title) : ""}">
          ${nextM ? esc(MONTH_SHORT[nextM.month_num]) : "Nästa"} →
        </button>
      </div>
    `;
  }

  async function openDocument(docId, opts = {}) {
    const doc = state.docsById.get(docId);
    if (!doc) return;

    const meeting = state.meetingByDocId.get(docId);
    if (meeting) state.expandedMeetings.add(meeting.id);

    state.activeDocId = docId;
    state.activePage = opts.page || 1;
    if (opts.mode) state.docViewMode = opts.mode;
    state.docFindQuery = opts.find !== undefined ? opts.find : "";

    updateTopNavActive(null);

    if (doc.extension === "xlsx" || doc.extension === "xls") {
      if (!opts.skipHash) updateHash({ doc: docId });
      await renderExcelView(doc);
      return;
    }

    if (!opts.skipHash) {
      updateHash({
        doc: docId,
        page: state.activePage > 1 ? state.activePage : null,
        view: state.docViewMode,
        find: state.docFindQuery || null,
      });
    }
    await renderPdfDocView(doc);
  }

  async function renderPdfDocView(doc) {
    switchView("document");
    renderMeetingRibbon("doc-meeting-ribbon", doc);

    const toolbar = document.getElementById("doc-toolbar");
    toolbar.innerHTML = `
      <div class="doc-toolbar-title">
        <h2>${esc(doc.title)}</h2>
        <div class="doc-toolbar-meta">
          ${esc(doc.category_label)}
          ${doc.published_date ? ` · Publicerad ${esc(fmtDateSv(doc.published_date))}` : ""}
          ${doc.page_count ? ` · ${doc.page_count} sidor` : ""}
          ${doc.size_bytes ? ` · ${fmtSize(doc.size_bytes)}` : ""}
        </div>
      </div>
      <div class="doc-toolbar-actions">
        <div class="segmented" role="tablist" aria-label="Visningsläge">
          <button class="seg-btn ${state.docViewMode === "pdf" ? "active" : ""}" data-doc-mode="pdf">PDF-vy</button>
          <button class="seg-btn ${state.docViewMode === "text" ? "active" : ""}" data-doc-mode="text">Textvy (sökbar)</button>
          <button class="seg-btn ${state.docViewMode === "split" ? "active" : ""}" data-doc-mode="split">Delad vy</button>
        </div>
        <a class="btn-subtle" href="${esc(doc.local_path)}" target="_blank" rel="noopener">Öppna PDF ↗</a>
        <a class="btn-subtle" href="${esc(doc.url)}" target="_blank" rel="noopener" title="Originalkälla på riksbank.se">riksbank.se</a>
      </div>
    `;

    // Speaker jump bar for protokoll
    const speakerBar = document.getElementById("doc-speaker-bar");
    if (doc.speaker_pages && Object.keys(doc.speaker_pages).length) {
      const ordered = Object.entries(doc.speaker_pages).sort((a, b) => a[1] - b[1]);
      speakerBar.hidden = false;
      speakerBar.innerHTML = `
        <strong>Hoppa till ledamot i protokollet:</strong>
        ${ordered
          .map(
            ([name, pg]) => `
          <button class="jump-pill" data-goto-page="${pg}">
            ${esc(name)} <span style="color:var(--ink-500);font-weight:500;">s. ${pg}</span>
          </button>
        `
          )
          .join("")}
      `;
    } else {
      speakerBar.hidden = true;
      speakerBar.innerHTML = "";
    }

    const body = document.getElementById("doc-body");
    body.innerHTML = "";

    if (state.docViewMode === "pdf" || state.docViewMode === "split") {
      const pdfPane = document.createElement("div");
      pdfPane.className = "pdf-pane";
      pdfPane.innerHTML = `<iframe class="pdf-frame" id="pdf-iframe" src="${esc(doc.local_path)}#page=${state.activePage}" title="${esc(doc.title)}"></iframe>`;
      body.appendChild(pdfPane);
    }

    if (state.docViewMode === "text" || state.docViewMode === "split") {
      const textPane = document.createElement("div");
      textPane.className = "text-pane";
      textPane.innerHTML = `<div class="loading-card">Laddar extraherad text...</div>`;
      body.appendChild(textPane);

      const idx = await ensureSearchIndex();
      // Guard against stale async render if user clicked another doc
      if (state.activeDocId !== doc.id) return;
      const entry = idx.documents.find((d) => d.doc_id === doc.id);
      renderTextPane(textPane, doc, entry);
    }
  }

  function renderTextPane(textPane, doc, entry) {
    if (!entry || !entry.pages || !entry.pages.length) {
      textPane.innerHTML = `<div class="loading-card">Ingen extraherad text tillgänglig för detta dokument.</div>`;
      return;
    }

    const pageOptions = entry.pages
      .map((p) => `<option value="${p.page}" ${p.page === state.activePage ? "selected" : ""}>Sida ${p.page} av ${entry.page_count}</option>`)
      .join("");

    textPane.innerHTML = `
      <div class="text-pane-bar">
        <div style="display:flex;align-items:center;gap:6px;flex-wrap:wrap;">
          <input type="search" class="inline-find-input" id="doc-find-input" value="${esc(state.docFindQuery)}" placeholder="Sök i detta dokument..." />
          <span id="doc-find-counter" style="font-size:12px;color:var(--ink-500);font-variant-numeric:tabular-nums;"></span>
          <button class="btn-subtle" id="doc-find-prev" title="Föregående träff" hidden>↑</button>
          <button class="btn-subtle" id="doc-find-next" title="Nästa träff" hidden>↓</button>
        </div>
        <div style="display:flex;align-items:center;gap:6px;">
          <label for="text-page-select" style="font-size:12px;color:var(--ink-500);">Gå till:</label>
          <select id="text-page-select" class="page-select">${pageOptions}</select>
        </div>
      </div>
      <div class="text-reader-scroll" id="text-reader-scroll"></div>
    `;

    const scrollEl = textPane.querySelector("#text-reader-scroll");
    const findInput = textPane.querySelector("#doc-find-input");
    const pageSelect = textPane.querySelector("#text-page-select");

    function scrollToTextPage(pageNum, smooth = false) {
      const target = scrollEl.querySelector(`#text-page-${pageNum}`);
      if (!target) return;
      scrollEl.querySelectorAll(".text-page-sheet.target-page").forEach((el) => el.classList.remove("target-page"));
      target.classList.add("target-page");
      const delta = target.getBoundingClientRect().top - scrollEl.getBoundingClientRect().top;
      const topPos = Math.max(0, scrollEl.scrollTop + delta - 16);
      scrollEl.scrollTo({ top: topPos, behavior: smooth ? "smooth" : "auto" });
    }

    function renderPages(scrollToTargetPage = false) {
      const tokens = parseQueryTokens(state.docFindQuery);
      scrollEl.innerHTML = entry.pages
        .map(
          (p) => `
        <article class="text-page-sheet ${p.page === state.activePage ? "target-page" : ""}" id="text-page-${p.page}">
          <div class="text-page-header">
            <span>Sida ${p.page} av ${entry.page_count}</span>
            <button class="text-btn" data-open-pdf-page="${p.page}">Visa sida ${p.page} i PDF-vy</button>
          </div>
          <div class="text-page-content">${highlightHtml(p.text, tokens)}</div>
        </article>
      `
        )
        .join("");

      const marks = [...scrollEl.querySelectorAll("mark.hl")];
      state.docFindMatches = marks;
      state.docFindIdx = 0;

      const counter = textPane.querySelector("#doc-find-counter");
      const prevBtn = textPane.querySelector("#doc-find-prev");
      const nextBtn = textPane.querySelector("#doc-find-next");

      if (tokens.length) {
        counter.textContent = marks.length ? `1 / ${marks.length} träffar` : "0 träffar";
        prevBtn.hidden = marks.length <= 1;
        nextBtn.hidden = marks.length <= 1;
        if (marks.length) {
          const pageEl = scrollEl.querySelector(`#text-page-${state.activePage}`);
          const onPageMark = pageEl ? pageEl.querySelector("mark.hl") : null;
          if (onPageMark) {
            state.docFindIdx = marks.indexOf(onPageMark);
            marks[state.docFindIdx].classList.add("active-match");
            counter.textContent = `${state.docFindIdx + 1} / ${marks.length} träffar`;
            if (scrollToTargetPage && state.activePage > 1) {
              requestAnimationFrame(() => scrollToTextPage(state.activePage, false));
            } else {
              focusFindMatch(0, true);
            }
          } else if (scrollToTargetPage && state.activePage > 1) {
            requestAnimationFrame(() => scrollToTextPage(state.activePage, false));
          } else {
            focusFindMatch(0, true);
          }
        } else if (scrollToTargetPage && state.activePage > 1) {
          requestAnimationFrame(() => scrollToTextPage(state.activePage, false));
        }
      } else {
        counter.textContent = "";
        prevBtn.hidden = true;
        nextBtn.hidden = true;
        if (scrollToTargetPage && state.activePage > 1) {
          requestAnimationFrame(() => scrollToTextPage(state.activePage, false));
        }
      }
    }

    function focusFindMatch(delta, absolute = false) {
      const marks = state.docFindMatches;
      if (!marks.length) return;
      marks.forEach((m) => m.classList.remove("active-match"));
      if (!absolute) {
        state.docFindIdx = (state.docFindIdx + delta + marks.length) % marks.length;
      }
      const m = marks[state.docFindIdx];
      m.classList.add("active-match");
      const topPos = Math.max(0, m.getBoundingClientRect().top - scrollEl.getBoundingClientRect().top + scrollEl.scrollTop - scrollEl.clientHeight * 0.35);
      scrollEl.scrollTo({ top: topPos, behavior: "smooth" });
      textPane.querySelector("#doc-find-counter").textContent = `${state.docFindIdx + 1} / ${marks.length} träffar`;
    }

    renderPages(true);

    let findTimer;
    findInput.addEventListener("input", () => {
      clearTimeout(findTimer);
      findTimer = setTimeout(() => {
        state.docFindQuery = findInput.value;
        renderPages();
      }, 140);
    });

    textPane.querySelector("#doc-find-prev").addEventListener("click", () => focusFindMatch(-1));
    textPane.querySelector("#doc-find-next").addEventListener("click", () => focusFindMatch(1));

    pageSelect.addEventListener("change", () => {
      jumpToPage(parseInt(pageSelect.value, 10) || 1);
    });
  }

  function jumpToPage(pageNum) {
    state.activePage = pageNum;
    const doc = state.docsById.get(state.activeDocId);
    if (!doc) return;

    updateHash(
      {
        doc: doc.id,
        page: pageNum,
        view: state.docViewMode,
        find: state.docFindQuery || null,
      },
      true
    );

    // Force browser PDF viewer to jump to exact page by replacing iframe element
    const oldIframe = document.getElementById("pdf-iframe");
    if (oldIframe && oldIframe.parentElement) {
      const fresh = document.createElement("iframe");
      fresh.className = "pdf-frame";
      fresh.id = "pdf-iframe";
      fresh.title = doc.title;
      fresh.src = `${doc.local_path}#page=${pageNum}`;
      oldIframe.parentElement.replaceChild(fresh, oldIframe);
    }

    // Also scroll text reader if visible (exact viewport-relative delta)
    const scrollEl = document.getElementById("text-reader-scroll");
    const pageEl = document.getElementById(`text-page-${pageNum}`);
    if (scrollEl && pageEl) {
      scrollEl.querySelectorAll(".text-page-sheet.target-page").forEach((el) => el.classList.remove("target-page"));
      pageEl.classList.add("target-page");
      const delta = pageEl.getBoundingClientRect().top - scrollEl.getBoundingClientRect().top;
      const topPos = Math.max(0, scrollEl.scrollTop + delta - 16);
      scrollEl.scrollTo({ top: topPos, behavior: "auto" });
    }
    const sel = document.getElementById("text-page-select");
    if (sel) sel.value = String(pageNum);
  }

  /* ---------- Excel Viewer ---------- */

  async function renderExcelView(doc) {
    switchView("excel");
    renderMeetingRibbon("excel-meeting-ribbon", doc);

    const toolbar = document.getElementById("excel-toolbar");
    toolbar.innerHTML = `
      <div class="doc-toolbar-title">
        <h2>${esc(doc.title)}</h2>
        <div class="doc-toolbar-meta">
          ${esc(doc.category_label)}
          ${doc.sheet_count ? ` · ${doc.sheet_count} blad` : ""}
          ${doc.size_bytes ? ` · ${fmtSize(doc.size_bytes)}` : ""}
        </div>
      </div>
      <div class="doc-toolbar-actions">
        <a class="btn-subtle" href="${esc(doc.local_path)}" download>Ladda ner .xlsx ↓</a>
        <a class="btn-subtle" href="${esc(doc.url)}" target="_blank" rel="noopener">riksbank.se</a>
      </div>
    `;

    const body = document.getElementById("excel-body");
    body.innerHTML = `<div class="loading-card">Läser in arbetsbok...</div>`;

    try {
      const payload = await loadExcelData(doc);
      if (state.activeDocId !== doc.id) return;

      let activeSheetIdx = 0;
      let filterText = "";

      function renderTableRows(sheet) {
        const q = filterText.trim().toLowerCase();
        const filteredRows = q
          ? sheet.rows.filter((r, idx) => idx < 2 || r.some((c) => c != null && String(c).toLowerCase().includes(q)))
          : sheet.rows;

        const tableRows = filteredRows
          .map((row) => {
            const tds = row
              .map((cell) => {
                if (cell === null || cell === undefined || cell === "") return `<td></td>`;
                const isNum = typeof cell === "number";
                const text = isNum ? String(cell).replace(".", ",") : String(cell);
                return `<td class="${isNum ? "num" : ""}">${esc(text)}</td>`;
              })
              .join("");
            return `<tr>${tds}</tr>`;
          })
          .join("");

        const metaEl = body.querySelector(".excel-meta-note");
        const tbodyEl = body.querySelector(".excel-table tbody");
        if (metaEl) {
          const matchNote = q ? ` · ${filteredRows.length} matchande rader` : "";
          metaEl.innerHTML = `
            <strong>${esc(sheet.label)}</strong> · ${sheet.row_count.toLocaleString("sv-SE")} rader, ${sheet.col_count} kolumner${matchNote}
            ${sheet.truncated ? " (visar de första 250 raderna — ladda ner .xlsx för komplett tabell)" : ""}
          `;
        }
        if (tbodyEl) tbodyEl.innerHTML = tableRows;
      }

      function drawExcel() {
        const sheet = payload.sheets[activeSheetIdx] || payload.sheets[0];
        if (!sheet) {
          body.innerHTML = `<div class="loading-card">Arbetsboken innehåller inga läsbara blad.</div>`;
          return;
        }

        const tabsOrSelect =
          payload.sheets.length <= 12
            ? `<div class="excel-sheet-tabs">
                ${payload.sheets
                  .map(
                    (s, i) => `
                  <button class="sheet-tab ${i === activeSheetIdx ? "active" : ""}" data-sheet-idx="${i}" title="${esc(s.label)}">
                    ${esc(s.name)}
                  </button>
                `
                  )
                  .join("")}
              </div>`
            : `<div style="display:flex;align-items:center;gap:8px;">
                <label for="excel-sheet-select" style="font-size:12.5px;font-weight:600;color:var(--navy-900);">Blad (${payload.sheets.length} st):</label>
                <select id="excel-sheet-select" class="page-select" style="max-width:440px;">
                  ${payload.sheets
                    .map((s, i) => `<option value="${i}" ${i === activeSheetIdx ? "selected" : ""}>${esc(s.label)}</option>`)
                    .join("")}
                </select>
              </div>`;

        body.innerHTML = `
          <div class="excel-controls">
            ${tabsOrSelect}
            <input type="search" class="inline-find-input" id="excel-filter-input" value="${esc(filterText)}" placeholder="Filtrera rader i bladet..." />
          </div>
          <div class="excel-table-wrap">
            <div class="excel-meta-note"></div>
            <table class="excel-table"><tbody></tbody></table>
          </div>
        `;
        renderTableRows(sheet);

        body.querySelectorAll("[data-sheet-idx]").forEach((btn) => {
          btn.addEventListener("click", () => {
            activeSheetIdx = parseInt(btn.dataset.sheetIdx, 10);
            drawExcel();
          });
        });
        const sel = body.querySelector("#excel-sheet-select");
        if (sel) {
          sel.addEventListener("change", () => {
            activeSheetIdx = parseInt(sel.value, 10);
            drawExcel();
          });
        }
        const fInput = body.querySelector("#excel-filter-input");
        let t;
        fInput.addEventListener("input", () => {
          clearTimeout(t);
          t = setTimeout(() => {
            filterText = fInput.value;
            renderTableRows(sheet);
          }, 120);
        });
      }

      drawExcel();
    } catch (err) {
      body.innerHTML = `<div class="loading-card">Fel vid inläsning av Excel-fil: ${esc(err.message)}</div>`;
    }
  }

  /* ---------- Global Full-Text Search ---------- */

  async function showSearchView(skipHash = false) {
    switchView("search");
    updateTopNavActive("search");
    if (!skipHash) {
      updateHash({ tab: "search", q: state.searchQuery || null });
    }
    const container = document.getElementById("search-content");

    const catOptions = [
      { id: "all", label: "Alla dokument" },
      { id: "protokoll", label: "Protokoll" },
      { id: "rapport_upp", label: "Rapporter & uppdateringar" },
      { id: "beslut_prm", label: "Beslut & pressmeddelanden" },
      { id: "fordjupning", label: "Fördjupningar" },
      { id: "presstraff", label: "Pressträff" },
    ];

    const meetingOpts = [
      { id: "all", label: "Alla möten" },
      ...state.appData.meetings.map((m) => ({ id: m.id, label: MONTH_SHORT[m.month_num] })),
    ];

    container.innerHTML = `
      <div class="search-header-card">
        <h1>Fulltextsökning i 2026 års arkiv</h1>
        <input type="search" id="big-search-input" class="search-big-input" value="${esc(state.searchQuery)}"
          placeholder="Sök ord, fraser inom citattecken eller namn (t.ex. &quot;tillfälliga finanspolitiska&quot;, oljepris, kronan, Hjelm)..." />
        <div class="filter-row" style="margin-bottom:8px;">
          ${catOptions
            .map(
              (c) => `<button class="filter-chip ${state.searchCategory === c.id ? "active" : ""}" data-search-cat="${c.id}">${esc(c.label)}</button>`
            )
            .join("")}
        </div>
        <div class="filter-row">
          ${meetingOpts
            .map(
              (m) => `<button class="filter-chip ${state.searchMeeting === m.id ? "active" : ""}" data-search-meeting="${m.id}">${esc(m.label)}</button>`
            )
            .join("")}
        </div>
      </div>
      <div id="search-results-area"><div class="loading-card">Laddar sökindex...</div></div>
    `;

    const bigInput = document.getElementById("big-search-input");
    bigInput.focus();
    let timer;
    bigInput.addEventListener("input", () => {
      clearTimeout(timer);
      timer = setTimeout(() => {
        state.searchQuery = bigInput.value;
        document.getElementById("global-search-input").value = state.searchQuery;
        updateHash({ tab: "search", q: state.searchQuery || null }, true);
        runSearchAndRender();
      }, 120);
    });

    await ensureSearchIndex();
    runSearchAndRender();
  }

  function categoryMatchesFilter(cat, filter) {
    if (filter === "all") return true;
    if (filter === "rapport_upp") return cat === "rapport" || cat === "uppdatering";
    if (filter === "beslut_prm") return cat === "beslut" || cat === "pressmeddelande";
    return cat === filter;
  }

  function buildSnippet(text, tokens) {
    const lower = text.toLowerCase();
    let firstPos = -1;
    for (const t of tokens) {
      const idx = lower.indexOf(t.toLowerCase());
      if (idx !== -1 && (firstPos === -1 || idx < firstPos)) firstPos = idx;
    }
    const start = Math.max(0, firstPos - 105);
    const end = Math.min(text.length, firstPos + 210);
    const raw = text.slice(start, end).replace(/\s+/g, " ").trim();
    const prefix = start > 0 ? "…" : "";
    const suffix = end < text.length ? "…" : "";
    return prefix + highlightHtml(raw, tokens) + suffix;
  }

  function runSearchAndRender() {
    const area = document.getElementById("search-results-area");
    if (!area || !state.searchIndex) return;

    const tokens = parseQueryTokens(state.searchQuery);
    if (!tokens.length) {
      const suggestions = ["matmoms", "Hormuz", "räntebana", "oljepris", "reservation", "hushållens förtroende", "kronan", "utbudsstörningar"];
      area.innerHTML = `
        <div class="search-result-card">
          <div style="font-weight:600;color:var(--navy-900);margin-bottom:8px;">Förslag på sökningar i 2026 års material:</div>
          <div class="filter-row">
            ${suggestions.map((s) => `<button class="jump-pill" data-suggest-query="${esc(s)}">${esc(s)}</button>`).join("")}
          </div>
        </div>
      `;
      return;
    }

    const lowerTokens = tokens.map((t) => t.toLowerCase());
    const results = [];
    let totalMatchingPages = 0;

    for (const doc of state.searchIndex.documents) {
      if (!categoryMatchesFilter(doc.category, state.searchCategory)) continue;
      if (state.searchMeeting !== "all" && doc.meeting_id !== state.searchMeeting) continue;

      const pageHits = [];
      for (const p of doc.pages) {
        const lower = p.text.toLowerCase();
        if (lowerTokens.every((t) => lower.includes(t))) {
          pageHits.push({
            page: p.page,
            snippet: buildSnippet(p.text, tokens),
          });
        }
      }
      if (pageHits.length) {
        totalMatchingPages += pageHits.length;
        results.push({ doc, hits: pageHits });
      }
    }

    if (!results.length) {
      area.innerHTML = `
        <div class="search-status">Inga träffar för <strong>”${esc(state.searchQuery)}”</strong> med aktuella filter.</div>
      `;
      return;
    }

    const status = `<div class="search-status">Hittade <strong>${totalMatchingPages} sidor</strong> i <strong>${results.length} dokument</strong> för ”${esc(state.searchQuery)}”. Klicka på en träff för att öppna sidan direkt i Textvy.</div>`;

    const cards = results
      .map(({ doc, hits }) => {
        const meeting = state.meetingsById.get(doc.meeting_id);
        const shownHits = hits.slice(0, 6);
        const extra = hits.length > 6 ? `<div style="font-size:12px;color:var(--ink-500);padding:4px 10px;">+ ${hits.length - 6} ytterligare sidor i dokumentet</div>` : "";
        return `
          <div class="search-result-card">
            <div class="search-result-head">
              <button class="search-result-title" data-search-open-doc="${esc(doc.doc_id)}" data-search-open-page="${hits[0].page}">
                ${esc(doc.title)}
              </button>
              <div style="display:flex;gap:6px;align-items:center;">
                ${meeting ? `<span class="meeting-type-dot rapport">${esc(meeting.title)}</span>` : ""}
                <span class="meeting-type-dot uppdatering">${esc(SHORT_CAT_LABELS[doc.category] || doc.category_label)}</span>
                <span style="font-size:12px;color:var(--ink-500);">${hits.length} ${hits.length === 1 ? "sida" : "sidor"}</span>
              </div>
            </div>
            <div>
              ${shownHits
                .map(
                  (h) => `
                <div class="search-hit-row" data-search-open-doc="${esc(doc.doc_id)}" data-search-open-page="${h.page}">
                  <span class="page-badge">s. ${h.page}</span>
                  <span class="snippet-text">${h.snippet}</span>
                </div>
              `
                )
                .join("")}
              ${extra}
            </div>
          </div>
        `;
      })
      .join("");

    area.innerHTML = status + cards;
  }

  /* ---------- Event Delegation & Keyboard Shortcuts ---------- */

  function bindEvents() {
    // Sidebar toggle
    document.getElementById("sidebar-toggle").addEventListener("click", () => {
      document.getElementById("sidebar").classList.toggle("collapsed");
    });

    // Brand home & overview button
    document.getElementById("brand-home").addEventListener("click", (e) => {
      e.preventDefault();
      showOverview();
    });
    document.getElementById("nav-overview-btn").addEventListener("click", () => showOverview());

    // Sort meetings toggle
    document.getElementById("sort-meetings-btn").addEventListener("click", () => {
      state.sidebarAsc = !state.sidebarAsc;
      renderSidebar();
    });

    // Topbar nav pills
    document.querySelectorAll(".nav-pill").forEach((btn) => {
      btn.addEventListener("click", () => {
        const nav = btn.dataset.nav;
        if (nav === "search") showSearchView();
        else if (nav === "overview") showOverview();
        else showOverview(nav);
      });
    });

    // Topbar search input
    const topSearch = document.getElementById("global-search-input");
    let topTimer;
    topSearch.addEventListener("input", () => {
      clearTimeout(topTimer);
      topTimer = setTimeout(() => {
        state.searchQuery = topSearch.value;
        if (state.activeView !== "search") {
          showSearchView();
        } else {
          const big = document.getElementById("big-search-input");
          if (big) big.value = state.searchQuery;
          updateHash({ tab: "search", q: state.searchQuery || null }, true);
          runSearchAndRender();
        }
      }, 150);
    });
    topSearch.addEventListener("keydown", (e) => {
      if (e.key === "Enter") {
        state.searchQuery = topSearch.value;
        showSearchView();
      }
    });

    // Keyboard shortcuts: / or Cmd/Ctrl+K focuses search
    document.addEventListener("keydown", (e) => {
      const tag = (document.activeElement?.tagName || "").toLowerCase();
      const inField = tag === "input" || tag === "textarea" || tag === "select";
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        topSearch.focus();
        topSearch.select();
      } else if (e.key === "/" && !inField) {
        e.preventDefault();
        topSearch.focus();
        topSearch.select();
      }
    });

    // Delegated click handler across entire app
    document.body.addEventListener("click", (e) => {
      const target = e.target.closest("button, .search-hit-row");
      if (!target) return;

      if (target.dataset.toggleMeeting) {
        const mid = target.dataset.toggleMeeting;
        if (state.expandedMeetings.has(mid)) state.expandedMeetings.delete(mid);
        else state.expandedMeetings.add(mid);
        renderSidebar();
        return;
      }

      if (target.dataset.docId) {
        openDocument(target.dataset.docId, { page: 1 });
        return;
      }

      if (target.dataset.jumpDoc) {
        const pg = parseInt(target.dataset.jumpPage || "1", 10) || 1;
        const member = target.dataset.jumpMember || "";
        // Quote full board member name so exact phrase is highlighted (not partial substrings like "per")
        const findPhrase = member ? `"${member}"` : "";
        const mode = window.innerWidth >= 1180 ? "split" : "text";
        openDocument(target.dataset.jumpDoc, { page: pg, mode, find: findPhrase });
        return;
      }

      if (target.dataset.quickOpenLast) {
        const cat = target.dataset.quickOpenLast;
        const latest = state.appData.meetings[state.appData.meetings.length - 1];
        const found = latest && latest.documents.find((d) => d.category === cat);
        if (found) openDocument(found.id, { page: 1 });
        return;
      }

      if (target.dataset.metric) {
        state.activeMetric = target.dataset.metric;
        renderChartSection();
        return;
      }

      if (target.dataset.vintage) {
        const code = target.dataset.vintage;
        if (state.hiddenVintages.has(code)) state.hiddenVintages.delete(code);
        else state.hiddenVintages.add(code);
        renderChartSection();
        return;
      }

      if (target.dataset.docMode) {
        state.docViewMode = target.dataset.docMode;
        const doc = state.docsById.get(state.activeDocId);
        if (doc) openDocument(doc.id, { page: state.activePage, mode: state.docViewMode, find: state.docFindQuery });
        return;
      }

      if (target.dataset.gotoPage) {
        jumpToPage(parseInt(target.dataset.gotoPage, 10) || 1);
        return;
      }

      if (target.dataset.openPdfPage) {
        const pg = parseInt(target.dataset.openPdfPage, 10) || 1;
        state.docViewMode = "pdf";
        openDocument(state.activeDocId, { page: pg, mode: "pdf" });
        return;
      }

      if (target.hasAttribute("data-go-overview")) {
        showOverview();
        return;
      }

      if (target.dataset.searchCat) {
        state.searchCategory = target.dataset.searchCat;
        showSearchView(true);
        return;
      }

      if (target.dataset.searchMeeting) {
        state.searchMeeting = target.dataset.searchMeeting;
        showSearchView(true);
        return;
      }

      if (target.dataset.suggestQuery) {
        state.searchQuery = target.dataset.suggestQuery;
        document.getElementById("global-search-input").value = state.searchQuery;
        const big = document.getElementById("big-search-input");
        if (big) big.value = state.searchQuery;
        updateHash({ tab: "search", q: state.searchQuery }, true);
        runSearchAndRender();
        return;
      }

      if (target.dataset.searchOpenDoc) {
        const pg = parseInt(target.dataset.searchOpenPage || "1", 10) || 1;
        const mode = window.innerWidth >= 1180 ? "split" : "text";
        openDocument(target.dataset.searchOpenDoc, {
          page: pg,
          mode,
          find: state.searchQuery,
        });
      }
    });

    window.addEventListener("hashchange", applyHashRoute);
  }

  /* ---------- Bootstrap ---------- */

  async function init() {
    try {
      const resp = await fetch("data/app-data.json");
      if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
      const data = await resp.json();
      state.appData = data;

      for (const m of data.meetings) {
        state.meetingsById.set(m.id, m);
        for (const d of m.documents) {
          state.docsById.set(d.id, d);
          state.meetingByDocId.set(d.id, m);
        }
      }
      for (const d of data.shared_documents || []) {
        state.docsById.set(d.id, d);
      }

      // Expand the latest meeting by default
      if (data.meetings.length) {
        state.expandedMeetings.add(data.meetings[data.meetings.length - 1].id);
      }

      renderSidebar();
      renderOverview();
      bindEvents();
      applyHashRoute();

      // Warm up search index in background so searches & Textvy are instant
      ensureSearchIndex().catch(() => {});
    } catch (err) {
      document.getElementById("overview-content").innerHTML = `
        <div class="hero">
          <h1>Kunde inte ladda data</h1>
          <p class="hero-lead">Starta sidan via lokal webbserver (<code>./serve.sh</code>) så att <code>data/app-data.json</code> kan läsas in. Tekniskt fel: ${esc(err.message)}</p>
        </div>
      `;
    }
  }

  init();
})();
