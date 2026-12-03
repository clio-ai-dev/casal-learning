// Casal Learning: only videos from parent-approved channels. No recommendations, no autoplay, no comments.
const app = document.getElementById("app");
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
  app.innerHTML = `<h1>Learn something new</h1><p class="muted">The Casal family video library. Only channels Mom and Dad approved.</p>
    <input type="search" id="q" placeholder="Search videos…" value="${esc(homeQuery)}">
    <div class="chips"><a class="chip ${sel ? "" : "on"}" href="#/">All</a>` +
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
    let html = row(fresh.length ? "✨ New this week" : "✨ Latest from every channel", "", latest);
    for (const c of chans)
      html += row(esc(c.title), `<a class="seeall" href="#/c/${c.id}">See all ${c.videos.length} →</a>`,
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
    document.getElementById("count").textContent = (words.length ? "Results" : "Most recent") + ` · ${list.length} videos`;
    document.getElementById("vids").innerHTML = list.slice(0, shown).map(v => `<a class="card" href="#/v/${v.id}">
      <img loading="lazy" src="${esc(v.thumb)}" alt=""><div class="t">${esc(v.title)}</div>
      <div class="m">${esc(v.ch.title)} · ${fmt(v.duration)} · ${v.published}</div></a>`).join("") || `<p class="muted">No videos match.</p>`;
    document.getElementById("more").innerHTML = list.length > shown ? `<button id="mb" style="margin:20px auto;display:block">Show more</button>` : "";
    const mb = document.getElementById("mb"); if (mb) mb.onclick = () => { shown += 48; draw(); };
  };
  document.getElementById("q").addEventListener("input", e => { homeQuery = e.target.value; shown = 48; draw(); });
  draw();
}

function showVideo(id) {
  const hit = allowed.get(id);
  if (!hit) { app.innerHTML = `<p class="muted">That video isn't on the approved list.</p><a class="btn" href="#/">Back</a>`; return; }
  const { video, channel } = hit;
  app.innerHTML = `<a class="back" href="#/">← All videos</a>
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
        `<div class="done">✅ All done!<a class="btn" href="#/">Back to videos</a></div>`;
    }
  }
  window.addEventListener("message", onMsg);
}

window.addEventListener("hashchange", route);
load();
