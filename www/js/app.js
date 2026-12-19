"use strict";
const $ = (s) => document.querySelector(s);
const $$ = (s) => Array.from(document.querySelectorAll(s));
const store = {
  get(k, d) { try { const v = localStorage.getItem(k); return v ? JSON.parse(v) : d; } catch (e) { return d; } },
  set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} }
};
function esc(s) { return String(s == null ? "" : s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c])); }

/* ---------- Tabs ---------- */
$$(".bottom-nav button").forEach((b) => b.addEventListener("click", () => {
  $$(".bottom-nav button").forEach((x) => x.classList.toggle("active", x === b));
  $$(".tab").forEach((t) => t.classList.toggle("active", t.id === "tab-" + b.dataset.tab));
  window.scrollTo(0, 0);
}));

/* ---------- Location & prayer times ---------- */
const PRESETS = [
  ["Dhaka, Bangladesh", 23.8103, 90.4125], ["Chattogram, Bangladesh", 22.3569, 91.7832],
  ["Feni, Bangladesh", 23.0159, 91.3976], ["Abu Dhabi, UAE", 24.4539, 54.3773],
  ["Dubai, UAE", 25.2048, 55.2708], ["Makkah, Saudi Arabia", 21.4225, 39.8262],
  ["Madinah, Saudi Arabia", 24.4672, 39.6111], ["Kolkata, India", 22.5726, 88.3639],
  ["Karachi, Pakistan", 24.8608, 67.0011], ["Kuala Lumpur, Malaysia", 3.139, 101.6869],
  ["London, UK", 51.5074, -0.1278], ["New York, USA", 40.7128, -74.006],
  ["Toronto, Canada", 43.6532, -79.3832], ["Sydney, Australia", -33.8688, 151.2093],
  ["Istanbul, Turkey", 41.0082, 28.9784], ["Cairo, Egypt", 30.0444, 31.2357]
];
let loc = store.get("location", { name: "Abu Dhabi, UAE", lat: 24.4539, lon: 54.3773 });
let method = store.get("method", 8);
let todayTimings = null;
const PRAYERS = [["Fajr", "ফজর"], ["Sunrise", "সূর্যোদয়"], ["Dhuhr", "যোহর"], ["Asr", "আসর"], ["Maghrib", "মাগরিব"], ["Isha", "এশা"]];

$("#preset-cities").innerHTML = PRESETS.map((p, i) => `<button class="chip" data-preset="${i}">${esc(p[0])}</button>`).join("");
$$("[data-preset]").forEach((b) => b.addEventListener("click", () => {
  const p = PRESETS[Number(b.dataset.preset)];
  setLocation({ name: p[0], lat: p[1], lon: p[2] });
}));
$("#btn-location").addEventListener("click", () => $("#loc-picker").classList.toggle("hidden"));
$("#method-select").value = String(method);
$("#method-select").addEventListener("change", (e) => { method = Number(e.target.value); store.set("method", method); loadPrayer(); });

function setLocation(l) {
  loc = l; store.set("location", loc);
  $("#loc-name").textContent = loc.name;
  $("#loc-picker").classList.add("hidden");
  loadPrayer();
}
$("#loc-name").textContent = loc.name;

