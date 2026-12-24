"use strict";
// Runs inside Madrasati, from the saved bookmark, in the student's own signed-in browser.
// Read-only: it loads the two list pages and never opens, starts or submits anything.
async function checkMadrasati(site) {
  const HOME = "https://schools.madrasati.sa/";
  if (location.origin + "/" !== HOME) { location.href = HOME; return; }
  const clean = e => (e ? e.textContent : "").replace(/\s+/g, " ").trim();
  const link = (doc, path) => {
    const a = [...doc.querySelectorAll("a[href]")].find(x => new URL(x.getAttribute("href"), HOME).pathname === path);
    return a && new URL(a.getAttribute("href"), HOME);
  };
  const load = async url => {
    const r = await fetch(url, { credentials: "same-origin" });
    if (!r.ok) throw new Error("HTTP " + r.status);
    return new DOMParser().parseFromString(await r.text(), "text/html");
  };
  const read = async (kind, url) => {
    url.searchParams.set("searchByStatus", "Current");
    const items = [], queue = [url.href], done = new Set(), seen = new Set();
    while (queue.length && done.size < 10) {
      const at = queue.shift();
      if (done.has(at)) continue;
      done.add(at);
      const doc = await load(at);
      const cards = [...doc.querySelectorAll(".dga-defualt-card")].filter(c => c.querySelector("h4"));
      if (!cards.length && !doc.querySelector(".no-lessons-card")) throw new Error("layout");
      for (const c of cards) {
        const path = clean(c.querySelector("p")), parts = path.split(" - ").map(x => x.trim());
        const i = parts.indexOf("مقررات العام الدراسي");
        const id = c.querySelector("button[id]")?.id, info = id && doc.getElementById("InfoDiv" + id);
        const same = id || clean(c.querySelector("h4")) + "|" + path;
        if (seen.has(same)) continue;
        seen.add(same);
        const row = info && [...info.querySelectorAll(".row")].find(r => clean(r.querySelector("h6")).includes("نهاية"));
        items.push({ kind, title: clean(c.querySelector("h4")), subject: (i >= 0 && parts[i + 1]) || path,
                     end: row ? clean(row.querySelector(".text-break")) : "", left: clean(c.querySelector(".badge-timeago")) });
      }
      for (const a of doc.querySelectorAll(".pagination a[href]")) {
        const u = new URL(a.getAttribute("href"), at);
        if (u.origin === url.origin && u.pathname === url.pathname && u.search) queue.push(u.href);
      }
    }
    return items;
  };
  const box = document.createElement("div");
  box.textContent = "جاري الفحص…";
  box.style.cssText = "position:fixed;inset:0;z-index:2147483647;display:flex;align-items:center;justify-content:center;background:#0b6b4a;color:#fff;font:700 24px system-ui";
  const assignments = link(document, "/Student/Home/Assignments"), types = link(document, "/Student/Home/ExamType");
  if (!assignments || !types) { alert("سجل دخولك في مدرستي أول، وبعدها اضغط «فحص» مرة ثانية."); return; }
  document.body.append(box);
  try {
    const exams = link(await load(types.href), "/Student/Home/Exams");
    if (!exams) throw new Error("layout");
    const items = (await Promise.all([read("واجب", assignments), read("اختبار", exams)])).flat();
    const bytes = new TextEncoder().encode(JSON.stringify({ agent: "madrasati", at: Date.now(), items }));
    let text = "";
    for (const b of bytes) text += String.fromCharCode(b);
    location.href = site + "#r=" + encodeURIComponent(btoa(text));
  } catch (e) {
    box.remove();
    alert("فشل الفحص، فلا تعتمد على أنه ما عندك شيء. حدّث الصفحة وجرب مرة ثانية. (" + e.message + ")");
  }
}

const AGENTS = [
  { id: "madrasati", name: "مدرستي", about: "الواجبات واختباراتي", open: "https://schools.madrasati.sa/",
    hint: "بيفتح مدرستي. بعدها افتح الإشارات واضغط «فحص»، وترجع هنا بالنتيجة." },
];
const $ = (s, e = document) => e.querySelector(s);
const here = location.origin + location.pathname;
const stored = id => { try { return JSON.parse(localStorage.getItem("agent:" + id)); } catch { return null; } };

function receive() {
  const packed = new URLSearchParams(location.hash.slice(1)).get("r");
  if (!packed) return;
  history.replaceState(null, "", here);
  try {
    const d = JSON.parse(new TextDecoder().decode(Uint8Array.from(atob(packed), c => c.charCodeAt(0))));
    if (AGENTS.some(a => a.id === d.agent) && Number.isFinite(d.at) && Array.isArray(d.items))
      localStorage.setItem("agent:" + d.agent, JSON.stringify({ at: d.at, items: d.items }));
  } catch { /* not a result */ }
}
function when(ms) {
  const d = new Date(ms), start = x => new Date(x.getFullYear(), x.getMonth(), x.getDate());
  const gap = Math.round((start(new Date()) - start(d)) / 864e5);
  const date = gap === 0 ? "اليوم" : gap === 1 ? "أمس" : d.toLocaleDateString("ar-u-ca-gregory-nu-latn", { day: "numeric", month: "long" });
  return date + "، " + d.toLocaleTimeString("ar-u-nu-latn", { hour: "numeric", minute: "2-digit" });
}
function render() {
  $("#agents").replaceChildren(...AGENTS.map(a => {
    const e = $("#agent").content.cloneNode(true), r = stored(a.id), n = r?.items.length;
    $("h2", e).textContent = a.name;
    $(".about", e).textContent = a.about;
    $(".badge", e).textContent = !r ? "ما فحص بعد" : n ? "عندك " + n : "تمام";
    $(".badge", e).classList.toggle("warn", !r || n > 0);
    $(".summary", e).textContent = !r ? "سوِّ التجهيز تحت، ثم ابدأ أول فحص." : n ? "عندك واجبات أو اختبارات حالية:" : "ما عندك واجبات ولا اختبارات حالية.";
    for (const i of r?.items || []) {
      const li = document.createElement("li"), t = document.createElement("strong");
      t.textContent = i.title; li.append(t);
      for (const line of [i.kind + " · " + i.subject, i.end ? "ينتهي: " + i.end : i.left]) {
        if (!line) continue;
        const s = document.createElement("span"); s.textContent = line; li.append(s);
      }
      $("ul", e).append(li);
    }
    $(".go", e).textContent = "افحص الآن"; $(".go", e).href = a.open;
    $(".hint", e).textContent = a.hint;
    $(".last", e).textContent = "آخر فحص: " + (r ? when(r.at) : "—");
    return e;
  }));
}
const bookmark = "javascript:" + encodeURIComponent("(" + checkMadrasati + ")(" + JSON.stringify(here) + ")");
$("#copy").onclick = async () => {
  try { await navigator.clipboard.writeText(bookmark); $("#copy").textContent = "انتسخ ✓"; }
  catch { const c = $("#code"); c.hidden = false; c.value = bookmark; c.focus(); c.select(); $("#copy").textContent = "حدد الكل وانسخ من تحت"; }
};
receive();
render();
$("#setup").open = !AGENTS.some(a => stored(a.id));
addEventListener("hashchange", () => { receive(); render(); });