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
  if (page === "c") return showChannel(id);
  if (page === "v") return showVideo(id);
  showHome();
}

function showHome() {
  app.innerHTML = `<h1>Channels</h1><p class="muted">Pick a channel to start learning.</p><div class="grid">` +
    catalog.channels.map(ch => `<a class="card chan" href="#/c/${ch.id}"><img src="${esc(ch.thumb)}" alt="">
      <div><div class="t" style="padding:0">${esc(ch.title)}</div><div class="m" style="padding:4px 0 0">${ch.videos.length} videos</div></div></a>`).join("") +
    `</div>`;
}

function showChannel(id) {
  const ch = catalog.channels.find(c => c.id === id);
  if (!ch) return showHome();
  app.innerHTML = `<a class="back" href="#/">← All channels</a><h1>${esc(ch.title)}</h1>
    <input type="search" id="q" placeholder="Search ${esc(ch.title)} videos…"><div class="grid" id="vids"></div>`;
  const draw = q => {
    const words = q.toLowerCase().split(/\s+/).filter(Boolean);
    const list = ch.videos.filter(v => words.every(w => v.title.toLowerCase().includes(w)));
    document.getElementById("vids").innerHTML = list.map(v => `<a class="card" href="#/v/${v.id}">
      <img loading="lazy" src="${esc(v.thumb)}" alt=""><div class="t">${esc(v.title)}</div>
      <div class="m">${fmt(v.duration)} · ${v.published}</div></a>`).join("") || `<p class="muted">No videos match.</p>`;
  };
  document.getElementById("q").addEventListener("input", e => draw(e.target.value));
  draw("");
}

function showVideo(id) {
  const hit = allowed.get(id);
  if (!hit) { app.innerHTML = `<p class="muted">That video isn't on the approved list.</p><a class="btn" href="#/">Back</a>`; return; }
  const { video, channel } = hit;
  app.innerHTML = `<a class="back" href="#/c/${channel.id}">← ${esc(channel.title)}</a>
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
        `<div class="done">✅ All done!<a class="btn" href="#/c/${channel.id}">Back to ${esc(channel.title)}</a></div>`;
    }
  }
  window.addEventListener("message", onMsg);
}

window.addEventListener("hashchange", route);
load();