$("#btn-search").addEventListener("click", searchCity);
$("#city-search").addEventListener("keydown", (e) => { if (e.key === "Enter") searchCity(); });
async function searchCity() {
  const q = $("#city-search").value.trim();
  if (!q) return;
  $("#search-results").innerHTML = "<p class='note'>খোঁজা হচ্ছে…</p>";
  try {
    const r = await fetch("https://geocoding-api.open-meteo.com/v1/search?count=10&language=en&format=json&name=" + encodeURIComponent(q));
    const d = await r.json();
    const results = d.results || [];
    if (!results.length) { $("#search-results").innerHTML = "<p class='note error'>কোনো শহর পাওয়া যায়নি। English বানানে আবার চেষ্টা করুন।</p>"; return; }
    $("#search-results").innerHTML = results.map((x, i) =>
      `<button class="result-row" data-result="${i}"><span>${esc(x.name)}${x.admin1 ? ", " + esc(x.admin1) : ""}</span><span>${esc(x.country || "")}</span></button>`).join("");
    $$("[data-result]").forEach((b) => b.addEventListener("click", () => {
      const x = results[Number(b.dataset.result)];
      setLocation({ name: x.name + (x.country ? ", " + x.country : ""), lat: x.latitude, lon: x.longitude });
    }));
  } catch (e) {
    $("#search-results").innerHTML = "<p class='note error'>ইন্টারনেট সংযোগ পাওয়া যাচ্ছে না।</p>";
  }
}
$("#btn-gps").addEventListener("click", () => {
  if (!navigator.geolocation) { alert("এই ফোনে GPS পাওয়া যাচ্ছে না।"); return; }
  navigator.geolocation.getCurrentPosition(
    (pos) => setLocation({ name: "আমার অবস্থান (GPS)", lat: pos.coords.latitude, lon: pos.coords.longitude }),
    () => alert("অবস্থানের অনুমতি দেওয়া হয়নি। শহর খুঁজে বেছে নিন।"),
    { timeout: 15000 }
  );
});

function qibla(lat, lon) {
  const kaabaLat = 21.4225 * Math.PI / 180, kaabaLon = 39.8262 * Math.PI / 180;
  const phi = lat * Math.PI / 180, dLon = kaabaLon - lon * Math.PI / 180;
  const y = Math.sin(dLon), x = Math.cos(phi) * Math.tan(kaabaLat) - Math.sin(phi) * Math.cos(dLon);
  return Math.round((Math.atan2(y, x) * 180 / Math.PI + 360) % 360);
}
function fmtTime(t) {
  const m = String(t).match(/(\d{1,2}):(\d{2})/); if (!m) return t;
  let h = Number(m[1]); const min = m[2];
  const suffix = h >= 12 ? "PM" : "AM"; h = h % 12 || 12;
  return h + ":" + min + " " + suffix;
}
async function loadPrayer() {
  $("#qibla-deg").textContent = qibla(loc.lat, loc.lon) + "°"; const q2=$("#qibla-deg2"); if(q2) q2.textContent=qibla(loc.lat, loc.lon)+"° (উত্তর থেকে)"; updateQiblaArrow(lastHeading);
  const cacheKey = "prayer:" + loc.lat.toFixed(3) + "," + loc.lon.toFixed(3) + ":" + method + ":" + new Date().toDateString();
  const cached = store.get(cacheKey, null);
  if (cached) renderPrayer(cached);
  try {
    const ts = Math.floor(Date.now() / 1000);
    const r = await fetch(`https://api.aladhan.com/v1/timings/${ts}?latitude=${loc.lat}&longitude=${loc.lon}&method=${method}`);
    const d = await r.json();
    if (d && d.data) { store.set(cacheKey, d.data); renderPrayer(d.data); }
  } catch (e) {
    if (!cached) $("#prayer-list").innerHTML = "<p class='note error'>নামাজের সময় আনতে ইন্টারনেট লাগবে। সংযোগ দিয়ে আবার খুলুন।</p>";
  }
}
function renderPrayer(data) {
  todayTimings = data.timings;
  const h = data.date && data.date.hijri;
  if (h) $("#hijri-date").textContent = `${h.day} ${h.month.en} ${h.year} হিজরি`;
  $("#sehri-time").textContent = fmtTime(data.timings.Imsak || data.timings.Fajr);
  $("#iftar-time").textContent = fmtTime(data.timings.Maghrib);
  const today = new Date().toDateString();
  const checks = store.get("checkins:" + today, {});
  $("#prayer-list").innerHTML = PRAYERS.map(([key, bn]) => `
    <div class="prayer-row" data-prayer="${key}">
      <span>${bn}</span><span>${fmtTime(data.timings[key])}</span>
      ${key === "Sunrise" ? "<span></span>" : `<input type="checkbox" data-check="${key}" ${checks[key] ? "checked" : ""} aria-label="${bn} পড়া হয়েছে">`}
    </div>`).join("");
  $$("[data-check]").forEach((c) => c.addEventListener("change", () => {
    const cur = store.get("checkins:" + today, {}); cur[c.dataset.check] = c.checked;
    store.set("checkins:" + today, cur);
  }));
  tickCountdown();
}
function tickCountdown() {
  if (!todayTimings) return;
  const now = new Date();
  const order = ["Fajr", "Dhuhr", "Asr", "Maghrib", "Isha"];
  const names = { Fajr: "ফজর", Dhuhr: "যোহর", Asr: "আসর", Maghrib: "মাগরিব", Isha: "এশা" };
  let next = null;
  for (const key of order) {
    const m = String(todayTimings[key]).match(/(\d{1,2}):(\d{2})/);
    const t = new Date(now); t.setHours(Number(m[1]), Number(m[2]), 0, 0);
    if (t > now) { next = { key, t }; break; }
  }
  if (!next) {
    const m = String(todayTimings.Fajr).match(/(\d{1,2}):(\d{2})/);
    const t = new Date(now); t.setDate(t.getDate() + 1); t.setHours(Number(m[1]), Number(m[2]), 0, 0);
    next = { key: "Fajr", t };
  }
  $("#next-prayer").textContent = names[next.key] + " — " + fmtTime(todayTimings[next.key]);
  let diff = Math.floor((next.t - now) / 1000);
  const hh = Math.floor(diff / 3600), mm = Math.floor(diff % 3600 / 60), ss = diff % 60;
  $("#countdown").textContent = `${hh} ঘণ্টা ${mm} মিনিট ${ss} সেকেন্ড`;
  $$(".prayer-row").forEach((r) => r.classList.toggle("next", r.dataset.prayer === next.key));
}
setInterval(tickCountdown, 1000);

