"use strict";
// GTM Studio front end. All text is inserted with textContent (never innerHTML), so data from
// SMARTe or the AI model cannot inject markup. All SMARTe and AI calls happen on the server.

const csrf = document.querySelector('meta[name="csrf"]').content;
const $ = (id) => document.getElementById(id);

const state = {
  filters: null,       // {company, person} as accepted by the server
  page: 1,
  pages: 1,
  selected: new Map(), // company_id/name -> account (company-level data only)
  ranked: [],
  briefAccount: null,
};

function h(tag, attrs, ...kids) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs || {})) {
    if (v === false || v == null) continue;
    if (k === "class") el.className = v;
    else if (k === "text") el.textContent = v;
    else if (k.startsWith("on")) el.addEventListener(k.slice(2), v);
    else el.setAttribute(k, v === true ? "" : v);
  }
  for (const kid of kids.flat()) {
    if (kid == null || kid === false) continue;
    el.append(kid.nodeType ? kid : document.createTextNode(String(kid)));
  }
  return el;
}

async function api(path, body) {
  const resp = await fetch(path, {
    method: "POST",
    headers: { "Content-Type": "application/json", "X-CSRF-Token": csrf },
    body: JSON.stringify(body || {}),
  });
  let data = {};
  try { data = await resp.json(); } catch (_) { /* not JSON */ }
  if (resp.status === 401) { location.href = "/login"; throw new Error("Signed out"); }
  if (!resp.ok) throw new Error((data.error && data.error.message) || `Request failed (${resp.status})`);
  return data;
}

function say(el, kind, messages) {
  el.className = "status" + (kind ? " " + kind : "");
  el.replaceChildren();
  const list = [].concat(messages || []).filter(Boolean);
  if (list.length === 1) el.textContent = list[0];
  else if (list.length) el.append(h("ul", null, list.map((m) => h("li", { text: m }))));
}

async function busy(button, statusEl, label, fn) {
  const original = button.textContent;
  button.disabled = true;
  button.textContent = "Working…";
  say(statusEl, "busy", label);
  try {
    await fn();
  } catch (err) {
    say(statusEl, "error", err.message);
  } finally {
    button.disabled = false;
    button.textContent = original;
  }
}

const key = (a) => a.company_id || a.name;
const num = (n) => (typeof n === "number" ? n.toLocaleString() : n || "–");

// ---------- tabs ----------
const tabs = ["plan", "target", "engage"];
function showTab(name) {
  for (const t of tabs) {
    $("tab-" + t).setAttribute("aria-selected", String(t === name));
    $("panel-" + t).hidden = t !== name;
  }
  if (name === "target") refreshTarget();
  if (name === "engage") refreshPicker();
}
for (const t of tabs) $("tab-" + t).addEventListener("click", () => showTab(t));

$("logout").addEventListener("click", async () => {
  try { await api("/logout"); } finally { location.href = "/login"; }
});

// ---------- Plan ----------
$("icp-build").addEventListener("click", () =>
  busy($("icp-build"), $("plan-status"), "Turning your description into filters…", async () => {
    const out = await api("/api/icp/parse", { text: $("icp-text").value });
    state.filters = out.filters;
    $("filters-json").value = JSON.stringify(out.filters, null, 2);
    $("filters-summary").textContent = out.summary;
    $("filters-source").textContent = out.source === "ai" ? "AI-written, please check" : "Built with basic keyword rules";
    $("filters-box").hidden = false;
    $("results-box").hidden = true;
    $("size-box").hidden = true;
    say($("plan-status"), out.warnings.length ? "warn" : "", out.warnings);
  })
);

function readFilters() {
  try { return JSON.parse($("filters-json").value); } catch (_) { throw new Error("The filters are not valid JSON. Fix the text and try again."); }
}

async function runSearch(page) {
  const filters = readFilters();
  const [found, size] = await Promise.all([
    api("/api/icp/search", { filters, page, pageSize: 10 }),
    page === 1 ? api("/api/icp/size", { filters }).catch(() => null) : Promise.resolve(null),
  ]);
  state.filters = found.filters;
  state.page = found.result.page || page;
  state.pages = found.result.pages || 1;
  $("filters-json").value = JSON.stringify(found.filters, null, 2);
  if (size) renderSize(size.stats);
  renderResults(found.result);
  say($("plan-status"), "", found.result.total ? "" : "No accounts matched. Try fewer or broader filters.");
}

$("icp-search").addEventListener("click", () =>
  busy($("icp-search"), $("plan-status"), "Searching SMARTe…", () => { state.selected.clear(); return runSearch(1); })
);
$("prev").addEventListener("click", () => busy($("prev"), $("plan-status"), "Loading…", () => runSearch(Math.max(1, state.page - 1))));
$("next").addEventListener("click", () => busy($("next"), $("plan-status"), "Loading…", () => runSearch(state.page + 1)));

