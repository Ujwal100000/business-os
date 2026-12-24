/* Sends the Business OS onboarding invite from clientsuccess@agiele.com.

   The browser posts the invite details together with the signed in person's
   Supabase access token. This handler checks the token, checks the caller is an
   owner or admin of that workspace, checks the invited address is already on
   the team list, makes a one time link so the person picks their own password,
   then sends with Resend. No mail key ever reaches the browser, and the
   endpoint can only mail a person an admin has added. */

const SB = "https://dprjqnonrnecrocbklcw.supabase.co";
const ANON = "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImRwcmpxbm9ucm5lY3JvY2JrbGN3Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTYxNDQxNzUsImV4cCI6MjExMTcyMDE3NX0.pTDp2DQlx5sQ9z__TC9l2RtAIAXyx4dQ_WrpMulQPcM";
const FROM = "Agiele Finance <clientsuccess@agiele.com>";

const clean = (v) => String(v == null ? "" : v).replace(/[\r\n]+/g, " ").trim();
const esc = (v) => String(v == null ? "" : v).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

const TEMP_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789";

/* A temporary password the admin can read out loud: 5 and 5 characters with a
   dash, no letters or digits that look alike. The person must replace it the
   first time they sign in. */
function tempPassword() {
  const bytes = require("crypto").randomBytes(10);
  let out = "";
  for (let i = 0; i < 10; i++) {
    out += TEMP_ALPHABET[bytes[i] % TEMP_ALPHABET.length];
    if (i === 4) out += "-";
  }
  return out;
}

function inviteTextTemp(o) {
  const lines = ["Hi " + (o.name || "there") + ",", "", "You are invited to the " + o.workspace + " workspace on Business OS.", ""];
  if (o.access) lines.push(o.access, "");
  lines.push("Your sign in details:", "  Email: " + o.to, "  Temporary password: " + o.temp, "");
  lines.push("To get in:");
  lines.push("1. Open " + o.link + "/login and sign in with the email and temporary password above");
  lines.push("2. Straight away the app asks you to create your own password. Pick one of 8 characters or more");
  lines.push("3. Open Onboarding in the app for the steps to complete");
  lines.push("", "The temporary password stops working once you choose your own.", "", "Welcome aboard.", "Agiele Finance", "https://finance.agiele.com");
  return lines.join("\n");
}

