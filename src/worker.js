import APP_HTML from "./app_html.js";

const UA = "BenikkouGeo/2.0 (photo location & verification; marouanebnikkou@gmail.com)";
const NOMI = "https://nominatim.openstreetmap.org";
const PHOTON = "https://photon.komoot.io/api/";
const OVERPASS = "https://overpass-api.de/api/interpreter";
const MODELS = ["gemini-3.5-flash-lite", "gemini-flash-lite-latest", "gemini-3.1-flash-lite"];

const H = { "user-agent": UA, "accept": "application/json" };

function json(obj, status = 200, extra = {}) {
  return new Response(JSON.stringify(obj), {
    status,
    headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store", ...extra }
  });
}
async function jget(url, headers = H, ms = 9000) {
  const c = new AbortController();
  const t = setTimeout(() => c.abort(), ms);
  try {
    const r = await fetch(url, { headers, signal: c.signal, cf: { cacheTtl: 3600 } });
    if (!r.ok) return null;
    return await r.json();
  } catch (e) { return null; } finally { clearTimeout(t); }
}

/* ---------- text + script analysis ---------- */
function norm(s) {
  return String(s || "").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "")
    .replace(/[إأآا]/g, "ا").replace(/[ىي]/g, "ي").replace(/ة/g, "ه")
    .replace(/[^a-z0-9\u0600-\u06ff\u2d30-\u2d7f ]+/g, " ").replace(/\s+/g, " ").trim();
}
const SCRIPTS = [
  ["arabic", /[\u0600-\u06ff]/],
  ["tifinagh", /[\u2d30-\u2d7f]/],
  ["cyrillic", /[\u0400-\u04ff]/],
  ["greek", /[\u0370-\u03ff]/],
  ["hebrew", /[\u0590-\u05ff]/],
  ["hangul", /[\uac00-\ud7af]/],
  ["kana", /[\u3040-\u30ff]/],
  ["han", /[\u4e00-\u9fff]/],
  ["devanagari", /[\u0900-\u097f]/],
  ["thai", /[\u0e00-\u0e7f]/],
  ["georgian", /[\u10a0-\u10ff]/],
  ["armenian", /[\u0530-\u058f]/],
  ["latin", /[a-z]/i]
];
function scriptOf(s) { const out = []; for (const [n, re] of SCRIPTS) if (re.test(s)) out.push(n); return out; }

const SCRIPT_CC = {
  arabic: ["ma", "dz", "tn", "ly", "eg", "sd", "sa", "ae", "qa", "kw", "bh", "om", "ye", "jo", "lb", "sy", "iq", "ps", "mr", "ir", "af"],
  tifinagh: ["ma", "dz"],
  cyrillic: ["ru", "ua", "bg", "rs", "mk", "kz", "by"],
  greek: ["gr", "cy"], hebrew: ["il"], hangul: ["kr"], kana: ["jp"], han: ["cn", "tw", "hk", "sg"],
  devanagari: ["in", "np"], thai: ["th"], georgian: ["ge"], armenian: ["am"],
  latin: ["fr", "es", "pt", "gb", "de", "it", "nl", "be", "ch", "us", "ca", "ma", "dz", "tn", "tr", "br", "mx", "ar", "se", "no", "dk", "fi", "pl", "ro", "hr", "si", "sk", "cz", "hu", "ie", "au", "nz", "za", "id", "my", "ph"]
};
const LANG_CC = {
  "فرنسية": ["fr", "be", "ch", "ca", "ma", "dz", "tn", "sn", "ci", "ml"], "french": ["fr", "be", "ch", "ca", "ma", "dz", "tn", "sn", "ci", "ml"],
  "عربية": ["ma", "dz", "tn", "eg", "sa", "ae", "jo", "lb", "sy", "iq", "kw", "qa", "bh", "om", "ye", "ly", "sd", "ps", "mr"], "arabic": ["ma", "dz", "tn", "eg", "sa", "ae", "jo", "lb", "sy", "iq", "kw", "qa", "bh", "om", "ye", "ly", "sd", "ps", "mr"],
  "إنجليزية": ["gb", "us", "ie", "au", "ca", "nz", "za"], "english": ["gb", "us", "ie", "au", "ca", "nz", "za"],
  "إسبانية": ["es", "mx", "ar", "co", "cl", "pe"], "spanish": ["es", "mx", "ar", "co", "cl", "pe"],
  "برتغالية": ["pt", "br"], "portuguese": ["pt", "br"], "ألمانية": ["de", "at", "ch"], "german": ["de", "at", "ch"],
  "إيطالية": ["it"], "italian": ["it"], "تركية": ["tr"], "turkish": ["tr"], "هولندية": ["nl", "be"], "dutch": ["nl", "be"],
  "أمازيغية": ["ma", "dz"], "berber": ["ma", "dz"], "tamazight": ["ma", "dz"], "الأمازيغية": ["ma", "dz"],
  "أردية": ["pk", "in"], "urdu": ["pk", "in"], "فارسية": ["ir", "af"], "persian": ["ir", "af"],
  "يابانية": ["jp"], "korean": ["kr"], "كورية": ["kr"], "صينية": ["cn", "tw"], "chinese": ["cn", "tw"], "روسية": ["ru"], "russian": ["ru"]
};
const CC_AR = ("ma:المغرب,dz:الجزائر,tn:تونس,ly:ليبيا,eg:مصر,sd:السودان,sa:السعودية,ae:الإمارات,qa:قطر,kw:الكويت,bh:البحرين,om:عُمان,ye:اليمن,jo:الأردن,lb:لبنان,sy:سوريا,iq:العراق,ps:فلسطين,mr:موريتانيا," +
  "ir:إيران,af:أفغانستان,tr:تركيا,fr:فرنسا,es:إسبانيا,pt:البرتغال,gb:بريطانيا,ie:إيرلندا,de:ألمانيا,it:إيطاليا,nl:هولندا,be:بلجيكا,ch:سويسرا,at:النمسا,se:السويد,no:النرويج,dk:الدنمارك,fi:فنلندا,pl:بولندا," +
  "ru:روسيا,ua:أوكرانيا,bg:بلغاريا,rs:صربيا,mk:مقدونيا,by:بيلاروسيا,kz:كازاخستان,gr:اليونان,cy:قبرص,il:إسرائيل,kr:كوريا الجنوبية,jp:اليابان,cn:الصين,tw:تايوان,hk:هونغ كونغ,sg:سنغافورة,in:الهند,np:نيبال,th:تايلاند," +
  "ge:جورجيا,am:أرمينيا,us:الولايات المتحدة,ca:كندا,mx:المكسيك,br:البرازيل,ar:الأرجنتين,co:كولومبيا,cl:تشيلي,pe:بيرو,au:أستراليا,nz:نيوزيلندا,za:جنوب أفريقيا,id:إندونيسيا,my:ماليزيا,ph:الفلبين,sn:السنغال,ci:ساحل العاج,ml:مالي,pk:باكستان,hr:كرواتيا,si:سلوفينيا,sk:سلوفاكيا,cz:التشيك,hu:هنغاريا,ro:رومانيا").split(",")
  .reduce((a, x) => { const [k, v] = x.split(":"); a[k] = v; return a; }, {});
const PHONE_CC = { "212": "ma", "213": "dz", "216": "tn", "218": "ly", "20": "eg", "249": "sd", "966": "sa", "971": "ae", "974": "qa", "965": "kw", "973": "bh", "968": "om", "967": "ye", "962": "jo", "961": "lb", "963": "sy", "964": "iq", "970": "ps", "222": "mr", "98": "ir", "93": "af", "90": "tr", "33": "fr", "34": "es", "351": "pt", "44": "gb", "353": "ie", "49": "de", "39": "it", "31": "nl", "32": "be", "41": "ch", "43": "at", "46": "se", "47": "no", "45": "dk", "358": "fi", "48": "pl", "7": "ru", "380": "ua", "359": "bg", "381": "rs", "389": "mk", "375": "by", "77": "kz", "30": "gr", "357": "cy", "972": "il", "82": "kr", "81": "jp", "86": "cn", "886": "tw", "852": "hk", "65": "sg", "91": "in", "977": "np", "66": "th", "995": "ge", "374": "am", "1": "us", "52": "mx", "55": "br", "54": "ar", "57": "co", "56": "cl", "51": "pe", "61": "au", "64": "nz", "27": "za", "62": "id", "60": "my", "63": "ph", "221": "sn", "225": "ci", "223": "ml", "92": "pk" };