/* Ramadan countdown (estimated dates, moon-sighting dependent) */
(function ramadan() {
  const starts = ["2027-02-08", "2028-01-28", "2029-01-16", "2030-01-05", "2031-12-26"];
  const now = new Date(); now.setHours(0, 0, 0, 0);
  for (const s of starts) {
    const d = new Date(s + "T00:00:00");
    const days = Math.round((d - now) / 86400000);
    if (days >= 0 && days <= 40) { $("#ramadan-count").textContent = "রমজান চলছে / শুরু হতে যাচ্ছে 🌙"; return; }
    if (days > 40) {
      $("#ramadan-count").textContent = days + " দিন বাকি";
      $("#ramadan-note").textContent = `আনুমানিক শুরু: ${d.toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric" })} — চাঁদ দেখার উপর নির্ভরশীল, তারিখ 1 দিন এদিক-ওদিক হতে পারে।`;
      return;
    }
  }
  $("#ramadan-count").textContent = "—";
})();


/* ---------- Quran audio (Mishary Rashid Alafasy, internet required) ---------- */
let currentSurah = null;
function surahAudioUrl(n){ return `https://cdn.islamic.network/quran/audio-surah/128/ar.alafasy/${n}.mp3`; }
function ayahAudioUrl(globalNum){ return `https://cdn.islamic.network/quran/audio/128/ar.alafasy/${globalNum}.mp3`; }
const AYAH_OFFSET=[0, 7, 293, 493, 669, 789, 954, 1160, 1235, 1364, 1473, 1596, 1707, 1750, 1802, 1901, 2029, 2140, 2250, 2348, 2483, 2595, 2673, 2791, 2855, 2932, 3159, 3252, 3340, 3409, 3469, 3503, 3533, 3606, 3660, 3705, 3788, 3970, 4058, 4133, 4218, 4272, 4325, 4414, 4473, 4510, 4545, 4583, 4612, 4630, 4675, 4735, 4784, 4846, 4901, 4979, 5075, 5104, 5126, 5150, 5163, 5177, 5188, 5199, 5217, 5229, 5241, 5271, 5323, 5375, 5419, 5447, 5475, 5495, 5551, 5591, 5622, 5672, 5712, 5758, 5800, 5829, 5848, 5884, 5909, 5931, 5948, 5967, 5993, 6023, 6043, 6058, 6079, 6090, 6098, 6106, 6125, 6130, 6138, 6146, 6157, 6168, 6176, 6179, 6188, 6193, 6197, 6204, 6207, 6213, 6216, 6221, 6225, 6230];
function playAudio(src,label){
  const el=$("#quran-audio"); if(!el) return;
  el.src=src; $("#audio-status").textContent=label+" — লোড হচ্ছে… ইন্টারনেট লাগবে।";
  el.play().then(()=>{$("#audio-status").textContent=label+" চলছে 🎧";}).catch(()=>{$("#audio-status").textContent="অডিও চালু হয়নি। ইন্টারনেট সংযোগ দেখে আবার চাপ দিন।";});
}
document.addEventListener("DOMContentLoaded",()=>{});

