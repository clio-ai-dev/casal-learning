// Casal Learning: only videos from parent-approved channels. No recommendations, no autoplay, no comments.
const app = document.getElementById("app");
const I18N = {
  en: { tagline:"Learn it. Make it.", search:"Search videos…", all:"All", newWeek:"✨ New this week", latest:"✨ Latest from every channel",
        results:"Results", recent:"Most recent", videos:"videos", more:"Show more", seeAll:"See all", none:"No videos match.",
        blocked:"That video isn't on the approved list.", back:"Back", allVideos:"← All videos", done:"✅ All done!", backVideos:"Back to videos", tabVideos:"Videos", tabPlaylists:"Playlists", lessons:"lessons", next:"Next lesson ▶", backChannel:"←" },
  es: { tagline:"Apréndelo. Créalo.", search:"Buscar videos…", all:"Todos", newWeek:"✨ Nuevos esta semana", latest:"✨ Lo último de cada canal",
        results:"Resultados", recent:"Más recientes", videos:"videos", more:"Ver más", seeAll:"Ver los", none:"Ningún video coincide.",
        blocked:"Ese video no está en la lista aprobada.", back:"Volver", allVideos:"← Todos los videos", done:"✅ ¡Terminaste!", backVideos:"Volver a los videos", tabVideos:"Videos", tabPlaylists:"Listas", lessons:"lecciones", next:"Siguiente lección ▶", backChannel:"←" }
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
  if (page === "c") return showHome(id, location.hash.split("/")[3]);
  if (page === "p") return showPlaylist(id);
  if (page === "v") return showVideo(id, location.hash.split("/")[3]);
  showHome();
}

let homeQuery = "", shown = 48;
function showHome(chId, tab) {
  const chans = catalog.channels;
  const sel = chans.find(c => c.id === chId) || null;
  const all = chans.flatMap(c => c.videos.map(v => ({ ...v, ch: c })))
                   .sort((x, y) => y.published.localeCompare(x.published));
  app.innerHTML = `<h1 style="margin-bottom:16px">${T("tagline")}</h1>
    <input type="search" id="q" placeholder="${T("search")}" value="${esc(homeQuery)}">
    <div class="chips"><a class="chip ${sel ? "" : "on"}" href="#/">${T("all")}</a>` +
    chans.map(c => `<a class="chip ${sel && sel.id === c.id ? "on" : ""}" href="#/c/${c.id}">${esc(c.title)}</a>`).join("") +
    `</div>${sel && (sel.playlists || []).length ? `<div class="tabs"><a class="tab ${tab === "pl" ? "" : "on"}" href="#/c/${sel.id}">${T("tabVideos")}</a><a class="tab ${tab === "pl" ? "on" : ""}" href="#/c/${sel.id}/pl">${T("tabPlaylists")} (${sel.playlists.length})</a></div>` : ""}<h2 id="count"></h2><div class="grid" id="vids"></div><div id="more"></div>`;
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
    if (sel && tab === "pl" && !words.length) {
      document.getElementById("vids").className = "grid";
      document.getElementById("count").textContent = "";
      document.getElementById("more").innerHTML = "";
      document.getElementById("vids").innerHTML = sel.playlists.map(pl => `<a class="card" href="#/p/${pl.id}">
        <img loading="lazy" src="${esc(pl.thumb)}" alt=""><div class="t">${esc(pl.title)}</div>
        <div class="m">📚 ${pl.videos.length} ${T("lessons")}</div></a>`).join("");
      return;
    }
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

function findPlaylist(pid) {
  for (const c of catalog.channels) for (const pl of (c.playlists || [])) if (pl.id === pid) return { pl, ch: c };
  return null;
}
function showPlaylist(pid) {
  const hit = findPlaylist(pid);
  if (!hit) return showHome();
  const { pl, ch } = hit;
  app.innerHTML = `<a class="back" href="#/c/${ch.id}/pl">← ${esc(ch.title)}</a><h1>${esc(pl.title)}</h1>
    <p class="muted">📚 ${pl.videos.length} ${T("lessons")}</p><div class="list">` +
    pl.videos.map((vid, i) => { const v = allowed.get(vid).video;
      return `<a class="item" href="#/v/${vid}/${pl.id}"><span class="n">${i + 1}</span><img loading="lazy" src="${esc(v.thumb)}" alt="">
        <div><div class="t" style="padding:0">${esc(v.title)}</div><div class="m" style="padding:4px 0 0">${fmt(v.duration)}</div></div></a>`; }).join("") + `</div>`;
}

function showVideo(id, pid) {
  const hit = allowed.get(id);
  if (!hit) { app.innerHTML = `<p class="muted">${T("blocked")}</p><a class="btn" href="#/">${T("back")}</a>`; return; }
  const { video, channel } = hit;
  const ctx = pid ? findPlaylist(pid) : null;
  const pos = ctx ? ctx.pl.videos.indexOf(id) : -1;
  const nextId = pos >= 0 ? ctx.pl.videos[pos + 1] : null;
  const backHtml = ctx ? `<a class="back" href="#/p/${pid}">← ${esc(ctx.pl.title)}${pos >= 0 ? ` · ${pos + 1}/${ctx.pl.videos.length}` : ""}</a>`
                       : `<a class="back" href="#/">${T("allVideos")}</a>`;
  app.innerHTML = `${backHtml}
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
        `<div class="done">${T("done")}` + (nextId ? `<a class="btn" href="#/v/${nextId}/${pid}">${T("next")}</a><div class="muted" style="font-size:15px;max-width:80%;text-align:center">${esc(allowed.get(nextId).video.title)}</div>` : "") +
          `<a class="${nextId ? "back" : "btn"}" href="${ctx ? "#/p/" + pid : "#/"}">${ctx ? esc(ctx.pl.title) : T("backVideos")}</a></div>`;
    }
  }
  window.addEventListener("message", onMsg);
}

window.addEventListener("hashchange", route);
document.documentElement.lang = lang; paintLang();
document.getElementById("lang").onclick = () => setLang(lang === "en" ? "es" : "en");
load();