function shortAddr(addr, city, cc) {
  const parts = String(addr || "").split(",").map(x => x.trim()).filter(Boolean);
  if (!parts.length) return "";
  const out = [parts[0]];
  const cityHit = parts.slice(1).find(p => city && (norm(p).includes(norm(city)) || norm(city).includes(norm(p))));
  if (cityHit) out.push(cityHit);
  else if (parts[1]) out.push(parts[1]);
  if (cc) out.push(ccName(cc));
  const uniq = out.filter((x, i) => !out.some((y, j) => j !== i && norm(y) !== norm(x) && norm(y).includes(norm(x))));
  return uniq.join("، ");
}
function ccName(cc) { return CC_AR[String(cc || "").toLowerCase()] || String(cc || "").toUpperCase(); }

function countryScores(vision) {
  const sc = {}; const why = {};
  const add = (cc, w, reason) => {
    if (!cc) return;
    sc[cc] = (sc[cc] || 0) + w;
    (why[cc] = why[cc] || []).push(reason);
  };
  const ocr = (vision.ocr || []).map(o => String(o.text || "")).join(" \n ");
  const scripts = new Set([...(vision.clues?.scripts || []).map(s => String(s).toLowerCase())]);
  for (const s of scriptOf(ocr)) scripts.add(s);
  for (const s of scripts) {
    const m = Object.keys(SCRIPT_CC).find(k => s.includes(k) || k.includes(s));
    if (!m) continue;
    const w = m === "latin" ? 0.5 : 2;
    for (const cc of SCRIPT_CC[m]) add(cc, w, "خط " + (m === "arabic" ? "عربي" : m === "tifinagh" ? "تيفيناغ" : m === "latin" ? "لاتيني" : m));
  }
  const langs = [...(vision.clues?.languages || []), ...(vision.clues?.scripts || [])];
  for (const l of langs) {
    const key = Object.keys(LANG_CC).find(k => String(l).toLowerCase().includes(k.toLowerCase()));
    if (key) for (const cc of LANG_CC[key]) add(cc, 1.2, "لغة " + l);
  }
  const hasTif = [...scripts].some(x => x.includes("tifinagh"));
  const hasFr = langs.some(l => /fran|french|فرنس/.test(String(l)));
  if (hasTif && hasFr) add("ma", 2, "تيفيناغ مع الفرنسية (مغرب)");
  const phones = ocr.match(/\+\s?\d[\d\s\-()]{7,17}/g) || [];
  for (const p of phones) {
    const d = p.replace(/\D/g, "");
    for (const len of [3, 2, 1]) {
      const cc = PHONE_CC[d.slice(0, len)];
      if (cc) { add(cc, 3, "مفتاح هاتف +" + d.slice(0, len)); break; }
    }
  }
  const top = Object.entries(sc).sort((a, b) => b[1] - a[1]).slice(0, 6)
    .map(([cc, score]) => ({ cc, name: ccName(cc), score: Math.round(score * 10) / 10, why: [...new Set(why[cc])].slice(0, 4) }));
  const total = top.reduce((a, t) => a + t.score, 0) || 1;
  for (const t of top) t.share = Math.round((t.score / total) * 100);
  return { top, total };
}

/* ---------- vision ---------- */
const PROMPT = `أنت محلل أدلة بصرية لتحديد مكان صورة. ادرس الصورة وأبلغ فقط عما هو مرئي أو مقروء فعلاً. لا تخترع شيئاً. ما ليس واضحاً قل عنه غير واضح.

1) انسخ كل نص مقروء حرفياً في ocr، وحدد نوعه (shop_name, street_sign, license_plate, phone_number, poster, brand, inscription, menu, other) وخطه.
2) landmark: اسم معلم فقط إذا كنت متأكداً منه، وإلا اكتب غير واضح.
3) clues: الخطوط واللغات الظاهرة، العمارة، النبات، شكل لوحات السيارات، خطوط الطريق وجهة السير والأعمدة، العملة، اللباس، العلامات التجارية.
4) scene: وصف موجز للمشهد والمكان (سوق، شارع سكني، كورنيش، ميناء، صحراء، غابة...).
5) light — املأ كل حقل بقيمة من القائمة، واجتهد في التقدير بدل كتابة "غير واضح". اكتب "غير واضح" فقط إذا كان العنصر غير موجود في الكادر أصلاً (مثلاً لا سماء ظاهرة):
   shadow_length: none أو short أو medium أو long (من طول الظلال الظاهرة على الأرض أو الأجسام).
   shadow_dir: toward أو away أو left أو right (أين يقع الظل بالنسبة للكادر: نحو المشاهد، بعيداً عنه، يساره، يمينه).
   sky: clear أو partly أو overcast أو rain أو snow أو fog أو night.
   ground: dry أو wet أو snow أو water.
   time_of_day: morning أو midday أو afternoon أو evening أو night.
   heading_guess: N أو NE أو E أو SE أو S أو SW أو W أو NW إن استطعت الاستدلال على اتجاه الكاميرا من الظلال أو الشمس أو المعالم، وإلا unknown.
6) places: قائمة مرتبة من الأضيق إلى الأوسع: مكان محدد، حي، مدينة، بلد. اكتب أسماء المدن والبلدان بالعربية كما تُكتب عادة.
   مهم: اذكر دائماً مدينة واحدة على الأقل، أو مدينتين إلى ثلاث مدن مرشحة مرتبة، حتى لو كانت ثقتك منخفضة — وبيّن درجة الثقة في كل واحدة (عالي/متوسط/منخفض). لا تترك المدينة فارغة إلا إذا لم تكن هناك أي قرينة أصلًا.
7) ai_tells: هل تبدو الصورة مولّدة أو معدّلة؟ أعط synthetic_score من 0 إلى 100 وأسباباً ملموسة.

اكتب كل الوصف بالعربية. النصوص المنقولة من الصورة تبقى بحروفها الأصلية.`;
const SCHEMA = {
  type: "object",
  properties: {
    ocr: { type: "array", items: { type: "object", properties: { text: { type: "string" }, kind: { type: "string" }, script: { type: "string" } }, required: ["text", "kind", "script"] } },
    landmark: { type: "object", properties: { name: { type: "string" }, confidence: { type: "string" } }, required: ["name", "confidence"] },
    clues: {
      type: "object",
      properties: {
        scripts: { type: "array", items: { type: "string" } }, languages: { type: "array", items: { type: "string" } },
        architecture: { type: "string" }, vegetation: { type: "string" }, plates: { type: "string" },
        road: { type: "string" }, currency: { type: "string" }, dress: { type: "string" },
        brands: { type: "array", items: { type: "string" } }
      },
      required: ["scripts", "architecture", "vegetation", "plates", "road"]
    },
    scene: { type: "string" },
    light: {
      type: "object",
      properties: {
        shadow_length: { type: "string" }, shadow_dir: { type: "string" }, sky: { type: "string" },
        ground: { type: "string" }, time_of_day: { type: "string" }, heading_guess: { type: "string" }
      },
      required: ["shadow_length", "shadow_dir", "sky", "ground", "time_of_day", "heading_guess"]
    },
    places: { type: "array", items: { type: "object", properties: { name: { type: "string" }, kind: { type: "string" }, confidence: { type: "string" } }, required: ["name", "kind", "confidence"] } },
    ai_tells: { type: "object", properties: { synthetic_score: { type: "integer" }, reasons: { type: "array", items: { type: "string" } } }, required: ["synthetic_score", "reasons"] }
  },
  required: ["ocr", "landmark", "clues", "scene", "light", "places", "ai_tells"]
};