/* ---------- Quran ---------- */
const SURAH_BN = ["আল-ফাতিহা","আল-বাকারা","আলে ইমরান","আন-নিসা","আল-মায়িদা","আল-আনআম","আল-আরাফ","আল-আনফাল","আত-তাওবা","ইউনুস","হুদ","ইউসুফ","আর-রাদ","ইবরাহীম","আল-হিজর","আন-নাহল","বনী ইসরাঈল","আল-কাহফ","মারইয়াম","ত্বা-হা","আল-আম্বিয়া","আল-হাজ্জ","আল-মুমিনুন","আন-নূর","আল-ফুরকান","আশ-শুআরা","আন-নামল","আল-কাসাস","আল-আনকাবুত","আর-রূম","লুকমান","আস-সাজদা","আল-আহযাব","সাবা","ফাতির","ইয়াসীন","আস-সাফফাত","সোয়াদ","আয-যুমার","গাফির","ফুসসিলাত","আশ-শূরা","আয-যুখরুফ","আদ-দুখান","আল-জাসিয়া","আল-আহকাফ","মুহাম্মদ","আল-ফাতহ","আল-হুজুরাত","কাফ","আয-যারিয়াত","আত-তূর","আন-নাজম","আল-কামার","আর-রাহমান","আল-ওয়াকিয়া","আল-হাদীদ","আল-মুজাদালা","আল-হাশর","আল-মুমতাহিনা","আস-সাফ","আল-জুমুআ","আল-মুনাফিকুন","আত-তাগাবুন","আত-তালাক","আত-তাহরীম","আল-মুলক","আল-কালাম","আল-হাক্কা","আল-মাআরিজ","নূহ","আল-জিন","আল-মুযযাম্মিল","আল-মুদ্দাসসির","আল-কিয়ামা","আল-ইনসান","আল-মুরসালাত","আন-নাবা","আন-নাযিয়াত","আবাসা","আত-তাকভীর","আল-ইনফিতার","আল-মুতাফফিফীন","আল-ইনশিকাক","আল-বুরুজ","আত-তারিক","আল-আলা","আল-গাশিয়া","আল-ফাজর","আল-বালাদ","আশ-শামস","আল-লাইল","আদ-দুহা","আশ-শারহ","আত-তীন","আল-আলাক","আল-কদর","আল-বাইয়্যিনা","আয-যালযালা","আল-আদিয়াত","আল-কারিয়া","আত-তাকাসুর","আল-আসর","আল-হুমাযা","আল-ফীল","কুরাইশ","আল-মাউন","আল-কাউসার","আল-কাফিরুন","আন-নাসর","আল-মাসাদ","আল-ইখলাস","আল-ফালাক","আন-নাস"];
const AYAH_COUNTS = [7,286,200,176,120,165,206,75,129,109,123,111,43,52,99,128,111,110,98,135,112,78,118,64,77,227,93,88,69,60,34,30,73,54,45,83,182,88,75,85,54,53,89,59,37,35,38,29,18,45,60,49,62,55,78,96,29,22,24,13,14,11,11,18,12,12,30,52,52,44,28,28,20,56,40,31,50,40,46,42,29,19,36,25,22,17,19,26,30,20,15,21,11,8,8,19,5,8,8,11,11,8,3,9,5,4,7,3,6,3,5,4,5,6];
let fontScale = store.get("fontScale", 1);