function inviteHtmlTemp(o) {
  const F = "font-family:Arial,Helvetica,sans-serif;";
  const step = (n, text) => `<tr><td valign="top" width="26" style="width:26px;padding:0 0 10px;"><table cellpadding="0" cellspacing="0" border="0" role="presentation" style="border-collapse:collapse;"><tr><td width="22" height="22" align="center" valign="middle" style="width:22px;height:22px;border-radius:11px;background:#16294A;color:#FFFFFF;${F}font-size:12px;font-weight:bold;">${n}</td></tr></table></td><td valign="top" style="padding:0 0 10px;${F}font-size:14px;line-height:1.5;color:#334155;">${text}</td></tr>`;
  return `<table cellpadding="0" cellspacing="0" border="0" role="presentation" width="100%" style="border-collapse:collapse;background:#F1F5FB;padding:24px 12px;">
  <tr><td align="center">
    <table cellpadding="0" cellspacing="0" border="0" role="presentation" width="560" style="border-collapse:collapse;width:560px;max-width:560px;background:#FFFFFF;">
      <tr><td style="padding:22px 28px;background:#16294A;">
        <div style="${F}font-size:16px;font-weight:bold;letter-spacing:1.2px;color:#FFFFFF;">BUSINESS OS</div>
        <div style="${F}font-size:10px;font-weight:bold;letter-spacing:1.8px;color:#E0A44A;padding-top:5px;">AGIELE FINANCE</div>
      </td></tr>
      <tr><td style="padding:26px 28px 6px;">
        <p style="margin:0 0 14px;${F}font-size:15px;line-height:1.55;color:#16294A;">Hi ${esc(o.name || "there")},</p>
        <p style="margin:0 0 14px;${F}font-size:15px;line-height:1.55;color:#334155;">You are invited to the <strong style="color:#16294A;">${esc(o.workspace)}</strong> workspace on Business OS.</p>
        ${o.access ? `<p style="margin:0 0 14px;${F}font-size:14px;line-height:1.55;color:#334155;">${esc(o.access)}</p>` : ""}
        <table cellpadding="0" cellspacing="0" border="0" role="presentation" width="100%" style="border-collapse:collapse;margin:6px 0 18px;">
          <tr><td style="padding:16px 18px;background:#F1F5FB;border-left:4px solid #E0A44A;border-radius:6px;">
            <div style="${F}font-size:11px;font-weight:bold;letter-spacing:1.4px;color:#8A5A12;padding-bottom:8px;">YOUR SIGN IN DETAILS</div>
            <div style="${F}font-size:14px;color:#334155;padding-bottom:4px;">Email: <strong style="color:#16294A;">${esc(o.to)}</strong></div>
            <div style="${F}font-size:14px;color:#334155;">Temporary password: <strong style="color:#16294A;font-family:Consolas,Menlo,monospace;letter-spacing:0.6px;">${esc(o.temp)}</strong></div>
          </td></tr>
        </table>
        <table cellpadding="0" cellspacing="0" border="0" role="presentation" style="border-collapse:collapse;margin:4px 0 2px;"><tr><td align="center" bgcolor="#16294A" style="border-radius:6px;"><a href="${esc(o.link)}/login" style="display:inline-block;padding:14px 28px;${F}font-size:15px;font-weight:bold;color:#FFFFFF;text-decoration:none;border-radius:6px;">Sign in to Business OS</a></td></tr></table>
        <p style="margin:18px 0 10px;${F}font-size:12px;font-weight:bold;letter-spacing:1.2px;color:#8A5A12;">TO GET IN</p>
        <table cellpadding="0" cellspacing="0" border="0" role="presentation" style="border-collapse:collapse;">
          ${step(1, `Open <a href="${esc(o.link)}/login" style="color:#16294A;font-weight:bold;">${esc(o.link)}/login</a> and sign in with the email and temporary password above`)}
          ${step(2, "Straight away the app asks you to <strong style=\"color:#16294A;\">create your own password</strong>. Pick one of 8 characters or more")}
          ${step(3, "Open Onboarding in the app for the steps to complete")}
        </table>
        <p style="margin:12px 0 0;${F}font-size:12px;line-height:1.5;color:#64748B;">The temporary password stops working once you choose your own. If you did not expect this email, tell your manager.</p>
        <p style="margin:16px 0 0;${F}font-size:15px;line-height:1.55;color:#16294A;">Welcome aboard.</p>
      </td></tr>
      <tr><td style="padding:18px 28px 24px;">
        <table cellpadding="0" cellspacing="0" border="0" role="presentation" width="100%" style="border-collapse:collapse;"><tr>
          <td style="border-top:1px solid #E2E8F0;padding-top:12px;${F}font-size:13px;font-weight:bold;color:#16294A;">Agiele Finance</td>
          <td align="right" style="border-top:1px solid #E2E8F0;padding-top:12px;${F}font-size:13px;"><a href="https://finance.agiele.com" style="color:#8A5A12;text-decoration:none;">finance.agiele.com</a></td>
        </tr></table>
      </td></tr>
    </table>
  </td></tr>
</table>`;
}

function inviteText(o) {
  const lines = ["Hi " + (o.name || "there") + ",", "", "You are invited to the " + o.workspace + " workspace on Business OS."];
  if (o.access) lines.push("", o.access);
  lines.push("", "To get in:");
  if (o.url) {
    lines.push("1. Open this link and choose your password", "   " + o.url, "2. Pick a password of at least 8 characters. You land in Business OS straight away", "3. Open Onboarding in the app for the steps to complete");
    lines.push("", "The link is yours alone and works for the next 24 hours. If it has expired, press Forgot password? on the sign in page.");
  } else {
    lines.push("1. Open " + o.link + "/login and press Forgot password?", "2. Open the email that arrives and pick a password", "3. Open Onboarding in the app for the steps to complete");
  }
  lines.push("", "Welcome aboard.", "Agiele Finance", "https://finance.agiele.com");
  return lines.join("\n");
}

