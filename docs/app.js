// Casal Learning: only videos from parent-approved channels. No recommendations, no autoplay, no comments.
const app = document.getElementById("app");
const I18N = {
  en: { tagline:"Learn it. Make it.", search:"Search videos…", all:"All", newWeek:"✨ New this week", latest:"✨ Latest from every channel",
        results:"Results", recent:"Most recent", videos:"videos", more:"Show more", seeAll:"See all", none:"No videos match.",
        blocked:"That video isn't on the approved list.", back:"Back", allVideos:"← All videos", done:"✅ All done!", backVideos:"Back to videos" },
  es: { tagline:"Apréndelo. Créalo.", search:"Buscar videos…", all:"Todos", newWeek:"✨ Nuevos esta semana", latest:"✨ Lo último de cada canal",
        results:"Resultados", recent:"Más recientes", videos:"videos", more:"Ver más", seeAll:"Ver los", none:"Ningún video coincide.",
        blocked:"Ese video no está en la lista aprobada.", back:"Volver", allVideos:"← Todos los videos", done:"✅ ¡Terminaste!", backVideos:"Volver a los videos" }
};
let lang = localStorage.getItem("lang") || "en";
const T = k => I18N[lang][k];
function setLang(l) { lang = l; localStorage.setItem("lang", l); document.documentElement.lang = l; paintLang(); route(); }
function paintLang() { const b = document.getElementById("lang"); if (b) b.textContent = lang === "en" ? "Español" : "English"; }

let catalog = null, player = null;
const allowed = new Map(); // videoId -> {video, channel}