function renderSurahList(filter) {
  const q = (filter || "").trim();
  $("#surah-list").innerHTML = SURAH_BN.map((name, i) => {
    const n = i + 1;
    if (q && !(name.includes(q) || String(n) === q)) return "";
    const hasPron = window.PRONUNCIATION && window.PRONUNCIATION[String(n)];
    return `<button class="surah-row" data-surah="${n}"><span>${n}. সূরা ${name}${hasPron ? " 🔊" : ""}</span><span>${AYAH_COUNTS[i]} আয়াত</span></button>`;
  }).join("") || "<p class='note'>কোনো সূরা পাওয়া যায়নি।</p>";
  $$("[data-surah]").forEach((b) => b.addEventListener("click", () => openSurah(Number(b.dataset.surah))));
}
$("#surah-search").addEventListener("input", (e) => renderSurahList(e.target.value));

async function fetchSurah(n) {
  const key = "surah:" + n;
  const cached = store.get(key, null);
  if (cached) return cached;
  const r = await fetch(`https://api.alquran.cloud/v1/surah/${n}/editions/quran-uthmani,bn.bengali`);
  const d = await r.json();
  const arabic = d.data[0].ayahs, meaning = d.data[1].ayahs;
  const out = arabic.map((a, i) => ({ num: a.numberInSurah, arabic: a.text, meaning: meaning[i] ? meaning[i].text : "" }));
  store.set(key, out);
  return out;
}
async function openSurah(n, highlightAyah) {
  currentSurah=n;
  $("#reader").classList.remove("hidden");
  $("#reader-title").textContent = `${n}. সূরা ${SURAH_BN[n - 1]}`;
  $("#reader-body").innerHTML = "<p class='note'>লোড হচ্ছে… (প্রথমবার ইন্টারনেট লাগবে)</p>";
  $("#reader").scrollIntoView({ behavior: "smooth" });
  try {
    const ayahs = await fetchSurah(n);
    const pron = (window.PRONUNCIATION && window.PRONUNCIATION[String(n)]) || null;
    renderAyahs(n, ayahs, pron, 0);
    if (highlightAyah) {
      const el = document.getElementById("ayah-" + n + "-" + highlightAyah);
      if (el) el.scrollIntoView({ behavior: "smooth", block: "center" });
    }
  } catch (e) {
    $("#reader-body").innerHTML = "<p class='note error'>সূরা আনতে ইন্টারনেট লাগবে। সংযোগ দিয়ে আবার চেষ্টা করুন।</p>";
  }
}
function renderAyahs(surahNum, ayahs, pron, pronOffset) {
  const bookmark = store.get("bookmark", null);
  $("#reader-body").innerHTML = ayahs.map((a, i) => `
    <div class="ayah" id="ayah-${surahNum}-${a.num}" style="font-size:${fontScale}em">
      <span class="ayah-num">${a.num}</span>
      <button class="ayah-listen" data-listen="${surahNum}:${a.num}">🔊 শুনুন</button><button class="bookmark-btn" data-bookmark="${surahNum}:${a.num}" title="বুকমার্ক">${bookmark && bookmark.surah === surahNum && bookmark.ayah === a.num ? "🔖" : "🏷️"}</button>
      <div class="arabic">${esc(a.arabic)}</div>
      ${pron && pron[i + pronOffset] ? `<div class="pronunciation"><strong>উচ্চারণ:</strong> ${esc(pron[i + pronOffset])}</div>` : ""}
      <div class="meaning">${esc(a.meaning)}</div>
    </div>`).join("");
  $$("[data-bookmark]").forEach((b) => b.addEventListener("click", () => {
    const [s, a] = b.dataset.bookmark.split(":").map(Number);
    store.set("bookmark", { surah: s, ayah: a });
    alert(`বুকমার্ক সেভ হয়েছে: সূরা ${SURAH_BN[s - 1]}, আয়াত ${a}`);
  }));

  $$("[data-listen]").forEach((b)=>b.addEventListener("click",()=>{
    const [s,ay]=b.dataset.listen.split(":").map(Number);
    $$(".ayah").forEach(x=>x.classList.remove("playing"));
    const card=document.getElementById("ayah-"+s+"-"+ay); if(card) card.classList.add("playing");
    playAudio(ayahAudioUrl(AYAH_OFFSET[s-1]+ay), `সূরা ${SURAH_BN[s-1]}, আয়াত ${ay}`);
  }));
}
$("#btn-audio-play").addEventListener("click",()=>{ if(currentSurah) playAudio(surahAudioUrl(currentSurah), `সূরা ${SURAH_BN[currentSurah-1]} পুরো তিলাওয়াত`); });
$("#btn-audio-stop").addEventListener("click",()=>{ const el=$("#quran-audio"); el.pause(); el.removeAttribute("src"); el.load(); $("#audio-status").textContent="অডিও বন্ধ করা হয়েছে।"; });
$$("[data-special]").forEach((b) => b.addEventListener("click", async () => {
  const spec = b.dataset.special;
  currentSurah=2;
  $("#reader").classList.remove("hidden");
  $("#reader-title").textContent = spec === "2:255" ? "আয়াতুল কুরসি (সূরা আল-বাকারা, আয়াত 255)" : "সূরা আল-বাকারার শেষ 2 আয়াত (285-286)";
  $("#reader-body").innerHTML = "<p class='note'>লোড হচ্ছে…</p>";
  $("#reader").scrollIntoView({ behavior: "smooth" });
  try {
    const all = await fetchSurah(2);
    if (spec === "2:255") {
      const pron = window.PRONUNCIATION && window.PRONUNCIATION["2:255"];
      renderAyahs(2, [all[254]], pron, 0);
    } else {
      const p285 = (window.PRONUNCIATION && window.PRONUNCIATION["2:285"]) || [];
      const p286 = (window.PRONUNCIATION && window.PRONUNCIATION["2:286"]) || [];
      renderAyahs(2, [all[284], all[285]], [p285[0], p286[0]], 0);
    }
  } catch (e) {
    $("#reader-body").innerHTML = "<p class='note error'>ইন্টারনেট লাগবে। সংযোগ দিয়ে আবার চেষ্টা করুন।</p>";
  }
}));
$("#btn-bookmark").addEventListener("click", () => {
  const bm = store.get("bookmark", null);
  if (!bm) { alert("এখনো কোনো বুকমার্ক নেই। আয়াতের পাশের 🏷️ বোতামে চাপ দিয়ে বুকমার্ক করুন।"); return; }
  openSurah(bm.surah, bm.ayah);
});
$("#btn-close-reader").addEventListener("click", () => $("#reader").classList.add("hidden"));
$("#font-plus").addEventListener("click", () => { fontScale = Math.min(1.6, fontScale + 0.1); store.set("fontScale", fontScale); applyFont(); });
$("#font-minus").addEventListener("click", () => { fontScale = Math.max(0.8, fontScale - 0.1); store.set("fontScale", fontScale); applyFont(); });
function applyFont() { $$(".ayah").forEach((el) => el.style.fontSize = fontScale + "em"); }