function inviteHtml(o) {
  const F = "font-family:Arial,Helvetica,sans-serif;";
  const step = (n, text) => `<tr><td valign="top" width="26" style="width:26px;padding:0 0 10px;"><table cellpadding="0" cellspacing="0" border="0" role="presentation" style="border-collapse:collapse;"><tr><td width="22" height="22" align="center" valign="middle" style="width:22px;height:22px;border-radius:11px;background:#16294A;color:#FFFFFF;${F}font-size:12px;font-weight:bold;">${n}</td></tr></table></td><td valign="top" style="padding:0 0 10px;${F}font-size:14px;line-height:1.5;color:#334155;">${text}</td></tr>`;
  return `<table cellpadding="0" cellspacing="0" border="0" role="presentation" width="100%" style="border-collapse:collapse;background:#F1F5FB;padding:24px 12px;">
  <tr><td align="center">
    <table cellpadding="0" cellspacing="0" border="0" role="presentation" width="560" style="border-collapse:collapse;width:560px;max-width:560px;background:#FFFFFF;">
      <tr><td style="padding:22px 28px;background:#16294A;">
        <div style="${F}font-size:16px;font-weight:bold;letter-spacing:1.2px;color:#FFFFFF;">BUSINESS OS</div>
        <div style="${F}font-size:10px;font-weight:bold;letter-spacing:1.8px;color:#E0A44A;padding-top:5px;">AGIELE FINANCE</div>
      </td></tr>
      <tr><td style="padding:26px 28px 6px;">
        <p style="margin:0 0 14px;${F}font-size:15px;line-height:1.55;color:#16294A;">Hi ${esc(o.name || "there")},</p>
        <p style="margin:0 0 14px;${F}font-size:15px;line-height:1.55;color:#334155;">You are invited to the <strong style="color:#16294A;">${esc(o.workspace)}</strong> workspace on Business OS.</p>
        ${o.access ? `<p style="margin:0 0 14px;${F}font-size:14px;line-height:1.55;color:#334155;">${esc(o.access)}</p>` : ""}
        ${o.url ? `<table cellpadding="0" cellspacing="0" border="0" role="presentation" style="border-collapse:collapse;margin:4px 0 2px;"><tr><td align="center" bgcolor="#16294A" style="border-radius:6px;"><a href="${esc(o.url)}" style="display:inline-block;padding:14px 28px;${F}font-size:15px;font-weight:bold;color:#FFFFFF;text-decoration:none;border-radius:6px;">Choose your password</a></td></tr></table>` : ""}
        <p style="margin:18px 0 10px;${F}font-size:12px;font-weight:bold;letter-spacing:1.2px;color:#8A5A12;">TO GET IN</p>
        <table cellpadding="0" cellspacing="0" border="0" role="presentation" style="border-collapse:collapse;">
          ${o.url
            ? step(1, "Press <strong style=\"color:#16294A;\">Choose your password</strong> above")
            : step(1, `Open <a href="${esc(o.link)}/login" style="color:#16294A;font-weight:bold;">${esc(o.link)}/login</a> and press Forgot password?`)}
          ${o.url
            ? step(2, "Pick a password of 8 characters or more. You land in Business OS straight away with your own email address")
            : step(2, "Open the email that arrives, pick a password, and you land in Business OS")}
          ${step(3, "Open Onboarding in the app for the steps to complete")}
        </table>
        ${o.url ? `<p style="margin:12px 0 0;${F}font-size:12px;line-height:1.5;color:#64748B;">The link is yours alone and works for the next 24 hours. If it has expired, press Forgot password? on the sign in page.</p>` : ""}
        <p style="margin:16px 0 0;${F}font-size:15px;line-height:1.55;color:#16294A;">Welcome aboard.</p>
      </td></tr>
      <tr><td style="padding:18px 28px 24px;">
        <table cellpadding="0" cellspacing="0" border="0" role="presentation" width="100%" style="border-collapse:collapse;"><tr>
          <td style="border-top:1px solid #E2E8F0;padding-top:12px;${F}font-size:13px;font-weight:bold;color:#16294A;">Agiele Finance</td>
          <td align="right" style="border-top:1px solid #E2E8F0;padding-top:12px;${F}font-size:13px;"><a href="https://finance.agiele.com" style="color:#8A5A12;text-decoration:none;">finance.agiele.com</a></td>
        </tr></table>
      </td></tr>
    </table>
  </td></tr>
</table>`;
}

