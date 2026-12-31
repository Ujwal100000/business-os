/* One click unsubscribe for the email sequences.

   Every marketing email carries its own signed link: /api/unsubscribe?w=..&e=..&s=..
   The e parameter is the recipient's own address, base64url encoded, and s is
   an HMAC of workspace and address made with the server key, so a link cannot
   be forged and cannot be reused for another person. A GET opens the page and
   records the request; a POST (the List-Unsubscribe-Post one click) does the
   same and answers 200. */

const crypto = require("crypto");

const SB = "https://dprjqnonrnecrocbklcw.supabase.co";
const ORIGIN = process.env.BOS_ORIGIN || "https://runbusinessos.vercel.app";

function signEmail(ws, email) {
  const key = process.env.SUPABASE_SERVICE_KEY || "";
  return crypto.createHmac("sha256", key).update(String(ws) + "|" + String(email).toLowerCase()).digest("hex").slice(0, 32);
}

async function srv(path, method, body, extra) {
  const srvc = process.env.SUPABASE_SERVICE_KEY;
  const r = await fetch(SB + path, {
    method: method || "GET",
    headers: Object.assign({ apikey: srvc, Authorization: "Bearer " + srvc, "content-type": "application/json" }, extra || {}),
    body: body === undefined || body === null ? undefined : JSON.stringify(body),
  });
  const text = await r.text();
  let data = null;
  try { data = text ? JSON.parse(text) : null; } catch (e) { data = null; }
  return { ok: r.ok, status: r.status, data: data, text: text };
}

const page = (title, line) => `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>${title}</title></head>
<body style="margin:0;background:#F1F5FB;font-family:Arial,Helvetica,sans-serif;">
  <div style="max-width:520px;margin:64px auto;background:#FFFFFF;border:1px solid #E2E8F0;border-radius:8px;padding:32px 30px;">
    <div style="font-size:11px;font-weight:bold;letter-spacing:1.6px;color:#E0A44A;padding-bottom:10px;">AGIELE FINANCE</div>
    <h1 style="margin:0 0 12px;font-size:22px;color:#16294A;font-weight:normal;">${title}</h1>
    <p style="margin:0;font-size:15px;line-height:1.55;color:#334155;">${line}</p>
  </div>
</body></html>`;

module.exports = async function handler(req, res) {
  if (req.method !== "GET" && req.method !== "POST") { res.status(405).json({ ok: false, error: "method" }); return; }

  const q = req.query || {};
  let body = req.body;
  if (typeof body === "string") { try { body = JSON.parse(body); } catch (e) { body = {}; } }
  body = body || {};
  const ws = String(q.w || body.w || "").trim();
  const enc = String(q.e || body.e || "").trim();
  const sig = String(q.s || body.s || "").trim();

  let email = "";
  try { email = Buffer.from(enc, "base64url").toString("utf8").trim().toLowerCase(); } catch (e) { email = ""; }

  const okShape = ws && email && /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email) && /^[0-9a-f]{32}$/.test(sig);
  const good = okShape && sig === signEmail(ws, email);

  if (!good) {
    res.setHeader("content-type", "text/html; charset=utf-8");
    res.status(400).send(page("That link did not work", "The unsubscribe link is incomplete or has been changed. Forward this message to clientsuccess@agiele.com and we will take you off the list by hand."));
    return;
  }

  try {
    await srv("/rest/v1/email_suppressions?on_conflict=workspace_id,email", "POST", { workspace_id: ws, email: email, reason: "unsubscribe" }, { Prefer: "resolution=merge-duplicates,return=minimal" });
    await srv("/rest/v1/sequence_enrollments?workspace_id=eq." + encodeURIComponent(ws) + "&email=eq." + encodeURIComponent(email) + "&status=eq.active", "PATCH", { status: "unsubscribed", stopped_reason: "unsubscribe", next_send_on: null, updated_at: new Date().toISOString() });
  } catch (e) {
    res.setHeader("content-type", "text/html; charset=utf-8");
    res.status(500).send(page("Something went wrong", "We could not record that just now. Reply to the email and we will take you off the list by hand."));
    return;
  }

  console.log(JSON.stringify({ at: new Date().toISOString(), evt: "unsubscribe", ws: ws, ok: true }));
  res.setHeader("content-type", "text/html; charset=utf-8");
  res.status(200).send(page("You are unsubscribed", "You will not receive any more marketing email from Agiele Finance. If this was a mistake, write to clientsuccess@agiele.com and we will put you back on the list."));
};