async function vision(env, b64, mime) {
  const body = {
    contents: [{ parts: [{ text: PROMPT }, { inline_data: { mime_type: mime || "image/jpeg", data: b64 } }] }],
    generationConfig: { temperature: 0, responseMimeType: "application/json", responseSchema: SCHEMA, maxOutputTokens: 3000 }
  };
  let last = "vision failed";
  for (const model of MODELS) {
    try {
      const r = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`, {
        method: "POST", headers: { "content-type": "application/json", "x-goog-api-key": env.GEMINI_KEY }, body: JSON.stringify(body)
      });
      if (!r.ok) { last = `gemini ${model} HTTP ${r.status}`; continue; }
      const d = await r.json();
      const txt = (d.candidates?.[0]?.content?.parts || []).map(p => p.text || "").join("");
      if (!txt) { last = "gemini empty answer"; continue; }
      return { ok: true, data: JSON.parse(txt), model };
    } catch (e) { last = String(e).slice(0, 140); }
  }
  return { ok: false, error: last };
}


/* ---------- landmark second pass ---------- */
const LM_PROMPT = `انظر إلى الصورة بعناية. هل فيها معلم أو مبنى مشهور يمكن التعرف عليه (مسجد، برج، نصب، جسر، ميدان معروف، متحف)؟
أعد JSON فقط. اكتب الاسم بالعربية إن أمكن. إن لم يكن هناك معلم واضح أو لم تكن متأكداً فاكتب "غير واضح" ولا تخمّن بلا سبب بصري.`;
const LM_SCHEMA = { type: "object", properties: { name: { type: "string" }, confidence: { type: "string" } }, required: ["name", "confidence"] };
async function landmarkPass(env, b64, mime) {
  const body = {
    contents: [{ parts: [{ text: LM_PROMPT }, { inline_data: { mime_type: mime || "image/jpeg", data: b64 } }] }],
    generationConfig: { temperature: 0, responseMimeType: "application/json", responseSchema: LM_SCHEMA, maxOutputTokens: 200 }
  };
  for (const model of MODELS) {
    try {
      const r = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`, {
        method: "POST", headers: { "content-type": "application/json", "x-goog-api-key": env.GEMINI_KEY }, body: JSON.stringify(body)
      });
      if (!r.ok) continue;
      const d = await r.json();
      const txt = (d.candidates?.[0]?.content?.parts || []).map(p => p.text || "").join("");
      if (txt) return { ok: true, data: JSON.parse(txt) };
    } catch (e) { }
  }
  return { ok: false };
}

/* ---------- geocoding ---------- */
function isVague(s) {
  const n = norm(s);
  return !n || n.length < 2 || /^(غير واضح|غير معروف|مجهول|لا يوجد|لا شيء|غير متاح|غير محدد|unknown|none|n\/a|unclear)$/.test(n);
}
async function nominatimSearch(q, cc) {
  const p = new URLSearchParams({ q, format: "jsonv2", limit: "4", addressdetails: "1", "accept-language": "ar,en" });
  if (cc) p.set("countrycodes", cc);
  const d = await jget(`${NOMI}/search?${p}`);
  return Array.isArray(d) ? d.map(r => ({
    name: r.name || r.display_name?.split(",")[0], lat: +r.lat, lon: +r.lon, cc: (r.address?.country_code || "").toLowerCase(),
    type: r.addresstype || r.type, addr: r.display_name, importance: r.importance || 0, source: "nominatim"
  })) : [];
}
async function photonSearch(q) {
  const d = await jget(`${PHOTON}?q=${encodeURIComponent(q)}&limit=4&lang=ar`);
  const f = (d?.features || []);
  return f.map(x => {
    const p = x.properties || {}; const c = (x.geometry?.coordinates) || [];
    return {
      name: p.name, lat: c[1], lon: c[0], cc: (p.countrycode || "").toLowerCase(),
      type: p.type || p.osm_value, addr: [p.street, p.city, p.state, p.country].filter(Boolean).join(", "), importance: 0.4, source: "photon"
    };
  });
}
async function reverse(lat, lon) {
  const d = await jget(`${NOMI}/reverse?format=jsonv2&lat=${lat}&lon=${lon}&zoom=18&addressdetails=1&accept-language=ar`);
  if (!d || d.error) return null;
  const a = d.address || {};
  return {
    addr: d.display_name, road: a.road || a.pedestrian || a.neighbourhood, city: a.city || a.town || a.village || a.municipality || a.county,
    state: a.state, cc: (a.country_code || "").toLowerCase(), country: ccName(a.country_code), postcode: a.postcode
  };
}
async function geocodePlaces(vision, scores) {
  const out = [];
  const seen = new Set();
  const cands = [];
  if (!isVague(vision.landmark?.name)) cands.push({ name: vision.landmark.name, kind: "معلم" });
  for (const p of (vision.places || [])) {
    if (isVague(p.name)) continue;
    if (/دولة|بلد|country|state/.test(String(p.kind || ""))) continue;
    cands.push({ name: p.name, kind: p.kind });
  }
  for (const o of (vision.ocr || [])) if (o.kind === "shop_name" || o.kind === "street_sign" || o.kind === "brand") cands.push({ name: o.text, kind: o.kind === "brand" ? "علامة" : "محل" });
  const list = cands.slice(0, 5);
  const topCC0 = (scores.top[0] || {}).cc;
  const results = await Promise.all(list.map(async c => {
    let [a, b] = await Promise.all([nominatimSearch(c.name).catch(() => []), photonSearch(c.name).catch(() => [])]);
    if (!a.length && topCC0) a = await nominatimSearch(c.name, topCC0).catch(() => []);
    return { c, rows: [...a, ...b] };
  }));
  const topCC = (scores.top[0] || {}).cc;
  for (const { c, rows } of results) {
    for (const r of rows) {
      if (!r.name || !isFinite(r.lat)) continue;
      if (["country", "state", "region", "county", "continent"].includes(String(r.type || "").toLowerCase())) continue;
      const key = r.lat.toFixed(3) + "," + r.lon.toFixed(3);
      if (seen.has(key)) continue; seen.add(key);
      let score = 1 + (r.importance || 0) * 2;
      if (topCC && r.cc === topCC) score += 1.5;
      if (c.kind === "معلم") score += 1.5;
      const nm = norm(r.name), qn = norm(c.name);
      if (nm && qn && (nm.includes(qn) || qn.includes(nm))) score += 1;
      out.push({ ...r, query: c.name, kind: c.kind, score: Math.round(score * 100) / 100 });
    }
  }
  out.sort((a, b) => b.score - a.score);
  const byPlace = [];
  for (const r of out) {
    if (byPlace.length >= 4) break;
    if (byPlace.some(x => Math.abs(x.lat - r.lat) < 0.02 && Math.abs(x.lon - r.lon) < 0.02)) continue;
    byPlace.push(r);
  }
  return byPlace;
}