module.exports = async function handler(req, res) {
  res.setHeader("Access-Control-Allow-Origin", "*");
  res.setHeader("Access-Control-Allow-Headers", "content-type");
  res.setHeader("Access-Control-Allow-Methods", "POST, OPTIONS");
  if (req.method === "OPTIONS") { res.status(204).end(); return; }
  if (req.method !== "POST") { res.status(405).json({ ok: false, error: "method" }); return; }

  let body = req.body;
  if (typeof body === "string") { try { body = JSON.parse(body); } catch (e) { body = {}; } }
  body = body || {};

  const to = clean(body.to).toLowerCase();
  const name = clean(body.name).slice(0, 80);
  const access = clean(body.access).slice(0, 300);
  const workspaceId = clean(body.workspaceId);
  const token = clean(body.token);
  /* temp is the default: a temporary password in the email, replaced on first sign in.
     link keeps the old one time link for anyone who needs it. */
  const mode = clean(body.mode).toLowerCase() === "link" ? "link" : "temp";
  let origin = clean(body.origin || "https://runbusinessos.vercel.app").replace(/\/+$/, "");
  if (!/^https:\/\/[a-z0-9.-]+$/i.test(origin)) origin = "https://runbusinessos.vercel.app";

  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(to)) { res.status(400).json({ ok: false, error: "That does not look like an email address." }); return; }
  if (!token || !workspaceId) { res.status(401).json({ ok: false, error: "Sign in again and retry." }); return; }

  const key = process.env.RESEND_API_KEY;
  if (!key) { res.status(500).json({ ok: false, error: "Mail is not configured on the server." }); return; }
  const srvc = process.env.SUPABASE_SERVICE_KEY;
  if (!srvc) { res.status(500).json({ ok: false, error: "Invites are not configured on the server." }); return; }

  const sb = (path) => fetch(SB + path, { headers: { apikey: ANON, Authorization: "Bearer " + token } });

  /* 1. who is calling */
  const ur = await sb("/auth/v1/user");
  if (!ur.ok) { res.status(401).json({ ok: false, error: "Sign in again and retry." }); return; }
  const user = await ur.json().catch(() => null);
  if (!user || !user.id) { res.status(401).json({ ok: false, error: "Sign in again and retry." }); return; }

  /* 2. owner or admin of this workspace */
  const mr = await sb("/rest/v1/memberships?select=role&workspace_id=eq." + encodeURIComponent(workspaceId) + "&user_id=eq." + encodeURIComponent(user.id));
  const mem = await mr.json().catch(() => null);
  const role = Array.isArray(mem) && mem.length ? mem[0].role : "";
  if (role !== "owner" && role !== "admin") { res.status(403).json({ ok: false, error: "Only an owner or admin can send the invite." }); return; }

  /* 3. the invited address is already on this workspace's team list */
  const tr = await sb("/rest/v1/team_members?select=email,name&workspace_id=eq." + encodeURIComponent(workspaceId) + "&email=eq." + encodeURIComponent(to));
  const tm = await tr.json().catch(() => null);
  if (!Array.isArray(tm) || !tm.length) { res.status(403).json({ ok: false, error: "Add the person to the team first." }); return; }

  /* 4. the invite always speaks for the Agiele workspace, whatever the row is
     called (team call, 2026-12-19: the workspace row reads "Plan 99"). */
  const workspace = "Agiele";
  const o = { to: to, name: name || clean((tm[0] || {}).name), workspace: workspace, access: access, link: origin, url: "", temp: "" };

  const admin = (path, method, payload) => fetch(SB + path, {
    method: method || "GET",
    headers: { apikey: srvc, Authorization: "Bearer " + srvc, "content-type": "application/json" },
    body: payload ? JSON.stringify(payload) : undefined,
  });

  let text = "";
  let html = "";
  let url = "";
  let temp = "";
  let err = "";

  if (mode === "link") {
    /* one time link so the person chooses their own password */
    try { await admin("/auth/v1/admin/users", "POST", { email: to, email_confirm: true }); } catch (e) { /* already there is fine */ }
    const lr = await admin("/auth/v1/admin/generate_link", "POST", { type: "recovery", email: to, redirect_to: origin + "/reset.html" });
    const lj = await lr.json().catch(() => ({}));
    url = (lj.properties && lj.properties.action_link) || lj.action_link || "";
    if (!lr.ok || !url) err = clean(lj.msg || lj.message || lj.error_description) || ("Could not make the password link (" + lr.status + ")");
    o.url = url;
    text = inviteText(o);
    html = inviteHtml(o);
  } else {
    /* temporary password: created here on the server, mailed to the person, and
       replaced the first time they sign in (the app forces that change). */
    temp = tempPassword();
    o.temp = temp;
    let found = null;
    try {
      for (let page = 1; page <= 10; page++) {
        const lr = await admin("/auth/v1/admin/users?page=" + page + "&per_page=200");
        if (!lr.ok) break;
        const lj = await lr.json().catch(() => ({}));
        const list = Array.isArray(lj) ? lj : (lj.users || []);
        found = list.find((u) => String(u.email || "").toLowerCase() === to) || null;
        if (found || list.length < 200) break;
      }
    } catch (e) { found = null; }

    if (found) {
      const meta = Object.assign({}, found.user_metadata || {}, { must_change_password: true });
      const cr = await admin("/auth/v1/admin/users/" + encodeURIComponent(found.id), "PUT", { password: temp, email_confirm: true, user_metadata: meta });
      if (!cr.ok) {
        const cj = await cr.json().catch(() => ({}));
        err = clean(cj.msg || cj.message || cj.error_description) || ("Could not set the temporary password (" + cr.status + ")");
      }
    } else {
      const cr = await admin("/auth/v1/admin/users", "POST", { email: to, email_confirm: true, password: temp, user_metadata: { must_change_password: true } });
      if (!cr.ok) {
        const cj = await cr.json().catch(() => ({}));
        err = clean(cj.msg || cj.message || cj.error_description) || ("Could not create the account (" + cr.status + ")");
      }
    }
    text = inviteTextTemp(o);
    html = inviteHtmlTemp(o);
  }

  if (err) {
    console.log(JSON.stringify({ at: new Date().toISOString(), evt: "team_invite", mode: mode, to: to, workspace_id: workspaceId, by: user.email || user.id, ok: false, error: err }));
    res.status(502).json({ ok: false, error: err });
    return;
  }

  /* 5. send */
  const subject = mode === "temp"
    ? "Your Business OS access, temporary password inside"
    : "You are invited to the " + workspace + " workspace on Business OS";
  const rr = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: { Authorization: "Bearer " + key, "content-type": "application/json" },
    body: JSON.stringify({
      from: FROM,
      to: [to],
      reply_to: "clientsuccess@agiele.com",
      subject: subject,
      text: text,
      html: html,
    }),
  });
  const rj = await rr.json().catch(() => ({}));

  /* 6. keep a stamp on the row so the team page can show when it last went out */
  if (rr.ok) {
    try {
      const cur = await admin("/rest/v1/team_members?select=id,invite_sent_count&workspace_id=eq." + encodeURIComponent(workspaceId) + "&email=eq." + encodeURIComponent(to));
      const rows = await cur.json().catch(() => []);
      if (Array.isArray(rows) && rows.length) {
        await admin("/rest/v1/team_members?id=eq." + encodeURIComponent(rows[0].id), "PATCH", {
          invite_sent_at: new Date().toISOString(),
          invite_sent_count: (Number(rows[0].invite_sent_count) || 0) + 1,
        });
      }
    } catch (e) { /* the mail already went, a stamp miss is not worth failing on */ }
  }

  console.log(JSON.stringify({
    at: new Date().toISOString(), evt: "team_invite", mode: mode, to: to, workspace_id: workspaceId,
    by: user.email || user.id, ok: rr.ok, resend_id: rj.id || null, error: rr.ok ? null : (rj.message || ("Mail service said " + rr.status)),
  }));

  if (!rr.ok) { res.status(502).json({ ok: false, error: rj.message || ("Mail service said " + rr.status), temp: temp, link: url }); return; }

  res.status(200).json({ ok: true, id: rj.id || null, to: to, mode: mode, temp: temp, link: url });
};

module.exports.inviteText = inviteText;
module.exports.inviteHtml = inviteHtml;
module.exports.inviteTextTemp = inviteTextTemp;
module.exports.inviteHtmlTemp = inviteHtmlTemp;
module.exports.tempPassword = tempPassword;