const esc = s => String(s).replace(/[&<>"']/g, c => ({ "&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;" }[c]));
const fmt = s => { const h = Math.floor(s/3600), m = Math.floor(s%3600/60), x = s%60;
  return (h ? h + ":" + String(m).padStart(2,"0") : m) + ":" + String(x).padStart(2,"0"); };

async function load() {
  const r = await fetch("catalog.json?t=" + Date.now());
  catalog = await r.json();
  for (const ch of catalog.channels) for (const v of ch.videos) allowed.set(v.id, { video: v, channel: ch });
  route();
}

function stopPlayer() { if (player && player.destroy) { try { player.destroy(); } catch {} } player = null; }

function route() {
  stopPlayer();
  const [, page, id] = location.hash.split("/");
  if (page === "c") return showHome(id);
  if (page === "v") return showVideo(id);
  showHome();
}

let homeQuery = "", shown = 48;
function showHome(chId) {
  const chans = catalog.channels;
  const sel = chans.find(c => c.id === chId) || null;
  const all = chans.flatMap(c => c.videos.map(v => ({ ...v, ch: c })))
                   .sort((x, y) => y.published.localeCompare(x.published));
  app.innerHTML = `<h1 style="margin-bottom:16px">${T("tagline")}</h1>
    <input type="search" id="q" placeholder="${T("search")}" value="${esc(homeQuery)}">
    <div class="chips"><a class="chip ${sel ? "" : "on"}" href="#/">${T("all")}</a>` +
    chans.map(c => `<a class="chip ${sel && sel.id === c.id ? "on" : ""}" href="#/c/${c.id}">${esc(c.title)}</a>`).join("") +
    `</div><h2 id="count"></h2><div class="grid" id="vids"></div><div id="more"></div>`;
  const card = v => `<a class="card" href="#/v/${v.id}">
      <img loading="lazy" src="${esc(v.thumb)}" alt=""><div class="t">${esc(v.title)}</div>
      <div class="m">${esc(v.ch.title)} · ${fmt(v.duration)} · ${v.published}</div></a>`;
  const row = (title, link, vids) => `<section class="row"><div class="rowhead"><h2>${title}</h2>${link}</div>
      <div class="shelf">${vids.map(card).join("")}</div></section>`;
  const drawRows = () => {
    const weekAgo = new Date(Date.now() - 7 * 864e5).toISOString().slice(0, 10);
    const fresh = chans.flatMap(c => c.videos.filter(v => v.published >= weekAgo).slice(0, 2).map(v => ({ ...v, ch: c })))
                       .sort((x, y) => y.published.localeCompare(x.published));
    const latest = fresh.length ? fresh : chans.flatMap(c => c.videos.slice(0, 2).map(v => ({ ...v, ch: c })))
                       .sort((x, y) => y.published.localeCompare(x.published));
    let html = row(fresh.length ? T("newWeek") : T("latest"), "", latest);
    for (const c of chans)
      html += row(esc(c.title), `<a class="seeall" href="#/c/${c.id}">${T("seeAll")} ${c.videos.length} →</a>`,
                  c.videos.slice(0, 10).map(v => ({ ...v, ch: c })));
    document.getElementById("count").textContent = "";
    document.getElementById("vids").className = "";
    document.getElementById("vids").innerHTML = html;
    document.getElementById("more").innerHTML = "";
  };
  const draw = () => {
    const words = homeQuery.toLowerCase().split(/\s+/).filter(Boolean);
    if (!sel && !words.length) return drawRows();
    document.getElementById("vids").className = "grid";
    const list = all.filter(v => (!sel || v.ch.id === sel.id) && words.every(w => v.title.toLowerCase().includes(w)));
    document.getElementById("count").textContent = (words.length ? T("results") : T("recent")) + ` · ${list.length} ${T("videos")}`;
    document.getElementById("vids").innerHTML = list.slice(0, shown).map(v => `<a class="card" href="#/v/${v.id}">
      <img loading="lazy" src="${esc(v.thumb)}" alt=""><div class="t">${esc(v.title)}</div>
      <div class="m">${esc(v.ch.title)} · ${fmt(v.duration)} · ${v.published}</div></a>`).join("") || `<p class="muted">${T("none")}</p>`;
    document.getElementById("more").innerHTML = list.length > shown ? `<button id="mb" style="margin:20px auto;display:block">${T("more")}</button>` : "";
    const mb = document.getElementById("mb"); if (mb) mb.onclick = () => { shown += 48; draw(); };
  };
  document.getElementById("q").addEventListener("input", e => { homeQuery = e.target.value; shown = 48; draw(); });
  draw();
}

function showVideo(id) {
  const hit = allowed.get(id);
  if (!hit) { app.innerHTML = `<p class="muted">${T("blocked")}</p><a class="btn" href="#/">${T("back")}</a>`; return; }
  const { video, channel } = hit;
  app.innerHTML = `<a class="back" href="#/">${T("allVideos")}</a>
    <div class="player" id="wrap"><div id="yt"></div></div><h1 style="margin-top:16px">${esc(video.title)}</h1>`;
  // Plain iframe + postMessage (no youtube.com/iframe_api script, which Family Safety would block).
  const params = new URLSearchParams({ enablejsapi: 1, rel: 0, autoplay: 0, loop: 0, iv_load_policy: 3,
                                       playsinline: 1, fs: 1, origin: location.origin });
  const f = document.createElement("iframe");
  f.src = `https://www.youtube-nocookie.com/embed/${id}?${params}`;
  f.allow = "encrypted-media; picture-in-picture; fullscreen";
  f.referrerPolicy = "strict-origin-when-cross-origin";
  f.allowFullscreen = true;
  f.addEventListener("load", () => f.contentWindow.postMessage(JSON.stringify({ event: "listening", id: 1 }), "*"));
  document.getElementById("yt").replaceWith(f);
  player = { destroy: () => window.removeEventListener("message", onMsg) };
  function onMsg(e) {
    if (e.source !== f.contentWindow) return;
    let d; try { d = typeof e.data === "string" ? JSON.parse(e.data) : e.data; } catch { return; }
    const state = d && d.info && d.info.playerState;
    if (state === 0) {   // ended: cover YouTube's end-screen suggestions
      stopPlayer();
      document.getElementById("wrap").innerHTML =
        `<div class="done">${T("done")}<a class="btn" href="#/">${T("backVideos")}</a></div>`;
    }
  }
  window.addEventListener("message", onMsg);
}

window.addEventListener("hashchange", route);
document.documentElement.lang = lang; paintLang();
document.getElementById("lang").onclick = () => setLang(lang === "en" ? "es" : "en");
load();
