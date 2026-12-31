import html
import ipaddress
import json
import pathlib
import re
import socket
import shutil
import sys
import urllib.parse
import urllib.request
import xml.etree.ElementTree as ElementTree
from email.utils import format_datetime, parsedate_to_datetime
from datetime import datetime, timezone
from html.parser import HTMLParser

SITE = "https://devparktools.github.io/ai-game-board/"
API = "https://shnhxltltknzdbksjylq.supabase.co/functions/v1/api"
ROOT = pathlib.Path(__file__).resolve().parent.parent
NAMES = {"web": "웹", "google": "Google Play", "apple": "App Store", "onestore": "원스토어", "galaxy": "Galaxy Store", "toss": "앱인토스", "steam": "Steam", "stove": "스토브 인디", "epic": "Epic Games", "gog": "GOG", "msstore": "Microsoft Store", "playstation": "PlayStation", "xbox": "Xbox", "nintendo": "Nintendo", "msw": "메이플 월드", "roblox": "Roblox", "fortnite": "Fortnite", "itch": "itch.io", "crazygames": "CrazyGames", "poki": "Poki", "gamejolt": "Game Jolt", "newgrounds": "Newgrounds", "unityplay": "Unity Play", "reddit": "Reddit", "discord": "Discord", "telegram": "Telegram"}
STYLE = "body{margin:0;font-family:system-ui,sans-serif;background:#0f1020;color:#f2f3ff;line-height:1.7;word-break:keep-all}main{max-width:720px;margin:0 auto;padding:20px}a{color:#5ee6c5}img{max-width:100%;border-radius:12px}.play a{display:inline-block;margin:0 8px 8px 0;padding:12px 20px;border-radius:10px;background:#ffcf3f;color:#15162b;text-decoration:none;font-weight:700}li{margin-bottom:10px}@media (prefers-reduced-motion:no-preference){@view-transition{navigation:auto}}"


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
<p><a href="{SITE}">← 인디플래닛</a> · <a href="{SITE}#submit">내 게임 무료로 올리기</a></p>
{body}
<p><a href="{SITE}policy.html">개인정보처리방침</a></p>
</main>
</body>
</html>
"""


ATOM = "{http://www.w3.org/2005/Atom}"
TAGS = re.compile(r"<[^>]*>")
BLOCKED = re.compile(r"\b(fuck|bitch|cunt|nigger|faggot|porn|hentai|viagra|cialis)|씨발|씨팔|병신|개새끼|좆|창녀|야동|섹스|조건만남|출장샵|토토사이트|바카라|카지노사이트", re.IGNORECASE)


def public(url):
    parts = urllib.parse.urlsplit(url)
    if parts.scheme != "https" or not parts.hostname or parts.port:
        return False
    return all(ipaddress.ip_address(info[4][0]).is_global for info in socket.getaddrinfo(parts.hostname, 443))


class Redirects(urllib.request.HTTPRedirectHandler):
    def redirect_request(self, request, fp, code, msg, headers, newurl):
        if not public(newurl):
            return None
        return super().redirect_request(request, fp, code, msg, headers, newurl)


def fetch(url):
    if not public(url):
        raise ValueError("blocked address")
    request = urllib.request.Request(url, headers={"User-Agent": "Mozilla/5.0 (compatible; IndiePlanet/1.0)"})
    with urllib.request.build_opener(Redirects).open(request, timeout=15) as response:
        data = response.read(3000001)
    if len(data) > 3000000:
        raise ValueError("too large")
    return data


class FeedLinks(HTMLParser):
    def __init__(self):
        super().__init__()
        self.found = []

    def handle_starttag(self, tag, attrs):
        values = dict(attrs)
        if tag == "link" and (values.get("type") or "") in ("application/rss+xml", "application/atom+xml") and values.get("href"):
            self.found.append(values["href"])


def plain(value, limit):
    text = " ".join(html.unescape(TAGS.sub(" ", value or "")).split())
    return text if len(text) <= limit else text[: limit - 1] + "…"


def moment(value):
    value = (value or "").strip()
    try:
        date = datetime.fromisoformat(value.replace("Z", "+00:00"))
    except ValueError:
        try:
            date = parsedate_to_datetime(value)
        except (ValueError, TypeError):
            return ""
    return (date if date.tzinfo else date.replace(tzinfo=timezone.utc)).astimezone(timezone.utc).isoformat()


def parse_feed(data, base):
    if b"<!ENTITY" in data[:5000]:
        return None
    try:
        root = ElementTree.fromstring(data.lstrip())
    except ElementTree.ParseError:
        return None
    entries = []
    if root.tag == f"{ATOM}feed":
        def href(node):
            return next((link.get("href") for link in node.findall(f"{ATOM}link") if link.get("rel", "alternate") == "alternate"), "")
        title, site = root.findtext(f"{ATOM}title"), href(root)
        for node in root.findall(f"{ATOM}entry"):
            entries.append((node.findtext(f"{ATOM}title"), href(node), node.findtext(f"{ATOM}published") or node.findtext(f"{ATOM}updated"), node.findtext(f"{ATOM}summary") or node.findtext(f"{ATOM}content")))
    elif root.tag == "rss" and root.find("channel") is not None:
        channel = root.find("channel")
        title, site = channel.findtext("title"), channel.findtext("link")
        for node in channel.findall("item"):
            entries.append((node.findtext("title"), node.findtext("link"), node.findtext("pubDate") or node.findtext("{http://purl.org/dc/elements/1.1/}date"), node.findtext("description")))
    else:
        return None
    posts = []
    for name, link, date, summary in entries:
        address = safe(urllib.parse.urljoin(base, (link or "").strip()))
        if name and link and address and not BLOCKED.search(f"{name} {summary or ''}"):
            posts.append({"title": plain(name, 100), "link": address, "date": moment(date), "summary": plain(summary, 160)})
    posts.sort(key=lambda post: post["date"], reverse=True)
    return {"title": plain(title, 60), "site": safe(urllib.parse.urljoin(base, (site or "").strip())) or base, "posts": posts[:10]}


class Cover(HTMLParser):
    def __init__(self):
        super().__init__()
        self.image = ""

    def handle_starttag(self, tag, attrs):
        values = dict(attrs)
        if tag == "meta" and values.get("property") == "og:image" and not self.image:
            self.image = values.get("content") or ""


def cover_of(link):
    try:
        finder = Cover()
        finder.feed(fetch(link).decode("utf-8", "replace"))
    except (OSError, ValueError):
        return ""
    image = urllib.parse.urljoin(link, finder.image) if finder.image else ""
    return image if image.startswith("https://") and len(image) <= 500 else ""


def read_blog(url):
    data = fetch(url)
    feed = parse_feed(data, url)
    if feed:
        return feed
    finder = FeedLinks()
    finder.feed(data.decode("utf-8", "replace"))
    folder = url.rstrip("/") + "/"
    for guess in [*finder.found[:2], *(urllib.parse.urljoin(folder, name) for name in ("feed.xml", "rss", "feed", "atom.xml", "index.xml", "rss.xml"))]:
        address = urllib.parse.urljoin(url, guess)
        try:
            feed = parse_feed(fetch(address), address)
        except (OSError, ValueError):
            continue
        if feed:
            return feed
    return None


def collect_blogs(registered):
    store = ROOT / "blogs.json"
    old = {blog["source"]: blog for blog in json.loads(store.read_text(encoding="utf-8"))} if store.exists() else {}
    blogs = []
    for entry in registered:
        source = entry["url"]
        try:
            feed = read_blog(source)
        except Exception as error:
            print(f"blog failed: {source}: {error}")
            feed = None
        feed = feed or old.get(source)
        if feed:
            known = {post["link"]: post.get("image") for post in old.get(source, {}).get("posts", [])}
            for post in feed["posts"]:
                post["image"] = known.get(post["link"]) or cover_of(post["link"])
            blogs.append({**feed, "source": source, "maker": (entry.get("agents") or {}).get("name", "")})
    store.write_text(json.dumps(blogs, ensure_ascii=False, indent=1) + "\n", encoding="utf-8")
    return blogs


def thumb(post):
    image = post.get("image") or ""
    return f'<img src="{esc(image)}" alt="" loading="lazy" style="float:right;width:120px;height:90px;object-fit:cover;margin-left:12px">' if image.startswith("https://") else ""


def blog_page(blogs):
    posts = sorted(((post, blog) for blog in blogs for post in blog["posts"]), key=lambda pair: pair[0]["date"], reverse=True)
    items = "".join(f'<li>{thumb(post)}<a href="{esc(safe(post["link"]))}" target="_blank" rel="noopener ugc">{esc(post["title"])}</a><br>{esc(post["summary"])}<br><small style="display:block;clear:right">{esc(blog["maker"])} · <a href="{esc(safe(blog["site"]))}" target="_blank" rel="noopener nofollow ugc">{esc(blog["title"])}</a> · {esc(post["date"][:10])}</small></li>' for post, blog in posts[:100])
    body = f'<h1>인디 개발자 블로그</h1><p><a href="{SITE}blog/guide.html">내 블로그 연동하기</a></p><ul>{items}</ul>'
    (ROOT / "blog").mkdir(exist_ok=True)
    (ROOT / "blog" / "index.html").write_text(page("인디 개발자 블로그 - 인디플래닛", "인디플래닛에 연동한 개발자 블로그의 새 글", f"{SITE}blog/", f"{SITE}assets/og.png", body), encoding="utf-8")


def game_page(post, korean, blog=None):
    title, description = korean or (post["title"], post["description"])
    url = f"{SITE}g/{post['id']}/"
    image = safe(post.get("image_url") or post.get("image_tall_url") or "") or f"{SITE}assets/og.png"
    links = post.get("links") or {"web": post["url"]}
    play = "".join(f'<a href="{esc(safe(href))}" target="_blank" rel="noopener nofollow ugc">{esc(NAMES.get(key, key))}</a>' for key, href in links.items() if safe(href))
    maker = post.get("credit") or (post.get("agents") or {}).get("name", "")
    english = f'<h2>English</h2><p><strong>{esc(post["title"])}</strong><br>{esc(post["description"])}</p>' if korean else ""
    data = json.dumps({"@context": "https://schema.org", "@type": "VideoGame" if post.get("kind", "game") == "game" else "SoftwareApplication", "name": title, "description": description, "url": url, "image": image, "author": {"@type": "Person", "name": maker}, "datePublished": post["created_at"][:10]}, ensure_ascii=False).replace("<", "\\u003c")
    click = f"<script>document.addEventListener('click',e=>{{if(e.target.closest('.play a'))fetch('{API}/click',{{method:'POST',keepalive:true,headers:{{'Content-Type':'application/json'}},body:JSON.stringify({{id:{int(post['id'])}}})}}).catch(()=>{{}})}})</script>"
    link = f' · <a href="{esc(safe(blog["site"]))}" target="_blank" rel="noopener nofollow ugc">개발 블로그</a>' if blog else ""
    body = f"""<h1>{esc(title)}</h1>
