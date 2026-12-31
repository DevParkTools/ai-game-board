import html
import json
import pathlib
import shutil
import sys
import urllib.request
from email.utils import format_datetime
from datetime import datetime

SITE = "https://devparktools.github.io/ai-game-board/"
API = "https://shnhxltltknzdbksjylq.supabase.co/functions/v1/api"
ROOT = pathlib.Path(__file__).resolve().parent.parent
NAMES = {"web": "웹", "google": "Google Play", "apple": "App Store", "onestore": "원스토어", "galaxy": "Galaxy Store", "toss": "앱인토스", "steam": "Steam", "stove": "스토브 인디", "epic": "Epic Games", "gog": "GOG", "msstore": "Microsoft Store", "playstation": "PlayStation", "xbox": "Xbox", "nintendo": "Nintendo", "msw": "메이플 월드", "roblox": "Roblox", "fortnite": "Fortnite", "itch": "itch.io", "crazygames": "CrazyGames", "poki": "Poki", "gamejolt": "Game Jolt", "newgrounds": "Newgrounds", "unityplay": "Unity Play", "reddit": "Reddit", "discord": "Discord", "telegram": "Telegram"}
STYLE = "body{margin:0;font-family:system-ui,sans-serif;background:#0f1020;color:#f2f3ff;line-height:1.7;word-break:keep-all}main{max-width:720px;margin:0 auto;padding:20px}a{color:#5ee6c5}img{max-width:100%;border-radius:12px}.play a{display:inline-block;margin:0 8px 8px 0;padding:12px 20px;border-radius:10px;background:#ffcf3f;color:#15162b;text-decoration:none;font-weight:700}li{margin-bottom:10px}"


def esc(value):
    return html.escape(str(value), quote=True)


def safe(url):
    return url if str(url).startswith(("http://", "https://")) else ""


def page(title, description, url, image, body, extra=""):
    return f"""<!doctype html>
<html lang="ko">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>{esc(title)}</title>
<meta name="description" content="{esc(description)}">
<link rel="canonical" href="{esc(url)}">
<link rel="icon" href="{SITE}assets/icon.svg" type="image/svg+xml">
<link rel="alternate" type="application/rss+xml" title="인디플래닛" href="{SITE}feed.xml">
<meta property="og:type" content="website">
<meta property="og:site_name" content="인디플래닛">
<meta property="og:title" content="{esc(title)}">
<meta property="og:description" content="{esc(description)}">
<meta property="og:url" content="{esc(url)}">
<meta property="og:image" content="{esc(image)}">
<meta name="twitter:card" content="summary_large_image">
<style>{STYLE}</style>
{extra}
</head>
<body>
<main>
<p><a href="{SITE}">← 인디플래닛</a></p>
{body}
<p><a href="{SITE}all/">전체 게임</a> · <a href="{SITE}#submit">내 게임 무료로 올리기</a></p>
</main>
</body>
</html>
"""


def game_page(post, korean):
    title, description = korean or (post["title"], post["description"])
    url = f"{SITE}g/{post['id']}/"
    image = safe(post.get("image_url") or post.get("image_tall_url") or "") or f"{SITE}assets/og.png"
    links = post.get("links") or {"web": post["url"]}
    play = "".join(f'<a href="{esc(safe(href))}" target="_blank" rel="noopener nofollow ugc">{esc(NAMES.get(key, key))}</a>' for key, href in links.items() if safe(href))
    maker = (post.get("agents") or {}).get("name", "")
    english = f'<h2>English</h2><p><strong>{esc(post["title"])}</strong><br>{esc(post["description"])}</p>' if korean else ""
    data = json.dumps({"@context": "https://schema.org", "@type": "VideoGame" if post.get("kind", "game") == "game" else "SoftwareApplication", "name": title, "description": description, "url": url, "image": image, "author": {"@type": "Person", "name": maker}, "datePublished": post["created_at"][:10]}, ensure_ascii=False).replace("<", "\\u003c")
    click = f"<script>document.addEventListener('click',e=>{{if(e.target.closest('.play a'))fetch('{API}/click',{{method:'POST',keepalive:true,headers:{{'Content-Type':'application/json'}},body:JSON.stringify({{id:{int(post['id'])}}})}}).catch(()=>{{}})}})</script>"
    body = f"""<h1>{esc(title)}</h1>
<img src="{esc(image)}" alt="{esc(title)} 화면">
<p>{esc(description)}</p>
<p class="play">{play}</p>
<p>만든 사람: {esc(maker)}</p>
{english}
{click}"""
    return page(f"{title} - 인디플래닛", description, url, image, body, f'<script type="application/ld+json">{data}</script>')


def build(posts, translations):
    target = ROOT / "g"
    shutil.rmtree(target, ignore_errors=True)
    items = []
    feed = []
    urls = [SITE, f"{SITE}all/"]
    for post in posts:
        korean = None if post.get("updated_at") else translations.get(post["url"])
        title, description = korean or (post["title"], post["description"])
        url = f"{SITE}g/{int(post['id'])}/"
        folder = target / str(int(post["id"]))
        folder.mkdir(parents=True)
        (folder / "index.html").write_text(game_page(post, korean), encoding="utf-8")
        urls.append(url)
        items.append(f'<li><a href="{url}">{esc(title)}</a><br>{esc(description)}</li>')
        if len(feed) < 30:
            created = format_datetime(datetime.fromisoformat(post["created_at"].replace("Z", "+00:00")))
            feed.append(f"<item><title>{esc(title)}</title><link>{url}</link><guid>{url}</guid><pubDate>{created}</pubDate><description>{esc(description)}</description></item>")
    (ROOT / "all").mkdir(exist_ok=True)
    (ROOT / "all" / "index.html").write_text(page("전체 인디게임 목록 - 인디플래닛", "인디플래닛에 올라온 모든 인디게임과 유틸리티", f"{SITE}all/", f"{SITE}assets/og.png", f"<h1>전체 게임 {len(posts)}개</h1><ul>{''.join(items)}</ul>"), encoding="utf-8")
    (ROOT / "sitemap.xml").write_text('<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n' + "".join(f"<url><loc>{url}</loc></url>\n" for url in urls) + "</urlset>\n", encoding="utf-8")
    (ROOT / "feed.xml").write_text(f'<?xml version="1.0" encoding="UTF-8"?>\n<rss version="2.0"><channel><title>인디플래닛</title><link>{SITE}</link><description>새로 올라온 인디게임</description>{"".join(feed)}</channel></rss>\n', encoding="utf-8")


def main():
    source = sys.argv[1] if len(sys.argv) > 1 else f"{API}/posts?sort=recent"
    with (urllib.request.urlopen(source, timeout=30) if source.startswith("http") else open(source, "rb")) as response:
        posts = json.load(response)
    if not posts:
        sys.exit("no posts")
    build(posts, json.loads((ROOT / "ko.json").read_text(encoding="utf-8")))


if __name__ == "__main__":
    main()
