/* Sends the Business OS onboarding invite from clientsuccess@agiele.com.

   The browser posts the invite details together with the signed in person's
   Supabase access token. This handler checks the token, checks the caller is an
   owner or admin of that workspace, checks the invited address is already on
   the team list, then sends with Resend. No mail key ever reaches the browser,
   and the endpoint can only mail a person an admin has added. */

const SB = "https://dprjqnonrnecrocbklcw.supabase.co";
const ANON = "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImRwcmpxbm9ucm5lY3JvY2JrbGN3Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTYxNDQxNzUsImV4cCI6MjExMTcyMDE3NX0.pTDp2DQlx5sQ9z__TC9l2RtAIAXyx4dQ_WrpMulQPcM";
const FROM = "Agiele Finance <clientsuccess@agiele.com>";

const clean = (v) => String(v == null ? "" : v).replace(/[\r\n]+/g, " ").trim();
const esc = (v) => String(v == null ? "" : v).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

function inviteText(o) {
  const lines = ["Hi " + (o.name || "there") + ",", "", "You are invited to the " + o.workspace + " workspace on Business OS."];
  if (o.access) lines.push("", o.access);
  lines.push("", "To get in:", "1. Open " + o.link + "/login#signup", "2. Create an account with this same address, " + o.to + ", and pick a password", "3. Open Onboarding in the app for the steps to complete", "", "Welcome aboard.", "Agiele Finance", "https://finance.agiele.com");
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
        <p style="margin:18px 0 10px;${F}font-size:12px;font-weight:bold;letter-spacing:1.2px;color:#8A5A12;">TO GET IN</p>
        <table cellpadding="0" cellspacing="0" border="0" role="presentation" style="border-collapse:collapse;">
          ${step(1, `Open <a href="${esc(o.link)}/login#signup" style="color:#16294A;font-weight:bold;">${esc(o.link)}/login#signup</a>`)}
          ${step(2, `Create an account with this same address, <strong style="color:#16294A;">${esc(o.to)}</strong>, and pick a password`)}
          ${step(3, "Open Onboarding in the app for the steps to complete")}
        </table>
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
  let origin = clean(body.origin || "https://runbusinessos.vercel.app").replace(/\/+$/, "");
  if (!/^https:\/\/[a-z0-9.-]+$/i.test(origin)) origin = "https://runbusinessos.vercel.app";

  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(to)) { res.status(400).json({ ok: false, error: "That does not look like an email address." }); return; }
  if (!token || !workspaceId) { res.status(401).json({ ok: false, error: "Sign in again and retry." }); return; }

  const key = process.env.RESEND_API_KEY;
  if (!key) { res.status(500).json({ ok: false, error: "Mail is not configured on the server." }); return; }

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

  /* 4. workspace name for the wording */
  const wr = await sb("/rest/v1/workspaces?select=name&id=eq." + encodeURIComponent(workspaceId));
  const ws = await wr.json().catch(() => null);
  const workspace = (Array.isArray(ws) && ws[0] && clean(ws[0].name)) || "Agiele";

  const o = { to: to, name: name || clean((tm[0] || {}).name), workspace: workspace, access: access, link: origin };

  /* 5. send */
  const rr = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: { Authorization: "Bearer " + key, "content-type": "application/json" },
    body: JSON.stringify({
      from: FROM,
      to: [to],
      reply_to: "clientsuccess@agiele.com",
      subject: "You are invited to the " + workspace + " workspace on Business OS",
      text: inviteText(o),
      html: inviteHtml(o),
    }),
  });
  const rj = await rr.json().catch(() => ({}));
  if (!rr.ok) { res.status(502).json({ ok: false, error: rj.message || ("Mail service said " + rr.status) }); return; }
  res.status(200).json({ ok: true, id: rj.id || null, to: to });
};

module.exports.inviteText = inviteText;
module.exports.inviteHtml = inviteHtml;
