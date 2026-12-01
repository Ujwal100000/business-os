const { createClient } = supabase;
const db = createClient(window.BOS_CONFIG.supabaseUrl, window.BOS_CONFIG.anonKey, {
  auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true }
});

const $ = (id) => document.getElementById(id);
const money = (n, cur) => {
  const v = Number(n || 0);
  return v.toLocaleString(undefined, { style: "currency", currency: cur || "USD", maximumFractionDigits: 0 });
};
const plain = (n) => Number(n || 0).toLocaleString();
const monthLabel = (d) => new Date(d + "T00:00:00").toLocaleDateString(undefined, { month: "short", year: "numeric" });

const state = { user: null, workspace: null, metrics: [], sites: [], tasks: [], view: "overview", currency: "USD" };

async function logout() {
  await db.auth.signOut();
  location.replace("login.html");
}

function showLayout(which) {
  $("boot").classList.add("hide");
  $("setup").classList.toggle("hide", which !== "setup");
  $("shell").classList.toggle("hide", which !== "shell");
}

/* ---------- workspace ---------- */
async function loadWorkspace() {
  const { data, error } = await db
    .from("memberships")
    .select("workspace_id, role, workspaces(id, name, plan, currency)")
    .eq("user_id", state.user.id)
    .limit(1);
  if (error) throw error;
  if (!data || data.length === 0) return null;
  return data[0].workspaces;
}

$("setupForm").addEventListener("submit", async (e) => {
  e.preventDefault();
  const name = $("wsName").value.trim();
  if (!name) return;
  const { error } = await db.rpc("create_workspace", { ws_name: name });
  if (error) {
    $("setupAlert").textContent = error.message;
    $("setupAlert").classList.add("show");
    return;
  }
  const ws = await loadWorkspace();
  if (ws) {
    state.workspace = ws;
    if ($("wsCurrency").value !== "USD") {
      await db.from("workspaces").update({ currency: $("wsCurrency").value }).eq("id", ws.id);
      ws.currency = $("wsCurrency").value;
    }
    await bootShell();
  }
});
$("signOutSetup").addEventListener("click", logout);

/* ---------- data ---------- */
async function loadData() {
  const id = state.workspace.id;
  state.currency = state.workspace.currency || "USD";
  const [m, s, t] = await Promise.all([
    db.from("metrics").select("*").eq("workspace_id", id).order("month", { ascending: true }),
    db.from("sites").select("*").eq("workspace_id", id).order("created_at", { ascending: true }),
    db.from("tasks").select("*").eq("workspace_id", id).order("created_at", { ascending: false })
  ]);
  state.metrics = m.data || [];
  state.sites = s.data || [];
  state.tasks = t.data || [];
}

/* ---------- render ---------- */
function renderShell() {
  $("wsNameLabel").textContent = state.workspace.name;
  $("wsPlanLabel").textContent = (state.workspace.plan || "starter").replace(/^./, (c) => c.toUpperCase()) + " plan";
  $("whoami").textContent = state.user.email;
  $("setEmail").textContent = state.user.email;
  $("curLabel").textContent = state.currency;
  $("setName").value = state.workspace.name;
  $("setCurrency").value = state.currency;
}

