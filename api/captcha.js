/* reCAPTCHA check for the Agiele forms.
   The browser sends the token from grecaptcha.execute plus the action name.
   We only answer ok when Google confirms the token with a good enough score.
   No secret ever reaches the browser. */
module.exports = async function handler(req, res) {
  res.setHeader("Access-Control-Allow-Origin", "*");
  res.setHeader("Access-Control-Allow-Headers", "content-type");
  res.setHeader("Access-Control-Allow-Methods", "POST, OPTIONS");
  if (req.method === "OPTIONS") { res.status(204).end(); return; }
  if (req.method !== "POST") { res.status(405).json({ ok: false, error: "method" }); return; }

  let body = req.body;
  if (typeof body === "string") { try { body = JSON.parse(body); } catch (e) { body = {}; } }
  body = body || {};
  const token = body.token;
  const action = body.action || "submit";
  const min = Number(body.min || process.env.RECAPTCHA_MIN_SCORE || 0.5);

  if (!token || typeof token !== "string") { res.status(400).json({ ok: false, error: "missing token" }); return; }
  const secret = process.env.RECAPTCHA_SECRET;
  if (!secret) { res.status(500).json({ ok: false, error: "not configured" }); return; }

  const params = new URLSearchParams({ secret: secret, response: token });
  const r = await fetch("https://www.google.com/recaptcha/api/siteverify", { method: "POST", body: params });
  const j = await r.json();
  const score = Number(j.score || 0);
  const pass = !!j.success && score >= min && (!j.action || j.action === action);
  res.status(200).json({
    ok: pass,
    score: score,
    action: j.action || null,
    host: j.hostname || null,
    errors: j["error-codes"] || []
  });
};
