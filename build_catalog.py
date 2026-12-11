#!/usr/bin/env python3
"""Build site/catalog.json from channels.json using the YouTube Data API (read-only calls).
Credentials stay on this VM; the public site is static and holds no secrets."""
import json, re, sys, urllib.request, urllib.parse, urllib.error, pathlib, datetime
ROOT = pathlib.Path(__file__).resolve().parent
CREDS = pathlib.Path.home() / ".openclaw/workspace/youtube/youtube-credentials.json"
API = "https://www.googleapis.com/youtube/v3/"

def token():
    d = json.loads(CREDS.read_text())
    body = urllib.parse.urlencode({"client_id": d["client_id"], "client_secret": d["client_secret"],
                                   "refresh_token": d["refresh_token"], "grant_type": "refresh_token"}).encode()
    return json.load(urllib.request.urlopen(d["token_uri"], data=body, timeout=30))["access_token"]

TOK = None
def get(path, **params):
    req = urllib.request.Request(API + path + "?" + urllib.parse.urlencode(params),
                                 headers={"Authorization": "Bearer " + TOK})
    return json.load(urllib.request.urlopen(req, timeout=30))

def seconds(iso):
    m = re.fullmatch(r"P(?:(\d+)D)?T?(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?", iso or "")
    if not m: return 0
    d, h, mi, s = (int(x or 0) for x in m.groups())
    return d*86400 + h*3600 + mi*60 + s

def is_short(vid):
    # youtube.com/shorts/<id> answers 200 for Shorts and redirects (303) for normal videos
    class NoRedirect(urllib.request.HTTPRedirectHandler):
        def redirect_request(self, *a, **k): return None
    op = urllib.request.build_opener(NoRedirect)
    try:
        r = op.open(urllib.request.Request("https://www.youtube.com/shorts/" + vid, method="HEAD",
                                           headers={"User-Agent": "Mozilla/5.0"}), timeout=15)
        return r.status == 200
    except urllib.error.HTTPError as e:
        return False
    except Exception:
        return True  # unsure: err on the side of hiding

def best_thumb(t):
    for k in ("maxres", "standard", "high", "medium", "default"):
        if k in t: return t[k]["url"]
    return ""

def build():
    global TOK
    TOK = token()
    out = []
    for entry in json.loads((ROOT / "channels.json").read_text()):
        key = {"id": entry["id"]} if "id" in entry else {"forHandle": entry["handle"]}
        items = get("channels", part="snippet,contentDetails", **key).get("items", [])
        if not items:
            print("WARN channel not found:", entry, file=sys.stderr); continue
        ch = items[0]
        uploads = ch["contentDetails"]["relatedPlaylists"]["uploads"]
        ids, page = [], None
        while True:
            p = {"part": "contentDetails", "playlistId": uploads, "maxResults": 50}
            if page: p["pageToken"] = page
            r = get("playlistItems", **p)
            ids += [i["contentDetails"]["videoId"] for i in r["items"]]
            page = r.get("nextPageToken")
            if not page: break
        videos = []
        for i in range(0, len(ids), 50):
            r = get("videos", part="snippet,contentDetails,status", id=",".join(ids[i:i+50]))
            for v in r["items"]:
                sn, cd, st = v["snippet"], v["contentDetails"], v["status"]
                dur = seconds(cd.get("duration"))
                if st.get("privacyStatus") != "public" or not st.get("embeddable", True): continue
                if sn.get("liveBroadcastContent") != "none" or dur == 0: continue
                if dur <= 60 or "#short" in (sn["title"] + sn.get("description", "")).lower(): continue
                if dur <= 180 and is_short(v["id"]): continue
                videos.append({"id": v["id"], "title": sn["title"], "published": sn["publishedAt"][:10],
                               "duration": dur, "thumb": best_thumb(sn["thumbnails"])})
        videos.sort(key=lambda x: x["published"], reverse=True)
        keep = {v["id"] for v in videos}
        playlists, page = [], None
        while True:
            p = {"part": "snippet", "channelId": ch["id"], "maxResults": 50}
            if page: p["pageToken"] = page
            r = get("playlists", **p)
            for pl in r.get("items", []):
                vids, ipage = [], None
                while True:
                    q = {"part": "contentDetails", "playlistId": pl["id"], "maxResults": 50}
                    if ipage: q["pageToken"] = ipage
                    try:
                        ri = get("playlistItems", **q)
                    except urllib.error.HTTPError:
                        break
                    for it in ri.get("items", []):
                        vid = it["contentDetails"]["videoId"]
                        if vid in keep and vid not in vids: vids.append(vid)
                    ipage = ri.get("nextPageToken")
                    if not ipage: break
                if len(vids) >= 2:
                    playlists.append({"id": pl["id"], "title": pl["snippet"]["title"],
                                      "thumb": best_thumb(pl["snippet"]["thumbnails"]), "videos": vids})
            page = r.get("nextPageToken")
            if not page: break
        out.append({"id": ch["id"], "title": ch["snippet"]["title"],
                    "handle": ch["snippet"].get("customUrl", entry.get("handle", "")),
                    "description": ch["snippet"]["description"][:300],
                    "thumb": best_thumb(ch["snippet"]["thumbnails"]), "videos": videos, "playlists": playlists})
        print(f"{ch['snippet']['title']}: {len(videos)} videos kept of {len(ids)}, {len(playlists)} playlists")
    path = ROOT / "docs" / "catalog.json"
    try:
        if json.loads(path.read_text()).get("channels") == out:
            print("catalog unchanged"); return
    except FileNotFoundError:
        pass
    cat = {"generated": datetime.datetime.now(datetime.UTC).replace(tzinfo=None).isoformat(timespec="seconds") + "Z", "channels": out}
    path.write_text(json.dumps(cat, separators=(",", ":")))

if __name__ == "__main__":
    build()