/* ---------- Duas ---------- */
let duaCategory = "সব";
function renderDuas() {
  const data = window.DUAS_DATA || [];
  const cats = ["সব", ...new Set(data.map((d) => d.category))];
  $("#dua-categories").innerHTML = cats.map((c) => `<button class="chip ${c === duaCategory ? "active" : ""}" data-dua-cat="${esc(c)}">${esc(c)}</button>`).join("");
  $$("[data-dua-cat]").forEach((b) => b.addEventListener("click", () => { duaCategory = b.dataset.duaCat; renderDuas(); }));
  const q = $("#dua-search").value.trim();
  const list = data.filter((d) => (duaCategory === "সব" || d.category === duaCategory) &&
    (!q || d.title.includes(q) || d.meaning.includes(q) || d.pronunciation.includes(q)));
  $("#dua-list").innerHTML = list.map((d) => `
    <div class="dua">
      <h3>${esc(d.title)}</h3>
      <div class="arabic">${esc(d.arabic)}</div>
      <div class="pronunciation"><strong>উচ্চারণ:</strong> ${esc(d.pronunciation)}</div>
      <div class="meaning"><strong>অর্থ:</strong> ${esc(d.meaning)}</div>
      <div class="source">সূত্র: ${esc(d.source)}</div>
    </div>`).join("") || "<p class='note'>কোনো দোয়া পাওয়া যায়নি।</p>";
}
$("#dua-search").addEventListener("input", renderDuas);