function renderStats() {
  const latest = state.metrics[state.metrics.length - 1];
  const prev = state.metrics[state.metrics.length - 2];
  const impTotal = state.sites.reduce((a, s) => a + Number(s.impressions_90d || 0), 0);
  const openTasks = state.tasks.filter((t) => t.status !== "done").length;
  const cur = state.currency;
  const cells = [
    { lbl: "Revenue, " + (latest ? monthLabel(latest.month) : "no month yet"), val: latest ? money(latest.revenue, cur) : "not entered",
      delta: latest && prev ? deltaText(latest.revenue, prev.revenue) : "" },
    { lbl: "Cash on hand", val: latest && latest.cash !== null ? money(latest.cash, cur) : "not entered", delta: "" },
    { lbl: "Search impressions, 90 days", val: impTotal ? plain(impTotal) : "not connected", delta: state.sites.length + " site" + (state.sites.length === 1 ? "" : "s") },
    { lbl: "Open tasks", val: plain(openTasks), delta: state.tasks.length + " on record" }
  ];
  $("stats").innerHTML = cells.map((c) => `
    <div class="stat">
      <div class="lbl">${c.lbl}</div>
      <div class="val">${c.val}</div>
      ${c.delta ? `<div class="delta">${c.delta}</div>` : ""}
    </div>`).join("");
}
function deltaText(now, before) {
  const a = Number(now || 0), b = Number(before || 0);
  if (!b) return "";
  const pct = ((a - b) / b) * 100;
  const cls = pct >= 0 ? "up" : "down";
  const sign = pct >= 0 ? "up" : "down";
  return `<span class="delta ${cls}">${Math.abs(pct).toFixed(1)} percent ${sign} on last month</span>`;
}

function renderBars() {
  const rows = state.metrics.slice(-12);
  if (!rows.length) {
    $("revBars").innerHTML = '<div class="empty">No months on record yet. Add your first month in Metrics.</div>';
    return;
  }
  const max = Math.max(...rows.map((r) => Number(r.revenue || 0)), 1);
  $("revBars").innerHTML = rows.map((r) => {
    const h = Math.max(3, Math.round((Number(r.revenue || 0) / max) * 100));
    return `<span title="${monthLabel(r.month)}: ${money(r.revenue, state.currency)}" style="height:${h}%"></span>`;
  }).join("");
}

function renderAttention() {
  const open = state.tasks.filter((t) => t.status !== "done").slice(0, 5);
  const unindexed = state.sites.filter((s) => String(s.index_status) !== "indexed");
  const bits = [];
  if (open.length) {
    bits.push(`<div style="font-size:12px; text-transform:uppercase; letter-spacing:.06em; color:#64748b; margin-bottom:6px">Open tasks</div>`);
    bits.push(open.map((t) => `<div style="font-size:13px; padding:7px 0; border-bottom:1px solid #f1f5f9">${t.title}${t.owner ? ` <span class="pill">${t.owner}</span>` : ""}</div>`).join(""));
  }
  if (unindexed.length) {
    bits.push(`<div style="font-size:12px; text-transform:uppercase; letter-spacing:.06em; color:#64748b; margin:14px 0 6px">Sites not indexed</div>`);
    bits.push(unindexed.map((s) => `<div style="font-size:13px; padding:7px 0; border-bottom:1px solid #f1f5f9">${s.name} <span class="pill amber">${s.index_status}</span></div>`).join(""));
  }
  $("attention").innerHTML = bits.length ? bits.join("") : '<div class="empty">Nothing needs attention. Either you are ahead, or nothing is connected yet.</div>';
}

function renderLatest() {
  const r = state.metrics[state.metrics.length - 1];
  if (!r) {
    $("latestMonth").innerHTML = '<div class="empty">No months on record yet.</div>';
    return;
  }
  const rows = [
    ["Month", monthLabel(r.month)],
    ["Revenue", money(r.revenue, state.currency)],
    ["Expenses", money(r.expenses, state.currency)],
    ["Profit", money(Number(r.revenue || 0) - Number(r.expenses || 0), state.currency)],
    ["Cash", r.cash === null ? "not entered" : money(r.cash, state.currency)],
    ["Leads", plain(r.leads)],
    ["Sessions", plain(r.sessions)],
    ["Impressions", plain(r.impressions)]
  ];
  $("latestMonth").innerHTML = `<table><tbody>${rows.map(([k, v]) => `<tr><td style="color:#64748b; width:180px">${k}</td><td class="num" style="text-align:left; font-weight:550">${v}</td></tr>`).join("")}</tbody></table>`;
}