function renderSize(stats) {
  const box = $("size-box");
  box.replaceChildren(
    h("div", { class: "card" }, h("div", { class: "big", text: num(stats.companies) }), h("div", { class: "lbl", text: "companies match (market size)" })),
    h("div", { class: "card" }, h("div", { class: "big", text: num(stats.persons) }), h("div", { class: "lbl", text: "people at those companies" })),
    ...stats.breakdown.slice(0, 2).map((r) => h("div", { class: "card" }, h("div", { class: "big", text: num(r.count) }), h("div", { class: "lbl", text: r.label })))
  );
  box.hidden = false;
}

function renderResults(result) {
  const body = $("results-table").querySelector("tbody");
  body.replaceChildren();
  for (const c of result.items) {
    const id = "pick-" + key(c).replace(/[^a-z0-9]/gi, "");
    const box = h("input", { type: "checkbox", id, "aria-label": "Select " + c.name });
    box.checked = state.selected.has(key(c));
    box.addEventListener("change", () => {
      if (box.checked) {
        if (state.selected.size >= 10) { box.checked = false; say($("plan-status"), "warn", "You can rank at most 10 accounts at a time."); return; }
        state.selected.set(key(c), c);
      } else state.selected.delete(key(c));
      updateSelected();
    });
    body.append(h("tr", null, h("td", null, box), h("td", { text: c.name || "–" }), h("td", { text: c.country || "–" }), h("td", { text: c.employee_range || "–" }), h("td", { text: c.revenue_range || "–" })));
  }
  $("results-count").textContent = `${num(result.total)} total`;
  $("page-label").textContent = `Page ${state.page} of ${state.pages}`;
  $("prev").disabled = state.page <= 1;
  $("next").disabled = state.page >= state.pages;
  $("results-box").hidden = false;
  updateSelected();
}

function updateSelected() {
  $("selected-count").textContent = `${state.selected.size} selected`;
  $("go-rank").disabled = state.selected.size === 0;
}

$("go-rank").addEventListener("click", () => { showTab("target"); $("rank-run").click(); });

// ---------- Target ----------
function refreshTarget() {
  const has = state.selected.size > 0;
  $("rank-empty").hidden = has || state.ranked.length > 0;
  $("rank-actions").hidden = !has;
  $("rank-note").textContent = has ? `${state.selected.size} account(s) selected` : "";
}

function signalLine(s) {
  const age = s.age_days == null ? "" : ` · ${s.age_days} days ago`;
  return h("li", null, h("b", { text: s.category }), ": " + s.title + age);
}

function renderRanked(list) {
  $("rank-list").replaceChildren(
    ...list.map((a, i) =>
      h("article", { class: "acct" },
        h("div", { class: "acct-head" },
          h("div", { class: "score " + a.tier, "aria-label": `Score ${a.score}`, text: a.score }),
          h("div", null,
            h("h4", null, `${i + 1}. ${a.name}`, h("span", { class: "pill " + a.tier, text: a.tier })),
            h("div", { class: "meta", text: [a.industry, a.country, a.employee_range && a.employee_range + " staff"].filter(Boolean).join(" · ") }))),
        h("p", { class: "why" }, a.why_now, h("span", { class: "tag", text: a.why_source === "ai" ? "AI-written" : "Template" })),
        h("div", { class: "cols" },
          h("div", null, h("b", null, `Fit ${a.fit.score}/100`, h("span", { class: "tag src", text: "SMARTe Enrich" })),
            h("ul", null, a.fit.reasons.map((r) => h("li", { class: "good", text: r })), a.fit.gaps.map((r) => h("li", { class: "gap", text: r })))),
          h("div", null, h("b", null, a.signal.state === "unavailable" ? "Signals unavailable" : a.signal.state === "untracked" ? "Not tracked in Signals" : `Heat ${a.signal.score}/100 · ${a.signal.total} signal(s)`, h("span", { class: "tag src", text: "SMARTe Signals" })),
            h("ul", null, (a.signal.top || []).map(signalLine)))),
        a.warnings.length ? h("p", { class: "meta", text: a.warnings.join(" ") }) : null,
        h("div", { class: "row" }, h("button", { class: "ghost", type: "button", onclick: () => openBrief(a) }, "Prepare a brief"))
      )
    )
  );
}

$("rank-run").addEventListener("click", () =>
  busy($("rank-run"), $("target-status"), "Checking fit and signals for each account…", async () => {
    const accounts = [...state.selected.values()];
    const out = await api("/api/target/rank", { accounts, filters: state.filters || readSafe() });
    state.ranked = out.accounts;
    renderRanked(out.accounts);
    $("rank-empty").hidden = true;
    say($("target-status"), out.warnings.length ? "warn" : "", out.warnings);
  })
);