/* ---------- Hadith ---------- */
let hadithCategory = "সব";
function hadithCard(h) {
  return `<div class="hadith"><div class="meaning">${esc(h.text)}</div><div class="source">সূত্র: ${esc(h.source)}</div></div>`;
}
function renderHadith() {
  const data = window.HADITH_DATA || [];
  $("#hadith-count").textContent = `মোট ${data.length}টি ছোট হাদিস বাংলা অনুবাদ ও সূত্রসহ অ্যাপের ভেতরেই আছে — ইন্টারনেট ছাড়াও পড়া যাবে।`;
  const cats = ["সব", ...new Set(data.map((h) => h.category))];
  $("#hadith-categories").innerHTML = cats.map((c) => `<button class="chip ${c === hadithCategory ? "active" : ""}" data-hadith-cat="${esc(c)}">${esc(c)}</button>`).join("");
  $$("[data-hadith-cat]").forEach((b) => b.addEventListener("click", () => { hadithCategory = b.dataset.hadithCat; renderHadith(); }));
  const q = $("#hadith-search").value.trim();
  const list = data.filter((h) => (hadithCategory === "সব" || h.category === hadithCategory) && (!q || h.text.includes(q)));
  $("#hadith-list").innerHTML = list.slice(0, 200).map(hadithCard).join("") || "<p class='note'>কোনো হাদিস পাওয়া যায়নি।</p>";
}
$("#hadith-search").addEventListener("input", renderHadith);
(function dailyHadith() {
  const data = window.HADITH_DATA || [];
  if (!data.length) return;
  const day = Math.floor(Date.now() / 86400000);
  $("#daily-hadith").innerHTML = hadithCard(data[day % data.length]);
})();

/* ---------- Tasbih ---------- */
const TASBIH_WORDS = ["সুবহানাল্লাহ", "আলহামদুলিল্লাহ", "আল্লাহু আকবার", "লা ইলাহা ইল্লাল্লাহ", "আস্তাগফিরুল্লাহ", "দরুদ শরীফ"];
let tasbih = store.get("tasbih", { word: TASBIH_WORDS[0], count: 0, target: 33 });
function renderTasbih() {
  $("#tasbih-presets").innerHTML = TASBIH_WORDS.map((w) =>
    `<button class="chip ${w === tasbih.word ? "active" : ""}" data-word="${esc(w)}">${esc(w)}</button>`).join("");
  $$("[data-word]").forEach((b) => b.addEventListener("click", () => {
    tasbih.word = b.dataset.word; tasbih.count = 0; store.set("tasbih", tasbih); renderTasbih();
  }));
  $("#tasbih-word").textContent = tasbih.word;
  $("#tasbih-count").textContent = tasbih.count;
  $("#tasbih-target-label").textContent = tasbih.target;
}
$("#tasbih-btn").addEventListener("click", () => {
  tasbih.count++;
  if (navigator.vibrate) navigator.vibrate(tasbih.count >= tasbih.target ? [100, 60, 100] : 25);
  if (tasbih.count >= tasbih.target) alert(`${tasbih.target} বার পূর্ণ হয়েছে, আলহামদুলিল্লাহ।`);
  store.set("tasbih", tasbih); renderTasbih();
});
$$("[data-target]").forEach((b) => b.addEventListener("click", () => {
  tasbih.target = Number(b.dataset.target); store.set("tasbih", tasbih); renderTasbih();
}));
$("#tasbih-reset").addEventListener("click", () => { tasbih.count = 0; store.set("tasbih", tasbih); renderTasbih(); });