function renderMetrics() {
  const rows = [...state.metrics].reverse();
  if (!rows.length) {
    $("metricsTable").innerHTML = '<div class="empty">No months yet. Add one above.</div>';
    return;
  }
  $("metricsTable").innerHTML = `<table>
    <thead><tr><th>Month</th><th class="num">Revenue</th><th class="num">Expenses</th><th class="num">Profit</th><th class="num">Cash</th><th class="num">Leads</th><th class="num">Sessions</th><th class="num">Impressions</th><th></th></tr></thead>
    <tbody>${rows.map((r) => `
      <tr>
        <td>${monthLabel(r.month)}</td>
        <td class="num">${money(r.revenue, state.currency)}</td>
        <td class="num">${money(r.expenses, state.currency)}</td>
        <td class="num">${money(Number(r.revenue || 0) - Number(r.expenses || 0), state.currency)}</td>
        <td class="num">${r.cash === null ? "not entered" : money(r.cash, state.currency)}</td>
        <td class="num">${plain(r.leads)}</td>
        <td class="num">${plain(r.sessions)}</td>
        <td class="num">${plain(r.impressions)}</td>
        <td class="num"><button class="btn btn-ghost btn-sm" data-del-metric="${r.id}">Remove</button></td>
      </tr>`).join("")}</tbody></table>`;
}

function renderSites() {
  if (!state.sites.length) {
    $("sitesTable").innerHTML = '<div class="empty">No sites yet. Add the first one above.</div>';
    return;
  }
  $("sitesTable").innerHTML = `<table>
    <thead><tr><th>Site</th><th>URL</th><th>Index status</th><th class="num">Impressions, 90 days</th><th>Measurement</th><th></th></tr></thead>
    <tbody>${state.sites.map((s) => `
      <tr>
        <td>${s.name}</td>
        <td style="color:#64748b">${s.url ? `<a href="${s.url}" target="_blank" rel="noopener">${s.url.replace(/^https?:\/\//, "")}</a>` : "not set"}</td>
        <td><span class="pill ${s.index_status === "indexed" ? "green" : "amber"}">${s.index_status}</span></td>
        <td class="num">${plain(s.impressions_90d)}</td>
        <td style="color:#64748b">${s.measurement_id || "not set"}</td>
        <td class="num"><button class="btn btn-ghost btn-sm" data-del-site="${s.id}">Remove</button></td>
      </tr>`).join("")}</tbody></table>`;
}

function renderTasks() {
  if (!state.tasks.length) {
    $("tasksTable").innerHTML = '<div class="empty">No tasks yet.</div>';
    return;
  }
  $("tasksTable").innerHTML = `<table>
    <thead><tr><th>Task</th><th>Owner</th><th>Due</th><th>Status</th><th></th></tr></thead>
    <tbody>${state.tasks.map((t) => `
      <tr>
        <td style="${t.status === "done" ? "text-decoration:line-through; color:#94a3b8" : ""}">${t.title}</td>
        <td style="color:#64748b">${t.owner || ""}</td>
        <td style="color:#64748b">${t.due_date || ""}</td>
        <td><span class="pill ${t.status === "done" ? "green" : ""}">${t.status}</span></td>
        <td class="num"><button class="btn btn-ghost btn-sm" data-toggle-task="${t.id}" data-status="${t.status}">${t.status === "done" ? "Reopen" : "Done"}</button></td>
      </tr>`).join("")}</tbody></table>`;
}

function renderAll() {
  renderShell();
  renderStats();
  renderBars();
  renderAttention();
  renderLatest();
  renderMetrics();
  renderSites();
  renderTasks();
}

