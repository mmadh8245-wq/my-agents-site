"use strict";
const AGENTS = [
  { id: "madrasati", name: "مدرستي", about: "الواجبات واختباراتي",
    auto: "كل يوم الساعة 4 العصر من اللابتوب. إذا كان مطفيًا، يفحص بعد ما تشغله. إذا نزل شيء جديد يوصلك على تيليجرام، ومنه تفتح النتيجة هنا." },
];
const $ = (s, e = document) => e.querySelector(s);
const here = location.origin + location.pathname;
const get = (k, fallback) => { try { return JSON.parse(localStorage.getItem(k)) ?? fallback; } catch { return fallback; } };
const put = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch { memory[k] = v; } };
const memory = {};
const make = (tag, text) => { const e = document.createElement(tag); e.textContent = text; return e; };
const validItem = i => i && ["kind", "title", "subject", "end", "left"].every(k => typeof i[k] === "string");

// Newest first. "agent:<id>" is the single result kept by the first version of this site.
function runs(id) {
  const saved = memory["runs:" + id] || get("runs:" + id, null);
  if (Array.isArray(saved)) return saved;
  const old = get("agent:" + id, null);
  return old && Array.isArray(old.items) ? [old] : [];
}
const drafts = () => { const d = memory.drafts || get("drafts", []); return Array.isArray(d) ? d : []; };

function receive() {
  const packed = new URLSearchParams(location.hash.slice(1)).get("r");
  if (!packed) return;
  let target = "#a=" + AGENTS[0].id;
  try {
    const d = JSON.parse(new TextDecoder().decode(Uint8Array.from(atob(packed), c => c.charCodeAt(0))));
    if (AGENTS.some(a => a.id === d.agent) && Number.isFinite(d.at) && Array.isArray(d.items) && d.items.every(validItem)) {
      const run = { at: d.at, auto: d.auto === true, items: d.items };
      put("runs:" + d.agent, [run, ...runs(d.agent).filter(r => r.at !== d.at)].sort((a, b) => b.at - a.at).slice(0, 30));
      target = "#a=" + d.agent;
    }
  } catch { /* not a result */ }
  history.replaceState(null, "", here + target);
}
function when(ms) {
  const d = new Date(ms), start = x => new Date(x.getFullYear(), x.getMonth(), x.getDate());
  const gap = Math.round((start(new Date()) - start(d)) / 864e5);
  const date = gap === 0 ? "اليوم" : gap === 1 ? "أمس" : d.toLocaleDateString("ar-u-ca-gregory-nu-latn", { day: "numeric", month: "long" });
  return date + "، " + d.toLocaleTimeString("ar-u-nu-latn", { hour: "numeric", minute: "2-digit" });
}
function badge(e, r) {
  e.textContent = !r ? "ما فيه نتيجة" : r.items.length ? "عندك " + r.items.length : "تمام";
  e.classList.toggle("warn", !r || r.items.length > 0);
}
async function copy(button, text) {
  try { await navigator.clipboard.writeText(text); button.textContent = "انتسخ ✓"; }
  catch { button.textContent = "ما انتسخ، انسخ النص يدويًا"; }
}

function agentPage(a) {
  const e = $("#t-agent").content.cloneNode(true), all = runs(a.id), r = all[0];
  $("h1", e).textContent = a.name;
  $(".about", e).textContent = a.about + (r ? " · آخر فحص: " + when(r.at) : "");
  badge($(".badge", e), r);
  $(".summary", e).textContent = !r ? "ما وصلت نتيجة هنا للحين. اضغط «افتح في وكلائي» في رسالة تيليجرام وتطلع لك." : r.items.length ? "عندك واجبات أو اختبارات حالية:" : "ما عندك واجبات ولا اختبارات حالية.";
  for (const i of r?.items || []) {
    const li = document.createElement("li");
    li.append(make("strong", i.title), make("span", i.kind + " · " + i.subject));
    if (i.end || i.left) li.append(make("span", i.end ? "ينتهي: " + i.end : i.left));
    $(".items", e).append(li);
  }
  $(".auto", e).textContent = a.auto;
  for (const x of all) {
    const li = document.createElement("li");
    li.append(make("span", when(x.at) + (x.auto ? " · تلقائي" : "")), make("span", x.items.length ? "عندك " + x.items.length : "ما فيه شيء"));
    $(".log", e).append(li);
  }
  if (!r) $(".log", e).append(make("li", "ما فيه فحوصات للحين."));
  return e;
}
function draftPage(d) {
  const e = $("#t-draft").content.cloneNode(true);
  $("h1", e).textContent = d.name;
  $(".summary", e).textContent = d.task + (d.time ? "\nالوقت: " + d.time : "");
  const b = $(".copyreq", e);
  b.onclick = () => copy(b, `أبي وكيل جديد في موقع وكلائي\nالاسم: ${d.name}\nالمهمة: ${d.task}\nالوقت: ${d.time || "غير محدد"}`);
  $(".remove", e).onclick = () => {
    if (!confirm("تحذف طلب «" + d.name + "»؟")) return;
    save("drafts", drafts().filter(x => x.id !== d.id)); location.hash = "a=" + AGENTS[0].id;
  };
  return e;
}
function save(k, v) { memory[k] = v; put(k, v); }
function newPage() {
  const e = $("#t-new").content.cloneNode(true);
  $("form", e).onsubmit = ev => {
    ev.preventDefault();
    const f = new FormData(ev.target), text = k => f.get(k).trim();
    if (!text("name") || !text("task")) return;
    const d = { id: "d" + Date.now(), name: text("name"), task: text("task"), time: text("time") };
    save("drafts", [...drafts(), d]); location.hash = "a=" + d.id;
  };
  return e;
}
function menu(open) {
  document.body.classList.toggle("open", open);
  $("#shade").hidden = !open;
  $("#menu").setAttribute("aria-expanded", open);
}
function render() {
  const q = new URLSearchParams(location.hash.slice(1)), isNew = q.has("new"), id = q.get("a");
  const draft = drafts().find(d => d.id === id), agent = AGENTS.find(a => a.id === id) || AGENTS[0];
  const current = isNew ? null : (draft || agent).id;
  $("#list").replaceChildren(...[...AGENTS, ...drafts()].map(x => {
    const li = document.createElement("li"), a = document.createElement("a"), tag = make("span", "");
    a.href = "#a=" + x.id;
    if (x.id === current) a.setAttribute("aria-current", "page");
    tag.className = "badge";
    if (AGENTS.includes(x)) badge(tag, runs(x.id)[0]); else { tag.textContent = "طلب"; tag.classList.add("warn"); }
    a.append(make("span", x.name), tag); li.append(a);
    return li;
  }));
  $(".new").toggleAttribute("aria-current", isNew);
  $("#where").textContent = isNew ? "وكيل جديد" : (draft || agent).name;
  $("#page").replaceChildren(isNew ? newPage() : draft ? draftPage(draft) : agentPage(agent));
}
$("#menu").onclick = () => { menu(!document.body.classList.contains("open")); if (document.body.classList.contains("open")) $("#side a").focus(); };
$("#shade").onclick = () => menu(false);
$("#side").onclick = e => { if (e.target.closest("a")) menu(false); };
addEventListener("keydown", e => { if (e.key === "Escape" && document.body.classList.contains("open")) { menu(false); $("#menu").focus(); } });
addEventListener("hashchange", () => { receive(); render(); scrollTo(0, 0); $("#page").focus({ preventScroll: true }); });
receive();
render();
