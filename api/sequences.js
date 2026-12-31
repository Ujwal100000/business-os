/* Email sequences for Business OS.

   A sequence is a few emails written once: the standing copy stays fixed and
   the sections marked "AI written" are filled in for each business from the
   lead record. Ticked leads are enrolled by the browser, then this handler
   sends whatever is due, one step per lead at a time, on business days only
   (weekends and public holidays are skipped).

   The browser posts the signed in person's Supabase access token. This handler
   checks the token, checks the caller is an owner or admin of the workspace,
   then works with the service key. No mail key and no model key ever reach
   the browser.

   Vercel cron calls GET once a day, with the CRON_SECRET or the Vercel cron
   header, and that call sends every due step across all workspaces. */

const crypto = require("crypto");

const SB = "https://dprjqnonrnecrocbklcw.supabase.co";
const ANON = "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImRwcmpxbm9ucm5lY3JvY2JrbGN3Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTYxNDQxNzUsImV4cCI6MjExMTcyMDE3NX0.pTDp2DQlx5sQ9z__TC9l2RtAIAXyx4dQ_WrpMulQPcM";
const TZ = "America/Edmonton";
const ORIGIN = process.env.BOS_ORIGIN || "https://runbusinessos.vercel.app";

const clean = (v) => String(v == null ? "" : v).replace(/[\r\n]+/g, " ").trim();
const esc = (v) => String(v == null ? "" : v).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

/* ---------------- dates ---------------- */

function localDate(d) {
  const f = new Intl.DateTimeFormat("en-CA", { timeZone: TZ, year: "numeric", month: "2-digit", day: "2-digit" });
  return f.format(d || new Date());
}
const dayNum = (s) => Date.parse(s + "T12:00:00Z");
const dayStr = (ms) => new Date(ms).toISOString().slice(0, 10);
function isBiz(s, hol) {
  const dow = new Date(dayNum(s)).getUTCDay();
  return dow !== 0 && dow !== 6 && !(hol && hol.has(s));
}
function nextBiz(s, hol) {
  let t = dayNum(s);
  for (let i = 0; i < 40; i++) {
    const d = dayStr(t);
    if (isBiz(d, hol)) return d;
    t += 86400000;
  }
  return dayStr(t);
}
function addBiz(s, n, hol) {
  let d = s;
  let c = 0;
  let guard = 0;
  while (c < n && guard < 400) {
    d = dayStr(dayNum(d) + 86400000);
    if (isBiz(d, hol)) c++;
    guard++;
  }
  return d;
}

/* ---------------- supabase helpers ---------------- */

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

let HOL_CACHE = null;
async function loadHolidays() {
  if (HOL_CACHE) return HOL_CACHE;
  const r = await srv("/rest/v1/email_holidays?select=day");
  const set = new Set((Array.isArray(r.data) ? r.data : []).map((x) => String(x.day)));
  HOL_CACHE = set;
  return set;
}

/* ---------------- unsubscribe link ---------------- */

function signEmail(ws, email) {
  const key = process.env.SUPABASE_SERVICE_KEY || "";
  return crypto.createHmac("sha256", key).update(String(ws) + "|" + String(email).toLowerCase()).digest("hex").slice(0, 32);
}
function unsubUrl(ws, email) {
  const e = Buffer.from(String(email).toLowerCase(), "utf8").toString("base64url");
  return ORIGIN + "/api/unsubscribe?w=" + encodeURIComponent(ws) + "&e=" + e + "&s=" + signEmail(ws, email);
}

/* ---------------- names and placeholders ---------------- */

const JUNK_FIRST = /^(ceo|cfo|coo|cto|cmo|owner|founder|co-founder|president|vice|vp|manager|director|head|sales|contact|info|team|office|admin|accounts?|billing|support|hello|the|mr|mrs|ms|dr|sir|madam|and|of)$/i;