/* ---------- views ---------- */
const titles = {
  overview: ["Overview", "Where the business stands right now"],
  metrics: ["Metrics", "Monthly revenue, expenses, cash and demand"],
  sites: ["Sites", "Search visibility per website"],
  tasks: ["Tasks", "Work in flight with an owner"],
  settings: ["Settings", "Workspace and account"]
};
function setView(v) {
  state.view = v;
  document.querySelectorAll("#nav button").forEach((b) => b.classList.toggle("on", b.dataset.view === v));
  ["overview", "metrics", "sites", "tasks", "settings"].forEach((k) => $("view-" + k).classList.toggle("hide", k !== v));
  $("viewTitle").textContent = titles[v][0];
  $("viewSub").textContent = titles[v][1];
}
$("nav").addEventListener("click", (e) => {
  const b = e.target.closest("button[data-view]");
  if (b) setView(b.dataset.view);
});

/* ---------- mutations ---------- */
$("metricForm").addEventListener("submit", async (e) => {
  e.preventDefault();
  const month = $("mMonth").value;
  if (!month) return;
  const row = {
    workspace_id: state.workspace.id,
    month: month + "-01",
    revenue: Number($("mRevenue").value || 0),
    expenses: Number($("mExpenses").value || 0),
    cash: $("mCash").value === "" ? null : Number($("mCash").value)
  };
  const { error } = await db.from("metrics").upsert(row, { onConflict: "workspace_id,month" });
  if (error) return alert(error.message);
  $("metricForm").reset();
  await loadData();
  renderAll();
});

$("siteForm").addEventListener("submit", async (e) => {
  e.preventDefault();
  const row = {
    workspace_id: state.workspace.id,
    name: $("sName").value.trim(),
    url: $("sUrl").value.trim() || null,
    impressions_90d: Number($("sImp").value || 0),
    measurement_id: $("sGa").value.trim() || null
  };
  if (!row.name) return;
  const { error } = await db.from("sites").insert(row);
  if (error) return alert(error.message);
  $("siteForm").reset();
  await loadData();
  renderAll();
});

$("taskForm").addEventListener("submit", async (e) => {
  e.preventDefault();
  const row = {
    workspace_id: state.workspace.id,
    title: $("tTitle").value.trim(),
    owner: $("tOwner").value.trim() || null,
    due_date: $("tDue").value || null
  };
  if (!row.title) return;
  const { error } = await db.from("tasks").insert(row);
  if (error) return alert(error.message);
  $("taskForm").reset();
  await loadData();
  renderAll();
});

document.addEventListener("click", async (e) => {
  const delM = e.target.closest("[data-del-metric]");
  if (delM) {
    await db.from("metrics").delete().eq("id", delM.dataset.delMetric);
    await loadData(); renderAll(); return;
  }
  const delS = e.target.closest("[data-del-site]");
  if (delS) {
    await db.from("sites").delete().eq("id", delS.dataset.delSite);
    await loadData(); renderAll(); return;
  }
  const tg = e.target.closest("[data-toggle-task]");
  if (tg) {
    const next = tg.dataset.status === "done" ? "open" : "done";
    await db.from("tasks").update({ status: next }).eq("id", tg.dataset.toggleTask);
    await loadData(); renderAll(); return;
  }
});

$("settingsForm").addEventListener("submit", async (e) => {
  e.preventDefault();
  const { error } = await db.from("workspaces")
    .update({ name: $("setName").value.trim(), currency: $("setCurrency").value })
    .eq("id", state.workspace.id);
  if (error) return alert(error.message);
  state.workspace.name = $("setName").value.trim();
  state.workspace.currency = $("setCurrency").value;
  $("saveNote").textContent = "Saved";
  setTimeout(() => { $("saveNote").textContent = ""; }, 2200);
  await loadData();
  renderAll();
});

$("signOut").addEventListener("click", logout);
$("signOut2").addEventListener("click", logout);

/* ---------- boot ---------- */
async function bootShell() {
  showLayout("shell");
  await loadData();
  renderAll();
  setView(state.view);
}

(async function start() {
  const { data } = await db.auth.getSession();
  if (!data.session) {
    location.replace("login.html");
    return;
  }
  state.user = data.session.user;
  const ws = await loadWorkspace();
  if (!ws) {
    showLayout("setup");
    return;
  }
  state.workspace = ws;
  await bootShell();
})();