<img src="{esc(image)}" alt="{esc(title)} 화면">
<p>{esc(description)}</p>
<p class="play">{play}</p>
<p>만든 사람: {esc(maker)}{link}</p>
{english}
{click}"""
    return page(f"{title} - 인디플래닛", description, url, image, body, f'<script type="application/ld+json">{data}</script>')


def build(posts, translations, blogs):
    by_maker = {blog["maker"]: blog for blog in blogs}
    target = ROOT / "g"
    shutil.rmtree(target, ignore_errors=True)
    items = []
    feed = []
    urls = [SITE, f"{SITE}all/", f"{SITE}blog/", f"{SITE}blog/guide.html"]
    blog_page(blogs)
    for post in posts:
        korean = None if post.get("updated_at") else translations.get(post["url"])
        title, description = korean or (post["title"], post["description"])
        url = f"{SITE}g/{int(post['id'])}/"
        folder = target / str(int(post["id"]))
        folder.mkdir(parents=True)
        (folder / "index.html").write_text(game_page(post, korean, None if post.get("credit") else by_maker.get((post.get("agents") or {}).get("name"))), encoding="utf-8")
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
    try:
        with urllib.request.urlopen(f"{API}/blogs", timeout=30) as response:
            blogs = collect_blogs(json.load(response))
    except OSError as error:
        print(f"blog list failed: {error}")
        store = ROOT / "blogs.json"
        blogs = json.loads(store.read_text(encoding="utf-8")) if store.exists() else []
    build(posts, json.loads((ROOT / "ko.json").read_text(encoding="utf-8")), blogs)


if __name__ == "__main__":
    main()