/* ---------- overpass / photo match / terrain ---------- */
function simScore(a, b) {
  const A = norm(a).split(" ").filter(t => t.length > 1), B = norm(b).split(" ").filter(t => t.length > 1);
  if (!A.length || !B.length) return 0;
  const inter = A.filter(t => B.includes(t)).length;
  const j = inter / (A.length + B.length - inter);
  const na = norm(a), nb = norm(b);
  const contained = (na.length > 3 && (nb.includes(na) || na.includes(nb))) ? 0.35 : 0;
  return Math.min(1, Math.round((j + contained) * 100) / 100);
}
async function overpassNames(names, lat, lon, radius = 3000) {
  const clean = names.filter(n => !isVague(n) && String(n).length > 2).slice(0, 4);
  if (!clean.length) return { ok: true, rows: [], checked: 0 };
  const rx = clean.map(n => String(n).replace(/[.*+?^${}()|[\]\\]/g, "\\$&").replace(/\s+/g, ".{0,3}")).join("|");
  const q = `[out:json][timeout:18];nwr["name"~"${rx}",i](around:${radius},${lat},${lon});out center 12;`;
  const d = await jget(`${OVERPASS}?data=${encodeURIComponent(q)}`, H, 12000);
  const rows = (d?.elements || []).map(e => {
    const name = e.tags?.name || e.tags?.["name:ar"] || e.tags?.["name:en"];
    const alt = [e.tags?.["name:ar"], e.tags?.["name:en"], e.tags?.["name:fr"]].filter(Boolean);
    let sim = 0;
    for (const qn of clean) sim = Math.max(sim, simScore(qn, name || ""), ...alt.map(a => simScore(qn, a)));
    return {
      name, sim, lat: e.lat ?? e.center?.lat, lon: e.lon ?? e.center?.lon,
      type: e.tags?.amenity || e.tags?.shop || e.tags?.tourism || e.tags?.highway || e.tags?.place || e.tags?.historic || "osm"
    };
  }).filter(r => r.name && isFinite(r.lat) && r.sim >= 0.45).sort((a, b) => b.sim - a.sim);
  const strong = rows.filter(r => r.sim >= 0.8 && norm(r.name).length >= 8);
  return { ok: true, rows, strong, checked: clean.length, queries: clean };
}
async function commonsNear(lat, lon, radius = 1200) {
  const p = new URLSearchParams({ action: "query", format: "json", generator: "geosearch", ggscoord: `${lat}|${lon}`, ggsradius: String(radius), ggslimit: "6", ggsnamespace: "6", prop: "imageinfo", iiprop: "url|extmetadata", iiurlwidth: "300" });
  const d = await jget(`https://commons.wikimedia.org/w/api.php?${p}`);
  const pages = d?.query?.pages || {};
  return Object.values(pages).map(pg => ({
    title: (pg.title || "").replace(/^File:/, ""), thumb: pg.imageinfo?.[0]?.thumburl,
    url: pg.imageinfo?.[0]?.descriptionurl, dist: pg.dist
  })).filter(x => x.thumb).slice(0, 4);
}
async function panoramaxNear(lat, lon, radius = 400) {
  const d = 0.004;
  const bbox = `${lon - d},${lat - d},${lon + d},${lat + d}`;
  const r = await jget(`https://api.panoramax.xyz/api/search?bbox=${bbox}&limit=4`);
  return (r?.features || []).map(f => ({
    thumb: f.assets?.hd?.href || f.assets?.sd?.href, url: f.links?.[0]?.href || ("https://api.panoramax.xyz" + (f.collection || "")),
    title: f.properties?.datetime || ""
  })).filter(x => x.thumb).slice(0, 3);
}
async function elevation(lat, lon) {
  const d = await jget(`https://api.opentopodata.org/v1/srtm90m?locations=${lat.toFixed(4)},${lon.toFixed(4)}`);
  const r = d?.results?.[0];
  return r && isFinite(r.elevation) ? Math.round(r.elevation) : null;
}


/* ---------- canonical vision light ---------- */
const ENUM = {
  shadow_length: { none:"none", "شبه معدوم":"none", "لا ظل":"none", "بدون ظل":"none", short:"short", "قصير":"short",
    medium:"medium", "متوسط":"medium", long:"long", "طويل":"long", "طويل جدا":"verylong", verylong:"verylong", night:"night", "ليل":"night" },
  sky: { clear:"clear", "صافية":"clear", "صحو":"clear", sunny:"clear", partly:"partly", "غائم جزئيا":"partly", "غائمة جزئيا":"partly",
    overcast:"overcast", "غائمة":"overcast", cloudy:"overcast", rain:"rain", "مطر":"rain", snow:"snow", "ثلج":"snow",
    fog:"fog", "ضباب":"fog", night:"night", "ليل":"night" },
  ground: { dry:"dry", "جافة":"dry", wet:"wet", "مبللة":"wet", snow:"snow", "ثلجية":"snow", water:"water", "ماء":"water" },
  shadow_dir: { toward:"toward", "نحو الكاميرا":"toward", away:"away", "بعيدا عن الكاميرا":"away", "بعيدا":"away",
    left:"left", "يسار":"left", "يمين":"right", right:"right" },
  time_of_day: { morning:"morning", "صباح":"morning", midday:"midday", "ظهر":"midday", afternoon:"afternoon", "بعد الزوال":"afternoon",
    evening:"evening", "مساء":"evening", night:"night", "ليل":"night" }
};
const HEAD_AR = { "شمال":"N", "شمال شرق":"NE", "شرق":"E", "جنوب شرق":"SE", "جنوب":"S", "جنوب غرب":"SW", "غرب":"W", "شمال غرب":"NW" };
function normLight(l) {
  const out = {};
  for (const k of Object.keys(ENUM)) {
    const raw = norm(String(l?.[k] || ""));
    let v = "unknown";
    for (const key of Object.keys(ENUM[k])) { const nk = norm(key); if (raw && (raw === nk || raw.includes(nk))) { v = ENUM[k][key]; break; } }
    out[k] = v;
  }
  let h = String(l?.heading_guess || "").toUpperCase().replace(/[^NSEW]/g, "");
  if (!h) { const n = norm(String(l?.heading_guess || "")); for (const k of Object.keys(HEAD_AR)) if (n.includes(norm(k))) { h = HEAD_AR[k]; break; } }
  out.heading_guess = DIRS8.includes(h) ? h : "unknown";
  return out;
}

/* ---------- sun ---------- */
const R = Math.PI / 180;
function sunPos(date, lat, lon) {
  const rad = R;
  const jd = date.getTime() / 86400000 + 2440587.5;
  const n = jd - 2451545.0;
  const L = (280.460 + 0.9856474 * n) % 360;
  const g = ((357.528 + 0.9856003 * n) % 360) * rad;
  const lambda = (L + 1.915 * Math.sin(g) + 0.020 * Math.sin(2 * g)) * rad;
  const eps = (23.439 - 0.0000004 * n) * rad;
  const ra = Math.atan2(Math.cos(eps) * Math.sin(lambda), Math.cos(lambda));
  const dec = Math.asin(Math.sin(eps) * Math.sin(lambda));
  const gmst = (18.697374558 + 24.06570982441908 * n) % 24;
  const lst = ((gmst * 15 + lon) % 360) * rad;
  const ha = lst - ra;
  const latR = lat * rad;
  const alt = Math.asin(Math.sin(latR) * Math.sin(dec) + Math.cos(latR) * Math.cos(dec) * Math.cos(ha)) / rad;
  let az = Math.atan2(-Math.sin(ha), Math.tan(dec) * Math.cos(latR) - Math.sin(latR) * Math.cos(ha)) / rad;
  az = (az + 360) % 360;
  return { alt, az };
}
const DIRS8 = ["N", "NE", "E", "SE", "S", "SW", "W", "NW"];
const DIR8_AR = { N: "شمال", NE: "شمال شرق", E: "شرق", SE: "جنوب شرق", S: "جنوب", SW: "جنوب غرب", W: "غرب", NW: "شمال غرب", unknown: "غير معروف" };
function dirDeg(d) {
  const s = String(d || "").toUpperCase().replace(/[^NSEW]/g, "");
  const i = DIRS8.indexOf(s); return i < 0 ? null : i * 45;
}
function degDir(x) { return DIRS8[Math.round(((x % 360) + 360) % 360 / 45) % 8]; }
function shadowClass(alt) {
  if (alt < 0) return "night";
  if (alt < 5) return "verylong";
  if (alt < 20) return "long";
  if (alt < 40) return "medium";
  if (alt < 60) return "short";
  return "none";
}
const SC_AR = { night: "لا شمس (ليل)", verylong: "طويل جداً", long: "طويل", medium: "متوسط", short: "قصير", none: "شبه معدوم" };

