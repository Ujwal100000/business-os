const { createClient } = supabase;
const db = createClient(window.BOS_CONFIG.supabaseUrl, window.BOS_CONFIG.anonKey, {
  auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true },
});

const $ = (id) => document.getElementById(id);
const esc = (s) => String(s == null ? "" : s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
const n0 = (v) => Number(v || 0).toLocaleString();
const pct = (v) => (v == null ? "not measured" : (Number(v) * 100).toFixed(1) + "%");
const pos1 = (v) => (v == null || Number(v) === 0 ? "not ranked" : Number(v).toFixed(1));
const monthName = (d) => new Date(d + "T00:00:00").toLocaleDateString("en-US", { month: "short", year: "2-digit" });
const money = (v) => "$" + Number(v || 0).toLocaleString("en-US", { maximumFractionDigits: 0 });
const companiesLabel = (n) => n + (Number(n) === 1 ? " company" : " companies");

const MODULES = [
  { key: "overview", label: "Overview" },
  { key: "search", label: "Search Console" },
  { key: "analytics", label: "Google Analytics" },
  { key: "clients", label: "Clients" },
  { key: "sales", label: "Sales", sub: [
    { key: "pipeline", label: "Prospect Pipeline" },
    { key: "partners", label: "Partners" },
  ] },
  { key: "finance", label: "Finance" },
  { key: "marketing", label: "Marketing", sub: [
    { key: "social", label: "Social posts" },
    { key: "blog-plan", label: "Blog Plan" },
  ] },
  { key: "technology", label: "Technology", sub: [
    { key: "tools", label: "Tools" },
    { key: "build", label: "Build" },
  ] },
  { key: "connections", label: "Connected accounts" },
  { key: "team", label: "Team" },
  { key: "profile", label: "Company profile" },
];

/* Each module owns its own sub-items, so a sub-item can never drift into the
   wrong group. NAV_ITEMS flattens them for routing and titles. */
const SUB_ITEMS = MODULES.reduce((acc, m) => acc.concat(m.sub || []), []);
const NAV_ITEMS = MODULES.concat(SUB_ITEMS);

/* One ordered stage list shared by Sales, Prospect Pipeline and Blog Plan,
   so an empty stage still shows up and the count never hides a gap. */
const LEAD_STAGES = ["Sourced", "Qualified", "Contacted", "Offer Made", "In Negotiation", "Won", "Nurture", "Lost"];
const CONTENT_STAGES = ["Ideated", "Drafting", "In review", "Published", "Indexed", "Ranking"];

/* Build board columns, in the order work actually travels. */
const BUILD_STAGES = [
  { key: "requested", label: "Requested" },
  { key: "approved", label: "Approved" },
  { key: "building", label: "Building" },
  { key: "shipped", label: "Shipped" },
  { key: "functional", label: "Functional" },
];

const state = { user: null, workspace: null, myRole: null, companies: [], slug: null, module: "overview", cache: {} };

async function signOut() {
  await db.auth.signOut();
  location.replace("login.html");
}
$("signOut").addEventListener("click", signOut);
$("signOutSetup").addEventListener("click", signOut);

/* ---------------- boot ---------------- */
async function boot() {
  const { data: { session } } = await db.auth.getSession();
  if (!session) { location.replace("login.html"); return; }
  state.user = session.user;
  $("userEmail").textContent = session.user.email || "";

  /* An invited person gets their membership the moment they sign in. */
  const { error: claimErr } = await db.rpc("claim_invites");
  if (claimErr) console.warn("claim_invites", claimErr.message);

  const { data: mem } = await db.from("memberships").select("workspace_id, role, workspaces(id, name, plan)").eq("user_id", state.user.id).limit(1);
  $("boot").classList.add("hide");
  if (!mem || !mem.length) { $("setup").classList.remove("hide"); return; }
  state.workspace = mem[0].workspaces;
  state.myRole = mem[0].role;
  $("shell").classList.remove("hide");
  $("wsNameOut").textContent = state.workspace.name;

  const { data: companies } = await db.from("companies").select("*").eq("workspace_id", state.workspace.id).order("sort_order");
  state.companies = companies || [];
  $("wsMeta").textContent = companiesLabel(state.companies.length);

  const { data: sites } = await db.from("sites").select("company_id, name, url, index_status, impressions_90d").eq("workspace_id", state.workspace.id);
  state.sites = sites || [];

  renderCompanies();
  route();
  window.addEventListener("hashchange", route);
}

$("setupForm").addEventListener("submit", async (e) => {
  e.preventDefault();
  const name = $("wsName").value.trim();
  if (!name) return;
  const { error } = await db.rpc("create_workspace", { ws_name: name });
  if (error) { $("setupAlert").textContent = error.message; $("setupAlert").classList.add("show"); return; }
  location.reload();
});

function route() {
  const parts = (location.hash || "").replace(/^#\/?/, "").split("/").filter(Boolean);
  if (parts.length === 0) {
    location.hash = "overview/" + (state.companies[0] ? state.companies[0].slug : "");
    return;
  }
  const modKeys = NAV_ITEMS.map((m) => m.key);
  if (parts.length === 1 && state.companies.some((c) => c.slug === parts[0])) {
    location.hash = "overview/" + parts[0];
    return;
  }
  state.module = modKeys.indexOf(parts[0]) >= 0 ? parts[0] : "overview";
  state.slug = parts[1] || (state.companies[0] ? state.companies[0].slug : null);
  renderCompanies();
  renderNav();
  renderView();
}

function currentCompany() {
  return state.companies.find((c) => c.slug === state.slug) || state.companies[0];
}

function renderCompanies() {
  $("companyList").innerHTML = state.companies
    .map((c) => {
      const on = c.slug === state.slug ? " on" : "";
      const site = (state.sites || []).find((s) => s.company_id === c.id);
      const dot = site ? (Number(site.impressions_90d) > 0 ? "live" : "quiet") : "";
      return `<button class="company-item${on}" data-slug="${esc(c.slug)}">
        <span class="cd ${dot}"></span><span class="nm">${esc(c.name)}</span></button>`;
    })
    .join("");
  $("companyList").querySelectorAll(".company-item").forEach((el) => {
    el.addEventListener("click", () => { location.hash = state.module + "/" + el.dataset.slug; });
  });
}

/* ---------------- add company ---------------- */
const slugify = (s) => String(s || "").toLowerCase().trim().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 60);

function openCompanyModal() {
  $("cAlert").classList.remove("show");
  $("companyForm").reset();
  $("companyModal").classList.remove("hide");
  $("cName").focus();
}
function closeCompanyModal() { $("companyModal").classList.add("hide"); }

$("addCompanyBtn").addEventListener("click", openCompanyModal);
$("cCancel").addEventListener("click", closeCompanyModal);
$("companyModal").addEventListener("click", (e) => { if (e.target.id === "companyModal") closeCompanyModal(); });

$("companyForm").addEventListener("submit", async (e) => {
  e.preventDefault();
  const name = $("cName").value.trim();
  const domain = $("cDomain").value.trim().replace(/^https?:\/\//, "").replace(/\/$/, "");
  const industry = $("cIndustry").value.trim();
  const fail = (m) => { $("cAlert").textContent = m; $("cAlert").classList.add("show"); };
  if (!name) return;
  if (!state.workspace) return fail("Create your workspace first.");
  let slug = slugify(name) || "company";
  let n = 2;
  while (state.companies.some((c) => c.slug === slug)) { slug = (slugify(name) || "company") + "-" + n; n += 1; }
  $("cSave").disabled = true;
  const { data, error } = await db.from("companies").insert({
    workspace_id: state.workspace.id,
    slug,
    name,
    domain: domain || null,
    industry: industry || null,
    sort_order: state.companies.length,
  }).select().single();
  $("cSave").disabled = false;
  if (error) return fail(error.message);
  state.companies = state.companies.concat([data]);
  $("wsMeta").textContent = companiesLabel(state.companies.length);
  closeCompanyModal();
  location.hash = data.slug + "/overview";
  renderCompanies();
});

function renderNav() {
  const m = state.module;
  $("moduleNav").innerHTML = MODULES.map((x) => {
    const kidOn = (x.sub || []).some((k) => k.key === m);
    const cls = m === x.key ? " on" : kidOn ? " grp" : "";
    return `<button class="module-item${cls}${x.sub ? " has-sub" : ""}" data-mod="${x.key}">${x.label}</button>`;
  }).join("");
  $("moduleNav").querySelectorAll(".module-item").forEach((el) => {
    el.addEventListener("click", () => {
      const keep = state.slug || (state.companies[0] ? state.companies[0].slug : "");
      location.hash = el.dataset.mod + "/" + keep;
    });
  });
  const modLabel = (NAV_ITEMS.find((x) => x.key === state.module) || {}).label || "Overview";
  const parent = MODULES.find((x) => (x.sub || []).some((k) => k.key === state.module));
  $("colTitle").textContent = parent ? parent.label : modLabel === "Overview" ? "Companies" : modLabel;
  $("colSub").textContent = state.companies.length + (state.companies.length === 1 ? " company" : " companies");
  renderSubNav(parent);
}

/* Sub-items sit in a horizontal strip above the view, per company, so the
   rail stays short no matter how many sections a module collects. */
function renderSubNav(parent) {
  const el = $("subNav");
  if (!el) return;
  const self = MODULES.find((x) => x.key === state.module && x.sub);
  const owner = parent ? MODULES.find((x) => x.key === parent.key) : self || null;
  if (!owner) { el.innerHTML = ""; return; }
  const tabs = [{ key: owner.key, label: owner.label + " overview" }].concat(owner.sub);
  el.innerHTML = tabs.map((k) => `<button class="subnav-tab${state.module === k.key ? " on" : ""}" data-mod="${k.key}">${k.label}</button>`).join("");
  el.querySelectorAll(".subnav-tab").forEach((b) => {
    b.addEventListener("click", () => {
      const keep = state.slug || (state.companies[0] ? state.companies[0].slug : "");
      location.hash = b.dataset.mod + "/" + keep;
    });
  });
}

/* ---------------- data ---------------- */
async function get(table, filter, order) {
  const key = table + JSON.stringify(filter);
  if (state.cache[key]) return state.cache[key];
  let q = db.from(table).select("*");
  Object.entries(filter).forEach(([k, v]) => { q = q.eq(k, v); });
  if (order) q = q.order(order.column, { ascending: order.asc !== false });
  const { data, error } = await q;
  if (error) { console.warn(table, error.message); return []; }
  state.cache[key] = data || [];
  return data || [];
}

/* ---------------- render helpers ---------------- */
function toast(msg) {
  let el = document.getElementById("toast");
  if (!el) {
    el = document.createElement("div");
    el.id = "toast";
    document.body.appendChild(el);
  }
  el.textContent = msg;
  el.classList.add("on");
  clearTimeout(toast._t);
  toast._t = setTimeout(() => el.classList.remove("on"), 3600);
}

function kpi(label, value, sub) {
  return `<div class="card"><div class="mini">${esc(label)}</div><div class="stat">${value}</div>${sub ? `<div class="stat-sub">${sub}</div>` : ""}</div>`;
}
function bars(rows, valueFn, labelFn) {
  const values = rows.map((r) => Number(valueFn(r) || 0));
  const max = Math.max(1, ...values);
  const cols = rows
    .map((r) => {
      const v = Number(valueFn(r) || 0);
      const h = v === 0 ? 3 : Math.max(8, Math.round((v / max) * 118));
      return `<div class="col"><span class="v">${n0(v)}</span><div class="bar" style="height:${h}px"></div><span class="l">${esc(labelFn(r))}</span></div>`;
    })
    .join("");
  return `<div class="chart">${cols}</div>`;
}

function table(headers, rows, numericFrom) {
  if (!rows.length) return "";
  return `<table class="tbl"><thead><tr>${headers
    .map((h, i) => `<th class="${i >= (numericFrom ?? 99) ? "num" : ""}">${esc(h)}</th>`)
    .join("")}</tr></thead><tbody>${rows.join("")}</tbody></table>`;
}

/* A query is only growth if it is not the company's own name.
   Brand keys are the compacted name, slug and domain label, so spacing and
   misspellings still count as brand while real demand terms do not. */
function brandKeys(c) {
  const grab = [];
  if (c.name) grab.push(String(c.name).replace(/([a-z0-9])([A-Z])/g, "$1 $2"));
  if (c.slug) grab.push(String(c.slug).replace(/-/g, " "));
  if (c.domain) grab.push(String(c.domain).split(".")[0].replace(/[-_]/g, " "));
  const keys = new Set();
  grab.forEach((s) => {
    s.split(/\s+/)
      .map((w) => w.toLowerCase().replace(/[^a-z0-9]/g, ""))
      .filter(Boolean)
      .forEach((w) => keys.add(w));
  });
  const joined = Array.from(keys).join("");
  const out = new Set([joined]);
  Array.from(keys).forEach((w) => {
    if (w.length >= 6) {
      const t = w.replace(/^(app|the|get|go|my)/, "");
      if (t.length >= 5) out.add(t);
    }
  });
  return Array.from(out).filter((k) => k.length >= 5);
}
function queryKind(q, c) {
  const keys = brandKeys(c);
  const toks = String(q || "")
    .toLowerCase()
    .replace(/[^a-z0-9 ]+/g, " ")
    .split(/\s+/)
    .filter(Boolean);
  const compact = toks.join("");
  if (!compact) return "non-brand";
  if (keys.some((k) => compact.includes(k) || (compact.length >= 5 && k.includes(compact)))) return "brand";
  const fragment = (t) => t.length >= 4 && keys.some((k) => k.includes(t.slice(0, 4)) || k.startsWith(t));
  if (toks.length && toks.every(fragment)) return "brand variant";
  return "non-brand";
}

/* ---------------- views ---------------- */
async function renderView() {
  const c = currentCompany();
  if (!c) {
    $("crumb").textContent = state.workspace ? state.workspace.name : "Workspace";
    $("pageTitle").textContent = "Overview";
    $("headRight").innerHTML = "";
    $("view").innerHTML = `<div class="empty"><strong>No companies yet.</strong>
      <p>Add the brands or businesses you want to run from this workspace.</p>
      <button class="btn btn-primary" type="button" id="emptyAdd">Add your first company</button></div>`;
    const b = $("emptyAdd");
    if (b) b.addEventListener("click", openCompanyModal);
    return;
  }
  const label = (NAV_ITEMS.find((m) => m.key === state.module) || {}).label || "Overview";
  const group = MODULES.find((m) => (m.sub || []).some((k) => k.key === state.module));
  $("crumb").textContent = state.workspace.name + " / " + (group ? group.label + " / " : "") + label;
  $("pageTitle").textContent = c.name;
  $("headRight").innerHTML = `<span class="pill">${esc(c.industry || "Industry not entered")}</span>`;
  const view = $("view");
  view.innerHTML = `<div class="empty">Loading</div>`;

  const search = await get("search_metrics", { company_id: c.id }, { column: "month", asc: true });
  const ga = await get("ga_metrics", { company_id: c.id }, { column: "month", asc: true });
  const keywords = await get("keywords", { company_id: c.id });
  const clients = await get("clients", { company_id: c.id });
  const leads = await get("leads", { company_id: c.id });
  const tech = await get("tech_stack", { company_id: c.id });
  const plan = await get("content_plan", { company_id: c.id });
  const partners = await get("partners", { company_id: c.id });
  const channels = await get("social_channels", { company_id: c.id });
  const socialPosts = await get("social_posts", { company_id: c.id });
  const team = await get("team_members", { workspace_id: state.workspace.id });
  const conns = await get("connections", { company_id: c.id });
  /* Connections belong to a company. Anything shared by the whole group sits
     on the Universal company, so every page answers "what feeds this business". */
  const allConns = conns;

  const recent = search.slice(-3);
  const imp90 = recent.reduce((s, r) => s + Number(r.impressions || 0), 0);
  const clk90 = recent.reduce((s, r) => s + Number(r.clicks || 0), 0);
  const posAvg = recent.length ? recent.reduce((s, r) => s + Number(r.avg_position || 0), 0) / recent.filter((r) => r.avg_position).length || null : null;
  const gaRecent = ga[ga.length - 1];
  const pipeline = leads.filter((l) => l.source === "pipeline");
  const qualified = pipeline.filter((l) => l.stage === "Qualified").length;
  const mrr = clients.filter((x) => x.status === "active").reduce((s, x) => s + Number(x.mrr || 0), 0);
  const kwSorted = keywords.slice().sort((a, b) => Number(b.impressions) - Number(a.impressions));
  const kwKinds = kwSorted.map((k) => queryKind(k.query, c));
  const brandImpr = kwSorted.reduce((s, k, i) => s + (kwKinds[i] !== "non-brand" ? Number(k.impressions || 0) : 0), 0);
  const otherImpr = kwSorted.reduce((s, k, i) => s + (kwKinds[i] === "non-brand" ? Number(k.impressions || 0) : 0), 0);
  const brandN = kwKinds.filter((x) => x === "brand").length;
  const variantN = kwKinds.filter((x) => x === "brand variant").length;
  const otherN = kwKinds.filter((x) => x === "non-brand").length;
  const kwFrom = keywords.length ? keywords.map((k) => k.window_start).filter(Boolean).sort()[0] : null;
  const kwTo = keywords.length ? keywords.map((k) => k.window_end).filter(Boolean).sort().slice(-1)[0] : null;
  const kwWindow = kwFrom && kwTo ? monthName(kwFrom) + " to " + monthName(kwTo) : "window not recorded";
  const kindPill = (kind) => `<span class="pill ${kind === "non-brand" ? "green" : ""}">${esc(kind === "non-brand" ? "other" : kind === "brand variant" ? "near brand" : kind)}</span>`;

  const brand = `<div class="card"><div class="mini">Company</div><div style="font-size:16px;font-weight:640;margin-top:4px">${esc(c.name)}</div>
    <div class="stat-sub">${esc(c.tagline || "No tagline entered")}</div>
    <div class="stat-sub">${c.domain ? `<a href="https://${esc(c.domain)}" target="_blank" rel="noopener">${esc(c.domain)}</a>` : "Domain not entered"}</div></div>`;

  switch (state.module) {
    case "profile":
      view.innerHTML = `<div class="grid g2">
        ${brand}
        <div class="card"><h3>Positioning</h3><div class="mini">${esc(c.description || "No description entered")}</div>
          <div class="stat-sub">Owner ${esc(c.owner || "not entered")} · Status ${esc(c.status || "not entered")}</div></div>
      </div>
      <div class="sec"><div class="sec-head"><h2>Identity</h2></div>
      ${table(["Field", "Value"], [
        ["Legal name", esc(c.name)], ["Domain", c.domain ? esc(c.domain) : "not entered"],
        ["Industry", esc(c.industry || "not entered")], ["Owner", esc(c.owner || "not entered")],
        ["Status", esc(c.status || "not entered")], ["Workspace", esc(state.workspace.name)],
      ].map((r) => `<tr><td class="mini">${r[0]}</td><td>${r[1]}</td></tr>`), 99)}</div>`;
      break;

    case "search": {
      const rows = search.map((r) => `<tr><td>${monthName(r.month)}</td><td class="num">${n0(r.impressions)}</td><td class="num">${n0(r.clicks)}</td><td class="num">${pct(r.ctr)}</td><td class="num">${pos1(r.avg_position)}</td></tr>`);
      view.innerHTML = `<div class="grid g4">
        ${kpi("Impressions, last 3 months", n0(imp90), "Google Search only")}
        ${kpi("Clicks, last 3 months", n0(clk90), "")}
        ${kpi("Average position", posAvg ? posAvg.toFixed(1) : "not ranked", "")}
        ${kpi("Keywords tracked", n0(keywords.length), "Search Console queries")}
      </div>
      <div class="sec"><div class="sec-head"><h2>Impressions by month</h2><span class="mini">Search Console</span></div>
        <div class="card">${search.length ? bars(search, (r) => Number(r.impressions), (r) => monthName(r.month)) : `<div class="mini">Nothing recorded for this site yet.</div>`}</div></div>
      <div class="sec"><div class="sec-head"><h2>Monthly detail</h2></div>
        <div class="card">${search.length ? table(["Month", "Impressions", "Clicks", "CTR", "Position"], rows, 1) : `<div class="mini">Not connected or no data yet.</div>`}</div></div>
      <div class="sec"><div class="sec-head"><h2>Queries</h2><span class="mini">${kwSorted.length ? esc(kwWindow) : "Search Console"}</span></div>
        <div class="card">${kwSorted.length ? table(["Query", "Type", "Impressions", "Clicks", "Position"], kwSorted.map((k, i) => `<tr><td>${esc(k.query)}</td><td>${kindPill(kwKinds[i])}</td><td class="num">${n0(k.impressions)}</td><td class="num">${n0(k.clicks)}</td><td class="num">${pos1(k.position)}</td></tr>`), 2) : `<div class="mini">No queries returned yet.</div>`}
          ${kwSorted.length ? `<div class="stat-sub">${n0(brandN)} brand, ${n0(variantN)} near brand spelling, ${n0(otherN)} other. ${n0(brandImpr)} of ${n0(brandImpr + otherImpr)} impressions came from the company's own name.${brandImpr + otherImpr < imp90 ? ` Search Console hides some low volume queries, so these rows add up to ${n0(brandImpr + otherImpr)} of the ${n0(imp90)} impressions in the chart above.` : ""}</div>` : ""}</div></div>
      <div class="sec"><div class="sec-head"><h2>Search coverage</h2><span class="mini">Non-brand demand</span></div>
        <div class="card">${kwSorted.length ? (otherN ? `<div class="mini">${n0(otherN)} queries that are not the company name produced ${n0(otherImpr)} impressions.</div>` : `<div class="empty">Every query in Search Console is the company's own name or a misspelling of it. Search is not sending new demand yet: no page on the site targets what buyers or growers actually type. Queries stay brand-only until pages exist for those terms.</div>`) : `<div class="empty">Nothing recorded yet for this site.</div>`}</div></div>`;
      break;
    }

    case "analytics": {
      const rows = ga.map((r) => `<tr><td>${monthName(r.month)}</td><td class="num">${n0(r.sessions)}</td><td class="num">${n0(r.users)}</td><td class="num">${n0(r.pageviews)}</td></tr>`);
      view.innerHTML = `<div class="grid g4">
        ${kpi("Sessions, latest month", gaRecent ? n0(gaRecent.sessions) : "not measured", gaRecent ? monthName(gaRecent.month) : "GA4 has no data yet")}
        ${kpi("Users, latest month", gaRecent ? n0(gaRecent.users) : "not measured", "")}
        ${kpi("Pageviews, latest month", gaRecent ? n0(gaRecent.pageviews) : "not measured", "")}
        ${kpi("Months of history", n0(ga.length), "")}
      </div>
      <div class="sec"><div class="sec-head"><h2>Sessions by month</h2><span class="mini">Google Analytics 4</span></div>
        <div class="card">${ga.length ? bars(ga, (r) => Number(r.sessions), (r) => monthName(r.month)) : `<div class="empty">GA4 property exists but has recorded no sessions yet, or the tag is not installed on the site.</div>`}</div></div>
      <div class="sec"><div class="sec-head"><h2>Monthly detail</h2></div>
        <div class="card">${ga.length ? table(["Month", "Sessions", "Users", "Pageviews"], rows, 1) : `<div class="mini">Nothing to show yet.</div>`}</div></div>`;
      break;
    }

    case "clients":
      view.innerHTML = `<div class="grid g4">
        ${kpi("Clients on record", n0(clients.length), "")}
        ${kpi("Active", n0(clients.filter((x) => x.status === "active").length), "")}
        ${kpi("Monthly recurring", money(mrr), "")}
        ${kpi("Average MRR", clients.length ? money(mrr / Math.max(1, clients.filter((x) => x.status === "active").length)) : "not entered", "")}
      </div>
      <div class="sec"><div class="sec-head"><h2>Client list</h2></div>
        <div class="card">${clients.length ? table(["Client", "Contact", "Plan", "MRR", "Status"], clients.map((x) => `<tr><td>${esc(x.name)}</td><td>${esc(x.contact_name || x.email || "")}</td><td>${esc(x.plan || "")}</td><td class="num">${money(x.mrr)}</td><td><span class="pill ${x.status === "active" ? "green" : ""}">${esc(x.status || "")}</span></td></tr>`), 3) : `<div class="empty">No clients entered for this company yet. Add them from Settings or import from your accounting system once it is connected.</div>`}</div></div>`;
      break;

    case "sales": {
      const counts = {};
      pipeline.forEach((l) => { counts[l.stage || "Sourced"] = (counts[l.stage || "Sourced"] || 0) + 1; });
      const stageRows = LEAD_STAGES.map((s) => [s, counts[s] || 0]);
      const max = Math.max(1, ...stageRows.map((s) => s[1]));
      view.innerHTML = `<div class="grid g4">
        ${kpi("Pipeline contacts", n0(pipeline.length), "From the prospect pipeline")}
        ${kpi("Qualified", n0(counts["Qualified"] || 0), "Business owner named")}
        ${kpi("Partners", n0(partners.length), "Growers, resellers and referrals")}
        ${kpi("Pipeline value", money(pipeline.reduce((s, l) => s + Number(l.value || 0), 0)), "Unset until values are entered")}
      </div>
      <div class="sec"><div class="sec-head"><h2>Pipeline by stage</h2><span class="mini">Every stage, in order</span></div>
        <div class="card">${LEAD_STAGES.map((stage) => { const count = counts[stage] || 0; return `<div style="display:flex;align-items:center;gap:12px;margin-bottom:8px"><div style="width:190px;font-size:13px">${esc(stage)}</div><div style="flex:1;height:8px;border-radius:99px;background:#eef2f7;overflow:hidden"><div style="height:100%;width:${(count / max) * 100}%;background:${count ? "#16294a" : "transparent"}"></div></div><div class="mini" style="width:44px;text-align:right">${n0(count)}</div></div>`; }).join("")}</div></div>
      <div class="sec"><div class="sec-head"><h2>Latest contacts</h2><span class="mini"><a href="#/${esc(c.slug)}/pipeline">Open prospect pipeline</a></span></div>
        <div class="card">${pipeline.length ? table(["Contact", "Company", "Stage", "Email"], pipeline.slice(0, 10).map((l) => `<tr><td>${esc(l.name)}</td><td>${esc(l.company || "")}</td><td><span class="pill">${esc(l.stage || "")}</span></td><td class="mini">${esc(l.email || "")}</td></tr>`)) : `<div class="empty">No contacts yet.</div>`}</div></div>`;
      break;
    }

    case "finance": {
      view.innerHTML = `<div class="grid g4">
        ${kpi("Monthly recurring", money(mrr), "From active clients")}
        ${kpi("Active clients", n0(clients.filter((x) => x.status === "active").length), "")}
        ${kpi("Annual run rate", money(mrr * 12), "")}
        ${kpi("Books connected", "not connected", "Stripe and Zoho come later")}
      </div>
      <div class="sec"><div class="sec-head"><h2>Revenue and cash</h2></div>
        <div class="empty">No financial entries for this company yet. Revenue, expenses and cash land here once the billing and accounting systems are connected. Nothing is estimated in the meantime.</div></div>`;
      break;
    }

    case "marketing":
      view.innerHTML = `<div class="grid g4">
        ${kpi("Social followers", n0(channels.reduce((s, ch) => s + Number(ch.followers || 0), 0)), channels.length + (channels.length === 1 ? " channel" : " channels"))}
        ${kpi("Social posts", n0(socialPosts.length), "Read from the public profiles")}
        ${kpi("Pieces published", n0(plan.filter((p) => ["Published", "Indexed", "Ranking"].indexOf(p.stage || "") >= 0).length), "Live on the site")}
        ${kpi("Ranking", n0(plan.filter((p) => p.stage === "Ranking").length), "Position 20 or better")}
      </div>
      <div class="sec"><div class="sec-head"><h2>Social</h2><span class="mini"><a href="#/${esc(c.slug)}/social">Open social posts</a></span></div>
        <div class="card">${channels.length ? table(["Channel", "Handle", "Followers", "Posts", "Last post"], channels.map((ch) => `<tr><td>${esc(ch.platform === "instagram" ? "Instagram" : ch.platform === "facebook" ? "Facebook" : ch.platform)}</td><td class="mini">${esc(ch.handle || "")}</td><td class="num">${n0(ch.followers)}</td><td class="num">${ch.total_posts ? n0(ch.total_posts) : socialPosts.filter((p) => p.platform === ch.platform).length}</td><td class="mini">${ch.last_post_at ? new Date(ch.last_post_at).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" }) : "not recorded"}</td></tr>`)) : `<div class="empty">No social channels read for this company yet.</div>`}</div></div>
      <div class="sec"><div class="sec-head"><h2>Content</h2><span class="mini"><a href="#/${esc(c.slug)}/blog-plan">Open blog plan</a></span></div>
        <div class="card">${plan.length ? table(["Title", "Target query", "Stage"], plan.slice().sort((a, b) => (CONTENT_STAGES.indexOf(a.stage || "Ideated") - CONTENT_STAGES.indexOf(b.stage || "Ideated")) || String(a.title).localeCompare(String(b.title))).slice(0, 8).map((p) => `<tr><td>${esc(p.title)}</td><td class="mini">${esc(p.target_query || "not set")}</td><td><span class="pill">${esc(p.stage || "")}</span></td></tr>`)) : `<div class="empty">No blog pieces planned for this company yet.</div>`}</div></div>
      <div class="sec"><div class="sec-head"><h2>Search and content</h2></div>
        <div class="grid g3">
          ${kpi("Search impressions, 3 months", n0(imp90), "Google Search only")}
          ${kpi("Queries ranking", n0(keywords.filter((k) => Number(k.position) > 0 && Number(k.position) <= 20).length), "Position 20 or better")}
          ${kpi("Sessions, latest month", gaRecent ? n0(gaRecent.sessions) : "not measured", "GA4")}
        </div></div>`;
      break;

    case "social": {
      const platName = (p) => (p === "instagram" ? "Instagram" : p === "facebook" ? "Facebook" : p === "linkedin" ? "LinkedIn" : p);
      const fmtDate = (d) => (d ? new Date(d).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" }) : "not recorded");
      const sortedPosts = socialPosts.slice().sort((a, b) => new Date(b.posted_at) - new Date(a.posted_at));
      const likes = socialPosts.reduce((s, p) => s + Number(p.likes || 0), 0);
      const comments = socialPosts.reduce((s, p) => s + Number(p.comments || 0), 0);
      const syncTimes = socialPosts.map((p) => p.insights_synced_at).filter(Boolean).sort();
      const lastSync = syncTimes.length ? syncTimes[syncTimes.length - 1] : null;
      const reachCell = (p) => (p.reach != null ? n0(p.reach) : p.platform === "facebook" ? "not exposed by Meta" : lastSync ? "not reported" : "not synced yet");
      const viewCell = (p) => (p.views != null ? n0(p.views) : /video|reel/i.test(p.content_type || "") ? (lastSync ? "not reported" : "not synced yet") : "no view metric");
      view.innerHTML = `<div class="grid g4">
        ${kpi("Channels", n0(channels.length), channels.map((ch) => platName(ch.platform)).join(", ") || "none read yet")}
        ${kpi("Followers", n0(channels.reduce((s, ch) => s + Number(ch.followers || 0), 0)), "Public counts")}
        ${kpi("Posts on record", n0(socialPosts.length), "Publish dates and captions")}
        ${kpi("Likes and comments", n0(likes + comments), n0(likes) + (likes === 1 ? " like, " : " likes, ") + n0(comments) + (comments === 1 ? " comment" : " comments"))}
      </div>
      <div class="sec"><div class="sec-head"><h2>Channels</h2><span class="mini">Per company</span></div>
        <div class="grid g3">${channels.length ? channels.map((ch) => `<div class="card"><div class="sec-head" style="margin:0 0 8px"><h3 style="margin:0">${esc(platName(ch.platform))}</h3><span class="pill ${ch.status === "live" ? "green" : ""}">${esc(ch.status || "unknown")}</span></div>
          <div class="stat">${n0(ch.followers)}</div><div class="stat-sub">followers</div>
          <div class="mini" style="margin-top:8px">${esc(ch.handle || "")}${ch.url ? ` · <a href="${esc(ch.url)}" target="_blank" rel="noopener">open</a>` : ""}</div>
          <div class="mini">Posts: ${ch.total_posts ? n0(ch.total_posts) + " on the profile" : n0(socialPosts.filter((p) => p.platform === ch.platform).length) + " read"} · Last post ${fmtDate(ch.last_post_at)}</div>
          <div class="mini">Insights: ${lastSync ? "synced " + fmtDate(lastSync) : "not synced yet"}</div></div>`).join("") : `<div class="card"><div class="empty">No social channel read for this company yet.</div></div>`}</div></div>
      <div class="sec"><div class="sec-head"><h2>Recent posts</h2><span class="mini">${sortedPosts.length ? n0(sortedPosts.length) + " on record" : "nothing read yet"}</span></div>
        <div class="card">${sortedPosts.length ? table(["Channel", "Posted", "Type", "Post", "Likes", "Comments", "Reach", "Views"], sortedPosts.map((p) => `<tr><td class="mini">${esc(platName(p.platform))}</td><td class="mini">${fmtDate(p.posted_at)}</td><td class="mini">${esc(p.content_type || "")}</td><td>${p.url ? `<a href="${esc(p.url)}" target="_blank" rel="noopener">${esc((p.caption || "no text").slice(0, 90))}</a>` : esc((p.caption || "no text").slice(0, 90))}</td><td class="num">${n0(p.likes)}</td><td class="num">${n0(p.comments)}</td><td class="num">${reachCell(p)}</td><td class="num">${viewCell(p)}</td></tr>`)) : `<div class="empty">No posts read for this company yet.</div>`}</div></div>
      <div class="sec"><div class="card"><div class="mini">Reach and views are owner-only numbers, so they come from the account itself, through your own publisher (agiele-social), which asks Meta for them on a schedule. ${lastSync ? `Last pull ${fmtDate(lastSync)}.` : "Nothing pulled yet."} Two limits are Meta's, not ours: Facebook has retired post reach and impression metrics entirely, so Facebook rows can only show likes, comments and clicks, and an image post has no view figure at all, only reach. Followers, post count, dates, likes and comments are public and always show.</div></div></div>`;
      break;
    }

    case "pipeline": {
      const stageCounts = {};
      pipeline.forEach((l) => { const s = l.stage || "Sourced"; stageCounts[s] = (stageCounts[s] || 0) + 1; });
      const stages = LEAD_STAGES.concat(Object.keys(stageCounts).filter((s) => LEAD_STAGES.indexOf(s) < 0));
      const active = state.pipelineStage || "All";
      const list = active === "All" ? pipeline : pipeline.filter((l) => (l.stage || "Sourced") === active);
      /* The sheet that feeds this pipeline, so the list and the board never
         drift apart. Hidden when no list is linked. */
      const src = c.prospect_url ? `<div class="card" style="margin-bottom:12px"><div class="mini">Source list</div><div style="margin-top:6px"><a href="${esc(c.prospect_url)}" target="_blank" rel="noopener">Open the prospect sheet</a></div>${c.prospect_note ? `<div class="mini" style="margin-top:6px">${esc(c.prospect_note)}</div>` : ""}</div>` : "";
      view.innerHTML = `<div class="grid g4">
        ${kpi("Contacts", n0(pipeline.length), "Outbound list for " + c.name)}
        ${kpi("Working stages", n0(stages.filter((s) => stageCounts[s]).length), "Stages with contacts")}
        ${kpi("With email", n0(pipeline.filter((l) => l.email).length), "")}
        ${kpi("With phone", n0(pipeline.filter((l) => l.phone).length), "")}
      </div>
      ${src}<div class="sec"><div class="tabs">${["All"].concat(stages).map((s) => `<button class="tab${s === active ? " on" : ""}" data-stage="${esc(s)}">${esc(s)}${s === "All" ? " " + n0(pipeline.length) : " " + n0(stageCounts[s] || 0)}</button>`).join("")}</div>
        <div class="card">${list.length ? table(["Company", "Domain", "Contact", "Email", "Stage"], list.slice(0, 300).map((l) => `<tr><td>${esc(l.name)}</td><td class="mini">${esc(l.company || "")}</td><td>${esc(l.contact_name || l.next_action || "")}${l.title ? `<div class="mini">${esc(l.title)}</div>` : ""}</td><td class="mini">${esc(l.email || "")}</td><td><span class="pill">${esc(l.stage || "")}</span></td></tr>`)) : `<div class="empty">Nothing in this stage.</div>`}
        ${list.length > 300 ? `<div class="mini" style="margin-top:10px">Showing the first 300 of ${n0(list.length)}.</div>` : ""}</div></div>`;
      view.querySelectorAll(".tab").forEach((el) => el.addEventListener("click", () => { state.pipelineStage = el.dataset.stage; renderView(); }));
      break;
    }

    case "blog-plan": {
      const counts = {};
      plan.forEach((p) => { const s = p.stage || "Ideated"; counts[s] = (counts[s] || 0) + 1; });
      const active = state.planStage || "All";
      const list = active === "All" ? plan : plan.filter((p) => (p.stage || "Ideated") === active);
      const order = (p) => { const i = CONTENT_STAGES.indexOf(p.stage || "Ideated"); return i < 0 ? 99 : i; };
      const sorted = list.slice().sort((a, b) => order(a) - order(b) || String(a.title).localeCompare(String(b.title)));
      view.innerHTML = `<div class="grid g4">
        ${kpi("Pieces planned", n0(plan.length), "All stages")}
        ${kpi("In progress", n0((counts["Ideated"] || 0) + (counts["Drafting"] || 0) + (counts["In review"] || 0)), "Ideated, drafting, in review")}
        ${kpi("Published", n0((counts["Published"] || 0) + (counts["Indexed"] || 0) + (counts["Ranking"] || 0)), "Live on the site")}
        ${kpi("Ranking", n0(counts["Ranking"] || 0), "Position 20 or better in Search Console")}
      </div>
      <div class="sec"><div class="tabs">${["All"].concat(CONTENT_STAGES).map((s) => `<button class="tab${s === active ? " on" : ""}" data-stage="${esc(s)}">${esc(s)}${s === "All" ? " " + n0(plan.length) : " " + n0(counts[s] || 0)}</button>`).join("")}</div>
        <div class="card">${sorted.length ? table(["Title", "Target query", "Cluster", "Stage", "Owner", "URL"], sorted.map((p) => `<tr><td>${p.url ? `<a href="${esc(p.url)}" target="_blank" rel="noopener">${esc(p.title)}</a>` : esc(p.title)}</td><td class="mini">${esc(p.target_query || "not set")}</td><td class="mini">${esc(p.cluster || "")}</td><td><span class="pill ${p.stage === "Ranking" ? "green" : p.stage === "Published" || p.stage === "Indexed" ? "" : "amber"}">${esc(p.stage || "")}</span></td><td class="mini">${esc(p.owner || "")}</td><td class="mini">${p.url ? `<a href="${esc(p.url)}" target="_blank" rel="noopener">open</a>` : "not published"}</td></tr>`), 4) : `<div class="empty">No blog pieces in this stage yet.</div>`}</div>
        <div class="stat-sub">Stages: ${CONTENT_STAGES.join(", ")}. Published means live, Indexed means Search Console is showing it, Ranking means it holds position 20 or better.</div></div>`;
      view.querySelectorAll(".tab").forEach((el) => el.addEventListener("click", () => { state.planStage = el.dataset.stage; renderView(); }));
      break;
    }

    case "partners":
      view.innerHTML = `<div class="grid g4">
        ${kpi("Partners", n0(partners.length), "All types")}
        ${kpi("Active", n0(partners.filter((p) => p.status === "Active").length), "")}
        ${kpi("In conversation", n0(partners.filter((p) => p.status === "In conversation").length), "")}
        ${kpi("With a link", n0(partners.filter((p) => p.url).length), "")}
      </div>
      <div class="sec"><div class="sec-head"><h2>Partner list</h2><span class="mini">Per company</span></div>
        <div class="card">${partners.length ? table(["Partner", "Type", "Status", "Contact", "Email", "Link"], partners.map((p) => `<tr><td>${esc(p.name)}</td><td class="mini">${esc(p.partner_type || "")}</td><td><span class="pill ${p.status === "Active" ? "green" : ""}">${esc(p.status || "")}</span></td><td class="mini">${esc(p.contact_name || "")}</td><td class="mini">${esc(p.email || "")}</td><td class="mini">${p.url ? `<a href="${esc(p.url)}" target="_blank" rel="noopener">open</a>` : "not entered"}</td></tr>`)) : `<div class="empty">No partners recorded for this company yet. Growers, resellers and referral partners all live here.</div>`}</div></div>`;
      break;

    case "connections":
      {
      const canEdit = state.myRole === "owner" || state.myRole === "admin";
      view.innerHTML = `<div class="grid g4">
        ${kpi("Connected accounts", n0(allConns.length), "For this company")}
        ${kpi("Connected", n0(allConns.filter((x) => x.status === "connected").length), "")}
        ${kpi("Needs attention", n0(allConns.filter((x) => x.status !== "connected").length), "Anything not reporting cleanly")}
        ${kpi("Sources", n0(new Set(allConns.map((x) => x.provider)).size), "Distinct providers")}
      </div>
      <div class="sec"><div class="sec-head"><h2>Accounts</h2><span class="mini">What feeds this company's numbers</span></div>
        <div class="card">${allConns.length ? table(["Provider", "Account", "Status", "Detail", "Checked"], allConns.map((x) => `<tr><td>${esc(x.provider)}</td><td class="mini">${esc(x.account || "")}</td><td><span class="pill ${x.status === "connected" ? "green" : "amber"}">${esc(x.status || "")}</span></td><td class="mini">${esc(x.detail || "")}</td><td class="mini">${x.last_checked || "not recorded"}</td></tr>`)) : `<div class="empty">Nothing connected for this company yet.</div>`}</div>
        <div class="stat-sub">Shared tools used by every business are listed on the Universal company, so nothing hides at workspace level. ${c.slug === "universal" ? "This is that page." : `<a href="#/connections/universal">Open Universal</a>`}</div></div>`;
      break;
      }

    case "team": {
      const active = team.filter((t) => t.status === "active");
      const invited = team.filter((t) => t.status !== "active");
      const canManage = state.myRole === "owner" || state.myRole === "admin";
      const fmt = (d) => (d ? new Date(d).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" }) : "not yet");
      view.innerHTML = `<div class="grid g4">
        ${kpi("Members", n0(active.length), "Can sign in to " + esc(state.workspace.name))}
        ${kpi("Invited", n0(invited.length), "Have not joined yet")}
        ${kpi("Owners and admins", n0(team.filter((t) => t.role === "owner" || t.role === "admin").length), "Can change settings and people")}
        ${kpi("Companies shared", n0(state.companies.length), "Every member sees all of them")}
      </div>
      <div class="sec"><div class="sec-head"><h2>People</h2><span class="mini">${canManage ? "Add or remove anyone below" : "Only owners and admins can change this list"}</span></div>
        <div class="card">${team.length ? table(["Name", "Email", "Role", "Status", "Joined", ""], team.slice().sort((a, b) => (a.status === b.status ? String(a.email).localeCompare(String(b.email)) : a.status === "active" ? -1 : 1)).map((t) => `<tr><td>${esc(t.name || "not entered")}</td><td class="mini">${esc(t.email)}</td><td><span class="pill">${esc(t.role)}</span></td><td><span class="pill ${t.status === "active" ? "green" : "amber"}">${esc(t.status)}</span></td><td class="mini">${fmt(t.joined_at)}</td><td class="mini">${canManage && t.role !== "owner" ? `<button class="link-btn" data-remove="${t.id}" type="button">Remove</button>` : ""}</td></tr>`)) : `<div class="empty">No one on this plan yet.</div>`}</div></div>
      ${canManage ? `<div class="sec"><div class="sec-head"><h2>Add someone</h2><span class="mini">They join with the email you enter</span></div>
        <div class="card">
          <div style="display:flex;gap:10px;flex-wrap:wrap;align-items:center">
            <input class="input" id="tmEmail" type="email" placeholder="name@company.com" style="max-width:260px" />
            <input class="input" id="tmName" placeholder="Name (optional)" style="max-width:200px" />
            <select class="input" id="tmRole" style="max-width:150px"><option value="member">Member</option><option value="admin">Admin</option></select>
            <button class="btn btn-primary" id="tmAdd" type="button">Add person</button>
          </div>
          <div id="tmMsg" class="stat-sub" style="margin-top:10px">Adding someone here reserves their seat. They sign up at the login page with that email and land in this plan automatically. Nothing is emailed from this screen yet, so forward the invite note below, or ask Juno to send it.</div>
        </div></div>` : ""}
      <div class="sec"><div class="card"><div class="mini">Membership is per plan, not per company. Everyone here sees all ${n0(state.companies.length)} companies in ${esc(state.workspace.name)}. Roles: owner and admin can add people and change settings, member can work inside every company but not change who has access.</div></div></div>`;
      const msg = $("tmMsg");
      const addBtn = $("tmAdd");
      if (addBtn) addBtn.addEventListener("click", async () => {
        const email = ($("tmEmail").value || "").trim().toLowerCase();
        if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) { msg.textContent = "That does not look like an email address."; return; }
        addBtn.disabled = true;
        const { error } = await db.from("team_members").insert({ workspace_id: state.workspace.id, email, name: ($("tmName").value || "").trim() || null, role: $("tmRole").value, status: "invited", invited_by: state.user.id });
        addBtn.disabled = false;
        if (error) { msg.textContent = error.message; return; }
        Object.keys(state.cache).forEach((k) => { if (k.indexOf("team_members") === 0) delete state.cache[k]; });
        const who = ($("tmName").value || "").trim() || "there";
        const note = `Hi ${who},\n\nUjwal has added you to the ${state.workspace.name} workspace on Business OS. All ${state.companies.length} companies are shared with you.\n\nTo get in:\n1. Open ${location.origin}/login#signup\n2. Create an account with this same address, ${email}, and pick a password\n3. You land inside ${state.workspace.name} straight away\n\nAgiele Finance\nhttps://finance.agiele.com`;
        const href = "mailto:" + email + "?subject=" + encodeURIComponent("You have been added to " + state.workspace.name + " on Business OS") + "&body=" + encodeURIComponent(note);
        await renderView();
        const box = $("tmMsg");
        if (!box) return;
        box.innerHTML = `<div style="margin-bottom:8px">Seat reserved for ${esc(email)}. Nothing has been emailed yet. Send the note below, or ask Juno to send it.</div>
          <textarea class="input" id="tmNote" rows="7" style="width:100%;max-width:640px;font-family:ui-monospace,monospace;font-size:12px">${esc(note)}</textarea>
          <div style="display:flex;gap:10px;margin-top:8px;flex-wrap:wrap"><a class="btn" href="${esc(href)}">Open in mail app</a><button class="btn" id="tmCopy" type="button">Copy note</button></div>`;
        const cp = $("tmCopy");
        if (cp) cp.addEventListener("click", async () => {
          const ta = $("tmNote");
          ta.select();
          try { await navigator.clipboard.writeText(ta.value); cp.textContent = "Copied"; }
          catch (e) { document.execCommand("copy"); cp.textContent = "Copied"; }
        });
      });
      view.querySelectorAll("[data-remove]").forEach((b) => b.addEventListener("click", async () => {
        const { error } = await db.rpc("remove_team_member", { member_id: b.dataset.remove });
        if (error) { msg.textContent = error.message; return; }
        Object.keys(state.cache).forEach((k) => { if (k.indexOf("team_members") === 0) delete state.cache[k]; });
        await renderView();
      }));
      break;
    }
    case "tools": {
      const all = await get("tech_stack", { workspace_id: state.workspace.id });
      const companyName = new Map(state.companies.map((x) => [x.id, x.name]));
      const norm = (v) => String(v || "").toLowerCase();
      const spend = all.reduce((a, t) => a + Number(t.monthly_cost || 0), 0);
      const inUse = all.filter((t) => norm(t.status) === "in use").length;
      const planned = all.filter((t) => norm(t.status) === "planned").length;
      const uncovered = all.filter((t) => !t.monthly_cost).length;
      const rows = all.slice().sort((a, b) => String(companyName.get(a.company_id) || "").localeCompare(String(companyName.get(b.company_id) || "")) || String(a.category || "").localeCompare(String(b.category || "")));
      view.innerHTML = `<div class="grid g4">
        ${kpi("Tools tracked", n0(all.length), "Across " + n0(state.companies.length) + " companies")}
        ${kpi("In use", n0(inUse), "Live right now")}
        ${kpi("Planned", n0(planned), "Chosen, not live yet")}
        ${kpi("Monthly cost", spend ? money(spend) : "not entered", uncovered ? n0(uncovered) + " tool" + (uncovered === 1 ? "" : "s") + " with no cost entered" : "Every tool has a cost")}
      </div>
      <div class="sec"><div class="sec-head"><h2>All tools</h2><span class="mini">Every tool recorded anywhere in ${esc(state.workspace.name)}</span></div>
        <div class="card">${rows.length ? table(["Company", "Layer", "Tool", "Status", "Monthly cost"], rows.map((t) => `<tr><td>${esc(companyName.get(t.company_id) || "unassigned")}</td><td class="mini">${esc(t.category || "not entered")}</td><td>${esc(t.tool || "")}</td><td><span class="pill ${norm(t.status) === "in use" ? "green" : norm(t.status) === "planned" ? "amber" : ""}">${esc(t.status || "not entered")}</span></td><td class="num">${t.monthly_cost ? money(t.monthly_cost) : "not entered"}</td></tr>`), 4) : `<div class="empty">No tools recorded yet. Technology overview holds the stack per company.</div>`}</div>
        <div class="stat-sub">Costs are monthly and stay empty until someone enters them, so the total only reflects what is actually known.</div></div>`;
      break;
    }

    case "build": {
      const items = await get("build_items", { company_id: c.id });
      const team = await get("team_members", { workspace_id: state.workspace.id });
      const people = team.filter((t) => t.status === "active" || t.status === "invited");
      const personLabel = (t) => t.name || String(t.email || "").split("@")[0];
      const canEdit = state.myRole === "owner" || state.myRole === "admin" || state.myRole === "member";
      const myRow = people.find((t) => String(t.email || "").toLowerCase() === String(state.user.email || "").toLowerCase());
      const myName = myRow ? personLabel(myRow) : String(state.user.email || "me").split("@")[0];
      const today = new Date().toISOString().slice(0, 10);
      const byStage = (k) => items.filter((i) => i.status === k).sort((a, b) => (a.position || 0) - (b.position || 0) || String(a.title).localeCompare(String(b.title)));
      const open = items.filter((i) => i.status === "requested" || i.status === "approved" || i.status === "building").length;
      const shipped = items.filter((i) => i.status === "shipped" || i.status === "functional").length;
      const live = items.filter((i) => i.status === "functional").length;
      const withJuno = items.filter((i) => i.assignee && String(i.assignee).toLowerCase() === "juno" && i.status !== "shipped" && i.status !== "functional").length;
      const fmtDay = (iso) => {
        const d = new Date(iso + "T12:00:00");
        if (isNaN(d)) return iso;
        return d.toLocaleDateString(undefined, { day: "numeric", month: "short" });
      };
      const card = (i) => {
        const idx = BUILD_STAGES.findIndex((s) => s.key === i.status);
        const prev = canEdit && idx > 0 ? BUILD_STAGES[idx - 1].key : null;
        const next = canEdit && idx >= 0 && idx < BUILD_STAGES.length - 1 ? BUILD_STAGES[idx + 1].key : null;
        const late = i.due_date && i.due_date < today && i.status !== "shipped" && i.status !== "functional";
        return `<div class="kb-card" ${canEdit ? 'draggable="true"' : ""} data-id="${i.id}">
          <div class="kb-title">${esc(i.title)}</div>
          ${i.description ? `<div class="kb-note">${esc(i.description)}</div>` : ""}
          ${i.image_url ? `<a class="kb-thumb" href="${esc(i.image_url)}" target="_blank" rel="noopener" draggable="false"><img src="${esc(i.image_url)}" alt="Image attached to ${esc(i.title)}" loading="lazy" /></a>` : ""}
          <div class="kb-meta">
            ${i.area ? `<span class="pill">${esc(i.area)}</span>` : ""}
            <span class="pill ${i.assignee ? "" : "amber"}">${i.assignee ? esc(i.assignee) : "Unassigned"}</span>
            ${i.due_date ? `<span class="pill ${late ? "red" : ""}">${late ? "Overdue " : "Due "}${esc(fmtDay(i.due_date))}</span>` : `<span class="pill">No due date</span>`}
          </div>
          ${i.requested_by ? `<div class="kb-by">Asked by ${esc(i.requested_by)}</div>` : ""}
          ${canEdit ? `<div class="kb-foot">
            <div class="kb-move">${prev ? `<button type="button" data-move="${esc(prev)}" title="Move back to ${esc(prev)}">&larr;</button>` : ""}${next ? `<button type="button" data-move="${esc(next)}" title="Move on to ${esc(next)}">&rarr;</button>` : ""}</div>
            <button class="kb-del" type="button" data-del="1">Remove</button>
          </div>
          <div class="kb-tools"><button type="button" data-dup="1">Duplicate</button><button type="button" data-moveco="1">Move to company</button></div>` : ""}
        </div>`;
      };
      view.innerHTML = `<div class="grid g4">
        ${kpi("On the board", n0(items.length), "Everything asked for, in one place")}
        ${kpi("Open", n0(open), "Requested, approved or building")}
        ${kpi("With Juno", n0(withJuno), "Picked up, waiting on build")}
        ${kpi("Functional", n0(live), shipped ? n0(shipped) + " shipped in total" : "Working end to end")}
      </div>
      <div class="sec"><div class="sec-head"><h2>Build board</h2><span class="mini">New requests land here already assigned to Juno. Say build in chat and Juno implements them and moves them to Shipped for every company. Drag a card or use the arrows to move one yourself.</span>${canEdit ? `<button class="btn btn-primary" type="button" id="addRequest">Add request</button>` : ""}</div>
        <div class="kb">${BUILD_STAGES.map((s) => {
          const cards = byStage(s.key);
          return `<div class="kb-col" data-col="${s.key}">
            <div class="kb-head"><span>${esc(s.label)}</span><span class="kb-count">${n0(cards.length)}</span></div>
            ${cards.length ? cards.map(card).join("") : `<div class="kb-empty">${s.key === "requested" ? "No requests yet." : "Nothing here yet."}</div>`}
            ${s.key === "requested" && canEdit ? `<button class="kb-add" type="button" data-add="requested">Add request</button>` : ""}
          </div>`;
        }).join("")}</div>
        <div class="stat-sub">Requested is the ask, Approved means agreed and scoped, Building is in progress, Shipped means delivered, Functional means it is live and working. Only the arrows and drag change a stage.</div></div>`;

      const refresh = async () => {
        Object.keys(state.cache).forEach((k) => { if (k.indexOf("build_items") === 0) delete state.cache[k]; });
        await renderView();
      };
      const setStatus = async (id, status) => {
        const { error } = await db.from("build_items").update({ status, updated_at: new Date().toISOString() }).eq("id", id);
        if (error) { toast(error.message); return; }
        await refresh();
      };
      view.querySelectorAll(".kb-card").forEach((el) => {
        if (el.getAttribute("draggable") === "true") {
          el.addEventListener("dragstart", (e) => { el.classList.add("dragging"); e.dataTransfer.setData("text/plain", el.dataset.id); });
          el.addEventListener("dragend", () => el.classList.remove("dragging"));
        }
        const id = el.dataset.id;
        el.querySelectorAll("[data-move]").forEach((b) => b.addEventListener("click", (e) => { e.stopPropagation(); setStatus(id, b.dataset.move); }));
        const del = el.querySelector("[data-del]");
        if (del) del.addEventListener("click", async (e) => {
          e.stopPropagation();
          if (!confirm("Remove this request from the board?")) return;
          const { error } = await db.from("build_items").delete().eq("id", id);
          if (error) { toast(error.message); return; }
          await refresh();
        });
        const item = items.find((x) => x.id === id);
        const dup = el.querySelector("[data-dup]");
        if (dup && item) dup.addEventListener("click", async (e) => {
          e.stopPropagation();
          const { error } = await db.from("build_items").insert({
            workspace_id: item.workspace_id,
            company_id: item.company_id,
            title: item.title + " (copy)",
            status: "requested",
            position: byStage("requested").length,
            requested_by: item.requested_by || myName,
            area: item.area || null,
            description: item.description || null,
            due_date: item.due_date || null,
            assignee: item.assignee || null,
            image_url: item.image_url || null,
          });
          if (error) { toast(error.message); return; }
          toast("Duplicated into Requested");
          await refresh();
        });
        const moveCo = el.querySelector("[data-moveco]");
        if (moveCo && item) moveCo.addEventListener("click", (e) => { e.stopPropagation(); openMoveCompany(item); });
      });
      view.querySelectorAll(".kb-col").forEach((col) => {
        col.addEventListener("dragover", (e) => { if (!canEdit) return; e.preventDefault(); col.classList.add("over"); });
        col.addEventListener("dragleave", () => col.classList.remove("over"));
        col.addEventListener("drop", async (e) => {
          if (!canEdit) return;
          e.preventDefault();
          col.classList.remove("over");
          const id = e.dataTransfer.getData("text/plain");
          if (id) await setStatus(id, col.dataset.col);
        });
      });

      const openMoveCompany = (src) => {
        const others = state.companies.filter((x) => x.id !== src.company_id);
        if (!others.length) { toast("There is no other company to move this to yet."); return; }
        const wrap = document.createElement("div");
        wrap.className = "modal";
        wrap.innerHTML = `<form class="modal-card" id="mvForm" style="max-width:440px">
          <h3>Move to another company</h3>
          <p class="muted">${esc(src.title)} leaves ${esc(c.name)} and reappears in Requested for the company you pick.</p>
          <div class="field"><label for="mvCo">Company</label><select id="mvCo">${others.map((x) => `<option value="${esc(x.id)}">${esc(x.name)}</option>`).join("")}</select></div>
          <div class="modal-actions"><button class="btn btn-primary" type="submit">Move it</button><button class="link-btn" type="button" data-cancel>Cancel</button></div>
          <div id="mvAlert" class="alert alert-error"></div>
        </form>`;
        document.body.appendChild(wrap);
        const form = wrap.querySelector("#mvForm");
        const alertBox = wrap.querySelector("#mvAlert");
        const close = () => wrap.remove();
        wrap.addEventListener("click", (e) => { if (e.target === wrap) close(); });
        wrap.querySelector("[data-cancel]").addEventListener("click", close);
        form.addEventListener("submit", async (e) => {
          e.preventDefault();
          const target = form.querySelector("#mvCo").value;
          const { error } = await db.from("build_items").update({ company_id: target, status: "requested", position: Math.floor(Date.now() / 1000), updated_at: new Date().toISOString() }).eq("id", src.id);
          if (error) { alertBox.textContent = error.message; alertBox.classList.add("show"); return; }
          const name = (state.companies.find((x) => x.id === target) || {}).name || "the other company";
          close();
          toast("Moved to " + name);
          await refresh();
        });
      };

      const openRequestForm = () => {
        const areas = MODULES.map((m) => m.label).concat(["Company profile", "Something new"]);
        const opts = (sel) => people.map((t) => `<option value="${esc(personLabel(t))}"${sel === personLabel(t) ? " selected" : ""}>${esc(personLabel(t))}${t.role ? " (" + esc(t.role) + ")" : ""}</option>`).join("");
        const wrap = document.createElement("div");
        wrap.className = "modal";
        wrap.innerHTML = `<form class="modal-card" id="brForm" style="max-width:520px">
          <h3>Add a request</h3>
          <p class="muted">It lands in Requested for ${esc(c.name)}. Move it along once it is agreed and built.</p>
          <div class="field"><label for="brBy">Requested by</label><select id="brBy">${myRow ? opts(myName) : `<option selected>${esc(myName)}</option>` + opts(null)}</select></div>
          <div class="field"><label for="brArea">Area, where you want the change</label><input id="brArea" list="brAreas" placeholder="Finance, Sales, Build..." /><datalist id="brAreas">${areas.map((a) => `<option value="${esc(a)}"></option>`).join("")}</datalist></div>
          <div class="field"><label for="brTitle">Title</label><input id="brTitle" required placeholder="Year end checklist for clients" /></div>
          <div class="field"><label for="brDesc">Description</label><textarea id="brDesc" rows="3" placeholder="What should change, and why"></textarea></div>
          <div class="field"><label for="brFile">Image, optional</label>
            <div class="br-drop" id="brDrop" tabindex="0">
              <input type="file" id="brFile" accept="image/*" hidden />
              <div class="br-drop-inner" id="brDropInner">Click to choose an image, or paste one with Ctrl V or Cmd V</div>
              <div class="br-prev" id="brPrev" hidden><img id="brImg" alt="Image to attach" /><button type="button" class="link-btn" id="brClear">Remove image</button></div>
            </div>
          </div>
          <div class="br-two">
            <div class="field"><label for="brDue">Due date</label><input id="brDue" type="date" /></div>
            <div class="field"><label for="brAssignee">Assignee</label><select id="brAssignee"><option value="">Unassigned</option>${opts(null)}</select></div>
          </div>
          <div class="modal-actions"><button class="btn btn-primary" type="submit">Add request</button><button class="link-btn" type="button" data-cancel>Cancel</button></div>
          <div id="brAlert" class="alert alert-error"></div>
        </form>`;
        document.body.appendChild(wrap);
        const form = wrap.querySelector("#brForm");
        const alertBox = wrap.querySelector("#brAlert");
        const close = () => { document.removeEventListener("paste", onPaste); wrap.remove(); };
        let imageFile = null;
        let imageUrl = null;
        const showAlert = (msg) => { alertBox.textContent = msg; alertBox.classList.add("show"); };
        const clearImage = () => {
          imageFile = null;
          wrap.querySelector("#brFile").value = "";
          wrap.querySelector("#brImg").removeAttribute("src");
          wrap.querySelector("#brPrev").hidden = true;
          wrap.querySelector("#brDropInner").hidden = false;
        };
        const useImage = (file) => {
          if (!file) return;
          if (!file.type || file.type.indexOf("image/") !== 0) { showAlert("That file is not an image."); return; }
          if (file.size > 8 * 1024 * 1024) { showAlert("Images need to be under 8 MB."); return; }
          imageFile = file;
          alertBox.classList.remove("show");
          wrap.querySelector("#brImg").src = URL.createObjectURL(file);
          wrap.querySelector("#brPrev").hidden = false;
          wrap.querySelector("#brDropInner").hidden = true;
        };
        const onPaste = (e) => {
          const data = e.clipboardData;
          if (!data) return;
          const items = data.items || [];
          for (let i = 0; i < items.length; i += 1) {
            const it = items[i];
            if (it.kind === "file" && it.type && it.type.indexOf("image/") === 0) {
              const f = it.getAsFile();
              if (f) { e.preventDefault(); useImage(f); return; }
            }
          }
          const files = data.files || [];
          if (files.length && String(files[0].type || "").indexOf("image/") === 0) { e.preventDefault(); useImage(files[0]); }
        };
        document.addEventListener("paste", onPaste);
        wrap.querySelector("#brFile").addEventListener("change", (e) => useImage(e.target.files && e.target.files[0]));
        wrap.querySelector("#brDrop").addEventListener("click", (e) => { if (e.target.closest("#brClear")) return; wrap.querySelector("#brFile").click(); });
        wrap.querySelector("#brClear").addEventListener("click", (e) => { e.stopPropagation(); clearImage(); });
        wrap.querySelector("#brDrop").addEventListener("dragover", (e) => { e.preventDefault(); wrap.querySelector("#brDrop").classList.add("over"); });
        wrap.querySelector("#brDrop").addEventListener("dragleave", () => wrap.querySelector("#brDrop").classList.remove("over"));
        wrap.querySelector("#brDrop").addEventListener("drop", (e) => {
          e.preventDefault();
          wrap.querySelector("#brDrop").classList.remove("over");
          const dt = e.dataTransfer;
          if (dt && dt.files && dt.files.length) useImage(dt.files[0]);
        });
        wrap.addEventListener("click", (e) => { if (e.target === wrap) close(); });
        wrap.querySelector("[data-cancel]").addEventListener("click", close);
        form.querySelector("#brTitle").focus();
        form.addEventListener("submit", async (e) => {
          e.preventDefault();
          const title = (form.querySelector("#brTitle").value || "").trim();
          if (!title) { alertBox.textContent = "A title is needed."; alertBox.classList.add("show"); return; }
          const submitBtn = form.querySelector('button[type="submit"]');
          if (imageFile) {
            submitBtn.disabled = true;
            submitBtn.textContent = "Uploading image";
            const ext = (String(imageFile.name || "image").split(".").pop() || "png").toLowerCase().replace(/[^a-z0-9]/g, "") || "png";
            const path = `${state.workspace.id}/${c.id}/${Date.now()}-${Math.random().toString(36).slice(2, 8)}.${ext}`;
            const up = await db.storage.from("build-images").upload(path, imageFile, { contentType: imageFile.type || "image/png" });
            submitBtn.disabled = false;
            submitBtn.textContent = "Add request";
            if (up.error) { showAlert("The image could not be uploaded. " + up.error.message); return; }
            imageUrl = db.storage.from("build-images").getPublicUrl(path).data.publicUrl;
          }
          const payload = {
            workspace_id: state.workspace.id,
            company_id: c.id,
            title,
            status: "requested",
            position: byStage("requested").length,
            requested_by: form.querySelector("#brBy").value || myName,
            area: (form.querySelector("#brArea").value || "").trim() || null,
            description: (form.querySelector("#brDesc").value || "").trim() || null,
            due_date: form.querySelector("#brDue").value || null,
            assignee: form.querySelector("#brAssignee").value || null,
            image_url: imageUrl,
          };
          const { error } = await db.from("build_items").insert(payload);
          if (error) { alertBox.textContent = error.message; alertBox.classList.add("show"); return; }
          close();
          toast("Request added to Requested");
          await refresh();
        });
      };
      const addBtn = view.querySelector("#addRequest");
      if (addBtn) addBtn.addEventListener("click", openRequestForm);
      const colAdd = view.querySelector('[data-add="requested"]');
      if (colAdd) colAdd.addEventListener("click", openRequestForm);
      break;
    }

    case "technology":
      view.innerHTML = `<div class="sec"><div class="sec-head"><h2>Stack</h2><span class="mini">Per company, not per workspace</span></div>
        <div class="card">${tech.length ? table(["Layer", "Tool", "Status", "Cost"], tech.map((t) => `<tr><td>${esc(t.category)}</td><td>${esc(t.tool)}</td><td><span class="pill">${esc(t.status)}</span></td><td class="num">${t.monthly_cost ? money(t.monthly_cost) : "not entered"}</td></tr>`), 3) : `<div class="empty">No stack recorded for this company yet.</div>`}</div></div>
        <div class="sec"><div class="sec-head"><h2>Site health</h2></div>
        <div class="card">${(() => {
          const s = (state.sites || []).find((x) => x.company_id === c.id);
          return s ? table(["Site", "Status", "Impressions, 90 days"], [`<tr><td>${esc(s.name)}</td><td><span class="pill ${String(s.index_status || "").includes("indexed") ? "green" : "amber"}">${esc(s.index_status || "unknown")}</span></td><td class="num">${n0(s.impressions_90d)}</td></tr>`], 2) : `<div class="mini">No site tracked for this company.</div>`;
        })()}</div></div>`;
      break;

    default: {
      const stageRows = Object.entries(pipeline.reduce((acc, l) => { const s = l.stage || "Sourced"; acc[s] = (acc[s] || 0) + 1; return acc; }, {})).sort((a, b) => b[1] - a[1]).slice(0, 4);
      view.innerHTML = `<div class="grid g4">
        ${kpi("Search impressions, 3 months", n0(imp90), "Google Search only")}
        ${kpi("Clicks, 3 months", n0(clk90), "")}
        ${kpi("Sessions, latest month", gaRecent ? n0(gaRecent.sessions) : "not measured", "GA4")}
        ${kpi("Pipeline contacts", n0(pipeline.length), n0(qualified) + " qualified")}
      </div>
      <div class="sec"><div class="sec-head"><h2>Search performance</h2><span class="mini">${esc(c.domain || "no domain")}</span></div>
        <div class="card">${search.length ? bars(search, (r) => Number(r.impressions), (r) => monthName(r.month)) : `<div class="mini">No Search Console data for this company.</div>`}</div></div>
      <div class="sec"><div class="grid g2">
        <div class="card"><h3>Top queries <span class="mini" style="float:right;text-transform:none;letter-spacing:0">${kwSorted.length ? esc(kwWindow) : ""}</span></h3>${kwSorted.length ? table(["Query", "Type", "Impr.", "Pos."], kwSorted.slice(0, 8).map((k, i) => `<tr><td>${esc(k.query)}</td><td>${kindPill(kwKinds[i])}</td><td class="num">${n0(k.impressions)}</td><td class="num">${pos1(k.position)}</td></tr>`), 2) : `<div class="mini">No queries yet.</div>`}
          ${kwSorted.length ? `<div class="stat-sub">${n0(keywords.length)} queries. ${n0(brandN + variantN)} are the company name or a misspelling, ${n0(otherN)} are anything else.<br><a href="#/${esc(c.slug)}/search">See all queries</a></div>` : ""}</div>
        <div class="card"><h3>Pipeline</h3>${stageRows.length ? table(["Stage", "Contacts"], stageRows.map(([s, cnt]) => `<tr><td>${esc(s)}</td><td class="num">${n0(cnt)}</td></tr>`), 1) : `<div class="mini">No contacts yet.</div>`}</div>
      </div></div>`;
    }
  }
}

boot();