/* ---------- 99 Names ---------- */
function renderNames() {
  const data = window.NAMES99 || [];
  const q = $("#names-search").value.trim();
  $("#names-list").innerHTML = data.map((n, i) => ({ n, i }))
    .filter(({ n }) => !q || n.pronunciation.includes(q) || n.meaning.includes(q))
    .map(({ n, i }) => `<div class="name-card"><div class="note">${i + 1}</div><div class="arabic">${esc(n.arabic)}</div><div><strong>${esc(n.pronunciation)}</strong></div><div class="note">${esc(n.meaning)}</div></div>`)
    .join("") || "<p class='note'>কোনো নাম পাওয়া যায়নি।</p>";
}
$("#names-search").addEventListener("input", renderNames);


/* ---------- Qibla compass ---------- */
let lastHeading=null;
function updateQiblaArrow(heading){
  const arrow=$("#qibla-arrow"); if(!arrow) return;
  const target=qibla(loc.lat,loc.lon);
  if(heading==null){ arrow.style.transform=`rotate(${target-90}deg)`; return; }
  arrow.style.transform=`rotate(${target-heading-90}deg)`;
}
function onOrientation(e){
  let heading=null;
  if(typeof e.webkitCompassHeading==="number") heading=e.webkitCompassHeading;
  else if(e.absolute && typeof e.alpha==="number") heading=(360-e.alpha)%360;
  else if(typeof e.alpha==="number") heading=(360-e.alpha)%360;
  if(heading==null) return;
  lastHeading=heading; updateQiblaArrow(heading);
  $("#qibla-status").textContent=`কম্পাস চলছে। ফোন ঘোরান — তীর কেবলার দিকে থাকবে। আপনার দিক: ${Math.round(heading)}°, কেবলা: ${qibla(loc.lat,loc.lon)}°`;
}
$("#btn-qibla").addEventListener("click",async()=>{
  try{
    if(window.DeviceOrientationEvent && typeof DeviceOrientationEvent.requestPermission==="function"){
      const r=await DeviceOrientationEvent.requestPermission();
      if(r!=="granted"){ $("#qibla-status").textContent="কম্পাসের অনুমতি দেওয়া হয়নি। অনুমতি দিয়ে আবার চেষ্টা করুন।"; return; }
    }
    window.addEventListener("deviceorientationabsolute",onOrientation,true);
    window.addEventListener("deviceorientation",onOrientation,true);
    $("#qibla-status").textContent="কম্পাস চালু হয়েছে। ফোন সমান করে ধীরে ঘোরান। না নড়লে এই ফোনে কম্পাস সেন্সর নেই/বন্ধ — তখন কোণ দেখে দিক ঠিক করুন।";
  }catch(err){ $("#qibla-status").textContent="কম্পাস চালু করা যায়নি। কোণ দেখে কেবলার দিক ঠিক করুন।"; }
});
updateQiblaArrow(null);

/* ---------- Init ---------- */
loadPrayer();
renderSurahList("");
renderDuas();
renderHadith();
renderTasbih();
renderNames();