function readSafe() { try { return readFilters(); } catch (_) { return {}; } }

// ---------- Engage ----------
function refreshPicker() {
  const pick = $("b-pick");
  const seen = new Map();
  for (const a of [...state.selected.values(), ...state.ranked]) seen.set(key(a), a);
  pick.replaceChildren(h("option", { value: "", text: "Choose an account…" }), ...[...seen.entries()].map(([k, a]) => h("option", { value: k, text: a.name })));
  pick.onchange = () => {
    const a = seen.get(pick.value);
    if (a) { state.briefAccount = a; $("b-name").value = a.name || ""; $("b-site").value = a.website || ""; }
  };
  if (state.briefAccount && seen.has(key(state.briefAccount))) pick.value = key(state.briefAccount);
}

function openBrief(a) {
  state.briefAccount = a;
  showTab("engage");
  $("b-name").value = a.name || "";
  $("b-site").value = a.website || "";
  $("b-pick").value = key(a);
}

function section(title, ...kids) { return h("section", null, h("h4", { text: title }), ...kids); }
function list(items) { return h("ul", null, items.map((t) => h("li", { text: t }))); }

function renderBrief(out) {
  const b = out.brief;
  const co = out.company;
  const box = $("brief-out");
  box.className = "out";
  box.replaceChildren(
    section(`${co.name || "Account"}`,
      h("p", { class: "meta", text: [co.industry, co.country, co.employee_range && co.employee_range + " staff", co.last_funding_round].filter(Boolean).join(" · ") }),
      h("p", null, b.summary, h("span", { class: "tag", text: out.brief_source === "ai" ? "AI-written" : "Template" }))),
    section("Why now", h("p", { text: b.whyNow || "No recent signals." }),
      out.signals.length ? list(out.signals.slice(0, 4).map((s) => `${s.category}: ${s.title}`)) : null,
      h("p", { class: "source", text: "Signals: SMARTe Signals." })),
    out.committee.length ? section("Buying committee (job titles only)", list(out.committee.map((c) => `${c.title} (${[].concat(c.seniority).join(", ") || "n/a"})`)), h("p", { class: "source", text: "Titles: SMARTe Discover. No names or contact details are fetched." })) : null,
    b.talkingPoints.length ? section("Talking points", list(b.talkingPoints)) : null,
    b.discoveryQuestions.length ? section("Discovery questions", list(b.discoveryQuestions)) : null,
    b.objections.length ? section("Likely objections", list(b.objections.map((o) => `${o.objection} → ${o.response}`))) : null,
    section("First-touch draft", h("p", { class: "meta", text: "Subject: " + (b.firstTouch.subject || "") }), h("div", { class: "draft", text: b.firstTouch.body }),
      h("div", { class: "row" }, h("button", { class: "ghost", type: "button", onclick: () => copy(`Subject: ${b.firstTouch.subject}\n\n${b.firstTouch.body}`) }, "Copy draft")),
      h("p", { class: "source", text: "This is a draft for you to edit. Nothing is sent from this app." })),
    h("p", { class: "source", text: "Sources used: " + out.sources.join(", ") })
  );
  box.hidden = false;
}

// Browsers hide navigator.clipboard on plain http:// pages, so fall back to a hidden text box.
function copyFallback(text) {
  const box = document.createElement("textarea");
  box.value = text;
  box.readOnly = true;
  box.className = "copy-box";
  document.body.appendChild(box);
  box.select();
  try { return document.execCommand("copy"); } catch (_) { return false; } finally { box.remove(); }
}

async function copy(text) {
  let ok;
  try { await navigator.clipboard.writeText(text); ok = true; } catch (_) { ok = copyFallback(text); }
  if (ok) say($("engage-status"), "", "Copied."); else say($("engage-status"), "warn", "Could not copy. Select the text and copy it by hand.");
}

async function makeBrief() {
  const picked = state.briefAccount && $("b-name").value === (state.briefAccount.name || "") ? state.briefAccount : {};
  const account = { company_id: picked.company_id, name: $("b-name").value.trim(), website: $("b-site").value.trim() };
  const out = await api("/api/brief", { account, seller: { product: $("b-product").value }, tone: $("b-tone").value, filters: state.filters || {} });
  renderBrief(out);
  $("b-again").hidden = false;
  say($("engage-status"), out.warnings.length ? "warn" : "", out.warnings);
}

$("b-run").addEventListener("click", () => busy($("b-run"), $("engage-status"), "Gathering facts and writing the brief…", makeBrief));
$("b-again").addEventListener("click", () => busy($("b-again"), $("engage-status"), "Writing again…", makeBrief));

showTab("plan");