/* ---------- weather ---------- */
async function weatherAt(lat, lon, ymd) {
  const url = `https://archive-api.open-meteo.com/v1/archive?latitude=${lat.toFixed(3)}&longitude=${lon.toFixed(3)}&start_date=${ymd}&end_date=${ymd}&hourly=cloud_cover,precipitation,snow_depth,shortwave_radiation&timezone=auto`;
  const d = await jget(url, H, 12000);
  if (!d?.hourly?.time) return null;
  return { time: d.hourly.time, cloud: d.hourly.cloud_cover, precip: d.hourly.precipitation, snow: d.hourly.snow_depth, rad: d.hourly.shortwave_radiation, offset: typeof d.utc_offset_seconds === "number" ? d.utc_offset_seconds : null, tz: d.timezone };
}
function hourIndex(weather, hour) {
  if (!weather?.time) return -1;
  const i = weather.time.findIndex(t => +t.slice(11, 13) === hour);
  return i;
}

/* ---------- authenticity ---------- */
const EDIT_SW = /photoshop|lightroom|gimp|snapseed|picsart|canva|pixlr|affinity|capture one|darktable|paint\.net|inshot|meitu/i;
const AI_MARK = /midjourney|dall[- ]?e|stable diffusion|stable-diffusion|sdxl|firefly|flux\.1|imagen|nano.?banana|trainedAlgorithmicMedia|compositeWithTrainedAlgorithmicMedia|generativeFill|c2pa\.ai|google.*imagen/i;
function authenticity(meta, vision) {
  const sig = []; let v = "unknown";
  const hasCam = !!(meta.make || meta.model);
  const hasDate = !!meta.takenAt;
  const sw = String(meta.software || "");
  const aiHit = (meta.aiMarkers || []).find(m => AI_MARK.test(m)) || (AI_MARK.test(sw) ? sw : null);
  if (aiHit) { v = "ai"; sig.push({ k: "ai", t: "علامة توليد داخل الملف: " + String(aiHit).slice(0, 60) }); }
  else if (EDIT_SW.test(sw)) { v = "edited"; sig.push({ k: "edit", t: "بيانات الملف تقول إن الصورة مرّت ببرنامج تعديل: " + sw.slice(0, 50) }); }
  else if (hasCam && hasDate) { v = "clean"; sig.push({ k: "clean", t: "بيانات الكاميرا والتاريخ موجودة ولا تحمل اسم برنامج تعديل" }); }
  else if (!hasCam && !hasDate) { v = "unknown"; sig.push({ k: "none", t: "لا توجد بيانات كاميرا ولا تاريخ: منزوعة، أو من تطبيق، أو مولّدة — لا يمكن الجزم" }); }
  else { v = "unknown"; sig.push({ k: "part", t: "بيانات الملف ناقصة (كاميرا أو تاريخ)، وهذا شائع بعد النشر في التطبيقات" }); }
  const syn = Number(vision?.ai_tells?.synthetic_score || 0);
  if (syn >= 60) { if (v !== "ai") v = "ai"; sig.push({ k: "ai", t: "قراءة الصورة تشير إلى توليد (درجة " + syn + "/100): " + (vision?.ai_tells?.reasons || []).slice(0, 2).join("؛ ") }); }
  else if (syn >= 30) sig.push({ k: "maybe", t: "إشارات توليد ضعيفة (درجة " + syn + "/100)" });
  if (meta.editedHints?.length) for (const h of meta.editedHints) sig.push({ k: "edit", t: h });
  return { verdict: v, signals: sig, synthetic: syn };
}
const AUTH_AR = { ai: "فيها علامات توليد بالذكاء الاصطناعي", edited: "عليها آثار تعديل ببرنامج", clean: "لا آثار توليد أو تعديل", unknown: "لا يمكن الجزم" };