function firstName(v) {
  const t = clean(v).split(/\s+/)[0] || "";
  if (t.length < 2 || t.length > 24) return "";
  if (JUNK_FIRST.test(t)) return "";
  if (!/^[A-Za-z][A-Za-z'.-]+$/.test(t)) return "";
  return t;
}

function leadCtx(lead, seq) {
  const first = firstName(lead && lead.contact_name);
  const company = clean((lead && lead.name) || (lead && lead.company) || "your business");
  const site = clean((lead && lead.website) || "");
  const domain = clean((lead && lead.company && /\./.test(lead.company)) ? lead.company : "");
  return {
    first_name: first,
    company: company,
    title: clean((lead && lead.title) || ""),
    vertical: clean((lead && lead.vertical) || ""),
    website: site || domain,
    cta: clean(seq.cta_url || ""),
    my_name: clean(seq.from_name || "Steven"),
    sender_company: clean(seq.sender_company || "Agiele Finance"),
    sender_title: clean(seq.sender_title || ""),
    sender_site: clean(seq.sender_site || ""),
    sender_email: clean(seq.from_email || ""),
    sender_phone: clean(seq.sender_phone || ""),
    sender_address: clean(seq.sender_address || ""),
    sig_card: seq.sig_card || null,
  };
}

function fill(t, ctx) {
  return String(t == null ? "" : t).replace(/\{\{\s*([a-z_]+)\s*\}\}/gi, (m, k) => {
    const v = ctx[String(k).toLowerCase()];
    return v == null ? "" : String(v);
  });
}

/* ---------------- the AI writer ---------------- */

function parseJsonLoose(raw) {
  let t = String(raw || "").trim();
  t = t.replace(/^```(?:json)?/i, "").replace(/```$/, "").trim();
  const a = t.indexOf("{");
  const b = t.lastIndexOf("}");
  if (a >= 0 && b > a) t = t.slice(a, b + 1);
  try { return JSON.parse(t); } catch (e) { return null; }
}

/* ---------------- AI writing ----------------

   One writer, two free back ends. Gemini (Google AI Studio free tier) is used
   when GEMINI_API_KEY is set, Groq when GROQ_API_KEY is set. No paid provider.
   The prompt and the JSON reply contract are the same for both. */

function aiProvider() {
  if (process.env.GEMINI_API_KEY) return "gemini";
  if (process.env.GROQ_API_KEY) return "groq";
  return "";
}

async function geminiCall(key, model, body) {
  const url = "https://generativelanguage.googleapis.com/v1beta/models/" + encodeURIComponent(model) + ":generateContent";
  const r = await fetch(url, { method: "POST", headers: { "content-type": "application/json", "x-goog-api-key": key }, body: JSON.stringify(body) });
  const j = await r.json().catch(() => ({}));
  return { ok: r.ok, status: r.status, j: j };
}

async function geminiGenerate(key, model, rules, userText) {
  const gen = { temperature: 0.7, maxOutputTokens: 2048, responseMimeType: "application/json" };
  if (/2\.5|gemini-3/i.test(model)) gen.thinkingConfig = { thinkingBudget: 0 };
  const body = {
    systemInstruction: { parts: [{ text: rules }] },
    contents: [{ role: "user", parts: [{ text: userText }] }],
    generationConfig: gen,
  };
  let res = await geminiCall(key, model, body);
  if (!res.ok && res.status === 400 && gen.thinkingConfig) {
    /* some models do not take a thinking budget */
    delete gen.thinkingConfig;
    res = await geminiCall(key, model, body);
  }
  if (!res.ok) {
    const j = res.j || {};
    const msg = clean((j.error && j.error.message) || j.message || "") || ("The AI service said " + res.status);
    const err = new Error(msg);
    err.status = res.status;
    throw err;
  }
  const cand = res.j && res.j.candidates && res.j.candidates[0];
  const parts = (cand && cand.content && cand.content.parts) || [];
  const txt = parts.filter((x) => x && x.thought !== true).map((x) => x.text || "").join("");
  if (!txt && cand && cand.finishReason) throw new Error("The AI stopped early (" + cand.finishReason + "). Try again in a moment.");
  return txt;
}

async function geminiModels(key) {
  const r = await fetch("https://generativelanguage.googleapis.com/v1beta/models?pageSize=200", { headers: { "x-goog-api-key": key } });
  const j = await r.json().catch(() => ({}));
  const ms = Array.isArray(j.models) ? j.models : [];
  return ms
    .filter((m) => !m.supportedGenerationMethods || m.supportedGenerationMethods.indexOf("generateContent") >= 0)
    .map((m) => String(m.name || "").replace(/^models\//, ""))
    .filter(Boolean);
}

function rankGeminiModels(names) {
  const skip = /tts|vision|embed|image|audio|live|native|thinking|learnlm/i;
  const flash = names.filter((n) => /flash/i.test(n) && !skip.test(n));
  const pool = flash.length ? flash : names.filter((n) => !skip.test(n));
  const score = (n) => {
    const m = String(n).match(/(\d+(?:\.\d+)?)/);
    return (m ? parseFloat(m[1]) : 0) - (/preview|exp/i.test(n) ? 0.5 : 0);
  };
  return pool.slice().sort((a, b) => score(b) - score(a));
}

function geminiGone(e) {
  const msg = String((e && e.message) || "");
  return (e && e.status === 404) || /no longer available|not found|not supported|unsupported|deprecated|unknown model|invalid model|no such model/i.test(msg);
}

function geminiBusy(e) {
  const msg = String((e && e.message) || "");
  return (e && e.status >= 500) || /high demand|overload|temporarily|try again/i.test(msg);
}

function geminiQuota(e) {
  const msg = String((e && e.message) || "");
  return (e && e.status === 429) || /quota|rate.?limit|too many requests|resource.?exhausted|exceeded your current/i.test(msg);
}

function quotaMessage(e) {
  const msg = String((e && e.message) || "");
  const m = msg.match(/retry in ([0-9]+h[0-9]+m)/i) || msg.match(/retry in ([0-9]+m)/i);
  return "The free AI allowance for today is used up. Google reopens it" + (m ? " in " + m[1] : " after the daily reset") + ". Nothing is lost: emails that did not go out are sent on the first run after that.";
}

function sleepMs(ms) {
  return new Promise((r) => setTimeout(r, ms));
}

async function geminiText(key, rules, userText) {
  let names = [];
  try { names = await geminiModels(key); } catch (e) { names = []; }
  const order = [];
  const push = (m) => { if (m && order.indexOf(m) < 0) order.push(String(m)); };
  if (process.env.GEMINI_MODEL) push(process.env.GEMINI_MODEL);
  rankGeminiModels(names).slice(0, 3).forEach(push);
  ["gemini-2.5-flash-lite", "gemini-2.5-flash", "gemini-2.0-flash"].forEach(push);
  let goneErr = null;
  let busyErr = null;
  let quotaErr = null;
  /* Each model has its own free daily allowance, so a model that has run out
     today is skipped and the next one gets the turn. */
  for (const m of order.slice(0, 4)) {
    for (let k = 0; k < 2; k++) {
      try { return await geminiGenerate(key, m, rules, userText); }
      catch (e) {
        if (geminiGone(e)) { goneErr = e; break; }
        if (geminiQuota(e)) { if (!quotaErr) quotaErr = e; break; }
        if (geminiBusy(e)) {
          if (!busyErr) busyErr = e;
          if (k === 0) { await sleepMs(1200); continue; } /* busy spikes are short, give it one more go */
          break;
        }
        throw e; /* bad key and the like: say it as it is */
      }
    }
  }
  if (quotaErr) {
    const qe = new Error(quotaMessage(quotaErr));
    qe.quota = true;
    throw qe;
  }
  throw busyErr || goneErr || new Error("The AI service did not answer.");
}

async function openAiCompat(url, key, model, rules, userText) {
  const r = await fetch(url, {
    method: "POST",
    headers: { Authorization: "Bearer " + key, "content-type": "application/json" },
    body: JSON.stringify({
      model: model,
      temperature: 0.7,
      max_tokens: 700,
      response_format: { type: "json_object" },
      messages: [
        { role: "system", content: rules },
        { role: "user", content: userText },
      ],
    }),
  });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(clean((j.error && j.error.message) || j.message) || ("The AI service said " + r.status));
  return j.choices && j.choices[0] && j.choices[0].message ? String(j.choices[0].message.content || "") : "";
}

async function aiText(rules, userText) {
  const prov = aiProvider();
  const groqCall = () => openAiCompat("https://api.groq.com/openai/v1/chat/completions", process.env.GROQ_API_KEY, process.env.GROQ_MODEL || "llama-3.3-70b-versatile", rules, userText);
  if (prov === "gemini") {
    try { return await geminiText(process.env.GEMINI_API_KEY, rules, userText); }
    catch (e) {
      /* Google's free daily allowance ran out: use Groq if a key is sitting there. */
      if (e && e.quota && process.env.GROQ_API_KEY) return await groqCall();
      throw e;
    }
  }
  if (prov === "groq") return await groqCall();
  throw new Error("No AI key on the server yet. Add GEMINI_API_KEY (free from Google AI Studio) in Vercel for the business-os project, then redeploy.");
}

async function aiWrite(seq, step, ctx, briefs, needSubject, fixedText, totalSteps) {
  const rules = [
    "You write one to one cold emails for " + (seq.sender_company || "Agiele Finance") + ", signed by " + (seq.from_name || "Steven") + ", " + (seq.sender_title || "") + ".",
    "House rules, always:",
    "1. Short, plain sentences a busy stranger understands at once.",
    "2. Write one plain text block per brief, in the order given. No headings, no markdown, no bullet points unless a brief asks for them.",
    "3. Never invent facts. Use only the facts given about the recipient. If a fact is missing, write around it without guessing.",
    "4. No em dashes, no emoji, no exclamation marks, no plus signs except inside a phone number, no ALL CAPS.",
    "5. Do not repeat what the fixed text already says.",
    "6. Show evidence of a little research: mention something specific and fair about the business from the facts given, never flattery and never a made up detail.",
    "7. Each block is one to three sentences. Keep the whole body between 60 and 115 words.",
    "8. A subject line, when asked for: proper case, under 60 characters, no 'Re:', no emoji. Name the company when you know it.",
    "9. When there is no business name, or the business name is just the person's own name, do not call it a company and never write things like running the name independently. Write about their work, their books and their deadlines instead, and put their name, not a company, in the subject line.",
    "Reply with JSON only, no commentary: {\"subject\":\"...\",\"blocks\":[\"...\"]}. blocks holds exactly one string per brief, same order.",
  ].join("\n");
  const user = {
    about_us: clean(seq.ai_context || ""),
    recipient: {
      company: ctx.company || "",
      first_name: ctx.first_name || "",
      title: ctx.title || "",
      sector: ctx.vertical || "",
      website: ctx.website || "",
    },
    email_number: step.position,
    emails_in_sequence: totalSteps,
    fixed_text_already_in_this_email: fixedText || "",
    subject_template: needSubject ? "" : clean(step.subject || ""),
    write_subject_line: !!needSubject,
    briefs: briefs.map((b, i) => ({ index: i + 1, brief: b })),
  };
  const raw = await aiText(rules, JSON.stringify(user));
  const out = parseJsonLoose(raw);
  if (!out) throw new Error("The AI reply was not readable. Try again in a moment.");
  return {
    subject: clean(out.subject || "").replace(/^re:\s*/i, "").slice(0, 110),
    blocks: Array.isArray(out.blocks) ? out.blocks.map((x) => String(x == null ? "" : x).trim()) : [],
  };
}

/* ---------------- the person who signs ---------------- */
/* The signature under every email is the sender's own: the full name, title,
   phone and booking link they saved under Onboarding, Email signature. The
   From address stays the one set on the sequence. */
const sigSeen = {};
async function withSigner(seq) {
  const key = String(seq.workspace_id || "") + "|" + String(seq.signer_email || "") + "|" + String(seq.from_email || "").toLowerCase();
  if (sigSeen[key]) return sigSeen[key];
  let out = seq;
  const em = clean(seq.signer_email || seq.from_email || "");
  if (em) {
    try {
      const r = await srv("/rest/v1/staff_profiles?select=full_name,title,work_email,phone,booking_url,photo_url,linkedin&workspace_id=eq." + encodeURIComponent(seq.workspace_id) + "&or=(work_email.eq." + encodeURIComponent(em) + ",email.eq." + encodeURIComponent(em) + ")&limit=1");
      const p = Array.isArray(r.data) ? r.data[0] : null;
      if (p) {
        out = Object.assign({}, seq, {
          from_name: clean(p.full_name || "") || seq.from_name,
          from_email: clean(p.work_email || "") || seq.from_email,
          sender_title: clean(p.title || "") || seq.sender_title,
          sender_phone: clean(p.phone || "") || seq.sender_phone,
          cta_url: clean(p.booking_url || "") || seq.cta_url,
          sig_card: p,
        });
      }
    } catch (e) { /* no signature on file: keep what the sequence says */ }
  }
  sigSeen[key] = out;
  return out;
}

/* ---------------- building one email ---------------- */

function tidy(t) {
  return String(t == null ? "" : t)
    .replace(/\r/g, "")
    .replace(/[\u2014\u2013]/g, "-")
    .replace(/\u00a0/g, " ")
    .replace(/[ \t]+$/gm, "")
    .trim();
}

/* The person's own signature card: the same tables the app builds under
   Onboarding, Email signature and the team copies into Gmail. Kept in step with
   sigCardHtml() in app.js so the email and the real signature look the same. */
const SIG = {
  role: "Account Executive",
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

function sigCardHtml(p) {
  const F = "font-family:Arial,Helvetica,sans-serif;";
  const name = clean(p.full_name || "") || "Your Name";
  const role = clean(p.title || "") || SIG.role;
  const mail = clean(p.work_email || "");
  const phone = clean(p.phone || "");
  const photo = clean(p.photo_url || "");
  const book = clean(p.booking_url || "") || SIG.bookUrl;
  let li = clean(p.linkedin || "");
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
  return `<table cellpadding="0" cellspacing="0" border="0" role="presentation" width="600" style="border-collapse:collapse;width:600px;max-width:600px;background:#FFFFFF;margin-top:18px;${F}">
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

/* The signature block in the HTML version: the same card the team uses in
   Gmail, built from the signer's own details. */
function sigBlockHtml(c) {
  const F = "font-family:Arial,Helvetica,sans-serif;";
  const tel = String(c.sender_phone || "").replace(/[^0-9+]/g, "");
  const bits = [];
  if (c.sender_phone) bits.push(`<a href="tel:${esc(tel)}" style="${F}font-size:12px;font-weight:bold;color:#16294A;text-decoration:none;">${esc(c.sender_phone)}</a>`);
  if (c.sender_email) bits.push(`<a href="mailto:${esc(c.sender_email)}" style="${F}font-size:12px;font-weight:bold;color:#16294A;text-decoration:none;">${esc(c.sender_email)}</a>`);
  if (c.sender_site) bits.push(`<a href="${esc(/^https?:/i.test(c.sender_site) ? c.sender_site : "https://" + c.sender_site)}" style="${F}font-size:12px;font-weight:bold;color:#16294A;text-decoration:none;">${esc(c.sender_site)}</a>`);
  if (c.sender_address) bits.push(`<span style="${F}font-size:12px;font-weight:bold;color:#16294A;">${esc(c.sender_address)}</span>`);
  const sep = `<span style="${F}font-size:12px;color:#C9D2E0;"> &nbsp;|&nbsp; </span>`;
  return `<table cellpadding="0" cellspacing="0" border="0" role="presentation" width="720" style="border-collapse:collapse;width:100%;max-width:720px;margin-top:18px;${F}">`
    + `<tr><td style="background:#16294A;padding:16px 20px;border-radius:10px 10px 0 0;">`
    + `<div style="${F}font-size:19px;font-weight:bold;color:#FFFFFF;line-height:1.25;">${esc(c.my_name)}</div>`
    + (c.sender_title || c.sender_company ? `<div style="${F}font-size:13px;color:#C7D4E8;padding-top:4px;">${esc([c.sender_title, c.sender_company].filter(Boolean).join(", "))}</div>` : "")
    + `</td></tr>`
    + `<tr><td style="background:#F1F5FB;padding:12px 20px;border-radius:0 0 10px 10px;">`
    + (bits.length ? `<div>${bits.join(sep)}</div>` : "")
    + (c.cta ? `<div style="padding-top:12px;"><a href="${esc(c.cta)}" style="display:inline-block;background:#E0A44A;color:#16294A;text-decoration:none;${F}font-size:12px;font-weight:bold;border-radius:16px;padding:9px 15px;">Schedule a Meeting &rarr;</a></div>` : "")
    + `</td></tr></table>`;
}

function paragraphsOf(t) {
  return tidy(t).split(/\n\s*\n/).map((p) => p.replace(/\n/g, " ").replace(/\s{2,}/g, " ").trim()).filter(Boolean);
}

async function buildEmail(seq, step, lead, totalSteps) {
  seq = await withSigner(seq);
  const ctx = leadCtx(lead, seq);
  const blocks = Array.isArray(step.blocks) ? step.blocks : [];
  const fixedParts = [];
  blocks.forEach((b) => {
    if (!b || b.kind === "ai") return;
    const t = fill(String(b.text || ""), ctx);
    if (tidy(t)) fixedParts.push(tidy(t));
  });
  const fixedText = fixedParts.join("\n\n");
  const aiSlots = [];
  blocks.forEach((b, i) => {
    if (b && b.kind === "ai" && tidy(b.text || "")) aiSlots.push({ at: i, brief: tidy(b.text) });
  });
  const needSubject = !tidy(step.subject || "");
  let ai = { subject: "", blocks: [] };
  if (aiSlots.length || needSubject) {
    ai = await aiWrite(seq, step, ctx, aiSlots.length ? aiSlots.map((x) => x.brief) : ["Write one short line that proves we looked at their business."], needSubject, fixedText, totalSteps || 1);
  }
  const aiText = {};
  aiSlots.forEach((s, k) => { aiText[s.at] = tidy(ai.blocks[k] || ""); });

  const subject = tidy(needSubject ? ai.subject : fill(String(step.subject || ""), ctx)).slice(0, 120) || ("A note for " + ctx.company);

  const bodyParts = [];
  blocks.forEach((b, i) => {
    if (!b) return;
    const t = b.kind === "ai" ? (aiText[i] || "") : tidy(fill(String(b.text || ""), ctx));
    if (t) bodyParts.push(t);
  });

  const greeting = ctx.first_name ? ("Hi " + ctx.first_name + ",") : "Hi there,";
  const sigLines = [
    ctx.my_name,
    ctx.sender_title,
    ctx.sender_company,
    ctx.sender_site,
    ctx.sender_email,
    ctx.sender_phone,
    ctx.sender_address,
  ].filter(Boolean);
  const unsub = unsubUrl(seq.workspace_id, lead.email);

  const text = [greeting].concat(bodyParts.join("\n\n").split(/\n\s*\n/)).concat(["", sigLines.join("\n"), "", "Unsubscribe: " + unsub]).join("\n\n").replace(/\n{3,}/g, "\n\n");

  const P = "font-family:Arial,Helvetica,sans-serif;font-size:15px;line-height:1.55;color:#334155;margin:0 0 14px;";
  const paras = bodyParts.reduce((acc, part) => acc.concat(paragraphsOf(part)), []);
  const html = [
    '<div style="font-family:Arial,Helvetica,sans-serif;width:100%;color:#334155;">',
    '<p style="' + P + 'color:#16294A;">' + esc(greeting) + "</p>",
  ].concat(paras.map((p) => '<p style="' + P + '">' + esc(p) + "</p>"))
    .concat([
      (ctx.sig_card && clean(ctx.sig_card.full_name || "") ? sigCardHtml(ctx.sig_card) : sigBlockHtml(ctx)),
      '<div style="margin-top:16px;"><a href="' + esc(unsub) + '" style="display:inline-block;font-family:Arial,Helvetica,sans-serif;font-size:12px;color:#4A5A78;text-decoration:none;border:1px solid #C9D2E0;border-radius:6px;padding:6px 12px;background:#FFFFFF;">Unsubscribe</a></div>',
      "</div>",
    ]).join("\n");

  return { subject: subject, text: text, html: html, to: lead.email };
}

/* ---------------- sending ---------------- */

async function sendOne(seq, to, subject, text, html, unsub) {
  const key = process.env.RESEND_API_KEY;
  if (!key) throw new Error("Mail is not configured on the server.");
  const r = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: { Authorization: "Bearer " + key, "content-type": "application/json" },
    body: JSON.stringify({
      from: clean(seq.from_name || "Steven") + " <" + clean(seq.from_email || "clientsuccess@agiele.com") + ">",
      to: [to],
      reply_to: clean(seq.reply_to || seq.from_email || "clientsuccess@agiele.com"),
      subject: subject,
      text: text,
      html: html,
      headers: {
        "List-Unsubscribe": "<" + unsub + ">, <mailto:unsubscribe@agiele.com?subject=unsubscribe>",
        "List-Unsubscribe-Post": "List-Unsubscribe=One-Click",
      },
    }),
  });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(clean(j.message || (j.error && j.error.message)) || ("Mail service said " + r.status));
  return j.id || "";
}

async function saveSend(row) {
  return srv("/rest/v1/sequence_sends?on_conflict=enrollment_id,step_position", "POST", row, { Prefer: "resolution=merge-duplicates,return=minimal" });
}

async function leadFor(en) {
  if (en.lead_id) {
    const r = await srv("/rest/v1/leads?select=id,name,company,contact_name,title,vertical,website,email&id=eq." + encodeURIComponent(en.lead_id) + "&limit=1");
    const l = Array.isArray(r.data) ? r.data[0] : null;
    if (l) return Object.assign({ email: en.email }, l);
  }
  return { email: en.email, name: en.company_name || "", contact_name: en.first_name || "", company: "", title: "", vertical: "", website: "" };
}

/* ---------------- run every due step ---------------- */

async function runDue(workspaceId) {
  if (!process.env.RESEND_API_KEY) return { ok: false, error: "Mail is not configured on the server." };
  const hol = await loadHolidays();
  const today = localDate(new Date());
  const log = { sent: 0, failed: 0, skipped: 0, stopped: 0, errors: [] };
  const t0 = Date.now();
  if (!isBiz(today, hol)) { log.note = "Not a business day, nothing sent."; return Object.assign({ ok: true }, log); }
  const wf = workspaceId ? "&workspace_id=eq." + encodeURIComponent(workspaceId) : "";
  const sqR = await srv("/rest/v1/email_sequences?select=*&status=eq.active" + wf + "&order=created_at.asc");
  const seqs = Array.isArray(sqR.data) ? sqR.data : [];
  for (let si = 0; si < seqs.length; si++) {
    /* The signer's own signature, name and title go on every email. */
    const seq = await withSigner(seqs[si]);
    const stR = await srv("/rest/v1/email_steps?select=*&sequence_id=eq." + seq.id + "&order=position.asc");
    const steps = Array.isArray(stR.data) ? stR.data : [];
    if (!steps.length) continue;
    const totalSteps = steps.length;
    const byPos = {};
    steps.forEach((s) => { byPos[s.position] = s; });

    const dayStart = new Date().toISOString().slice(0, 10) + "T00:00:00Z";
    const cR = await srv("/rest/v1/sequence_sends?select=id&sequence_id=eq." + seq.id + "&status=eq.sent&sent_at=gte." + encodeURIComponent(dayStart));
    const sentToday = Array.isArray(cR.data) ? cR.data.length : 0;
    const room = Math.max(0, (Number(seq.daily_cap) || 25) - sentToday);
    if (room <= 0) continue;

    const dueR = await srv("/rest/v1/sequence_enrollments?select=*&sequence_id=eq." + seq.id + "&status=eq.active&next_send_on=lte." + today + "&order=next_send_on.asc,created_at.asc&limit=" + Math.min(room, 100));
    const due = Array.isArray(dueR.data) ? dueR.data : [];
    for (let di = 0; di < due.length; di++) {
      const en = due[di];
      if (Date.now() - t0 > 45000) { log.note = "Time is up for this run. The rest go out on the next run."; return Object.assign({ ok: true }, log); }
      const now = new Date().toISOString();
      const step = byPos[en.step_position];
      if (!step) {
        await srv("/rest/v1/sequence_enrollments?id=eq." + en.id, "PATCH", { status: "done", next_send_on: null, updated_at: now });
        log.skipped++;
        continue;
      }
      const supR = await srv("/rest/v1/email_suppressions?select=email&workspace_id=eq." + en.workspace_id + "&email=eq." + encodeURIComponent(en.email) + "&limit=1");
      if (Array.isArray(supR.data) && supR.data.length) {
        await srv("/rest/v1/sequence_enrollments?id=eq." + en.id, "PATCH", { status: "unsubscribed", stopped_reason: "on the unsubscribe list", next_send_on: null, updated_at: now });
        log.stopped++;
        continue;
      }
      const prevR = await srv("/rest/v1/sequence_sends?select=id,status&enrollment_id=eq." + en.id + "&step_position=eq." + en.step_position + "&limit=1");
      const prev = Array.isArray(prevR.data) ? prevR.data[0] : null;
      if (prev && prev.status === "sent") {
        const nextStep0 = byPos[en.step_position + 1];
        const p0 = nextStep0 ? { step_position: en.step_position + 1, next_send_on: addBiz(today, Number(nextStep0.day_offset) || 0, hol), updated_at: now } : { status: "done", next_send_on: null, updated_at: now };
        await srv("/rest/v1/sequence_enrollments?id=eq." + en.id, "PATCH", p0);
        log.skipped++;
        continue;
      }

      /* Claim the row before writing, so two runs at the same time (a cron
         tick and a hand run) can never mail the same lead twice: the claim
         only lands while the row still says it is due today. */
      const claim = await srv("/rest/v1/sequence_enrollments?id=eq." + en.id + "&step_position=eq." + en.step_position + "&status=eq.active&next_send_on=lte." + today, "PATCH", { next_send_on: dayStr(dayNum(today) + 86400000) }, { Prefer: "return=representation" });
      if (!Array.isArray(claim.data) || !claim.data.length) { log.skipped++; continue; }
      const giveBack = () => srv("/rest/v1/sequence_enrollments?id=eq." + en.id, "PATCH", { next_send_on: today, updated_at: now });

      let mail = null;
      try {
        const lead = await leadFor(en);
        mail = await buildEmail(seq, step, lead, totalSteps);
      } catch (e) {
        const msg = clean((e && e.message) || e).slice(0, 300);
        await saveSend({ workspace_id: en.workspace_id, sequence_id: seq.id, enrollment_id: en.id, step_position: en.step_position, to_email: en.email, status: "failed", error: msg, scheduled_for: now });
        log.failed++;
        if (log.errors.length < 5) log.errors.push(msg);
        await giveBack();
        /* Out of free AI for today: leave the rest for the next run instead of
           failing each one in turn. */
        if (e && e.quota) { log.note = msg; return Object.assign({ ok: true }, log); }
        continue;
      }

      const unsub = unsubUrl(en.workspace_id, en.email);
      let pid = "";
      try {
        pid = await sendOne(seq, en.email, mail.subject, mail.text, mail.html, unsub);
      } catch (e) {
        const msg = clean((e && e.message) || e).slice(0, 300);
        await saveSend({ workspace_id: en.workspace_id, sequence_id: seq.id, enrollment_id: en.id, step_position: en.step_position, to_email: en.email, subject: mail.subject, body_text: mail.text, body_html: mail.html, status: "failed", error: msg, scheduled_for: now });
        log.failed++;
        if (log.errors.length < 5) log.errors.push(msg);
        await giveBack();
        continue;
      }

      await saveSend({ workspace_id: en.workspace_id, sequence_id: seq.id, enrollment_id: en.id, step_position: en.step_position, to_email: en.email, subject: mail.subject, body_text: mail.text, body_html: mail.html, status: "sent", sent_at: now, provider_id: pid, error: null, scheduled_for: now });
      const nextStep = byPos[en.step_position + 1];
      const patch = nextStep
        ? { step_position: en.step_position + 1, next_send_on: addBiz(today, Number(nextStep.day_offset) || 0, hol), updated_at: now }
        : { status: "done", next_send_on: null, updated_at: now };
      await srv("/rest/v1/sequence_enrollments?id=eq." + en.id, "PATCH", patch);
      if (en.step_position === 1 && en.lead_id) {
        await srv("/rest/v1/leads?id=eq." + encodeURIComponent(en.lead_id) + "&stage=eq.Sourced", "PATCH", { stage: "Contacted", contacted_on: today });
      }
      log.sent++;
    }
  }
  return Object.assign({ ok: true }, log);
}

/* ---------------- who is calling ---------------- */

async function callUser(token) {
  const r = await fetch(SB + "/auth/v1/user", { headers: { apikey: ANON, Authorization: "Bearer " + token } });
  if (!r.ok) return null;
  const u = await r.json().catch(() => null);
  return u && u.id ? u : null;
}

async function roleIn(token, userId, ws) {
  const r = await fetch(SB + "/rest/v1/memberships?select=role&workspace_id=eq." + encodeURIComponent(ws) + "&user_id=eq." + encodeURIComponent(userId), { headers: { apikey: ANON, Authorization: "Bearer " + token } });
  const rows = await r.json().catch(() => null);
  const role = Array.isArray(rows) && rows.length ? rows[0].role : "";
  return role;
}

/* ---------------- add ticked leads to a sequence ---------------- */

async function enroll(ws, body, user) {
  const sequenceId = clean(body.sequenceId);
  const ids = Array.isArray(body.leadIds) ? body.leadIds.filter((x) => typeof x === "string" && x).slice(0, 300) : [];
  if (!sequenceId || !ids.length) return { ok: false, error: "Pick a sequence and tick at least one lead." };

  const sqR = await srv("/rest/v1/email_sequences?select=*&id=eq." + encodeURIComponent(sequenceId) + "&workspace_id=eq." + encodeURIComponent(ws) + "&limit=1");
  const seq = Array.isArray(sqR.data) ? sqR.data[0] : null;
  if (!seq) return { ok: false, error: "That sequence was not found in this workspace." };

  const stR = await srv("/rest/v1/email_steps?select=position&sequence_id=eq." + encodeURIComponent(sequenceId) + "&limit=1");
  if (!Array.isArray(stR.data) || !stR.data.length) return { ok: false, error: "Add at least one step to the sequence first." };

  const ldR = await srv("/rest/v1/leads?select=id,name,company,contact_name,email&workspace_id=eq." + encodeURIComponent(ws) + "&id=in.(" + ids.map(encodeURIComponent).join(",") + ")");
  const leads = Array.isArray(ldR.data) ? ldR.data : [];
  if (!leads.length) return { ok: false, error: "Those leads were not found." };

  const exR = await srv("/rest/v1/sequence_enrollments?select=email,sequence_id,status&workspace_id=eq." + encodeURIComponent(ws));
  const existing = Array.isArray(exR.data) ? exR.data : [];
  const activeEmails = new Set(existing.filter((e) => e.status === "active").map((e) => String(e.email).toLowerCase()));
  const inThis = new Set(existing.filter((e) => e.sequence_id === sequenceId).map((e) => String(e.email).toLowerCase()));
  const supR = await srv("/rest/v1/email_suppressions?select=email&workspace_id=eq." + encodeURIComponent(ws));
  const sup = new Set((Array.isArray(supR.data) ? supR.data : []).map((e) => String(e.email).toLowerCase()));

  const hol = await loadHolidays();
  const start = nextBiz(localDate(new Date()), hol);
  const rows = [];
  const skipped = [];
  leads.forEach((l) => {
    const email = clean(l.email).toLowerCase();
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) { skipped.push({ lead: l.name, reason: "no valid email" }); return; }
    if (sup.has(email)) { skipped.push({ lead: l.name, reason: "on the unsubscribe list" }); return; }
    if (inThis.has(email)) { skipped.push({ lead: l.name, reason: "already in this sequence" }); return; }
    if (activeEmails.has(email)) { skipped.push({ lead: l.name, reason: "already in another active sequence" }); return; }
    rows.push({
      workspace_id: ws,
      sequence_id: sequenceId,
      lead_id: l.id,
      email: email,
      first_name: firstName(l.contact_name) || null,
      company_name: clean(l.name) || null,
      status: "active",
      step_position: 1,
      next_send_on: start,
      created_by: clean(user.email || user.id),
    });
    activeEmails.add(email);
  });
  if (!rows.length) return { ok: false, error: "No new leads to add.", skipped: skipped };
  const ir = await srv("/rest/v1/sequence_enrollments", "POST", rows, { Prefer: "return=minimal" });
  if (!ir.ok) return { ok: false, error: "Could not add the leads: " + String(ir.text || ir.status).slice(0, 200) };
  return { ok: true, added: rows.length, skipped: skipped, start: start };
}

/* ---------------- preview one email for one lead ---------------- */

async function preview(ws, body) {
  const sequenceId = clean(body.sequenceId);
  const sqR = await srv("/rest/v1/email_sequences?select=*&id=eq." + encodeURIComponent(sequenceId) + "&workspace_id=eq." + encodeURIComponent(ws) + "&limit=1");
  const seq = Array.isArray(sqR.data) ? sqR.data[0] : null;
  if (!seq) return { ok: false, error: "That sequence was not found in this workspace." };
  const stR = await srv("/rest/v1/email_steps?select=*&sequence_id=eq." + encodeURIComponent(sequenceId) + "&order=position.asc");
  const steps = Array.isArray(stR.data) ? stR.data : [];
  if (!steps.length) return { ok: false, error: "Add at least one step to the sequence first." };
  const wantPos = Number(body.stepPosition) || 1;
  const step = steps.find((s) => s.position === wantPos) || steps[0];

  let lead = null;
  let stepForEmail = step;
  if (body.enrollmentId) {
    const enR = await srv("/rest/v1/sequence_enrollments?select=*&id=eq." + encodeURIComponent(clean(body.enrollmentId)) + "&workspace_id=eq." + encodeURIComponent(ws) + "&limit=1");
    const en = Array.isArray(enR.data) ? enR.data[0] : null;
    if (!en) return { ok: false, error: "That lead is not in the sequence any more." };
    lead = await leadFor(en);
    const pos = Number(body.stepPosition) || en.step_position || 1;
    stepForEmail = steps.find((s) => s.position === pos) || step;
    lead.email = en.email;
  } else if (body.leadId) {
    const r = await srv("/rest/v1/leads?select=id,name,company,contact_name,title,vertical,website,email&id=eq." + encodeURIComponent(clean(body.leadId)) + "&workspace_id=eq." + encodeURIComponent(ws) + "&limit=1");
    lead = Array.isArray(r.data) ? r.data[0] : null;
    if (!lead) return { ok: false, error: "That lead was not found." };
  } else {
    return { ok: false, error: "Pick a lead to preview." };
  }

  try {
    const mail = await buildEmail(seq, stepForEmail, lead, steps.length);
    return { ok: true, subject: mail.subject, text: mail.text, html: mail.html, to: lead.email || "" };
  } catch (e) {
    return { ok: false, error: clean((e && e.message) || e) };
  }
}

/* ---------------- handler ---------------- */

module.exports = async function handler(req, res) {
  res.setHeader("Access-Control-Allow-Origin", "*");
  res.setHeader("Access-Control-Allow-Headers", "content-type, authorization");
  res.setHeader("Access-Control-Allow-Methods", "GET, POST, OPTIONS");
  if (req.method === "OPTIONS") { res.status(204).end(); return; }

  const cronSecret = process.env.CRON_SECRET || "";
  const auth = String(req.headers["authorization"] || "");
  const isCron = String(req.headers["x-vercel-cron"] || "") === "1" || (!!cronSecret && auth === "Bearer " + cronSecret);

  if (req.method === "GET") {
    if (!isCron) { res.status(401).json({ ok: false, error: "Not allowed." }); return; }
    try {
      const r = await runDue();
      console.log(JSON.stringify({ at: new Date().toISOString(), evt: "sequences_cron", r: r }));
      res.status(200).json(r);
    } catch (e) {
      console.log(JSON.stringify({ at: new Date().toISOString(), evt: "sequences_cron", error: String((e && e.message) || e) }));
      res.status(500).json({ ok: false, error: String((e && e.message) || e) });
    }
    return;
  }

  if (req.method !== "POST") { res.status(405).json({ ok: false, error: "method" }); return; }

  let body = req.body;
  if (typeof body === "string") { try { body = JSON.parse(body); } catch (e) { body = {}; } }
  body = body || {};
  const action = clean(body.action).toLowerCase();

  if (action === "run" && isCron) {
    try { const r = await runDue(clean(body.workspaceId) || null); res.status(200).json(r); return; }
    catch (e) { res.status(500).json({ ok: false, error: String((e && e.message) || e) }); return; }
  }

  const token = clean(body.token);
  const workspaceId = clean(body.workspaceId);
  if (!token || !workspaceId) { res.status(401).json({ ok: false, error: "Sign in again and retry." }); return; }

  const user = await callUser(token);
  if (!user) { res.status(401).json({ ok: false, error: "Sign in again and retry." }); return; }

  const role = await roleIn(token, user.id, workspaceId);
  if (role !== "owner" && role !== "admin" && role !== "member") { res.status(403).json({ ok: false, error: "Only the owner, an admin or a team member can run email sequences." }); return; }

  try {
    if (action === "enroll") {
      const r = await enroll(workspaceId, body, user);
      console.log(JSON.stringify({ at: new Date().toISOString(), evt: "sequences_enroll", ws: workspaceId, by: user.email || user.id, ok: r.ok, added: r.added || 0, skipped: (r.skipped || []).length, error: r.error || null }));
      res.status(r.ok ? 200 : 400).json(r);
      return;
    }
    if (action === "preview") {
      const r = await preview(workspaceId, body);
      res.status(r.ok ? 200 : 400).json(r);
      return;
    }
    if (action === "run") {
      const r = await runDue(workspaceId);
      console.log(JSON.stringify({ at: new Date().toISOString(), evt: "sequences_run", ws: workspaceId, by: user.email || user.id, r: r }));
      res.status(r.ok ? 200 : 400).json(r);
      return;
    }
    res.status(400).json({ ok: false, error: "Unknown action." });
  } catch (e) {
    console.log(JSON.stringify({ at: new Date().toISOString(), evt: "sequences_error", ws: workspaceId, action: action, error: String((e && e.message) || e) }));
    res.status(500).json({ ok: false, error: String((e && e.message) || e) });
  }
};

module.exports.buildEmail = buildEmail;
module.exports.firstName = firstName;
module.exports.isBiz = isBiz;
module.exports.nextBiz = nextBiz;
module.exports.addBiz = addBiz;
module.exports.unsubUrl = unsubUrl;
