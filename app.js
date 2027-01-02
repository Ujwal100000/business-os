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
  { key: "keywords", label: "Keyword tracker", noPlaybook: true },
  { key: "analytics", label: "Google Analytics" },
  { key: "clients", label: "Clients" },
  { key: "sales", label: "Sales", sub: [
    { key: "pipeline", label: "Prospect Pipeline" },
    { key: "icp", label: "ICP" },
    { key: "forms", label: "Forms" },
    { key: "partners", label: "Partners" },
    { key: "sequences", label: "Email sequences" },
  ] },
  { key: "finance", label: "Finance" },
  { key: "marketing", label: "Marketing", sub: [
    { key: "ads", label: "Ads" },
    { key: "social", label: "Social posts" },
    { key: "blog-plan", label: "Blog Plan" },
    { key: "brand-assets", label: "Brand assets" },
  ] },
  { key: "technology", label: "Technology", noOverview: true, sub: [
    { key: "build", label: "Build" },
    { key: "tools", label: "Tools" },
  ] },
  { key: "connections", label: "Connected accounts" },
  { key: "team", label: "Team" },
  { key: "access", label: "Access" },
  { key: "onboarding", label: "Onboarding" },
  { key: "profile", label: "Company profile" },
  { key: "kpi", label: "KPI", noPlaybook: true },
];

/* Every module owns a Playbook sub-tab, always last in its strip. */
const isPlaybookKey = (key) => typeof key === "string" && key.slice(-9) === "-playbook";
MODULES.forEach((m) => { if (!m.noPlaybook) m.sub = (m.sub || []).concat([{ key: m.key + "-playbook", label: "Playbook" }]); });

/* Each module owns its own sub-items, so a sub-item can never drift into the
   wrong group. NAV_ITEMS flattens them for routing and titles. */
const SUB_ITEMS = MODULES.reduce((acc, m) => acc.concat(m.sub || []), []);
const NAV_ITEMS = MODULES.concat(SUB_ITEMS);

/* A section is open unless an access rule names exactly which sections a person
   gets. Naming a parent section opens its sub-tabs too. */
function moduleAllowed(key) {
  /* Onboarding is always open: a new hire limited to one section still needs
     the checklist of things to do before the first day. The onboarding
     playbook is the admin checklist, so it stays with owners and admins. */
  if (key === "onboarding") return true;
  if (key === "onboarding-playbook") return !!(state.isBoss);
  /* Access and its playbook are the place where a rule is set, so they stay
     with owners and admins. */
  if (key === "access" || key.indexOf("access-") === 0) return !!(state.isBoss);
  /* Meta Ads holds the ads account and its token: owners and admins only. */
  if (key === "ads") return !!(state.isBoss);
  const list = state.access && state.access.modules ? state.access.modules : null;
  if (!list || !list.length) return true;
  if (list.indexOf(key) >= 0) return true;
  const parent = MODULES.find((m) => (m.sub || []).some((k) => k.key === key));
  return !!parent && list.indexOf(parent.key) >= 0;
}

/* One ordered stage list shared by Sales, Prospect Pipeline and Blog Plan,
   so an empty stage still shows up and the count never hides a gap. */
const LEAD_STAGES = ["Sourced", "Qualified", "Contacted", "Offer Made", "In Negotiation", "Won", "Nurture", "Lost"];
/* Leads arrive two ways: the outbound prospect list and the website's own
   organic form. Both belong in the pipeline; the source pill keeps them apart. */
const isLead = (l) => l.source === "pipeline" || l.source === "seo" || l.source === "manual";
const leadSourceLabel = (l) => (l.source === "seo" ? "SEO" : l.source === "manual" ? "Added" : "Outbound");
const CONTENT_STAGES = ["Ideated", "Drafting", "In review", "Published", "Indexed", "Ranking"];
/* Social posts share the content board with blog pieces and are told apart by
   their cluster. Blog views leave them out; Social posts shows them. */
const isSocialPost = (p) => /^social(\s|$)/i.test(String((p || {}).cluster || "").trim());

/* Forms arrive off the websites and, later, leave as submissions we fill in for
   a company. Both live in one list so nothing sits in an inbox unread. */
const FORM_STAGES = ["New", "Reviewing", "Approved", "Submitted", "Closed", "Spam"];

/* Build board columns, in the order work actually travels. */
const BUILD_STAGES = [
  { key: "requested", label: "Requested" },
  { key: "approved", label: "Approved" },
  { key: "building", label: "Building" },
  { key: "shipped", label: "Shipped" },
  { key: "functional", label: "Functional" },
];

const state = { user: null, workspace: null, myRole: null, companies: [], slug: null, module: "overview", cache: {}, metricGroup: (() => { try { return localStorage.getItem("bosMetricGroup") || "all"; } catch (e) { return "all"; } })(), ovScope: (() => { try { return localStorage.getItem("bosOvScope") || "company"; } catch (e) { return "company"; } })() };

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
  /* A temporary password has to be replaced before anything else opens. */
  if (session.user.user_metadata && session.user.user_metadata.must_change_password) { location.replace("first-login.html"); return; }
  $("userEmail").textContent = session.user.email || "";

  /* An invited person gets their membership the moment they sign in. */
  const { error: claimErr } = await db.rpc("claim_invites");
  if (claimErr) console.warn("claim_invites", claimErr.message);

  const { data: mem } = await db.from("memberships").select("workspace_id, role, workspaces(id, name, plan)").eq("user_id", state.user.id).limit(1);
  $("boot").classList.add("hide");
  if (!mem || !mem.length) { $("setup").classList.remove("hide"); return; }
  state.workspace = mem[0].workspaces;
  state.myRole = mem[0].role;
  state.isBoss = state.myRole === "owner" || state.myRole === "admin";
  /* Access rules narrow a member to some sections and some companies. The owner
     and admins always see everything, so a rule can never lock the account out. */
  state.access = { modules: null, companies: null };
  const myEmail = String(state.user.email || "").toLowerCase();
  if (!state.isBoss && myEmail) {
    const { data: rule } = await db.from("access_rules").select("modules, company_ids").eq("workspace_id", state.workspace.id).ilike("email", myEmail).maybeSingle();
    if (rule) state.access = { modules: rule.modules || null, companies: rule.company_ids || null };
  }
  $("shell").classList.remove("hide");
  $("wsNameOut").textContent = state.workspace.name;

  const { data: companies } = await db.from("companies").select("*").eq("workspace_id", state.workspace.id).order("sort_order");
  const allowedCos = state.access.companies || [];
  state.companies = (companies || []).filter((co) => state.isBoss || !allowedCos.length || allowedCos.indexOf(co.id) >= 0);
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
  /* A person limited to some sections lands on the first one they can open,
     never on a section that only shows "not open to you". */
  const home = (MODULES.find((m) => moduleAllowed(m.key)) || { key: "overview" }).key;
  if (parts.length === 0) {
    location.hash = home + "/" + (state.companies[0] ? state.companies[0].slug : "");
    return;
  }
  const modKeys = NAV_ITEMS.map((m) => m.key);
  if (parts.length === 1 && state.companies.some((c) => c.slug === parts[0])) {
    location.hash = home + "/" + parts[0];
    return;
  }
  state.module = modKeys.indexOf(parts[0]) >= 0 ? parts[0] : "overview";
  const modSelf = MODULES.find((m) => m.key === state.module);
  if (modSelf && modSelf.noOverview && (modSelf.sub || []).length) state.module = modSelf.sub[0].key;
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
  const addCo = $("addCompanyBtn");
  if (addCo) addCo.classList.toggle("hide", !state.isBoss);
}

/* ---------------- add prospect ---------------- */

let prospectEditId = null;

function openProspectModal(lead) {
  const f = $("prospectForm");
  if (!f) return;
  if (!state.workspace) { toast("Create your workspace first."); return; }
  if (!currentCompany()) { toast("Add a company first."); return; }
  f.reset();
  prospectEditId = lead && lead.id ? lead.id : null;
  $("pHead").textContent = prospectEditId ? "Edit prospect" : "Add a prospect";
  $("pSave").textContent = prospectEditId ? "Save changes" : "Add prospect";
  $("pAlert").classList.remove("show");
  const me = String((state.user && state.user.email) || "").toLowerCase();
  const own = state.leadScope === "own";
  const rows = own ? [{ email: me, name: "You" }] : [{ email: "", name: "Unassigned" }].concat(assignPeople([]));
  $("pStage").innerHTML = LEAD_STAGES.map((t) => `<option${t === "Sourced" ? " selected" : ""}>${esc(t)}</option>`).join("");
  $("pAssign").innerHTML = rows.map((r) => `<option value="${esc(r.email)}"${r.email && r.email === me ? " selected" : ""}>${esc(r.name)}</option>`).join("");
  $("pAssign").disabled = false;
  if (prospectEditId) {
    $("pName").value = lead.name || "";
    $("pContact").value = lead.contact_name || "";
    $("pTitle").value = lead.title || "";
    $("pEmail").value = lead.email || "";
    $("pPhone").value = lead.phone || "";
    $("pWeb").value = lead.website || "";
    $("pVertical").value = lead.vertical || "";
    $("pStage").value = lead.stage || "Sourced";
    $("pAssign").value = String(lead.assigned_to || "").toLowerCase();
  }
  $("prospectModal").classList.remove("hide");
  $("pName").focus();
}

function closeProspectModal() {
  const m = $("prospectModal");
  if (m) m.classList.add("hide");
}

$("prospectForm").addEventListener("submit", async (e) => {
  e.preventDefault();
  const fail = (m) => { $("pAlert").textContent = m; $("pAlert").classList.add("show"); };
  const name = $("pName").value.trim();
  const email = $("pEmail").value.trim().toLowerCase();
  const web = $("pWeb").value.trim().replace(/^https?:\/\//i, "").replace(/\/+$/, "");
  if (!name) return fail("Add the business name.");
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) return fail("Add a valid email address for the prospect.");
  const c = currentCompany();
  if (!c) return fail("Add a company first.");
  const me = String((state.user && state.user.email) || "").toLowerCase();
  const assigned = state.leadScope === "own" ? me : ($("pAssign").value || null);
  $("pSave").disabled = true;
  const dupR = await db.from("leads").select("id,name").eq("company_id", c.id).eq("email", email).limit(2);
  const dup = (dupR.data || []).find((x) => x.id !== prospectEditId);
  if (dup) {
    $("pSave").disabled = false;
    return fail(email + " is already on the list as " + (dup.name || "a lead") + ". Open it on the left and use Edit details.");
  }
  if (prospectEditId) {
    const { error: e2 } = await db.from("leads").update({
      name,
      company: name || web || null,
      contact_name: $("pContact").value.trim() || null,
      title: $("pTitle").value.trim() || null,
      email,
      phone: $("pPhone").value.trim() || null,
      website: web || null,
      vertical: $("pVertical").value.trim() || null,
      stage: $("pStage").value || "Sourced",
      assigned_to: assigned,
    }).eq("id", prospectEditId);
    $("pSave").disabled = false;
    if (e2) return fail(e2.message || "That did not save. Try again.");
    const kept = prospectEditId;
    closeProspectModal();
    dropLeadCache();
    state.leadId = kept;
    toast("Details saved.");
    renderView();
    return;
  }
  const { data, error } = await db.from("leads").insert({
    workspace_id: state.workspace.id,
    company_id: c.id,
    name,
    company: name || web || null,
    contact_name: $("pContact").value.trim() || null,
    title: $("pTitle").value.trim() || null,
    email,
    phone: $("pPhone").value.trim() || null,
    website: web || null,
    vertical: $("pVertical").value.trim() || null,
    stage: $("pStage").value || "Sourced",
    source: "manual",
    owner: repName(state.user && state.user.email) || null,
    assigned_to: assigned,
    created_on: leadToday(),
  }).select("id").single();
  $("pSave").disabled = false;
  if (error) return fail(error.message || "That did not save. Try again.");
  closeProspectModal();
  dropLeadCache();
  state.pipelineStage = "All";
  state.leadQ = "";
  state.leadSel = [];
  state.leadId = data && data.id ? data.id : null;
  toast("Prospect added: " + name + ".");
  renderView();
});

$("pCancel").addEventListener("click", closeProspectModal);
$("prospectModal").addEventListener("click", (e) => { if (e.target.id === "prospectModal") closeProspectModal(); });

/* ---------------- add company ---------------- */
const slugify = (s) => String(s || "").toLowerCase().trim().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 60);

function openCompanyModal() {
  if (!state.isBoss) return;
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
  if (!state.isBoss) return fail("Only an owner or admin can add a company.");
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
  $("moduleNav").innerHTML = MODULES.filter((x) => moduleAllowed(x.key)).map((x) => {
    const kidOn = (x.sub || []).some((k) => k.key === m);
    const cls = m === x.key ? " on" : kidOn ? " grp" : "";
    const realSub = (x.sub || []).filter((k) => !isPlaybookKey(k.key));
    return `<button class="module-item${cls}${realSub.length ? " has-sub" : ""}" data-mod="${x.key}">${x.label}</button>`;
  }).join("");
  $("moduleNav").querySelectorAll(".module-item").forEach((el) => {
    el.addEventListener("click", () => {
      const keep = state.slug || (state.companies[0] ? state.companies[0].slug : "");
      const self = MODULES.find((m) => m.key === el.dataset.mod);
      const target = self && self.noOverview && (self.sub || []).length ? self.sub[0].key : el.dataset.mod;
      location.hash = target + "/" + keep;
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
  const tabs = (owner.noOverview ? [] : [{ key: owner.key, label: owner.label === "Overview" ? "Overview" : owner.label + " overview" }]).concat(owner.sub.filter((k) => moduleAllowed(k.key)));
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
    .map((h, i) => {
      const raw = typeof h === "string" && h.startsWith("!raw!");
      return `<th class="${i >= (numericFrom ?? 99) ? "num" : ""}">${raw ? h.slice(5) : esc(h)}</th>`;
    })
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
/* ==========================================================================
   Overview: one board for every metric we can actually source.

   Adding a metric is deliberate and cheap: add one entry to METRICS. If no
   table answers it yet the tile still renders, as "not measured", rather than
   inventing a zero. Metrics entered by hand live in metric_values, so a new
   one can be added from the board without a schema change.
   ========================================================================== */

const METRIC_GROUPS = [
  { key: "all", label: "All metrics" },
  { key: "growth", label: "Growth" },
  { key: "money", label: "Money" },
  { key: "search", label: "Search" },
  { key: "content", label: "Content" },
  { key: "ops", label: "Operations" },
];

const METRICS = [
  { key: "mrr", label: "MRR", group: "money", kind: "money", route: "finance", source: "Active clients, or your own entry", edit: "Set MRR" },
  { key: "arr", label: "Annual run rate", group: "money", kind: "money", route: "finance", source: "MRR x 12" },
  { key: "contacted_month", label: "Contacted leads, this month", group: "growth", route: "pipeline", source: "Prospect pipeline" },
  { key: "contacted_growth", label: "Contacted leads growth", group: "growth", route: "pipeline", source: "This month against last month" },
  { key: "pipeline", label: "Pipeline contacts", group: "growth", route: "pipeline", source: "Prospect pipeline" },
  { key: "qualified", label: "Qualified contacts", group: "growth", route: "pipeline", source: "Prospect pipeline" },
  { key: "clients_active", label: "Active clients", group: "money", route: "clients", source: "Clients" },
  { key: "impressions", label: "Impressions, 3 months", group: "search", route: "search", source: "Google Search Console" },
  { key: "clicks", label: "Clicks, 3 months", group: "search", route: "search", source: "Google Search Console" },
  { key: "position", label: "Average position", group: "search", route: "search", source: "Google Search Console" },
  { key: "indexed", label: "Indexed pages", group: "search", route: "search", source: "Search Console URL Inspection" },
  { key: "not_indexed", label: "Not indexed pages", group: "search", route: "search", source: "Search Console URL Inspection" },
  { key: "index_rate", label: "Indexation rate", group: "search", route: "search", source: "Indexed out of pages in the sitemap" },
  { key: "queries", label: "Queries with impressions", group: "search", route: "search", source: "Google Search Console" },
  { key: "queries_top10", label: "Queries in the top 10", group: "search", route: "search", source: "Google Search Console" },
  { key: "blog_live", label: "Blog posts live", group: "content", route: "blog-plan", source: "Site sitemap" },
  { key: "blog_published", label: "Posts marked published", group: "content", route: "blog-plan", source: "Blog Plan board" },
  { key: "blog_flight", label: "Posts in flight", group: "content", route: "blog-plan", source: "Blog Plan board" },
  { key: "sessions", label: "Sessions, last month", group: "growth", route: "analytics", source: "Google Analytics 4" },
  { key: "followers", label: "Social followers", group: "growth", route: "social", source: "Instagram and Facebook" },
  { key: "posts30", label: "Social posts, 30 days", group: "content", route: "social", source: "Instagram and Facebook" },
  { key: "tools", label: "Tools in use", group: "ops", route: "tools", source: "Technology stack" },
  { key: "tool_spend", label: "Tool spend per month", group: "ops", kind: "money", route: "tools", source: "Technology stack" },
  { key: "build_open", label: "Build requests open", group: "ops", route: "build", source: "Build board" },
];

const INTERNAL_KEYS = ["site_pages", "site_pages_indexed", "site_pages_not_indexed", "blog_posts_live", "contacted_leads", "mrr"];

const monthLabel = (k) => {
  const d = new Date(String(k) + "-01T00:00:00");
  return isNaN(d.getTime()) ? String(k) : d.toLocaleDateString("en-US", { month: "short", year: "numeric" });
};
const signedPct = (v) => (v > 0 ? "+" : "") + (Number(v) * 100).toFixed(1) + "%";
const notThere = (what) => `<span class="mnone">${esc(what)}</span>`;
const titleCase = (k) => String(k).replace(/[_-]+/g, " ").replace(/\b\w/g, (m) => m.toUpperCase());

function mDelta(cur, prev) {
  if (prev == null || Number(prev) === 0) return null;
  const g = (Number(cur) - Number(prev)) / Number(prev);
  return { text: signedPct(g), dir: g > 0 ? "up" : g < 0 ? "down" : "flat" };
}

function mTile(m, v) {
  const d = v.delta;
  const foot = [
    d ? `<span class="mdelta ${d.dir}">${esc(d.text)}</span>` : "",
    v.action ? `<span class="mact">${esc(v.action)}</span>` : "",
    `<span class="msrc">${esc(m.source || "")}</span>`,
  ].join("");
  const attr = m.edit ? ` data-edit="${esc(m.key)}"` : ` data-goto="${esc(m.route || "")}"`;
  return `<button class="mcard" type="button"${attr}>
    <div class="mlab">${esc(m.label)}</div>
    <div class="mval">${v.value}</div>
    ${v.sub ? `<div class="msub">${v.sub}</div>` : ""}
    <div class="mfoot">${foot}</div>
  </button>`;
}

function metricValues(c, data) {
  const { search, ga, keywords, clients, leads, tech, plan, channels, posts, pidx, mvals, build } = data;
  const num = (x) => Number(x || 0);
  const sum = (a, f) => a.reduce((s, x) => s + num(f(x)), 0);
  const recent = search.slice(-3);
  const imp90 = sum(recent, (r) => r.impressions);
  const clk90 = sum(recent, (r) => r.clicks);
  const posRows = recent.filter((r) => r.avg_position);
  const posAvg = posRows.length ? sum(posRows, (r) => r.avg_position) / posRows.length : null;
  const pipeline = leads.filter(isLead);
  const qualified = pipeline.filter((l) => l.stage === "Qualified").length;
  const activeClients = clients.filter((x) => x.status === "active");
  const clientMrr = sum(activeClients, (x) => x.mrr);

  const thisMonth = new Date().toISOString().slice(0, 7);
  const prevD = new Date();
  prevD.setDate(1);
  prevD.setMonth(prevD.getMonth() - 1);
  const prevMonth = prevD.toISOString().slice(0, 7);
  const byMonth = (list) => list.reduce((acc, r) => {
    const k = String(r || "").slice(0, 7);
    if (k.length === 7) acc[k] = (acc[k] || 0) + 1;
    return acc;
  }, {});
  const contactedBy = byMonth(leads.filter((l) => l.contacted_on).map((l) => l.contacted_on));
  const contactedNow = contactedBy[thisMonth] || 0;
  const contactedPrev = contactedBy[prevMonth] || 0;

  const snap = (key) => mvals.filter((m) => m.metric_key === key).sort((a, b) => String(a.period).localeCompare(String(b.period)));
  const mrrHist = snap("mrr");
  const mrrLast = mrrHist.length ? mrrHist[mrrHist.length - 1] : null;
  const mrrPrev = mrrHist.length > 1 ? mrrHist[mrrHist.length - 2] : null;
  const mrr = clientMrr || (mrrLast ? num(mrrLast.value) : 0);
  const mrrWhy = clientMrr
    ? "From " + n0(activeClients.length) + " active client" + (activeClients.length === 1 ? "" : "s")
    : mrrLast
      ? "Entered by you for " + monthLabel(String(mrrLast.period).slice(0, 7))
      : "";

  const totalPages = pidx.length;
  const indexedN = pidx.filter((p) => p.indexed).length;
  const blogLive = pidx.filter((p) => p.is_blog).length;
  const blogPlan = plan.filter((p) => !isSocialPost(p));
  const published = blogPlan.filter((p) => ["Published", "Indexed", "Ranking"].indexOf(p.stage) >= 0).length;
  const flight = Math.max(0, blogPlan.length - published);
  const gaLast = ga.length ? ga[ga.length - 1] : null;
  const followers = sum(channels, (x) => x.followers);
  const cutoff = Date.now() - 30 * 864e5;
  const posts30 = posts.filter((p) => p.posted_at && new Date(p.posted_at).getTime() >= cutoff).length;
  const inUse = tech.filter((t) => String(t.status || "").toLowerCase() === "in use").length;
  const spend = sum(tech, (t) => t.monthly_cost);
  const openBuild = build.filter((b) => ["requested", "approved", "building"].indexOf(b.status) >= 0).length;
  const queriesTop10 = keywords.filter((k) => k.position && Number(k.position) <= 10).length;
  const site = c.domain ? "" : "Domain not entered on Company profile";

  const v = {};
  v.mrr = mrr
    ? { value: money(mrr), sub: mrrWhy, delta: mDelta(mrr, mrrPrev ? mrrPrev.value : null) }
    : { value: notThere("not entered"), sub: "No active client carries an MRR figure yet", action: "Set MRR" };
  v.arr = mrr ? { value: money(mrr * 12), sub: "MRR over twelve months" } : { value: notThere("not entered"), sub: "Needs MRR first" };
  v.contacted_month = { value: n0(contactedNow), sub: "Reached Contacted in " + monthLabel(thisMonth) };
  v.contacted_growth = contactedPrev
    ? { value: signedPct((contactedNow - contactedPrev) / contactedPrev), sub: n0(contactedPrev) + " last month to " + n0(contactedNow) + " this month", delta: mDelta(contactedNow, contactedPrev) }
    : { value: notThere("no baseline"), sub: n0(contactedNow) + " contacted this month. Growth needs two months on record, and " + monthLabel(thisMonth) + " is the first." };
  v.pipeline = { value: n0(pipeline.length), sub: n0(qualified) + " qualified" };
  v.qualified = { value: n0(qualified), sub: "Business owner named" };
  v.clients_active = { value: n0(activeClients.length), sub: clients.length ? n0(clients.length) + " on record" : "No client records yet" };
  v.impressions = { value: n0(imp90), sub: "Google Search only" };
  v.clicks = { value: n0(clk90), sub: clk90 ? n0(imp90 ? Math.round((clk90 / imp90) * 1000) / 10 : 0) + "% of impressions" : "No clicks recorded" };
  v.position = { value: posAvg ? posAvg.toFixed(1) : notThere("not ranked"), sub: recent.length ? "Across " + n0(recent.length) + " month" + (recent.length === 1 ? "" : "s") : "No Search Console rows" };
  v.indexed = totalPages ? { value: n0(indexedN), sub: "of " + n0(totalPages) + " pages in the sitemap" } : { value: notThere("no site"), sub: site };
  v.not_indexed = totalPages ? { value: n0(totalPages - indexedN), sub: "In the sitemap, not in the index" } : { value: notThere("no site"), sub: site };
  v.index_rate = totalPages ? { value: Math.round((indexedN / totalPages) * 1000) / 10 + "%", sub: n0(indexedN) + " of " + n0(totalPages) } : { value: notThere("no site"), sub: site };
  v.queries = { value: n0(keywords.length), sub: keywords.length ? "Search Console queries" : "No queries returned yet" };
  v.queries_top10 = { value: n0(queriesTop10), sub: "Position 10 or better" };
  v.blog_live = totalPages ? { value: n0(blogLive), sub: "Posts live on the site" } : { value: notThere("no site"), sub: site };
  v.blog_published = { value: n0(published), sub: blogPlan.length ? "of " + n0(blogPlan.length) + " on the plan" : "Blog Plan is empty" };
  v.blog_flight = { value: n0(flight), sub: "Ideated, drafting or in review" };
  v.sessions = { value: gaLast ? n0(gaLast.sessions) : notThere("not measured"), sub: gaLast ? monthLabel(String(gaLast.month).slice(0, 7)) : "GA4 has no data for this property" };
  v.followers = { value: n0(followers), sub: channels.length ? channels.length + " channel" + (channels.length === 1 ? "" : "s") : "No channels recorded" };
  v.posts30 = { value: n0(posts30), sub: "Published in the last 30 days" };
  v.tools = { value: n0(inUse), sub: tech.length ? "of " + n0(tech.length) + " tracked" : "Nothing tracked yet" };
  v.tool_spend = { value: spend ? money(spend) : notThere("not entered"), sub: "Monthly tool cost" };
  v.build_open = { value: n0(openBuild), sub: build.length ? n0(build.length) + " on the board" : "Nothing on the board" };

  /* Any metric_values key the catalogue does not know yet becomes a tile, so a
     new number can be added from the board without a code change. */
  const known = new Set(METRICS.map((m) => m.key).concat(INTERNAL_KEYS));
  const extras = [];
  const seen = {};
  mvals.slice().sort((a, b) => String(a.period).localeCompare(String(b.period))).forEach((m) => {
    if (known.has(m.metric_key)) return;
    seen[m.metric_key] = m;
  });
  Object.keys(seen).forEach((k) => {
    const row = seen[k];
    extras.push({
      meta: { key: "custom_" + k, label: titleCase(k), group: "custom", route: "finance", source: row.source || "Entered by you" },
      val: { value: row.unit === "USD" ? money(row.value) : n0(row.value), sub: "As of " + monthLabel(String(row.period).slice(0, 7)), action: "Update" },
    });
  });

  return { v, extras, imp90, clk90, pipeline, qualified, mrr, activeClients, contactedNow, contactedPrev, totalPages, indexedN, blogLive, gaLast };
}

async function overviewPortfolio() {
  const ws = state.workspace.id;
  const [search, ga, leads, clients, pidx, mvals] = await Promise.all([
    get("search_metrics", { workspace_id: ws }),
    get("ga_metrics", { workspace_id: ws }),
    get("leads", { workspace_id: ws }),
    get("clients", { workspace_id: ws }),
    get("page_index", { workspace_id: ws }),
    get("metric_values", { workspace_id: ws }),
  ]);
  const thisMonth = new Date().toISOString().slice(0, 7);
  const num = (x) => Number(x || 0);
  const rows = state.companies.map((co) => {
    const s = search.filter((r) => r.company_id === co.id).slice(-3);
    const imp = s.reduce((a, r) => a + num(r.impressions), 0);
    const gl = ga.filter((r) => r.company_id === co.id).slice(-1)[0];
    const lds = leads.filter((l) => l.company_id === co.id && isLead(l));
    const contacted = lds.filter((l) => l.contacted_on).length;
    const cl = clients.filter((x) => x.company_id === co.id && x.status === "active");
    const entered = mvals.filter((m) => m.company_id === co.id && m.metric_key === "mrr").slice(-1)[0];
    const mrr = cl.reduce((a, x) => a + num(x.mrr), 0) || (entered ? num(entered.value) : 0);
    const pages = pidx.filter((p) => p.company_id === co.id);
    const idx = pages.filter((p) => p.indexed).length;
    return {
      id: co.id,
      name: co.name,
      slug: co.slug,
      mrr,
      contacted,
      pipeline: lds.length,
      idx,
      notIdx: pages.length - idx,
      blogs: pages.filter((p) => p.is_blog).length,
      imp,
      sessions: gl ? num(gl.sessions) : null,
      pages: pages.length,
    };
  });
  return rows;
}

function portfolioTable(rows) {
  const tot = rows.reduce((a, r) => ({
    mrr: a.mrr + r.mrr,
    contacted: a.contacted + r.contacted,
    pipeline: a.pipeline + r.pipeline,
    idx: a.idx + r.idx,
    notIdx: a.notIdx + r.notIdx,
    blogs: a.blogs + r.blogs,
    imp: a.imp + r.imp,
    sessions: a.sessions + (r.sessions || 0),
    pages: a.pages + r.pages,
  }), { mrr: 0, contacted: 0, pipeline: 0, idx: 0, notIdx: 0, blogs: 0, imp: 0, sessions: 0, pages: 0 });
  const body = rows.map((r) => `<tr>
    <td><a href="#/${esc(r.slug)}/overview">${esc(r.name)}</a></td>
    <td class="num">${r.mrr ? money(r.mrr) : `<span class="muted-sm">not entered</span>`}</td>
    <td class="num">${n0(r.contacted)}</td>
    <td class="num">${n0(r.pipeline)}</td>
    <td class="num">${r.pages ? n0(r.idx) : `<span class="muted-sm">no site</span>`}</td>
    <td class="num">${r.pages ? n0(r.notIdx) : `<span class="muted-sm">no site</span>`}</td>
    <td class="num">${r.pages ? n0(r.blogs) : `<span class="muted-sm">no site</span>`}</td>
    <td class="num">${n0(r.imp)}</td>
    <td class="num">${r.sessions == null ? `<span class="muted-sm">not measured</span>` : n0(r.sessions)}</td>
  </tr>`);
  body.push(`<tr class="totrow"><td>All companies</td><td class="num">${tot.mrr ? money(tot.mrr) : `<span class="muted-sm">not entered</span>`}</td><td class="num">${n0(tot.contacted)}</td><td class="num">${n0(tot.pipeline)}</td><td class="num">${n0(tot.idx)}</td><td class="num">${n0(tot.notIdx)}</td><td class="num">${n0(tot.blogs)}</td><td class="num">${n0(tot.imp)}</td><td class="num">${n0(tot.sessions)}</td></tr>`);
  return table(["Company", "MRR", "Contacted (all time)", "Pipeline", "Indexed", "Not indexed", "Blog posts", "Impr. 3 mo", "Sessions"], body, 1);
}

async function renderOverview(c) {
  const data = await Promise.all([
    get("search_metrics", { company_id: c.id }, { column: "month", asc: true }),
    get("ga_metrics", { company_id: c.id }, { column: "month", asc: true }),
    get("keywords", { company_id: c.id }),
    get("clients", { company_id: c.id }),
    get("leads", { company_id: c.id }),
    get("tech_stack", { company_id: c.id }),
    get("content_plan", { company_id: c.id }),
    get("social_channels", { company_id: c.id }),
    get("social_posts", { company_id: c.id }),
    get("page_index", { company_id: c.id }),
    get("metric_values", { company_id: c.id }),
    get("build_items", { company_id: c.id }),
  ]);
  const [search, ga, keywords, clients, leads, tech, plan, channels, posts, pidx, mvals, build] = data;
  const pack = { search, ga, keywords, clients, leads, tech, plan, channels, posts, pidx, mvals, build };
  const calc = metricValues(c, pack);
  const group = state.metricGroup || "all";
  const scope = state.ovScope || "company";

  const tiles = (group === "all" ? METRICS : METRICS.filter((m) => m.group === group)).map((m) => mTile(m, calc.v[m.key] || { value: notThere("not measured") }));
  if (group === "all" || group === "custom") {
    calc.extras.forEach((x) => tiles.push(mTile(x.meta, x.val)));
  }

  const chips = METRIC_GROUPS.map((g) => `<button class="mchip ${g.key === group ? "on" : ""}" type="button" data-group="${g.key}">${esc(g.label)}</button>`).join("");
  const scopes = `<div class="mswitch">
    <button type="button" class="${scope === "company" ? "on" : ""}" data-scope="company">This company</button>
    <button type="button" class="${scope === "all" ? "on" : ""}" data-scope="all">All companies</button>
  </div>`;

  const kwSorted = keywords.slice().sort((a, b) => Number(b.impressions) - Number(a.impressions));
  const kindPill = (kind) => `<span class="pill ${kind === "non-brand" ? "green" : ""}">${esc(kind === "non-brand" ? "other" : kind === "brand variant" ? "near brand" : kind)}</span>`;
  const kwKinds = kwSorted.map((k) => queryKind(k.query, c));
  const region = (() => {
    const rows = pidx.filter((p) => !p.indexed);
    if (!rows.length) return "";
    const byState = rows.reduce((acc, r) => { const s = r.coverage_state || "unknown"; acc[s] = (acc[s] || 0) + 1; return acc; }, {});
    return Object.keys(byState).sort((a, b) => byState[b] - byState[a]).map((s) => `<tr><td>${esc(s)}</td><td class="num">${n0(byState[s])}</td></tr>`).join("");
  })();

  const view = $("view");
  view.innerHTML = `<div class="mbar">${chips}</div>
    <div class="mbar2">${scopes}<button class="btn btn-ghost" type="button" id="addMetric">Add a metric</button></div>
    <div class="mboard">${tiles.join("")}</div>
    <div class="stat-sub" style="margin-top:10px">Every tile names its source. Anything not connected reads "not measured" rather than zero, and a figure you type in is stored per month so growth appears from the second month.</div>

    ${scope === "all" ? `<div class="sec"><div class="sec-head"><h2>Every company, same columns</h2><span class="mini">${n0(state.companies.length)} companies</span></div><div class="card" id="portBox">Loading</div></div>` : ""}

    ${scope === "company" ? `
    <div class="sec"><div class="sec-head"><h2>Search performance</h2><span class="mini">${esc(c.domain || "no domain")}</span></div>
      <div class="card">${search.length ? bars(search, (r) => Number(r.impressions), (r) => monthName(r.month)) : `<div class="mini">No Search Console data for this company.</div>`}</div></div>

    <div class="sec"><div class="grid g2">
      <div class="card"><h3>Top queries</h3>${kwSorted.length ? table(["Query", "Type", "Impr.", "Pos."], kwSorted.slice(0, 8).map((k, i) => `<tr><td>${esc(k.query)}</td><td>${kindPill(kwKinds[i])}</td><td class="num">${n0(k.impressions)}</td><td class="num">${pos1(k.position)}</td></tr>`), 2) : `<div class="mini">No queries yet.</div>`}
        ${kwSorted.length ? `<div class="stat-sub">${n0(keywords.length)} queries.<br><a href="#/${esc(c.slug)}/search">See all queries</a></div>` : ""}</div>
      <div class="card"><h3>Why pages are not indexed</h3>${region ? table(["What Google reports", "Pages"], region, 99) : `<div class="mini">Every page in the sitemap is indexed, or no site is connected.</div>`}
        <div class="stat-sub">From Search Console URL Inspection, one call per page in the sitemap. <a href="#/${esc(c.slug)}/search">Open Search Console</a></div></div>
    </div></div>` : ""}`;

  /* Wiring */
  view.querySelectorAll("[data-group]").forEach((b) => b.addEventListener("click", () => {
    state.metricGroup = b.dataset.group;
    try { localStorage.setItem("bosMetricGroup", state.metricGroup); } catch (e) {}
    renderOverview(c);
  }));
  view.querySelectorAll("[data-scope]").forEach((b) => b.addEventListener("click", async () => {
    state.ovScope = b.dataset.scope;
    try { localStorage.setItem("bosOvScope", state.ovScope); } catch (e) {}
    await renderOverview(c);
  }));
  view.querySelectorAll("[data-goto]").forEach((b) => b.addEventListener("click", () => {
    const r = b.dataset.goto;
    if (r) location.hash = "#/" + c.slug + "/" + r;
  }));

  const saveMetric = async (key, label, unit) => {
    const raw = window.prompt(label + " for " + c.name + " this month (numbers only)", "");
    if (raw == null) return;
    const val = Number(String(raw).replace(/[^0-9.\-]/g, ""));
    if (!isFinite(val) || String(raw).trim() === "") { toast("That is not a number, nothing was saved."); return; }
    const period = new Date().toISOString().slice(0, 8) + "01";
    const { error } = await db.from("metric_values").upsert({
      workspace_id: state.workspace.id, company_id: c.id, metric_key: key, period,
      value: val, unit: unit || "count", source: "Entered by " + (state.user.email || "you"), note: null,
    }, { onConflict: "metric_key,period,company_id" });
    if (error) { toast(error.message); return; }
    Object.keys(state.cache).forEach((k) => { if (k.indexOf("metric_values") === 0 || k.indexOf("page_index") === 0) delete state.cache[k]; });
    toast(label + " saved.");
    await renderOverview(c);
  };
  view.querySelectorAll("[data-edit]").forEach((b) => b.addEventListener("click", () => {
    const key = b.dataset.edit;
    if (key === "mrr") saveMetric("mrr", "MRR", "USD");
    else saveMetric(key.replace(/^custom_/, ""), titleCase(key.replace(/^custom_/, "")), "count");
  }));
  const addBtn = $("addMetric");
  if (addBtn) addBtn.addEventListener("click", async () => {
    const label = window.prompt("Name of the metric to track, for example Churn rate or Average deal size", "");
    if (!label) return;
    const key = String(label).toLowerCase().replace(/[^a-z0-9]+/g, "_").replace(/^_|_$/g, "").slice(0, 40);
    if (!key) { toast("That name has no letters or numbers in it."); return; }
    await saveMetric(key, label, "count");
  });

  if (scope === "all") {
    const rows = await overviewPortfolio();
    const box = $("portBox");
    if (box) box.innerHTML = portfolioTable(rows);
  }
}



/* ---------------- onboarding ---------------- */

/* Two checklists per new person. Admin steps are the setup work owners and
   admins do before the first day (work email, seat, access). Employee steps are
   what the new hire ticks off themselves once they can sign in. Owners and
   admins see both sides for everyone; a member only ever sees their own
   employee list. */
const ONBOARD_ADMIN_STEPS = [
  { title: "Create the work email address", detail: "Create the mailbox for the person, for example firstname@agiele.com, and keep the first password ready to share." },
  { title: "Reserve the Business OS seat", detail: "Add the person under Team with the work email and the Member role." },
  { title: "Set their access", detail: "On Team, pick the companies and sections the role needs. Sales only on one company is the usual choice for a sales seat." },
  { title: "Send the sign in note", detail: "Send the invite note from Team: the login link, the work email and the first password." },
  { title: "Add them to the shared drive folders", detail: "Give the work email access to the Google Drive folders that role works in." },
  { title: "Collect the tax form and Schedule C", detail: "Under Contractor forms, create a form for the person: W-9 for anyone working in the United States, W-8BEN for anyone working from another country. Also request Schedule C, the data processing and information security schedule, for anyone who will handle customer personal information. Only that person can read, fill in and sign, from their own login under Onboarding." },
];

const ONBOARD_EMPLOYEE_STEPS = [
  { title: "Log in to your work email and Agiele Business O/S", detail: "Your onboarding mail with the signed agreement is waiting in your personal email. Open it, click the invite link to join Agiele Business OS and create your password.\nFrom there you have your work email address and your Business OS workspace." },
  { title: "Add the standard email signature", detail: "Open the Email signature tab. Add your full name, work email, phone and a photo, click Save my details, then Copy signature. In Gmail open Settings, Accounts and Import, add your work address under Send mail as and paste the card into its signature box. The guide beside this step walks through the whole setup." },
  { title: "Add your work mail to your phone", detail: "Turn on the work account in your phone mail app so replies reach you." },
  { title: "Download and sign the contractor form", detail: "Pick the form for where you work:\n- In the United States: W-9, runbusinessos.vercel.app/assets/forms/fw9.pdf\n- Outside the United States: W-8BEN, runbusinessos.vercel.app/assets/forms/fw8ben.pdf\nFill it in, sign it and save it as a PDF. Keep it ready, it goes in your one setup email at the end. If a form card is waiting for you on this page, you can fill and sign it there instead." },
  { title: "Set up Calendly", detail: "Calendly is how clients book time with you. Set your hours, connect Google Calendar and add Google Meet to the event so every booking comes with a video room." },
  { title: "Set up Google Meet for video calls", detail: "Client calls run on Google Meet. Check that your camera, microphone and screen share work before your first call." },
  { title: "Set up Fathom for call notes", detail: "Fathom joins your calls, records them, writes the summary and lists the action points. Turn it on before your first client call." },
  { title: "Install Signal for internal chat", detail: "Signal is the team chat. Install it, set a username and join the Agiele work group." },
  { title: "Set up GetJuno", detail: "GetJuno is the AI workspace the team works in every day. Sign in with your work email so your work stays inside the Agiele workspace." },
  { title: "Fill in your payroll details", detail: "Payroll needs your account type, legal name, SIN, date of birth, home address, phone, personal email and bank account.\n- Keep it ready for your one setup email at the end, never post it in chat\n- Add a photo of a void cheque or a bank letter\n- Check your first pay slip against these numbers" },
  { title: "Schedule a meeting with your Manager", detail: "Book a 30 minute call with your Manager once the onboarding is complete.\nHe goes through what is clear, what is confusing and what you need to get started.\nPick a slot at calendly.com/clientsuccess-agiele/30min" },
  { title: "Send your setup email with everything to clientsuccess@agiele.com", detail: "One email only, from your work address to clientsuccess@agiele.com, with everything the team needs together:\n- Subject: Set up done, your full name\n- Attach the signed contractor form as a PDF\n- Attach your payroll details and the void cheque photo\n- Put your Calendly link in the body\n- The signature card sits at the bottom of the mail" },
];

/* One onboarding workflow: admin steps and employee steps mixed in the order
   they happen. Each step keeps its side, so it shows on the right colour and
   on the right person's list. */
const ONBOARD_FLOW_ORDER = [
  ["admin", "Create the work email address"],
  ["employee", "Log in to your work email and Agiele Business O/S"],
  ["admin", "Reserve the Business OS seat"],
  ["admin", "Set their access"],
  ["admin", "Send the sign in note"],
  ["employee", "Add the standard email signature"],
  ["employee", "Add your work mail to your phone"],
  ["admin", "Add them to the shared drive folders"],
  ["admin", "Collect the tax form and Schedule C"],
  ["employee", "Download and sign the contractor form"],
  ["employee", "Set up Calendly"],
  ["employee", "Set up Google Meet for video calls"],
  ["employee", "Set up Fathom for call notes"],
  ["employee", "Install Signal for internal chat"],
  ["employee", "Set up GetJuno"],
  ["employee", "Fill in your payroll details"],
  ["employee", "Schedule a meeting with your Manager"],
  ["employee", "Send your setup email with everything to clientsuccess@agiele.com"],
];
const ONBOARD_FLOW = ONBOARD_FLOW_ORDER.map(([side, title]) => {
  const src = (side === "admin" ? ONBOARD_ADMIN_STEPS : ONBOARD_EMPLOYEE_STEPS).find((x) => x.title === title) || {};
  return { side: side, title: title, detail: src.detail || "" };
});

/* Onboarding invite wording, the same text the mail endpoint sends. Used for
   the manual fallback box when the automatic send fails. */
function inviteNoteText(o) {
  const lines = ["Hi " + (o.name || "there") + ",", "", "You are invited to the " + o.workspace + " workspace on Business OS."];
  if (o.access) lines.push("", o.access);
  lines.push("", "To get in:");
  if (o.url) {
    lines.push("1. Open this link and choose your password", "   " + o.url, "2. Pick a password of at least 8 characters. You land in Business OS straight away", "3. Open Onboarding in the app for the steps to complete");
    lines.push("", "The link is yours alone and works for the next 24 hours. If it has expired, press Forgot password? on the sign in page.");
  } else {
    lines.push("1. Open " + o.origin + "/login and press Forgot password?", "2. Open the email that arrives and pick a password", "3. Open Onboarding in the app for the steps to complete");
  }
  lines.push("", "Welcome aboard.", "Agiele Finance", "https://finance.agiele.com");
  return lines.join("\n");
}

/* Sends the invite through /api/invite, which checks the sign in and mails from
   clientsuccess@agiele.com with Resend. Never throws; the caller shows the
   fallback note when ok is false. */
async function sendInviteMail(o) {
  try {
    const { data } = await db.auth.getSession();
    const token = data && data.session ? data.session.access_token : "";
    if (!token) return { ok: false, error: "Sign in again and retry." };
    const r = await fetch("/api/invite", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ token: token, to: o.email, name: o.name || "", access: o.access || "", workspaceId: o.workspaceId, origin: location.origin, mode: o.mode || "temp" }),
    });
    const j = await r.json().catch(() => ({}));
    if (!r.ok || !j.ok) return { ok: false, error: j.error || ("Mail service said " + r.status), link: j.link || "" };
    return { ok: true, id: j.id || null, link: j.link || "", temp: j.temp || "" };
  } catch (e) {
    return { ok: false, error: String((e && e.message) || e) };
  }
}

/* The invite mail carries a temporary password. Show it on the page too, so an
   admin can read it out or copy it when the person is standing next to them. */
function tempPasswordHtml(email, temp) {
  if (!temp) return "";
  return `<div style="margin-top:8px">Temporary password for ${esc(email)}: <strong style="font-family:ui-monospace,monospace;font-size:14px">${esc(temp)}</strong> <button class="link-btn" data-copytext="${esc(temp)}" type="button">copy</button></div>`;
}
function wireCopyButtons(root) {
  if (!root) return;
  root.querySelectorAll("[data-copytext]").forEach((b) => b.addEventListener("click", async () => {
    try { await navigator.clipboard.writeText(b.dataset.copytext); b.textContent = "copied"; setTimeout(() => { b.textContent = "copy"; }, 1600); } catch (e) { /* clipboard blocked, they can still read it */ }
  }));
}

/* ---------------- Meta Ads ---------------- */

/* One bridge to /api/meta. The server holds the Meta token, never the page. */
async function metaApi(action, payload) {
  try {
    const { data } = await db.auth.getSession();
    const token = data && data.session ? data.session.access_token : "";
    if (!token) return { ok: false, error: "Sign in again and retry." };
    const r = await fetch("/api/meta", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(Object.assign({ action: action, token: token, workspaceId: state.workspace.id }, payload || {})),
    });
    const j = await r.json().catch(() => ({}));
    if (!r.ok || !j.ok) return Object.assign({ ok: false, error: j.error || ("Meta said " + r.status) }, j);
    return j;
  } catch (e) {
    return { ok: false, error: String((e && e.message) || e) };
  }
}

/* Facebook login runs in the browser only to get a short lived token, which the
   server immediately swaps for a 60 day one. */
function loadFbSdk(appId, version) {
  return new Promise((resolve, reject) => {
    const boot = () => {
      try {
        FB.init({ appId: appId, cookie: true, xfbml: false, version: version || "v23.0" });
        resolve(FB);
      } catch (e) { reject(e); }
    };
    if (window.FB) { boot(); return; }
    window.fbAsyncInit = boot;
    const s = document.createElement("script");
    s.src = "https://connect.facebook.net/en_US/sdk.js";
    s.async = true; s.defer = true;
    s.onerror = () => reject(new Error("Could not load Facebook. Check your connection or an ad blocker."));
    document.body.appendChild(s);
  });
}

const ADS_SCOPE = "ads_management,ads_read,business_management,pages_show_list,pages_read_engagement";

/* Rejects after a while so a stuck Facebook or network call shows a message
   instead of leaving a button saying it is working forever. */
function withTimeout(promise, ms, message) {
  return new Promise((resolve, reject) => {
    const t = setTimeout(() => reject(new Error(message)), ms);
    Promise.resolve(promise).then(
      (v) => { clearTimeout(t); resolve(v); },
      (e) => { clearTimeout(t); reject(e); }
    );
  });
}

/* Builds the Ads tab in place. Every step looks the container up again after it
   waits, so a second render never wires buttons that are no longer on screen. */
async function renderAds() {
  const host0 = $("adsBody");
  if (!host0) return;
  const msg = (text) => {
    const el = document.createElement("div");
    el.style.cssText = "margin:10px 0;font-size:13px;color:#b91c1c";
    el.textContent = text;
    return el;
  };
  const say = (text) => { const m = $("adsMsg"); if (m) m.replaceChildren(msg(text)); };
  try {
    const st = await metaApi("status");
    let host = $("adsBody");
    if (!host) return;
    if (!st.ok) { host.innerHTML = `<div style="color:#b91c1c">${esc(st.error || "Meta did not answer.")}</div>`; return; }

    /* Step 1: the Meta app details, once per workspace. */
    if (!st.hasApp) {
      host.innerHTML = `
        <h3 style="margin:0 0 6px">Connect Meta Ads</h3>
        <p class="mini" style="margin:0 0 14px;max-width:640px">Step 1 of 2. Create a Meta app in your developers account, then paste its App ID and App Secret here. They stay on the server and are never shown again.</p>
        <div class="field" style="max-width:520px"><label for="adsAppId">App ID</label><input class="input" id="adsAppId" placeholder="1234567890" autocomplete="off"></div>
        <div class="field" style="max-width:520px"><label for="adsAppSecret">App Secret</label><input class="input" id="adsAppSecret" type="password" placeholder="32 characters" autocomplete="off"></div>
        <div class="field" style="max-width:520px"><label for="adsCfgId">Login configuration ID (optional)</label><input class="input" id="adsCfgId" placeholder="Paste it if you created one, otherwise leave blank" autocomplete="off"></div>
        <div id="adsMsg"></div>
        <button class="btn btn-primary" id="adsSaveApp" type="button">Save app details</button>`;
      const b = $("adsSaveApp");
      if (b) b.addEventListener("click", async () => {
        b.disabled = true; b.textContent = "Saving";
        const r = await metaApi("save_app", { appId: $("adsAppId").value, appSecret: $("adsAppSecret").value, loginConfigId: $("adsCfgId") ? $("adsCfgId").value : "" });
        if (!r.ok) { say(r.error); b.disabled = false; b.textContent = "Save app details"; return; }
        await renderAds();
      });
      return;
    }

    const expiredNote = st.expired ? `<div style="color:#b91c1c;margin:8px 0">The Meta connection expired. Press Connect again to renew it.</div>` : "";

    /* Step 2: the Facebook login. */
    if (!st.connected || st.expired) {
      host.innerHTML = `
        <h3 style="margin:0 0 6px">Connect your Facebook account</h3>
        <p class="mini" style="margin:0 0 14px;max-width:640px">Step 2 of 2. Sign in with the Facebook account that administers the page and the ad account, and allow ads access.</p>
        ${expiredNote}
        <div id="adsMsg"></div>
        <button class="btn btn-primary" id="adsConnect" type="button">Connect Facebook</button>
        <button class="btn btn-ghost" id="adsRedirect" type="button" style="margin-left:8px">Sign in this tab instead</button>
        <button class="btn btn-ghost" id="adsEditApp" type="button" style="margin-left:8px">Change app details</button>
        <p class="mini" style="margin:12px 0 0;max-width:640px">If no Facebook window opens, press Sign in this tab instead. Facebook asks you on the page, then comes straight back here.</p>`;
      loadFbSdk(st.appId, st.graphVersion).catch(() => {});
      const edit = $("adsEditApp");
      if (edit) edit.addEventListener("click", async () => {
        const h = $("adsBody"); if (!h) return;
        h.innerHTML = `
          <h3 style="margin:0 0 6px">Meta app details</h3>
          <p class="mini" style="margin:0 0 12px">Saved app ID: ${esc(st.appId)}. Paste new values to replace them.</p>
          <div class="field" style="max-width:520px"><label for="adsAppId">App ID</label><input class="input" id="adsAppId" placeholder="1234567890" autocomplete="off"></div>
          <div class="field" style="max-width:520px"><label for="adsAppSecret">App Secret</label><input class="input" id="adsAppSecret" type="password" placeholder="32 characters" autocomplete="off"></div>
          <div class="field" style="max-width:520px"><label for="adsCfgId">Login configuration ID (optional)</label><input class="input" id="adsCfgId" value="${esc(st.loginConfigId || "")}" placeholder="Paste it if you created one, otherwise leave blank" autocomplete="off"></div>
          <div id="adsMsg"></div>
          <button class="btn btn-primary" id="adsSaveApp" type="button">Save app details</button>`;
        const sb = $("adsSaveApp");
        if (!sb) return;
        sb.addEventListener("click", async () => {
          sb.disabled = true; sb.textContent = "Saving";
          const r = await metaApi("save_app", { appId: $("adsAppId").value, appSecret: $("adsAppSecret").value, loginConfigId: $("adsCfgId") ? $("adsCfgId").value : "" });
          if (!r.ok) { say(r.error); sb.disabled = false; sb.textContent = "Save app details"; return; }
          await renderAds();
        });
      });
      const rbtn = $("adsRedirect");
      if (rbtn) rbtn.addEventListener("click", () => {
        const p = { client_id: st.appId, response_type: "token", redirect_uri: location.origin + "/meta-callback.html" };
        if (st.loginConfigId) p.config_id = st.loginConfigId; else p.scope = ADS_SCOPE;
        location.href = "https://www.facebook.com/" + (st.graphVersion || "v23.0") + "/dialog/oauth?" + new URLSearchParams(p).toString();
      });
      const cbtn = $("adsConnect");
      if (cbtn) cbtn.addEventListener("click", async () => {
        const reset = () => { cbtn.disabled = false; cbtn.textContent = "Connect Facebook"; };
        cbtn.disabled = true; cbtn.textContent = "Opening Facebook";
        let FB;
        try { FB = await withTimeout(loadFbSdk(st.appId, st.graphVersion), 15000, "Facebook took too long to load. Turn off any ad blocker for this site, reload, and try again."); }
        catch (e) { say(String((e && e.message) || e)); reset(); return; }
        const opts = st.loginConfigId
          ? { config_id: st.loginConfigId, response_type: "token", override_default_response_type: true }
          : { scope: ADS_SCOPE, return_scopes: true };
        let answered = false;
        const watchdog = setTimeout(() => {
          if (answered) return;
          say("No answer from Facebook. A popup window was probably blocked: allow popups for this site, then press Connect Facebook again.");
          reset();
        }, 30000);
        FB.login(async (resp) => {
          answered = true; clearTimeout(watchdog);
          if (!resp || !resp.authResponse || !resp.authResponse.accessToken) {
            say("Facebook did not finish the sign in. Press Connect again and press Continue on the Facebook prompt.");
            reset();
            return;
          }
          cbtn.textContent = "Saving";
          const r = await metaApi("save_token", { fbToken: resp.authResponse.accessToken, fbUserId: resp.authResponse.userID, expiresIn: resp.authResponse.expiresIn, scopes: ADS_SCOPE });
          if (!r.ok) { say(r.error); reset(); return; }
          await renderAds();
        }, opts);
      });
      return;
    }

    /* Step 3: pick the ad account and the page. */
    if (!st.account) {
      host.innerHTML = `<h3 style="margin:0 0 6px">Pick the ad account</h3><p class="mini" style="margin:0 0 12px">Signed in to Facebook as ${esc(st.fbUser || "your account")}.</p><div id="adsMsg"><div class="mini">Loading ad accounts.</div></div>`;
      const acc = await metaApi("accounts");
      host = $("adsBody"); if (!host) return;
      if (!acc.ok) { host.innerHTML = `<div style="color:#b91c1c">${esc(acc.error || "Meta did not answer.")}</div>`; return; }
      const optAcc = (acc.adAccounts || []).map((a) => `<option value="${esc(a.id)}">${esc(a.name)} (${esc(a.id)})</option>`).join("");
      const pgLabel = (p) => `${esc(p.name)} (${esc(p.id)}) · ${p.followers || 0} followers${p.username ? " · fb.com/" + esc(p.username) : ""}`;
      const optPg = (acc.pages || []).map((p) => `<option value="${esc(p.id)}">${pgLabel(p)}</option>`).join("");
      const bestPg = (acc.pages || []).find((p) => p.username === "agielefinance") || (acc.pages || []).find((p) => /^agiele finance$/i.test(p.name || "") && (p.followers || 0) > 0) || null;
      host.innerHTML = `
        <h3 style="margin:0 0 6px">Pick the ad account</h3>
        <p class="mini" style="margin:0 0 12px">Signed in to Facebook as ${esc(st.fbUser || "your account")}.</p>
        <div class="field" style="max-width:520px"><label for="adsAcc">Ad account</label><select class="input" id="adsAcc">${optAcc || `<option value="">No ad accounts found</option>`}</select></div>
        <div class="field" style="max-width:520px"><label for="adsPg">Facebook page</label><select class="input" id="adsPg">${optPg || `<option value="">No pages found</option>`}</select></div>
        ${bestPg ? `<p class="mini" style="margin:0 0 10px">Preselected the page at fb.com/agielefinance. Check the followers count matches your live page.</p>` : `<p class="mini" style="margin:0 0 10px">Names can repeat. Pick the row whose followers count and fb.com link match the page you actually post from.</p>`}
        <div id="adsMsg"></div>
        <button class="btn btn-primary" id="adsPick" type="button">Save and open ads</button>`;
      const selEl = $("adsPg");
      if (selEl && bestPg) selEl.value = bestPg.id;
      const pick = $("adsPick");
      if (pick) pick.addEventListener("click", async () => {
        const aId = $("adsAcc") ? $("adsAcc").value : "";
        if (!aId) { say("No ad account available. Check that your Facebook user can see the ad account in Business Manager."); return; }
        const a = (acc.adAccounts || []).find((x) => x.id === aId) || {};
        const pId = $("adsPg") ? $("adsPg").value : "";
        const pg = (acc.pages || []).find((x) => x.id === pId) || {};
        const r = await metaApi("select", { adAccountId: aId, adAccountName: a.name || "", pageId: pId, pageName: pg.name || "" });
        if (!r.ok) { say(r.error); return; }
        await renderAds();
      });
      return;
    }

    /* Connected: account header, campaigns, sync. */
    host.innerHTML = `<div class="mini">Loading campaigns.</div>`;
    const camp = await metaApi("campaigns");
    host = $("adsBody"); if (!host) return;
    const cur = st.account.name || st.account.id;
    const exp = st.expiresAt ? new Date(st.expiresAt).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" }) : "";
    const rows = (camp.ok ? camp.campaigns : []).map((c) => {
      const live = c.effective === "ACTIVE";
      return `<tr>
        <td><strong>${esc(c.name)}</strong><div class="mini">${esc(c.objective || "")}</div></td>
        <td><span class="pill ${live ? "green" : "amber"}">${esc(c.effective || c.status)}</span></td>
        <td>${c.budget ? "$" + Number(c.budget).toFixed(2) : "-"}</td>
        <td>$${Number(c.spend || 0).toFixed(2)}</td>
        <td>${n0(c.impressions || 0)}</td>
        <td>${n0(c.clicks || 0)}</td>
        <td>${n0(c.leads || 0)}</td>
        <td style="white-space:nowrap"><button class="btn btn-ghost" type="button" data-adsview="${esc(c.id)}" style="padding:4px 10px;margin-right:6px">View</button><button class="btn btn-ghost" type="button" data-adstoggle="${esc(c.id)}" data-next="${live ? "PAUSED" : "ACTIVE"}" style="padding:4px 10px">${live ? "Pause" : "Turn on"}</button></td>
      </tr>`;
    }).join("");
    host.innerHTML = `
      <div style="display:flex;justify-content:space-between;gap:16px;flex-wrap:wrap;align-items:flex-start">
        <div>
          <h3 style="margin:0 0 4px">Meta Ads</h3>
          <div class="mini">Ad account ${esc(cur)}${st.page ? " · Page " + esc(st.page.name || st.page.id) : ""}${exp ? " · Access good to " + esc(exp) : ""}</div>
        </div>
        <div style="display:flex;gap:8px;flex-wrap:wrap">
          <button class="btn btn-primary" id="adsNew" type="button">Create campaign</button>
          <button class="btn btn-ghost" id="adsPrev" type="button">Preview the 4 ads</button>
          <button class="btn btn-ghost" id="adsSync" type="button">Sync last 7 days</button>
          <button class="btn btn-ghost" id="adsSwap" type="button">Change account</button>
          <button class="btn btn-ghost" id="adsOut" type="button">Disconnect</button>
        </div>
      </div>
      ${st.lastSyncAt ? `<div class="mini" style="margin-top:6px">Last sync ${esc(new Date(st.lastSyncAt).toLocaleString("en-US", { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" }))}</div>` : ""}
      <div id="adsMsg"></div>
      <div id="adsNewBox"></div>
      <div id="adsPreview"></div>
      ${camp.ok ? (rows
        ? `<div class="table-wrap" style="margin-top:14px"><table class="table"><thead><tr><th>Campaign</th><th>Status</th><th>Daily budget</th><th>Spend, 30 days</th><th>Impressions</th><th>Clicks</th><th>Leads</th><th></th></tr></thead><tbody>${rows}</tbody></table></div>`
        : `<div class="mini" style="margin-top:14px">No campaigns on this ad account yet.</div>`)
        : `<div style="color:#b91c1c;margin-top:10px">${esc(camp.error || "Meta did not answer.")}</div>`}
      <div id="adsDetail"></div>`;

    const fmtDay = (s) => { if (!s) return ""; const d = new Date(s); return isNaN(d.getTime()) ? "" : d.toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" }); };
    host.querySelectorAll("[data-adsview]").forEach((btn) => btn.addEventListener("click", async () => {
      const box = $("adsDetail");
      if (!box) return;
      box.innerHTML = `<div class="mini" style="margin-top:14px">Loading the campaign.</div>`;
      const d = await metaApi("campaign_detail", { campaignId: btn.dataset.adsview });
      const b2 = $("adsDetail");
      if (!b2) return;
      if (!d.ok) { b2.innerHTML = `<div style="color:#b91c1c;margin-top:12px">${esc(d.error || "Meta did not answer.")}</div>`; return; }
      const c = d.campaign || {};
      const actId = st.account ? String(st.account.id).replace(/^act_/, "") : "";
      const mgr = actId ? `https://adsmanager.facebook.com/adsmanager/manage/campaigns?act=${esc(actId)}&selected_campaign_ids=${esc(c.id)}` : "";
      const setCards = (d.adSets || []).map((s) => `<div style="border:1px solid #dbe3ef;border-radius:10px;padding:12px;margin-bottom:8px">
          <div style="display:flex;justify-content:space-between;gap:10px;flex-wrap:wrap">
            <strong>${esc(s.name)}</strong>
            <span class="pill ${s.effective === "ACTIVE" ? "green" : "amber"}">${esc(s.effective || s.status)}</span>
          </div>
          <div class="mini" style="margin-top:4px">${s.budget ? "$" + Number(s.budget).toFixed(2) + " a day" : "no daily budget"}${s.start ? " · starts " + esc(fmtDay(s.start)) : ""}${s.end ? " · ends " + esc(fmtDay(s.end)) : s.start ? " · no end date" : ""}</div>
          <div class="mini">${(s.countries || []).join(", ") || "no country"}${s.ageMin ? " · ages " + esc(s.ageMin) + " to " + esc(s.ageMax) : ""}${s.goal ? " · " + esc(s.goal) : ""}${s.destination ? " · " + esc(s.destination) : ""}</div>
        </div>`).join("");
      const adCards = (d.ads || []).map((x) => `<div style="display:flex;gap:12px;border:1px solid #dbe3ef;border-radius:10px;padding:12px;margin-bottom:8px">
          ${x.image ? `<img src="${esc(x.image)}" alt="" style="width:96px;height:120px;object-fit:cover;border-radius:8px;flex:0 0 auto">` : ""}
          <div style="min-width:0">
            <div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap"><strong>${esc(x.headline || x.name)}</strong><span class="pill ${x.effective === "ACTIVE" ? "green" : "amber"}">${esc(x.effective || x.status)}</span></div>
            <div class="mini" style="margin-top:4px">${esc(x.message || "")}</div>
            <div class="mini" style="margin-top:4px">${x.link ? `<a href="${esc(x.link)}" target="_blank" rel="noopener">${esc(x.link.replace(/^https?:\/\//, ""))}</a>` : "no link"}</div>
          </div>
        </div>`).join("");
      b2.innerHTML = `<div style="border:1px solid #dbe3ef;border-radius:12px;padding:18px;margin-top:16px;background:#f8fafc">
        <div style="display:flex;justify-content:space-between;gap:12px;flex-wrap:wrap;align-items:flex-start">
          <div>
            <h4 style="margin:0 0 4px">${esc(c.name || "")}</h4>
            <div class="mini">${esc(c.objective || "")} · ${esc(c.effective || c.status || "")}${c.created ? " · created " + esc(fmtDay(c.created)) : ""}</div>
          </div>
          ${mgr ? `<a class="btn btn-ghost" href="${mgr}" target="_blank" rel="noopener">Open in Ads Manager</a>` : ""}
        </div>
        <div class="mini" style="margin:14px 0 6px"><strong>Ad sets (${(d.adSets || []).length})</strong></div>
        ${setCards || `<div class="mini">No ad sets yet.</div>`}
        <div class="mini" style="margin:14px 0 6px"><strong>Ads (${(d.ads || []).length})</strong></div>
        ${adCards || `<div class="mini">No ads yet.</div>`}
      </div>`;
    }));
    host.querySelectorAll("[data-adstoggle]").forEach((btn) => btn.addEventListener("click", async () => {
      btn.disabled = true;
      const r = await metaApi("set_status", { campaignId: btn.dataset.adstoggle, status: btn.dataset.next });
      if (!r.ok) { say(r.error); btn.disabled = false; return; }
      await renderAds();
    }));
    const prevBtn = $("adsPrev");
    if (prevBtn) prevBtn.addEventListener("click", async () => {
      const box = $("adsPreview");
      if (!box) return;
      if (box.dataset.open === "1") { box.innerHTML = ""; box.dataset.open = "0"; return; }
      box.innerHTML = `<div class="mini" style="margin-top:14px">Loading the four creatives.</div>`;
      const d = await metaApi("assets", {});
      const b = $("adsPreview");
      if (!b) return;
      if (!d.ok) { b.innerHTML = `<div style="color:#b91c1c;margin-top:12px">${esc(d.error || "Could not load the creatives.")}</div>`; return; }
      box.dataset.open = "1";
      const cards = (d.assets || []).map((x) => `<div style="background:#fff;border:1px solid #dbe3ef;border-radius:12px;padding:14px;max-width:420px">
          <div style="display:flex;gap:10px;align-items:center;margin-bottom:8px">
            <div style="width:36px;height:36px;border-radius:50%;background:#16294A;color:#E0A44A;display:flex;align-items:center;justify-content:center;font-weight:700;font-size:14px">A</div>
            <div><div style="font-weight:600;font-size:13px">${esc(d.pageName || "Agiele Finance")}</div><div class="mini">Sponsored</div></div>
          </div>
          <div style="font-size:13px;line-height:1.45;white-space:pre-wrap">${esc(x.primary)}</div>
          <a href="${esc(x.link)}" target="_blank" rel="noopener"><img src="${x.image}" alt="" style="width:100%;border-radius:8px;margin-top:10px;display:block"></a>
          <div style="display:flex;justify-content:space-between;align-items:center;gap:10px;background:#f1f5f9;padding:10px 12px;border-radius:8px;margin-top:10px">
            <div style="min-width:0"><div class="mini" style="text-transform:uppercase">${esc((x.link || "").replace(/^https?:\/\//, "").split("/")[0])}</div><div style="font-weight:600;font-size:13px">${esc(x.headline)}</div></div>
            <a href="${esc(x.link)}" target="_blank" rel="noopener" style="border:1px solid #cbd5e1;border-radius:6px;padding:5px 10px;font-size:12px;font-weight:600;white-space:nowrap;text-decoration:none;color:inherit">Sign up</a>
          </div>
          <div class="mini" style="margin-top:8px">Button and image open <a href="${esc(x.link)}" target="_blank" rel="noopener">${esc(x.link)}</a></div>
        </div>`).join("");
      b.innerHTML = `<div style="margin-top:16px">
        <div class="mini" style="margin-bottom:8px">How the four ads look in the Facebook feed. One image, one headline, a Sign up button, and the click goes to your booking page (cal.com, which sends the Google Meet invite).</div>
        <div style="display:flex;gap:14px;flex-wrap:wrap">${cards}</div>
      </div>`;
    });
    const newBtn = $("adsNew");
    if (newBtn) newBtn.addEventListener("click", () => {
      const box = $("adsNewBox");
      if (!box) return;
      box.innerHTML = `<div style="border:1px solid #dbe3ef;border-radius:12px;padding:18px;margin-top:16px;background:#f8fafc">
        <h4 style="margin:0 0 6px">Create the US campaign, paused</h4>
        <div class="mini" style="margin:0 0 10px">One campaign, two ad sets, four creatives. It uses the page instant form with the Calendly handoff when Meta allows it, otherwise the ads click through to the site. Everything is created paused. Nothing can spend until you press Turn on.</div>
        <div class="mini" style="margin:0 0 4px">Ad set 1: United States, $10 a day, Dec 27 to Dec 31</div>
        <div class="mini" style="margin:0 0 4px">Ad set 2: United States, $20 a day, from Jan 2</div>
        <div class="mini" style="margin:0 0 4px">Creatives: year-end checklist, Jan 15 estimated tax, S-Corp election, 2027 pricing</div>
        <div class="mini" style="margin:0 0 12px">Form: name, email, phone, company, then the booking link</div>
        <button class="btn btn-primary" id="adsGo" type="button">Create it paused</button>
        <button class="btn btn-ghost" id="adsCancel" type="button" style="margin-left:8px">Cancel</button>
      </div>`;
      const cancel = $("adsCancel");
      if (cancel) cancel.addEventListener("click", () => { box.innerHTML = ""; });
      const go = $("adsGo");
      if (go) go.addEventListener("click", async () => {
        go.disabled = true; go.textContent = "Creating";
        const r = await metaApi("launch");
        if (!r.ok) { box.innerHTML = `<div style="color:#b91c1c;margin-top:12px">${esc(r.error || "Meta did not answer.")}</div>` + box.innerHTML; return; }
        await renderAds();
      });
    });
    const syncBtn = $("adsSync");
    if (syncBtn) syncBtn.addEventListener("click", async () => {
      syncBtn.disabled = true; syncBtn.textContent = "Syncing";
      const r = await metaApi("sync");
      if (!r.ok) { say(r.error); syncBtn.disabled = false; syncBtn.textContent = "Sync last 7 days"; return; }
      await renderAds();
    });
    const swapBtn = $("adsSwap");
    if (swapBtn) swapBtn.addEventListener("click", async () => { await metaApi("select", { clear: true }); await renderAds(); });
    const outBtn = $("adsOut");
    if (outBtn) outBtn.addEventListener("click", async () => { await metaApi("disconnect"); await renderAds(); });
  } catch (e) {
    const h = $("adsBody");
    if (h) h.innerHTML = `<div style="color:#b91c1c">Ads could not load: ${esc(String((e && e.message) || e))}</div>`;
  }
}

/* ---------------- onboarding guide ---------------- */
/* Step by step instructions for a new hire, with a picture of the finished
   result beside each one. The picker keeps one topic on screen at a time. */
const ONBOARD_GUIDE = [
  {
    key: "email",
    label: "Log in to your work email and Agiele Business O/S",
    steps: [
      "Open your personal email. The onboarding mail with the signed agreement is waiting there.",
      "Open the mail and click the invite link to join Agiele Business OS.",
      "Create your password, at least 8 characters. Do not reuse a personal one.",
      "You are in. From now on sign in with your work email address and that password.",
      "Now you have your work email address and the Business OS workspace to work in.",
    ],
    preview: `<div style="border:1px solid #e2e8f0;border-radius:12px;padding:16px;background:#fff;max-width:300px">
        <div style="font-weight:640;margin-bottom:10px">Sign in</div>
        <div style="border:1px solid #dbe3ef;border-radius:8px;padding:8px 10px;margin-bottom:8px;font-size:13px">firstname@agiele.com</div>
        <div style="border:1px solid #dbe3ef;border-radius:8px;padding:8px 10px;font-size:13px;color:#94a3b8">your new password</div>
        <div style="margin-top:10px;background:#16294A;color:#fff;border-radius:8px;padding:8px;text-align:center;font-size:13px">Next</div>
        <div class="mini" style="margin-top:10px">Work mail only. Never forward it to a personal address.</div>
      </div>`,
  },
  {
    key: "phone",
    label: "Add your work mail to your phone",
    steps: [
      "iPhone: Settings, then Mail, then Accounts, then Add Account, then Google.",
      "Android: open the Gmail app, tap your photo, then Add another account, then Google.",
      "Sign in with the work address and the new password you set.",
      "Allow mail and calendar when it asks. Leave contacts off unless the team asked for it.",
      "Send a mail from the phone to confirm the account is the work one.",
    ],
    preview: `<div style="border:1px solid #e2e8f0;border-radius:18px;padding:14px;background:#fff;max-width:220px">
        <div style="height:150px;border-radius:10px;background:#f2f6fc;padding:12px;font-size:12px;line-height:1.9">
          <div>Settings</div>
          <div style="opacity:.55">Mail</div>
          <div style="opacity:.55">Accounts</div>
          <div style="font-weight:600">Add account</div>
          <div style="font-weight:600">Google</div>
        </div>
        <div class="mini" style="margin-top:10px">Look for your work address under Accounts when you are done.</div>
      </div>`,
  },
  {
    key: "signature",
    label: "Set up your email signature",
    steps: [
      "Open the Email signature tab at the top of Onboarding. Fill your details and click Save my details.",
      "Click Copy signature. The card is copied as formatted text.",
      "Open Gmail and sign in with your own account.",
      "Click the gear at the top right, then See all settings.",
      "Open the Accounts and Import tab.",
      "Under Send mail as, click Add another email address.",
      "Name: your full name. Email: your work address. Untick Treat as an alias. Click Next.",
      "SMTP server smtp.hostinger.com, port 465, Secured connection using SSL.",
      "Username your work address, password your work password. Click Add account.",
      "Gmail mails a code to your work inbox. Open mail.hostinger.com, copy the code, paste it in Gmail and click Verify. Hostinger webmail is for reference only.",
      "Back in Send mail as, click edit info beside the work address.",
      "Paste the card into the Signature box, then click Save Changes.",
      "Write a mail to yourself, pick your work address in the From line and check the card sits at the bottom.",
    ],
    preview: `<div><img src="https://runbusinessos.vercel.app/assets/sig/gmail-signature-setup.png" alt="Gmail Accounts and Import, Send mail as with the work address, and the signature card in the Signature box" style="display:block;width:100%;max-width:520px;border:1px solid #e2e8f0;border-radius:10px" /><div class="mini" style="margin-top:8px">The finished view in Gmail: Send mail as shows your work address, and the card sits in its Signature box.</div></div>`,
  },
  {
    key: "headshot",
    label: "Send your headshot",
    steps: [
      "Stand against a plain wall with nothing behind you, in a light that reaches your face from the front.",
      "Head and shoulders in the frame, face in the top half, looking straight at the camera.",
      "No sunglasses, no hat, no heavy filters or edits.",
      "Crop to a square, about 1000 by 1000 pixels, save as JPG or PNG named firstname-headshot.",
      "Send the file to clientsuccess@agiele.com. It goes on your profile and your mail account.",
    ],
    preview: `<div style="display:flex;gap:14px;flex-wrap:wrap;align-items:flex-start">
        <div style="width:150px;height:150px;border-radius:12px;border:1px solid #e2e8f0;background:#eef2f7;position:relative;overflow:hidden">
          <div style="position:absolute;left:50%;top:30px;width:54px;height:54px;border-radius:50%;background:#c7d2e4;transform:translateX(-50%)"></div>
          <div style="position:absolute;left:50%;top:92px;width:104px;height:72px;border-radius:52px 52px 0 0;background:#c7d2e4;transform:translateX(-50%)"></div>
        </div>
        <div class="mini" style="max-width:190px">Plain wall. Head and shoulders. Face in the top half. Square, sharp, no filters.</div>
      </div>`,
  },
  {
    key: "payment",
    label: "Send your payment details",
    steps: [
      "For payroll we need the name on your bank account, your mailing address, the bank name, the routing or transit number and the account number.",
      "Add a photo of a void cheque or a bank letter showing the same details.",
      "Mail it to clientsuccess@agiele.com with the subject Payment details and your full name.",
      "Never post these details in a group chat or in the app. Mail only.",
      "Check the first pay slip against these numbers once payroll starts.",
    ],
    preview: `<div style="border:1px solid #e2e8f0;border-radius:12px;padding:16px;background:#fff;max-width:320px;font-size:13px">
        <div style="font-weight:640;margin-bottom:10px">Payment details</div>
        ${["Legal name", "Mailing address", "Bank name", "Routing or transit number", "Account number"].map((f) => `<div style="margin-bottom:8px"><div class="mini">${f}</div><div style="border:1px solid #dbe3ef;border-radius:8px;padding:6px 10px;color:#94a3b8">required</div></div>`).join("")}
        <div class="mini">Plus one photo of a void cheque.</div>
      </div>`,
  },
  {
    key: "firstmail",
    label: "Send your setup email with everything",
    steps: [
      "Open Gmail and click Compose.",
      "Pick your work address in the From line at the top of the message.",
      "To clientsuccess@agiele.com. Subject: Set up done, your full name.",
      "Write a short line: your role, your start date and your Calendly link.",
      "Attach the signed contractor form as a PDF, and your payroll details together with the void cheque photo.",
      "Check the signature card sits at the bottom of the mail.",
      "Click Send. Then open Sent and confirm the From line shows your work address and the card is in the mail.",
      "If Gmail asks for the sender again, finish the Verify step in the email signature guide first.",
      "One email only. Do not send the form, the payroll details or the signature card in separate mails.",
    ],
    preview: `<div><img src="https://runbusinessos.vercel.app/assets/sig/gmail-compose-sent.png" alt="Gmail compose window sent from the work address with the signature card at the bottom" style="display:block;width:100%;max-width:520px;border:1px solid #e2e8f0;border-radius:10px" /><div class="mini" style="margin-top:8px">After you click Send: From your work address, the card at the bottom, Message sent.</div></div>`,
  },
  {
    key: "calendly",
    label: "Set up Calendly",
    steps: [
      "Open calendly.com and sign up or sign in with your work email address.",
      "Answer the setup questions. Time zone: the city you actually work from, not the head office.",
      "Connect your Google Calendar when it asks, so meetings already on your calendar block the slot.",
      "Create one event type named Intro call, 30 minutes, location Google Meet.",
      "Set your weekly hours, minimum notice 4 hours, date range 30 days, and the questions you want answered before the call.",
      "Copy your booking link and keep it for your setup email at the end. It also goes on your signature and the site.",
      "Book a slot with yourself to check the confirmation mail and the Meet link arrive.",
    ],
    preview: `<div style="border:1px solid #e2e8f0;border-radius:12px;padding:16px;background:#fff;max-width:320px;font-size:13px">
        <div style="font-weight:640;margin-bottom:4px">Intro call</div>
        <div class="mini" style="margin-bottom:10px">30 min, Google Meet</div>
        <div style="border:1px solid #dbe3ef;border-radius:8px;padding:8px 10px;margin-bottom:6px">Mon to Fri, 9:00 to 5:00</div>
        <div style="border:1px solid #dbe3ef;border-radius:8px;padding:8px 10px;margin-bottom:6px">Google Calendar connected</div>
        <div style="border:1px solid #dbe3ef;border-radius:8px;padding:8px 10px">calendly.com/your-name</div>
      </div>`,
  },
  {
    key: "meet",
    label: "Set up Google Meet for video calls",
    steps: [
      "Open meet.google.com and sign in with your work email address.",
      "Allow the browser to use your camera and microphone when it asks.",
      "Start an instant meeting, check your camera and microphone, then try Share screen.",
      "Open the settings cog in the call and turn on background blur if your room is busy.",
      "Install the Google Meet app on your phone if you take calls away from the desk.",
      "Paste the Meet link into your Calendly event type so every booking has a video room.",
    ],
    preview: `<div style="border:1px solid #e2e8f0;border-radius:12px;padding:16px;background:#0f1b2e;max-width:320px;font-size:13px;color:#fff">
        <div style="font-weight:640;margin-bottom:10px">meet.google.com</div>
        <div style="display:flex;gap:6px;margin-bottom:10px">
          <div style="flex:1;height:70px;border-radius:8px;background:#1d2f4d"></div>
          <div style="flex:1;height:70px;border-radius:8px;background:#1d2f4d"></div>
        </div>
        <div class="mini" style="color:#c7d4e8">Camera and microphone allowed. Share screen tested.</div>
      </div>`,
  },
  {
    key: "fathom",
    label: "Set up Fathom for call notes",
    steps: [
      "Open fathom.video and sign in with your work email address.",
      "Connect the same Google account you use for Google Meet and Google Calendar.",
      "Install the Fathom desktop app or the browser extension, so it can see your calendar and join your calls.",
      "In settings, turn automatic recording on for meetings with people outside Agiele only.",
      "Record one short test call and read the summary, the action points and the transcript.",
      "Say at the start of a client call that notes are recorded. If the client objects, stop the recording.",
      "Send the summary to the client after the call, with the action points in your own words.",
    ],
    preview: `<div style="border:1px solid #e2e8f0;border-radius:12px;padding:16px;background:#fff;max-width:320px;font-size:13px">
        <div style="font-weight:640;margin-bottom:10px">Call summary</div>
        <div class="mini" style="margin-bottom:6px">Recorded with Fathom</div>
        <div style="border:1px solid #dbe3ef;border-radius:8px;padding:8px 10px;margin-bottom:6px">Summary and key points</div>
        <div style="border:1px solid #dbe3ef;border-radius:8px;padding:8px 10px;margin-bottom:6px">Action items with owners</div>
        <div style="border:1px solid #dbe3ef;border-radius:8px;padding:8px 10px">Full transcript</div>
      </div>`,
  },
  {
    key: "signal",
    label: "Install Signal for internal chat",
    steps: [
      "Install Signal from signal.org or your phone app store. The team does not use any other chat app.",
      "Register with your own phone number, then set a username in settings so clients never see the number.",
      "Ask your Manager for the Agiele work group invite link and join the group.",
      "Turn on the group notifications you want, and check the group name is the Agiele one before you post.",
      "Keep client details and money matters out of chat. Mail clientsuccess@agiele.com instead.",
    ],
    preview: `<div style="border:1px solid #e2e8f0;border-radius:12px;padding:16px;background:#fff;max-width:320px;font-size:13px">
        <div style="font-weight:640;margin-bottom:10px">Agiele work group</div>
        <div style="border:1px solid #dbe3ef;border-radius:8px;padding:8px 10px;margin-bottom:6px;background:#f8fafc">Call moved to 3:00</div>
        <div style="border:1px solid #dbe3ef;border-radius:8px;padding:8px 10px;background:#eef6ff;margin-left:22px">Noted, I will be there</div>
      </div>`,
  },
  {
    key: "juno",
    label: "Set up GetJuno",
    steps: [
      "Open app.getjuno.com in a browser and sign in with your work email address.",
      "Check the workspace name shows Agiele. If it does not, ask your Manager for the invite and sign in again.",
      "On your phone, open app.getjuno.com and choose Add to Home Screen so the app sits with the rest.",
      "Turn on notifications, so scheduled work and replies reach you.",
      "Ask it one real question from your own work, such as summarising a client mail, and read the answer before you send anything.",
      "Never paste client bank details, SIN numbers or passwords into a chat.",
    ],
    preview: `<div style="border:1px solid #e2e8f0;border-radius:12px;padding:16px;background:#fff;max-width:320px;font-size:13px">
        <div style="font-weight:640;margin-bottom:10px">Workspace</div>
        <div style="border:1px solid #dbe3ef;border-radius:8px;padding:8px 10px;margin-bottom:6px">Agiele Finance, member</div>
        <div class="mini">Signed in as your work address</div>
      </div>`,
  },
  {
    key: "payroll",
    label: "Fill in your payroll details",
    steps: [
      "Account type: employee if you are on payroll, contractor if you invoice the company.",
      "Legal first name and last name, exactly as printed on your SIN or passport.",
      "SIN number, 9 digits. If you work from the United States, use your SSN or ITIN instead.",
      "Date of birth, day, month and year.",
      "Full home address: unit, street, city, province or state, postal or ZIP code.",
      "Phone number and the personal email where pay notices should reach you.",
      "Bank details: bank name and account number, plus a transit and institution number for a Canadian bank, a 9 digit routing number for a bank in the United States, or the account name, bank code and SWIFT code for a bank in the Philippines. Add a photo of a void cheque, a bank letter or a bank statement.",
      "Keep it all ready in one file or note with the void cheque photo. It goes in your setup email at the end. Never post it in chat.",
      "Check your first pay slip against these numbers and tell payroll straight away if something is wrong.",
    ],
    preview: `<div style="border:1px solid #e2e8f0;border-radius:12px;padding:16px;background:#fff;max-width:320px;font-size:13px">
        <div style="font-weight:640;margin-bottom:10px">Payroll details</div>
        ${["Account type", "Legal name", "SIN", "Date of birth", "Home address", "Bank account"].map((f) => `<div style="margin-bottom:8px"><div class="mini">${f}</div><div style="border:1px solid #dbe3ef;border-radius:8px;padding:6px 10px;color:#94a3b8">your details</div></div>`).join("")}
        <div class="mini">Plus one photo of a void cheque.</div>
      </div>`,
  },
  {
    key: "manager",
    label: "Schedule a meeting with your Manager",
    steps: [
      "Open calendly.com/clientsuccess-agiele/30min and pick a 30 minute slot in your first week.",
      "Use your work email address when you book, so the invite lands on your work calendar.",
      "Write one line on what you want to cover: what is clear, what is confusing, what you need to start.",
      "Add it to your calendar and accept the invite.",
      "Before the call, jot down three things that work well and three that do not.",
      "After the call, send your notes to your Manager directly. Your setup email is the only mail the clientsuccess inbox needs from you.",
    ],
    preview: `<div style="border:1px solid #e2e8f0;border-radius:12px;padding:16px;background:#fff;max-width:320px;font-size:13px">
        <div style="font-weight:640;margin-bottom:4px">First week feedback</div>
        <div class="mini" style="margin-bottom:10px">30 min with your Manager</div>
        <div style="border:1px solid #dbe3ef;border-radius:8px;padding:8px 10px;margin-bottom:6px">What is clear and what is not</div>
        <div style="border:1px solid #dbe3ef;border-radius:8px;padding:8px 10px">What you need to start</div>
      </div>`,
  },
];

/* Step text may run over several lines. A line that starts with a dash becomes a bullet. */
function stepDetailHtml(raw) {
  const lines = String(raw == null ? "" : raw).split(/\r?\n/).map((x) => x.trim()).filter(Boolean);
  let out = "";
  let bullets = [];
  const flush = () => {
    if (!bullets.length) return;
    out += `<ul style="margin:6px 0 0;padding-left:18px;display:grid;gap:5px">${bullets.map((x) => `<li>${linkify(x)}</li>`).join("")}</ul>`;
    bullets = [];
  };
  lines.forEach((ln) => {
    const b = ln.match(/^[-\u2022*]\s+(.*)$/);
    if (b) { bullets.push(b[1]); return; }
    flush();
    out += `<div${out ? ' style="margin-top:6px"' : ""}>${linkify(ln)}</div>`;
  });
  flush();
  return out;
}

/* Which checklist step opens which guide. Titles match the standard steps. */
const ONBOARD_GUIDE_FOR_STEP = [
  { title: "Log in to your work email and Agiele Business O/S", key: "email" },
  { title: "Add your work mail to your phone", key: "phone" },
  { title: "Add the standard email signature", key: "signature" },
  { title: "Send your headshot", key: "headshot" },
  { title: "Send your payment details", key: "payment" },
  { title: "Send your setup email with everything to clientsuccess@agiele.com", key: "firstmail" },
  { title: "Set up Calendly", key: "calendly" },
  { title: "Set up Google Meet for video calls", key: "meet" },
  { title: "Set up Fathom for call notes", key: "fathom" },
  { title: "Install Signal for internal chat", key: "signal" },
  { title: "Set up GetJuno", key: "juno" },
  { title: "Fill in your payroll details", key: "payroll" },
  { title: "Schedule a meeting with your Manager", key: "manager" },
];
const guideForKey = (key) => ONBOARD_GUIDE.find((g) => g.key === key) || null;
const stepGuideKey = (title) => {
  const t = String(title || "").toLowerCase().trim();
  const hit = ONBOARD_GUIDE_FOR_STEP.find((x) => x.title.toLowerCase() === t);
  if (hit) return hit.key;
  /* A step renamed by hand still finds its guide when the words match. */
  const soft = ONBOARD_GUIDE_FOR_STEP.find((x) => t.startsWith(x.title.toLowerCase()) || t.includes(x.title.toLowerCase()));
  return soft ? soft.key : null;
};
/* A step carries its own guide lines and picture once it is saved from the
   template screen. Without them the built in guide for that step is used. */
/* A line typed as "1. Open the page" or "- Open the page" still shows as one numbered step. */
const guideClean = (v) => String(v || "").replace(/^\s*(?:\d+[\.\)\:]|[-*\u2022])\s+/, "").trim();
const guideLinesOf = (t) => (Array.isArray(t && t.guide) ? t.guide.map(guideClean).filter(Boolean) : []);
const MAX_STEP_PICS = 6;
/* A step can show several pictures: built in ones by key, or uploaded ones by URL. */
const stepPicsOf = (t) => {
  if (t && Array.isArray(t.pictures)) return t.pictures.map((x) => String(x || "").trim()).filter((x) => x && x !== "none");
  if (t && typeof t.picture === "string" && t.picture.trim()) {
    const one = t.picture.trim();
    return one === "none" ? [] : [one];
  }
  return null;
};
/* "none" in the picture list means the admin took every picture off this step
   on purpose, so the built in picture must not come back. */
const picsOffOf = (t) => {
  if (!t) return false;
  if (Array.isArray(t.pictures)) {
    const a = t.pictures.map((x) => String(x || "").trim()).filter(Boolean);
    return !!(a.length && a.every((x) => x === "none"));
  }
  return String(t.picture || "").trim() === "none";
};
/* The payroll step carries the real fillable form, so the built in mock picture
   for that step is never shown. Pictures the admin adds still show. */
const picFallback = (gk, t) => {
  const listed = (stepPicsOf(t) || []).filter((k) => !(gk === "payroll" && k === "payroll"));
  if (listed.length) return listed.slice(0, MAX_STEP_PICS);
  if (picsOffOf(t) || !gk || gk === "payroll") return [];
  return [gk];
};
const picHtmlFor = (v) => {
  if (/^https?:\/\//i.test(String(v || ""))) return `<img src="${esc(v)}" alt="How it should look" style="display:block;width:100%;max-width:560px;border:1px solid #e2e8f0;border-radius:10px" />`;
  const g = guideForKey(v);
  return g ? g.preview : "";
};
const guideForStep = (t) => {
  const own = guideLinesOf(t);
  const gk = stepGuideKey(t && t.title);
  const codeG = gk ? guideForKey(gk) : null;
  const hidden = !!(t && (t.guideHidden === true || t.guide_hidden === true));
  const steps = hidden ? [] : (own.length ? own : (codeG ? codeG.steps.slice() : []));
  const keys = picFallback(gk, t);
  const previews = keys.map((k) => picHtmlFor(k)).filter(Boolean);
  return { steps: steps, previews: previews, pictures: keys };
};

/* Web links and mail addresses inside step text become clickable. */
/* ---------------- email signature ---------------- */
/* Each person fills their own details once and their signature card is built
   from them. Copy signature puts the card on the clipboard as formatted HTML
   so it can be pasted straight into the signature box of the work address in
   Gmail. Tables and inline styles only, so Gmail keeps the layout. */
const SIG = {
  role: "Account Executive",
  partner: "Your Trusted Finance Partner",
  region: "Cross-Border Tax",
  services: "ACCOUNTING &nbsp;&middot;&nbsp; BOOKKEEPING &nbsp;&middot;&nbsp; TAXATION",
  site: "finance.agiele.com",
  siteUrl: "https://finance.agiele.com",
  bookUrl: "https://calendly.com/clientsuccess-agiele/30min",
  addr: "3553 Tyco Dr, Riverside, CA 92501",
  motto: "BUILD BOLD. GROW CONFIDENT.",
  referral: "Earn $1,000 per referral",
  referralNote: "Paid on every successful client you send us.",
  notice: "Confidentiality notice: This email and any attachments are confidential and may be privileged. If you received this in error, please notify the sender and delete all copies.",
  assets: "https://runbusinessos.vercel.app/assets/sig/",
};

function sigInitials(name) {
  const parts = String(name || "").trim().split(/\s+/).filter(Boolean);
  if (!parts.length) return "AF";
  const a = parts[0].charAt(0);
  const b = parts.length > 1 ? parts[parts.length - 1].charAt(0) : "";
  return (a + b).toUpperCase();
}

/* The card. Plain tables, inline styles, 600px wide, so Gmail, Outlook and
   Apple Mail all render it the same way. Short on purpose: header, one
   contact strip, one line of brand, the notice. */
function sigCardHtml(p) {
  const F = "font-family:Arial,Helvetica,sans-serif;";
  const name = String(p.full_name || "").trim() || "Your Name";
  const role = String(p.title || "").trim() || SIG.role;
  const mail = String(p.work_email || "").trim();
  const phone = String(p.phone || "").trim();
  const photo = String(p.photo_url || "").trim();
  const book = String(p.booking_url || "").trim() || SIG.bookUrl;
  let li = String(p.linkedin || "").trim();
  if (li && !/^https?:/i.test(li)) li = "https://" + li.replace(/^\/+/, "");
  const av = photo
    ? `<img src="${esc(photo)}" width="80" height="80" alt="${esc(name)}" style="display:block;width:80px;height:80px;border:2px solid #E0A44A;border-radius:14px;object-fit:cover;${F}" />`
    : `<table cellpadding="0" cellspacing="0" border="0" role="presentation" style="border-collapse:collapse;"><tr><td align="center" valign="middle" width="80" height="80" style="width:80px;height:80px;background:#1D3557;border:2px solid #E0A44A;border-radius:14px;color:#FFFFFF;${F}font-size:24px;font-weight:bold;letter-spacing:1px;">${esc(sigInitials(name))}</td></tr></table>`;
  const ic = (file) => `<img src="${esc(SIG.assets + file)}" width="14" height="14" alt="" style="border:0;vertical-align:middle;margin-right:5px;display:inline-block;" />`;
  const cell = (inner, top) => `<td style="padding:${top ? "7px" : "0"} 14px 0 0;vertical-align:middle;white-space:nowrap;${F}font-size:12px;font-weight:bold;color:#16294A;">${inner}</td>`;
  const lnk = `style="color:#16294A;text-decoration:none;${F}font-size:12px;font-weight:bold;"`;
  const row1 = [
    phone ? cell(`${ic("phone.png")}<a href="tel:${esc(phone.replace(/[^0-9+]/g, ""))}" ${lnk}>${esc(phone)}</a>`) : "",
    mail ? cell(`${ic("mail.png")}<a href="mailto:${esc(mail)}" ${lnk}>${esc(mail)}</a>`) : "",
    cell(`${ic("globe.png")}<a href="${esc(SIG.siteUrl)}" ${lnk}>${esc(SIG.site)}</a>`),
  ].join("");
  const row2 = [
    li ? cell(`${ic("linkedin.png")}<a href="${esc(li)}" ${lnk}>LinkedIn</a>`, true) : "",
    cell(`${esc(SIG.addr)}`, true),
  ].join("");
  return `<table cellpadding="0" cellspacing="0" border="0" role="presentation" width="600" style="border-collapse:collapse;width:600px;max-width:600px;background:#FFFFFF;${F}">
  <tr><td style="padding:0;">
    <table cellpadding="0" cellspacing="0" border="0" role="presentation" width="100%" style="border-collapse:collapse;background:#16294A;">
      <tr>
        <td width="102" valign="top" style="width:102px;padding:20px 0 4px 22px;">${av}</td>
        <td valign="top" style="padding:20px 8px 4px 12px;">
          <div style="${F}font-size:21px;font-weight:bold;color:#FFFFFF;line-height:1.2;">${esc(name)}</div>
          <div style="${F}font-size:13px;color:#C7D4E8;padding-top:4px;">${esc(role)}</div>
        </td>
        <td width="206" valign="top" align="right" style="width:206px;padding:20px 22px 4px 4px;">
          <div style="${F}font-size:13px;font-weight:bold;color:#FFFFFF;line-height:1.25;">Your Trusted Finance Partner</div>
          <div style="${F}font-size:10px;color:#E0A44A;padding-top:4px;">${SIG.region}</div>
          <table cellpadding="0" cellspacing="0" border="0" role="presentation" style="border-collapse:separate;margin-top:10px;margin-left:auto;"><tr>
            <td bgcolor="#E0A44A" style="background:#E0A44A;border-radius:16px;padding:8px 14px;${F}font-size:12px;font-weight:bold;white-space:nowrap;"><a href="${esc(book)}" style="color:#16294A;text-decoration:none;${F}font-size:12px;font-weight:bold;">Schedule a Meeting &rarr;</a></td>
          </tr></table>
        </td>
      </tr>
      <tr><td colspan="3" style="padding:12px 22px 14px 22px;">
        <table cellpadding="0" cellspacing="0" border="0" role="presentation" width="100%" style="border-collapse:collapse;"><tr>
          <td style="border-top:1px solid #2A4266;padding-top:10px;vertical-align:middle;"><img src="${esc(SIG.assets + "agiele-logo-white.png")}" width="112" height="33" alt="Agiele Finance" style="display:block;border:0;width:112px;height:33px;" /></td>
          <td align="right" valign="bottom" style="${F}font-size:10px;font-weight:bold;letter-spacing:1.1px;color:#E0A44A;padding-bottom:4px;">${SIG.services}</td>
        </tr></table>
      </td></tr>
    </table>
  </td></tr>
  <tr><td style="padding:0;">
    <table cellpadding="0" cellspacing="0" border="0" role="presentation" width="100%" style="border-collapse:collapse;background:#F1F5FB;">
      <tr><td style="padding:12px 12px 12px 22px;">
        <table cellpadding="0" cellspacing="0" border="0" role="presentation" style="border-collapse:collapse;"><tr>${row1}</tr><tr>${row2}</tr></table>
      </td></tr>
    </table>
  </td></tr>
  <tr><td style="padding:11px 22px;background:#16294A;">
    <table cellpadding="0" cellspacing="0" border="0" role="presentation" width="100%" style="border-collapse:collapse;"><tr>
      <td style="${F}font-size:10px;font-weight:bold;letter-spacing:2.4px;color:#E0A44A;white-space:nowrap;">${SIG.motto}</td>
      <td align="right" style="${F}font-size:10px;line-height:1.45;padding-left:14px;"><span style="font-weight:bold;color:#FFFFFF;">${SIG.referral}</span><br /><span style="font-size:9px;color:#C9D6EA;">${SIG.referralNote}</span></td>
    </tr></table>
  </td></tr>
  <tr><td style="padding:14px 22px 18px 22px;background:#FFFFFF;${F}font-size:10px;line-height:1.5;color:#94A3B8;">${SIG.notice}</td></tr>
</table>`;
}

/* Puts the card on the clipboard as formatted HTML, with a plain text copy
   beside it. The contenteditable route is the fallback on browsers that
   refuse the async clipboard for HTML. */
async function sigCopy(html) {
  const plain = String(html)
    .replace(/<br\s*\/?>/gi, "\n")
    .replace(/<\/(div|tr|p|table)>/gi, "\n")
    .replace(/<[^>]+>/g, " ")
    .replace(/&nbsp;/g, " ")
    .replace(/&middot;/g, "-")
    .replace(/&rarr;/g, "->")
    .replace(/&amp;/g, "&")
    .replace(/[ \t]+/g, " ")
    .replace(/\n\s+/g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
  try {
    if (navigator.clipboard && window.ClipboardItem) {
      await navigator.clipboard.write([new ClipboardItem({
        "text/html": new Blob([html], { type: "text/html" }),
        "text/plain": new Blob([plain], { type: "text/plain" }),
      })]);
      toast("Signature copied. Paste it into the signature box in Gmail.");
      return true;
    }
  } catch (e) { console.warn("signature copy", e && e.message); }
  const box = document.createElement("div");
  box.contentEditable = "true";
  box.style.cssText = "position:fixed;left:-9999px;top:0;width:700px;background:#fff;";
  box.innerHTML = html;
  document.body.appendChild(box);
  const range = document.createRange();
  range.selectNodeContents(box);
  const sel = window.getSelection();
  sel.removeAllRanges();
  sel.addRange(range);
  let ok = false;
  try { ok = document.execCommand("copy"); } catch (e) {}
  sel.removeAllRanges();
  document.body.removeChild(box);
  toast(ok ? "Signature copied. Paste it into the signature box in Gmail." : "The browser blocked the copy. Select the card by hand and copy it.");
  return ok;
}

function sigDefaults(email, team) {
  const t = (team || []).find((x) => String(x.email || "").toLowerCase() === String(email || "").toLowerCase()) || {};
  const nm = String(t.name || "").trim();
  const first = (nm.split(/\s+/)[0] || "").toLowerCase().replace(/[^a-z]/g, "");
  return { name: nm, title: SIG.role, work: first ? first + "@agiele.com" : "", book: SIG.bookUrl };
}

/* The five fields the card is built from. Photo is uploaded and squared off
   in the browser before it goes to the public bucket. */
function sigFormHtml(prof, dft) {
  const g = (k, d) => esc((prof && prof[k]) || d || "");
  const lb = "display:block;font-size:12px;color:#64748b;margin-bottom:4px;";
  return `<div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(190px,1fr));gap:12px">
    <label><span style="${lb}">Full name</span><input class="input" data-sg="full_name" value="${g("full_name", dft.name)}" placeholder="Your full name" /></label>
    <label><span style="${lb}">Title</span><input class="input" data-sg="title" value="${g("title", dft.title)}" placeholder="${esc(SIG.role)}" /></label>
    <label><span style="${lb}">Work email</span><input class="input" data-sg="work_email" value="${g("work_email", dft.work)}" placeholder="firstname@agiele.com" /></label>
    <label><span style="${lb}">Phone</span><input class="input" data-sg="phone" value="${g("phone", "")}" placeholder="+1 (628) 800-6840" /></label>
    <label><span style="${lb}">LinkedIn link (optional)</span><input class="input" data-sg="linkedin" value="${g("linkedin", "")}" placeholder="linkedin.com/in/your-name" /></label>
    <label style="grid-column:1/-1"><span style="${lb}">Booking link (your own Calendly, shown on the Schedule a Meeting button)</span><input class="input" data-sg="booking_url" value="${g("booking_url", dft.book)}" placeholder="${esc(SIG.bookUrl)}" /></label>
    <label><span style="${lb}">Profile photo</span><input class="input" type="file" accept="image/*" data-sgphoto /></label>
  </div>`;
}

async function sigPhoto(file, id) {
  if (!file || !/^image\//.test(file.type || "")) throw new Error("Pick an image file.");
  const dataUrl = await new Promise((res, rej) => {
    const fr = new FileReader();
    fr.onload = () => res(fr.result);
    fr.onerror = () => rej(new Error("Could not read the photo."));
    fr.readAsDataURL(file);
  });
  const img = await new Promise((res, rej) => {
    const i = new Image();
    i.onload = () => res(i);
    i.onerror = () => rej(new Error("Could not open the photo."));
    i.src = dataUrl;
  });
  const S = 320;
  const c = document.createElement("canvas");
  c.width = S;
  c.height = S;
  const ctx = c.getContext("2d");
  const side = Math.min(img.width || S, img.height || S);
  ctx.drawImage(img, ((img.width || S) - side) / 2, ((img.height || S) - side) / 2, side, side, 0, 0, S, S);
  const blob = await new Promise((res) => c.toBlob(res, "image/jpeg", 0.86));
  if (!blob) throw new Error("Could not prepare the photo.");
  const path = state.workspace.id + "/" + id + ".jpg";
  const up = await db.storage.from("profile-photos").upload(path, blob, { contentType: "image/jpeg", upsert: true });
  if (up.error) throw new Error(up.error.message);
  const base = db.storage.from("profile-photos").getPublicUrl(path).data.publicUrl;
  return { url: base + "?v=" + Date.now(), path: path };
}

const linkify = (raw) => esc(String(raw == null ? "" : raw)).replace(/([\w.+-]+@[\w-]+\.[\w.]+)|((?:https?:\/\/)?(?:[a-z0-9-]+\.)+(?:com|app|org|net|io|ai|ca)(?:\/[^\s<]*)?)/gi, (m, mail) => {
  /* Full stops, commas and closing brackets after a link belong to the sentence, not the address. */
  let u = m;
  let tail = "";
  const tm = u.match(/[).,;:!?]+$/);
  if (tm) { tail = tm[0]; u = u.slice(0, u.length - tail.length); }
  if (!u) return m;
  if (mail) return `<a href="mailto:${u}">${u}</a>` + tail;
  const href = /^https?:/i.test(u) ? u : "https://" + u;
  return `<a href="${esc(href)}" target="_blank" rel="noopener">${u}</a>` + tail;
});

/* ---------------- contractor tax forms ---------------- */
/* Where a contractor works from decides the form. United States: Form W-9, the
   person certifies a U.S. Taxpayer Identification Number. Everywhere else:
   Form W-8BEN, the person certifies foreign status. The official IRS PDF is
   linked on every form and a signed copy can be uploaded beside it. */

const US_STATES = [["AL","Alabama"],["AK","Alaska"],["AZ","Arizona"],["AR","Arkansas"],["CA","California"],["CO","Colorado"],["CT","Connecticut"],["DE","Delaware"],["FL","Florida"],["GA","Georgia"],["HI","Hawaii"],["ID","Idaho"],["IL","Illinois"],["IN","Indiana"],["IA","Iowa"],["KS","Kansas"],["KY","Kentucky"],["LA","Louisiana"],["ME","Maine"],["MD","Maryland"],["MA","Massachusetts"],["MI","Michigan"],["MN","Minnesota"],["MS","Mississippi"],["MO","Missouri"],["MT","Montana"],["NE","Nebraska"],["NV","Nevada"],["NH","New Hampshire"],["NJ","New Jersey"],["NM","New Mexico"],["NY","New York"],["NC","North Carolina"],["ND","North Dakota"],["OH","Ohio"],["OK","Oklahoma"],["OR","Oregon"],["PA","Pennsylvania"],["RI","Rhode Island"],["SC","South Carolina"],["SD","South Dakota"],["TN","Tennessee"],["TX","Texas"],["UT","Utah"],["VT","Vermont"],["VA","Virginia"],["WA","Washington"],["WV","West Virginia"],["WI","Wisconsin"],["WY","Wyoming"]];

const TAX_COUNTRIES = [["US","United States"],["PH","Philippines"],["CA","Canada"],["GB","United Kingdom"],["AU","Australia"],["IN","India"],["AE","United Arab Emirates"],["SG","Singapore"],["NZ","New Zealand"],["ZA","South Africa"],["OTHER","Another country"]];

const TAX_FORMS = {
  "W-9": {
    label: "Form W-9",
    sub: "Request for Taxpayer Identification Number and Certification",
    pdf: "https://www.irs.gov/pub/irs-pdf/fw9.pdf",
    rule: "A U.S. person certifies their Taxpayer Identification Number. Keep the signed W-9 on file and issue Form 1099-NEC when required. Do not withhold federal income tax, Social Security or Medicare from genuine contractor pay. Backup withholding can apply in some circumstances.",
    ask: ["Completed and signed IRS Form W-9.", "Full legal name and residential address.", "Taxpayer Identification Number (SSN or EIN).", "Preferred payment details.", "Confirmation of the state the services are performed from."],
    fields: [
      { key: "name", label: "Name (as shown on your income tax return)", ph: "Full legal name", wide: true },
      { key: "business_name", label: "Business name, if any", ph: "Leave empty for a sole proprietor", wide: true },
      { key: "classification", label: "Federal tax classification", wide: true, options: [["individual","Individual or sole proprietor"],["llc","LLC"],["c","C corporation"],["s","S corporation"],["partnership","Partnership"],["trust","Trust or estate"],["other","Other"]] },
      { key: "tin_type", label: "TIN type", options: [["ssn","SSN"],["ein","EIN"]] },
      { key: "tin", label: "Taxpayer Identification Number", ph: "9 digits" },
      { key: "address", label: "Street address", ph: "Number and street", wide: true },
      { key: "city", label: "City", ph: "City" },
      { key: "state", label: "State", options: US_STATES },
      { key: "zip", label: "ZIP code", ph: "12345" },
    ],
  },
  "W-8BEN": {
    label: "Form W-8BEN",
    sub: "Certificate of Foreign Status of Beneficial Owner for United States Tax Withholding",
    pdf: "https://www.irs.gov/pub/irs-pdf/fw8ben.pdf",
    rule: "The W-8BEN documents foreign status; it does not mean no tax is payable anywhere. The IRS generally sources service income by where the services are physically performed, so the pay may be taxable where the person works. Do not deduct an assumed local percentage. Ask them to confirm their position with an accountant in their own country.",
    ask: ["Completed and signed IRS Form W-8BEN.", "Full legal name and citizenship.", "Current residential address.", "Country of tax residence.", "Local tax identification number, if one was issued.", "UK tax identification details only if relevant to a treaty claim.", "Confirmation that all services are physically performed in the country they picked.", "Preferred international payment details."],
    fields: [
      { key: "name", label: "Name (as in your passport)", ph: "Full legal name", wide: true },
      { key: "citizenship", label: "Country of citizenship", options: TAX_COUNTRIES },
      { key: "res_country", label: "Country of residence", options: TAX_COUNTRIES },
      { key: "res_address", label: "Permanent residence address", ph: "Number and street", wide: true },
      { key: "res_city", label: "City or town", ph: "City" },
      { key: "res_postal", label: "Postal code", ph: "Postal code" },
      { key: "mail_address", label: "Mailing address, if different", ph: "Leave empty if the same", wide: true },
      { key: "us_tin", label: "U.S. taxpayer identification number, if any", ph: "Leave empty if none" },
      { key: "foreign_tin", label: "Foreign tax identifying number", ph: "Local tax ID, if one was issued" },
      { key: "dob", label: "Date of birth", type: "date" },
      { key: "treaty", label: "Claiming treaty benefits", options: [["no","No"],["yes","Yes"]] },
      { key: "treaty_country", label: "Country of tax residence for the treaty claim", options: [["","Not claiming"]].concat(TAX_COUNTRIES) },
    ],
  },
};

/* Schedule C: the data processing and information security schedule. Not an IRS form:
   the contractor reads it, signs it, and the signed PDF is filed with the record. */
const SCHED_C_TEXT = {
  head: "SCHEDULE C: DATA PROCESSING AND INFORMATION SECURITY",
  paras: [
    "A separate Data Processing and Information Security Schedule must be completed and accepted before the Contractor receives authorization to process sensitive customer personal information on the Company's behalf.",
    "That schedule will specify the permitted data categories, processing purposes, access permissions, security requirements, breach reporting, data retention, deletion, and any permitted international transfers.",
    "All customer information remains confidential and subject to Section 11 and Section 14 of this Agreement, whether or not the Contractor has been authorized to access sensitive information.",
  ],
};
const SCHED_C_ACCEPT = "By signing below the Contractor accepts this Schedule C and agrees to process customer personal information only as it allows.";
TAX_FORMS["SCHED-C"] = {
  label: "Schedule C",
  sub: "Data Processing and Information Security",
  doc: true,
  fields: [
    { key: "name", label: "Name of the person signing", ph: "Full legal name", wide: true },
    { key: "company", label: "Contractor company, if signing for one", ph: "Leave empty if signing as an individual", wide: true },
    { key: "title", label: "Title, if signing for a company", ph: "Optional" },
  ],
};

const taxFormFor = (country) => (country === "US" ? "W-9" : "W-8BEN");
const taxCountryLabel = (code) => (TAX_COUNTRIES.find((c) => c[0] === code) || [code, code])[1];
const taxStateLabel = (code) => (US_STATES.find((s) => s[0] === code) || [code, code])[1];
const taxPlace = (rec) => {
  const country = taxCountryLabel(rec.work_country || "US");
  return rec.work_country === "US" && rec.work_state ? taxStateLabel(rec.work_state) + ", " + country : country;
};
/* true only for the person the form is for; everyone else sees it read only */
const taxIsMine = (rec) => String(rec.email || "").toLowerCase() === String((state.user && state.user.email) || "").toLowerCase();
const dropTaxCache = () => { Object.keys(state.cache).forEach((k) => { if (k.indexOf("contractor_tax_forms") === 0) delete state.cache[k]; }); };

/* true once the signature pad has ink; the pad itself lives in the DOM */
let taxSigDrawn = false;

function taxFieldHtml(f, val, locked) {
  const dis = locked ? " disabled" : "";
  let inner;
  if (f.options) {
    inner = `<select class="input" data-tf="${f.key}"${dis}>${f.options.map((o) => `<option value="${esc(o[0])}"${String(val || "") === String(o[0]) ? " selected" : ""}>${esc(o[1])}</option>`).join("")}</select>`;
  } else {
    inner = `<input class="input" data-tf="${f.key}" type="${f.type || "text"}" value="${esc(val || "")}" placeholder="${esc(f.ph || "")}"${dis} />`;
  }
  return `<label class="tf-f${f.wide ? " wide" : ""}"><span class="tf-l">${esc(f.label)}</span>${inner}</label>`;
}

/* Read-only display of one field, used when the viewer is not the person the form belongs to. */
function taxFieldRoHtml(f, val) {
  let v = val == null ? "" : String(val);
  if (f.options && v) v = (f.options.find((o) => String(o[0]) === String(v)) || ["", v])[1] || v;
  return `<div class="tf-f${f.wide ? " wide" : ""}"><div class="tf-l">${esc(f.label)}</div><div class="tf-v${v ? "" : " blank"}">${esc(v || "Not filled in yet")}</div></div>`;
}

function taxFormPanelHtml(rec, closable) {
  const def = TAX_FORMS[rec.form_code] || TAX_FORMS["W-9"];
  const d = rec.data || {};
  const locked = rec.status === "signed";
  const mine = taxIsMine(rec);
  const canFill = mine && !locked;
  const place = taxPlace(rec);
  const isDoc = !!def.doc;
  const today = new Date().toISOString().slice(0, 10);
  const att = String(rec.attachment_url || "");
  const head = `<div class="tf-head">
      <div>
        <div class="tf-title">${esc(rec.name || rec.email)} <span class="pill">${esc(def.label)}</span> <span class="pill ${locked ? "green" : "amber"}">${locked ? "signed" : "not signed yet"}</span></div>
        <div class="mini">${esc(rec.email)}${isDoc ? " · " + esc(def.sub) : " · works from " + esc(place)}</div>
      </div>
      ${closable === false ? "" : `<button class="link-btn" type="button" data-tfclose>Close</button>`}
    </div>`;
  const side = isDoc
    ? `<aside class="tf-side">
        <div class="tf-sec">How it works</div>
        <ul class="tf-ask"><li>Read Schedule C, then sign at the bottom of the page.</li><li>Signing builds a signed PDF of the schedule and files it with this record.</li><li>Only ${esc(rec.email)} can sign it.</li></ul>
        <div class="tf-note">Schedule C covers data processing and information security for customer personal information. It sits alongside Sections 11 and 14 of the Agreement.</div>
        <div class="tf-doc">
          <div class="tf-l">Signed schedule</div>
          <div class="mini" style="margin-top:6px">${mine ? "Sign on this page and the signed PDF is filed here. You can also upload a signed copy." : "The contractor signs on this page and the signed PDF is filed here. A signed copy can also be uploaded."}</div>
          ${att ? `<div style="margin-top:8px"><button class="link-btn" type="button" data-tfopen="${esc(att.indexOf("storage:") === 0 ? att.slice(8) : "")}" data-tfhref="${esc(att)}">Signed Schedule C: open</button></div>` : ""}
          ${canFill ? `<label class="btn btn-ghost" style="cursor:pointer;margin-top:8px">Upload signed PDF<input type="file" id="tfFile" accept="application/pdf,image/*" style="display:none" /></label>` : ""}
        </div>
      </aside>`
    : `<aside class="tf-side">
        <div class="tf-sec">What to collect</div>
        <ul class="tf-ask">${def.ask.map((x) => `<li>${esc(x)}</li>`).join("")}</ul>
        <div class="tf-note">${esc(def.rule)}</div>
        <div class="tf-doc">
          <div class="tf-l">Official form</div>
          <a href="${esc(def.pdf)}" target="_blank" rel="noopener">IRS ${esc(def.label)} (PDF)</a>
          <div class="mini" style="margin-top:6px">${mine ? "Open the IRS PDF, or fill and sign on this page. Signing builds the filled IRS form and files it with this record." : "The contractor signs on this page and the filled IRS form is filed with this record. A signed copy can also be uploaded."}</div>
          ${att ? `<div style="margin-top:8px"><button class="link-btn" type="button" data-tfopen="${esc(att.indexOf("storage:") === 0 ? att.slice(8) : "")}" data-tfhref="${esc(att)}">Signed IRS form: open</button></div>` : ""}
          ${canFill ? `<label class="btn btn-ghost" style="cursor:pointer;margin-top:8px">Upload signed PDF<input type="file" id="tfFile" accept="application/pdf,image/*" style="display:none" /></label>` : ""}
        </div>
      </aside>`;
  const docBody = `<div style="font-size:13.5px;line-height:1.58;color:#0f172a;background:#f7f9fc;border:1px solid #e2e8f0;border-radius:12px;padding:16px 18px;margin:8px 0 14px">
        <div style="font-weight:700;letter-spacing:.02em;margin-bottom:10px">${esc(SCHED_C_TEXT.head)}</div>
        <ul style="margin:0 0 12px;padding-left:26px">${SCHED_C_TEXT.paras.map((x) => `<li style="margin-bottom:10px;padding-left:4px">${esc(x)}</li>`).join("")}</ul>
        <p style="margin:0;color:#475569">${esc(SCHED_C_ACCEPT)}</p>
      </div>`;

  /* Not this person's form, or already signed: no inputs, no signature pad, no signing. */
  if (!canFill) {
    return `<div class="card tf-panel" data-tfpanel="${esc(rec.id)}">
    ${head}
    <div class="tf-two">
      <div>
        ${mine
          ? `<div class="tf-ownnote">This form is signed and locked, so the fields can no longer be changed.</div>`
          : `<div class="tf-ownnote">Only ${esc(rec.email)} can fill in and sign this form. They open Business OS with that email and find it at the top of Onboarding. You can create the form and follow its status here.</div>`}
        <div class="tf-sec">${esc(def.label)} <span class="mini" style="font-weight:400">${esc(def.sub)}</span></div>
        ${isDoc ? docBody : ""}
        <div class="tf-grid">${def.fields.map((f) => taxFieldRoHtml(f, d[f.key] || (f.key === "state" ? rec.work_state : ""))).join("")}</div>
        ${isDoc ? "" : `<div class="tf-roline">Services performed from ${esc(place)}: ${d.confirm_place ? "confirmed" : "not confirmed yet"}</div>`}
        <div class="tf-sig">
          <div class="tf-l">Signature</div>
          ${rec.signature_image ? `<img src="${esc(rec.signature_image)}" alt="Signature" class="tf-sigimg" />` : `<div class="tf-v blank">${locked ? "No signature image on file" : "Waiting for the signature"}</div>`}
          <div class="tf-grid" style="margin-top:10px">
            <div class="tf-f"><div class="tf-l">Signature name</div><div class="tf-v${rec.signature_name || d.signature_name ? "" : " blank"}">${esc(rec.signature_name || d.signature_name || "Not signed yet")}</div></div>
            <div class="tf-f"><div class="tf-l">Date signed</div><div class="tf-v${rec.signed_at ? "" : " blank"}">${esc(rec.signed_at ? new Date(rec.signed_at).toLocaleDateString("en-US", { month: "long", day: "numeric", year: "numeric" }) : "Not signed yet")}</div></div>
          </div>
          ${locked && rec.signed_at ? `<div class="mini" style="margin-top:8px">Signed ${esc(new Date(rec.signed_at).toLocaleString("en-US", { dateStyle: "medium", timeStyle: "short" }))}.</div>` : ""}
        </div>
        <div class="tf-actions"><button class="btn btn-ghost" type="button" data-tfprint>Print filled form</button></div>
      </div>
      ${side}
    </div>
  </div>`;
  }

  /* The person the form belongs to, not signed yet: the only place the form can be filled and signed. */
  return `<div class="card tf-panel" data-tfpanel="${esc(rec.id)}">
    ${head}
    <div class="tf-two">
      <div>
        <div class="tf-sec">${esc(def.label)} <span class="mini" style="font-weight:400">${esc(def.sub)}</span></div>
        ${isDoc ? docBody : ""}
        <div class="tf-grid">${def.fields.map((f) => taxFieldHtml(f, d[f.key] || (f.key === "state" ? rec.work_state : ""), false)).join("")}</div>
        ${isDoc ? "" : `<label class="tf-check"><input type="checkbox" data-tf="confirm_place" ${d.confirm_place ? "checked" : ""} /><span>I confirm the services are physically performed from ${esc(place)}.</span></label>`}
        <div class="tf-sig">
          <div class="tf-l">Signature</div>
          <canvas id="tfSig" class="tf-sigpad" width="520" height="130"></canvas>
          <div class="tf-grid" style="margin-top:10px">
            <label class="tf-f"><span class="tf-l">Signature name</span><input class="input" data-tf="signature_name" value="${esc(rec.signature_name || "")}" placeholder="Type your full name" /></label>
            <label class="tf-f"><span class="tf-l">Date signed</span><input class="input" data-tf="sign_date" type="date" value="${esc(String(rec.signed_at || today).slice(0, 10))}" /></label>
          </div>
          <div class="mini" style="margin-top:8px">${isDoc ? "Draw your signature in the box with a mouse or finger, type your name, then sign. Signing builds the signed Schedule C PDF and files it with your record. Only you can sign it." : "Draw your signature in the box with a mouse or finger, type your name, then sign. Signing fills in the IRS form with these answers and files it with your record. Only you can fill in and sign this form."}</div>
        </div>
        <div class="tf-actions">
          <button class="btn btn-primary" type="button" data-tfsign>Sign and submit</button>
          <button class="btn btn-ghost" type="button" data-tfsave>Save draft</button>
          <button class="btn btn-ghost" type="button" data-tfprint>Print filled form</button>
        </div>
      </div>
      ${side}
    </div>
  </div>`;
}

function taxPrintHtml(rec, data) {
  const def = TAX_FORMS[rec.form_code] || TAX_FORMS["W-9"];
  const d = data || rec.data || {};
  if (def.doc) {
    const sig = rec.signature_image ? `<img src="${esc(rec.signature_image)}" alt="Signature" />` : "<div>-</div>";
    return `<!doctype html><html><head><meta charset="utf-8"><title>Schedule C ${esc(rec.name || rec.email)}</title>
<style>body{font-family:Inter,Arial,sans-serif;color:#0f172a;margin:36px;max-width:720px}h1{font-size:15px;margin:0 0 14px;letter-spacing:.02em}p{font-size:13px;line-height:1.55;margin:0 0 10px}.sig{margin-top:26px;font-size:13px}.sig img{height:64px;border-bottom:1px solid #0f172a;display:block;margin:6px 0}.note{margin-top:22px;font-size:11px;color:#64748b;line-height:1.5}table{width:100%;border-collapse:collapse;font-size:13px;margin-top:10px}th{text-align:left;width:40%;padding:8px 10px;background:#f7f9fc;border:1px solid #e2e8f0;font-weight:600}td{padding:8px 10px;border:1px solid #e2e8f0}</style></head><body>
<h1>${esc(SCHED_C_TEXT.head)}</h1>
<ul style="margin:0 0 12px;padding-left:26px">${SCHED_C_TEXT.paras.map((x) => `<li style="margin-bottom:10px;padding-left:4px">${esc(x)}</li>`).join("")}</ul>
<p>${esc(SCHED_C_ACCEPT)}</p>
<table><tr><th>Name</th><td>${esc(d.name || rec.name || "-")}</td></tr><tr><th>Company</th><td>${esc(d.company || "-")}</td></tr><tr><th>Title</th><td>${esc(d.title || "-")}</td></tr><tr><th>Email</th><td>${esc(rec.email)}</td></tr></table>
<div class="sig"><div>Signature</div>${sig}<div>${esc(rec.signature_name || d.signature_name || "")}${rec.signed_at ? " · " + esc(new Date(rec.signed_at).toLocaleDateString("en-US", { month: "long", day: "numeric", year: "numeric" })) : ""}</div></div>
<div class="note">Schedule C sits alongside Sections 11 and 14 of the Agreement.</div></body></html>`;
  }
  const rows = def.fields.map((f) => {
    let v = d[f.key] || "";
    if (f.options) v = (f.options.find((o) => String(o[0]) === String(v)) || ["", ""])[1] || v;
    return `<tr><th>${esc(f.label)}</th><td>${esc(v || "-")}</td></tr>`;
  }).join("");
  return `<!doctype html><html><head><meta charset="utf-8"><title>${esc(def.label)} ${esc(rec.name || rec.email)}</title>
<style>body{font-family:Inter,Arial,sans-serif;color:#0f172a;margin:36px;max-width:720px}h1{font-size:20px;margin:0 0 4px}p.sub{color:#64748b;font-size:12px;margin:0 0 20px}table{width:100%;border-collapse:collapse;font-size:13px}th{text-align:left;width:40%;padding:8px 10px;background:#f7f9fc;border:1px solid #e2e8f0;font-weight:600}td{padding:8px 10px;border:1px solid #e2e8f0}.sig{margin-top:24px;font-size:13px}.sig img{height:64px;border-bottom:1px solid #0f172a;display:block;margin:6px 0}.note{margin-top:22px;font-size:11px;color:#64748b;line-height:1.5}</style></head><body>
<h1>${esc(def.label)} record</h1><p class="sub">${esc(def.sub)} · works from ${esc(taxPlace(rec))} · ${esc(rec.email)}</p>
<table>${rows}<tr><th>Services performed from</th><td>${esc(taxPlace(rec))}${d.confirm_place ? " (confirmed)" : ""}</td></tr></table>
<div class="sig"><div>Signature</div>${rec.signature_image ? `<img src="${esc(rec.signature_image)}" alt="Signature" />` : "<div>-</div>"}
<div>${esc(rec.signature_name || d.signature_name || "")}${rec.signed_at ? " · " + esc(new Date(rec.signed_at).toLocaleDateString("en-US", { month: "long", day: "numeric", year: "numeric" })) : ""}</div></div>
<div class="note">${esc(def.rule)} Official form: ${esc(def.pdf)}</div></body></html>`;
}

/* Fills the official IRS form (W-9 or W-8BEN) with the contractor's answers and their drawn signature. */
const taxPdfScript = () => new Promise((res, rej) => {
  if (window.PDFLib) { res(window.PDFLib); return; }
  const s = document.createElement("script");
  s.src = "/assets/vendor/pdf-lib.min.js";
  s.onload = () => res(window.PDFLib);
  s.onerror = () => rej(new Error("The PDF library could not load."));
  document.head.appendChild(s);
});

const taxPdfBytes = (dataUrl) => {
  const b64 = String(dataUrl || "").split(",")[1] || "";
  const bin = atob(b64);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
};

/* Trims the empty canvas around the drawn signature so it sits at a sensible size on the form. */
const taxSigCrop = (dataUrl) => new Promise((res) => {
  const img = new Image();
  img.onload = () => {
    try {
      const c = document.createElement("canvas");
      c.width = img.width; c.height = img.height;
      const ctx = c.getContext("2d");
      ctx.drawImage(img, 0, 0);
      const d = ctx.getImageData(0, 0, c.width, c.height).data;
      let x0 = c.width, y0 = c.height, x1 = -1, y1 = -1;
      for (let y = 0; y < c.height; y++) {
        for (let x = 0; x < c.width; x++) {
          if (d[(y * c.width + x) * 4 + 3] > 20) {
            if (x < x0) x0 = x; if (x > x1) x1 = x;
            if (y < y0) y0 = y; if (y > y1) y1 = y;
          }
        }
      }
      if (x1 < 0) { res({ url: dataUrl, w: c.width, h: c.height }); return; }
      const p = 6;
      x0 = Math.max(0, x0 - p); y0 = Math.max(0, y0 - p);
      x1 = Math.min(c.width - 1, x1 + p); y1 = Math.min(c.height - 1, y1 + p);
      const w = x1 - x0 + 1, h = y1 - y0 + 1;
      const out = document.createElement("canvas");
      out.width = w; out.height = h;
      out.getContext("2d").drawImage(c, x0, y0, w, h, 0, 0, w, h);
      res({ url: out.toDataURL("image/png"), w, h });
    } catch (e) { res({ url: dataUrl, w: img.width, h: img.height }); }
  };
  img.onerror = () => res(null);
  img.src = dataUrl;
});

async function buildW9Pdf(rec, data) {
  const L = await taxPdfScript();
  const res = await fetch("/assets/forms/fw9.pdf");
  if (!res.ok) throw new Error("The IRS form template could not load.");
  const pdf = await L.PDFDocument.load(await res.arrayBuffer());
  const form = pdf.getForm();
  const P = "topmostSubform[0].Page1[0].";
  const tx = (name, val) => {
    const v = String(val == null ? "" : val).trim();
    if (!v) return;
    try { form.getTextField(P + name).setText(v); } catch (e) {}
  };
  const tick = (name) => { try { form.getCheckBox(P + name).check(); } catch (e) {} };

  tx("f1_01[0]", data.name);
  tx("f1_02[0]", data.business_name);
  const cls = {
    individual: "Boxes3a-b_ReadOrder[0].c1_1[0]",
    c: "Boxes3a-b_ReadOrder[0].c1_1[1]",
    s: "Boxes3a-b_ReadOrder[0].c1_1[2]",
    partnership: "Boxes3a-b_ReadOrder[0].c1_1[3]",
    trust: "Boxes3a-b_ReadOrder[0].c1_1[4]",
    llc: "Boxes3a-b_ReadOrder[0].c1_1[5]",
    other: "Boxes3a-b_ReadOrder[0].c1_1[6]",
  }[String(data.classification || "").toLowerCase()];
  if (cls) tick(cls);

  const digits = String(data.tin || "").replace(/\D/g, "");
  if (digits) {
    if (String(data.tin_type || "ssn").toLowerCase() === "ein") {
      tx("f1_14[0]", digits.slice(0, 2));
      tx("f1_15[0]", digits.slice(2));
    } else {
      tx("f1_11[0]", digits.slice(0, 3));
      tx("f1_12[0]", digits.slice(3, 5));
      tx("f1_13[0]", digits.slice(5));
    }
  }
  tx("Address_ReadOrder[0].f1_07[0]", data.address);
  const csz = [data.city, data.state, data.zip].map((x) => String(x || "").trim()).filter(Boolean).join(" ");
  const line6 = (data.city ? String(data.city).trim() : "") + (data.state ? ", " + String(data.state).trim() : "") + (data.zip ? " " + String(data.zip).trim() : "");
  tx("Address_ReadOrder[0].f1_08[0]", line6 || csz);

  form.flatten();

  const page = pdf.getPages()[0];
  const font = await pdf.embedFont(L.StandardFonts.Helvetica);
  const sig = rec && rec.signature_image ? await taxSigCrop(rec.signature_image) : null;
  if (sig && sig.url) {
    const png = await pdf.embedPng(taxPdfBytes(sig.url));
    const maxW = 230, maxH = 19;
    const k = Math.min(maxW / sig.w, maxH / sig.h);
    page.drawImage(png, { x: 140, y: 194, width: sig.w * k, height: sig.h * k });
  }
  const when = rec && rec.signed_at ? new Date(rec.signed_at) : new Date();
  const dateStr = (when.getMonth() + 1) + "/" + when.getDate() + "/" + when.getFullYear();
  page.drawText(dateStr, { x: 414, y: 199, size: 10, font, color: L.rgb(0.06, 0.09, 0.16) });

  for (let i = pdf.getPageCount() - 1; i >= 1; i--) pdf.removePage(i);
  try {
    const acro = pdf.catalog.lookup(L.PDFName.of("AcroForm"), L.PDFDict);
    if (acro) acro.delete(L.PDFName.of("XFA"));
  } catch (e) {}

  const bytes = await pdf.save();
  return new Blob([bytes], { type: "application/pdf" });
}

async function buildW8benPdf(rec, data) {
  const L = await taxPdfScript();
  const res = await fetch("/assets/forms/fw8ben.pdf");
  if (!res.ok) throw new Error("The IRS form template could not load.");
  const pdf = await L.PDFDocument.load(await res.arrayBuffer());
  const form = pdf.getForm();
  const P = "topmostSubform[0].Page1[0].";
  const tx = (name, val) => {
    const v = String(val == null ? "" : val).trim();
    if (!v) return;
    try { form.getTextField(P + name).setText(v); } catch (e) {}
  };
  tx("f_1[0]", data.name);
  const cn = (c) => (!c || c === "OTHER" ? "" : taxCountryLabel(c));
  tx("f_2[0]", cn(data.citizenship));
  tx("f_3[0]", data.res_address);
  tx("f_4[0]", [data.res_city, data.res_postal].map((x) => String(x || "").trim()).filter(Boolean).join(" "));
  tx("f_5[0]", cn(data.res_country));
  tx("f_6[0]", data.mail_address);
  tx("f_9[0]", data.us_tin);
  tx("f_10[0]", data.foreign_tin);
  const dob = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(data.dob || ""));
  if (dob) tx("f_12[0]", dob[2] + "-" + dob[3] + "-" + dob[1]);
  if (String(data.treaty || "") === "yes" && data.treaty_country) tx("f_13[0]", cn(data.treaty_country));

  /* The signature box on this form is a signature field, which pdf-lib cannot flatten, so it is removed and the drawn signature is stamped on the page. */
  try { form.removeField(P + "f_20[0]"); } catch (e) {}
  tx("f_21[0]", rec.signature_name || data.signature_name);
  const when = rec.signed_at ? new Date(rec.signed_at) : new Date();
  const mm = String(when.getMonth() + 1).padStart(2, "0");
  const dd = String(when.getDate()).padStart(2, "0");
  tx("Date[0]", mm + "-" + dd + "-" + when.getFullYear());

  const page = pdf.getPages()[0];
  const sig = rec && rec.signature_image ? await taxSigCrop(rec.signature_image) : null;
  if (sig && sig.url) {
    const png = await pdf.embedPng(taxPdfBytes(sig.url));
    const maxW = 310, maxH = 17;
    const k = Math.min(maxW / sig.w, maxH / sig.h);
    page.drawImage(png, { x: 110, y: 70, width: sig.w * k, height: sig.h * k });
  }
  const bytes = await pdf.save();
  return new Blob([bytes], { type: "application/pdf" });
}

/* Builds the signed Schedule C PDF from scratch: the schedule text, then the signature block. */
async function buildScheduleCPdf(rec, data) {
  const L = await taxPdfScript();
  const pdf = await L.PDFDocument.create();
  const font = await pdf.embedFont(L.StandardFonts.Helvetica);
  const bold = await pdf.embedFont(L.StandardFonts.HelveticaBold);
  const page = pdf.addPage([612, 792]);
  const ink = L.rgb(0.06, 0.09, 0.16);
  const grey = L.rgb(0.39, 0.45, 0.55);
  const M = 60, W = 612 - M * 2;
  let y = 792 - 76;
  const d = data || {};
  const wrap = (text, f, size, width) => {
    const words = String(text || "").split(/\s+/);
    const lines = [];
    let line = "";
    words.forEach((w) => {
      const t = line ? line + " " + w : w;
      if (f.widthOfTextAtSize(t, size) > width && line) { lines.push(line); line = w; } else line = t;
    });
    if (line) lines.push(line);
    return lines;
  };
  const para = (text, f, size, x0, width, color) => {
    wrap(text, f, size, width).forEach((ln) => {
      page.drawText(ln, { x: x0, y, size, font: f, color: color || ink });
      y -= size * 1.45;
    });
  };
  page.drawText("SCHEDULE C", { x: M, y, size: 14, font: bold, color: ink });
  y -= 19;
  page.drawText("DATA PROCESSING AND INFORMATION SECURITY", { x: M, y, size: 14, font: bold, color: ink });
  y -= 12;
  page.drawLine({ start: { x: M, y }, end: { x: 612 - M, y }, thickness: 1, color: L.rgb(0.79, 0.85, 0.93) });
  y -= 28;
  SCHED_C_TEXT.paras.forEach((t) => {
    page.drawCircle({ x: M + 5, y: y + 3.4, size: 1.7, color: ink });
    para(t, font, 11, M + 20, W - 20);
    y -= 10;
  });
  y -= 6;
  para(SCHED_C_ACCEPT, bold, 11, M, W);
  y -= 6;
  para("Signed by " + String(d.name || rec.name || rec.email || "") + (d.company ? ", " + d.company : "") + (d.title ? " (" + d.title + ")" : "") + ".", font, 10, M, W, grey);
  y -= 30;
  /* signature and date lines */
  const lw = 240, rx = M + W - lw;
  page.drawLine({ start: { x: M, y }, end: { x: M + lw, y }, thickness: 0.9, color: ink });
  page.drawLine({ start: { x: rx, y }, end: { x: 612 - M, y }, thickness: 0.9, color: ink });
  const sig = rec && rec.signature_image ? await taxSigCrop(rec.signature_image) : null;
  if (sig && sig.url) {
    const png = await pdf.embedPng(taxPdfBytes(sig.url));
    const maxW = 220, maxH = 28;
    const k = Math.min(maxW / sig.w, maxH / sig.h);
    page.drawImage(png, { x: M + 4, y: y + 5, width: sig.w * k, height: sig.h * k });
  }
  const when = rec && rec.signed_at ? new Date(rec.signed_at) : new Date();
  const dateStr = String(when.getMonth() + 1).padStart(2, "0") + "/" + String(when.getDate()).padStart(2, "0") + "/" + when.getFullYear();
  page.drawText(dateStr, { x: rx + 4, y: y + 8, size: 10, font, color: ink });
  y -= 14;
  page.drawText("Signature of Contractor", { x: M, y, size: 8.5, font, color: grey });
  page.drawText("Date", { x: rx, y, size: 8.5, font, color: grey });
  y -= 34;
  page.drawText(String(rec.signature_name || d.signature_name || d.name || ""), { x: M, y, size: 10.5, font, color: ink });
  page.drawText(String(rec.email || ""), { x: rx, y, size: 9.5, font, color: grey });
  y -= 13;
  page.drawText("Name of signer", { x: M, y, size: 8.5, font, color: grey });
  page.drawText("Email", { x: rx, y, size: 8.5, font, color: grey });
  page.drawText("Agiele Finance LLC", { x: M, y: 60, size: 8.5, font, color: grey });
  page.drawText("Schedule C, Data Processing and Information Security", { x: M + 120, y: 60, size: 8.5, font, color: grey });
  const bytes = await pdf.save();
  return new Blob([bytes], { type: "application/pdf" });
}

async function buildTaxPdf(rec, data) {
  if (String(rec.form_code || "W-9") === "SCHED-C") return await buildScheduleCPdf(rec, data);
  if (String(rec.form_code || "W-9") === "W-8BEN") return await buildW8benPdf(rec, data);
  return await buildW9Pdf(rec, data);
}

function wireTaxForms(view, recs, team) {
  const byId = (id) => recs.find((r) => r.id === id);

  view.querySelectorAll("[data-tfopenrec]").forEach((b) => b.addEventListener("click", async () => {
    state.taxOpen = state.taxOpen === b.dataset.tfopenrec ? null : b.dataset.tfopenrec;
    taxSigDrawn = false;
    await renderView();
  }));
  view.querySelectorAll("[data-tfclose]").forEach((b) => b.addEventListener("click", async () => {
    state.taxOpen = null; taxSigDrawn = false; await renderView();
  }));

  view.querySelectorAll("[data-tfpanel]").forEach((panel) => {
    const rec = byId(panel.dataset.tfpanel);
    if (!rec) return;
    const mine = taxIsMine(rec);
    const collect = () => {
      const out = {};
      if (!mine) return Object.assign({}, rec.data || {});
      panel.querySelectorAll("[data-tf]").forEach((el) => { out[el.dataset.tf] = el.type === "checkbox" ? el.checked : el.value; });
      return out;
    };

    const cvs = panel.querySelector("#tfSig");
    if (cvs) {
      const ctx = cvs.getContext("2d");
      ctx.lineWidth = 2.2; ctx.lineCap = "round"; ctx.lineJoin = "round"; ctx.strokeStyle = "#0f172a";
      let drawing = false, last = null;
      const pos = (e) => { const r = cvs.getBoundingClientRect(); return { x: (e.clientX - r.left) * (cvs.width / r.width), y: (e.clientY - r.top) * (cvs.height / r.height) }; };
      cvs.addEventListener("pointerdown", (e) => {
        drawing = true; taxSigDrawn = true;
        try { cvs.setPointerCapture(e.pointerId); } catch (err) {}
        last = pos(e);
        ctx.beginPath(); ctx.arc(last.x, last.y, 1.1, 0, Math.PI * 2); ctx.fill();
        e.preventDefault();
      });
      cvs.addEventListener("pointermove", (e) => {
        if (!drawing) return;
        const p = pos(e);
        ctx.beginPath(); ctx.moveTo(last.x, last.y); ctx.lineTo(p.x, p.y); ctx.stroke();
        last = p;
      });
      const stop = () => { drawing = false; };
      cvs.addEventListener("pointerup", stop);
      cvs.addEventListener("pointercancel", stop);
    }

    const save = async (sign) => {
      if (!mine) { toast("Only the person this form belongs to can fill it in and sign."); return; }
      const data = collect();
      const sigName = String(data.signature_name || "").trim();
      if (sign) {
        if (!String(data.name || "").trim()) { toast("Add the legal name first."); return; }
        if (!sigName) { toast("Type the signature name."); return; }
        if (!taxSigDrawn && !rec.signature_image) { toast("Draw the signature in the box."); return; }
      }
      const patch = { data, signature_name: sigName || null, updated_at: new Date().toISOString() };
      if (cvs && taxSigDrawn) patch.signature_image = cvs.toDataURL("image/png");
      if (sign) { patch.status = "signed"; patch.signed_at = new Date().toISOString(); }
      const { error } = await db.from("contractor_tax_forms").update(patch).eq("id", rec.id);
      if (error) { toast(error.message); return; }
      if (sign) {
        const sdef = TAX_FORMS[rec.form_code] || {};
        toast(sdef.doc ? "Building the signed PDF..." : "Filling in the IRS form...");
        try {
          const filled = Object.assign({}, rec, patch);
          const blob = await buildTaxPdf(filled, data);
          if (blob) {
            const fp = state.workspace.id + "/contractor/" + rec.id + "/" + Date.now() + "-signed-" + String(filled.form_code || "W-9").replace(/[^A-Za-z0-9]+/g, "") + ".pdf";
            const up = await db.storage.from("contractor-forms").upload(fp, blob, { contentType: "application/pdf", upsert: false });
            if (up.error) toast("The filled PDF could not be saved: " + up.error.message);
            else await db.from("contractor_tax_forms").update({ attachment_url: "storage:" + fp, updated_at: new Date().toISOString() }).eq("id", rec.id);
          }
        } catch (e) { toast("The filled PDF could not be built: " + (e && e.message ? e.message : e)); }
      }
      dropTaxCache();
      taxSigDrawn = false;
      if (sign) state.taxOpen = null;
      toast(sign ? ((TAX_FORMS[rec.form_code] || {}).doc ? "Signed. The signed Schedule C is saved to the record." : "Signed. The filled IRS form is saved to the record.") : "Draft saved.");
      await renderView();
    };

    const signBtn = panel.querySelector("[data-tfsign]");
    if (signBtn) signBtn.addEventListener("click", () => save(true));
    const saveBtn = panel.querySelector("[data-tfsave]");
    if (saveBtn) saveBtn.addEventListener("click", () => save(false));

    const printBtn = panel.querySelector("[data-tfprint]");
    if (printBtn) printBtn.addEventListener("click", () => {
      const live = mine ? Object.assign({}, rec, { data: collect(), signature_name: String((panel.querySelector('[data-tf="signature_name"]') || {}).value || rec.signature_name || "") }) : rec;
      const url = URL.createObjectURL(new Blob([taxPrintHtml(live)], { type: "text/html" }));
      window.open(url, "_blank", "noopener");
    });

    const openAtt = panel.querySelector("[data-tfopen]");
    if (openAtt) openAtt.addEventListener("click", async () => {
      const p = openAtt.dataset.tfopen;
      if (!p) { window.open(openAtt.dataset.tfhref, "_blank", "noopener"); return; }
      const { data: signed, error } = await db.storage.from("contractor-forms").createSignedUrl(p, 3600);
      if (error || !signed) { toast(error ? error.message : "Could not open the file."); return; }
      window.open(signed.signedUrl, "_blank", "noopener");
    });

    const fileEl = panel.querySelector("#tfFile");
    if (fileEl && mine) fileEl.addEventListener("change", async (ev) => {
      const f = ev.target.files && ev.target.files[0];
      if (!f) return;
      if (f.size > 10 * 1024 * 1024) { toast("That file is over 10 MB. Compress it first."); return; }
      toast("Uploading " + f.name + "...");
      const safe = String(f.name).replace(/[^A-Za-z0-9._-]+/g, "_");
      const path = state.workspace.id + "/contractor/" + rec.id + "/" + Date.now() + "-" + safe;
      const { error: upErr } = await db.storage.from("contractor-forms").upload(path, f, { upsert: false });
      if (upErr) { toast(upErr.message); return; }
      const { error: e2 } = await db.from("contractor_tax_forms").update({ attachment_url: "storage:" + path, updated_at: new Date().toISOString() }).eq("id", rec.id);
      if (e2) { toast(e2.message); return; }
      dropTaxCache();
      toast("Signed copy attached.");
      await renderView();
    });
  });

  const cSel = view.querySelector("#tfCountry");
  const sSel = view.querySelector("#tfState");
  if (cSel && sSel) {
    const sync = () => { sSel.classList.toggle("hide", cSel.value !== "US"); };
    cSel.addEventListener("change", sync);
    sync();
  }
  const emEl = view.querySelector("#tfEmail");
  const nmEl = view.querySelector("#tfName");
  if (emEl && nmEl) emEl.addEventListener("change", () => {
    const hit = (team || []).find((t) => String(t.email || "").toLowerCase() === String(emEl.value || "").trim().toLowerCase());
    if (hit && !nmEl.value) nmEl.value = hit.name || "";
  });
  const create = view.querySelector("#tfCreate");
  if (create) create.addEventListener("click", async () => {
    const name = String((view.querySelector("#tfName") || {}).value || "").trim();
    const email = String((view.querySelector("#tfEmail") || {}).value || "").trim().toLowerCase();
    const country = (cSel || {}).value || "US";
    const ws = country === "US" ? (sSel || {}).value || null : null;
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) { toast("Add the contractor email."); return; }
    if (recs.some((r) => r.form_code !== "SCHED-C" && String(r.email || "").toLowerCase() === email)) { toast("That person already has a tax form."); return; }
    create.disabled = true;
    const { data, error } = await db.from("contractor_tax_forms").insert({
      workspace_id: state.workspace.id, email, name: name || null,
      work_country: country, work_state: ws, form_code: taxFormFor(country),
      data: {}, created_by: state.user.email || null,
    }).select().single();
    create.disabled = false;
    if (error) { toast(error.message); return; }
    dropTaxCache();
    state.taxOpen = data && data.id ? data.id : null;
    toast("Created " + (TAX_FORMS[taxFormFor(country)] || {}).label + " for " + email);
    await renderView();
  });
  const scCreate = view.querySelector("#scCreate");
  if (scCreate) scCreate.addEventListener("click", async () => {
    const name = String((view.querySelector("#scName") || {}).value || "").trim();
    const email = String((view.querySelector("#scEmail") || {}).value || "").trim().toLowerCase();
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) { toast("Add the contractor email."); return; }
    if (recs.some((r) => r.form_code === "SCHED-C" && String(r.email || "").toLowerCase() === email)) { toast("That person already has a Schedule C."); return; }
    scCreate.disabled = true;
    const { data, error } = await db.from("contractor_tax_forms").insert({
      workspace_id: state.workspace.id, email, name: name || null, form_code: "SCHED-C",
      data: {}, created_by: state.user.email || null,
    }).select().single();
    scCreate.disabled = false;
    if (error) { toast(error.message); return; }
    dropTaxCache();
    state.taxOpen = data && data.id ? data.id : null;
    toast("Schedule C requested from " + email);
    await renderView();
  });
}

/* ---------------- payroll details ---------------- */
/* One row per person, keyed by their work email. The employee fills it in on
   the payroll step of their own onboarding. The database only returns a row to
   the person it belongs to and the workspace owner or admin, and the void
   cheque photo sits in the private payroll-docs bucket. The SIN and the account
   number stay hidden behind Show until the reader asks for them. */
const PR_ADMIN_EMAIL = "ujwaltimilsina1000@gmail.com";

const prDay = (v) => {
  if (!v) return "";
  const d = new Date(v);
  return isNaN(d.getTime()) ? "" : d.toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" });
};

const prPill = (rec) => {
  if (!rec || !rec.updated_at) return `<span class="pill amber">not filled in yet</span>`;
  if (rec.status === "submitted") return `<span class="pill green">submitted ${esc(prDay(rec.submitted_at || rec.updated_at))}</span>`;
  return `<span class="pill amber">draft saved ${esc(prDay(rec.updated_at))}</span>`;
};

function payrollPanelHtml(rec, email, readOnly, taskId, acct) {
  const r = rec || {};
  const ro = readOnly ? "disabled" : "";
  const v = (k) => esc(r[k] == null ? "" : String(r[k]));
  const f = (label, inner, full) => `<div style="display:grid;gap:5px;${full ? "grid-column:1/-1;" : ""}"><span class="mini" style="font-weight:600;color:#334155">${esc(label)}</span>${inner}</div>`;
  const inp = (k, attrs) => `<input class="input" data-pr="${k}" value="${v(k)}" ${ro} ${attrs || ""} />`;
  const sel = (k, opts) => `<select class="input" data-pr="${k}" ${ro}>${opts.map((o) => `<option value="${esc(o[0])}"${String(r[k] || "") === o[0] ? " selected" : ""}>${esc(o[1])}</option>`).join("")}</select>`;
  const secret = (k, word, ph) => `<div data-prrow="${k}" style="display:flex;gap:8px;align-items:center"><input class="input" type="password" data-pr="${k}" value="${v(k)}" ${ro} placeholder="${esc(ph)}" inputmode="numeric" autocomplete="off" style="flex:1;min-width:0" /><button class="btn btn-ghost" type="button" data-prshow="${k}" data-prword="${esc(word)}" style="flex:none;white-space:nowrap">Show ${esc(word)}</button></div>`;
  const me = String(email || "").toLowerCase();
  const who = readOnly ? esc(me) + " and the admin" : "you and the admin";
  /* The account type is an admin decision, made when access is given under
     Team or Access, so the form shows it and never lets the person pick it. */
  /* Canada uses a transit and an institution number. A bank in the United States
     uses one 9 digit routing number instead, so the form asks for the right one. */
  const prBankVal = String(r.bank_country || "").toUpperCase();
  const prAddrC = String(r.address_country || "").toUpperCase();
  const prBank = (prBankVal === "US" || prBankVal === "PH") ? prBankVal : (prAddrC === "PH" ? "PH" : (prAddrC === "US" ? "US" : "CA"));
  const bkStyle = (c) => "grid-column:1/-1;gap:12px;grid-template-columns:repeat(auto-fit,minmax(220px,1fr));display:" + (prBank === c.toUpperCase() ? "grid" : "none") + ";";
  const prAcct = String(acct || (r.account_type || "")).toLowerCase();
  const prAcctWord = prAcct === "contractor" ? "Contractor, invoices the company" : prAcct === "employee" ? "Employee, on payroll" : "Not set yet";
  return `<div data-prpanel data-pemail="${esc(me)}" data-ptask="${esc(taskId || "")}" data-pacct="${esc(prAcct)}" data-pstatus="${esc(String(r.status || ""))}" style="border:1px solid #e6ebf3;border-radius:12px;background:#fff;padding:14px;margin-top:12px">
      <div style="display:flex;gap:10px;align-items:center;justify-content:space-between;flex-wrap:wrap">
        <div style="font-weight:640;font-size:14px">Payroll details${readOnly ? ` <span class="mini" style="font-weight:400">${esc(me)}</span>` : ""}</div>
        <div>${prPill(rec)}</div>
      </div>
      <div class="mini" style="margin:6px 0 12px;line-height:1.5">${readOnly ? "Read only. Only " + who + " can see this page." : "Fill this in here instead of sending it by email. Only " + who + " can see it, and the SIN and the account number stay hidden until Show is pressed."}</div>
      <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(220px,1fr));gap:12px">
        ${f("Account type", `<div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap"><span class="pill">${esc(prAcctWord)}</span><span class="mini">${prAcct ? "Set by the admin when access was given. Only an admin can change it." : "The admin chooses this when they give you access."}</span></div>`, true)}
        ${f("Legal first name", inp("legal_first_name", 'placeholder="As printed on your SIN or passport"'))}
        ${f("Legal last name", inp("legal_last_name", 'placeholder="As printed on your SIN or passport"'))}
        ${f("SIN, 9 digits. SSN or ITIN if you work from the United States", secret("sin", "SIN", "9 digits"), true)}
        ${f("Date of birth", `<input class="input" type="date" data-pr="date_of_birth" value="${esc(String(r.date_of_birth || "").slice(0, 10))}" ${ro} />`)}
        ${f("Unit, optional", inp("address_unit", 'placeholder="Unit or apartment"'))}
        ${f("Street", inp("address_street", 'placeholder="Street address"'))}
        ${f("City", inp("address_city", 'placeholder="City"'))}
        ${f("Province or state", inp("address_region", 'placeholder="Province or state"'))}
        ${f("Postal code or ZIP", inp("address_postal", 'placeholder="Postal code or ZIP"'))}
        ${f("Country", sel("address_country", [["CA", "Canada"], ["US", "United States"]]))}
        ${f("Phone", inp("phone", 'type="tel" placeholder="+1 (555) 555-5555"'))}
        ${f("Personal email for pay notices", inp("personal_email", 'type="email" placeholder="you@example.com"'))}
        ${f("Bank name", inp("bank_name", 'placeholder="Your bank"'))}
        ${f("Bank country", `<select class="input" data-pr="bank_country" ${ro}><option value="CA"${prBank === "CA" ? " selected" : ""}>Canada: transit and institution number</option><option value="US"${prBank === "US" ? " selected" : ""}>United States: 9 digit routing number</option><option value="PH"${prBank === "PH" ? " selected" : ""}>Philippines: account name, bank code and SWIFT code</option></select>`)}
        <div data-bk="ca" style="${bkStyle("CA")}">
          ${f("Transit number, 5 digits", inp("transit_number", 'inputmode="numeric" maxlength="5" placeholder="12345"'))}
          ${f("Institution number, 3 digits", inp("institution_number", 'inputmode="numeric" maxlength="3" placeholder="123"'))}
        </div>
        <div data-bk="us" style="${bkStyle("US")}">
          ${f("Routing number, 9 digits", inp("routing_number", 'inputmode="numeric" maxlength="9" placeholder="123456789"'))}
        </div>
        <div data-bk="ph" style="${bkStyle("PH")}">
          ${f("Name on the bank account", inp("bank_account_name", 'placeholder="Exactly as the bank has it"'))}
          ${f("Bank code or BRSTN, 9 digits", inp("bank_code", 'inputmode="numeric" maxlength="9" placeholder="011030015"'))}
          ${f("SWIFT or BIC code", inp("swift_code", 'placeholder="e.g. BOPIPHMM" maxlength="11"'))}
        </div>
        ${f("Account number", secret("account_number", "account number", "Account number"), true)}
        <div style="grid-column:1/-1;border-top:1px solid #eef2f7;padding-top:10px;display:grid;gap:8px">
          <span class="mini" style="font-weight:600;color:#334155">Void cheque, bank letter or bank statement</span>
          <div style="display:flex;gap:10px;align-items:center;flex-wrap:wrap">
            ${readOnly ? "" : `<input type="file" accept="image/*,application/pdf" data-prfile style="font-size:12px" />`}
            ${r.void_cheque_path ? `<button class="link-btn" type="button" data-prview="${esc(r.void_cheque_path)}">Open the file</button>` : `<span class="mini">none added yet</span>`}
          </div>
          <span class="mini">A photo of a void cheque, a bank letter or a bank statement showing the same bank details. Kept private for ${who} only. Up to 10 MB, PNG, JPG or PDF.</span>
        </div>
      </div>
      ${readOnly ? "" : `<div style="display:flex;gap:10px;align-items:center;flex-wrap:wrap;margin-top:12px">
        <button class="btn btn-primary" type="button" data-prsave="submit">Save my payroll details</button>
        <button class="btn btn-ghost" type="button" data-prsave="draft">Save draft</button>
        <span class="mini">Saving does not tick the step. Tick it once your first pay slip matches.</span>
      </div>`}
    </div>`;
}

/* Wires every payroll panel on the page: Show and Hide for the SIN and the
   account number, the void cheque upload, the signed link, and saving. */
function wirePayroll(view) {
  const dropPay = () => { Object.keys(state.cache).forEach((k) => { if (k.indexOf("payroll_details") === 0) delete state.cache[k]; }); };

  /* Reads every field in one payroll panel into a row, so a draft, a submission
     and a void cheque upload all write the same values. */
  const prPatch = (panel, mode) => {
    const val = (k) => String((panel.querySelector('[data-pr="' + k + '"]') || {}).value || "").trim();
    const digits = (x) => String(x || "").replace(/\D+/g, "");
    const patch = {
      account_type: String(panel.dataset.pacct || "") || null,
      legal_first_name: val("legal_first_name") || null,
      legal_last_name: val("legal_last_name") || null,
      sin: digits(val("sin")) || null,
      date_of_birth: val("date_of_birth") || null,
      address_unit: val("address_unit") || null,
      address_street: val("address_street") || null,
      address_city: val("address_city") || null,
      address_region: val("address_region") || null,
      address_postal: val("address_postal") || null,
      address_country: val("address_country") || null,
      phone: val("phone") || null,
      personal_email: val("personal_email") || null,
      bank_name: val("bank_name") || null,
      bank_country: /^(US|PH)$/.test(val("bank_country")) ? val("bank_country") : "CA",
      transit_number: digits(val("transit_number")) || null,
      institution_number: digits(val("institution_number")) || null,
      routing_number: digits(val("routing_number")) || null,
      bank_account_name: val("bank_account_name") || null,
      bank_code: digits(val("bank_code")) || null,
      swift_code: val("swift_code").replace(/\s+/g, "").toUpperCase() || null,
      account_number: val("account_number").replace(/\s+/g, "") || null,
      status: mode,
      updated_at: new Date().toISOString(),
    };
    /* A bank has one country, so the numbers of the other country are cleared. */
    if (patch.bank_country !== "CA") { patch.transit_number = null; patch.institution_number = null; }
    if (patch.bank_country !== "US") { patch.routing_number = null; }
    if (patch.bank_country !== "PH") { patch.bank_account_name = null; patch.bank_code = null; patch.swift_code = null; }
    return patch;
  };

  view.querySelectorAll("[data-prshow]").forEach((b) => b.addEventListener("click", () => {
    const row = b.closest("[data-prrow]");
    const field = row ? row.querySelector("input") : null;
    if (!field) return;
    const hiding = field.type === "password";
    field.type = hiding ? "text" : "password";
    b.textContent = (hiding ? "Hide " : "Show ") + (b.dataset.prword || "SIN");
  }));

  view.querySelectorAll('[data-pr="bank_country"]').forEach((el) => el.addEventListener("change", () => {
    const panel = el.closest("[data-prpanel]");
    if (!panel) return;
    const c = String(el.value || "").toLowerCase();
    panel.querySelectorAll("[data-bk]").forEach((d) => { d.style.display = d.dataset.bk === c ? "grid" : "none"; });
  }));

  view.querySelectorAll("[data-prview]").forEach((b) => b.addEventListener("click", async () => {
    const p = b.dataset.prview;
    if (!p) return;
    const { data, error } = await db.storage.from("payroll-docs").createSignedUrl(p, 3600);
    if (error || !data) { toast(error ? error.message : "Could not open the file."); return; }
    window.open(data.signedUrl, "_blank", "noopener");
  }));

  view.querySelectorAll("[data-prsave]").forEach((b) => b.addEventListener("click", async () => {
    const panel = b.closest("[data-prpanel]");
    if (!panel) return;
    const email = String(panel.dataset.pemail || "").toLowerCase();
    const mode = b.dataset.prsave === "draft" ? "draft" : "submitted";
    const patch = prPatch(panel, mode);
    if (mode === "draft") {
      if (patch.sin && patch.sin.length !== 9) { toast("The SIN is 9 digits."); return; }
    } else {
      const miss = [];
      if (!patch.account_type) miss.push("account type, which your admin sets");
      if (!patch.legal_first_name) miss.push("legal first name");
      if (!patch.legal_last_name) miss.push("legal last name");
      if (!patch.sin || patch.sin.length !== 9) miss.push("SIN, 9 digits");
      if (!patch.date_of_birth) miss.push("date of birth");
      if (!patch.address_street) miss.push("street");
      if (!patch.address_city) miss.push("city");
      if (!patch.address_region) miss.push("province or state");
      if (!patch.address_postal) miss.push("postal code");
      if (!patch.phone) miss.push("phone");
      if (!patch.personal_email || !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(patch.personal_email)) miss.push("personal email");
      if (!patch.bank_name) miss.push("bank name");
      if (patch.bank_country === "US") {
        if (!patch.routing_number || patch.routing_number.length !== 9) miss.push("routing number, 9 digits");
      } else if (patch.bank_country === "PH") {
        if (!patch.bank_account_name) miss.push("name on the bank account");
        if (patch.bank_code && patch.bank_code.length !== 9) miss.push("bank code or BRSTN, 9 digits");
        if (patch.swift_code && !/^[A-Z0-9]{8}$|^[A-Z0-9]{11}$/.test(patch.swift_code)) miss.push("SWIFT code, 8 or 11 letters");
      } else {
        if (!patch.transit_number || patch.transit_number.length !== 5) miss.push("transit number, 5 digits");
        if (!patch.institution_number || patch.institution_number.length !== 3) miss.push("institution number, 3 digits");
      }
      if (!patch.account_number) miss.push("account number");
      if (miss.length) { toast("Still needed: " + miss.join(", ") + "."); return; }
      patch.submitted_at = new Date().toISOString();
    }
    b.disabled = true;
    const { error } = await db.from("payroll_details").upsert(
      Object.assign({ workspace_id: state.workspace.id, email: email }, patch),
      { onConflict: "workspace_id,email" }
    );
    b.disabled = false;
    if (error) { toast(error.message); return; }
    dropPay();
    toast(mode === "draft" ? "Draft saved." : "Payroll details saved. Only you and the admin can see them.");
    await renderView();
  }));

  view.querySelectorAll("[data-prfile]").forEach((el) => el.addEventListener("change", async () => {
    const panel = el.closest("[data-prpanel]");
    const f = el.files && el.files[0];
    if (!panel || !f) return;
    const email = String(panel.dataset.pemail || "").toLowerCase();
    if (f.size > 10 * 1024 * 1024) { toast("That file is over 10 MB. Compress it first."); el.value = ""; return; }
    const safe = String(f.name || "void-cheque").replace(/[^A-Za-z0-9._-]+/g, "_").slice(-40) || "void-cheque";
    const path = state.workspace.id + "/payroll/" + email + "/" + Date.now() + "-" + safe;
    toast("Uploading " + (f.name || "the file") + "...");
    const up = await db.storage.from("payroll-docs").upload(path, f, { upsert: false });
    if (up.error) { toast(up.error.message); el.value = ""; return; }
    /* The page redraws from the saved row after the upload, so anything typed
       but not saved yet would vanish. Save those fields with the file. */
    const kept = prPatch(panel, String(panel.dataset.pstatus || "") === "submitted" ? "submitted" : "draft");
    const typed = !!(kept.legal_first_name || kept.legal_last_name || kept.sin || kept.date_of_birth
      || kept.address_street || kept.phone || kept.personal_email || kept.bank_name || kept.account_number);
    const { error } = await db.from("payroll_details").upsert(
      Object.assign({ workspace_id: state.workspace.id, email: email, void_cheque_path: path }, kept),
      { onConflict: "workspace_id,email" }
    );
    el.value = "";
    if (error) { toast(error.message); return; }
    dropPay();
    toast(typed && kept.status === "draft"
      ? "Void cheque attached and your details saved as a draft."
      : "Void cheque attached. Only you and the admin can open it.");
    await renderView();
  }));
}

/* Positions for onboarding steps. A person's position is one of these four
   departments, picked on Team, and a template step can be aimed at one or more
   of them. */
const DEPTS = [{ key: "sales", label: "Sales" }, { key: "marketing", label: "Marketing" }, { key: "finance", label: "Finance" }, { key: "tech", label: "Tech" }];
const deptLabel = (k) => (DEPTS.find((d) => d.key === String(k || "").toLowerCase()) || {}).label || "";
const deptOpts = (cur) => `<option value="">Not set</option>` + DEPTS.map((d) => `<option value="${d.key}"${String(cur || "").toLowerCase() === d.key ? " selected" : ""}>${d.label}</option>`).join("");

/* A template step is for everyone, for people on chosen companies, or for
   people in chosen positions. Steps saved before scopes existed have none,
   so they count as everyone. */
const scopeOf = (x) => {
  const scope = x && x.scope === "company" ? "company" : x && x.scope === "position" ? "position" : "all";
  const raw = Array.isArray(x && x.scopeValues) ? x.scopeValues : (Array.isArray(x && x.scope_values) ? x.scope_values : []);
  return { scope, scopeValues: raw.map((v) => String(v || "").trim()).filter(Boolean) };
};
const scopeWords = (x, coName) => {
  const sc = scopeOf(x);
  if (sc.scope === "company") return sc.scopeValues.length ? sc.scopeValues.map((id) => coName.get(id) || "company").join(", ") : "No company picked";
  if (sc.scope === "position") return sc.scopeValues.length ? sc.scopeValues.map((k) => deptLabel(k) || k).join(", ") : "No position picked";
  return "Everyone";
};
/* Stable key for a template step, so a person's copy of the step can be
   matched to the template one later without relying on its title alone. */
const stepKeyOf = (x) => {
  if (x && x.key) return String(x.key);
  const base = (x && x.side === "employee" ? "e" : "a") + ":" + String((x && x.title) || "").trim().toLowerCase();
  let h = 0;
  for (let i = 0; i < base.length; i++) h = (h * 31 + base.charCodeAt(i)) >>> 0;
  return "t" + h.toString(36);
};
/* Who a person is, for matching steps: the companies they are given under
   Access (none ticked means every company) and their position from Team. */
const whoOf = (email, team, rules) => {
  const em = String(email || "").toLowerCase();
  const row = (team || []).find((t) => String(t.email || "").toLowerCase() === em) || {};
  const rule = (rules || []).find((r) => String(r.email || "").toLowerCase() === em) || null;
  const ids = rule && Array.isArray(rule.company_ids) ? rule.company_ids : [];
  return { coIds: ids, allCos: !ids.length, dept: String(row.department || "").toLowerCase() };
};
const stepFor = (st, info) => {
  const sc = scopeOf(st);
  if (sc.scope === "company") return sc.scopeValues.length ? (info.allCos || sc.scopeValues.some((id) => info.coIds.indexOf(id) >= 0)) : false;
  if (sc.scope === "position") return !!info.dept && sc.scopeValues.indexOf(info.dept) >= 0;
  return true;
};

async function renderOnboarding(view, team) {
  const isBoss = state.myRole === "owner" || state.myRole === "admin";
  const myEmail = String(state.user.email || "").toLowerCase();
  const rows = await get("onboarding_tasks", { workspace_id: state.workspace.id }, { column: "position", asc: true });
  const tasks = rows.slice().sort((a, b) => (Number(a.position || 0) - Number(b.position || 0)) || String(a.created_at || "").localeCompare(String(b.created_at || "")));
  const dropCache = () => { Object.keys(state.cache).forEach((k) => { if (k.indexOf("onboarding_tasks") === 0) delete state.cache[k]; }); };
  const taxForms = await get("contractor_tax_forms", { workspace_id: state.workspace.id });
  const profiles = await get("staff_profiles", { workspace_id: state.workspace.id });
  const payrolls = await get("payroll_details", { workspace_id: state.workspace.id });
  const payrollOf = (email) => payrolls.find((p) => String(p.email || "").toLowerCase() === String(email || "").toLowerCase()) || null;
  const payOf = (email) => { const m = (team || []).find((x) => String(x.email || "").toLowerCase() === String(email || "").toLowerCase()); return m && m.pay_type ? String(m.pay_type) : ""; };
  const profOf = (email) => profiles.find((p) => String(p.email || "").toLowerCase() === String(email || "").toLowerCase()) || null;
  const byEmail = (email) => tasks.filter((t) => String(t.email || "").toLowerCase() === String(email || "").toLowerCase());
  const progress = (list) => (list.length ? list.filter((t) => t.status === "done").length + " of " + list.length + " done" : "no steps yet");
  const tagOf = (email) => String(email || "").replace(/[^a-zA-Z0-9@._-]/g, "");
  const tplRow = isBoss ? ((await get("onboarding_template", { workspace_id: state.workspace.id })) || [])[0] : null;
  const accRules = isBoss ? await get("access_rules", { workspace_id: state.workspace.id }) : [];
  const coNameMap = new Map(state.companies.map((x) => [x.id, x.name]));
  /* Saved workflow, one ordered list of admin and employee steps. Falls back
     to the built in flow when the template has never been saved. */
  const tplFlow = () => {
    const saved = tplRow && Array.isArray(tplRow.flow) && tplRow.flow.length ? tplRow.flow : null;
    const base = saved || ONBOARD_FLOW;
    return base.map((x) => {
      const gk = stepGuideKey(x.title);
      const codeG = gk ? guideForKey(gk) : null;
      const own = Array.isArray(x.guide) ? guideLinesOf(x) : null;
      const listed = picFallback(gk, x);
      const sc = scopeOf(x);
      return {
        key: stepKeyOf(x),
        scope: sc.scope,
        scopeValues: sc.scopeValues,
        side: x.side === "employee" ? "employee" : "admin",
        title: String(x.title || "").trim(),
        detail: String(x.detail || "").trim(),
        /* An emptied list falls back to the built in one, so the editor always shows
           exactly the steps the person sees. Use the tick box to hide the list. */
        guide: (own && own.length) ? own : (codeG ? codeG.steps.slice() : []),
        guideHidden: x.guideHidden === true || x.guide_hidden === true,
        pictures: listed.length ? listed : ((picsOffOf(x) || gk === "payroll") ? ["none"] : []),
      };
    }).filter((x) => x.title);
  };

  const stepRow = (t, canTick, idx, tint, noChip) => {
    const sc = t.side === "employee" ? "employee" : "admin";
    const sink = sc === "admin" ? "#16294A" : "#8a5a12";
    const pad = tint ? "9px 10px" : "9px 0";
    const wrap = tint ? `background:${sc === "admin" ? "#f3f7fc" : "#fbf7ee"};border:1px solid ${sc === "admin" ? "#c9d8ee" : "#ecd9b4"};border-radius:10px;margin-top:8px;` : "border-top:1px solid rgba(0,0,0,.08);";
    const chip = (tint && !noChip) ? `<span style="display:inline-block;padding:1px 7px;border-radius:999px;background:${sc === "admin" ? "#dbe7f7" : "#f3e3c3"};color:${sink};font-size:10px;font-weight:700;letter-spacing:.04em;text-transform:uppercase;flex:none">${sc === "admin" ? "Admin" : "Employee"}</span>` : "";
    if (isBoss && state.obEdit === t.id) {
      return `<div style="${tint ? "margin-top:8px;" : ""}padding:10px 0;border-top:1px solid #eef2f7" data-obeditrow="${esc(t.id)}">
        <input class="input" data-obetitle value="${esc(t.title || "")}" placeholder="Step title" style="width:100%" />
        <textarea class="input" data-obedetail rows="2" placeholder="Description shown under the step" style="width:100%;margin-top:6px">${esc(t.detail || "")}</textarea>
        <div style="display:flex;gap:8px;margin-top:8px">
          <button class="btn btn-primary" type="button" data-obesave="${esc(t.id)}">Save step</button>
          <button class="btn btn-ghost" type="button" data-obecancel>Cancel</button>
        </div>
      </div>`;
    }
    const gst = guideForStep(t);
    const g = (gst.steps.length || gst.previews.length) ? gst : null;
    const prEmail = String(t.email || myEmail || "").toLowerCase();
    const prStep = stepGuideKey(t.title) === "payroll" || /payroll details/i.test(String(t.title || ""));
    const num = idx == null ? "" : `<span style="display:inline-flex;align-items:center;justify-content:center;width:22px;height:22px;border-radius:50%;background:#fff;border:1px solid #e2e8f0;color:#16294A;font-size:12px;font-weight:700;flex:none">${idx + 1}</span>`;
    const doneStyle = t.status === "done" ? "text-decoration:line-through;color:#94a3b8" : "";
    const open = !!(state.obOpen && state.obOpen[t.id]);
    const canManage = canTick && isBoss;
    return `<div style="${wrap}">
      <div style="display:flex;gap:10px;align-items:flex-start;padding:${pad}">
        <input type="checkbox" data-obtick="${esc(t.id)}" ${t.status === "done" ? "checked" : ""} ${canTick ? "" : "disabled"} style="margin-top:3px;width:15px;height:15px;cursor:pointer;flex:none" />
        <div style="flex:1;min-width:0">
          <button type="button" data-obtog="${esc(t.id)}" style="all:unset;box-sizing:border-box;display:flex;gap:8px;align-items:center;width:100%;cursor:pointer">
            ${num}
            ${chip}
            <span style="font-weight:600;${doneStyle}">${esc(t.title)}</span>
            ${t.detail ? "" : `<span class="mini" style="font-style:italic">no description</span>`}
            <span class="mini" style="margin-left:auto;white-space:nowrap;flex:none">${open ? "Close" : "Open"} &#8250;</span>
          </button>
          ${open ? `<div style="margin-top:6px">
            <div class="mini" style="line-height:1.55">${t.detail ? stepDetailHtml(t.detail) : "No description yet. Use Edit to add one."}</div>
            ${t.status === "done" && t.done_by ? `<div class="mini" style="margin-top:2px">Ticked by ${esc(t.done_by)}</div>` : ""}
            ${prStep ? payrollPanelHtml(payrollOf(prEmail), prEmail, !!(isBoss && prEmail !== myEmail), t.id, payOf(prEmail)) : ""}
            ${g ? `<div style="margin-top:10px">
              <div data-obpanel style="border:1px solid #e6ebf3;border-radius:12px;padding:14px;background:#fff">
                <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(260px,1fr));gap:18px">
                  ${g.steps.length ? `<div>
                    <div class="mini" style="text-transform:uppercase;letter-spacing:.04em;font-weight:600;margin-bottom:8px">Do this</div>
                    <ol style="margin:0;padding-left:18px;display:grid;gap:7px;font-size:14px;line-height:1.5">${g.steps.map((x) => `<li>${linkify(x)}</li>`).join("")}</ol>
                  </div>` : ""}
                  ${gst.previews.length ? `<div>
                    <div class="mini" style="text-transform:uppercase;letter-spacing:.04em;font-weight:600;margin-bottom:8px">How it should look${prStep ? " (example only)" : ""}${gst.previews.length > 1 ? " (" + gst.previews.length + " pictures)" : ""}</div>
                    <div style="display:grid;gap:14px">${gst.previews.join("")}</div>
                  </div>` : ""}
                </div>
              </div>
            </div>` : ""}
            ${canManage ? `<div style="display:flex;gap:14px;margin-top:10px;align-items:center;flex-wrap:wrap"><button class="link-btn" type="button" data-obedit="${esc(t.id)}">Edit</button><button class="link-btn" type="button" data-obdel="${esc(t.id)}">Remove</button>${idx > 0 ? `<button class="link-btn" type="button" data-obup="${esc(t.id)}" title="Move up">&#8593; Move up</button>` : ""}${idx != null && idx < byEmail(t.email).length - 1 ? `<button class="link-btn" type="button" data-obdn="${esc(t.id)}" title="Move down">&#8595; Move down</button>` : ""}</div>` : ""}
          </div>` : ""}
        </div>
      </div>
    </div>`;
  };

  const wireObTog = () => {
    view.querySelectorAll("[data-obtog]").forEach((b) => b.addEventListener("click", async () => {
      state.obOpen = state.obOpen || {};
      if (state.obOpen[b.dataset.obtog]) delete state.obOpen[b.dataset.obtog]; else state.obOpen[b.dataset.obtog] = 1;
      await renderView();
    }));
  };

  const wireOpens = () => {
    view.querySelectorAll("[data-obopen]").forEach((b) => b.addEventListener("click", () => {
      const panel = b.parentElement.querySelector("[data-obpanel]");
      if (!panel) return;
      const opening = panel.classList.contains("hide");
      panel.classList.toggle("hide", !opening);
      const lbl = b.querySelector("[data-obmore]");
      if (lbl) lbl.innerHTML = opening ? "Hide &rsaquo;" : "How it should look &rsaquo;";
    }));
  };

  const wireTicks = () => {
    view.querySelectorAll("[data-obtick]").forEach((b) => b.addEventListener("change", async () => {
      const done = b.checked;
      b.disabled = true;
      const { error } = await db.from("onboarding_tasks").update({
        status: done ? "done" : "open",
        done_at: done ? new Date().toISOString() : null,
        done_by: done ? (state.user.email || null) : null,
        updated_at: new Date().toISOString(),
      }).eq("id", b.dataset.obtick);
      b.disabled = false;
      if (error) { b.checked = !done; toast(error.message); return; }
      dropCache();
      await renderView();
    }));
  };

  /* The signature block: five fields, then the card built from them, then
     Copy signature. The photo is squared off and uploaded by the app, so no
     one has to collect photos or phone numbers by hand. */
  const sigOwnHtml = (prof, dft, bare) => `<div class="sec">${bare ? "" : `<div class="sec-head"><h2>Your email signature</h2><span class="mini">Built from your details, then copied into Gmail</span></div>`}
    <div class="card">
      <div class="mini">Fill this in once and the card below is built from it. Copy signature puts it on the clipboard as formatted text, ready to paste in the signature box of your work address in Gmail. The guide on the Add the standard email signature step has the whole setup, including adding the work address in Gmail.</div>
      <div style="margin-top:12px">${sigFormHtml(prof, dft)}</div>
      <div style="display:flex;gap:10px;align-items:center;margin-top:12px;flex-wrap:wrap">
        <button class="btn btn-primary" type="button" data-sgsave>Save my details</button>
        <span class="mini">${prof && prof.photo_url ? "Photo on file." : "A clear square photo works best."}</span>
      </div>
      <div style="margin-top:16px;overflow-x:auto">${sigCardHtml(prof || { full_name: dft.name, title: dft.title, work_email: dft.work, booking_url: dft.book })}</div>
      <div style="display:flex;gap:10px;align-items:center;margin-top:12px;flex-wrap:wrap">
        <button class="btn" type="button" data-sgcopy>Copy signature</button>
        <span class="mini">Then paste it in Gmail: Settings, Accounts and Import, Send mail as, edit info, Signature.</span>
      </div>
    </div></div>`;

  const wireSig = (email, existing) => {
    const val = (k) => String((view.querySelector('[data-sg="' + k + '"]') || {}).value || "").trim();
    const save = async () => {
      const patch = {
        full_name: val("full_name") || null,
        title: val("title") || SIG.role,
        work_email: val("work_email") || null,
        phone: val("phone") || null,
        linkedin: val("linkedin") || null,
        booking_url: val("booking_url") || null,
        updated_at: new Date().toISOString(),
      };
      const id = existing && existing.id ? existing.id : ((window.crypto && crypto.randomUUID) ? crypto.randomUUID() : "00000000-0000-4000-8000-" + String(Date.now()).slice(-12));
      const fileEl = view.querySelector("[data-sgphoto]");
      const file = fileEl && fileEl.files && fileEl.files[0];
      if (file) {
        try { const up = await sigPhoto(file, id); patch.photo_url = up.url; patch.photo_path = up.path; }
        catch (e) { toast(e && e.message ? e.message : "The photo did not upload."); }
      }
      let rec = null;
      if (existing && existing.id) {
        const { data, error } = await db.from("staff_profiles").update(patch).eq("id", existing.id).select().single();
        if (error) { toast(error.message); return null; }
        rec = data;
      } else {
        const { data, error } = await db.from("staff_profiles").insert(Object.assign({ id: id, workspace_id: state.workspace.id, email: email }, patch)).select().single();
        if (error) { toast(error.message); return null; }
        rec = data;
      }
      Object.keys(state.cache).forEach((k) => { if (k.indexOf("staff_profiles") === 0) delete state.cache[k]; });
      return rec;
    };
    view.querySelectorAll("[data-sgsave]").forEach((b) => b.addEventListener("click", async () => {
      b.disabled = true;
      const rec = await save();
      if (rec) { toast("Saved."); existing = rec; await renderView(); }
      else b.disabled = false;
    }));
    view.querySelectorAll("[data-sgcopy]").forEach((b) => b.addEventListener("click", async () => {
      b.disabled = true;
      let rec = existing;
      if (view.querySelector('[data-sg="phone"]')) { rec = await save(); if (!rec) { b.disabled = false; return; } existing = rec; }
      if (rec) await sigCopy(sigCardHtml(rec));
      b.disabled = false;
      if (view.querySelector('[data-sg="phone"]')) await renderView();
    }));
  };

  /* An employee sees their own list only, with no admin side and no way to add or remove steps. */
  if (!isBoss) {
    const mine = byEmail(myEmail).filter((t) => t.side === "employee");
    const myProf = profOf(myEmail);
    const myDft = sigDefaults(myEmail, team);
    const myTax = taxForms.filter((f) => String(f.email || "").toLowerCase() === myEmail);
    const myDocs = myTax.some((f) => (TAX_FORMS[f.form_code] || {}).doc);
    const myTaxHtml = myTax.length
      ? `<div class="sec"><div class="sec-head"><h2>${myDocs ? "Your forms to sign" : "Your tax form"}</h2><span class="mini">${myTax.every((f) => f.status === "signed") ? "signed" : "fill in and sign"}</span></div>${myTax.map((f) => taxFormPanelHtml(f, false)).join("")}<div class="stat-sub">${myDocs ? "Read each document, fill in the fields, draw your signature, then sign. The signed copy is kept on file." : "Where you work decides the form. Fill in the fields, draw your signature, then sign. The signed copy is kept on file."}</div></div>`
      : "";
    const myTab = state.empTab === "signature" ? "signature" : "onboarding";
    const obSec = `<div class="sec"><div class="sec-head"><h2>Your onboarding</h2><span class="mini">${esc(progress(mine))}</span></div>
      ${mine.length
        ? `<div class="card" style="padding:12px 16px 16px">${mine.map((t, i) => stepRow(t, true, i, true, true)).join("")}</div>
           <div class="stat-sub">Work down the list one step at a time. Click a step to see the instructions and how it should look, then tick it when it is done.</div>`
        : `<div class="empty">Nothing on your list yet. The steps appear here as soon as your account is set up.</div>`}
    </div>`;
    view.innerHTML = `<div class="tabs" style="margin:0 0 14px">${[["onboarding", "Onboarding"], ["signature", "Email signature"]].map((t) => `<button class="tab${myTab === t[0] ? " on" : ""}" type="button" data-emptab="${t[0]}">${esc(t[1])}</button>`).join("")}</div>
      <div data-emptabpanel="onboarding" class="${myTab === "onboarding" ? "" : "hide"}">${obSec}</div>
      <div data-emptabpanel="signature" class="${myTab === "signature" ? "" : "hide"}">${sigOwnHtml(myProf, myDft, true)}</div>
      ${myTaxHtml}`;
    view.querySelectorAll("[data-emptab]").forEach((b) => b.addEventListener("click", () => {
      state.empTab = b.dataset.emptab;
      view.querySelectorAll("[data-emptab]").forEach((x) => x.classList.toggle("on", x.dataset.emptab === state.empTab));
      view.querySelectorAll("[data-emptabpanel]").forEach((pn) => pn.classList.toggle("hide", pn.dataset.emptabpanel !== state.empTab));
    }));
    wireTicks();
    wireOpens();
    wireObTog();
    wireSig(myEmail, myProf);
    wireTaxForms(view, myTax, team);
    wirePayroll(view);
    return;
  }

  const people = team.filter((t) => (t.status === "active" || t.status === "invited") && t.role !== "owner").slice().sort((a, b) => String(a.email).localeCompare(String(b.email)));
  const adminLeft = tasks.filter((t) => t.side === "admin" && t.status !== "done").length;
  const empLeft = tasks.filter((t) => t.side === "employee" && t.status !== "done").length;
  const started = people.filter((p) => byEmail(p.email).length);
  const finished = started.filter((p) => byEmail(p.email).every((t) => t.status === "done")).length;

  const ownProf = profOf(myEmail);
  const ownDft = sigDefaults(myEmail, team);

  /* One combined list per person: admin and employee steps in the order they
     happen, each on its own colour. Every step ticks on its own, so the
     employee's early steps count even while later admin steps wait. */
  const flowBlock = (list, tag) => {
    const sorted = list.slice().sort((x, y) => (Number(x.position || 0) - Number(y.position || 0)) || String(x.created_at || "").localeCompare(String(y.created_at || "")));
    const aN = sorted.filter((t) => t.side !== "employee").length;
    const eN = sorted.length - aN;
    return `<div style="margin-top:14px">
      <div class="mini" style="text-transform:uppercase;letter-spacing:.04em;font-weight:600;color:#16294A">Onboarding workflow <span style="text-transform:none;letter-spacing:0;font-weight:400;color:#64748b">${esc(progress(sorted))} · ${aN} admin steps, ${eN} employee steps</span></div>
      ${sorted.length ? sorted.map((t, i) => stepRow(t, true, i, true)).join("") : `<div class="mini" style="padding:8px 0">No steps yet.</div>`}
      <div style="display:flex;gap:8px;margin-top:12px;flex-wrap:wrap;align-items:center">
        <select class="input" data-obnewside="${esc(tag)}" style="max-width:150px;background:#fff"><option value="admin">Admin step</option><option value="employee">Employee step</option></select>
        <input class="input" data-obnew="${esc(tag)}:new" placeholder="Step title" style="flex:1;min-width:170px;background:#fff" />
        <input class="input" data-obnewd="${esc(tag)}:new" placeholder="Description (optional)" style="flex:2;min-width:200px;background:#fff" />
        <button class="btn" type="button" data-obadd="${esc(tag)}:new">Add step</button>
      </div>
    </div>`;
  };

  const personCard = (p) => {
    const mine = byEmail(p.email);
    const tag = tagOf(p.email);
    const adminT = mine.filter((t) => t.side === "admin");
    const empT = mine.filter((t) => t.side === "employee");
    const allDone = mine.length && mine.every((t) => t.status === "done");
    const pOpen = !!(state.obPc && state.obPc[p.email]);
    return `<div class="card" style="margin-bottom:14px">
      <div style="display:flex;justify-content:space-between;align-items:flex-start;gap:12px;flex-wrap:wrap">
        <div>
          <div style="font-size:15px;font-weight:640">${esc(p.name || String(p.email).split("@")[0])}</div>
          <div class="mini">${esc(p.email)} · ${esc(p.role || "member")} · ${esc(p.status || "invited")}</div>
        ${mine.length ? `<div class="mini" style="margin-top:3px">Admin ${adminT.filter((t) => t.status === "done").length} of ${adminT.length} · Employee ${empT.filter((t) => t.status === "done").length} of ${empT.length}</div>` : ""}
          ${(() => { const pf = profOf(p.email); return `<div class="mini" style="margin-top:4px">Signature: ${pf && pf.phone ? `ready${pf.photo_url ? " with photo" : " (no photo yet)"} <button class="link-btn" type="button" data-sgcopyemail="${esc(p.email)}">Copy signature</button>` : "waiting for the person to add their phone and photo"}</div>`; })()}
          ${(() => { const pr = payrollOf(p.email); return `<div class="mini" style="margin-top:4px">Payroll: ${pr ? (pr.status === "submitted" ? "submitted " + esc(prDay(pr.submitted_at || pr.updated_at)) : "draft saved " + esc(prDay(pr.updated_at))) : "waiting for the person to fill the payroll step"}</div>`; })()}
        </div>
        <div style="display:flex;gap:10px;align-items:center;flex-wrap:wrap">${mine.length
          ? `<span class="pill ${allDone ? "green" : "amber"}">${esc(allDone ? "all steps done" : progress(mine))}</span>`
          : `<button class="btn btn-primary" type="button" data-obseed="${esc(tag)}">Start workflow</button>`}
          <button class="link-btn" type="button" data-obacc>Set access</button>
          ${mine.length ? `<button class="link-btn" type="button" data-obpc="${esc(p.email)}">${pOpen ? "Collapse steps &#8249;" : "Expand steps &#8250;"}</button>` : ""}</div>
      </div>
      <div data-pcbody class="${pOpen ? "" : "hide"}">
      ${mine.length
        ? flowBlock(mine, tag)
        : `<div class="mini" style="margin-top:10px">Start the workflow to add the standard admin and employee steps.</div>`}
      </div>
    </div>`;
  };

  const taxList = taxForms.slice().sort((a, b) => String(a.name || a.email).localeCompare(String(b.name || b.email)));
  const taxOpenRec = taxList.find((f) => f.id === state.taxOpen);
  const taxCard = (f) => {
    const fd = TAX_FORMS[f.form_code] || {};
    return `<div class="card" style="display:flex;justify-content:space-between;gap:12px;align-items:center;margin-bottom:10px">
      <div>
        <div style="font-weight:600">${esc(f.name || f.email)} <span class="pill">${esc(fd.label || f.form_code)}</span> <span class="pill ${f.status === "signed" ? "green" : "amber"}">${f.status === "signed" ? "signed" : "not signed"}</span></div>
        <div class="mini">${esc(f.email)}${fd.doc ? " · " + esc(fd.sub) : " · works from " + esc(taxPlace(f))}</div>
      </div>
      <button class="link-btn" type="button" data-tfopenrec="${esc(f.id)}">${state.taxOpen === f.id ? "Hide" : (fd.doc ? "Open schedule" : "Open form")}</button>
    </div>`;
  };
  const taxSecHtml = `<div class="sec"><div class="sec-head"><h2>Tax forms and Schedule C</h2><span class="mini">W-9 in the United States, W-8BEN everywhere else, Schedule C for anyone handling customer data</span></div>
      ${taxOpenRec ? taxFormPanelHtml(taxOpenRec) : ""}
      <div class="card">
        <div class="tf-add">
          <input class="input" id="tfName" placeholder="Full name" />
          <input class="input" id="tfEmail" placeholder="name@email.com" />
          <select class="input" id="tfCountry">${TAX_COUNTRIES.map((c) => `<option value="${esc(c[0])}">${esc(c[1])}</option>`).join("")}</select>
          <select class="input" id="tfState">${US_STATES.map((s) => `<option value="${esc(s[0])}">${esc(s[1])}</option>`).join("")}</select>
          <button class="btn btn-primary" type="button" id="tfCreate">Create form</button>
        </div>
        <div class="mini" style="margin-top:8px">Pick the country they work from. In the United States pick the state too: the form is a W-9 with a U.S. Taxpayer Identification Number. Anywhere else it is a W-8BEN. Only that person can fill in and sign the form: they open Business OS with their own email and find it at the top of Onboarding. You create the form here and follow its status.</div>
      </div>
      <div class="card">
        <div class="tf-add">
          <input class="input" id="scName" placeholder="Full name" />
          <input class="input" id="scEmail" placeholder="name@email.com" />
          <button class="btn btn-primary" type="button" id="scCreate">Request Schedule C</button>
        </div>
        <div class="mini" style="margin-top:8px">Schedule C is the data processing and information security schedule. Send it to anyone who will handle sensitive customer personal information: they open it at the top of Onboarding, read it, sign it, and the signed PDF is filed here. It sits alongside the tax form, so a person can have both.</div>
      </div>
      ${taxList.length ? taxList.map(taxCard).join("") : `<div class="empty">No contractor tax forms yet.</div>`}
    </div>`;
  /* Template tab: one ordered workflow list. The Admin / Employee tag on each
     step switches its side, the arrows move it, and the numbers follow. */
  const uploadStepPic = async (file) => {
    const ext = (String(file.name || "image").split(".").pop() || "png").toLowerCase().replace(/[^a-z0-9]/g, "").slice(0, 5) || "png";
    const path = state.workspace.id + "/step-" + Date.now() + "-" + Math.random().toString(36).slice(2, 8) + "." + ext;
    const up = await db.storage.from("onboarding-pictures").upload(path, file, { contentType: file.type || "image/png" });
    if (up.error) return { error: up.error.message };
    return { url: db.storage.from("onboarding-pictures").getPublicUrl(path).data.publicUrl };
  };
  const picImgHtml = (url) => `<img src="${esc(url)}" alt="How it should look" style="display:block;width:100%;max-width:560px;border:1px solid #e2e8f0;border-radius:10px" />`;
  const picName = (v) => (/^https?:/i.test(String(v || "")) ? "Uploaded picture" : ((guideForKey(v) || {}).label || String(v || "")) + " (built in picture)");
  const tplPicOpts = () => `<option value="">Add a picture from the built in set...</option>` + ONBOARD_GUIDE.map((g) => `<option value="${esc(g.key)}">${esc(g.label)}</option>`).join("");
  const tplPicsHtml = (list) => (list || []).length ? `<div style="display:grid;gap:6px">${list.map((v, n) => `<div style="display:flex;gap:10px;align-items:center;justify-content:space-between;border:1px solid #e2e8f0;border-radius:8px;padding:6px 10px;background:#fff">
      <span style="font-size:13px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${n + 1}. ${esc(picName(v))}</span>
      <span style="display:flex;gap:10px;flex:none;white-space:nowrap">
        ${n > 0 ? `<button class="link-btn" type="button" data-tplpicup="${n}">Move up</button>` : ""}
        ${n < (list || []).length - 1 ? `<button class="link-btn" type="button" data-tplpicdn="${n}">Move down</button>` : ""}
        <button class="link-btn" type="button" data-tplpicrm="${n}">Remove</button>
      </span>
    </div>`).join("")}</div>` : `<div class="mini">No picture on this step yet.</div>`;
  const tplPicPrev = (list) => {
    const cards = (list || []).map((v, n) => {
      const h = picHtmlFor(v);
      if (!h) return "";
      return `<div style="border:1px solid #e2e8f0;border-radius:10px;overflow:hidden;background:#fff">
        <div style="display:flex;justify-content:space-between;align-items:center;gap:10px;padding:6px 10px;background:#f8fafc;border-bottom:1px solid #e2e8f0">
          <span style="font-size:12px;font-weight:600;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${n + 1}. ${esc(picName(v))}</span>
          <span style="display:flex;gap:10px;flex:none;white-space:nowrap">
            ${n > 0 ? `<button class="link-btn" type="button" data-tplpicup="${n}">Move up</button>` : ""}
            ${n < (list || []).length - 1 ? `<button class="link-btn" type="button" data-tplpicdn="${n}">Move down</button>` : ""}
            <button class="link-btn" type="button" data-tplpicdel="${n}" style="color:#b42318">Delete picture</button>
          </span>
        </div>
        <div style="padding:10px">${h}</div>
      </div>`;
    }).filter(Boolean);
    return cards.length ? `<div style="display:grid;gap:14px">${cards.join("")}</div>` : "";
  };
  const guideRows = (lines) => Math.min(9, Math.max(3, (lines || 0) + 1));
  const tplRowHtml = (x, i) => {
    const side = x.side === "employee" ? "employee" : "admin";
    const gl = (Array.isArray(x.guide) && x.guide.length) ? x.guide : (typeof x.guideText === "string" ? x.guideText.split(/\r?\n/).map((y) => y.trim()).filter(Boolean) : (Array.isArray(x.guide) ? x.guide : []));
    const bg = side === "admin" ? "#f3f7fc" : "#fbf7ee";
    const bd = side === "admin" ? "#c9d8ee" : "#ecd9b4";
    const ink = side === "admin" ? "#16294A" : "#8a5a12";
    const sc = scopeOf(x);
    const chipOf = (val, label) => {
      const on = sc.scopeValues.indexOf(val) >= 0;
      return `<button type="button" data-tplscopval="${esc(val)}" style="all:unset;box-sizing:border-box;cursor:pointer;padding:3px 10px;border-radius:999px;border:1px solid ${on ? "#16294A" : bd};background:${on ? "#16294A" : "#fff"};color:${on ? "#fff" : ink};font-size:12px;font-weight:600">${esc(label)}</button>`;
    };
    const scopeChips = sc.scope === "company" ? state.companies.map((c) => chipOf(c.id, c.name)) : sc.scope === "position" ? DEPTS.map((d) => chipOf(d.key, d.label)) : [];
    const scopeValsHtml = scopeChips.length ? scopeChips.join("") : `<span class="mini">${sc.scope === "company" ? "Pick at least one company." : sc.scope === "position" ? "Pick at least one position." : "Shown on every person's list."}</span>`;
    return `<div data-tplrow data-side="${side}" style="background:${bg};border:1px solid ${bd};border-radius:10px;margin-top:8px">
      <div style="display:flex;gap:8px;align-items:center;padding:9px 10px">
        <span style="display:inline-flex;align-items:center;justify-content:center;width:22px;height:22px;border-radius:50%;background:#fff;border:1px solid ${bd};color:${ink};font-size:12px;font-weight:700;flex:none">${i + 1}</span>
        <button type="button" data-tplside title="Switch between admin and employee" style="all:unset;box-sizing:border-box;flex:none;cursor:pointer;padding:2px 8px;border-radius:999px;background:#fff;border:1px solid ${bd};color:${ink};font-size:10px;font-weight:700;letter-spacing:.04em;text-transform:uppercase">${side === "admin" ? "Admin" : "Employee"}</button>
        <span class="mini" data-tplprevwho title="Who this step is for" style="flex:none;white-space:nowrap;padding:2px 8px;border-radius:999px;background:#fff;border:1px solid ${bd};color:${ink}">${esc(scopeWords(x, coNameMap))}</span>
        <button type="button" data-tpltog style="all:unset;box-sizing:border-box;flex:1;min-width:0;display:flex;gap:10px;align-items:center;cursor:pointer">
          <span style="flex:1;min-width:0;display:block">
            <span style="display:block;font-weight:600;overflow:hidden;text-overflow:ellipsis;white-space:nowrap" data-tplprevtitle>${esc(x.title || "Untitled step")}</span>
            <span class="mini" style="display:block;overflow:hidden;text-overflow:ellipsis;white-space:nowrap" data-tplprevdetail>${esc(x.detail || "No description")}</span>
          </span>
          <span class="mini" data-tpltoglbl style="flex:none;white-space:nowrap">${x.open ? "Close &#8250;" : "Open &#8250;"}</span>
        </button>
        <button class="link-btn" type="button" data-tplup style="flex:none" title="Move up">&#8593;</button>
        <button class="link-btn" type="button" data-tpldown style="flex:none" title="Move down">&#8595;</button>
        <button class="link-btn" type="button" data-tplrm style="flex:none">Remove</button>
      </div>
      <div class="${x.open ? "" : "hide"}" data-tplbody style="padding:0 10px 12px">
        <div style="display:grid;gap:6px">
          <div>
            <div class="mini" style="margin-bottom:6px">Who this step is for: everyone, or only people on chosen companies or in chosen positions</div>
            <select class="input" data-tplscope style="max-width:290px">
              <option value="all"${sc.scope === "all" ? " selected" : ""}>Everyone in the team</option>
              <option value="company"${sc.scope === "company" ? " selected" : ""}>Only people on chosen companies</option>
              <option value="position"${sc.scope === "position" ? " selected" : ""}>Only people in chosen positions</option>
            </select>
            <div data-tplscopevals style="display:flex;gap:8px;flex-wrap:wrap;margin-top:8px">${scopeValsHtml}</div>
          </div>
          <input class="input" data-tpltitle value="${esc(x.title)}" placeholder="Step title" />
          <textarea class="input" data-tpldetail rows="2" placeholder="Description shown under the step">${esc(x.detail)}</textarea>
          <div class="mini" style="margin-top:2px">Do this list, one step per line. If it is empty the built in list is shown here and to the person. To hide the list, untick the box below.</div>
          <textarea class="input" data-tplguide rows="${guideRows(gl.length)}" placeholder="One step per line">${esc(gl.join("\n"))}</textarea>
          <label style="display:flex;gap:8px;align-items:center;font-size:13px;cursor:pointer"><input type="checkbox" data-tplguideshow ${x.guideHidden ? "" : "checked"} style="width:15px;height:15px;flex:none" /> Show this Do this list on the person's step</label>
          ${gl.length ? "" : `<button class="link-btn" type="button" data-tplguidefill style="justify-self:start">Fill this box with the built in list for this step</button>`}
          <div class="mini" style="margin-top:4px">How it should look, up to ${MAX_STEP_PICS} pictures on this step</div>
          <div data-tplpics>${tplPicsHtml(stepPicsOf(x) || [])}</div>
          <select class="input" data-tplpicadd>${tplPicOpts()}</select>
          <div style="display:flex;gap:10px;align-items:center;flex-wrap:wrap;margin-top:2px">
            <input type="file" data-tplpicfile accept="image/*" style="font-size:12px" />
            <span class="mini" data-tplpicmsg>Or upload your own picture: PNG or JPG, up to 10 MB. You can also paste an image here.</span>
          </div>
          <div data-tplpicprev>${tplPicPrev(stepPicsOf(x) || [])}</div>
        </div>
      </div>
    </div>`;
  };
  const tplFlowList = tplFlow();
  const tplHtml = `<div class="sec"><div class="card">
        <div class="mini">One workflow: your admin steps and the new hire's employee steps in the order they happen. Admin steps are blue, employee steps are gold. Click the Admin or Employee tag to switch a step, use the arrows to move it, then save. Open a step to change its title, its description, the numbered Do this list (one step per line, with a tick box to hide it from the person) and the pictures beside it, up to 6 per step, picked from the built in set or uploaded from your device. Each step can be for everyone, or only for people on chosen companies or in chosen positions: open a step and use Who this step is for. Apply to everyone refreshes each person's list with the steps that fit their company and position, and any step you added by hand to one person stays on their list.</div>
        <div style="margin-top:12px;display:flex;gap:10px;align-items:center;flex-wrap:wrap">
          <span class="mini" style="text-transform:uppercase;letter-spacing:.04em;font-weight:600;color:#16294A">Onboarding workflow</span>
          <span class="mini">${tplFlowList.length} steps · ${tplFlowList.filter((x) => x.side === "admin").length} admin · ${tplFlowList.filter((x) => x.side === "employee").length} employee</span>
        </div>
        <div data-tplrows>${tplFlowList.map((x, i) => tplRowHtml(x, i)).join("")}</div>
        <button class="btn btn-ghost" type="button" data-tpladd style="margin-top:10px">Add step</button>
        <div style="display:flex;gap:10px;margin-top:14px;flex-wrap:wrap;align-items:center">
          <button class="btn btn-primary" type="button" id="tplSave">Save as template</button>
          <button class="btn btn-ghost" type="button" id="tplApply">Apply to everyone</button>
          <span class="mini" id="tplMsg"></span>
        </div>
      </div></div>`;
  const obTabs = [["template", "Workflow template"], ["people", "People " + n0(people.length)], ["forms", "Contractor forms " + n0(taxList.length)]];
  const obTab = obTabs.some((x) => x[0] === state.obTab) ? state.obTab : "template";
  view.innerHTML = `<div class="grid g4">
      ${kpi("Onboarding started", n0(started.length), started.length ? n0(finished.length) + " fully set up" : "No one started yet")}
      ${kpi("Admin steps left", n0(adminLeft), "The setup work on your side")}
      ${kpi("Employee steps left", n0(empLeft), "What each person ticks off")}
      ${kpi("People on the team", n0(people.length), "Onboarded one at a time")}
    </div>
    <div class="sec"><div class="sec-head"><h2>Start onboarding</h2><span class="mini">Reserves the seat and adds both checklists</span></div>
      <div class="card">
        <div style="display:flex;gap:10px;flex-wrap:wrap;align-items:center">
          <input class="input" id="obName" placeholder="Full name" style="max-width:200px" />
          <input class="input" id="obEmail" type="email" placeholder="name@agiele.com" style="max-width:240px" />
          <button class="btn btn-primary" id="obStart" type="button">Start onboarding</button>
        </div>
        <div id="obMsg" class="stat-sub" style="margin-top:10px">Adds the person to Team as an invited member, seeds the onboarding workflow, admin and employee steps mixed in order, and emails their invite from clientsuccess@agiele.com straight away. Their sections and companies are set under Access.</div>
      </div></div>
    ${sigOwnHtml(ownProf, ownDft)}
    <div class="tabs" style="margin:20px 0 22px">${obTabs.map((t) => `<button class="tab${obTab === t[0] ? " on" : ""}" type="button" data-obtab="${t[0]}">${esc(t[1])}</button>`).join("")}</div>
    <div data-obtabpanel="template" class="${obTab === "template" ? "" : "hide"}">${tplHtml}</div>
    <div data-obtabpanel="people" class="${obTab === "people" ? "" : "hide"}">
      <div class="sec"><div class="sec-head"><h2>People</h2><span class="mini">The workflow in order, admin steps in blue and employee steps in gold. Each step ticks on its own. Click a step to open it.</span></div>
        ${people.length ? people.map(personCard).join("") : `<div class="empty">No one on this plan yet.</div>`}
        <div class="card"><div class="mini">Admin steps are yours to do. Employee steps are for the new hire to tick in their own login, under Onboarding. A member only ever sees their own steps, never the admin ones.</div></div>
      </div>
    </div>
    <div data-obtabpanel="forms" class="${obTab === "forms" ? "" : "hide"}">${taxSecHtml}</div>`;

  const seedFor = async (email) => {
    const info = whoOf(email, team, accRules);
    const flowNow = tplFlow().filter((s) => stepFor(s, info));
    if (!flowNow.length) return { error: { message: "No template step fits this person yet. Set their position under Team, or give them their companies under Access, then try again." } };
    const seed = flowNow.map((s, i) => ({ workspace_id: state.workspace.id, email, side: s.side, title: s.title, detail: s.detail || null, guide: s.guide && s.guide.length ? s.guide : null, guide_hidden: !!s.guideHidden, pictures: (s.pictures || []).slice(0, MAX_STEP_PICS), position: i, tpl_key: s.key }));
    return await db.from("onboarding_tasks").insert(seed);
  };

  view.querySelectorAll("[data-obacc]").forEach((b) => b.addEventListener("click", () => { location.hash = "access/" + (state.slug || (state.companies[0] ? state.companies[0].slug : "")); }));
  view.querySelectorAll("[data-obseed]").forEach((b) => b.addEventListener("click", async () => {
    b.disabled = true;
    const { error } = await seedFor(b.dataset.obseed);
    b.disabled = false;
    if (error) { toast(error.message); return; }
    dropCache();
    toast("Standard steps added.");
    await renderView();
  }));

  view.querySelectorAll("[data-obadd]").forEach((b) => b.addEventListener("click", async () => {
    const parts = b.dataset.obadd.split(":");
    const email = parts[0];
    const sideSel = view.querySelector('[data-obnewside="' + parts[0] + '"]');
    const side = parts[1] === "new" ? ((sideSel && sideSel.value) === "employee" ? "employee" : "admin") : parts[1];
    const input = view.querySelector('[data-obnew="' + b.dataset.obadd + '"]');
    const dinput = view.querySelector('[data-obnewd="' + b.dataset.obadd + '"]');
    const title = ((input && input.value) || "").trim();
    const detail = ((dinput && dinput.value) || "").trim();
    if (!title) { toast("Write the step first."); return; }
    b.disabled = true;
    const pos = byEmail(email).reduce((m, t) => Math.max(m, Number(t.position || 0) + 1), 0);
    const { error } = await db.from("onboarding_tasks").insert({ workspace_id: state.workspace.id, email, side, title, detail: detail || null, position: pos });
    b.disabled = false;
    if (error) { toast(error.message); return; }
    dropCache();
    await renderView();
  }));

  view.querySelectorAll("[data-obdel]").forEach((b) => b.addEventListener("click", async () => {
    const { error } = await db.from("onboarding_tasks").delete().eq("id", b.dataset.obdel);
    if (error) { toast(error.message); return; }
    dropCache();
    await renderView();
  }));

  /* Move one of a person's steps one place up or down, then number that
     person's list 1..n so the saved order matches what is on screen. */
  const moveStep = async (id, dir) => {
    const t = tasks.find((x) => String(x.id) === String(id));
    if (!t) return;
    const list = byEmail(t.email).slice().sort((x, y) => (Number(x.position || 0) - Number(y.position || 0)) || String(x.created_at || "").localeCompare(String(y.created_at || "")));
    const i = list.findIndex((x) => String(x.id) === String(id));
    const j = i + dir;
    if (i < 0 || j < 0 || j >= list.length) return;
    const sw = list[i]; list[i] = list[j]; list[j] = sw;
    for (let k = 0; k < list.length; k++) {
      if (Number(list[k].position || 0) === k + 1) continue;
      const { error } = await db.from("onboarding_tasks").update({ position: k + 1 }).eq("id", list[k].id);
      if (error) { toast(error.message); return; }
    }
    dropCache();
    await renderView();
  };

  view.querySelectorAll("[data-obup],[data-obdn]").forEach((b) => b.addEventListener("click", async () => {
    const id = b.dataset.obup || b.dataset.obdn;
    await moveStep(id, b.dataset.obup ? -1 : 1);
  }));

  view.querySelectorAll("[data-obtab]").forEach((b) => b.addEventListener("click", () => {
    state.obTab = b.dataset.obtab;
    view.querySelectorAll("[data-obtab]").forEach((x) => x.classList.toggle("on", x.dataset.obtab === state.obTab));
    view.querySelectorAll("[data-obtabpanel]").forEach((pn) => pn.classList.toggle("hide", pn.dataset.obtabpanel !== state.obTab));
  }));
  wireObTog();
  view.querySelectorAll("[data-obpc]").forEach((b) => b.addEventListener("click", () => {
    state.obPc = state.obPc || {};
    const email = b.dataset.obpc;
    const opening = !state.obPc[email];
    if (opening) state.obPc[email] = 1; else delete state.obPc[email];
    const card = b.closest(".card");
    const body = card ? card.querySelector("[data-pcbody]") : null;
    if (body) body.classList.toggle("hide", !opening);
    b.innerHTML = opening ? "Collapse steps &#8249;" : "Expand steps &#8250;";
  }));
  view.querySelectorAll("[data-obedit]").forEach((b) => b.addEventListener("click", () => { state.obEdit = b.dataset.obedit; renderView(); }));
  view.querySelectorAll("[data-obecancel]").forEach((b) => b.addEventListener("click", () => { state.obEdit = null; renderView(); }));
  view.querySelectorAll("[data-obesave]").forEach((b) => b.addEventListener("click", async () => {
    const row = b.closest("[data-obeditrow]");
    const title = String((row.querySelector("[data-obetitle]") || {}).value || "").trim();
    const detail = String((row.querySelector("[data-obedetail]") || {}).value || "").trim();
    if (!title) { toast("Write the step first."); return; }
    b.disabled = true;
    const { error } = await db.from("onboarding_tasks").update({ title, detail: detail || null, updated_at: new Date().toISOString() }).eq("id", b.dataset.obesave);
    b.disabled = false;
    if (error) { toast(error.message); return; }
    state.obOpen = state.obOpen || {};
    state.obOpen[b.dataset.obesave] = 1;
    state.obEdit = null;
    dropCache();
    toast("Step updated.");
    await renderView();
  }));

  const splitLines = (v) => String(v || "").split(/\r?\n/).map(guideClean).filter(Boolean);
  let tplWork = tplFlow().map((x) => ({ key: x.key, scope: x.scope, scopeValues: (x.scopeValues || []).slice(), side: x.side, title: x.title, detail: x.detail, guideText: (x.guide || []).join("\n"), guideHidden: !!x.guideHidden, pictures: (x.pictures || []).slice(), open: false }));
  const collectTpl = () => tplWork.map((x) => ({
    key: stepKeyOf(x),
    scope: x.scope === "company" || x.scope === "position" ? x.scope : "all",
    scopeValues: (x.scope === "company" || x.scope === "position") ? (x.scopeValues || []).slice() : [],
    side: x.side === "employee" ? "employee" : "admin",
    title: String(x.title || "").trim(),
    detail: String(x.detail || "").trim(),
    guide: splitLines(x.guideText),
    guideHidden: !!x.guideHidden,
    pictures: (x.pictures || []).slice(0, MAX_STEP_PICS),
  })).filter((x) => x.title);
  const renderTplRows = () => {
    const host = view.querySelector("[data-tplrows]");
    if (!host) return;
    host.innerHTML = tplWork.map((x, i) => tplRowHtml(x, i)).join("");
    host.querySelectorAll("[data-tplrow]").forEach((row, i) => {
      const ti = row.querySelector("[data-tpltitle]");
      const di = row.querySelector("[data-tpldetail]");
      const pt = row.querySelector("[data-tplprevtitle]");
      const pd = row.querySelector("[data-tplprevdetail]");
      const body = row.querySelector("[data-tplbody]");
      const lbl = row.querySelector("[data-tpltoglbl]");
      if (ti) ti.addEventListener("input", () => { tplWork[i].title = ti.value; if (pt) pt.textContent = ti.value.trim() || "Untitled step"; });
      if (di) di.addEventListener("input", () => { tplWork[i].detail = di.value; if (pd) pd.textContent = di.value.trim().replace(/\s+/g, " ") || "No description"; });
      const gi = row.querySelector("[data-tplguide]");
      if (gi) gi.addEventListener("input", () => { tplWork[i].guideText = gi.value; });
      const gs = row.querySelector("[data-tplguideshow]");
      if (gs) gs.addEventListener("change", () => { tplWork[i].guideHidden = !gs.checked; });
      const gf = row.querySelector("[data-tplguidefill]");
      if (gf) gf.addEventListener("click", () => {
        const gk2 = stepGuideKey(tplWork[i].title);
        const g2 = gk2 ? guideForKey(gk2) : null;
        if (!g2) { toast("This step has no built in list. Type your steps, one per line."); return; }
        tplWork[i].guideText = g2.steps.join("\n");
        tplWork[i].open = true;
        renderTplRows();
      });
      const pm = row.querySelector("[data-tplpicmsg]");
      if (!Array.isArray(tplWork[i].pictures)) tplWork[i].pictures = [];
      let picsOff = picsOffOf(tplWork[i]);
      const pics = tplWork[i].pictures.filter((v) => String(v || "").trim() && String(v).trim() !== "none");
      tplWork[i].pictures = pics;
      const redraw = () => {
        tplWork[i].pictures = pics.length ? pics : (picsOff ? ["none"] : []);
        tplWork[i].open = true;
        renderTplRows();
      };
      const delPic = (n) => { pics.splice(Number(n), 1); if (!pics.length) picsOff = true; redraw(); };
      row.querySelectorAll("[data-tplpicrm]").forEach((b) => b.addEventListener("click", () => delPic(b.dataset.tplpicrm)));
      row.querySelectorAll("[data-tplpicdel]").forEach((b) => b.addEventListener("click", () => delPic(b.dataset.tplpicdel)));
      const movePic = (n, by) => {
        const a = Number(n), b = a + by;
        if (b < 0 || b >= pics.length) return;
        const tmp = pics[a]; pics[a] = pics[b]; pics[b] = tmp;
        redraw();
      };
      row.querySelectorAll("[data-tplpicup]").forEach((b) => b.addEventListener("click", () => movePic(b.dataset.tplpicup, -1)));
      row.querySelectorAll("[data-tplpicdn]").forEach((b) => b.addEventListener("click", () => movePic(b.dataset.tplpicdn, 1)));
      const addSel = row.querySelector("[data-tplpicadd]");
      if (addSel) addSel.addEventListener("change", () => {
        const v = addSel.value;
        addSel.value = "";
        if (!v) return;
        if (pics.length >= MAX_STEP_PICS) { if (pm) pm.textContent = "A step holds up to " + MAX_STEP_PICS + " pictures."; return; }
        picsOff = false;
        if (pics.indexOf(v) < 0) pics.push(v);
        redraw();
      });
      const sendPic = async (file) => {
        if (!file) return;
        if (!/^image\//i.test(file.type || "")) { if (pm) pm.textContent = "Pick an image file."; return; }
        if (file.size > 10 * 1024 * 1024) { if (pm) pm.textContent = "That picture is over 10 MB."; return; }
        if (pics.length >= MAX_STEP_PICS) { if (pm) pm.textContent = "A step holds up to " + MAX_STEP_PICS + " pictures."; return; }
        if (pm) pm.textContent = "Uploading...";
        const out = await uploadStepPic(file);
        if (out.error) { if (pm) pm.textContent = "Upload failed: " + out.error; return; }
        picsOff = false;
        pics.push(out.url);
        redraw();
        toast("Picture added. Save as template or Apply to everyone to keep it.");
      };
      const fi = row.querySelector("[data-tplpicfile]");
      if (fi) fi.addEventListener("change", () => { sendPic(fi.files && fi.files[0]); fi.value = ""; });
      row.addEventListener("paste", (e) => {
        const items = Array.prototype.slice.call((e.clipboardData && e.clipboardData.items) || []);
        const hit = items.find((x) => x.type && x.type.indexOf("image/") === 0);
        if (!hit) return;
        const f = hit.getAsFile();
        if (!f) return;
        e.preventDefault();
        sendPic(f);
      });
      const tog = row.querySelector("[data-tpltog]");
      if (tog && body) tog.addEventListener("click", () => {
        const opening = body.classList.contains("hide");
        tplWork[i].open = opening;
        body.classList.toggle("hide", !opening);
        if (lbl) lbl.innerHTML = opening ? "Close &#8250;" : "Open &#8250;";
      });
      const sb = row.querySelector("[data-tplside]");
      if (sb) sb.addEventListener("click", () => { tplWork[i].side = tplWork[i].side === "admin" ? "employee" : "admin"; renderTplRows(); });
      const scs = row.querySelector("[data-tplscope]");
      if (scs) scs.addEventListener("change", () => {
        tplWork[i].scope = scs.value === "company" || scs.value === "position" ? scs.value : "all";
        tplWork[i].scopeValues = [];
        tplWork[i].open = true;
        renderTplRows();
      });
      row.querySelectorAll("[data-tplscopval]").forEach((c) => c.addEventListener("click", () => {
        if (!Array.isArray(tplWork[i].scopeValues)) tplWork[i].scopeValues = [];
        const v = c.dataset.tplscopval;
        const k = tplWork[i].scopeValues.indexOf(v);
        if (k >= 0) tplWork[i].scopeValues.splice(k, 1); else tplWork[i].scopeValues.push(v);
        tplWork[i].open = true;
        renderTplRows();
      }));
      const up = row.querySelector("[data-tplup]");
      if (up) up.addEventListener("click", () => { if (i > 0) { const t = tplWork[i - 1]; tplWork[i - 1] = tplWork[i]; tplWork[i] = t; renderTplRows(); } });
      const dn = row.querySelector("[data-tpldown]");
      if (dn) dn.addEventListener("click", () => { if (i < tplWork.length - 1) { const t = tplWork[i + 1]; tplWork[i + 1] = tplWork[i]; tplWork[i] = t; renderTplRows(); } });
      const rm = row.querySelector("[data-tplrm]");
      if (rm) rm.addEventListener("click", () => { tplWork.splice(i, 1); renderTplRows(); });
    });
  };
  renderTplRows();
  view.querySelectorAll("[data-tpladd]").forEach((b) => b.addEventListener("click", () => {
    tplWork.push({ key: "n" + Date.now().toString(36) + Math.random().toString(36).slice(2, 6), scope: "all", scopeValues: [], side: "admin", title: "", detail: "", guideText: "", guideHidden: false, pictures: [], open: true });
    renderTplRows();
    const rows = view.querySelectorAll("[data-tplrows] [data-tplrow]");
    const last = rows[rows.length - 1];
    if (!last) return;
    const body = last.querySelector("[data-tplbody]");
    if (body) body.classList.remove("hide");
    const lbl = last.querySelector("[data-tpltoglbl]");
    if (lbl) lbl.innerHTML = "Close &#8250;";
    const ti = last.querySelector("[data-tpltitle]");
    if (ti) ti.focus();
  }));

  const tplSaveBtn = $("tplSave");
  const tplApplyBtn = $("tplApply");
  const tplMsgEl = $("tplMsg");
  const saveTpl = async (flowIn) => await db.from("onboarding_template").upsert({
    workspace_id: state.workspace.id,
    flow: flowIn,
    admin_steps: flowIn.filter((x) => x.side === "admin").map((x) => ({ title: x.title, detail: x.detail, guide: x.guide, guideHidden: !!x.guideHidden, pictures: x.pictures })),
    employee_steps: flowIn.filter((x) => x.side === "employee").map((x) => ({ title: x.title, detail: x.detail, guide: x.guide, guideHidden: !!x.guideHidden, pictures: x.pictures })),
    updated_by: state.user.email || null, updated_at: new Date().toISOString(),
  });
  if (tplSaveBtn) tplSaveBtn.addEventListener("click", async () => {
    const flowIn = collectTpl();
    if (!flowIn.length) { if (tplMsgEl) tplMsgEl.textContent = "Add at least one step first."; return; }
    tplSaveBtn.disabled = true;
    const { error } = await saveTpl(flowIn);
    tplSaveBtn.disabled = false;
    if (error) { if (tplMsgEl) tplMsgEl.textContent = error.message; toast(error.message); return; }
    Object.keys(state.cache).forEach((k) => { if (k.indexOf("onboarding_template") === 0) delete state.cache[k]; });
    toast("Template saved. New people get these steps.");
    await renderView();
  });
  if (tplApplyBtn) tplApplyBtn.addEventListener("click", async () => {
    const flowIn = collectTpl();
    if (!flowIn.length) { if (tplMsgEl) tplMsgEl.textContent = "Add at least one step first."; return; }
    tplApplyBtn.disabled = true;
    if (tplMsgEl) tplMsgEl.textContent = "Applying to everyone...";
    const saved = await saveTpl(flowIn);
    if (saved.error) { tplApplyBtn.disabled = false; if (tplMsgEl) tplMsgEl.textContent = saved.error.message; return; }
    const seen = {};
    people.forEach((p) => { const e = String(p.email || "").toLowerCase(); if (e) seen[e] = 1; });
    tasks.forEach((t) => { const e = String(t.email || "").toLowerCase(); if (e) seen[e] = 1; });
    const targets = Object.keys(seen);
    let added = 0, changed = 0, removed = 0, failed = 0, kept = 0;
    for (const email of targets) {
      const theirs = byEmail(email);
      const info = whoOf(email, team, accRules);
      const forThem = flowIn.filter((st) => stepFor(st, info));
      const used = {};
      let pos = 0;
      for (const st of forThem) {
        const stSide = st.side === "employee" ? "employee" : "admin";
        /* Match by template key first, then take over an older step with no key yet. */
        let m = theirs.find((t) => !used[t.id] && t.tpl_key && String(t.tpl_key) === st.key);
        if (!m) m = theirs.find((t) => !used[t.id] && !t.tpl_key && (t.side === "employee" ? "employee" : "admin") === stSide && String(t.title || "").trim().toLowerCase() === st.title.toLowerCase());
        const det = st.detail || null;
        const gd = st.guide && st.guide.length ? st.guide : null;
        const gh = !!st.guideHidden;
        const pc = (st.pictures || []).slice(0, MAX_STEP_PICS);
        if (m) {
          used[m.id] = 1;
          const guideSame = JSON.stringify(m.guide || null) === JSON.stringify(gd);
          const hideSame = (!!m.guide_hidden) === gh;
          const mine = Array.isArray(m.pictures) ? m.pictures : (stepPicsOf(m) || []);
          const picsSame = JSON.stringify(mine) === JSON.stringify(pc);
          if (m.title !== st.title || (m.detail || null) !== det || !guideSame || !hideSame || !picsSame || Number(m.position || 0) !== pos || String(m.tpl_key || "") !== st.key) {
            const r = await db.from("onboarding_tasks").update({ title: st.title, detail: det, guide: gd, guide_hidden: gh, pictures: pc, picture: null, position: pos, tpl_key: st.key, updated_at: new Date().toISOString() }).eq("id", m.id);
            if (r.error) failed++; else changed++;
          }
        } else {
          const r = await db.from("onboarding_tasks").insert({ workspace_id: state.workspace.id, email, side: stSide, title: st.title, detail: det, guide: gd, guide_hidden: gh, pictures: pc, position: pos, tpl_key: st.key });
          if (r.error) failed++; else added++;
        }
        pos++;
      }
      /* Template steps that no longer fit this person come off the list.
         Nothing else is touched: steps added by hand stay, after the template ones. */
      for (const t of theirs) {
        if (used[t.id] || !t.tpl_key) continue;
        const r = await db.from("onboarding_tasks").delete().eq("id", t.id);
        if (r.error) failed++; else removed++;
      }
      const manual = theirs.filter((t) => !used[t.id] && !t.tpl_key).sort((a, b) => (Number(a.position || 0) - Number(b.position || 0)) || String(a.created_at || "").localeCompare(String(b.created_at || "")));
      for (const t of manual) {
        kept++;
        if (Number(t.position || 0) !== pos) {
          const r = await db.from("onboarding_tasks").update({ position: pos }).eq("id", t.id);
          if (r.error) failed++;
        }
        pos++;
      }
    }
    tplApplyBtn.disabled = false;
    Object.keys(state.cache).forEach((k) => { if (k.indexOf("onboarding_tasks") === 0 || k.indexOf("onboarding_template") === 0) delete state.cache[k]; });
    const line = "Applied to " + targets.length + " people: " + added + " added, " + changed + " refreshed, " + removed + " taken off, " + kept + " hand added kept" + (failed ? ", " + failed + " failed" : "") + ".";
    toast(line);
    if (tplMsgEl) tplMsgEl.textContent = line;
    await renderView();
  });

  wireOpens();
  const startBtn = $("obStart");
  if (startBtn) startBtn.addEventListener("click", async () => {
    const msgBox = $("obMsg");
    const email = ($("obEmail").value || "").trim().toLowerCase();
    const name = ($("obName").value || "").trim();
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) { msgBox.textContent = "That does not look like an email address."; return; }
    startBtn.disabled = true;
    const existing = team.find((t) => String(t.email || "").toLowerCase() === email);
    if (!existing) {
      const { error } = await db.from("team_members").insert({ workspace_id: state.workspace.id, email, name: name || null, role: "member", status: "invited", invited_by: state.user.id });
      if (error) { startBtn.disabled = false; msgBox.textContent = error.message; return; }
    }
    if (!byEmail(email).length) {
      const { error } = await seedFor(email);
      if (error) { startBtn.disabled = false; msgBox.textContent = error.message; return; }
    }
    dropCache();
    Object.keys(state.cache).forEach((k) => { if (k.indexOf("team_members") === 0 || k.indexOf("access_rules") === 0) delete state.cache[k]; });
    toast("Onboarding started for " + email);
    await renderView();
    const box = $("obMsg");
    if (!box) return;
    const sent = await sendInviteMail({ email, name, workspaceId: state.workspace.id, origin: location.origin });
    if (sent.ok) {
      box.innerHTML = `<div style="color:#166534">Invite emailed to ${esc(email)} from clientsuccess@agiele.com, and the steps are on their workflow.</div>${tempPasswordHtml(email, sent.temp)}`;
      wireCopyButtons(box);
      return;
    }
    const note = inviteNoteText({ name: name, workspace: "Agiele", email: email, origin: location.origin, url: sent.link || "" });
    const href = "mailto:" + email + "?subject=" + encodeURIComponent("You are invited to the Agiele workspace on Business OS") + "&body=" + encodeURIComponent(note);
    box.innerHTML = `<div style="margin-bottom:8px">Started for ${esc(email)}, but the automatic mail did not go out: ${esc(sent.error)}. Send the note below yourself.</div>
      <textarea class="input" id="obNote" rows="8" style="width:100%;max-width:640px;font-family:ui-monospace,monospace;font-size:12px">${esc(note)}</textarea>
      <div style="display:flex;gap:10px;margin-top:8px;flex-wrap:wrap"><a class="btn btn-ghost" href="${esc(href)}">Open in mail app</a><button class="btn" id="obCopy" type="button">Copy note</button></div>`;
    const cp = $("obCopy");
    if (cp) cp.addEventListener("click", async () => {
      const ta = $("obNote");
      ta.select();
      try { await navigator.clipboard.writeText(ta.value); cp.textContent = "Copied"; }
      catch (e) { document.execCommand("copy"); cp.textContent = "Copied"; }
    });
  });

  view.querySelectorAll("[data-sgcopyemail]").forEach((b) => b.addEventListener("click", async () => {
    const pf = profOf(b.dataset.sgcopyemail);
    if (pf) await sigCopy(sigCardHtml(pf));
  }));
  wireSig(myEmail, ownProf);
  wireTicks();
  wireTaxForms(view, taxForms, team);
  wirePayroll(view);
}


/* ---------------- access ---------------- */
/* The standing permissions each person keeps: any number of sections and any
   number of companies, ticked by hand. Owner and admin always see everything. */
const ACCESS_SECTIONS = MODULES.filter((m) => ["team", "access", "onboarding"].indexOf(m.key) < 0);
const accTag = (email) => String(email || "").replace(/[^a-zA-Z0-9@._-]/g, "");

/* One tick box. kind is accmod for a section or accco for a company. */
function accChip(kind, val, label, on) {
  return `<label style="display:inline-flex;align-items:center;gap:6px;padding:5px 10px;border:1px solid ${on ? "#c7d2e4" : "#e5eaf2"};border-radius:999px;font-size:13px;cursor:pointer;background:${on ? "#f2f6fc" : "#fff"}">
      <input type="checkbox" data-${kind}="${esc(val)}" ${on ? "checked" : ""} style="width:14px;height:14px" />${esc(label)}
    </label>`;
}

/* Both tick lists for one person. No rule, or an empty list, means everything is open. */
function accTickHtml(rule) {
  const modOn = (k) => (!rule || !(rule.modules || []).length ? true : (rule.modules || []).indexOf(k) >= 0);
  const coOn = (id) => (!rule || !(rule.company_ids || []).length ? true : (rule.company_ids || []).indexOf(id) >= 0);
  return `<div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(260px,1fr));gap:16px">
      <div>
        <div class="mini" style="text-transform:uppercase;letter-spacing:.04em;font-weight:600;margin-bottom:8px">Sections <span style="text-transform:none;letter-spacing:0;font-weight:400">tick every one they need</span></div>
        <div style="display:flex;flex-wrap:wrap;gap:8px">${ACCESS_SECTIONS.map((m) => accChip("accmod", m.key, m.label, modOn(m.key))).join("")}</div>
      </div>
      <div>
        <div class="mini" style="text-transform:uppercase;letter-spacing:.04em;font-weight:600;margin-bottom:8px">Companies <span style="text-transform:none;letter-spacing:0;font-weight:400">tick every one they need</span></div>
        <div style="display:flex;flex-wrap:wrap;gap:8px">${state.companies.map((co) => accChip("accco", co.id, co.name, coOn(co.id))).join("")}</div>
      </div>
    </div>`;
}

function accSaveRow(email) {
  const tag = accTag(email);
  return `<div style="display:flex;gap:12px;margin-top:12px;flex-wrap:wrap;align-items:center">
      <button class="btn btn-primary" data-accsave="${esc(tag)}" type="button">Save access</button>
      <button class="link-btn" data-accreset="${esc(tag)}" type="button">Give everything</button>
      <span class="mini">Applies the next time they sign in.</span>
    </div>`;
}

/* Saves the ticked boxes of one person. Works on the Access page and on Team. */
function wireAccSave(view) {
  const dropCache = () => { Object.keys(state.cache).forEach((k) => { if (k.indexOf("access_rules") === 0) delete state.cache[k]; }); };
  view.querySelectorAll("[data-accsave]").forEach((b) => b.addEventListener("click", async () => {
    const box = b.closest("[data-accedit]");
    if (!box) return;
    const email = box.dataset.accemail || b.dataset.accsave;
    const secKeys = ACCESS_SECTIONS.map((m) => m.key);
    const coKeys = state.companies.map((c) => c.id);
    const mods = Array.from(box.querySelectorAll("[data-accmod]")).filter((x) => x.checked).map((x) => x.dataset.accmod);
    const cps = Array.from(box.querySelectorAll("[data-accco]")).filter((x) => x.checked).map((x) => x.dataset.accco);
    b.disabled = true;
    const { error } = await db.from("access_rules").upsert({
      workspace_id: state.workspace.id,
      email,
      modules: !mods.length || mods.length === secKeys.length ? null : mods,
      company_ids: !cps.length || cps.length === coKeys.length ? null : cps,
      updated_at: new Date().toISOString(),
    }, { onConflict: "workspace_id,email" });
    b.disabled = false;
    if (error) { toast(error.message); return; }
    dropCache();
    toast("Access saved for " + email + ". It applies the next time they sign in.");
    await renderView();
  }));
  view.querySelectorAll("[data-accreset]").forEach((b) => b.addEventListener("click", async () => {
    const box = b.closest("[data-accedit]");
    const email = (box && box.dataset.accemail) || b.dataset.accreset;
    const { error } = await db.from("access_rules").delete().eq("workspace_id", state.workspace.id).ilike("email", email);
    if (error) { toast(error.message); return; }
    dropCache();
    toast("Access cleared for " + email + ". They see everything again.");
    await renderView();
  }));
}

const payWord = (t) => (t && t.pay_type === "contractor" ? "contractor" : t && t.pay_type === "employee" ? "employee" : "not set");

/* The account type belongs to the admin: they pick it when they hand out
   access, and the payroll form then shows it without letting the person change
   it. Clicking the line flips it and saves straight away. */
function wirePayType(view, team) {
  view.querySelectorAll("[data-paytype]").forEach((b) => b.addEventListener("click", async () => {
    const em = String(b.dataset.paytype || "").toLowerCase();
    const row = (team || []).find((t) => String(t.email || "").toLowerCase() === em);
    const next = row && row.pay_type === "employee" ? "contractor" : "employee";
    b.disabled = true;
    const { error } = await db.from("team_members").update({ pay_type: next }).eq("workspace_id", state.workspace.id).ilike("email", em);
    if (error) { b.disabled = false; toast(error.message); return; }
    Object.keys(state.cache).forEach((k) => { if (k.indexOf("team_members") === 0) delete state.cache[k]; });
    toast(next === "contractor" ? "Their payroll form now says contractor." : "Their payroll form now says employee.");
    renderView();
  }));
}

/* The position a person is in, one of the four departments. Position steps in
   the onboarding template follow this. Saving happens as soon as it changes. */
function wireDept(view, team) {
  view.querySelectorAll("[data-dept]").forEach((sl) => sl.addEventListener("change", async () => {
    const em = String(sl.dataset.dept || "").toLowerCase();
    const next = sl.value || null;
    sl.disabled = true;
    const { error } = await db.from("team_members").update({ department: next }).eq("workspace_id", state.workspace.id).ilike("email", em);
    sl.disabled = false;
    if (error) { toast(error.message); return; }
    Object.keys(state.cache).forEach((k) => { if (k.indexOf("team_members") === 0) delete state.cache[k]; });
    toast(next ? "Position saved: " + deptLabel(next) + "." : "Position cleared.");
    renderView();
  }));
}

async function renderAccess(view, team) {
  const isBoss = state.myRole === "owner" || state.myRole === "admin";
  if (!isBoss) {
    view.innerHTML = `<div class="empty"><strong>This section is not open to you.</strong><p>An owner or admin sets who sees which sections and which companies.</p></div>`;
    return;
  }
  const rules = await get("access_rules", { workspace_id: state.workspace.id });
  const ruleFor = (email) => rules.find((r) => String(r.email || "").toLowerCase() === String(email || "").toLowerCase());
  const coName = new Map(state.companies.map((x) => [x.id, x.name]));
  const summary = (r) => {
    if (!r) return "Everything";
    const mods = (r.modules || []).length ? (r.modules || []).map((k) => (MODULES.find((m) => m.key === k) || {}).label || k).join(", ") : "all sections";
    const cs = (r.company_ids || []).length ? (r.company_ids || []).map((id) => coName.get(id)).filter(Boolean).join(", ") : "all companies";
    return mods + " · " + cs;
  };

  const card = (t) => {
    const r = ruleFor(t.email);
    const owner = t.role === "owner";
    return `<div class="card" style="margin-bottom:14px">
      <div style="display:flex;justify-content:space-between;align-items:flex-start;gap:12px;flex-wrap:wrap">
        <div>
          <div style="font-size:15px;font-weight:640">${esc(t.name || String(t.email).split("@")[0])}</div>
          <div class="mini">${esc(t.email)} · ${esc(t.role || "member")} · ${esc(t.status || "invited")}</div>
        </div>
        <span class="pill">${esc(owner ? "Owner, always sees everything" : summary(r))}</span>
      </div>
      ${owner ? `<div class="mini" style="margin-top:10px">Owners always see every section and every company.</div>`
        : `<div style="margin-top:10px"><button class="link-btn" data-paytype="${esc(t.email)}" type="button">Pays as: ${esc(payWord(t))} · change</button><span class="mini"> sets their payroll form</span></div><div style="margin-top:14px" data-accedit data-accemail="${esc(t.email)}">${accTickHtml(r)}${accSaveRow(t.email)}</div>`}
    </div>`;
  };

  const people = team.slice().sort((a, b) => (a.role === "owner" ? -1 : b.role === "owner" ? 1 : String(a.email).localeCompare(String(b.email))));
  const limited = people.filter((t) => t.role !== "owner" && ruleFor(t.email)).length;

  view.innerHTML = `<div class="grid g4">
      ${kpi("People", n0(people.length), "Can sign in to " + esc(state.workspace.name))}
      ${kpi("Limited by a rule", n0(limited), limited ? "See only what is ticked" : "Everyone sees everything")}
      ${kpi("Sections to hand out", n0(ACCESS_SECTIONS.length), "Ticked one by one below")}
      ${kpi("Companies", n0(state.companies.length), "Ticked per person")}
    </div>
    <div class="sec"><div class="sec-head"><h2>Who sees what</h2><span class="mini">Tick any number of sections and any number of companies for one person, then save</span></div>
      ${people.length ? people.map(card).join("") : `<div class="empty">No one on this plan yet.</div>`}
      <div class="card"><div class="mini">This is the standing access each person keeps. The joining checklist lives under Onboarding. Owners and admins always see everything. Every box ticked, or none ticked, means everything stays open. Access limits the app view, not the database, so treat it as guarding the screen rather than a hard wall.</div></div>
    </div>`;

  wireAccSave(view);
  wirePayType(view, team);
  wireDept(view, team);
}

/* ---------------- lead record (right-hand panel) ---------------- */
/* The pipeline is a split view: the company list on the left, the full record
   for the chosen company on the right. Nothing opens in a pop-up. */
const leadWhen = (iso) => {
  if (!iso) return "";
  const d = new Date(iso);
  if (isNaN(d)) return "";
  return d.toLocaleString(undefined, { day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" });
};
const leadLink = (u) => (/^https?:\/\//i.test(u) ? u : "https://" + u);
const leadDay = (iso, short) => {
  if (!iso) return "";
  const d = new Date(String(iso).length === 10 ? iso + "T12:00:00" : iso);
  if (isNaN(d)) return String(iso);
  return d.toLocaleDateString(undefined, short ? { day: "numeric", month: "short" } : { day: "numeric", month: "short", year: "numeric" });
};
const leadToday = () => { const d = new Date(); return d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0"); };

/* Who a lead belongs to. The row carries the work email of the person it is
   assigned to; the name shown always comes from Team, so a rename follows. */
const repName = (email) => {
  const e = String(email || "").toLowerCase();
  if (!e) return "";
  const t = (state.team || []).find((x) => String(x.email || "").toLowerCase() === e);
  if (t && t.name) return t.name;
  return e.split("@")[0];
};
const assignPeople = (extra) => {
  const seen = {}, out = [];
  const add = (email) => { const e = String(email || "").toLowerCase(); if (!e || seen[e]) return; seen[e] = 1; out.push({ email: e, name: repName(e) }); };
  (state.team || []).forEach((t) => { if (t.role !== "owner" && (t.status === "active" || t.status === "invited")) add(t.email); });
  (extra || []).forEach((l) => add(l && l.assigned_to ? l.assigned_to : typeof l === "string" ? l : ""));
  return out.sort((a, b) => a.name.localeCompare(b.name));
};
const assignLeads = async (ids, email) => {
  for (let i = 0; i < ids.length; i += 50) {
    const { error } = await db.from("leads").update({ assigned_to: email || null }).in("id", ids.slice(i, i + 50));
    if (error) return error.message;
  }
  return "";
};
const dropLeadCache = () => Object.keys(state.cache).forEach((k) => { if (k.indexOf("leads") === 0) delete state.cache[k]; });

const leadRowHtml = (l, on) => `<button type="button" class="lead-row${on ? " on" : ""}" data-leadrow="${esc(l.id)}">
    <span class="lead-row-main"><span class="lead-row-name">${esc(l.name)}</span><span class="mini ld-row-sub">${esc(l.company || "")}${l.assigned_to ? " · " + esc(repName(l.assigned_to)) : ""}${l.contacted_on ? " · last " + esc(leadDay(l.contacted_on, true)) : ""}</span></span>
    <span class="pill">${esc(l.stage || "")}</span>
  </button>`;

/* A pipeline row with a tick box beside it, so a few leads can be picked
   out of the list and assigned on their own. */
const pickRowHtml = (l, on, ticked) => `<div class="pick-row">
    <label class="pick-box" title="Tick this lead"><input type="checkbox" data-leadpick="${esc(l.id)}"${ticked ? " checked" : ""} /></label>
    <div class="pick-body">${leadRowHtml(l, on)}</div>
  </div>`;

function leadDetailHtml(lead, notes, docs, emails, enrolls, seqNames) {
  const site = lead.website || lead.company || "";
  const stages = LEAD_STAGES.concat(lead.stage && LEAD_STAGES.indexOf(lead.stage) < 0 ? [lead.stage] : []);
  const stageNow = lead.stage || "Sourced";
  const cell = (label, inner, wide) => `<div class="ld-cell${wide ? " ld-wide" : ""}"><div class="ld-lab">${label}</div>${inner}</div>`;
  const day = (iso) => leadWhen(iso).split(",")[0];
  const noteRow = (n) => `<div class="ld-item">
      <div class="mini">${esc(leadWhen(n.created_at))}${n.author || n.author_name ? " · <strong>" + esc(n.author_name || repName(n.author)) + "</strong>" : ""}</div>
      <div class="ld-note">${linkify(n.body)}</div>
    </div>`;
  /* A document is either a link (https) or a file in the private lead-documents
     bucket, stored as "storage:<path>" and opened with a short signed link. */
  const docRow = (d) => {
    const isFile = String(d.url || "").indexOf("storage:") === 0;
    const path = isFile ? String(d.url).slice(8) : "";
    const name = esc(d.label || (isFile ? path.split("/").pop() : d.url));
    const openEl = isFile
      ? `<button class="link-btn ld-doc-name" type="button" data-lddocopen="${esc(path)}">${name}</button>`
      : `<a href="${esc(leadLink(d.url))}" target="_blank" rel="noopener">${name}</a>`;
    return `<div class="ld-item ld-item-row">
      ${openEl}
      <span class="mini" style="margin-left:auto;white-space:nowrap">${esc(day(d.created_at))}</span>
      <button class="link-btn" type="button" data-lddocdel="${esc(d.id)}" data-lddocpath="${esc(path)}">Remove</button>
    </div>`;
  };
  const mailList = emails || [];
  const enrList = enrolls || [];
  const seqName = (id) => (seqNames || {})[id] || "a sequence";
  const mailRow = (m) => `<details class="ld-item">
      <summary style="cursor:pointer"><strong>${esc(m.subject || "(no subject)")}</strong>
        <span class="mini">${esc(m.sent_at ? leadWhen(m.sent_at) : (m.created_at ? leadWhen(m.created_at) : ""))} · email ${esc(m.step_position)} · <span class="pill${m.status === "sent" ? " green" : " red"}">${esc(m.status)}</span></span></summary>
      <div class="ld-note" style="white-space:pre-wrap;margin-top:8px">${esc(m.body_text || m.error || "No copy was saved for this one.")}</div>
    </details>`;
  const enrLine = enrList.length ? `<div class="ld-item"><div class="mini">In a sequence</div>${enrList.map((e) => `<div><strong>${esc(seqName(e.sequence_id))}</strong> · email ${esc(e.step_position)} · <span class="pill${e.status === "active" ? " green" : " amber"}">${esc(e.status)}</span>${e.next_send_on && e.status === "active" ? `<span class="mini"> next ${esc(leadDay(e.next_send_on))}</span>` : ""}${e.stopped_reason ? `<div class="mini">${esc(e.stopped_reason)}</div>` : ""}</div>`).join("")}</div>` : "";
  const emailsHtml = `<div class="ld-sec">
      <div class="ld-lab">Emails <span class="ld-count">${n0(mailList.length)}</span></div>
      ${enrLine}
      <div style="margin-top:10px">${mailList.length ? mailList.map(mailRow).join("") : `<div class="ld-item mini">Nothing has gone out to this lead yet. Tick them in Prospect Pipeline and pick the sequence to start one.</div>`}</div>
    </div>`;

  return `<div class="ld-head">
      <div>
        <h2 class="ld-title">${esc(lead.name || "Contact")}</h2>
        <div class="mini" id="ldSub">${site ? `<a href="${esc(leadLink(site))}" target="_blank" rel="noopener">${esc(site)}</a>` : "no website yet"} · ${esc(leadSourceLabel(lead))} lead${lead.vertical ? " · " + esc(lead.vertical) : ""}</div>
      </div>
      <div style="display:flex;gap:8px;flex-wrap:wrap">
        <button class="btn btn-ghost" type="button" id="ldEdit">Edit details</button>
        ${lead.email ? `<a class="btn btn-ghost" href="mailto:${esc(lead.email)}">Email</a>` : ""}
      </div>
    </div>
    <div class="ld-grid">
      ${cell("Assigned to", state.leadScope === "own" ? `<div>You</div>` : `<select class="input" id="ldAssign" style="width:100%"><option value="">Unassigned</option>${assignPeople([lead.assigned_to]).map((r) => `<option value="${esc(r.email)}"${String(lead.assigned_to || "").toLowerCase() === r.email ? " selected" : ""}>${esc(r.name)}</option>`).join("")}</select>`)}
      ${cell("Contact", `<div>${esc(lead.contact_name || "not entered")}${lead.title ? `<div class="mini">${esc(lead.title)}</div>` : ""}</div>`)}
      ${cell("Email", lead.email ? `<a href="mailto:${esc(lead.email)}">${esc(lead.email)}</a>` : `<span class="mini">not entered</span>`)}
      ${cell("Phone", lead.phone ? `<a href="tel:${esc(lead.phone)}">${esc(lead.phone)}</a>` : `<span class="mini">not entered</span>`)}
      ${cell("Stage", `<select class="input" id="ldStage" style="width:100%">${stages.map((s) => `<option ${s === stageNow ? "selected" : ""}>${esc(s)}</option>`).join("")}</select>`)}
      ${cell("Last contact", `<div style="display:flex;gap:6px;align-items:center"><input class="input" type="date" id="ldContact" value="${esc(lead.contacted_on || "")}" style="max-width:165px" /><button class="btn" type="button" id="ldToday">Today</button></div>`)}
      ${cell("Website", `<div style="display:flex;gap:6px"><input class="input" id="ldWeb" placeholder="example.com" value="${esc(site)}" style="min-width:0" /><button class="btn" type="button" id="ldWebSave">Save</button></div>`)}
      ${cell("Next action", `<div style="display:flex;gap:6px"><input class="input" id="ldNext" placeholder="What happens next" value="${esc(lead.next_action || "")}" style="min-width:0" /><button class="btn" type="button" id="ldNextSave">Save</button></div>`, true)}
    </div>

    ${emailsHtml}

    <div class="ld-sec">
      <div class="ld-lab">Notes and updates <span class="ld-count">${n0(notes.length)}</span></div>
      <textarea class="input" id="ldNote" rows="3" placeholder="What was said, what they asked for, what happens next" style="width:100%;margin-top:8px"></textarea>
      <div style="margin-top:8px"><button class="btn btn-primary" type="button" id="ldNoteAdd">Add note</button></div>
      <div style="margin-top:10px">${notes.length ? notes.map(noteRow).join("") : `<div class="ld-item mini">No notes yet. Add the first one above.</div>`}</div>
    </div>

    <div class="ld-sec">
      <div class="ld-lab">Documents and links <span class="ld-count">${n0(docs.length)}</span></div>
      <div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:8px">
        <input class="input" id="ldDocLabel" placeholder="What it is, for example Void cheque" style="max-width:200px" />
        <input class="input" id="ldDocUrl" placeholder="Link to the file or page" style="flex:1;min-width:150px" />
        <button class="btn" type="button" id="ldDocAdd">Add link</button>
        <label class="btn btn-ghost" style="cursor:pointer;margin:0">Upload file<input type="file" id="ldFile" style="display:none" /></label>
      </div>
      <div style="margin-top:10px">${docs.length ? docs.map(docRow).join("") : `<div class="ld-item mini">Nothing yet. Upload a file the client sent, or paste a link to it. The website above covers their site.</div>`}</div>
    </div>`;
}

async function loadLeadPanel(id) {
  const panel = document.getElementById("leadPanel");
  if (!panel) return;
  const { data: lead, error } = await db.from("leads").select("*").eq("id", id).maybeSingle();
  if (error || !lead) { panel.innerHTML = `<div class="empty">That contact could not be opened.</div>`; return; }
  const [notesRes, docsRes] = await Promise.all([
    db.from("lead_notes").select("*").eq("lead_id", id).order("created_at", { ascending: false }),
    db.from("lead_documents").select("*").eq("lead_id", id).order("created_at", { ascending: false }),
  ]);
  const notes = notesRes.data || [];
  const docs = docsRes.data || [];
  /* Everything that went out to this lead, so the record tells the whole story. */
  const emailsRes = lead.email
    ? await db.from("sequence_sends").select("id,sequence_id,step_position,status,sent_at,created_at,subject,body_text,error").eq("workspace_id", state.workspace.id).eq("to_email", lead.email).order("created_at", { ascending: false }).limit(50)
    : { data: [] };
  const enrRes = lead.email
    ? await db.from("sequence_enrollments").select("id,sequence_id,step_position,status,next_send_on,stopped_reason").eq("workspace_id", state.workspace.id).eq("email", lead.email)
    : { data: [] };
  const seqNameRes = await db.from("email_sequences").select("id,name").eq("company_id", lead.company_id);
  const seqNames = {};
  (seqNameRes.data || []).forEach((x) => { seqNames[x.id] = x.name; });
  panel.innerHTML = leadDetailHtml(lead, notes, docs, emailsRes.data || [], enrRes.data || [], seqNames);

  const refreshRow = async () => {
    const { data: fresh } = await db.from("leads").select("*").eq("id", id).maybeSingle();
    const row = document.querySelector(`[data-leadrow="${id}"]`);
    if (fresh && row) row.outerHTML = leadRowHtml(fresh, row.classList.contains("on"));
  };
  const save = async (patch, msg) => {
    const { error: e2 } = await db.from("leads").update(patch).eq("id", id);
    if (e2) { toast(e2.message); return false; }
    toast(msg);
    await refreshRow();
    return true;
  };

  const ldEdit = panel.querySelector("#ldEdit");
  if (ldEdit) ldEdit.addEventListener("click", () => openProspectModal(lead));
  const asgEl = panel.querySelector("#ldAssign");
  if (asgEl) asgEl.addEventListener("change", async (ev) => {
    const who = ev.target.value || null;
    if (await save({ assigned_to: who }, who ? "Assigned to " + repName(who) + "." : "Moved back to unassigned.")) renderView();
  });
  panel.querySelector("#ldStage").addEventListener("change", async (ev) => {
    const le = document.getElementById("leadList");
    state.pipelineScroll = le ? le.scrollTop : 0;
    if (await save({ stage: ev.target.value }, "Stage changed to " + ev.target.value + ".")) renderView();
  });
  panel.querySelector("#ldContact").addEventListener("change", async (ev) => {
    await save({ contacted_on: ev.target.value || null }, ev.target.value ? "Last contact saved." : "Last contact cleared.");
  });
  panel.querySelector("#ldToday").addEventListener("click", async (ev) => {
    const today = leadToday();
    if (await save({ contacted_on: today }, "Last contact set to today.")) {
      const inp = panel.querySelector("#ldContact");
      if (inp) inp.value = today;
    }
  });
  panel.querySelector("#ldWebSave").addEventListener("click", async () => {
    if (await save({ website: (panel.querySelector("#ldWeb").value || "").trim() || null }, "Website saved.")) loadLeadPanel(id);
  });
  panel.querySelector("#ldNextSave").addEventListener("click", async () => {
    await save({ next_action: (panel.querySelector("#ldNext").value || "").trim() || null }, "Next action saved.");
  });
  panel.querySelector("#ldNoteAdd").addEventListener("click", async (ev) => {
    const body = (panel.querySelector("#ldNote").value || "").trim();
    if (!body) { toast("Write the note first."); return; }
    ev.target.disabled = true;
    const { error: e2 } = await db.from("lead_notes").insert({ workspace_id: state.workspace.id, lead_id: id, body, author: state.user.email || null, author_name: repName(state.user.email) || null });
    if (e2) { ev.target.disabled = false; toast(e2.message); return; }
    toast("Note added.");
    loadLeadPanel(id);
  });
  panel.querySelector("#ldDocAdd").addEventListener("click", async (ev) => {
    const url = (panel.querySelector("#ldDocUrl").value || "").trim();
    const label = (panel.querySelector("#ldDocLabel").value || "").trim() || null;
    if (!url) { toast("Add the link first."); return; }
    ev.target.disabled = true;
    const { error: e2 } = await db.from("lead_documents").insert({ workspace_id: state.workspace.id, lead_id: id, label, url: leadLink(url), added_by: state.user.email || null });
    if (e2) { ev.target.disabled = false; toast(e2.message); return; }
    toast("Document added.");
    loadLeadPanel(id);
  });
  const fileEl = panel.querySelector("#ldFile");
  if (fileEl) fileEl.addEventListener("change", async (ev) => {
    const f = ev.target.files && ev.target.files[0];
    if (!f) return;
    if (f.size > 10 * 1024 * 1024) { toast("That file is over 10 MB. Compress it or paste a link instead."); return; }
    toast("Uploading " + f.name + "...");
    const safe = String(f.name).replace(/[^A-Za-z0-9._-]+/g, "_");
    const path = state.workspace.id + "/" + id + "/" + Date.now() + "-" + safe;
    const { error: upErr } = await db.storage.from("lead-documents").upload(path, f, { upsert: false });
    if (upErr) { toast(upErr.message); return; }
    const label = (panel.querySelector("#ldDocLabel").value || "").trim() || f.name;
    const { error: e2 } = await db.from("lead_documents").insert({ workspace_id: state.workspace.id, lead_id: id, label, url: "storage:" + path, added_by: state.user.email || null });
    if (e2) { toast(e2.message); return; }
    toast("File added.");
    loadLeadPanel(id);
  });
  panel.querySelectorAll("[data-lddocopen]").forEach((b) => b.addEventListener("click", async () => {
    const { data: signed, error: se } = await db.storage.from("lead-documents").createSignedUrl(b.dataset.lddocopen, 3600);
    if (se || !signed) { toast(se ? se.message : "Could not open the file."); return; }
    window.open(signed.signedUrl, "_blank", "noopener");
  }));
  panel.querySelectorAll("[data-lddocdel]").forEach((b) => b.addEventListener("click", async () => {
    const { error: e2 } = await db.from("lead_documents").delete().eq("id", b.dataset.lddocdel);
    if (e2) { toast(e2.message); return; }
    if (b.dataset.lddocpath) await db.storage.from("lead-documents").remove([b.dataset.lddocpath]);
    toast("Document removed.");
    loadLeadPanel(id);
  }));
}

document.addEventListener("click", (e) => {
  const b = e.target.closest ? e.target.closest("[data-lead]") : null;
  if (!b) return;
  state.pipelineStage = "All";
  state.leadQ = "";
  state.leadId = b.dataset.lead;
  const slug = state.slug || (state.companies[0] ? state.companies[0].slug : "");
  const target = "pipeline/" + slug;
  if ((location.hash || "").replace(/^#\/?/, "") === target) renderView();
  else location.hash = target;
});

/* ---------------- playbooks ---------------- */
/* Every module has a Playbook sub-tab. The guides ship with the app in
   playbooks.js, so the same reference opens for every company and nothing is
   fetched to draw it. Each company can keep its own edited copy in
   playbook_docs, and the table of contents is rebuilt from the headings of
   the document every time it changes. */
const PB_SIZES = [12, 13, 14, 15, 16, 18, 20, 24, 28, 32, 36, 42, 48, 60];
const PB_TEXT_COLORS = [
  ["Navy", "#16294a"], ["Slate", "#334155"], ["Grey", "#64748b"], ["Black", "#111827"],
  ["Gold", "#b7802a"], ["Red", "#b91c1c"], ["Orange", "#c2410c"], ["Amber", "#b45309"],
  ["Green", "#15803d"], ["Teal", "#0f766e"], ["Blue", "#1d4ed8"], ["Indigo", "#4338ca"],
  ["Purple", "#7e22ce"], ["Pink", "#be185d"],
];
const PB_MARK_COLORS = [
  ["Yellow", "#fef08a"], ["Green", "#bbf7d0"], ["Blue", "#bfdbfe"], ["Pink", "#fbcfe8"],
  ["Orange", "#fed7aa"], ["Purple", "#e9d5ff"], ["Grey", "#e2e8f0"], ["White", "#ffffff"],
];

function pbFallbackCopy(text, done) {
  const ta = document.createElement("textarea");
  ta.value = text;
  ta.setAttribute("readonly", "");
  ta.style.position = "fixed";
  ta.style.opacity = "0";
  document.body.appendChild(ta);
  ta.select();
  try { document.execCommand("copy"); done(); } catch (e) { toast("Copy failed"); }
  document.body.removeChild(ta);
}

function pbSecHtml(sec, moduleKey, slug) {
  if (!sec) return "";
  if (sec.type === "lead") return `<p class="pb-lead">${esc(sec.text || "")}</p>`;
  const title = sec.title ? `<h3 class="pb-h3">${esc(sec.title)}</h3>` : "";
  if (sec.type === "callout") {
    const h = sec.title ? `<h4 class="pb-h4 pb-notoc">${esc(sec.title)}</h4>` : "";
    return `<div class="pb-callout">${h}<p>${esc(sec.text || "")}</p></div>`;
  }
  if (sec.type === "steps") return `${title}<ol class="pb-steps">${(sec.items || []).map((t) => `<li>${esc(t)}</li>`).join("")}</ol>`;
  if (sec.type === "checklist") return `${title}<ul class="pb-check">${(sec.items || []).map((t) => `<li><span class="pb-box" contenteditable="false"></span><span>${esc(t)}</span></li>`).join("")}</ul>`;
  if (sec.type === "bullets") return `${title}<ul>${(sec.items || []).map((t) => `<li>${esc(t)}</li>`).join("")}</ul>`;
  if (sec.type === "table") {
    const heads = (sec.headers || []).map((h) => `<th>${esc(h)}</th>`).join("");
    const rows = (sec.rows || []).map((r) => `<tr>${(r || []).map((v) => `<td>${esc(v)}</td>`).join("")}</tr>`).join("");
    return `${title}<div class="pb-table-wrap"><table class="pb-table"><thead><tr>${heads}</tr></thead><tbody>${rows}</tbody></table></div>`;
  }
  if (sec.type === "templates") {
    const cards = (sec.items || []).map((t) => `<div class="pb-tmpl"><div class="pb-tmpl-head"><span class="pb-tmpl-title">${esc(t.title || "")}</span><button class="pb-copy" type="button" contenteditable="false" data-copy="${encodeURIComponent(t.body || "")}">Copy</button></div><pre>${esc(t.body || "")}</pre></div>`).join("");
    return `${title}<div class="pb-tmpls">${cards}</div>`;
  }
  if (sec.type === "playbooks") {
    const all = window.PLAYBOOKS || {};
    const rows = Object.keys(all).map((k) => {
      const meta = (MODULES.find((m) => m.key === k) || {}).label || (all[k] && all[k].module) || k;
      const on = k === moduleKey ? " on" : "";
      return `<a class="pb-dir-row${on}" href="#/${esc(k)}-playbook/${esc(slug)}"><span class="pb-dir-name">${esc(meta)}</span><span class="pb-dir-desc">${esc((all[k] && all[k].summary) || "")}</span></a>`;
    }).join("");
    return `${title}${sec.text ? `<p class="pb-dir-lead">${esc(sec.text)}</p>` : ""}<div class="pb-dir" contenteditable="false">${rows}</div>`;
  }
  return "";
}

function pbDocHtml(pb, moduleKey, slug) {
  return (pb.chapters || []).map((ch) => {
    const label = ch.label ? `<h2 class="pb-h2">${esc(ch.label)}</h2>` : "";
    return label + (ch.sections || []).map((sec) => pbSecHtml(sec, moduleKey, slug)).join("");
  }).join("");
}

const PB_DETAILS = [
  ["definition", "Definition"],
  ["owner", "Playbook owner"],
  ["roles", "Roles responsible"],
  ["due", "Due date"],
  ["time", "Total time required"],
  ["website", "Website"],
  ["portals", "Portal links"],
  ["skills", "Juno skills"],
];

const PB_SKILL_INFO = {
  "Hot Leads OS": "Finds leads, fills the pipeline and works the pipeline for each brand.",
  "Client Growth Referrals": "The referral and borrowed audience plan for winning the first clients.",
  "Formatting": "House format for docs, sheets and sites: brand colours, headings and naming.",
  "Keyword Planning": "Picks the target keyword for each page from real demand signals and quick wins.",
  "SEO Content Engine": "Keyword to outline to published page, with the on page checklist and technical checks.",
  "Backlink Building": "Finds link opportunities, tracks referring domains and records what landed.",
  "Social Insights Sync": "Pulls Meta reach and views into the workspace so social posts can be measured.",
  "Client Call Prep": "Builds a one page prep doc for every booked call: company, model and questions.",
  "Email Writing": "Subject, structure, length and tone rules for outbound and follow up email.",
  "Lead Generation": "Builds and cleans the U.S. prospect list and loads it into the pipeline.",
  "Dental Lead Enrichment": "Fills a dental clinic list with complete name, address, website, email and phone.",
  "Prospecting agent": "Runs firm list building, enrichment, referral email and board sync.",
  "Vendor Registration": "Finds private vendor and partner programmes the company can register on.",
  "U.S. Grant Intelligence": "Keeps the U.S. grant and programme database verified from official sources.",
  "Grant Company Matching": "Matches a company to funding programmes it actually qualifies for.",
  "Social Posting": "Brand separation, cadence and guardrails for scheduling social posts.",
  "Blog Pipeline": "Moves blog pieces through plan, draft, review, scheduled and published.",
  "Reel Making": "Spec and rules for short vertical video: size, timing, captions and sound.",
  "Content agent": "Keyword to published page to social post, run as one agent.",
  "SEO agent": "Builds the keyword set, scores live Search Console data and finds page gaps.",
  "Inbox agent": "Triages the shared inbox, drafts replies, flags hot leads and updates the CRM.",
  "Email Deliverability": "Keeps the sending domain healthy: records, reputation and list hygiene.",
};

function pbSkillSlug(name) {
  return String(name || "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "");
}
function pbSkillInfo(name) {
  return { desc: PB_SKILL_INFO[name] || "Saved Juno skill used by this playbook." };
}

function pbSideNavHtml() {
  return PB_DETAILS.map(([k, label]) => `<button class="pb-nav-row" type="button" data-pb-detail="${k}"><span>${esc(label)}</span></button>`).join("");
}

/* Each item in the left sidebar opens its own page on the right, so the
   sidebar stays a short list of names instead of a wall of values. */
function pbDetailData(pb, key, c, moduleKey, slug) {
  const meta = pb.meta || {};
  const domain = c && c.domain ? String(c.domain).replace(/^https?:\/\//, "").replace(/\/+$/, "") : "";
  const fill = (h) => String(h || "").replace(/\{slug\}/g, slug || "");
  if (key === "definition") {
    return { title: "Definition", body: `<p class="pb-detail-text">${esc(meta.definition || pb.summary || "")}</p>` };
  }
  if (key === "owner") {
    return { title: "Playbook owner", body: `<p class="pb-detail-lead">${esc(meta.owner || "Not set")}</p><p class="pb-detail-note">Owns this playbook and keeps it current.</p>` };
  }
  if (key === "roles") {
    const roles = meta.roles || [];
    return {
      title: "Roles responsible",
      body: roles.length
        ? `<div class="pb-chips">${roles.map((r) => `<span class="pb-chip">${esc(r)}</span>`).join("")}</div>`
        : `<p class="pb-detail-text">Not set.</p>`,
    };
  }
  if (key === "due") {
    return { title: "Due date", body: `<p class="pb-detail-lead">${esc(meta.dueDate || "Not set")}</p>` };
  }
  if (key === "time") {
    return { title: "Total time required", body: `<p class="pb-detail-lead">${esc(meta.time || "Not set")}</p>` };
  }
  if (key === "website") {
    return {
      title: "Website",
      body: domain
        ? `<p class="pb-detail-lead"><a href="https://${esc(domain)}" target="_blank" rel="noopener">${esc(domain)}</a></p><p class="pb-detail-note">Taken from the company profile.</p>`
        : `<p class="pb-detail-text">Not set on the company profile.</p><p class="pb-detail-note"><a href="#/profile/${esc(slug || "")}">Open the company profile</a> to add it.</p>`,
    };
  }
  if (key === "portals") {
    const links = (meta.portals || []).filter((p) => p && p.href);
    return {
      title: "Portal links",
      body: links.length
        ? `<div class="pb-portals">${links.map((p) => {
            const h = fill(p.href);
            const ext = /^https?:/i.test(h);
            const shown = h.replace(/^#\/?/, "");
            return `<a class="pb-portal-row" href="${esc(h)}"${ext ? ` target="_blank" rel="noopener"` : ""}><span class="pb-portal-name">${esc(p.label || h)}</span><span class="pb-portal-url">${esc(shown)}</span></a>`;
          }).join("")}</div>`
        : `<p class="pb-detail-text">No portal links set for this playbook.</p>`,
    };
  }
  if (key === "skills") {
    const skills = meta.skills || [];
    return {
      title: "Juno skills",
      body: skills.length
        ? `<p class="pb-detail-note">Click a skill to see what it does.</p><div class="pb-skill-list">${skills.map((name) => {
            const info = pbSkillInfo(name);
            const href = `#/${moduleKey}-playbook/${slug || ""}/skill/${pbSkillSlug(name)}`;
            return `<a class="pb-skill-row" href="${esc(href)}" data-pb-skill="${esc(name)}"><span class="pb-skill-name">${esc(name)}</span><span class="pb-skill-desc">${esc(info.desc)}</span></a>`;
          }).join("")}</div>`
        : `<p class="pb-detail-text">No saved skill for this section yet.</p>`,
    };
  }
  return null;
}

function pbSwatchHtml(list, attr) {
  return list.map(([name, hex]) => `<button class="pb-swatch" type="button" title="${esc(name)}" aria-label="${esc(name)}" style="background:${hex}" data-${attr}="${hex}"></button>`).join("");
}

function pbToolbarHtml() {
  const blocks = ["P", "H1", "H2", "H3", "H4"].map((t) => `<option value="${t}">${t === "P" ? "Paragraph" : "Heading " + t.slice(1)}</option>`).join("");
  const sizes = PB_SIZES.map((s) => `<option value="${s}">${s}px</option>`).join("");
  return `<div class="pb-toolbar" id="pbTool">
    <div class="pb-tool-row">
      <select class="pb-sel" id="pbBlock" aria-label="Paragraph style"><option value="">Style</option>${blocks}</select>
      <select class="pb-sel" id="pbSize" aria-label="Font size"><option value="">Size</option>${sizes}</select>
      <span class="pb-sep"></span>
      <button class="pb-tbtn" type="button" data-pb-cmd="bold" title="Bold"><b>B</b></button>
      <button class="pb-tbtn" type="button" data-pb-cmd="italic" title="Italic"><i>I</i></button>
      <button class="pb-tbtn" type="button" data-pb-cmd="underline" title="Underline"><u>U</u></button>
      <span class="pb-sep"></span>
      <button class="pb-tbtn" type="button" data-pb-cmd="insertUnorderedList" title="Bulleted list">Bullets</button>
      <button class="pb-tbtn" type="button" data-pb-cmd="insertOrderedList" title="Numbered list">Numbered</button>
      <button class="pb-tbtn" type="button" data-pb-cmd="link" title="Add a link">Link</button>
      <button class="pb-tbtn" type="button" data-pb-cmd="removeFormat" title="Clear formatting">Clear</button>
      <button class="pb-tbtn" type="button" data-pb-cmd="undo" title="Undo">Undo</button>
      <button class="pb-tbtn" type="button" data-pb-cmd="redo" title="Redo">Redo</button>
    </div>
    <div class="pb-tool-row">
      <span class="pb-tool-lab">Text colour</span>
      <div class="pb-swatches">${pbSwatchHtml(PB_TEXT_COLORS, "pb-color")}</div>
    </div>
    <div class="pb-tool-row">
      <span class="pb-tool-lab">Highlight</span>
      <div class="pb-swatches">${pbSwatchHtml(PB_MARK_COLORS, "pb-mark")}</div>
    </div>
  </div>`;
}

function wirePbCopy(scope) {
  scope.querySelectorAll(".pb-copy").forEach((b) => {
    if (b.dataset.pbBound) return;
    b.dataset.pbBound = "1";
    b.addEventListener("click", () => {
      const text = decodeURIComponent(b.dataset.copy || "");
      const done = () => toast("Copied to clipboard");
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(text).then(done).catch(() => pbFallbackCopy(text, done));
      } else {
        pbFallbackCopy(text, done);
      }
    });
  });
}

/* The table of contents is read from the headings inside the document, so any
   heading added, renamed or removed in the editor shows up on the next redraw. */
function pbRefreshToc(scope) {
  const doc = scope.querySelector("#pbDoc");
  const toc = scope.querySelector("#pbToc");
  if (!doc || !toc) return;
  const heads = Array.from(doc.querySelectorAll("h1, h2, h3, h4")).filter((h) => !h.classList.contains("pb-notoc") && h.textContent.trim());
  heads.forEach((h, i) => { h.id = "pbh-" + (i + 1); });
  if (!heads.length) {
    toc.innerHTML = `<div class="pb-none">No headings yet. Add a heading and it appears here.</div>`;
    return;
  }
  toc.innerHTML = heads.map((h, i) => {
    const lvl = Number(h.tagName.slice(1));
    return `<button class="pb-toc-row l${lvl}" type="button" data-pb-toc="pbh-${i + 1}">${esc(h.textContent.trim())}</button>`;
  }).join("");
  toc.querySelectorAll("[data-pb-toc]").forEach((b) => {
    b.addEventListener("click", () => {
      const target = doc.querySelector("#" + b.dataset.pbToc);
      if (target) target.scrollIntoView({ behavior: "smooth", block: "start" });
      toc.querySelectorAll(".pb-toc-row").forEach((r) => r.classList.toggle("on", r === b));
    });
  });
}

function pbLsKey(c, moduleKey) { return "bosPb:" + (c ? c.id : "ws") + ":" + moduleKey; }
function pbLocalGet(c, moduleKey) { try { return localStorage.getItem(pbLsKey(c, moduleKey)) || ""; } catch (e) { return ""; } }
function pbLocalSet(c, moduleKey, html) {
  try {
    if (html) localStorage.setItem(pbLsKey(c, moduleKey), html);
    else localStorage.removeItem(pbLsKey(c, moduleKey));
  } catch (e) {}
}

async function pbLoadDoc(c, moduleKey) {
  if (!c) return "";
  try {
    const { data, error } = await db.from("playbook_docs").select("html").eq("company_id", c.id).eq("module_key", moduleKey).limit(1);
    if (!error && data && data.length && data[0].html) return data[0].html;
  } catch (e) {}
  return pbLocalGet(c, moduleKey);
}

async function pbSaveDoc(c, moduleKey, html) {
  pbLocalSet(c, moduleKey, html);
  if (!c || !state.workspace) return { ok: false };
  try {
    const row = {
      workspace_id: state.workspace.id,
      company_id: c.id,
      module_key: moduleKey,
      html,
      updated_by: (state.user && state.user.email) || null,
      updated_at: new Date().toISOString(),
    };
    const { error } = await db.from("playbook_docs").upsert(row, { onConflict: "company_id,module_key" });
    return { ok: !error, error };
  } catch (e) {
    return { ok: false, error: e };
  }
}

async function pbDeleteDoc(c, moduleKey) {
  pbLocalSet(c, moduleKey, "");
  if (!c || !state.workspace) return;
  try {
    await db.from("playbook_docs").delete().eq("company_id", c.id).eq("module_key", moduleKey);
  } catch (e) {}
}

let pbRange = null;

function pbKeepRange() {
  const doc = document.getElementById("pbDoc");
  const sel = window.getSelection();
  if (!doc || !sel || !sel.rangeCount) return;
  const r = sel.getRangeAt(0);
  if (doc.contains(r.commonAncestorContainer)) pbRange = r.cloneRange();
}

document.addEventListener("selectionchange", () => {
  if (document.getElementById("pbDoc") && document.getElementById("pbDoc").classList.contains("editing")) pbKeepRange();
});

function pbApply(fn) {
  const doc = document.getElementById("pbDoc");
  if (!doc || !doc.classList.contains("editing")) return;
  doc.focus();
  if (pbRange) {
    try {
      const sel = window.getSelection();
      sel.removeAllRanges();
      sel.addRange(pbRange);
    } catch (e) {}
  }
  try {
    document.execCommand("styleWithCSS", false, true);
    fn();
  } catch (e) {}
  pbKeepRange();
}

function pbSetBlock(tag) {
  const v = String(tag || "P").toUpperCase();
  const low = v.toLowerCase();
  let ok = false;
  try { ok = document.execCommand("formatBlock", false, "<" + low + ">"); } catch (e) {}
  if (!ok) { try { document.execCommand("formatBlock", false, v); } catch (e) {} }
}

function pbSetSize(px) {
  const doc = document.getElementById("pbDoc");
  if (!doc) return;
  const sel = window.getSelection();
  if (!sel || !sel.rangeCount || sel.getRangeAt(0).collapsed) {
    toast("Select the text first, then pick a size");
    return;
  }
  try { document.execCommand("styleWithCSS", false, false); } catch (e) {}
  document.execCommand("fontSize", false, "7");
  doc.querySelectorAll('font[size="7"]').forEach((f) => {
    const span = document.createElement("span");
    span.style.fontSize = px + "px";
    while (f.firstChild) span.appendChild(f.firstChild);
    if (f.parentNode) f.parentNode.replaceChild(span, f);
  });
  try { document.execCommand("styleWithCSS", false, true); } catch (e) {}
}

function wirePbToolbar(scope) {
  const tool = scope.querySelector("#pbTool");
  if (!tool) return;
  tool.querySelectorAll("button").forEach((b) => b.addEventListener("mousedown", (e) => e.preventDefault()));
  tool.querySelectorAll("[data-pb-cmd]").forEach((b) => {
    b.addEventListener("click", () => {
      const cmd = b.dataset.pbCmd;
      if (cmd === "link") {
        pbApply(() => {
          const url = window.prompt("Link URL", "https://");
          if (url && url.trim()) document.execCommand("createLink", false, url.trim());
        });
        return;
      }
      pbApply(() => document.execCommand(cmd, false, null));
    });
  });
  const blockSel = tool.querySelector("#pbBlock");
  if (blockSel) blockSel.addEventListener("change", () => {
    const v = blockSel.value;
    blockSel.value = "";
    if (v) pbApply(() => pbSetBlock(v));
  });
  const sizeSel = tool.querySelector("#pbSize");
  if (sizeSel) sizeSel.addEventListener("change", () => {
    const v = Number(sizeSel.value || 0);
    sizeSel.value = "";
    if (v) pbApply(() => pbSetSize(v));
  });
  tool.querySelectorAll("[data-pb-color]").forEach((b) => {
    b.addEventListener("click", () => pbApply(() => document.execCommand("foreColor", false, b.dataset.pbColor)));
  });
  tool.querySelectorAll("[data-pb-mark]").forEach((b) => {
    b.addEventListener("click", () => pbApply(() => {
      const hex = b.dataset.pbMark;
      if (!document.execCommand("hiliteColor", false, hex)) document.execCommand("backColor", false, hex);
    }));
  });
}

function renderPlaybook(view, moduleKey, c) {
  const pb = (window.PLAYBOOKS || {})[moduleKey];
  const modLabel = (MODULES.find((m) => m.key === moduleKey) || {}).label || moduleKey;
  if (!pb || !(pb.chapters || []).length) {
    view.innerHTML = `<div class="empty"><strong>No playbook yet.</strong><p>This section does not have a playbook in the workspace.</p></div>`;
    return;
  }
  const slug = c ? c.slug : "";
  state.pbEdit = false;
  state.pbDoc = pbDocHtml(pb, moduleKey, slug);
  view.innerHTML = `<div class="pb">
    <div class="pb-hero">
      <div class="pb-kicker">${esc(modLabel)} playbook</div>
      <h2 class="pb-title">${esc(pb.title || modLabel + " Playbook")}</h2>
      <p class="pb-summary">${esc(pb.summary || "")}</p>
    </div>
    <div class="pb-cols">
      <aside class="pb-side">
        <nav class="pb-card pb-nav" aria-label="Playbook details">
          <div class="pb-card-title">Playbook details</div>
          ${pbSideNavHtml()}
        </nav>
        <nav class="pb-toc-card" aria-label="Table of contents">
          <div class="pb-card-title">Table of contents</div>
          <div class="pb-toc" id="pbToc"></div>
        </nav>
      </aside>
      <section class="pb-main">
        <div id="pbPanelDoc">
          <div class="pb-bar">
            <span class="pb-state" id="pbState">Built in</span>
            <div class="pb-bar-actions">
              <button class="btn btn-primary" id="pbEdit" type="button">Edit content</button>
              <button class="btn btn-primary hide" id="pbSave" type="button">Save</button>
              <button class="btn btn-ghost hide" id="pbCancel" type="button">Cancel</button>
              <button class="link-btn" id="pbReset" type="button">Reset to original</button>
            </div>
          </div>
          ${pbToolbarHtml()}
          <article class="pb-doc" id="pbDoc"></article>
        </div>
        <div class="pb-panel-detail hide" id="pbPanelDetail">
          <div class="pb-detail-nav">
            <button class="link-btn" id="pbBack" type="button">Back to the playbook</button>
            <span class="pb-detail-crumbs" id="pbCrumbs"></span>
          </div>
          <div class="pb-detail-kicker" id="pbDetailKicker"></div>
          <h2 class="pb-detail-title" id="pbDetailTitle"></h2>
          <div class="pb-detail-body" id="pbDetailBody"></div>
        </div>
      </section>
    </div>
  </div>`;
  const docEl = view.querySelector("#pbDoc");
  const editBtn = view.querySelector("#pbEdit");
  const saveBtn = view.querySelector("#pbSave");
  const cancelBtn = view.querySelector("#pbCancel");
  const resetBtn = view.querySelector("#pbReset");
  const stateEl = view.querySelector("#pbState");
  const toolEl = view.querySelector("#pbTool");
  const panelDoc = view.querySelector("#pbPanelDoc");
  const panelDetail = view.querySelector("#pbPanelDetail");
  const detailKicker = view.querySelector("#pbDetailKicker");
  const detailTitle = view.querySelector("#pbDetailTitle");
  const detailBody = view.querySelector("#pbDetailBody");
  const crumbs = view.querySelector("#pbCrumbs");
  const backBtn = view.querySelector("#pbBack");
  const navRows = Array.from(view.querySelectorAll("[data-pb-detail]"));
  const tocEl = view.querySelector("#pbToc");
  let panel = { kind: "doc" };
  docEl.innerHTML = state.pbDoc;
  pbRefreshToc(view);
  wirePbCopy(view);
  wirePbToolbar(view);

  const baseHash = "#/" + moduleKey + "-playbook/" + slug;
  const setHash = (tail) => {
    const h = tail ? baseHash + "/" + tail : baseHash;
    if (location.hash === h) return;
    try { history.replaceState(null, "", h); } catch (e) { location.hash = h; }
  };
  const markNav = (key) => navRows.forEach((r) => r.classList.toggle("on", r.dataset.pbDetail === key));

  const showDoc = () => {
    panel = { kind: "doc" };
    panelDetail.classList.add("hide");
    panelDoc.classList.remove("hide");
    markNav("");
    setHash("");
  };

  const wireSkillLinks = () => {
    detailBody.querySelectorAll("[data-pb-skill]").forEach((a) => {
      a.addEventListener("click", (e) => {
        e.preventDefault();
        showSkill(a.dataset.pbSkill);
      });
    });
  };

  const showDetail = (key) => {
    const d = pbDetailData(pb, key, c, moduleKey, slug);
    if (!d) return showDoc();
    panel = { kind: "detail", key };
    detailKicker.textContent = modLabel + " playbook";
    detailTitle.textContent = d.title;
    detailBody.innerHTML = d.body;
    crumbs.innerHTML = "";
    backBtn.textContent = "Back to the playbook";
    if (key === "skills") wireSkillLinks();
    panelDoc.classList.add("hide");
    panelDetail.classList.remove("hide");
    markNav(key);
    setHash("detail/" + key);
  };

  const showSkill = (name) => {
    const info = pbSkillInfo(name);
    panel = { kind: "skill", name };
    detailKicker.textContent = "Juno skill";
    detailTitle.textContent = name;
    detailBody.innerHTML = `<p class="pb-detail-text">${esc(info.desc)}</p>`;
    crumbs.innerHTML = `<span class="pb-crumb-sep">/</span><button class="pb-crumb" type="button" id="pbCrumbSkills">Juno skills</button>`;
    backBtn.textContent = "Back to Juno skills";
    const crumbBtn = crumbs.querySelector("#pbCrumbSkills");
    if (crumbBtn) crumbBtn.addEventListener("click", () => showDetail("skills"));
    panelDoc.classList.add("hide");
    panelDetail.classList.remove("hide");
    markNav("skills");
    setHash("skill/" + pbSkillSlug(name));
  };

  navRows.forEach((r) => r.addEventListener("click", () => showDetail(r.dataset.pbDetail)));
  backBtn.addEventListener("click", () => {
    if (panel.kind === "skill") showDetail("skills");
    else showDoc();
  });
  /* Any table of contents entry brings the document back before it scrolls. */
  tocEl.addEventListener("click", () => {
    if (panel.kind !== "doc") showDoc();
  }, true);

  const setEditing = (on) => {
    state.pbEdit = !!on;
    docEl.contentEditable = on ? "true" : "false";
    docEl.classList.toggle("editing", !!on);
    toolEl.classList.toggle("on", !!on);
    editBtn.classList.toggle("hide", !!on);
    saveBtn.classList.toggle("hide", !on);
    cancelBtn.classList.toggle("hide", !on);
    resetBtn.classList.toggle("hide", !!on);
    if (on) { pbRange = null; docEl.focus(); }
  };
  const redraw = () => {
    pbRefreshToc(view);
    wirePbCopy(view);
  };

  let tocTimer = null;
  docEl.addEventListener("input", () => {
    clearTimeout(tocTimer);
    tocTimer = setTimeout(redraw, 350);
  });

  editBtn.addEventListener("click", () => setEditing(true));
  cancelBtn.addEventListener("click", () => {
    docEl.innerHTML = state.pbDoc;
    setEditing(false);
    redraw();
  });
  saveBtn.addEventListener("click", async () => {
    const html = docEl.innerHTML;
    saveBtn.disabled = true;
    const res = await pbSaveDoc(c, moduleKey, html);
    saveBtn.disabled = false;
    state.pbDoc = html;
    setEditing(false);
    redraw();
    stateEl.textContent = res.ok ? "Saved for this company" : "Saved on this device only";
    toast(res.ok ? "Playbook saved for this company" : "Saved on this device only");
  });
  resetBtn.addEventListener("click", async () => {
    if (!window.confirm("Restore the original playbook for this company? Your edits to this section are replaced.")) return;
    const base = pbDocHtml(pb, moduleKey, slug);
    await pbDeleteDoc(c, moduleKey);
    state.pbDoc = base;
    docEl.innerHTML = base;
    setEditing(false);
    redraw();
    stateEl.textContent = "Original restored";
    toast("Original playbook restored");
  });

  /* A saved copy for this company replaces the built in copy once it arrives. */
  pbLoadDoc(c, moduleKey).then((html) => {
    if (!html || state.pbEdit || !view.contains(docEl)) return;
    state.pbDoc = html;
    docEl.innerHTML = html;
    redraw();
    stateEl.textContent = "Edited for this company";
  });

  /* A shared link can point straight at one detail page or one skill. */
  const parts = (location.hash || "").replace(/^#\/?/, "").split("/").filter(Boolean);
  const tail = parts[0] === moduleKey + "-playbook" && (parts[1] || "") === slug ? parts.slice(2) : [];
  if (tail[0] === "detail" && PB_DETAILS.some((d) => d[0] === tail[1])) {
    showDetail(tail[1]);
  } else if (tail[0] === "skill") {
    const want = tail[1];
    const name = ((pb.meta && pb.meta.skills) || []).find((s) => pbSkillSlug(s) === want);
    if (name) showSkill(name);
  }
}

/* ---------------- email sequences ---------------- */

/* What a brand new sequence starts with: three emails on the days 0, 4 and 9,
   written in the house style. The sections marked ai are filled in for each
   business from its lead record; the fixed text stays the same for everyone. */
const SEQ_NEW_STEPS = [
  { day_offset: 0, subject: "Bookkeeping Help for {{company}}", blocks: [
    { kind: "ai", text: "One or two sentences that show we looked closely at their business. Name something specific and fair about them from the facts given (what they do, their sector, their title). Calm and factual, no flattery." },
    { kind: "ai", text: "One sentence that connects what you just wrote to their books and tax filing, without overclaiming." },
    { kind: "fixed", text: "I am Steven, Sales and Marketing Analyst at Agiele Finance. We handle bookkeeping, tax filing and part time CFO work for small businesses in the US and Canada.\n\nWe will look at one client's books for 30 minutes and send you a short list of what we would clean up. It is free and there is no obligation.\n\nIf a short call is useful, pick a time here: {{cta}}" },
  ] },
  { day_offset: 4, subject: "A Follow Up for {{company}}", blocks: [
    { kind: "ai", text: "One short sentence that shows you remember their business, then one line on how the small details slip as a business grows." },
    { kind: "fixed", text: "Following up on my note last week. If the books are in good shape, tell me and I will stop writing.\n\nIf a quick look at one client's books is useful, pick a time here: {{cta}}" },
  ] },
  { day_offset: 9, subject: "Closing the Loop With {{company}}", blocks: [
    { kind: "ai", text: "One short sentence that shows you remember what their business does." },
    { kind: "fixed", text: "Last note from me. If bookkeeping or tax filing is on your list this quarter, the offer stands: 30 minutes on one client's books, then a short written list of what we would fix.\n\nPick a time here: {{cta}}" },
  ] },
];

async function seqApi(action, payload) {
  try {
    const { data } = await db.auth.getSession();
    const token = data && data.session ? data.session.access_token : "";
    if (!token) return { ok: false, error: "Sign in again and retry." };
    const r = await fetch("/api/sequences", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(Object.assign({ action: action, token: token, workspaceId: state.workspace.id }, payload || {})),
    });
    const j = await r.json().catch(() => ({}));
    if (!r.ok || !j.ok) return Object.assign({ ok: false, error: j.error || ("The server said " + r.status) }, j);
    return j;
  } catch (e) {
    return { ok: false, error: String((e && e.message) || e) };
  }
}

function seqDraftFrom(seq, steps) {
  return {
    name: seq.name || "",
    status: seq.status === "paused" ? "paused" : "active",
    daily_cap: Number(seq.daily_cap) || 25,
    ai_context: seq.ai_context || "",
    cta_url: seq.cta_url || "",
    from_name: seq.from_name || "Steven",
    from_email: seq.from_email || "clientsuccess@agiele.com",
    reply_to: seq.reply_to || seq.from_email || "clientsuccess@agiele.com",
    signer_email: seq.signer_email || "",
    sender_title: seq.sender_title || "",
    sender_company: seq.sender_company || "",
    sender_site: seq.sender_site || "",
    sender_phone: seq.sender_phone || "",
    sender_address: seq.sender_address || "",
    steps: (steps || []).map((s) => ({
      day_offset: Number(s.day_offset) || 0,
      subject: s.subject || "",
      blocks: (Array.isArray(s.blocks) ? s.blocks : []).map((b) => ({ kind: b && b.kind === "fixed" ? "fixed" : "ai", text: String((b && b.text) || "") })),
    })),
  };
}

async function seqEnrollTicked(seqId, ids) {
  if (!ids || !ids.length) { toast("Tick the leads you want to add first."); return; }
  toast("Adding " + n0(ids.length) + " leads to the sequence...");
  const r = await seqApi("enroll", { sequenceId: seqId, leadIds: ids });
  if (!r.ok) { toast(r.error || "Could not add the leads."); return; }
  const sk = (r.skipped || []).length;
  toast(n0(r.added) + " leads added. First email goes out on " + leadDay(r.start) + (sk ? ". " + n0(sk) + " skipped." : "."));
  state.leadSel = [];
  renderView();
}

async function seqSave(view, c) {
  const d = state.seqDraft;
  if (!d || !state.seqId) return;
  if (!String(d.name || "").trim()) { toast("Give the sequence a name first."); return; }
  const patch = {
    name: String(d.name).trim().slice(0, 120),
    status: d.status === "paused" ? "paused" : "active",
    daily_cap: Math.max(1, Math.min(200, Number(d.daily_cap) || 25)),
    ai_context: String(d.ai_context || "").slice(0, 4000),
    cta_url: String(d.cta_url || "").trim().slice(0, 300),
    from_name: String(d.from_name || "").trim().slice(0, 80) || "Steven",
    from_email: String(d.from_email || "").trim().slice(0, 120) || "clientsuccess@agiele.com",
    reply_to: String(d.reply_to || "").trim().slice(0, 120) || "clientsuccess@agiele.com",
    signer_email: String(d.signer_email || "").trim().slice(0, 120) || null,
    sender_title: String(d.sender_title || "").trim().slice(0, 80),
    sender_company: String(d.sender_company || "").trim().slice(0, 80),
    sender_site: String(d.sender_site || "").trim().slice(0, 120),
    sender_phone: String(d.sender_phone || "").trim().slice(0, 40),
    sender_address: String(d.sender_address || "").trim().slice(0, 160),
    updated_at: new Date().toISOString(),
  };
  const { error } = await db.from("email_sequences").update(patch).eq("id", state.seqId);
  if (error) { toast("Could not save: " + error.message); return; }
  const rows = d.steps.map((s, i) => ({
    workspace_id: state.workspace.id,
    sequence_id: state.seqId,
    position: i + 1,
    day_offset: i === 0 ? 0 : Math.max(1, Math.min(90, Number(s.day_offset) || 1)),
    subject: String(s.subject || "").trim().slice(0, 200),
    blocks: (s.blocks || []).filter((b) => String(b.text || "").trim()).map((b) => ({ kind: b.kind === "fixed" ? "fixed" : "ai", text: String(b.text).trim() })),
  }));
  if (!rows.length) { toast("Add at least one email before saving."); return; }
  if (!rows.some((r) => r.blocks.some((b) => b.kind === "fixed") || r.subject)) { toast("Every email needs a subject or some text."); return; }
  const { error: ie } = await db.from("email_steps").upsert(rows, { onConflict: "sequence_id,position" });
  if (ie) { toast("Could not save the emails: " + ie.message); return; }
  const { error: de } = await db.from("email_steps").delete().eq("sequence_id", state.seqId).gt("position", rows.length);
  if (de) { toast("Could not tidy the removed emails: " + de.message); return; }
  state.seqDraft = null;
  state.seqDraftFor = null;
  toast("Sequence saved.");
  await renderSequences(view, c);
}

async function seqCreate(view, c) {
  const nameEl = document.getElementById("nsName");
  const ctxEl = document.getElementById("nsContext");
  const capEl = document.getElementById("nsCap");
  const name = String((nameEl && nameEl.value) || "").trim();
  if (!name) { toast("Give the sequence a name first."); return; }
  const cap = Math.max(1, Math.min(200, Number((capEl && capEl.value) || 25) || 25));
  const { data, error } = await db.from("email_sequences").insert({
    workspace_id: state.workspace.id,
    company_id: c.id,
    name: name.slice(0, 120),
    status: "active",
    daily_cap: cap,
    ai_context: String((ctxEl && ctxEl.value) || "").trim().slice(0, 4000) || null,
    created_by: state.user.email || null,
  }).select("id").single();
  if (error) { toast("Could not create it: " + error.message); return; }
  const seqId = data.id;
  const rows = SEQ_NEW_STEPS.map((s, i) => ({ workspace_id: state.workspace.id, sequence_id: seqId, position: i + 1, day_offset: s.day_offset, subject: s.subject, blocks: s.blocks }));
  const { error: e2 } = await db.from("email_steps").insert(rows);
  if (e2) toast("Sequence made, but the starter emails did not save: " + e2.message);
  state.seqId = seqId;
  state.seqNew = false;
  state.seqDraft = null;
  state.seqDraftFor = null;
  toast("Sequence created with 3 starter emails. Edit anything you like, then save.");
  await renderSequences(view, c);
}

function seqPreviewCard(r) {
  return `<div class="card" style="margin-top:10px"><div style="display:flex;justify-content:space-between;align-items:center;gap:10px">
      <strong>Preview for ${esc(r.to || "")}</strong><button class="link-btn" type="button" id="sqPrevClose">Close</button></div>
    <div class="mini" style="margin-top:8px">Subject</div>
    <div><strong>${esc(r.subject || "")}</strong></div>
    <div class="mini" style="margin-top:8px">Text version</div>
    <pre style="white-space:pre-wrap;font-family:inherit;font-size:13px;background:#f8fafc;border:1px solid #e3e7ef;border-radius:8px;padding:10px;margin:6px 0 0">${esc(r.text || "")}</pre>
  </div>`;
}

async function renderSequences(view, c) {
  if (!state.isBoss && state.myRole !== "member") {
    view.innerHTML = `<div class="empty"><strong>Email sequences belong to the sales team.</strong><p>Ask an owner or admin of this workspace to set them up.</p></div>`;
    return;
  }
  const seqR = await db.from("email_sequences").select("*").eq("company_id", c.id).order("created_at", { ascending: true });
  if (seqR.error) { view.innerHTML = `<div class="empty"><strong>Sequences could not load.</strong><p>${esc(seqR.error.message)}</p></div>`; return; }
  const seqs = seqR.data || [];
  /* Signature details each person filled in under Onboarding, Email signature. */
  const profs = ((await db.from("staff_profiles").select("*").eq("workspace_id", state.workspace.id)).data) || [];
  const teamRows = state.team || ((await db.from("team_members").select("*").eq("workspace_id", state.workspace.id)).data) || [];
  if (state.seqId && !seqs.some((s) => s.id === state.seqId)) { state.seqId = null; state.seqDraft = null; state.seqDraftFor = null; }
  if (!state.seqNew && !state.seqId && seqs.length) state.seqId = seqs[0].id;
  const seq = seqs.find((s) => s.id === state.seqId) || null;

  let steps = [];
  let enr = [];
  let sends = [];
  let sentAll = 0;
  if (seq) {
    steps = ((await db.from("email_steps").select("*").eq("sequence_id", seq.id).order("position", { ascending: true })).data) || [];
    enr = ((await db.from("sequence_enrollments").select("*").eq("sequence_id", seq.id).order("created_at", { ascending: false }).limit(300)).data) || [];
    sends = ((await db.from("sequence_sends").select("id,step_position,status,sent_at,to_email,subject,error").eq("sequence_id", seq.id).order("created_at", { ascending: false }).limit(15)).data) || [];
    const cnt = await db.from("sequence_sends").select("id", { count: "exact", head: true }).eq("sequence_id", seq.id).eq("status", "sent");
    sentAll = cnt.count || 0;
    if (!state.seqDraft || state.seqDraftFor !== seq.id) {
      state.seqDraft = seqDraftFrom(seq, steps);
      state.seqDraftFor = seq.id;
    }
  }
  const activeN = enr.filter((e) => e.status === "active").length;
  const unsubN = enr.filter((e) => e.status === "unsubscribed").length;
  const d = state.seqDraft;

  const tabs = seqs.length ? `<div class="tabs" style="margin-bottom:10px">${seqs.map((s) => `<button class="tab${s.id === state.seqId ? " on" : ""}" data-seqtab="${esc(s.id)}">${esc(s.name)}${s.status === "paused" ? " (paused)" : ""}</button>`).join("")}<button class="tab" data-seqnew="1">+ New sequence</button></div>` : "";

  const newCard = state.seqNew || !seqs.length ? `<div class="card" style="margin-bottom:12px">
      <div style="font-weight:600">New sequence</div>
      <div class="mini" style="margin-top:4px">Three starter emails come with it: day 0, then 4 and 9 business days later. Weekends and public holidays are always skipped.</div>
      <div style="margin-top:10px"><label class="mini">Name</label><input class="input" id="nsName" placeholder="Bookkeeping outreach" style="width:100%"></div>
      <div style="margin-top:10px"><label class="mini">What the AI should know about the offer (it uses this when writing the AI sections)</label><textarea class="input" id="nsContext" rows="3" style="width:100%" placeholder="Agiele Finance does bookkeeping, tax filing and part time CFO work for small businesses in the US and Canada. We offer a free 30 minute review of one client's books."></textarea></div>
      <div style="margin-top:10px"><label class="mini">Emails per day (keep it at 25 or under on the current mail plan)</label><input class="input" id="nsCap" type="number" min="1" max="200" value="25" style="width:110px"></div>
      <div style="margin-top:12px;display:flex;gap:8px;align-items:center">
        <button class="btn btn-primary" type="button" id="nsCreate">Create sequence</button>
        ${seqs.length ? `<button class="link-btn" type="button" id="nsCancel">Cancel</button>` : ""}
      </div>
    </div>` : "";

  const stepsHtml = d ? d.steps.map((st, si) => {
    const blocksHtml = st.blocks.map((b, bi) => `<div style="margin-top:10px;padding:10px;border:1px solid #e3e7ef;border-radius:8px;background:#f8fafc">
        <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap">
          <select class="input" data-sqblk="${si}:${bi}:kind" style="width:auto">
            <option value="ai"${b.kind === "ai" ? " selected" : ""}>Written by AI for each business</option>
            <option value="fixed"${b.kind === "fixed" ? " selected" : ""}>Same text for everyone</option>
          </select>
          <button class="link-btn" type="button" data-sqrmblk="${si}:${bi}">Remove</button>
        </div>
        <textarea class="input" rows="3" style="width:100%;margin-top:8px" data-sqblk="${si}:${bi}:text" placeholder="${b.kind === "fixed" ? "The text that stays the same. {{company}}, {{first_name}}, {{cta}} are allowed." : "What the AI should write here, in one line."}">${esc(b.text || "")}</textarea>
      </div>`).join("");
    return `<div class="card" style="margin-bottom:10px">
      <div style="display:flex;justify-content:space-between;align-items:center;gap:10px;flex-wrap:wrap">
        <strong>Email ${si + 1}</strong>
        <div style="display:flex;gap:10px;align-items:center;flex-wrap:wrap">
          ${si === 0 ? `<span class="mini">Goes out on the next business day after a lead is added</span>` : `<label class="mini">Business days after the email before it <input class="input" type="number" min="1" max="60" style="width:70px;display:inline-block;margin-left:6px" data-sqstep="${si}:day_offset" value="${esc(st.day_offset)}"></label>`}
          ${d.steps.length > 1 ? `<button class="link-btn" type="button" data-sqrmstep="${si}">Remove this email</button>` : ""}
        </div>
      </div>
      <div style="margin-top:8px"><label class="mini">Subject line (leave empty and the AI writes one per business)</label>
        <input class="input" data-sqstep="${si}:subject" value="${esc(st.subject || "")}" placeholder="Leave empty and the AI writes it" style="width:100%"></div>
      ${blocksHtml}
      <div style="margin-top:10px"><button class="btn" type="button" data-sqaddblk="${si}">Add a section</button></div>
    </div>`;
  }).join("") : "";

  const enrRows = enr.slice(0, 200).map((e) => `<tr>
      <td><strong>${esc(e.company_name || e.email)}</strong><div class="mini">${esc(e.email)}</div></td>
      <td>${esc(e.step_position)} of ${n0(steps.length || 0)}</td>
      <td>${esc(e.next_send_on ? leadDay(e.next_send_on) : "")}</td>
      <td><span class="pill${e.status === "active" ? " green" : (e.status === "unsubscribed" || e.status === "stopped") ? " amber" : ""}">${esc(e.status)}</span>${e.stopped_reason ? `<div class="mini">${esc(e.stopped_reason)}</div>` : ""}</td>
      <td style="white-space:nowrap">${e.status === "active" ? `<button class="btn" type="button" data-sqprev="${esc(e.id)}">Preview</button> <button class="btn" type="button" data-sqstop="${esc(e.id)}">Stop</button>` : ""}</td>
    </tr>`).join("");
  const profFor = (em) => {
    const k = String(em || "").toLowerCase();
    if (!k) return null;
    return profs.find((p) => String(p.work_email || "").toLowerCase() === k) || profs.find((p) => String(p.email || "").toLowerCase() === k) || null;
  };
  const signerRows = teamRows.map((t) => {
    const pr = profFor(t.email);
    return { email: String(t.email || "").toLowerCase(), name: t.name || t.email, work: (pr && pr.work_email) || t.email, prof: pr };
  }).filter((r) => r.email);
  const signProf = d ? profFor(d.signer_email || d.from_email) : null;
  const signerHtml = d ? `<div style="display:flex;gap:12px;flex-wrap:wrap;margin-top:10px;align-items:flex-end">
          <div><label class="mini">Signed by (their signature from Onboarding)</label>
            <select class="input" id="sqSigner" style="width:250px"><option value="">Pick the person who signs</option>${signerRows.map((r) => `<option value="${esc(r.email)}"${String(d.signer_email || "").toLowerCase() === r.email || (!d.signer_email && String(d.from_email || "").toLowerCase() === String(r.work || "").toLowerCase()) ? " selected" : ""}>${esc(r.name)}${r.prof && r.prof.full_name ? " (signature saved)" : ""}</option>`).join("")}</select></div>
          ${signProf ? `<div class="mini" style="max-width:420px">Every email ends with <strong>${esc(signProf.full_name || d.from_name)}</strong>${signProf.title ? ", " + esc(signProf.title) : ""}${signProf.phone ? ", " + esc(signProf.phone) : ""}${signProf.booking_url ? ", booking link " + esc(signProf.booking_url) : ""}, taken from their Onboarding signature. Change it there and emails follow.</div>` : `<div class="mini" style="max-width:420px">No signature saved for ${esc(d.signer_email || d.from_email || "this address")} yet. That person can fill it in under Onboarding, Email signature, and these emails will pick it up.</div>`}
        </div>` : "";

  const enrHtml = enr.length ? table(["Lead", "Step", "Next email", "Status", ""], [enrRows]) : `<div class="mini">Nobody in this sequence yet. Open Prospect Pipeline, tick the leads you want, then press this sequence's button in the ticked bar.</div>`;

  const sendRows = sends.map((s) => `<tr>
      <td>${esc(s.to_email || "")}</td>
      <td>${esc(s.step_position)}</td>
      <td><span class="pill${s.status === "sent" ? " green" : " red"}">${esc(s.status)}</span></td>
      <td>${esc(s.sent_at ? leadWhen(s.sent_at) : "")}</td>
      <td>${esc(s.subject || "")}${s.error ? `<div class="mini">${esc(s.error)}</div>` : ""}</td>
    </tr>`).join("");

  view.innerHTML = `<div class="grid g4">
      ${kpi("Sequences", n0(seqs.length), "For " + esc(c.name))}
      ${kpi("In sequence", n0(activeN), seq ? "Active leads in this sequence" : "Pick a sequence")}
      ${kpi("Sent", n0(sentAll), "Emails sent by this sequence")}
      ${kpi("Unsubscribed", n0(unsubN), "Removed from this sequence")}
    </div>
    ${tabs}
    ${newCard}
    ${seq && d ? `<div class="card" style="margin-bottom:12px">
        <div style="display:flex;justify-content:space-between;align-items:center;gap:10px;flex-wrap:wrap">
          <strong>Sequence settings</strong>
          <div style="display:flex;gap:8px;flex-wrap:wrap">
            <button class="btn" type="button" id="seqToggle">${d.status === "paused" ? "Resume this sequence" : "Pause this sequence"}</button>
            <button class="btn btn-primary" type="button" id="seqSave">Save the sequence</button>
          </div>
        </div>
        <div style="display:flex;gap:12px;flex-wrap:wrap;margin-top:10px">
          <div style="flex:1;min-width:220px"><label class="mini">Name</label><input class="input" data-sqf="name" value="${esc(d.name)}" style="width:100%"></div>
          <div><label class="mini">Emails per day</label><input class="input" type="number" min="1" max="200" data-sqf="daily_cap" value="${esc(d.daily_cap)}" style="width:110px"></div>
          <div><label class="mini">Status</label><div style="padding-top:8px"><span class="pill${d.status === "paused" ? " amber" : " green"}">${d.status === "paused" ? "Paused" : "Active"}</span></div></div>
        </div>
        <div style="margin-top:10px"><label class="mini">What the AI should know about the offer</label><textarea class="input" rows="2" data-sqf="ai_context" style="width:100%">${esc(d.ai_context || "")}</textarea></div>
        ${signerHtml}
        <div style="display:flex;gap:12px;flex-wrap:wrap;margin-top:10px">
          <div style="flex:1;min-width:220px"><label class="mini">Call to action link</label><input class="input" data-sqf="cta_url" value="${esc(d.cta_url || "")}" style="width:100%"></div>
          <div><label class="mini">From name</label><input class="input" data-sqf="from_name" value="${esc(d.from_name || "")}" style="width:140px"></div>
          <div><label class="mini">From email</label><input class="input" data-sqf="from_email" value="${esc(d.from_email || "")}" style="width:230px"></div>
        </div>
        <div class="mini" style="margin-top:8px">Signature lines sit under every email, in this order: ${esc([d.from_name, d.sender_title, d.sender_company, d.sender_site, d.from_email, d.sender_phone, d.sender_address].filter(Boolean).join(" / "))}. An unsubscribe link and the list headers are added to every email automatically.</div>
      </div>
      ${stepsHtml}
      <div class="card" style="margin-bottom:12px"><button class="btn" type="button" id="seqAddStep">+ Add another email to the sequence</button></div>
      <div class="card">
        <div style="display:flex;justify-content:space-between;align-items:center;gap:10px;flex-wrap:wrap">
          <strong>Leads in this sequence (${n0(enr.length)})</strong>
          <button class="btn" type="button" id="seqRun">Send due emails now</button>
        </div>
        <div class="mini" style="margin-top:4px">A daily job sends whatever is due, one step per lead, on business days only. The button sends today's due emails right away.</div>
        <div id="seqPrevHost"></div>
        <div style="margin-top:10px">${enrHtml}</div>
      </div>
      ${sends.length ? `<div class="card" style="margin-top:12px"><strong>Last sends</strong><div style="margin-top:8px">${table(["To", "Step", "Status", "When", "Subject"], [sendRows])}</div></div>` : ""}` : ""}`;

  /* ---- wiring ---- */
  view.querySelectorAll("[data-seqtab]").forEach((b) => b.addEventListener("click", () => {
    state.seqId = b.dataset.seqtab; state.seqDraft = null; state.seqDraftFor = null; state.seqNew = false;
    renderSequences(view, c);
  }));
  view.querySelectorAll("[data-seqnew]").forEach((b) => b.addEventListener("click", () => { state.seqNew = true; state.seqId = null; state.seqDraft = null; state.seqDraftFor = null; renderSequences(view, c); }));
  const nsCreate = view.querySelector("#nsCreate");
  if (nsCreate) nsCreate.addEventListener("click", () => seqCreate(view, c));
  const nsCancel = view.querySelector("#nsCancel");
  if (nsCancel) nsCancel.addEventListener("click", () => { state.seqNew = false; renderSequences(view, c); });

  const signSel = view.querySelector("#sqSigner");
  if (signSel) signSel.addEventListener("change", () => {
    if (!state.seqDraft) return;
    const pick = String(signSel.value || "").toLowerCase();
    const row = signerRows.find((r) => r.email === pick);
    if (!row) { state.seqDraft.signer_email = ""; renderSequences(view, c); return; }
    state.seqDraft.signer_email = row.email;
    if (row.work) state.seqDraft.from_email = row.work;
    state.seqDraft.from_name = (row.prof && row.prof.full_name) || row.name;
    if (row.prof) {
      if (row.prof.title) state.seqDraft.sender_title = row.prof.title;
      if (row.prof.phone) state.seqDraft.sender_phone = row.prof.phone;
      if (row.prof.booking_url) state.seqDraft.cta_url = row.prof.booking_url;
    }
    renderSequences(view, c);
  });
  view.querySelectorAll("[data-sqf]").forEach((el) => el.addEventListener("input", () => {
    if (!state.seqDraft) return;
    state.seqDraft[el.dataset.sqf] = el.type === "number" ? Number(el.value) : el.value;
  }));
  view.querySelectorAll("[data-sqstep]").forEach((el) => el.addEventListener("input", () => {
    if (!state.seqDraft) return;
    const parts = el.dataset.sqstep.split(":");
    const st = state.seqDraft.steps[Number(parts[0])];
    if (!st) return;
    st[parts[1]] = parts[1] === "day_offset" ? Number(el.value) : el.value;
  }));
  view.querySelectorAll("[data-sqblk]").forEach((el) => {
    const h = () => {
      if (!state.seqDraft) return;
      const parts = el.dataset.sqblk.split(":");
      const st = state.seqDraft.steps[Number(parts[0])];
      if (!st) return;
      const blk = st.blocks[Number(parts[1])];
      if (blk) blk[parts[2]] = el.value;
    };
    el.addEventListener("input", h);
    el.addEventListener("change", h);
  });
  view.querySelectorAll("[data-sqaddblk]").forEach((b) => b.addEventListener("click", () => {
    if (!state.seqDraft) return;
    const st = state.seqDraft.steps[Number(b.dataset.sqaddblk)];
    if (!st) return;
    st.blocks.push({ kind: "ai", text: "" });
    renderSequences(view, c);
  }));
  view.querySelectorAll("[data-sqrmblk]").forEach((b) => b.addEventListener("click", () => {
    if (!state.seqDraft) return;
    const parts = b.dataset.sqrmblk.split(":");
    const st = state.seqDraft.steps[Number(parts[0])];
    if (!st) return;
    st.blocks.splice(Number(parts[1]), 1);
    renderSequences(view, c);
  }));
  view.querySelectorAll("[data-sqrmstep]").forEach((b) => b.addEventListener("click", () => {
    if (!state.seqDraft) return;
    if (state.seqDraft.steps.length <= 1) return;
    state.seqDraft.steps.splice(Number(b.dataset.sqrmstep), 1);
    renderSequences(view, c);
  }));
  const addStep = view.querySelector("#seqAddStep");
  if (addStep) addStep.addEventListener("click", () => {
    if (!state.seqDraft) return;
    const last = state.seqDraft.steps[state.seqDraft.steps.length - 1];
    state.seqDraft.steps.push({ day_offset: Math.min(60, (Number(last && last.day_offset) || 0) + 5), subject: "", blocks: [{ kind: "ai", text: "One short sentence that shows you remember their business." }, { kind: "fixed", text: "Short note here.\n\nPick a time here: {{cta}}" }] });
    renderSequences(view, c);
  });
  const saveBtn = view.querySelector("#seqSave");
  if (saveBtn) saveBtn.addEventListener("click", async () => { saveBtn.disabled = true; await seqSave(view, c); });
  const toggleBtn = view.querySelector("#seqToggle");
  if (toggleBtn) toggleBtn.addEventListener("click", async () => {
    if (!state.seqDraft) return;
    state.seqDraft.status = state.seqDraft.status === "paused" ? "active" : "paused";
    await seqSave(view, c);
  });
  const runBtn = view.querySelector("#seqRun");
  if (runBtn) runBtn.addEventListener("click", async () => {
    runBtn.disabled = true;
    runBtn.textContent = "Sending...";
    const r = await seqApi("run", {});
    if (!r.ok) { toast(r.error || "Could not send."); runBtn.disabled = false; runBtn.textContent = "Send due emails now"; return; }
    if (r.note) toast(r.note);
    else toast(n0(r.sent || 0) + " sent" + (r.failed ? ", " + n0(r.failed) + " failed" : "") + (r.skipped ? ", " + n0(r.skipped) + " skipped" : "") + "." + (r.errors && r.errors[0] ? " " + r.errors[0] : ""));
    await renderSequences(view, c);
  });
  view.querySelectorAll("[data-sqprev]").forEach((b) => b.addEventListener("click", async () => {
    const host = view.querySelector("#seqPrevHost");
    if (!host) return;
    host.innerHTML = `<div class="card" style="margin-top:10px"><div class="mini">Writing the preview...</div></div>`;
    const r = await seqApi("preview", { sequenceId: state.seqId, enrollmentId: b.dataset.sqprev });
    if (!r.ok) { host.innerHTML = `<div class="card" style="margin-top:10px"><div class="mini">${esc(r.error || "Could not make a preview.")}</div></div>`; return; }
    host.innerHTML = seqPreviewCard(r);
    const cl = host.querySelector("#sqPrevClose");
    if (cl) cl.addEventListener("click", () => { host.innerHTML = ""; });
  }));
  view.querySelectorAll("[data-sqstop]").forEach((b) => b.addEventListener("click", async () => {
    b.disabled = true;
    const { error } = await db.from("sequence_enrollments").update({ status: "stopped", stopped_reason: "stopped by " + (state.user.email || "admin"), next_send_on: null, updated_at: new Date().toISOString() }).eq("id", b.dataset.sqstop);
    if (error) { toast(error.message); b.disabled = false; return; }
    toast("Stopped. They get no more emails from this sequence.");
    await renderSequences(view, c);
  }));
}

async function renderView() {
  const c = currentCompany();
  if (!moduleAllowed(state.module)) {
    $("crumb").textContent = state.workspace ? state.workspace.name : "Workspace";
    $("pageTitle").textContent = "No access";
    $("headRight").innerHTML = "";
    $("subNav").innerHTML = "";
    $("view").innerHTML = `<div class="empty"><strong>This section is not open to you.</strong><p>An owner or admin sets who sees which sections and which companies, under Team. Ask them to add it.</p></div>`;
    return;
  }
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
  /* A Playbook tab reads a guide, not live tables, so it skips the data load. */
  if (isPlaybookKey(state.module)) {
    renderPlaybook(view, state.module.slice(0, -9), c);
    return;
  }
  view.innerHTML = `<div class="empty">Loading</div>`;

  const search = await get("search_metrics", { company_id: c.id }, { column: "month", asc: true });
  const ga = await get("ga_metrics", { company_id: c.id }, { column: "month", asc: true });
  const keywords = await get("keywords", { company_id: c.id });
  const ktRows = await get("keyword_tracker", { company_id: c.id });
  const clients = await get("clients", { company_id: c.id });
  /* The pipeline is edited from other screens and from the API too, so it
     always reads the leads fresh instead of trusting the page cache. */
  if (state.module === "pipeline") dropLeadCache();
  const leads = await get("leads", { company_id: c.id });
  const tech = await get("tech_stack", { company_id: c.id });
  const plan = await get("content_plan", { company_id: c.id });
  const partners = await get("partners", { company_id: c.id });
  const forms = await get("forms", { company_id: c.id }, { column: "created_at", asc: false });
  const channels = await get("social_channels", { company_id: c.id });
  const socialPosts = await get("social_posts", { company_id: c.id });
  const team = await get("team_members", { workspace_id: state.workspace.id });
  state.team = team;
  const conns = await get("connections", { company_id: c.id });
  /* Connections belong to a company. Anything shared by the whole group sits
     on the Universal company, so every page answers "what feeds this business". */
  const allConns = conns;

  const recent = search.slice(-3);
  const imp90 = recent.reduce((s, r) => s + Number(r.impressions || 0), 0);
  const clk90 = recent.reduce((s, r) => s + Number(r.clicks || 0), 0);
  const posAvg = recent.length ? recent.reduce((s, r) => s + Number(r.avg_position || 0), 0) / recent.filter((r) => r.avg_position).length || null : null;
  const gaRecent = ga[ga.length - 1];
  const pipeline = leads.filter(isLead);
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
    case "kpi": {
      /* One number per person, the one that matters most for their seat,
         measured against a dated timeline. Owners and admins see everyone,
         can add a seat, log progress and change targets; everyone else
         sees only their own row. */
      const krowsAll = await get("staff_kpis", { workspace_id: state.workspace.id });
      const meEmail = String(state.user.email || "").toLowerCase();
      const meTeam = (team || []).find((t) => String(t.email || "").toLowerCase() === meEmail) || null;
      const meFirst = String((meTeam && meTeam.name) || "").trim().split(/\s+/)[0].toLowerCase();
      const canEditKpi = !!state.isBoss;
      /* A member only ever sees their own seat. Owners and admins see every
         seat, and the database sends a member their own row only. */
      const krows = canEditKpi ? krowsAll : krowsAll.filter((r) => {
        const e = String(r.email || "").toLowerCase();
        if (e) return e === meEmail;
        const fn = String(r.person_name || "").trim().split(/\s+/)[0].toLowerCase();
        return !!meFirst && fn === meFirst;
      });
      const mineK = krows.find((r) => String(r.email || "").toLowerCase() === meEmail)
        || (meFirst ? krows.find((r) => String(r.person_name || "").trim().split(/\s+/)[0].toLowerCase() === meFirst) : null)
        || null;
      const kpeople = canEditKpi
        ? krows.slice().sort((a, b) => (Number(a.position || 0) - Number(b.position || 0)) || String(a.person_name || "").localeCompare(String(b.person_name || "")))
        : (mineK ? [mineK] : []);
      /* Anyone on the team who does not have a seat yet can be given one. */
      const kHasSeat = (t) => {
        const e = String(t.email || "").toLowerCase();
        const fn = String(t.name || "").trim().split(/\s+/)[0].toLowerCase();
        return krows.some((r) => String(r.email || "").toLowerCase() === e)
          || (!!fn && krows.some((r) => String(r.person_name || "").trim().split(/\s+/)[0].toLowerCase() === fn));
      };
      const kavail = canEditKpi ? (team || []).filter((t) => t.email && !kHasSeat(t)) : [];
      const fmtKD = (d) => (d ? new Date(String(d).slice(0, 10) + "T12:00:00").toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" }) : "no date");
      const kDays = (d) => (d ? Math.ceil((new Date(String(d).slice(0, 10) + "T23:59:59") - new Date()) / 86400000) : null);
      const kCountdown = (d, hit) => {
        if (hit) return "reached";
        const dl = kDays(d);
        if (dl == null) return "";
        if (dl < 0) return Math.abs(dl) + (Math.abs(dl) === 1 ? " day past" : " days past");
        return dl === 0 ? "due today" : dl + (dl === 1 ? " day left" : " days left");
      };
      const msRowHtml = (m) => `<div class="kpi-msrow" data-ms><input class="input" data-mslabel placeholder="Milestone" value="${esc(m && m.label || "")}" /><input class="input" data-mstarget type="number" placeholder="Target" value="${m && m.target != null ? esc(m.target) : ""}" /><input class="input" data-msdue type="date" value="${m && m.due ? esc(String(m.due).slice(0, 10)) : ""}" /><button class="link-btn" data-msdel type="button" style="margin-top:0">Remove</button></div>`;
      const kFormHtml = (row, withPerson) => `
        ${withPerson ? `<div style="margin-bottom:12px;max-width:420px"><span class="mini">Who is this for</span><select class="input" data-kpif="person">${kavail.map((t) => `<option value="${esc(t.email)}" data-name="${esc(t.name || "")}">${esc((t.name || t.email) + "  ·  " + t.email)}</option>`).join("")}</select></div>` : ""}
        <div class="kpi-editgrid">
          <label><span class="mini">Job role</span><input class="input" data-kpif="role" value="${esc(row.job_role || "")}" placeholder="Sales Executive" /></label>
          <label><span class="mini">The one number</span><input class="input" data-kpif="label" value="${esc(row.kpi_label || "")}" placeholder="New MRR added" /></label>
          <label><span class="mini">Measured in</span><select class="input" data-kpif="unit"><option value="usd"${(row.kpi_unit || "usd") === "usd" ? " selected" : ""}>Dollars</option><option value="count"${row.kpi_unit === "count" ? " selected" : ""}>Count</option><option value="pct"${row.kpi_unit === "pct" ? " selected" : ""}>Percent</option></select></label>
          <label><span class="mini">Started on</span><input class="input" data-kpif="start" type="date" value="${esc(String(row.start_date || "").slice(0, 10))}" /></label>
        </div>
        <div style="margin-top:10px"><label><span class="mini">Why this is the one</span><input class="input" data-kpif="why" value="${esc(row.why || "")}" placeholder="One line" /></label></div>
        <div style="margin-top:14px"><div class="mini" style="margin-bottom:6px">Milestones</div><div data-kpims>${(Array.isArray(row.milestones) ? row.milestones : []).map(msRowHtml).join("")}</div>
          <button class="link-btn" data-kpimsadd type="button">Add milestone</button></div>
        <div style="margin-top:14px;display:flex;gap:10px;align-items:center"><button class="btn btn-primary" data-kpisave type="button">${withPerson ? "Add KPI" : "Save KPI"}</button><button class="link-btn" data-kpicancel type="button" style="margin-top:0">Cancel</button></div>`;
      const kRefresh = () => { Object.keys(state.cache).forEach((k) => { if (k.indexOf("staff_kpis") === 0) delete state.cache[k]; }); renderView(); };
      const kWireMs = (root) => root.querySelectorAll("[data-msdel]").forEach((b) => {
        if (b.dataset.wired) return;
        b.dataset.wired = "1";
        b.addEventListener("click", () => { const row = b.closest("[data-ms]"); if (row) row.remove(); });
      });
      const kWireForm = (box, mode, row) => {
        const addMs = box.querySelector("[data-kpimsadd]");
        const msBox = box.querySelector("[data-kpims]");
        if (addMs && msBox) addMs.addEventListener("click", () => { msBox.insertAdjacentHTML("beforeend", msRowHtml(null)); kWireMs(msBox); });
        kWireMs(box);
        const cancel = box.querySelector("[data-kpicancel]");
        if (cancel) cancel.addEventListener("click", () => { if (mode === "edit") box.style.display = "none"; else renderView(); });
        const save = box.querySelector("[data-kpisave]");
        if (!save) return;
        save.addEventListener("click", async () => {
          const val = (f) => String((box.querySelector('[data-kpif="' + f + '"]') || {}).value || "").trim();
          const msNew = Array.from((msBox || box).querySelectorAll("[data-ms]")).map((r) => ({
            label: String((r.querySelector("[data-mslabel]") || {}).value || "").trim(),
            target: Number((r.querySelector("[data-mstarget]") || {}).value || 0),
            due: String((r.querySelector("[data-msdue]") || {}).value || "").slice(0, 10) || null,
          })).filter((m) => m.label || m.target).sort((a, b) => String(a.due || "9999").localeCompare(String(b.due || "9999")));
          const patch = {
            job_role: val("role") || null,
            kpi_label: val("label") || "Main KPI",
            kpi_unit: val("unit") || "usd",
            start_date: val("start") || null,
            why: val("why") || null,
            milestones: msNew,
            updated_at: new Date().toISOString(),
          };
          save.disabled = true;
          let error = null;
          if (mode === "add") {
            const sel = box.querySelector('[data-kpif="person"]');
            const email = sel ? String(sel.value || "").toLowerCase() : "";
            if (!email) { save.disabled = false; toast("Pick a person first."); return; }
            const nm = sel && sel.selectedOptions && sel.selectedOptions[0] ? String(sel.selectedOptions[0].dataset.name || "").trim() : "";
            const body = Object.assign({ workspace_id: state.workspace.id, email, person_name: nm ? nm.split(/\s+/)[0] : email.split("@")[0], current_value: 0, position: krows.length + 1 }, patch);
            delete body.updated_at;
            const res = await db.from("staff_kpis").insert(body);
            error = res && res.error;
            if (!error) state.kpiWho = null;
          } else {
            const res = await db.from("staff_kpis").update(patch).eq("id", row.id);
            error = res && res.error;
          }
          save.disabled = false;
          if (error) { toast(error.message); return; }
          toast(mode === "add" ? "KPI added." : "KPI saved.");
          kRefresh();
        });
      };
      if (!kpeople.length) {
        if (!canEditKpi || !kavail.length) {
          view.innerHTML = `<div class="empty"><strong>No KPI set here yet.</strong><p>An owner or admin sets the one number a seat is accountable for, with the dates it is measured against.</p></div>`;
          break;
        }
        view.innerHTML = `<div class="empty"><strong>No KPI seats yet.</strong><p>Pick a person, name the one number that matters for their seat, and add the dates it is measured against.</p></div>
          <div class="sec"><div class="sec-head"><h2>Add a KPI</h2><span class="mini">Owners and admins can add one for anyone on the team</span></div>
          <div class="card" id="kpiAddBox">${kFormHtml({}, true)}</div></div>`;
        const nb = $("kpiAddBox");
        if (nb) kWireForm(nb, "add", null);
        break;
      }
      const whoK = kpeople.find((r) => r.id === state.kpiWho) || mineK || kpeople[0];
      state.kpiWho = whoK.id;
      const kUnit = whoK.kpi_unit || "usd";
      const kNum = (v) => (kUnit === "usd" ? money(v) : kUnit === "pct" ? Number(v || 0).toLocaleString() + "%" : n0(v));
      const kCur = Number(whoK.current_value || 0);
      const kms = (Array.isArray(whoK.milestones) ? whoK.milestones : []).slice().sort((a, b) => String(a.due || "9999").localeCompare(String(b.due || "9999")));
      const kTop = kms.length ? Number(kms[kms.length - 1].target || 0) : 0;
      const kNext = kms.find((m) => kCur < Number(m.target || 0)) || (kms.length ? kms[kms.length - 1] : null);
      const kPct = kTop ? Math.max(0, Math.min(100, Math.round((kCur / kTop) * 100))) : 0;
      const kStatus = (m) => {
        if (kCur >= Number(m.target || 0)) return `<span class="pill green">Hit</span>`;
        const dl = kDays(m.due);
        if (dl != null && dl < 0) return `<span class="pill red">Past due</span>`;
        return `<span class="pill amber">Open</span>`;
      };
      const kSales = (whoK.job_role || "").toLowerCase().indexOf("ceo") >= 0
        ? krows.filter((r) => r.id !== whoK.id && String(r.job_role || "").toLowerCase().indexOf("sales") >= 0)
        : [];
      /* Two seats with the same first name get their role beside the name. */
      const kTab = (r) => {
        const f = String(r.person_name || r.email || "Person").trim().split(/\s+/)[0];
        const clash = kpeople.filter((x) => String(x.person_name || x.email || "").trim().split(/\s+/)[0] === f).length > 1;
        return clash && r.job_role ? f + " (" + r.job_role + ")" : f;
      };
      const kTabs = canEditKpi
        ? `<div class="tabs">${kpeople.map((r) => `<button class="tab${r.id === whoK.id ? " on" : ""}" data-kpiwho="${esc(r.id)}" type="button">${esc(kTab(r))}</button>`).join("")}${kavail.length ? `<button class="tab" id="kpiAddOpen" type="button">+ Add a seat</button>` : ""}</div>`
        : `<div class="mini" style="margin-bottom:12px">This is your own KPI. Other seats are only visible to owners and admins.</div>`;
      view.innerHTML = `
        ${kTabs}
        <div class="card kpihero">
          <div class="kpi-top"><span class="kpi-who">${esc(whoK.person_name || whoK.email || "Person")}</span><span class="pill">${esc(whoK.job_role || "Role not set")}</span></div>
          <div class="mini" style="margin-top:10px">The one number: ${esc(whoK.kpi_label || "Main KPI")}</div>
          <div class="kpi-nums"><span class="kpi-now">${kNum(kCur)}</span><span class="kpi-goal">${kNext ? "of " + kNum(kNext.target) : "no target set"}</span></div>
          <div class="kpibar"><span style="width:${kPct}%"></span></div>
          <div class="stat-sub">${kNext ? `${kPct}% of ${kNum(kTop)}. Next milestone: ${esc(kNext.label || "milestone")} at ${kNum(kNext.target)} by ${fmtKD(kNext.due)}${kDays(kNext.due) != null ? " · " + kCountdown(kNext.due, kCur >= Number(kNext.target || 0)) : ""}` : "No milestones yet."}</div>
          ${whoK.why ? `<div class="mini" style="margin-top:8px">${esc(whoK.why)}</div>` : ""}
          ${canEditKpi ? `<div style="margin-top:14px;display:flex;gap:8px;flex-wrap:wrap;align-items:center"><input class="input" id="kpiCur" type="number" step="1" min="0" value="${kCur}" style="max-width:160px" /><button class="btn btn-primary" id="kpiLog" type="button">Log progress</button><button class="link-btn" id="kpiEdit" type="button" style="margin-top:0">Edit KPI</button></div>` : ""}
        </div>
        <div class="sec"><div class="sec-head"><h2>Timeline</h2><span class="mini">Counting from ${fmtKD(whoK.start_date)}</span></div>
          <div class="card">${kms.length ? table(["Milestone", "Target", "Due", "Countdown", "Status"], kms.map((m) => `<tr><td>${esc(m.label || "milestone")}</td><td class="num">${kNum(m.target)}</td><td>${fmtKD(m.due)}</td><td class="mini">${kCountdown(m.due, kCur >= Number(m.target || 0))}</td><td>${kStatus(m)}</td></tr>`), 1) : `<div class="empty">No milestones yet.</div>`}</div></div>
        ${kSales.length ? `<div class="sec"><div class="sec-head"><h2>Sales seats against their own timelines</h2><span class="mini">Each seat counts only its own closed revenue</span></div>
          <div class="card">${table(["Person", "Now", "Next milestone", "Due", "Status"], kSales.map((r) => {
            const c0 = Number(r.current_value || 0);
            const m0 = (Array.isArray(r.milestones) ? r.milestones : []).slice().sort((a, b) => String(a.due || "9999").localeCompare(String(b.due || "9999")));
            const nx = m0.find((m) => c0 < Number(m.target || 0)) || m0[m0.length - 1] || null;
            return `<tr><td>${esc(r.person_name || r.email || "Person")}</td><td class="num">${kNum(c0)}</td><td>${nx ? esc(nx.label || "milestone") + " at " + kNum(nx.target) : "no target"}</td><td class="mini">${nx ? fmtKD(nx.due) : ""}</td><td>${nx ? (c0 >= Number(nx.target || 0) ? `<span class="pill green">Hit</span>` : ((kDays(nx.due) != null && kDays(nx.due) < 0) ? `<span class="pill red">Past due</span>` : `<span class="pill amber">${kCountdown(nx.due, false)}</span>`)) : ""}</td></tr>`;
          }), 1)}</div></div>` : ""}
        ${canEditKpi ? `<div class="sec" id="kpiEditBox" style="display:none"><div class="sec-head"><h2>Edit this KPI</h2><span class="mini">Role, the number, and the dates it is measured against</span></div>
          <div class="card" id="kpiEditCard">${kFormHtml(whoK, false)}</div></div>` : ""}
        ${canEditKpi && kavail.length ? `<div class="sec" id="kpiAddSec" style="display:none"><div class="sec-head"><h2>Add a KPI for someone on the team</h2><span class="mini">They see it the next time they open this section</span></div>
          <div class="card" id="kpiAddBox">${kFormHtml({}, true)}</div></div>` : ""}`;
      view.querySelectorAll("[data-kpiwho]").forEach((b) => b.addEventListener("click", () => { state.kpiWho = b.dataset.kpiwho; renderView(); }));
      const kLog = $("kpiLog");
      if (kLog) kLog.addEventListener("click", async () => {
        const v = Number($("kpiCur").value);
        if (!isFinite(v) || v < 0) { toast("Enter a number first."); return; }
        kLog.disabled = true;
        const { error } = await db.from("staff_kpis").update({ current_value: v, updated_at: new Date().toISOString() }).eq("id", whoK.id);
        kLog.disabled = false;
        if (error) { toast(error.message); return; }
        toast("Progress logged.");
        kRefresh();
      });
      const kEdit = $("kpiEdit");
      if (kEdit) kEdit.addEventListener("click", () => {
        const box = $("kpiEditBox");
        if (box) { box.style.display = box.style.display === "none" ? "" : "none"; if (box.style.display === "") box.scrollIntoView({ behavior: "smooth", block: "start" }); }
      });
      const kAddOpen = $("kpiAddOpen");
      if (kAddOpen) kAddOpen.addEventListener("click", () => {
        const box = $("kpiAddSec");
        if (box) { box.style.display = box.style.display === "none" ? "" : "none"; if (box.style.display === "") box.scrollIntoView({ behavior: "smooth", block: "start" }); }
      });
      const kEditCard = $("kpiEditCard");
      if (kEditCard) kWireForm(kEditCard, "edit", whoK);
      const kAddBox = $("kpiAddBox");
      if (kAddBox) kWireForm(kAddBox, "add", null);
      break;
    }

    case "keywords": {
      /* Keyword tracker: the most searched terms in the company's area, one card
         per keyword group. Rows live in Supabase keyword_tracker: Google Search
         Console position, impressions and clicks, Google Ads monthly volume.
         Clicking a card opens the full keyword list for that group. */
      const KW_CATS = ["hire", "question", "service"];
      let kwSel = null;
      const inTop = (r, n) => r.position != null && Number(r.position) > 0 && Number(r.position) <= n;
      const rankPill = (p) => {
        if (p == null || !(Number(p) > 0)) return `<span class="pill">not ranking</span>`;
        const n = Math.round(Number(p));
        return `<span class="pill ${n <= 10 ? "green" : n <= 20 ? "amber" : ""}">#${n}</span>`;
      };
      if (!ktRows.length) {
        view.innerHTML = `<div class="empty"><strong>No keywords tracked for ${esc(c.name)} yet.</strong>
          <p>Nothing is recorded in the keyword tracker for this company so far.</p></div>`;
        break;
      }
      const kwCats = [];
      ktRows.forEach((r) => { if (kwCats.indexOf(r.category) < 0) kwCats.push(r.category); });
      kwCats.sort((a, b) => (KW_CATS.indexOf(a) < 0 ? 9 : KW_CATS.indexOf(a)) - (KW_CATS.indexOf(b) < 0 ? 9 : KW_CATS.indexOf(b)));
      const kwTitle = {};
      ktRows.forEach((r) => { if (!kwTitle[r.category]) kwTitle[r.category] = r.card_title || r.category; });
      const kwStats = (rows) => {
        const t = rows.length;
        const top3 = rows.filter((r) => inTop(r, 3)).length;
        const top10 = rows.filter((r) => inTop(r, 10)).length;
        const top20 = rows.filter((r) => inTop(r, 20)).length;
        return {
          t, top3, top10, top20, mid: top10 - top3, low: top20 - top10, nr: t - top20,
          nodata: rows.filter((r) => r.position == null).length,
          vol: rows.reduce((s, r) => s + Number(r.volume || 0), 0),
          imp: rows.reduce((s, r) => s + Number(r.impressions || 0), 0),
          clk: rows.reduce((s, r) => s + Number(r.clicks || 0), 0),
        };
      };
      const kwAll = kwStats(ktRows);
      const kwFrom = ktRows.map((r) => r.window_start).filter(Boolean).sort()[0];
      const kwTo = ktRows.map((r) => r.window_end).filter(Boolean).sort().slice(-1)[0];
      const kwDay = (d) => new Date(d + "T00:00:00").toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" });
      const kwWindow = kwFrom && kwTo ? kwDay(kwFrom) + " to " + kwDay(kwTo) : "";
      const kwSeg = (n, t, cls, label) => `<span class="${cls}" style="width:${((n / Math.max(1, t)) * 100).toFixed(2)}%" title="${label} ${n0(n)}"></span>`;
      const kwCard = (cat) => {
        const s = kwStats(ktRows.filter((r) => r.category === cat));
        const on = kwSel === cat;
        return `<article class="kwcard${on ? " on" : ""}" data-kwcat="${esc(cat)}" role="button" tabindex="0" aria-expanded="${on ? "true" : "false"}">
          <div class="kwhead"><h3>${esc(kwTitle[cat])}</h3><span class="pill">${n0(s.t)} tracked</span></div>
          <div class="kwlines"><span><b>${n0(s.top10)}</b> in the top 10</span><span><b>${n0(s.top20)}</b> in the top 20</span></div>
          <div class="kwbar">${kwSeg(s.top3, s.t, "s3", "Top 3")}${kwSeg(s.mid, s.t, "s10", "4 to 10")}${kwSeg(s.low, s.t, "s20", "11 to 20")}${kwSeg(s.nr, s.t, "snr", "Not ranking")}</div>
          <div class="kwlegend">
            <div><i class="kwdot d3"></i>Top 3 <b>${n0(s.top3)}</b></div>
            <div><i class="kwdot d10"></i>4 to 10 <b>${n0(s.mid)}</b></div>
            <div><i class="kwdot d20"></i>11 to 20 <b>${n0(s.low)}</b></div>
            <div><i class="kwdot dnr"></i>Not ranking <b>${n0(s.nr)}</b></div>
          </div>
          <div class="kwfoot"><b>${n0(s.nodata)}</b> not seen in Google yet</div>
          <div class="kwmetrics"><span>Search volume <b>${n0(s.vol)}</b>/mo</span><span>Impressions <b>${n0(s.imp)}</b></span><span>Clicks <b>${n0(s.clk)}</b></span></div>
          <div class="kwopen">${on ? "Hide keywords" : "Show " + n0(s.t) + " keywords"} <span aria-hidden="true">${on ? "\u2191" : "\u2193"}</span></div>
        </article>`;
      };
      const kwN = (v) => (v == null ? "-" : n0(v));
      const kwTable = (cat) => {
        const rows = ktRows.filter((r) => r.category === cat).slice().sort((a, b) => {
          const av = a.volume == null ? -1 : Number(a.volume);
          const bv = b.volume == null ? -1 : Number(b.volume);
          if (bv !== av) return bv - av;
          const ap = a.position == null ? 999 : Number(a.position);
          const bp = b.position == null ? 999 : Number(b.position);
          return ap - bp;
        });
        const body = rows.map((r) => `<tr><td>${esc(r.keyword)}</td><td>${rankPill(r.position)}</td><td class="num">${kwN(r.volume)}</td><td class="num">${kwN(r.impressions)}</td><td class="num">${kwN(r.clicks)}</td><td class="mini">${esc(r.target_page || "not mapped")}</td></tr>`);
        return table(["Keyword", "Google position", "Volume/mo", "Impressions", "Clicks", "Page"], body, 2);
      };
      const kwDraw = () => {
        const selRows = kwSel ? ktRows.filter((r) => r.category === kwSel) : [];
        view.innerHTML = `<div class="grid g4">
            ${kpi("Keywords tracked", n0(kwAll.t), "in " + kwCats.length + " groups")}
            ${kpi("In the top 10", n0(kwAll.top10), n0(kwAll.top3) + " in the top 3")}
            ${kpi("In the top 20", n0(kwAll.top20), n0(kwAll.nr) + " not ranking")}
            ${kpi("Searches a month", n0(kwAll.vol), n0(kwAll.imp) + " impressions, " + n0(kwAll.clk) + " clicks")}
          </div>
          <div class="sec"><div class="sec-head"><h2>Keyword groups</h2><span class="mini">Click a card to see every keyword in it</span></div>
            <div class="grid g3 kwgrid">${kwCats.map(kwCard).join("")}</div></div>
          ${kwSel ? `<div class="sec" id="kwDetail"><div class="sec-head"><h2>${esc(kwTitle[kwSel])}</h2>
            <span class="mini">${n0(selRows.length)} keywords, highest search volume first</span></div>
            <div class="card">${kwTable(kwSel)}</div></div>`
          : `<div class="sec"><div class="empty">Click a card to open its keyword list: every tracked keyword with its Google position, monthly searches, impressions and clicks.</div></div>`}
          <div class="mini" style="margin-top:14px">Positions and impressions: Google Search Console, ${esc(kwWindow)}. Search volume: Google Ads monthly average. A dash means that number has not been measured yet. Not seen in Google yet means Search Console showed no impressions for that keyword in the window.</div>`;
        view.querySelectorAll(".kwcard").forEach((el) => {
          const open = () => {
            kwSel = kwSel === el.dataset.kwcat ? null : el.dataset.kwcat;
            kwDraw();
            const d = $("kwDetail");
            if (d) d.scrollIntoView({ behavior: "smooth", block: "start" });
          };
          el.addEventListener("click", open);
          el.addEventListener("keydown", (e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); open(); } });
        });
      };
      kwDraw();
      break;
    }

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
        <div class="card">${pipeline.length ? table(["Contact", "Company", "Stage", "Email"], pipeline.slice(0, 10).map((l) => `<tr><td><button class="link-btn" type="button" data-lead="${esc(l.id)}" style="font-weight:600;text-align:left">${esc(l.name)}</button></td><td>${esc(l.company || "")}</td><td><span class="pill">${esc(l.stage || "")}</span></td><td class="mini">${esc(l.email || "")}</td></tr>`)) : `<div class="empty">No contacts yet.</div>`}</div></div>`;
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

    case "marketing": {
      const blogPlan = plan.filter((p) => !isSocialPost(p));
      view.innerHTML = `<div class="grid g4">
        ${kpi("Social followers", n0(channels.reduce((s, ch) => s + Number(ch.followers || 0), 0)), channels.length + (channels.length === 1 ? " channel" : " channels"))}
        ${kpi("Social posts", n0(socialPosts.length), "Read from the public profiles")}
        ${kpi("Pieces published", n0(blogPlan.filter((p) => ["Published", "Indexed", "Ranking"].indexOf(p.stage || "") >= 0).length), "Live on the site")}
        ${kpi("Ranking", n0(blogPlan.filter((p) => p.stage === "Ranking").length), "Position 20 or better")}
      </div>
      <div class="sec"><div class="sec-head"><h2>Social</h2><span class="mini"><a href="#/${esc(c.slug)}/social">Open social posts</a></span></div>
        <div class="card">${channels.length ? table(["Channel", "Handle", "Followers", "Posts", "Last post"], channels.map((ch) => `<tr><td>${esc(ch.platform === "instagram" ? "Instagram" : ch.platform === "facebook" ? "Facebook" : ch.platform)}</td><td class="mini">${esc(ch.handle || "")}</td><td class="num">${n0(ch.followers)}</td><td class="num">${ch.total_posts ? n0(ch.total_posts) : socialPosts.filter((p) => p.platform === ch.platform).length}</td><td class="mini">${ch.last_post_at ? new Date(ch.last_post_at).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" }) : "not recorded"}</td></tr>`)) : `<div class="empty">No social channels read for this company yet.</div>`}</div></div>
      <div class="sec"><div class="sec-head"><h2>Content</h2><span class="mini"><a href="#/${esc(c.slug)}/blog-plan">Open blog plan</a></span></div>
        <div class="card">${blogPlan.length ? table(["Title", "Target query", "Stage"], blogPlan.slice().sort((a, b) => (CONTENT_STAGES.indexOf(a.stage || "Ideated") - CONTENT_STAGES.indexOf(b.stage || "Ideated")) || String(a.title).localeCompare(String(b.title))).slice(0, 8).map((p) => `<tr><td>${esc(p.title)}</td><td class="mini">${esc(p.target_query || "not set")}</td><td><span class="pill">${esc(p.stage || "")}</span></td></tr>`)) : `<div class="empty">No blog pieces planned for this company yet.</div>`}</div></div>
      <div class="sec"><div class="sec-head"><h2>Brand assets</h2><span class="mini"><a href="#/${esc(c.slug)}/brand-assets">Open brand assets</a></span></div>
        <div class="card"><div class="mini">Logos, profile and cover art, brand colours and business details, each with a download button.</div></div></div>
      <div class="sec"><div class="sec-head"><h2>Search and content</h2></div>
        <div class="grid g3">
          ${kpi("Search impressions, 3 months", n0(imp90), "Google Search only")}
          ${kpi("Queries ranking", n0(keywords.filter((k) => Number(k.position) > 0 && Number(k.position) <= 20).length), "Position 20 or better")}
          ${kpi("Sessions, latest month", gaRecent ? n0(gaRecent.sessions) : "not measured", "GA4")}
        </div></div>`;
      break;
    }

    case "brand-assets": {
      const kit = await get("brand_assets", { company_id: c.id }, { column: "sort_order", asc: true });
      if (!kit.length) {
        view.innerHTML = `<div class="empty"><strong>No brand assets yet for ${esc(c.name)}.</strong>
          <p>Logos, artwork, colours and business details added to this company will show here with download buttons.</p></div>`;
        break;
      }
      const of = (cat) => kit.filter((a) => a.category === cat);
      const logos = of("logo"), profiles = of("profile"), covers = of("cover"), social = of("social"), docs = of("document"), colours = of("colour"), details = of("detail");
      const fileCount = kit.filter((a) => a.file_url).length;
      const dlHref = (a) => { const u = String(a.file_url || ""); return u + (u.indexOf("?") >= 0 ? "&" : "?") + "download=" + encodeURIComponent(a.file_name || "download"); };
      const assetCard = (a) => `<div class="asset-card">
          ${a.file_url ? `<a class="asset-thumb" href="${esc(a.file_url)}" target="_blank" rel="noopener" aria-label="Open ${esc(a.title)}"><img src="${esc(a.file_url)}" alt="${esc(a.title)}" loading="lazy" /></a>` : ""}
          <div class="asset-body">
            <div class="asset-title">${esc(a.title)}</div>
            ${a.subtitle ? `<div class="asset-sub">${esc(a.subtitle)}</div>` : ""}
            ${a.description ? `<div class="asset-desc">${esc(a.description)}</div>` : ""}
            ${a.file_url ? `<div class="asset-actions"><a class="btn btn-primary btn-sm" href="${esc(dlHref(a))}" rel="noopener">Download</a><a class="link-btn" href="${esc(a.file_url)}" target="_blank" rel="noopener">Open</a></div>` : ""}
          </div>
        </div>`;
      const fileSection = (title, items, emptyMsg) => `<div class="sec"><div class="sec-head"><h2>${title}</h2><span class="mini">${items.length ? n0(items.length) + (items.length === 1 ? " file" : " files") : "nothing added yet"}</span></div>
        ${items.length ? `<div class="asset-grid">${items.map(assetCard).join("")}</div>` : `<div class="empty">${emptyMsg}</div>`}</div>`;
      const heroLogo = logos[0] || profiles[0];
      const swatches = colours.length ? `<div class="brand-swatches">${colours.map((s) => `<button class="swatch" type="button" data-copyhex="${esc(s.description || "")}" title="Copy ${esc(s.description || "")}"><div class="swatch-chip" style="background:${esc(s.description || "#fff")}"></div><div class="swatch-name">${esc(s.title)}</div><div class="swatch-hex">${esc(s.description || "")}</div></button>`).join("")}</div>` : `<div class="empty">No brand colours added yet.</div>`;
      const detailsText = c.name + "\n\n" + details.map((d) => d.title + ": " + (d.description || "")).join("\n") + "\n";
      const detailBlock = details.length ? `<div class="detail-grid">${details.map((d) => `<div class="detail-item"><div class="detail-label">${esc(d.title)}</div><div class="detail-value">${esc(d.description || "")}</div></div>`).join("")}</div>
        <div class="brand-detail-actions"><button class="btn btn-ghost btn-sm" type="button" data-copykit="1">Copy details</button><a class="link-btn" href="#" data-dlkit="1">Download details (.txt)</a></div>`
        : `<div class="empty">No business details added yet.</div>`;
      view.innerHTML = `<div class="brand-hero">
        <div class="card">
          <div class="brand-id">
            ${heroLogo ? `<div class="brand-mark"><img src="${esc(heroLogo.file_url)}" alt="${esc(c.name)} logo" /></div>` : ""}
            <div>
              <div class="mini">${esc(c.industry || "Brand")}</div>
              <h2 class="brand-name">${esc(c.name)}</h2>
              <div class="stat-sub">${esc(c.tagline || "No tagline entered")}</div>
              <p class="brand-desc">${esc(c.description || "")}</p>
              <div class="mini" style="margin-top:8px">${c.domain ? `<a href="https://${esc(c.domain)}" target="_blank" rel="noopener">${esc(c.domain)}</a>` : "Website not live yet"} · ${n0(fileCount)} downloadable ${fileCount === 1 ? "file" : "files"}</div>
            </div>
          </div>
        </div>
        <div class="card"><h3>Brand colours</h3>${swatches}</div>
      </div>
      ${fileSection("Logos and marks", logos, "No logos added yet.")}
      ${fileSection("Profile and cover art", profiles.concat(covers), "No profile or cover art added yet.")}
      ${fileSection("Social and marketing material", social.concat(docs), "No social or marketing material added yet.")}
      <div class="sec"><div class="sec-head"><h2>Business details</h2><span class="mini">Ready to copy into profiles, invoices and briefs</span></div>
        <div class="card">${detailBlock}</div></div>`;
      view.querySelectorAll("[data-copyhex]").forEach((b) => b.addEventListener("click", async () => {
        try { await navigator.clipboard.writeText(b.dataset.copyhex || ""); toast((b.dataset.copyhex || "") + " copied"); } catch (e) { toast("Could not copy"); }
      }));
      const copyDetails = view.querySelector("[data-copykit]");
      if (copyDetails) copyDetails.addEventListener("click", async () => {
        try { await navigator.clipboard.writeText(detailsText); toast("Business details copied"); } catch (e) { toast("Could not copy"); }
      });
      const dlDetails = view.querySelector("[data-dlkit]");
      if (dlDetails) dlDetails.addEventListener("click", (ev) => {
        ev.preventDefault();
        const blob = new Blob([detailsText], { type: "text/plain;charset=utf-8" });
        const url = URL.createObjectURL(blob);
        const a = document.createElement("a");
        a.href = url; a.download = (c.slug || "brand") + "-brand-details.txt";
        document.body.appendChild(a); a.click(); a.remove();
        setTimeout(() => URL.revokeObjectURL(url), 1500);
      });
      break;
    }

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
      const socialQueue = plan.filter(isSocialPost).slice().sort((a, b) => String(a.created_at || "").localeCompare(String(b.created_at || "")));
      const platOf = (p) => { const c = String(p.cluster || "").toLowerCase(); return /fb|facebook/.test(c) ? "facebook" : /ig|insta/.test(c) ? "instagram" : null; };
      const sTab = state.socialTab || "live";
      const canEditSocial = state.myRole === "owner" || state.myRole === "admin";
      const tabLive = `<div class="grid g4">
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
      const sStage = (p) => { const s = p.stage || "Drafting"; return `<span class="pill ${s === "Published" ? "green" : s === "In review" ? "" : "amber"}">${esc(s)}</span>`; };
      const schedCard = (p) => `<div class="card" style="display:flex;gap:16px;align-items:flex-start">
        <div style="flex:0 0 240px">${p.url ? `<a href="${esc(p.url)}" target="_blank" rel="noopener"><img src="${esc(p.url)}" alt="Planned image for ${esc(p.title || "post")}" loading="lazy" style="width:240px;border-radius:10px;display:block" /></a>` : `<div class="empty" style="width:240px;padding:24px 12px;text-align:center">No image attached yet</div>`}</div>
        <div style="flex:1;min-width:0;display:flex;flex-direction:column;gap:8px">
          <div class="sec-head" style="margin:0"><h3 style="margin:0;font-size:15px">${esc(p.title || "Untitled post")}</h3>${sStage(p)}${platOf(p) ? `<span class="pill">${esc(platName(platOf(p)))}</span>` : ""}</div>
          ${p.notes ? `<div class="msgbox" style="max-height:150px;overflow:auto">${esc(p.notes)}</div>` : ""}
          <div class="mini">${esc(p.target_query || "")}</div>
          <div class="mini">Owner ${esc(p.owner || "not set")} · Created ${fmtDate(p.created_at)}</div>
          ${canEditSocial && (p.stage || "Drafting") !== "Published" ? `<div style="display:flex;gap:8px;flex-wrap:wrap">${(p.stage || "Drafting") === "Drafting" ? `<button class="link-btn" type="button" data-spsched="${esc(p.id)}">Approve</button>` : `<button class="link-btn" type="button" data-spmark="${esc(p.id)}">Mark posted</button>`}</div>` : ""}
        </div>
      </div>`;
      const sScheduled = socialQueue.filter((p) => (p.stage || "Drafting") !== "Published");
      const sPosted = socialQueue.filter((p) => p.stage === "Published");
      const sDraft = socialQueue.filter((p) => (p.stage || "Drafting") === "Drafting");
      const sIg = socialQueue.filter((p) => platOf(p) === "instagram");
      const sFb = socialQueue.filter((p) => platOf(p) === "facebook");
      const queueHtml = (list, emptyMsg, title) => `<div class="sec"><div class="sec-head"><h2>${title}</h2><span class="mini">${list.length ? n0(list.length) + " planned" : "nothing queued"}</span></div>
        <div style="display:flex;flex-direction:column;gap:14px">${list.length ? list.map(schedCard).join("") : `<div class="card"><div class="empty">${emptyMsg}</div></div>`}</div>
        <div class="stat-sub">Draft means waiting for your approval. Approve to schedule it, then Mark posted when it is live.</div></div>`;
      const kpis = `<div class="grid g4">
        ${kpi("Scheduled", n0(sScheduled.length), "Queued and waiting to go out")}
        ${kpi("In draft", n0(sDraft.length), "Waiting for your approval")}
        ${kpi("Marked posted", n0(sPosted.length), "Moved to the live log")}
        ${kpi("Images attached", n0(socialQueue.filter((p) => p.url).length) + "/" + n0(socialQueue.length), "Planned assets uploaded")}
      </div>`;
      const tabScheduled = kpis + queueHtml(sScheduled.filter((p) => (p.stage || "Drafting") !== "Drafting"), "Nothing approved and scheduled yet. Drafts wait for your approval.", "Scheduled queue") + (sDraft.length ? queueHtml(sDraft, "No drafts.", "Waiting for approval") : "") + (sPosted.length ? queueHtml(sPosted, "", "Marked posted") : "");
      const tabIg = kpis + queueHtml(sIg, "No Instagram posts queued for this company yet.", "Instagram queue");
      const tabFb = kpis + queueHtml(sFb, "No Facebook posts queued for this company yet.", "Facebook queue");
      view.innerHTML = `<div class="tabs"><button class="tab${sTab === "live" ? " on" : ""}" type="button" data-socialtab="live">Live ${n0(socialPosts.length)}</button><button class="tab${sTab === "scheduled" ? " on" : ""}" type="button" data-socialtab="scheduled">Scheduled ${n0(sScheduled.length)}</button><button class="tab${sTab === "instagram" ? " on" : ""}" type="button" data-socialtab="instagram">Instagram ${n0(sIg.length)}</button><button class="tab${sTab === "facebook" ? " on" : ""}" type="button" data-socialtab="facebook">Facebook ${n0(sFb.length)}</button></div>` + (sTab === "scheduled" ? tabScheduled : sTab === "instagram" ? tabIg : sTab === "facebook" ? tabFb : tabLive);
      view.querySelectorAll("[data-socialtab]").forEach((b) => b.addEventListener("click", () => { state.socialTab = b.dataset.socialtab; renderView(); }));
      view.querySelectorAll("[data-spsched]").forEach((b) => b.addEventListener("click", async () => {
        const { error } = await db.from("content_plan").update({ stage: "In review", updated_at: new Date().toISOString() }).eq("id", b.dataset.spsched);
        if (error) { toast(error.message); return; }
        toast("Scheduled");
        renderView();
      }));
      view.querySelectorAll("[data-spmark]").forEach((b) => b.addEventListener("click", async () => {
        const { error } = await db.from("content_plan").update({ stage: "Published", updated_at: new Date().toISOString() }).eq("id", b.dataset.spmark);
        if (error) { toast(error.message); return; }
        toast("Marked posted");
        renderView();
      }));
      break;
    }

    case "pipeline": {
      const me = String(state.user.email || "").toLowerCase();
      const myRow = (team || []).find((t) => String(t.email || "").toLowerCase() === me);
      /* A sales seat marked to see only their own leads starts from their rows:
         no other person's leads, counts or search results reach the page. */
      const ownScope = !!(myRow && myRow.lead_scope === "own");
      state.leadScope = ownScope ? "own" : "all";
      const mine = ownScope ? pipeline.filter((l) => String(l.assigned_to || "").toLowerCase() === me) : pipeline;
      const repNow = ownScope ? "all" : (state.pipelineRep || "all");
      /* Tabs: Everyone, Unassigned, then one per sales seat. A seat counts as a
         sales seat when it is set to own leads only, and any person who already
         holds leads gets a tab too so nothing is hidden. */
      const repSeats = (() => {
        const seen = {}, out = [];
        const add = (email) => { const e = String(email || "").toLowerCase(); if (!e || seen[e]) return; seen[e] = 1; out.push({ email: e, name: repName(e) }); };
        (team || []).forEach((t) => { if (t.lead_scope === "own" && t.role !== "owner") add(t.email); });
        mine.forEach((l) => add(l.assigned_to));
        return out.sort((a, b) => a.name.localeCompare(b.name));
      })();
      const repChoices = [{ email: "all", name: "Everyone" }, { email: "none", name: "Unassigned" }].concat(repSeats);
      const repCount = (key) => key === "all" ? mine.length : key === "none" ? mine.filter((l) => !l.assigned_to).length : mine.filter((l) => String(l.assigned_to || "").toLowerCase() === key).length;
      const repPool = repNow === "all" ? mine : repNow === "none" ? mine.filter((l) => !l.assigned_to) : mine.filter((l) => String(l.assigned_to || "").toLowerCase() === repNow);
      const stageCounts = {};
      repPool.forEach((l) => { const s = l.stage || "Sourced"; stageCounts[s] = (stageCounts[s] || 0) + 1; });
      const stages = LEAD_STAGES.concat(Object.keys(stageCounts).filter((s) => LEAD_STAGES.indexOf(s) < 0));
      const active = state.pipelineStage || "All";
      const list = active === "All" ? repPool : repPool.filter((l) => (l.stage || "Sourced") === active);
      /* Sequences this company can send to: ticked leads go straight into one. */
      const seqsR = await db.from("email_sequences").select("id,name,status").eq("company_id", c.id).order("created_at", { ascending: true });
      const seqPick = seqsR.data || [];
      /* The sheet that feeds this pipeline, so the list and the board never
         drift apart. Hidden when no list is linked. */
      const src = c.prospect_url ? `<div class="card" style="margin-bottom:12px"><div class="mini">Source list</div><div style="margin-top:6px"><a href="${esc(c.prospect_url)}" target="_blank" rel="noopener">Open the prospect sheet</a></div>${c.prospect_note ? `<div class="mini" style="margin-top:6px">${esc(c.prospect_note)}</div>` : ""}</div>` : "";
      /* Selection lives in the address, so a refresh or a shared link keeps the
         same company open on the right. */
      const hp = (location.hash || "").replace(/^#\/?/, "").split("/").filter(Boolean);
      if (hp[0] === "pipeline" && hp[2]) state.leadId = hp[2];
      const qv = (state.leadQ || "").trim().toLowerCase();
      const hit = (l) => !qv || [l.name, l.company, l.contact_name, l.email].some((v) => String(v || "").toLowerCase().indexOf(qv) >= 0);
      let shown = list.filter(hit);
      const repTabsHtml = ownScope ? `<div class="mini" style="margin-bottom:10px">These are the leads assigned to you.</div>`
        : `<div class="tabs" style="margin-bottom:6px">${repChoices.map((r) => `<button class="tab${r.email === repNow ? " on" : ""}" data-rep="${esc(r.email)}">${esc(r.name)} ${n0(repCount(r.email))}</button>`).join("")}</div>`;
      /* Multi select people picker: tick as many people as needed. One tick
         gives everything to that person, several share it in turn. */
      const asgAll = assignPeople(mine);
      const nameSeen = {};
      asgAll.forEach((r) => { nameSeen[r.name] = (nameSeen[r.name] || 0) + 1; });
      const asgLabel = (r) => (nameSeen[r.name] > 1 ? r.name + " (" + r.email.split("@")[0] + ")" : r.name);
      const picked = (state.asgPick || []).filter((e) => asgAll.some((r) => r.email === e));
      state.asgPick = picked;
      /* Ticked leads: only the ones ticked on the list, and only while they are
         still in view. With none ticked, the button covers everything shown. */
      const selIds = () => shown.filter((l) => (state.leadSel || []).indexOf(l.id) >= 0).map((l) => l.id);
      const selCount = shown.filter((l) => (state.leadSel || []).indexOf(l.id) >= 0).length;
      const assignCard = ownScope ? "" : `<div class="card" style="margin-bottom:12px">
        <div class="mini">Assign the leads listed below to (tick as many people as you need)</div>
        <div style="display:flex;gap:18px;flex-wrap:wrap;margin-top:8px">${asgAll.map((r) => `<label style="display:flex;align-items:center;gap:7px;font-size:14px;cursor:pointer;white-space:nowrap"><input type="checkbox" data-asgpick="${esc(r.email)}"${picked.indexOf(r.email) >= 0 ? " checked" : ""} style="width:16px;height:16px;margin:0">${esc(asgLabel(r))}</label>`).join("")}</div>
        <div style="display:flex;gap:8px;flex-wrap:wrap;align-items:center;margin-top:10px">
          <button class="btn btn-primary" type="button" id="asgGo"${picked.length ? "" : " disabled"}>Assign the ${n0(selCount || shown.length)} ${selCount ? "ticked" : "shown"}${picked.length ? " to " + esc(picked.map((e) => repName(e)).join(" and ")) : ""}</button>
          <span class="mini" id="asgHint">${esc(picked.length <= 1 ? "Tick one or more names above." : "Shared in turn between " + picked.map((e) => repName(e)).join(", ") + ", oldest leads first, so each person gets the same count.")}</span>
          ${[25, 50, 100, 200, 300].filter((k) => k < shown.length).map((k) => `<button class="btn" type="button" data-selcount="${k}">Tick ${k}</button>`).join("")}
          <button class="btn" type="button" id="selAll">Tick all shown</button>
          <button class="btn" type="button" id="selNone"${selCount ? "" : " disabled"}>Untick all</button>
        </div>
        <div class="mini" style="margin-top:8px">Tick the box on the left of any lead to pick just those leads; with none ticked, everything shown in the list gets assigned. Pick one person to give them all to that person, or pick two or more to share them in turn. The tabs below choose the list, the search box narrows it, and each lead can also be moved on its own record.</div>
      </div>`;
      function asgRefresh() {
        const who = (state.asgPick || []).slice();
        const live = shown.filter((l) => (state.leadSel || []).indexOf(l.id) >= 0).length;
        const gb = view.querySelector("#asgGo");
        const hint = view.querySelector("#asgHint");
        const n = live || shown.length;
        if (gb) { gb.disabled = !who.length || !n; gb.textContent = "Assign the " + n0(n) + " " + (live ? "ticked" : "shown") + (who.length ? " to " + who.map((e) => repName(e)).join(" and ") : ""); }
        if (hint) hint.textContent = who.length <= 1 ? "Tick one or more names above." : "Shared in turn between " + who.map((e) => repName(e)).join(", ") + ", oldest leads first, so each person gets the same count.";
        const nb = view.querySelector("#selNone");
        if (nb) nb.disabled = !live;
        const bar = view.querySelector("#selBar");
        if (bar) bar.hidden = !live;
        const sn = view.querySelector("#selN");
        if (sn) sn.textContent = n0(live);
      }
      /* Quick move for ticked leads: one click on a name sends the ticked
         leads to that person. Shown only while something is ticked. */
      async function assignTicked(email) {
        const ids = selIds();
        if (!ids.length) { toast("Tick the leads you want to move first."); return; }
        const bar = view.querySelector("#selBar");
        if (bar) bar.querySelectorAll("button").forEach((b) => { b.disabled = true; });
        const err = await assignLeads(ids, email);
        if (err) { toast(err); if (bar) bar.querySelectorAll("button").forEach((b) => { b.disabled = false; }); return; }
        dropLeadCache();
        state.leadSel = [];
        toast(n0(ids.length) + " leads assigned to " + repName(email) + ".");
        renderView();
      }
      view.innerHTML = `<div class="grid g4">
        ${kpi("Contacts", n0(mine.length), ownScope ? "Assigned to you" : "Outbound and SEO leads for " + c.name)}
        ${kpi("Working stages", n0(stages.filter((s) => stageCounts[s]).length), "Stages with contacts")}
        ${kpi("Assigned", n0(mine.filter((l) => l.assigned_to).length), ownScope ? "Your leads" : "Held by a person")}
        ${kpi("Unassigned", n0(mine.filter((l) => !l.assigned_to).length), ownScope ? "Ask your Manager for more" : "Waiting for a person")}
      </div>
      ${src}${assignCard}<div class="sec">${repTabsHtml}<div class="tabs">${["All"].concat(stages).map((s) => `<button class="tab${s === active ? " on" : ""}" data-stage="${esc(s)}">${esc(s)}${s === "All" ? " " + n0(repPool.length) : " " + n0(stageCounts[s] || 0)}</button>`).join("")}</div>
        <div class="split">
          <div class="card split-list">
            <div style="display:flex;gap:8px;margin-bottom:8px;align-items:center">
              <input class="input" id="leadSearch" placeholder="Search company or contact" value="${esc(state.leadQ || "")}" style="flex:1;min-width:0" />
              <button class="btn btn-primary" type="button" id="addProspectBtn" title="Add a prospect by hand">Add prospect</button>
              <button class="btn" type="button" id="refreshProspects" title="Read the list again">Refresh</button>
            </div>
            ${ownScope ? "" : `<div class="sel-bar" id="selBar"${selCount ? "" : " hidden"}><div class="mini" style="width:100%"><strong id="selN">${n0(selCount)}</strong> ticked. Assign them to:</div>${asgAll.map((r) => `<button class="btn" type="button" data-selto="${esc(r.email)}">${esc(asgLabel(r))}</button>`).join("")}${seqPick.length ? `<div class="mini" style="width:100%;margin-top:8px">Send them a sequence:</div>${seqPick.map((sq) => `<button class="btn" type="button" data-seqto="${esc(sq.id)}">${esc(sq.name)}${sq.status === "paused" ? " (paused)" : ""}</button>`).join("")}` : ""}</div>`}
            <div class="lead-list" id="leadList">${shown.length ? shown.slice(0, 300).map((l) => ownScope ? leadRowHtml(l, l.id === state.leadId) : pickRowHtml(l, l.id === state.leadId, (state.leadSel || []).indexOf(l.id) >= 0)).join("") : `<div class="mini" style="padding:12px 4px">${list.length ? "No match." : "Nothing in this stage."}</div>`}</div>
            ${shown.length > 300 ? `<div class="mini" style="margin-top:8px">Showing the first 300 of ${n0(shown.length)}. Search narrows it.</div>` : ""}
          </div>
          <div class="card split-detail" id="leadPanel"><div class="empty">Pick a company on the left to open its full record: contact details, last contact date, notes and documents.</div></div>
        </div></div>`;
      const listEl = view.querySelector("#leadList");
      const searchEl = view.querySelector("#leadSearch");
      const apBtn = view.querySelector("#addProspectBtn");
      if (apBtn) apBtn.addEventListener("click", openProspectModal);
      const rfBtn = view.querySelector("#refreshProspects");
      if (rfBtn) rfBtn.addEventListener("click", () => { dropLeadCache(); renderView(); });
      if (state.pipelineScroll) { listEl.scrollTop = state.pipelineScroll; state.pipelineScroll = 0; }
      const selectLead = (id) => {
        state.leadId = id;
        listEl.querySelectorAll(".lead-row").forEach((r) => r.classList.toggle("on", r.dataset.leadrow === id));
        try { history.replaceState(null, "", "#/pipeline/" + state.slug + "/" + id); } catch (err) { /* ignore */ }
        loadLeadPanel(id);
      };
      listEl.addEventListener("click", (e) => {
        const b = e.target.closest ? e.target.closest("[data-leadrow]") : null;
        if (b) selectLead(b.dataset.leadrow);
      });
      listEl.addEventListener("change", (e) => {
        const c = e.target && e.target.closest ? e.target.closest("input[data-leadpick]") : null;
        if (!c) return;
        const id = c.dataset.leadpick;
        const cur = (state.leadSel || []).slice();
        const at = cur.indexOf(id);
        if (c.checked && at < 0) cur.push(id);
        if (!c.checked && at >= 0) cur.splice(at, 1);
        state.leadSel = cur;
        asgRefresh();
      });
      view.querySelectorAll("[data-selcount]").forEach((b) => b.addEventListener("click", () => {
        const k = parseInt(b.dataset.selcount, 10) || 0;
        const ids = shown.slice(0, k).map((l) => l.id);
        state.leadSel = ids;
        listEl.querySelectorAll("input[data-leadpick]").forEach((c) => { c.checked = ids.indexOf(c.dataset.leadpick) >= 0; });
        asgRefresh();
      }));
      const selAllBtn = view.querySelector("#selAll");
      if (selAllBtn) selAllBtn.addEventListener("click", () => {
        state.leadSel = shown.map((l) => l.id);
        listEl.querySelectorAll("input[data-leadpick]").forEach((c) => { c.checked = true; });
        asgRefresh();
      });
      const selBar = view.querySelector("#selBar");
      if (selBar) selBar.addEventListener("click", (e) => {
        const b = e.target && e.target.closest ? e.target.closest("[data-selto]") : null;
        if (b) { assignTicked(b.dataset.selto); return; }
        const sq = e.target && e.target.closest ? e.target.closest("[data-seqto]") : null;
        if (sq) {
          const ids = selIds();
          if (!ids.length) { toast("Tick the leads you want to add first."); return; }
          seqEnrollTicked(sq.dataset.seqto, ids);
        }
      });
      const selNoneBtn = view.querySelector("#selNone");
      if (selNoneBtn) selNoneBtn.addEventListener("click", () => {
        state.leadSel = [];
        listEl.querySelectorAll("input[data-leadpick]").forEach((c) => { c.checked = false; });
        asgRefresh();
      });
      searchEl.addEventListener("input", () => {
        state.leadQ = searchEl.value;
        const q2 = searchEl.value.trim().toLowerCase();
        const rows = list.filter((l) => !q2 || [l.name, l.company, l.contact_name, l.email].some((v) => String(v || "").toLowerCase().indexOf(q2) >= 0));
        listEl.innerHTML = rows.length ? rows.slice(0, 300).map((l) => ownScope ? leadRowHtml(l, l.id === state.leadId) : pickRowHtml(l, l.id === state.leadId, (state.leadSel || []).indexOf(l.id) >= 0)).join("") : `<div class="mini" style="padding:12px 4px">${list.length ? "No match." : "Nothing in this stage."}</div>`;
        shown = rows;
        asgRefresh();
      });
      view.querySelectorAll(".tab[data-stage]").forEach((el) => el.addEventListener("click", () => { state.pipelineStage = el.dataset.stage; state.leadSel = []; renderView(); }));
      view.querySelectorAll(".tab[data-rep]").forEach((el) => el.addEventListener("click", () => { state.pipelineRep = el.dataset.rep; state.pipelineStage = "All"; state.leadSel = []; renderView(); }));
      view.querySelectorAll("input[data-asgpick]").forEach((cb) => cb.addEventListener("change", () => {
        state.asgPick = Array.from(view.querySelectorAll("input[data-asgpick]:checked")).map((x) => x.dataset.asgpick);
        asgRefresh();
      }));
      const goBtn = view.querySelector("#asgGo");
      if (goBtn) goBtn.addEventListener("click", async () => {
        const who = (state.asgPick || []).slice();
        if (!who.length) { toast("Pick one or more people first."); return; }
        const ticked = selIds();
        const pool = ticked.length ? shown.filter((l) => ticked.indexOf(l.id) >= 0) : shown;
        if (!pool.length) { toast("No leads in this view."); return; }
        const order = pool.slice().sort((x, y) => String(x.created_at || "").localeCompare(String(y.created_at || "")));
        const buckets = {};
        order.forEach((l, i) => { const k = who[i % who.length]; (buckets[k] = buckets[k] || []).push(l.id); });
        goBtn.disabled = true; goBtn.textContent = "Assigning...";
        let err = "";
        for (const k of Object.keys(buckets)) { err = await assignLeads(buckets[k], k); if (err) break; }
        if (err) { toast(err); goBtn.disabled = false; goBtn.textContent = "Assign the " + n0(order.length) + " shown"; return; }
        dropLeadCache();
        state.leadSel = [];
        toast(n0(order.length) + " leads assigned. " + Object.keys(buckets).map((k) => repName(k) + " " + buckets[k].length).join(", ") + ".");
        renderView();
      });
      if (state.leadId) loadLeadPanel(state.leadId);
      break;
    }

    case "blog-plan": {
      const blogPlan = plan.filter((p) => !isSocialPost(p));
      const counts = {};
      blogPlan.forEach((p) => { const s = p.stage || "Ideated"; counts[s] = (counts[s] || 0) + 1; });
      const active = state.planStage || "All";
      const list = active === "All" ? blogPlan : blogPlan.filter((p) => (p.stage || "Ideated") === active);
      const order = (p) => { const i = CONTENT_STAGES.indexOf(p.stage || "Ideated"); return i < 0 ? 99 : i; };
      const sorted = list.slice().sort((a, b) => order(a) - order(b) || String(a.title).localeCompare(String(b.title)));
      view.innerHTML = `<div class="grid g4">
        ${kpi("Pieces planned", n0(blogPlan.length), "All stages")}
        ${kpi("In progress", n0((counts["Ideated"] || 0) + (counts["Drafting"] || 0) + (counts["In review"] || 0)), "Ideated, drafting, in review")}
        ${kpi("Published", n0((counts["Published"] || 0) + (counts["Indexed"] || 0) + (counts["Ranking"] || 0)), "Live on the site")}
        ${kpi("Ranking", n0(counts["Ranking"] || 0), "Position 20 or better in Search Console")}
      </div>
      <div class="sec"><div class="tabs">${["All"].concat(CONTENT_STAGES).map((s) => `<button class="tab${s === active ? " on" : ""}" data-stage="${esc(s)}">${esc(s)}${s === "All" ? " " + n0(blogPlan.length) : " " + n0(counts[s] || 0)}</button>`).join("")}</div>
        <div class="card">${sorted.length ? table(["Title", "Target query", "Cluster", "Stage", "Owner", "URL", "Action"], sorted.map((p) => `<tr><td>${p.url ? `<a href="${esc(p.url)}" target="_blank" rel="noopener">${esc(p.title)}</a>` : esc(p.title)}</td><td class="mini">${esc(p.target_query || "not set")}</td><td class="mini">${esc(p.cluster || "")}</td><td><span class="pill ${p.stage === "Ranking" ? "green" : p.stage === "Published" || p.stage === "Indexed" ? "" : "amber"}">${esc(p.stage || "")}</span></td><td class="mini">${esc(p.owner || "")}</td><td class="mini">${p.url ? `<a href="${esc(p.url)}" target="_blank" rel="noopener">open</a>` : "not published"}</td><td>${(state.myRole === "owner" || state.myRole === "admin") && (p.stage || "Ideated") === "Ideated" ? `<button class="link-btn" type="button" data-planapprove="${esc(p.id)}">Approve</button>` : ""}</td></tr>`), 4) : `<div class="empty">No blog pieces in this stage yet.</div>`}</div>
        <div class="stat-sub">Stages: ${CONTENT_STAGES.join(", ")}. Published means live, Indexed means Search Console is showing it, Ranking means it holds position 20 or better. Approving an idea moves it to Drafting so the article gets written and published.</div></div>`;
      view.querySelectorAll(".tab").forEach((el) => el.addEventListener("click", () => { state.planStage = el.dataset.stage; renderView(); }));
      view.querySelectorAll("[data-planapprove]").forEach((b) => b.addEventListener("click", async () => {
        const { error } = await db.from("content_plan").update({ stage: "Drafting", updated_at: new Date().toISOString() }).eq("id", b.dataset.planapprove);
        if (error) { toast(error.message); return; }
        toast("Approved. The article will be written and published.");
        renderView();
      }));
      break;
    }

    case "forms": {
      const fCounts = {};
      forms.forEach((f) => { const s = f.status || "New"; fCounts[s] = (fCounts[s] || 0) + 1; });
      const fStages = FORM_STAGES.concat(Object.keys(fCounts).filter((s) => FORM_STAGES.indexOf(s) < 0));
      const fActive = state.formsStage || "New";
      const fList = FORM_STAGES.indexOf(fActive) < 0 ? forms : forms.filter((f) => (f.status || "New") === fActive);
      const fSorted = fList.slice().sort((a, b) => String(b.submitted_on || b.created_at || "").localeCompare(String(a.submitted_on || a.created_at || "")));
      const fHref = (f) => (/^https?:\/\//.test(f.website) ? f.website : "https://" + f.website);
      const siteCell = (f) => (f.website ? `<a href="${esc(fHref(f))}" target="_blank" rel="noopener">${esc(f.website.replace(/^https?:\/\//, ""))}</a>` : "not given");
      const contactCell = (f) => `${esc(f.contact_name || "")}${f.email ? `<div class="mini">${esc(f.email)}</div>` : ""}${f.phone ? `<div class="mini">${esc(f.phone)}</div>` : ""}`;
      const canEditForms = state.myRole === "owner" || state.myRole === "admin";
      const fDate = (d) => (d ? new Date(d).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" }) : "not recorded");
      const msgBlock = (f) => {
        const msg = f.message ? String(f.message) : "";
        if (!msg) return "";
        return `<div class="msgbox" title="Click to read the whole message">${esc(msg)}<button class="link-btn fcopy" type="button" data-copy="${esc(f.id)}">Copy message</button></div>`;
      };
      view.innerHTML = `<div class="grid g4">
        ${kpi("Forms on record", n0(forms.length), "Received and queued to send")}
        ${kpi("Waiting on you", n0((fCounts["New"] || 0) + (fCounts["Reviewing"] || 0)), "New and in review")}
        ${kpi("Approved to send", n0(fCounts["Approved"] || 0), "Approved, message goes out")}
        ${kpi("Submitted", n0(fCounts["Submitted"] || 0), "Form filled and sent")}
      </div>
        <div class="sec"><div class="tabs">${fStages.map((s) => `<button class="tab${s === fActive ? " on" : ""}" data-fstage="${esc(s)}">${esc(s)} ${n0(fCounts[s] || 0)}</button>`).join("")}${canEditForms ? `<button class="tab" id="fAllBtn" type="button">Select all</button><button class="tab" id="fApprove" type="button" disabled>Approve selected</button>` : ""}</div>
        <div class="card">${fSorted.length ? table(["", "Company", "Website", "Contact", "Service", "Form", "Status", "Received"], fSorted.map((f) => {
          return `<tr>
          <td>${canEditForms ? `<input type="checkbox" class="fchk" data-id="${esc(f.id)}" />` : ""}</td>
          <td class="fmsg">${esc(f.business || "not given")}${msgBlock(f)}</td>
          <td class="mini">${siteCell(f)}</td>
          <td class="mini">${contactCell(f)}</td>
          <td class="mini">${esc(f.service || "")}</td>
          <td class="mini">${esc(f.form_name || "")}${f.direction === "outbound" ? `<div class="mini"><a href="${esc(f.form_url || fHref(f))}" target="_blank" rel="noopener">open form</a></div>` : `<div class="mini">received</div>`}</td>
          <td>${canEditForms ? `<select class="mini fstat" data-id="${esc(f.id)}">${FORM_STAGES.map((s) => `<option value="${esc(s)}"${(f.status || "New") === s ? " selected" : ""}>${esc(s)}</option>`).join("")}</select>` : `<span class="pill">${esc(f.status || "")}</span>`}</td>
          <td class="mini">${fDate(f.submitted_on || f.created_at)}</td>
        </tr>`; })) : `<div class="empty">No forms in this tab yet.</div>`}</div>
        <div class="stat-sub">New means nobody has looked at it, Reviewing means you are still deciding, Approved means you cleared it and the message below goes out through their form, Submitted means it was filled and sent, Closed is done, Spam is a vendor pitch. The message under each company is exactly what gets sent.</div></div>`;
      view.querySelectorAll(".tab").forEach((el) => {
        if (!el.dataset.fstage) return;
        el.addEventListener("click", () => { state.formsStage = el.dataset.fstage; renderView(); });
      });
      const fBtn = view.querySelector("#fApprove");
      const fChecks = Array.from(view.querySelectorAll(".fchk"));
      const fAll = view.querySelector("#fAllBtn");
      view.querySelectorAll(".msgbox").forEach((el) => el.addEventListener("click", () => el.classList.toggle("open")));
      view.querySelectorAll(".fcopy").forEach((el) => el.addEventListener("click", async (ev) => {
        ev.stopPropagation();
        const row = forms.find((x) => String(x.id) === el.dataset.copy);
        try { await navigator.clipboard.writeText(row && row.message ? String(row.message) : ""); toast("Message copied, paste it into their form."); }
        catch (e) { toast("Copy blocked here, click the message and select the text."); }
      }));
      if (fBtn) {
        const syncBtn = () => {
          const n = fChecks.filter((c) => c.checked).length;
          fBtn.textContent = n ? `Approve ${n} selected` : "Approve selected";
          fBtn.disabled = n === 0;
          if (fAll) fAll.textContent = n > 0 && n === fChecks.length ? "Clear selection" : "Select all";
        };
        fChecks.forEach((c) => c.addEventListener("change", syncBtn));
        if (fAll) fAll.addEventListener("click", () => {
          const allOn = fChecks.length > 0 && fChecks.every((c) => c.checked);
          fChecks.forEach((c) => { c.checked = !allOn; });
          syncBtn();
        });
        fBtn.addEventListener("click", async () => {
          const ids = fChecks.filter((c) => c.checked).map((c) => c.dataset.id);
          if (!ids.length) return;
          const { error } = await db.from("forms").update({ status: "Approved", updated_at: new Date().toISOString() }).in("id", ids);
          if (error) { toast(error.message); return; }
          Object.keys(state.cache).forEach((k) => { if (k.indexOf("forms") === 0) delete state.cache[k]; });
          toast(ids.length + " approved. The messages go out through their forms.");
          await renderView();
        });
        syncBtn();
      }
      view.querySelectorAll(".fstat").forEach((el) => el.addEventListener("change", async () => {
        const { error } = await db.from("forms").update({ status: el.value, updated_at: new Date().toISOString() }).eq("id", el.dataset.id);
        if (error) { toast(error.message); return; }
        Object.keys(state.cache).forEach((k) => { if (k.indexOf("forms") === 0) delete state.cache[k]; });
        toast(el.value === "Approved" ? "Approved. The message goes out through their form." : "Form moved to " + el.value);
        await renderView();
      }));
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

    case "icp": {
      const icpAll = await get("icps", { workspace_id: state.workspace.id });
      const mine = icpAll.filter((r) => r.company_id === c.id).sort((a, b) => String(a.name).localeCompare(String(b.name)));
      const canEditIcp = state.isBoss || moduleAllowed("sales");
      const ed = state.icpEdit ? mine.find((r) => String(r.id) === String(state.icpEdit)) : null;
      const dfmt = (d) => (d ? new Date(d).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" }) : "not yet");
      const lastEdit = mine.slice().sort((a, b) => String(b.updated_at || "").localeCompare(String(a.updated_at || "")))[0];
      const line = (id, label, val) => `<label class="mini" style="display:block;margin:9px 0 3px">${esc(label)}</label><input class="input" id="${id}" value="${esc(val || "")}" style="width:100%" />`;
      const block = (id, label, val, rows) => `<label class="mini" style="display:block;margin:9px 0 3px">${esc(label)}</label><textarea class="input" id="${id}" rows="${rows || 3}" style="width:100%">${esc(val || "")}</textarea>`;
      view.innerHTML = `<div class="grid g3">
        ${kpi("Profiles for " + esc(c.name), n0(mine.length), "Each one is editable")}
        ${kpi("Last updated", dfmt(lastEdit && lastEdit.updated_at), "Any edit refreshes this")}
        ${kpi("Who can edit", canEditIcp ? "You and your sales team" : "Owners and admins", "Set per person under Team")}
      </div>
      ${mine.length ? `<div class="sec"><div class="sec-head"><h2>Who we sell to here</h2><span class="mini">Segment, geography, revenue band, pains, triggers</span></div>
        <div class="grid g2">${mine.map((r) => `<div class="card">
          <div style="display:flex;justify-content:space-between;gap:10px;align-items:flex-start">
            <div><strong>${esc(r.name)}</strong><div class="mini">${esc(r.segment || "segment not entered")}</div><div class="mini">${esc(r.geography || "geography not entered")} · ${esc(r.size_band || "size not entered")}</div></div>
            ${canEditIcp ? `<div style="white-space:nowrap"><button class="link-btn" data-icpedit="${esc(r.id)}" type="button">Edit</button> <button class="link-btn" data-icpdel="${esc(r.id)}" type="button">Delete</button></div>` : ""}
          </div>
          <div class="mini" style="margin-top:8px"><strong>What hurts</strong> ${esc(r.pains || "not entered")}</div>
          <div class="mini" style="margin-top:4px"><strong>Buying triggers</strong> ${esc(r.triggers || "not entered")}</div>
          <div class="mini" style="margin-top:4px"><strong>Not a fit</strong> ${esc(r.disqualifiers || "not entered")}</div>
          ${r.notes ? `<div class="mini" style="margin-top:6px">${esc(r.notes)}</div>` : ""}
        </div>`).join("")}</div></div>`
      : `<div class="sec"><div class="card"><div class="mini">No ICP on file for ${esc(c.name)} yet. Add the first one below, then anyone with Sales access can work from it.</div></div></div>`}
      ${canEditIcp ? `<div class="sec"><div class="sec-head"><h2>${ed ? "Edit this profile" : "Add a profile"}</h2><span class="mini">Only the name is required</span></div>
        <div class="card">
          ${line("icpName", "Profile name, who this is in one line", ed ? ed.name : "")}
          ${line("icpSegment", "Segment, what kind of business and headcount", ed ? ed.segment : "")}
          ${line("icpGeo", "Geography", ed ? ed.geography : "")}
          ${line("icpSize", "Revenue or size band", ed ? ed.size_band : "")}
          ${block("icpPains", "What hurts them", ed ? ed.pains : "", 3)}
          ${block("icpTriggers", "Buying triggers", ed ? ed.triggers : "", 3)}
          ${block("icpDisq", "Who is not a fit", ed ? ed.disqualifiers : "", 2)}
          ${block("icpNotes", "How to approach them", ed ? ed.notes : "", 2)}
          <div style="display:flex;gap:10px;margin-top:12px;flex-wrap:wrap">
            <button class="btn btn-primary" id="icpSave" type="button">${ed ? "Save changes" : "Add profile"}</button>
            ${ed ? `<button class="link-btn" id="icpCancel" type="button">Cancel</button>` : ""}
          </div>
        </div></div>` : ""}`;
      const icpVal = (id) => { const el = $(id); return el ? String(el.value || "").trim() || null : null; };
      view.querySelectorAll("[data-icpedit]").forEach((b) => b.addEventListener("click", () => { state.icpEdit = b.dataset.icpedit; renderView(); }));
      view.querySelectorAll("[data-icpdel]").forEach((b) => b.addEventListener("click", async () => {
        if (!window.confirm("Delete this ICP profile?")) return;
        const { error } = await db.from("icps").delete().eq("id", b.dataset.icpdel);
        if (error) { toast(error.message); return; }
        Object.keys(state.cache).forEach((k) => { if (k.indexOf("icps") === 0) delete state.cache[k]; });
        state.icpEdit = null;
        toast("Profile deleted.");
        await renderView();
      }));
      const icpSave = $("icpSave");
      if (icpSave) icpSave.addEventListener("click", async () => {
        const payload = { workspace_id: state.workspace.id, company_id: c.id, name: icpVal("icpName") || "", segment: icpVal("icpSegment"), geography: icpVal("icpGeo"), size_band: icpVal("icpSize"), pains: icpVal("icpPains"), triggers: icpVal("icpTriggers"), disqualifiers: icpVal("icpDisq"), notes: icpVal("icpNotes"), updated_at: new Date().toISOString() };
        if (!payload.name) { toast("Give the profile a name first."); return; }
        icpSave.disabled = true;
        const { error } = ed ? await db.from("icps").update(payload).eq("id", ed.id) : await db.from("icps").insert(payload);
        icpSave.disabled = false;
        if (error) { toast(error.message); return; }
        Object.keys(state.cache).forEach((k) => { if (k.indexOf("icps") === 0) delete state.cache[k]; });
        state.icpEdit = null;
        toast(ed ? "Profile saved." : "Profile added.");
        await renderView();
      });
      const icpCancel = $("icpCancel");
      if (icpCancel) icpCancel.addEventListener("click", () => { state.icpEdit = null; renderView(); });
      break;
    }

    case "onboarding": {
      await renderOnboarding(view, team);
      break;
    }

    case "access": {
      await renderAccess(view, team);
      break;
    }

    case "team": {
      const active = team.filter((t) => t.status === "active");
      const invited = team.filter((t) => t.status !== "active");
      const canManage = state.myRole === "owner" || state.myRole === "admin";
      const rules = canManage ? await get("access_rules", { workspace_id: state.workspace.id }) : [];
      const coName = new Map(state.companies.map((x) => [x.id, x.name]));
      const ruleFor = (email) => rules.find((r) => String(r.email || "").toLowerCase() === String(email || "").toLowerCase());
      const accLabel = (r) => {
        if (!r) return "Everything";
        const mods = (r.modules || []).length ? (r.modules || []).map((k) => (MODULES.find((m) => m.key === k) || {}).label || k).join(", ") : "all sections";
        const cos = (r.company_ids || []).length ? (r.company_ids || []).map((id) => coName.get(id)).filter(Boolean).join(", ") : "all companies";
        return mods + " · " + cos;
      };
      const accCell = (t) => {
        const r = ruleFor(t.email);
        if (!canManage || t.role === "owner") return `<span>${esc(accLabel(r))}</span>`;
        const tag = accTag(t.email);
        const scopeLine = `<div style="margin-top:6px"><button class="link-btn" data-leadscope="${esc(t.email)}" type="button">Leads: ${t.lead_scope === "own" ? "only their own" : "everyone"} · change</button></div><div style="margin-top:6px"><button class="link-btn" data-paytype="${esc(t.email)}" type="button">Pays as: ${esc(payWord(t))} · change</button></div>`;
        return `<button class="link-btn" data-acctoggle="${esc(tag)}" type="button">${esc(accLabel(r))} · change</button>${scopeLine}
          <div class="accedit hide" data-accbox="${esc(tag)}" style="margin-top:10px">
            <div data-accedit data-accemail="${esc(t.email)}">${accTickHtml(r)}${accSaveRow(t.email)}</div>
          </div>`;
      };
      const fmt = (d) => (d ? new Date(d).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" }) : "not yet");
      view.innerHTML = `<div class="grid g4">
        ${kpi("Members", n0(active.length), "Can sign in to " + esc(state.workspace.name))}
        ${kpi("Invited", n0(invited.length), "Have not joined yet")}
        ${kpi("Owners and admins", n0(team.filter((t) => t.role === "owner" || t.role === "admin").length), "Can change settings and people")}
        ${kpi("Access rules", n0(rules.length), "People limited to some sections")}
      </div>
      <div class="sec"><div class="sec-head"><h2>People</h2><span class="mini">${canManage ? "Add or remove anyone below" : "Only owners and admins can change this list"}</span></div>
        <div class="card"><div id="tmStatus" class="stat-sub" style="display:none;margin-bottom:12px"></div>${team.length ? table(["Name", "Email", "Role", "Position", "Status", "Joined", "Access", ""], team.slice().sort((a, b) => (a.status === b.status ? String(a.email).localeCompare(String(b.email)) : a.status === "active" ? -1 : 1)).map((t) => `<tr><td>${esc(t.name || "not entered")}</td><td class="mini">${esc(t.email)}</td><td><span class="pill">${esc(t.role)}</span></td><td class="mini">${canManage ? `<select class="input" data-dept="${esc(t.email)}" title="Position, used by position steps in onboarding" style="max-width:130px;font-size:12px;padding:4px 6px">${deptOpts(t.department)}</select>` : esc(deptLabel(t.department) || "not set")}</td><td><span class="pill ${t.status === "active" ? "green" : "amber"}">${esc(t.status)}</span>${t.invite_sent_count ? `<div class="mini" style="margin-top:4px">sent ${t.invite_sent_count}x ${t.invite_sent_at ? "· " + fmt(t.invite_sent_at) : ""}</div>` : ""}</td><td class="mini">${fmt(t.joined_at)}</td><td class="mini" style="min-width:220px">${accCell(t)}</td><td class="mini">${canManage && t.role !== "owner" ? `${t.status !== "active" ? `<button class="link-btn" data-resend="${t.id}" type="button">Resend invite</button> ` : ""}<button class="link-btn" data-remove="${t.id}" type="button">Remove</button>` : ""}</td></tr>`)) : `<div class="empty">No one on this plan yet.</div>`}</div></div>
      ${canManage ? `<div class="sec"><div class="sec-head"><h2>Add someone</h2><span class="mini">They join with the email you enter</span></div>
        <div class="card">
          <div style="display:flex;gap:10px;flex-wrap:wrap;align-items:center">
            <input class="input" id="tmEmail" type="email" placeholder="name@company.com" style="max-width:260px" />
            <input class="input" id="tmName" placeholder="Name (optional)" style="max-width:200px" />
            <select class="input" id="tmRole" style="max-width:150px"><option value="member">Member</option><option value="admin">Admin</option></select>
            <select class="input" id="tmDept" style="max-width:150px" title="Position, used by position steps in onboarding">${deptOpts("")}</select>
            <select class="input" id="tmPay" style="max-width:270px"><option value="employee">Employee, on payroll</option><option value="contractor">Contractor, invoices the company</option></select>
            <button class="btn btn-primary" id="tmAdd" type="button">Add person</button>
          </div>
          <div style="margin-top:14px" id="tmTicks">
            <div class="mini" style="margin-bottom:8px">Access for this person. Tick what they should open, then add them. Every box ticked, or none ticked, means everything stays open. The employee or contractor choice above sets the account type on their payroll form, and only an admin can change it.</div>
            ${accTickHtml(null)}
          </div>
          <div id="tmMsg" class="stat-sub" style="margin-top:10px">Adding someone here reserves their seat and emails their invite from clientsuccess@agiele.com. They sign up at the login page with that email and land in this plan straight away. If the mail cannot be sent, the note appears below to send by hand.</div>
        </div></div>` : ""}
      <div class="sec"><div class="card"><div class="mini">Roles decide who can change settings and people, access rules decide what each person sees. Leads on a row set to "only their own" keep a sales seat to the prospect leads assigned to them, and hides everyone else's. Tick sections and companies when you add someone above, or click the access line on a row to change it later. The same ticks live under Access in the menu. Owners and admins always see everything. Access limits the app, not the database, so treat it as guarding the view rather than as a hard wall.</div></div></div>`;
      view.querySelectorAll("[data-leadscope]").forEach((b) => b.addEventListener("click", async () => {
        const em = String(b.dataset.leadscope || "").toLowerCase();
        const row = (team || []).find((t) => String(t.email || "").toLowerCase() === em);
        const next = row && row.lead_scope === "own" ? "all" : "own";
        b.disabled = true;
        const { error } = await db.from("team_members").update({ lead_scope: next }).eq("workspace_id", state.workspace.id).ilike("email", em);
        if (error) { b.disabled = false; toast(error.message); return; }
        Object.keys(state.cache).forEach((k) => { if (k.indexOf("team_members") === 0) delete state.cache[k]; });
        toast(next === "own" ? "This seat now sees only their own leads." : "This seat now sees every lead.");
        renderView();
      }));
      view.querySelectorAll("[data-acctoggle]").forEach((b) => b.addEventListener("click", () => {
        const box = view.querySelector('[data-accbox="' + b.dataset.acctoggle + '"]');
        if (box) box.classList.toggle("hide");
      }));
      wireAccSave(view);
      wirePayType(view, team);
      wireDept(view, team);
      const msg = $("tmMsg");
      const addBtn = $("tmAdd");
      if (addBtn) addBtn.addEventListener("click", async () => {
        const email = ($("tmEmail").value || "").trim().toLowerCase();
        if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) { msg.textContent = "That does not look like an email address."; return; }
        addBtn.disabled = true;
        const { error } = await db.from("team_members").insert({ workspace_id: state.workspace.id, email, name: ($("tmName").value || "").trim() || null, role: $("tmRole").value, department: ($("tmDept") ? ($("tmDept").value || null) : null), pay_type: ($("tmPay") ? $("tmPay").value : null), status: "invited", invited_by: state.user.id });
        addBtn.disabled = false;
        if (error) { msg.textContent = error.message; return; }
        Object.keys(state.cache).forEach((k) => { if (k.indexOf("team_members") === 0) delete state.cache[k]; });
        const tickBox = $("tmTicks");
        const mods = tickBox ? Array.from(tickBox.querySelectorAll("[data-accmod]")).filter((x) => x.checked).map((x) => x.dataset.accmod) : [];
        const cps = tickBox ? Array.from(tickBox.querySelectorAll("[data-accco]")).filter((x) => x.checked).map((x) => x.dataset.accco) : [];
        const onlyMods = mods.length && mods.length < ACCESS_SECTIONS.length ? mods : null;
        const onlyCos = cps.length && cps.length < state.companies.length ? cps : null;
        let accessLine = "All " + state.companies.length + " companies are shared with you.";
        if (onlyMods || onlyCos) {
          const { error: rErr } = await db.from("access_rules").upsert({
            workspace_id: state.workspace.id,
            email,
            modules: onlyMods,
            company_ids: onlyCos,
            updated_at: new Date().toISOString(),
          }, { onConflict: "workspace_id,email" });
          if (rErr) { msg.textContent = "Seat reserved, but access was not saved: " + rErr.message; return; }
          Object.keys(state.cache).forEach((k) => { if (k.indexOf("access_rules") === 0) delete state.cache[k]; });
          const modText = onlyMods ? onlyMods.map((k) => (MODULES.find((m) => m.key === k) || {}).label || k).join(", ") : "every section";
          const coText = onlyCos ? onlyCos.map((id) => (state.companies.find((x) => x.id === id) || {}).name || id).join(", ") : "every company";
          accessLine = "Your access is " + modText + " on " + coText + ".";
        }
        const who = ($("tmName").value || "").trim();
        await renderView();
        const box = $("tmMsg");
        if (!box) return;
        const sent = await sendInviteMail({ email, name: who, access: accessLine, workspaceId: state.workspace.id, origin: location.origin });
        if (sent.ok) {
          box.innerHTML = `<div style="color:#166534">Seat reserved for ${esc(email)} and the invite was emailed from clientsuccess@agiele.com.</div>${tempPasswordHtml(email, sent.temp)}`
            + (sent.temp ? `<div class="mini" style="margin-top:4px">They sign in with it once, then the app makes them create their own.</div>` : "");
          wireCopyButtons(box);
          const cp0 = $("tmCopy");
          if (cp0) cp0.remove();
          return;
        }
        const note = inviteNoteText({ name: who, workspace: "Agiele", email: email, origin: location.origin, access: accessLine, url: sent.link || "" });
        const href = "mailto:" + email + "?subject=" + encodeURIComponent("You are invited to the Agiele workspace on Business OS") + "&body=" + encodeURIComponent(note);
        box.innerHTML = `<div style="margin-bottom:8px">Seat reserved for ${esc(email)}, but the automatic mail did not go out: ${esc(sent.error)}. Send the note below yourself.</div>
          <textarea class="input" id="tmNote" rows="7" style="width:100%;max-width:640px;font-family:ui-monospace,monospace;font-size:12px">${esc(note)}</textarea>
          <div style="display:flex;gap:10px;margin-top:8px;flex-wrap:wrap"><a class="btn btn-ghost" href="${esc(href)}">Open in mail app</a><button class="btn" id="tmCopy" type="button">Copy note</button></div>`;
        const cp = $("tmCopy");
        if (cp) cp.addEventListener("click", async () => {
          const ta = $("tmNote");
          ta.select();
          try { await navigator.clipboard.writeText(ta.value); cp.textContent = "Copied"; }
          catch (e) { document.execCommand("copy"); cp.textContent = "Copied"; }
        });
      });
      view.querySelectorAll("[data-resend]").forEach((b) => b.addEventListener("click", async () => {
        const row = (team || []).find((t) => t.id === b.dataset.resend);
        if (!row) return;
        const email = String(row.email || "").trim().toLowerCase();
        const r = ruleFor(email);
        const mods = (r && r.modules) || [];
        const cos = (r && r.company_ids) || [];
        let accessLine = "All " + state.companies.length + " companies are shared with you.";
        if (mods.length || cos.length) {
          const modText = mods.length ? mods.map((k) => (MODULES.find((m) => m.key === k) || {}).label || k).join(", ") : "every section";
          const coText = cos.length ? cos.map((id) => coName.get(id)).filter(Boolean).join(", ") : "every company";
          accessLine = "Your access is " + modText + " on " + coText + ".";
        }
        b.disabled = true;
        b.textContent = "Sending...";
        const sent = await sendInviteMail({ email, name: row.name || "", access: accessLine, workspaceId: state.workspace.id, origin: location.origin });
        const box = $("tmStatus");
        if (sent.ok) {
          b.textContent = "Invite sent";
          if (box) {
            box.style.display = "";
            box.innerHTML = `<div style="color:#166534">Invite sent again to ${esc(email)} from clientsuccess@agiele.com. A new temporary password is inside, the old one no longer works.</div>${tempPasswordHtml(email, sent.temp)}`;
            wireCopyButtons(box);
          }
          toast("Invite sent to " + email + ".");
          return;
        }
        b.disabled = false;
        b.textContent = "Resend invite";
        const note = inviteNoteText({ name: row.name || "", workspace: "Agiele", email: email, origin: location.origin, access: accessLine, url: sent.link || "" });
        const href = "mailto:" + email + "?subject=" + encodeURIComponent("You are invited to the Agiele workspace on Business OS") + "&body=" + encodeURIComponent(note);
        if (box) {
          box.style.display = "";
          box.innerHTML = `<div style="margin-bottom:8px">The automatic mail did not go out: ${esc(sent.error)}. Send the note below yourself.</div>`
            + `<textarea class="input" id="tmNote" rows="7" style="width:100%;max-width:640px;font-family:ui-monospace,monospace;font-size:12px">${esc(note)}</textarea>`
            + `<div style="display:flex;gap:10px;margin-top:8px;flex-wrap:wrap"><a class="btn btn-ghost" href="${esc(href)}">Open in mail app</a><button class="btn" id="tmCopy" type="button">Copy note</button></div>`;
          const cp = $("tmCopy");
          if (cp) cp.addEventListener("click", async () => {
            const ta = $("tmNote");
            ta.select();
            try { await navigator.clipboard.writeText(ta.value); cp.textContent = "Copied"; }
            catch (e) { document.execCommand("copy"); cp.textContent = "Copied"; }
          });
        }
      }));
      view.querySelectorAll("[data-remove]").forEach((b) => b.addEventListener("click", async () => {
        const { error } = await db.rpc("remove_team_member", { member_id: b.dataset.remove });
        if (error) { msg.textContent = error.message; return; }
        Object.keys(state.cache).forEach((k) => { if (k.indexOf("team_members") === 0) delete state.cache[k]; });
        await renderView();
      }));
      break;
    }
    case "ads": {
      view.innerHTML = `<div class="card" style="padding:22px"><div id="adsBody"><div class="mini">Loading Meta Ads.</div></div></div>`;
      await renderAds();
      break;
    }
    case "tools": {
      const all = await get("tech_stack", { workspace_id: state.workspace.id });
      const companyName = new Map(state.companies.map((x) => [x.id, x.name]));
      const norm = (v) => String(v || "").toLowerCase();
      /* One line per tool. The same tool recorded on several companies stays one row. */
      const groups = new Map();
      all.forEach((t) => {
        const key = norm(t.tool);
        const nm = companyName.get(t.company_id);
        /* A person limited to some companies only sees tools used on those companies. */
        if (!key || !nm) return;
        let g = groups.get(key);
        if (!g) { g = { tool: t.tool, layer: t.category || "not entered", live: false, planned: false, cos: new Set() }; groups.set(key, g); }
        if (norm(t.status) === "in use") g.live = true;
        else if (norm(t.status) === "planned") g.planned = true;
        g.cos.add(nm);
      });
      const rows = Array.from(groups.values()).sort((a, b) => String(a.layer).localeCompare(String(b.layer)) || String(a.tool).localeCompare(String(b.tool)));
      const multi = state.companies.length > 1;
      const heads = multi ? ["Layer", "Tool", "Status", "Companies"] : ["Layer", "Tool", "Status"];
      view.innerHTML = `<div class="sec"><div class="sec-head"><h2>Tools</h2><span class="mini">One row per tool</span></div>
        <div class="card">${rows.length ? table(heads, rows.map((g) => `<tr><td class="mini">${esc(g.layer)}</td><td>${esc(g.tool)}</td><td><span class="pill ${g.live ? "green" : g.planned ? "amber" : ""}">${g.live ? "in use" : g.planned ? "planned" : "recorded"}</span></td>${multi ? `<td class="mini">${esc(Array.from(g.cos).join(", ") || "not assigned")}</td>` : ""}</tr>`), multi ? 4 : 3) : `<div class="empty">No tools recorded yet.</div>`}</div></div>`;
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

    case "sequences": {
      await renderSequences(view, c);
      break;
    }

    default: {
      /* A failing data call must not leave the page on "Loading". */
      try {
        await renderOverview(c);
      } catch (err) {
        console.warn("overview", err);
        $("view").innerHTML = '<div class="empty"><strong>Overview could not load.</strong><p>' + esc(err && err.message ? err.message : "Unknown error") + '</p><p>Every other module still works. Reload to try again.</p></div>';
      }
      break;
    }
  }
}

boot().catch((e) => {
  const b = document.getElementById("boot");
  if (b) b.textContent = "Could not load the workspace: " + (e && e.message ? e.message : e) + ". Refresh the page, and send this line if it repeats.";
  console.error("boot failed", e);
});

/* A render error used to leave the page saying Loading with no clue why.
   Put the reason on screen instead. */
window.addEventListener("error", (e) => {
  const v = document.getElementById("view");
  if (v && v.textContent.trim().indexOf("Loading") === 0) {
    v.innerHTML = `<div class="empty">This page hit an error: ${esc(e.message || "unknown")}</div>`;
  }
});

window.addEventListener("unhandledrejection", (e) => {
  const v = document.getElementById("view");
  const msg = (e.reason && (e.reason.message || e.reason)) || "unknown";
  if (v && v.textContent.trim().indexOf("Loading") === 0) {
    v.innerHTML = `<div class="empty">This page hit an error: ${esc(String(msg))}</div>`;
  }
});