/* ---------- main analysis ---------- */
async function analyze(env, body) {
  const t0 = Date.now();
  const T = {}; const mark = (k) => { T[k] = Date.now() - t0; };
  const meta = body.meta || {};
  const img = String(body.img || "");
  if (!img || img.length < 500) return { ok: false, error: "الصورة غير صالحة" };
  if (img.length > 4.2e6) return { ok: false, error: "الصورة كبيرة جداً" };

  const v = await vision(env, img, body.mime);
  if (!v.ok) return { ok: false, error: v.error, stage: "vision" };
  mark("vision");
  const vis = v.data;
  if (vis.light) vis.light = normLight(vis.light);
  if (isVague(vis.landmark?.name)) {
    const lp = await landmarkPass(env, img, body.mime);
    if (lp.ok && !isVague(lp.data.name)) vis.landmark = { name: lp.data.name, confidence: lp.data.confidence || "" };
    mark("landmark2");
  }
  const scores = countryScores(vis);

  const checks = [];
  const gaps = [];

  // 1 file
  const gps = meta.gps && isFinite(meta.gps.lat) && isFinite(meta.gps.lon) ? meta.gps : null;
  checks.push({
    id: "file", outcome: "info", title: "بيانات الملف",
    detail: gps ? `إحداثيات مسجّلة في الملف: ${gps.lat.toFixed(5)}, ${gps.lon.toFixed(5)} — هذه إحداثيات الملف، وليست دليلاً قاطعاً على مكان التصوير.`
      : (meta.make || meta.takenAt ? "لا إحداثيات في الملف. توجد بيانات كاميرا/تاريخ نستعملها في الفحوص." : "لا بيانات في الملف (لا إحداثيات ولا كاميرا ولا تاريخ)."),
    data: { gps, make: meta.make, model: meta.model, takenAt: meta.takenAt, software: meta.software, size: [body.w, body.h] }
  });

  // 2 reverse geocode of file GPS
  let filePlace = null;
  if (gps) {
    filePlace = await reverse(gps.lat, gps.lon);
    checks.push({
      id: "reverse", outcome: filePlace ? "match" : "notfound", title: "عنوان الإحداثيات",
      detail: filePlace ? shortAddr(filePlace.addr, filePlace.city, filePlace.cc) : "تعذّر جلب عنوان من OpenStreetMap لهذه الإحداثيات.",
      data: filePlace
    });
  }

  // 3 country scoring
  const topCC = scores.top[0] || null;
  const secondCC = scores.top[1] || null;
  const strong = topCC && topCC.share >= 45 && (!secondCC || topCC.share - secondCC.share >= 15);
  let cOut = topCC ? (strong ? "match" : "cantcheck") : "cantcheck";
  let cTxt = topCC
    ? `الأرجح ${topCC.name} (${topCC.share}%)` + (topCC.why.length ? " — " + topCC.why.join("، ") : "") + (strong ? "" : " — القرائن لا تفصل بين عدة دول، فلا نجزم")
    : "لا قرائن كافية (لا نصوص ولا خطوط ولا مفاتيح هاتف).";
  if (gps && filePlace?.cc) {
    const hit = scores.top.some(t => t.cc === filePlace.cc);
    if (hit) { cOut = "match"; cTxt = `قرائن الصورة توافق دولة الإحداثيات: ${ccName(filePlace.cc)}.`; }
    else if (topCC && scores.top.length) { cOut = "conflict"; cTxt = `قرائن الصورة ترجّح ${topCC.name}، والإحداثيات في ${ccName(filePlace.cc)}. تعارض يستحق الانتباه.`; }
  }
  checks.push({ id: "country", outcome: cOut, title: "تنقيط الدولة من القرائن", detail: cTxt, data: scores.top });

  // 4 geocode named places
  const cands = await geocodePlaces(vis, scores);
  mark("geocode");
  checks.push({
    id: "geocode", outcome: cands.length ? "match" : "notfound", title: "ترميز الأسماء المذكورة",
    detail: cands.length ? `${cands.length} مكان محتمل من Nominatim وPhoton، أولها: ${cands[0].name}` + (cands[0].cc ? ` (${ccName(cands[0].cc)})` : "")
      : "لم نجد في الخرائط أي اسم قرأناه في الصورة. عدم الوجود ليس دليلاً ضد المكان.",
    data: cands.map(c => ({ name: c.name, cc: c.cc, lat: c.lat, lon: c.lon, kind: c.kind, score: c.score, source: c.source }))
  });

  // 5 map features + 6 photo match around best candidate
  const best = gps
    ? { name: filePlace?.city || "إحداثيات الملف", lat: gps.lat, lon: gps.lon, cc: filePlace?.cc, kind: "gps", score: 5, addr: filePlace?.addr }
    : (cands[0] || null);
  let feat = { rows: [], checked: 0 }, photos = { commons: [], panoramax: [] }, elev = null;
  if (best) {
    const names = [...(vis.ocr || []).filter(o => ["shop_name", "street_sign", "brand", "poster", "landmark"].includes(o.kind)).map(o => o.text), vis.landmark?.name].filter(Boolean);
    [feat, photos.commons, elev] = await Promise.all([
      overpassNames(names, best.lat, best.lon, gps ? 800 : 1500).catch(() => ({ rows: [], checked: 0 })),
      commonsNear(best.lat, best.lon).catch(() => []),
      elevation(best.lat, best.lon).catch(() => null)
    ]);
    photos.panoramax = await panoramaxNear(best.lat, best.lon).catch(() => []);
    mark("map");
    checks.push({
      id: "mapfeatures", outcome: feat.rows.length ? "match" : "notfound", title: "مطابقة الأسماء مع الخريطة",
      detail: feat.rows.length ? `وجدنا ${feat.rows.length} عنصراً قريباً بهذا الاسم: ` + feat.rows.slice(0, 3).map(r => `${r.name} (تشابه ${Math.round(r.sim * 100)}%)`).join("، ") + (feat.strong.length ? " — أحدها مطابقة قوية." : " — ولا واحدة منها مطابقة قوية، فلا نبني عليها تحديداً دقيقاً.")
        : (feat.checked ? "بحثنا في OpenStreetMap حول أفضل مكان عن الأسماء المقروءة ولم نجدها. عدم الوجود ليس دليلاً ضد المكان." : "لا أسماء صالحة للبحث في الخريطة."),
      data: feat.rows.slice(0, 6)
    });
    const nPhotos = photos.commons.length + photos.panoramax.length;
    checks.push({
      id: "photomatch", outcome: nPhotos ? "match" : "notfound", title: "صور قريبة للمقارنة",
      detail: nPhotos ? `${photos.commons.length} صورة من ويكيميديا كومنز و${photos.panoramax.length} من بانوراماكس حول النقطة — قارنها بعينك، نحن لا نطابق النقاط آلياً.`
        : "لا صور قريبة في كومنز ولا بانوراماكس. التغطية ضعيفة خارج أوروبا، وعدم الوجود ليس دليلاً.",
      data: photos
    });
  }

  // country credit if the landmark is confirmed in OSM
  if (best && !gps && feat.rows.length && vis.landmark && !isVague(vis.landmark.name) && best.cc) {
    const cc = checks.find(c => c.id === "country");
    if (cc) { cc.outcome = "match"; cc.detail = `المعلم «${vis.landmark.name}» مؤكد في OpenStreetMap عند هذه النقطة، ودولته ${ccName(best.cc)}.`; }
  }

  // 7 terrain
  const scene = norm(vis.scene + " " + (vis.clues?.architecture || ""));
  const nearWater = /بحر|محيط|ساحل|ميناء|شاطئ|كورنيش|sea|ocean|coast|harbour|harbor|beach|port|نهر|river/.test(scene);
  if (elev !== null) {
    const ok = nearWater ? elev <= 150 : true;
    checks.push({
      id: "terrain", outcome: nearWater ? (ok ? "match" : "conflict") : "info", title: "الارتفاع عن سطح البحر",
      detail: `الارتفاع عند النقطة ${elev} م (SRTM).` + (nearWater ? (ok ? " وهذا يوافق مشهداً ساحلياً أو مائياً." : " لكن الصورة تُظهر بحراً/ماءً، والنقطة مرتفعة — تعارض محتمل.") : ""),
      data: { elev, nearWater }
    });
  }

  // 8 sun
  let sunOut = null;
  const taken = meta.takenAt ? new Date(meta.takenAt + "Z") : null;
  let offsetSec = null;
  let wx = null;
  if (best && taken && !isNaN(taken)) {
    wx = await weatherAt(best.lat, best.lon, meta.takenAt.slice(0, 10)).catch(() => null);
    mark("weather");
    if (wx && wx.offset !== null) offsetSec = wx.offset;
    const utc = new Date(taken.getTime() - (offsetSec || 0) * 1000);
    const sp = sunPos(utc, best.lat, best.lon);
    const expect = shadowClass(sp.alt);
    const obs = String(vis.light?.shadow_length || "unknown").toLowerCase();
    const order = ["night", "verylong", "long", "medium", "short", "none"];
    const oi = order.indexOf(obs === "unknown" ? "" : obs), ei = order.indexOf(expect);
    let out = "cantcheck", note = "";
    const altAt = (o) => shadowClass(sunPos(new Date(taken.getTime() - o * 1000), best.lat, best.lon).alt);
    const fitsAt = (o) => { const k = order.indexOf(altAt(o)); return oi >= 0 && k >= 0 && Math.abs(oi - k) <= 1; };
    if (obs !== "unknown" && oi >= 0) {
      const base = offsetSec || 0;
      if (fitsAt(base)) { out = "match"; note = "طول الظل في الصورة يوافق ارتفاع الشمس المحسوب."; }
      else {
        const alts = [0, base + 3600, base - 3600, base + 7200, base - 7200].filter(o => o !== base && fitsAt(o));
        if (alts.length) {
          out = "cantcheck";
          const h = Math.round((base - alts[0]) / 3600);
          note = `طول الظل لا يوافق الشمس بتوقيت المكان (${Math.round((offsetSec||0)/3600)} ساعة)، لكنه يوافق لو كان توقيت الكاميرا فارقاً ${h > 0 ? "+" : ""}${h} ساعة — ساعة الكاميرا قد تكون خاطئة أو على توقيت آخر، فلا نجزم بتعارض.`;
        } else { out = "conflict"; note = "طول الظل في الصورة لا يوافق ارتفاع الشمس المحسوب لأي توقيت قريب من توقيت المكان."; }
      }
    } else note = "لم نستطع قراءة طول الظل من الصورة.";
    // direction
    const hd = dirDeg(vis.light?.heading_guess);
    const rel = String(vis.light?.shadow_dir || "unknown").toLowerCase();
    let dirNote = "اتجاه الظل لا يُفحص بدون معرفة الجهة التي كانت تتجه إليها الكاميرا.";
    if (hd !== null && ["toward", "away", "left", "right"].includes(rel) && sp.alt > 0) {
      const shAz = (sp.az + 180) % 360;
      let d = ((shAz - hd) % 360 + 360) % 360; // 0 = away from camera, 180 = toward
      const exp = d < 45 || d > 315 ? "away" : d < 135 ? "right" : d < 225 ? "toward" : "left";
      const m = exp === rel;
      dirNote = m ? "اتجاه الظل يوافق اتجاه الشمس المحسوب بالنسبة لاتجاه الكاميرا." : `اتجاه الظل في الصورة (${rel}) لا يوافق المحسوب (${exp}).`;
      if (!m) out = "conflict";
    }
    sunOut = { alt: Math.round(sp.alt * 10) / 10, az: Math.round(sp.az), expect, obs, offsetSec, dirNote };
    checks.push({
      id: "sun", outcome: out, title: "الشمس والظل",
      detail: `ارتفاع الشمس المحسوب ${sunOut.alt}° واتجاهها ${degDir(sp.az)} (${DIR8_AR[degDir(sp.az)]})، فيُتوقع ظل ${SC_AR[expect]}. ${note} ${dirNote}`,
      data: sunOut
    });
  } else {
    checks.push({ id: "sun", outcome: "cantcheck", title: "الشمس والظل", detail: taken ? "لا نقطة مكان لنحسب عندها الشمس." : "لا تاريخ تصوير في الملف، فلا يمكن حساب الشمس. لو أدخلت التاريخ في وضع التحقق لحسبناها.", data: null });
  }

  // 9 weather
  if (best && taken && !isNaN(taken)) {
    const w = wx;
    if (w) {
      const localHour = +meta.takenAt.slice(11, 13);
      const i = w.time.findIndex(t => +t.slice(11, 13) === localHour);
      if (i >= 0) {
        const cloud = w.cloud?.[i], prec = w.precip?.[i], rad = w.rad?.[i];
        const sky = String(vis.light?.sky || "").toLowerCase();
        let cls = cloud <= 25 ? "clear" : cloud <= 75 ? "partly" : "overcast";
        if ((prec || 0) > 0.1) cls = "rain";
        let out = "cantcheck", note = "";
        if (sky && sky !== "unknown") {
          if (sky === "fog") { out = "cantcheck"; note = "الضباب غير متوفر في سجلات الطقس، فلا نفحصه."; }
          else {
            const map = { clear: "clear", sunny: "clear", partly: "partly", overcast: "overcast", cloudy: "overcast", rain: "rain", snow: "rain", night: "clear" };
            const s = map[sky] || sky;
            const ord = ["clear", "partly", "overcast", "rain"];
            out = Math.abs(ord.indexOf(s) - ord.indexOf(cls)) <= 1 ? "match" : "conflict";
            note = out === "match" ? "السماء في الصورة توافق سجل الطقس لذلك اليوم." : "السماء في الصورة لا توافق سجل الطقس لذلك اليوم.";
          }
        } else note = "لم نستطع قراءة حالة السماء.";
        checks.push({
          id: "weather", outcome: out, title: "الطقس في ذلك اليوم",
          detail: `سجل ERA5 عند ${localHour}:00: غطاء سحابي ${cloud ?? "?"}%، أمطار ${prec ?? 0} مم، إشعاع ${Math.round(rad || 0)} W/m². ${note} (شبكة الطقس خشنة ~25 كم، فهي مؤشر لا حكم.)`,
          data: { cloud, prec, rad, hour: localHour }
        });
      }
    }
  } else {
    checks.push({ id: "weather", outcome: "cantcheck", title: "الطقس في ذلك اليوم", detail: "يحتاج تاريخ تصوير ومكاناً.", data: null });
  }

  // 10 authenticity
  const auth = authenticity(meta, vis);
  checks.push({ id: "authenticity", outcome: auth.verdict === "clean" ? "match" : auth.verdict === "unknown" ? "cantcheck" : "info", title: "أصالة الملف", detail: AUTH_AR[auth.verdict], data: auth });

  gaps.push("لا نطابق الصور بالنقاط (keypoints) آلياً كما يفعل geosint: نعرض لك صوراً قريبة لتقارنها بعينك.");
  gaps.push("لا تغطية لصور الشوارع من Mapillary (تحتاج رمزاً) ولا لطبقة الغطاء الأرضي ESA WorldCover.");
  gaps.push("قراءة طول الظل من نموذج رؤية تقريبية، ودرجات الثقة مضبوطة يدوياً وليست معايَرة إحصائياً.");
  gaps.push("لا نبحث عن أشخاص ولا نتعرف على الوجوه؛ الصورة تُرسل كما هي إلى Gemini لقراءة النص والمعالم، ولا تُخزَّن عندنا.");

  // verdict
  let verdict;
  const featMatch = feat.strong && feat.strong.length > 0;
  const photoMatch = (photos.commons.length + photos.panoramax.length) > 0;
  const landmarkOk = !!(vis.landmark && !isVague(vis.landmark.name) && feat.rows.some(r => simScore(vis.landmark.name, r.name) >= 0.6));
  const geoLandmark = !!(vis.landmark && !isVague(vis.landmark.name) && cands.some(c => simScore(vis.landmark.name, c.name) >= 0.7 && !/city|town|village|administrative|country|state/.test(String(c.type || ""))));
  if (gps) {
    const shortPlace = shortAddr(filePlace?.addr, filePlace?.city, filePlace?.cc) || `${gps.lat.toFixed(5)}, ${gps.lon.toFixed(5)}`;
    verdict = { level: "street", place: shortPlace, radius: 30, basis: "إحداثيات مسجّلة في الملف", confidence: "ما يقوله الملف" };
  } else if (best && landmarkOk) {
    verdict = { level: "street", place: best.name, radius: 300, basis: "معلم مؤكد في OpenStreetMap" + (photoMatch ? " مع صور قريبة" : ""), confidence: "مرتفعة" };
  } else if (best && geoLandmark && photoMatch) {
    verdict = { level: "street", place: best.name, radius: 500, basis: "اسم المعلم وُجد في الخرائط مع صور قريبة", confidence: "متوسطة" };
  } else if (best && featMatch && photoMatch) {
    verdict = { level: "street", place: best.name, radius: 500, basis: "اسم مطابق في الخريطة وصور قريبة", confidence: "متوسطة" };
  } else if (best) {
    verdict = { level: "city", place: best.name + (best.cc ? "، " + ccName(best.cc) : ""), radius: 15000, basis: "اسم ذكره التحليل ووُجد في الخريطة — دون تأكيد للنقطة", confidence: "منخفضة إلى متوسطة" };
  } else if (topCC && topCC.share >= 10) {
    const tied = scores.top.filter(t => t.share >= Math.max(10, topCC.share * 0.8)).slice(0, 3);
    verdict = { level: "country", place: tied.map(t => t.name).join(" / "), radius: null, basis: "قرائن الخط واللغة والهاتف — بلا اسم مكان", confidence: "منخفضة" };
  } else {
    verdict = { level: "none", place: null, radius: null, basis: "لا دليل كافٍ", confidence: "لا شيء" };
  }
  const LV = { street: "مكان محدد", city: "مدينة", country: "بلد", none: "لم نحدد" };
  verdict.label = LV[verdict.level];

  return {
    ok: true, model: v.model, ms: Date.now() - t0, T,
    file: { gps, takenAt: meta.takenAt, make: meta.make, model: meta.model, software: meta.software, lens: meta.lens, w: body.w, h: body.h },
    filePlace, vision: vis, country: scores, candidates: cands, best, checks, photos, sun: sunOut, elev,
    authenticity: auth, verdict, gaps
  };
}

