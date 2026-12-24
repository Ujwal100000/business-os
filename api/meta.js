/* Meta Ads bridge for Business OS.

   Everything that talks to Meta happens here so no token ever reaches the
   browser. The browser sends the signed in person's Supabase access token plus
   an action name. This handler checks the token, checks the caller is an owner
   or admin of the workspace, then uses the stored long lived Meta token.

   Actions: status, save_app, save_token, accounts, select, campaigns,
   set_status, sync, disconnect. */

const SB = "https://dprjqnonrnecrocbklcw.supabase.co";
const ANON = "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImRwcmpxbm9ucm5lY3JvY2JrbGN3Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTYxNDQxNzUsImV4cCI6MjExMTcyMDE3NX0.pTDp2DQlx5sQ9z__TC9l2RtAIAXyx4dQ_WrpMulQPcM";

const clean = (v) => String(v == null ? "" : v).trim();

module.exports = async function handler(req, res) {
  res.setHeader("Access-Control-Allow-Origin", "*");
  res.setHeader("Access-Control-Allow-Headers", "content-type");
  res.setHeader("Access-Control-Allow-Methods", "POST, OPTIONS");
  if (req.method === "OPTIONS") { res.status(204).end(); return; }
  if (req.method !== "POST") { res.status(405).json({ ok: false, error: "method" }); return; }

  let body = req.body;
  if (typeof body === "string") { try { body = JSON.parse(body); } catch (e) { body = {}; } }
  body = body || {};

  const action = clean(body.action);
  const token = clean(body.token);
  const workspaceId = clean(body.workspaceId);
  if (!token || !workspaceId) { res.status(401).json({ ok: false, error: "Sign in again and retry." }); return; }

  const srvc = process.env.SUPABASE_SERVICE_KEY;
  if (!srvc) { res.status(500).json({ ok: false, error: "Server is not configured." }); return; }

  const svc = (path, method, payload, prefer) => fetch(SB + path, {
    method: method || "GET",
    headers: Object.assign({ apikey: srvc, Authorization: "Bearer " + srvc, "content-type": "application/json" }, prefer ? { Prefer: prefer } : {}),
    body: payload ? JSON.stringify(payload) : undefined,
  }).then(async (r) => ({ ok: r.ok, status: r.status, json: await r.json().catch(() => null) }));

  /* 1. who is calling */
  const ur = await fetch(SB + "/auth/v1/user", { headers: { apikey: ANON, Authorization: "Bearer " + token } });
  if (!ur.ok) { res.status(401).json({ ok: false, error: "Sign in again and retry." }); return; }
  const user = await ur.json().catch(() => null);
  if (!user || !user.id) { res.status(401).json({ ok: false, error: "Sign in again and retry." }); return; }

  /* 2. owner or admin of this workspace */
  const mem = await svc("/rest/v1/memberships?select=role&workspace_id=eq." + encodeURIComponent(workspaceId) + "&user_id=eq." + encodeURIComponent(user.id));
  const role = Array.isArray(mem.json) && mem.json.length ? mem.json[0].role : "";
  if (role !== "owner" && role !== "admin") { res.status(403).json({ ok: false, error: "Only an owner or admin can manage ads." }); return; }

  const log = (ok, extra) => console.log(JSON.stringify(Object.assign({
    at: new Date().toISOString(), evt: "meta_ads", action: action, workspace_id: workspaceId, by: user.email || user.id, ok: ok,
  }, extra || {})));

  const cfgRes = await svc("/rest/v1/meta_app_config?select=app_id,app_secret,graph_version&id=eq.1");
  const cfg = Array.isArray(cfgRes.json) && cfgRes.json.length ? cfgRes.json[0] : null;
  const G = clean(cfg && cfg.graph_version) || "v23.0";

  const connRes = await svc("/rest/v1/meta_ads_connections?select=*&workspace_id=eq." + encodeURIComponent(workspaceId));
  const conn = Array.isArray(connRes.json) && connRes.json.length ? connRes.json[0] : null;

  const gget = async (path, params) => {
    const q = new URLSearchParams(Object.assign({}, params || {}, { access_token: conn ? conn.access_token : "" }));
    const r = await fetch("https://graph.facebook.com/" + G + path + "?" + q.toString());
    const j = await r.json().catch(() => ({}));
    if (!r.ok || j.error) throw new Error(clean(j.error && j.error.message) + (j.error && j.error.error_user_msg ? " (" + clean(j.error.error_user_msg) + ")" : "") + (j.error && j.error.error_subcode ? " [subcode " + j.error.error_subcode + "]" : "") || ("Meta said " + r.status));
    return j;
  };
  const gpost = async (path, params) => {
    const q = new URLSearchParams(Object.assign({}, params || {}, { access_token: conn ? conn.access_token : "" }));
    const r = await fetch("https://graph.facebook.com/" + G + path, { method: "POST", body: q });
    const j = await r.json().catch(() => ({}));
    if (!r.ok || j.error) throw new Error(clean(j.error && j.error.message) + (j.error && j.error.error_user_msg ? " (" + clean(j.error.error_user_msg) + ")" : "") + (j.error && j.error.error_subcode ? " [subcode " + j.error.error_subcode + "]" : "") || ("Meta said " + r.status));
    return j;
  };

  const leadCount = (actions) => {
    if (!Array.isArray(actions)) return 0;
    const pick = (type) => {
      const hit = actions.find((a) => a && a.action_type === type);
      return hit ? Number(hit.value) || 0 : null;
    };
    const a = pick("leadgen");
    if (a !== null) return Math.round(a);
    const b = pick("onsite_conversion.lead_grouped");
    if (b !== null) return Math.round(b);
    const c = pick("lead");
    return c !== null ? Math.round(c) : 0;
  };

  try {
    if (action === "status") {
      const out = {
        ok: true,
        hasApp: !!(cfg && cfg.app_id && cfg.app_secret),
        appId: cfg && cfg.app_id ? String(cfg.app_id) : "",
        graphVersion: G,
        loginConfigId: cfg && cfg.login_config_id ? String(cfg.login_config_id) : "",
        connected: !!(conn && conn.access_token),
        account: conn && conn.ad_account_id ? { id: conn.ad_account_id, name: conn.ad_account_name || "" } : null,
        page: conn && conn.page_id ? { id: conn.page_id, name: conn.page_name || "" } : null,
        fbUser: conn ? (conn.fb_user_name || "") : "",
        expiresAt: conn ? conn.token_expires_at : null,
        expired: !!(conn && conn.token_expires_at && new Date(conn.token_expires_at).getTime() < Date.now()),
        scopes: conn ? (conn.scopes || "") : "",
        lastSyncAt: conn ? conn.last_sync_at : null,
        lastError: conn ? conn.last_error : null,
      };
      res.status(200).json(out);
      return;
    }

    if (action === "save_app") {
      if (role !== "owner") { res.status(403).json({ ok: false, error: "Only the owner can save the Meta app details." }); return; }
      const appId = clean(body.appId).replace(/[^0-9]/g, "");
      const appSecret = clean(body.appSecret);
      const gv = clean(body.graphVersion) || G;
      if (!appId || appSecret.length < 16) { res.status(400).json({ ok: false, error: "Paste the App ID and App Secret from the Meta app settings." }); return; }
      const up = await svc("/rest/v1/meta_app_config?on_conflict=id", "POST", [{ id: 1, app_id: appId, app_secret: appSecret, graph_version: gv, login_config_id: clean(body.loginConfigId) || null, updated_at: new Date().toISOString(), updated_by: user.id }], "resolution=merge-duplicates,return=minimal");
      if (!up.ok) { res.status(500).json({ ok: false, error: "Could not save the app details." }); return; }
      log(true, { step: "save_app", app_id: appId });
      res.status(200).json({ ok: true, appId: appId, graphVersion: gv });
      return;
    }

    if (action === "save_token") {
      if (!cfg || !cfg.app_id || !cfg.app_secret) { res.status(400).json({ ok: false, error: "Save the Meta app ID and secret first." }); return; }
      const short = clean(body.fbToken);
      if (!short) { res.status(400).json({ ok: false, error: "Meta did not return a token. Try connecting again." }); return; }
      const ex = await fetch("https://graph.facebook.com/" + G + "/oauth/access_token?" + new URLSearchParams({
        grant_type: "fb_exchange_token", client_id: cfg.app_id, client_secret: cfg.app_secret, fb_exchange_token: short,
      }).toString());
      const exj = await ex.json().catch(() => ({}));
      if (!ex.ok || exj.error || !exj.access_token) {
        res.status(502).json({ ok: false, error: clean(exj.error && exj.error.message) || "Meta would not extend the token." });
        return;
      }
      const longToken = exj.access_token;
      const expiresIn = Number(exj.expires_in) || 5184000;
      const meR = await fetch("https://graph.facebook.com/" + G + "/me?fields=id,name&access_token=" + encodeURIComponent(longToken));
      const me = await meR.json().catch(() => ({}));
      const row = {
        workspace_id: workspaceId,
        fb_user_id: clean(me.id) || clean(body.fbUserId),
        fb_user_name: clean(me.name) || clean(body.fbUserName),
        access_token: longToken,
        token_expires_at: new Date(Date.now() + expiresIn * 1000).toISOString(),
        scopes: clean(body.scopes),
        status: "connected",
        connected_by: user.id,
        connected_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
        last_error: null,
      };
      const up = await svc("/rest/v1/meta_ads_connections?on_conflict=workspace_id", "POST", [row], "resolution=merge-duplicates,return=minimal");
      if (!up.ok) { res.status(500).json({ ok: false, error: "Could not store the Meta connection." }); return; }
      log(true, { step: "save_token", fb_user: row.fb_user_name, expires_at: row.token_expires_at });
      res.status(200).json({ ok: true, fbUser: row.fb_user_name, expiresAt: row.token_expires_at });
      return;
    }

    if (!conn || !conn.access_token) { res.status(400).json({ ok: false, error: "Connect a Meta account first." }); return; }

    if (action === "accounts") {
      const acc = await gget("/me/adaccounts", { fields: "id,name,account_status,currency,timezone_name,amount_spent", limit: "100" });
      const pgs = await gget("/me/accounts", { fields: "id,name", limit: "100" }).catch(() => ({ data: [] }));
      const pages = (pgs.data || []).map((p) => ({ id: p.id, name: p.name || p.id, username: "", followers: 0 }));
      await Promise.all(pages.map(async (p) => {
        try {
          const d = await gget("/" + p.id, { fields: "name,username,followers_count" });
          p.username = d && d.username ? String(d.username) : "";
          p.followers = d && d.followers_count ? Number(d.followers_count) || 0 : 0;
        } catch (e) { p.username = ""; }
      }));
      res.status(200).json({
        ok: true,
        adAccounts: (acc.data || []).map((a) => ({ id: a.id, name: a.name || a.id, status: a.account_status, currency: a.currency || "", timezone: a.timezone_name || "" })),
        pages,
        selected: { adAccountId: conn.ad_account_id || "", pageId: conn.page_id || "" },
      });
      return;
    }

    if (action === "select") {
      if (body.clear) {
        await svc("/rest/v1/meta_ads_connections?workspace_id=eq." + encodeURIComponent(workspaceId), "PATCH", {
          ad_account_id: null, ad_account_name: null, page_id: null, page_name: null, updated_at: new Date().toISOString(),
        });
        res.status(200).json({ ok: true });
        return;
      }
      const adAccountId = clean(body.adAccountId);
      const adAccountName = clean(body.adAccountName).slice(0, 120);
      const pageId = clean(body.pageId);
      const pageName = clean(body.pageName).slice(0, 120);
      if (!adAccountId) { res.status(400).json({ ok: false, error: "Pick an ad account." }); return; }
      const up = await svc("/rest/v1/meta_ads_connections?workspace_id=eq." + encodeURIComponent(workspaceId), "PATCH", {
        ad_account_id: adAccountId, ad_account_name: adAccountName, page_id: pageId, page_name: pageName, updated_at: new Date().toISOString(),
      });
      if (!up.ok) { res.status(500).json({ ok: false, error: "Could not save the choice." }); return; }
      res.status(200).json({ ok: true });
      return;
    }

    if (action === "campaigns") {
      if (!conn.ad_account_id) { res.status(400).json({ ok: false, error: "Pick an ad account first." }); return; }
      const j = await gget("/" + conn.ad_account_id + "/campaigns", {
        fields: "id,name,status,effective_status,objective,daily_budget,lifetime_budget,start_time,stop_time,insights.date_preset(last_30d){spend,impressions,clicks,actions}",
        limit: "50",
      });
      const rows = (j.data || []).map((c) => {
        const ins = (c.insights && c.insights.data && c.insights.data[0]) || {};
        return {
          id: c.id, name: c.name || "", status: c.status || "", effective: c.effective_status || "",
          objective: c.objective || "",
          budget: c.daily_budget ? Number(c.daily_budget) / 100 : (c.lifetime_budget ? Number(c.lifetime_budget) / 100 : 0),
          start: c.start_time || "", stop: c.stop_time || "",
          spend: Number(ins.spend) || 0, impressions: Number(ins.impressions) || 0, clicks: Number(ins.clicks) || 0, leads: leadCount(ins.actions),
        };
      });
      res.status(200).json({ ok: true, account: { id: conn.ad_account_id, name: conn.ad_account_name || "" }, campaigns: rows });
      return;
    }

    if (action === "set_status") {
      const campaignId = clean(body.campaignId).replace(/[^0-9]/g, "");
      const status = clean(body.status).toUpperCase() === "ACTIVE" ? "ACTIVE" : "PAUSED";
      if (!campaignId) { res.status(400).json({ ok: false, error: "Which campaign?" }); return; }
      const chk = await gget("/" + campaignId, { fields: "id,account_id" });
      if (clean(chk.account_id) !== clean(String(conn.ad_account_id).replace(/^act_/, ""))) {
        res.status(403).json({ ok: false, error: "That campaign belongs to another ad account." });
        return;
      }
      await gpost("/" + campaignId, { status: status });
      log(true, { step: "set_status", campaign_id: campaignId, status: status });
      res.status(200).json({ ok: true, status: status });
      return;
    }

    if (action === "sync") {
      if (!conn.ad_account_id) { res.status(400).json({ ok: false, error: "Pick an ad account first." }); return; }
      const j = await gget("/" + conn.ad_account_id + "/insights", {
        level: "ad", time_increment: "1", date_preset: "last_7d",
        fields: "date_start,campaign_id,campaign_name,adset_id,adset_name,ad_id,ad_name,spend,impressions,clicks,actions",
        limit: "500",
      });
      const rows = (j.data || []).map((r) => ({
        workspace_id: workspaceId, ad_account_id: conn.ad_account_id, day: r.date_start,
        campaign_id: r.campaign_id || null, campaign_name: r.campaign_name || null,
        adset_id: r.adset_id || null, adset_name: r.adset_name || null,
        ad_id: r.ad_id || null, ad_name: r.ad_name || null,
        spend: Number(r.spend) || 0, impressions: Number(r.impressions) || 0, clicks: Number(r.clicks) || 0,
        leads: leadCount(r.actions), fetched_at: new Date().toISOString(),
      }));
      if (rows.length) {
        const up = await svc("/rest/v1/meta_ads_daily?on_conflict=workspace_id,ad_id,day", "POST", rows, "resolution=merge-duplicates,return=minimal");
        if (!up.ok) { res.status(500).json({ ok: false, error: "Meta answered but the numbers did not save." }); return; }
      }
      await svc("/rest/v1/meta_ads_connections?workspace_id=eq." + encodeURIComponent(workspaceId), "PATCH", { last_sync_at: new Date().toISOString(), last_error: null });
      log(true, { step: "sync", rows: rows.length });
      res.status(200).json({ ok: true, rows: rows.length });
      return;
    }

    /* Create the Agiele Finance US launch: campaign, two ad sets, four creatives,
       ads. Uses the page instant form when Meta allows it; otherwise the ads click
       through to the site. Everything is created PAUSED, so nothing can spend. */
    if (action === "launch") {
      if (!conn || !conn.access_token) { res.status(400).json({ ok: false, error: "Connect a Meta account first." }); return; }
      if (!conn.ad_account_id || !conn.page_id) { res.status(400).json({ ok: false, error: "Pick the ad account and the Facebook page first." }); return; }
      const accId = String(conn.ad_account_id);
      const pageId = String(conn.page_id);
      const CAMP_NAME = "Agiele Finance | US | 2027 planning";
      const CALENDLY = "https://calendly.com/clientsuccess-agiele/30min";

      let assets = [];
      try { assets = require("./ad_assets.json"); } catch (e) { assets = []; }
      if (!Array.isArray(assets) || !assets.length) { res.status(500).json({ ok: false, error: "The creative files are missing from the deploy." }); return; }

      const ex = await gget("/" + accId + "/campaigns", { fields: "id,name", limit: "200" }).catch(() => ({ data: [] }));
      const found = (ex.data || []).find((c) => String(c.name) === CAMP_NAME) || null;

      const step = async (label, fn) => {
        try { return await fn(); } catch (e) { throw new Error(label + ": " + String((e && e.message) || e)); }
      };

      const accInfo = await step("account", () => gget("/" + accId, { fields: "timezone_name,currency" }));
      const tz = accInfo.timezone_name || "America/Los_Angeles";
      const stamp = (d, h, mi, se) => {
        const t = new Intl.DateTimeFormat("en-US", { timeZone: tz, timeZoneName: "longOffset" }).format(new Date(d + "T12:00:00Z"));
        const m = t.match(/GMT([+-]\d{2}):(\d{2})/);
        const offs = m ? m[1] + ":" + m[2] : "-08:00";
        const p = (n) => String(n).padStart(2, "0");
        return d + "T" + p(h) + ":" + p(mi) + ":" + p(se) + offs;
      };

      /* Instant form. Needs pages_manage_ads; if Meta refuses, the ads go to the site instead. */
      let formId = "";
      try {
        const base = {
          name: "Agiele Finance | US | Free consult request",
          locale: "en_US",
          privacy_policy: JSON.stringify({ url: "https://finance.agiele.com/privacy", link_text: "Privacy policy" }),
          follow_up_action_url: CALENDLY,
        };
        const qs = [
          { key: "full_name", type: "FULL_NAME" },
          { key: "email", type: "EMAIL" },
          { key: "phone_number", type: "PHONE" },
          { key: "company_name", type: "COMPANY_NAME" },
        ];
        let form = null;
        try {
          form = await gpost("/" + pageId + "/leadgen_forms", Object.assign({}, base, { questions: JSON.stringify(qs) }));
        } catch (e) {
          form = await gpost("/" + pageId + "/leadgen_forms", Object.assign({}, base, { questions: JSON.stringify(qs.slice(0, 3)) }));
        }
        formId = form && form.id ? String(form.id) : "";
      } catch (e) {
        formId = "";
      }
      const leadMode = !!formId;

      const camp = found ? { id: found.id } : await step("campaign", async () => {
        const mk = (cats) => gpost("/" + accId + "/campaigns", {
          name: CAMP_NAME, objective: leadMode ? "OUTCOME_LEADS" : "OUTCOME_TRAFFIC",
          status: "PAUSED", buying_type: "AUCTION",
          is_adset_budget_sharing_enabled: "false",
          special_ad_categories: JSON.stringify(cats),
        });
        try { return await mk(["NONE"]); } catch (e) { return await mk([]); }
      });

      const existSets = await gget("/" + camp.id + "/adsets", { fields: "id,name", limit: "50" }).catch(() => ({ data: [] }));
      const setByName = (n) => (existSets.data || []).find((x) => String(x.name) === n) || null;
      const mkSet = async (name, budget, start, end) => {
        const have = setByName(name);
        if (have) return { id: have.id };
        return step("ad set: " + name, () => {
        const payload = {
          name: name, campaign_id: camp.id, daily_budget: String(budget), billing_event: "IMPRESSIONS",
          bid_strategy: "LOWEST_COST_WITHOUT_CAP",
          optimization_goal: leadMode ? "LEAD_GENERATION" : "LINK_CLICKS", status: "PAUSED",
          start_time: start,
          targeting: JSON.stringify({ geo_locations: { countries: ["US"] }, age_min: 25, age_max: 65 }),
        };
        if (leadMode) {
          payload.destination_type = "ON_AD";
          payload.promoted_object = JSON.stringify({ page_id: pageId });
        }
        if (end) payload.end_time = end;
        return gpost("/" + accId + "/adsets", payload);
        });
      };

      const set1 = await mkSet("US | $10 a day | Dec 27 to Dec 31", 1000, stamp("2026-12-27", 0, 0, 0), stamp("2026-12-31", 23, 59, 59));
      const set2 = await mkSet("US | $20 a day | from Jan 2", 2000, stamp("2027-01-02", 0, 0, 0), null);

      const crs = [];
      for (const a of assets) {
        const up = await step("image " + a.key, () => gpost("/" + accId + "/adimages", { bytes: a.image }));
        const k = up && up.images ? Object.keys(up.images)[0] : "";
        const hash = k && up.images[k] ? up.images[k].hash : "";
        if (!hash) throw new Error("image " + a.key + ": Meta returned no image hash.");
        const cta = leadMode
          ? { type: "SIGN_UP", value: { lead_gen_form_id: formId } }
          : { type: "SIGN_UP" };
        const cr = await step("creative " + a.key, () => gpost("/" + accId + "/adcreatives", {
          name: "AF | " + a.headline,
          object_story_spec: JSON.stringify({
            page_id: pageId,
            link_data: { link: CALENDLY, message: a.primary, name: a.headline, image_hash: hash, call_to_action: cta },
          }),
        }));
        crs.push({ id: cr.id, headline: a.headline });
      }

      const adIds = [];
      for (const set of [set1, set2]) {
        for (const c of crs) {
          const ad = await step("ad " + c.headline, () => gpost("/" + accId + "/ads", {
            name: c.headline, adset_id: set.id, status: "PAUSED",
            creative: JSON.stringify({ creative_id: c.id }),
          }));
          adIds.push(ad.id);
        }
      }

      log(true, { step: "launch", campaign_id: camp.id, adsets: 2, ads: adIds.length, form_id: formId || null });
      res.status(200).json({
        ok: true, mode: leadMode ? "instant_form" : "website",
        campaign: { id: camp.id, name: CAMP_NAME }, campaignId: camp.id,
        adSets: [{ id: set1.id }, { id: set2.id }], form: formId ? { id: formId } : null, ads: adIds.length,
      });
      return;
    }

    if (action === "campaign_detail") {
      const cid = clean(body.campaignId).replace(/[^0-9]/g, "");
      if (!cid) { res.status(400).json({ ok: false, error: "Which campaign?" }); return; }
      const c = await gget("/" + cid, { fields: "id,name,objective,status,effective_status,start_time,stop_time,special_ad_categories,created_time" });
      const sets = await gget("/" + cid + "/adsets", {
        fields: "id,name,status,effective_status,daily_budget,start_time,end_time,optimization_goal,billing_event,destination_type,targeting",
        limit: "50",
      });
      const ads = await gget("/" + cid + "/ads", {
        fields: "id,name,status,effective_status,adset_id,creative{id,name,image_url,title,body,object_story_spec}",
        limit: "100",
      });
      res.status(200).json({
        ok: true,
        campaign: {
          id: c.id, name: c.name || "", objective: c.objective || "", status: c.status || "",
          effective: c.effective_status || c.status || "", start: c.start_time || "", stop: c.stop_time || "",
          created: c.created_time || "",
        },
        adSets: (sets.data || []).map((x) => ({
          id: x.id, name: x.name || "", status: x.status || "", effective: x.effective_status || x.status || "",
          budget: x.daily_budget ? Number(x.daily_budget) / 100 : 0,
          start: x.start_time || "", end: x.end_time || "",
          goal: x.optimization_goal || "", destination: x.destination_type || "",
          countries: (x.targeting && x.targeting.geo_locations && x.targeting.geo_locations.countries) || [],
          ageMin: x.targeting ? x.targeting.age_min || 0 : 0, ageMax: x.targeting ? x.targeting.age_max || 0 : 0,
        })),
        ads: (ads.data || []).map((a) => {
          const cr = a.creative || {};
          const ld = (cr.object_story_spec && cr.object_story_spec.link_data) || {};
          return {
            id: a.id, name: a.name || "", status: a.status || "", effective: a.effective_status || a.status || "",
            adsetId: a.adset_id || "", image: cr.image_url || "", headline: ld.name || cr.title || "",
            message: ld.message || cr.body || "", link: ld.link || "",
          };
        }),
      });
      return;
    }

    if (action === "assets") {
      const list = require("./ad_assets.json").map((a) => ({
        key: a.key,
        headline: a.headline,
        primary: a.primary,
        link: "https://calendly.com/clientsuccess-agiele/30min",
        image: "data:image/png;base64," + a.image,
      }));
      res.status(200).json({
        ok: true,
        pageName: conn && conn.page_name ? conn.page_name : "Agiele Finance",
        assets: list,
      });
      return;
    }

    if (action === "disconnect") {
      await svc("/rest/v1/meta_ads_connections?workspace_id=eq." + encodeURIComponent(workspaceId), "DELETE");
      log(true, { step: "disconnect" });
      res.status(200).json({ ok: true });
      return;
    }

    res.status(400).json({ ok: false, error: "Unknown action." });
  } catch (e) {
    const msg = String((e && e.message) || e);
    await svc("/rest/v1/meta_ads_connections?workspace_id=eq." + encodeURIComponent(workspaceId), "PATCH", { last_error: msg.slice(0, 300) });
    log(false, { error: msg });
    res.status(502).json({ ok: false, error: msg });
  }
};