/* ---------- claim verification ---------- */
async function verify(body) {
  const claim = body.claim || {};
  const ev = body.evidence || {};
  const vis = ev.vision || {};
  const rows = [];
  let score = 0, total = 0;

  const geo = claim.place ? (await nominatimSearch(claim.place).catch(() => []))[0] : null;
  if (!geo) return { ok: false, error: "لم نجد المكان المذكور في الخرائط. اكتب اسم مدينة أو بلد أو عنواناً أوضح." };

  // 1 country vs clues
  const claimCC = geo.cc;
  const top = (ev.country?.top || []);
  const idx = top.findIndex(t => t.cc === claimCC);
  if (top.length) {
    total++;
    if (idx === 0) { score++; rows.push({ id: "c1", outcome: "match", title: "الدولة", detail: `قرائن الصورة ترجّح ${top[0].name}، والادعاء في ${ccName(claimCC)}.` }); }
    else if (idx > 0) { rows.push({ id: "c1", outcome: "cantcheck", title: "الدولة", detail: `${ccName(claimCC)} موجودة في قائمة الاحتمالات (المرتبة ${idx + 1}) لكن ليست الأولى (${top[0].name}).` }); }
    else { rows.push({ id: "c1", outcome: "conflict", title: "الدولة", detail: `قرائن الخط واللغة والهاتف ترجّح ${top[0].name}، و${ccName(claimCC)} ليست في القائمة.` }); }
  }

  // 2 date vs EXIF
  if (ev.file?.takenAt && claim.date) {
    total++;
    const a = ev.file.takenAt.slice(0, 10), b = claim.date;
    if (a === b) { score++; rows.push({ id: "c2", outcome: "match", title: "التاريخ", detail: `تاريخ الملف ${a} يوافق الادعاء.` }); }
    else {
      const d = Math.abs(new Date(a) - new Date(b)) / 86400000;
      rows.push({ id: "c2", outcome: d <= 2 ? "cantcheck" : "conflict", title: "التاريخ", detail: `تاريخ الملف ${a} والادعاء ${b} (فرق ${Math.round(d)} يوماً).` });
    }
  } else rows.push({ id: "c2", outcome: "cantcheck", title: "التاريخ", detail: ev.file?.takenAt ? "لم تدخل تاريخاً للادعاء." : "لا تاريخ تصوير في الملف." });

  // 3 sun at claimed place + time
  if (claim.date && claim.time) {
    total++;
    const ymd = claim.date, hh = claim.time;
    const w = await weatherAt(geo.lat, geo.lon, ymd).catch(() => null);
    const off = w?.offset || 0;
    const utc = new Date(`${ymd}T${hh}:00Z`);
    const local = new Date(utc.getTime() - off * 1000);
    const sp = sunPos(local, geo.lat, geo.lon);
    const expect = shadowClass(sp.alt);
    const obs = String(vis.light?.shadow_length || "unknown").toLowerCase();
    const order = ["night", "verylong", "long", "medium", "short", "none"];
    const oi = order.indexOf(obs), ei = order.indexOf(expect);
    let out = "cantcheck", note = "لم نستطع قراءة طول الظل من الصورة.";
    if (obs !== "unknown" && oi >= 0) { out = Math.abs(oi - ei) <= 1 ? "match" : "conflict"; note = out === "match" ? "يوافق." : `لكن الصورة تُظهر ظلاً ${SC_AR[obs] || obs}.`; }
    if (out === "match") score++;
    rows.push({
      id: "c3", outcome: out, title: "الشمس عند المكان والوقت المدّعى",
      detail: `الشمس كانت على ارتفاع ${Math.round(sp.alt * 10) / 10}° واتجاه ${DIR8_AR[degDir(sp.az)]}، فيُتوقع ظل ${SC_AR[expect]}. ${note}`,
      data: { alt: Math.round(sp.alt * 10) / 10, az: Math.round(sp.az), expect, obs, offset: off }
    });
    // 4 weather
    if (w) {
      total++;
      const i = w.time.findIndex(t => +t.slice(11, 13) === +hh.slice(0, 2));
      if (i >= 0) {
        const cloud = w.cloud?.[i], prec = w.precip?.[i];
        let cls = cloud <= 25 ? "clear" : cloud <= 75 ? "partly" : "overcast";
        if ((prec || 0) > 0.1) cls = "rain";
        const sky = String(vis.light?.sky || "unknown").toLowerCase();
        const map = { clear: "clear", sunny: "clear", partly: "partly", overcast: "overcast", cloudy: "overcast", rain: "rain", snow: "rain", night: "clear" };
        const s = map[sky] || sky;
        const ord = ["clear", "partly", "overcast", "rain"];
        let out = "cantcheck";
        if (sky !== "unknown" && sky !== "fog") { out = Math.abs(ord.indexOf(s) - ord.indexOf(cls)) <= 1 ? "match" : "conflict"; if (out === "match") score++; }
        rows.push({ id: "c4", outcome: out, title: "الطقس عند المكان والتاريخ المدّعى", detail: `غطاء سحابي ${cloud ?? "?"}% وأمطار ${prec ?? 0} مم في تلك الساعة، والسماء في الصورة ${sky}.` });
      }
    }
  } else rows.push({ id: "c3", outcome: "cantcheck", title: "الشمس", detail: "أدخل التاريخ والوقت معاً لنحسب موقع الشمس." });

  // 5 exif GPS vs claim
  if (ev.file?.gps) {
    total++;
    const d = haversineKm(ev.file.gps.lat, ev.file.gps.lon, geo.lat, geo.lon);
    const out = d < 1 ? "match" : d < 50 ? "cantcheck" : "conflict";
    if (out === "match") score++;
    rows.push({ id: "c5", outcome: out, title: "إحداثيات الملف", detail: `المسافة بين إحداثيات الملف والمكان المدّعى ${d < 10 ? d.toFixed(1) : Math.round(d)} كم.` });
  }

  const conflicts = rows.filter(r => r.outcome === "conflict").length;
  const verdict = conflicts ? "contradict" : (score >= 2 ? "support" : "unknown");
  return { ok: true, geo: { name: geo.name, addr: geo.addr, lat: geo.lat, lon: geo.lon, cc: claimCC }, rows, verdict, score, total };
}
function haversineKm(a, b, c, d) {
  const r = 6371, p = Math.PI / 180;
  const dLat = (c - a) * p, dLon = (d - b) * p;
  const x = Math.sin(dLat / 2) ** 2 + Math.cos(a * p) * Math.cos(c * p) * Math.sin(dLon / 2) ** 2;
  return 2 * r * Math.asin(Math.sqrt(x));
}

/* ---------- daily cap ---------- */
const DAILY_CAP = 300;
async function underCap(env) {
  if (!env.KV) return { ok: true, used: 0 };
  const key = "cap:" + new Date().toISOString().slice(0, 10);
  try {
    const cur = parseInt((await env.KV.get(key)) || "0", 10) || 0;
    if (cur >= DAILY_CAP) return { ok: false, used: cur };
    await env.KV.put(key, String(cur + 1), { expirationTtl: 172800 });
    return { ok: true, used: cur + 1 };
  } catch (e) { return { ok: true, used: 0 }; }
}

/* ---------- http ---------- */
const CORS = { "access-control-allow-origin": "*", "access-control-allow-headers": "content-type", "access-control-allow-methods": "POST,GET,OPTIONS" };
export default {
  async fetch(req, env) {
    const u = new URL(req.url);
    if (req.method === "OPTIONS") return new Response(null, { headers: CORS });
    try {
      if (u.pathname === "/api/health") return json({ ok: true, v: "2.0.0" }, 200, CORS);
      if (u.pathname === "/api/analyze" && req.method === "POST") {
        const cap = await underCap(env);
        if (!cap.ok) return json({ ok: false, error: "وصلنا للحد اليومي، جرب غدا", capped: true }, 429, CORS);
        const body = await req.json();
        const r = await analyze(env, body);
        return json(r, r.ok ? 200 : 400, CORS);
      }
      if (u.pathname === "/api/verify" && req.method === "POST") {
        const r = await verify(await req.json());
        return json(r, r.ok ? 200 : 400, CORS);
      }
      if (u.pathname === "/api/reverse") {
        const lat = +u.searchParams.get("lat"), lon = +u.searchParams.get("lon");
        if (!isFinite(lat) || !isFinite(lon)) return json({ ok: false }, 400, CORS);
        return json({ ok: true, place: await reverse(lat, lon) }, 200, CORS);
      }
      if (u.pathname === "/" || u.pathname === "/index.html") {
        return new Response(APP_HTML, { headers: { "content-type": "text/html; charset=utf-8", "cache-control": "public, max-age=60" } });
      }
      if (u.pathname === "/favicon.svg") {
        return new Response('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><rect width="64" height="64" rx="14" fill="#0b1016"/><circle cx="32" cy="28" r="12" fill="none" stroke="#3ddc97" stroke-width="4"/><path d="M32 40v14" stroke="#3ddc97" stroke-width="4"/></svg>', { headers: { "content-type": "image/svg+xml" } });
      }
      return new Response("not found", { status: 404 });
    } catch (e) {
      return json({ ok: false, error: String(e).slice(0, 200) }, 500, CORS);
    }
  }
};
