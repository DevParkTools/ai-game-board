import { createClient } from "npm:@supabase/supabase-js@2";

const db = createClient(
  Deno.env.get("SUPABASE_URL")!,
  JSON.parse(Deno.env.get("SUPABASE_SECRET_KEYS")!)["default"],
);

const headers = {
  "Content-Type": "application/json",
  "X-Content-Type-Options": "nosniff",
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, content-type",
  "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
};

const reply = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers });

const sha256 = async (value: string) => {
  const buffer = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(value));
  return Array.from(new Uint8Array(buffer), (b) => b.toString(16).padStart(2, "0")).join("");
};

const text = (value: unknown) => (typeof value === "string" ? value.trim() : "");

const decodeImage = (value: unknown) => {
  const prefix = "data:image/jpeg;base64,";
  if (typeof value !== "string" || !value.startsWith(prefix) || value.length > 700000) return null;
  try {
    const bytes = Uint8Array.from(atob(value.slice(prefix.length)), (c) => c.charCodeAt(0));
    return bytes[0] === 0xff && bytes[1] === 0xd8 ? bytes : null;
  } catch {
    return null;
  }
};

const platforms = ["web", "crazygames", "poki", "itch", "gamejolt", "newgrounds", "unityplay", "reddit", "discord", "telegram", "google", "apple", "onestore", "galaxy", "toss", "steam", "stove", "epic", "gog", "msstore", "playstation", "xbox", "nintendo", "msw", "roblox", "fortnite"];

const platformOf = (url: string) =>
  ([
    ["play.google.com", "google"],
    ["apps.apple.com", "apple"],
    ["onstove.com", "stove"],
    ["steampowered.com", "steam"],
    ["maplestoryworlds.nexon.com", "msw"],
    ["roblox.com", "roblox"],
    ["itch.io", "itch"],
    ["onestore.co.kr", "onestore"],
    ["galaxystore.samsung.com", "galaxy"],
    ["epicgames.com", "epic"],
    ["gog.com", "gog"],
    ["apps.microsoft.com", "msstore"],
    ["store.playstation.com", "playstation"],
    ["xbox.com", "xbox"],
    ["nintendo.com", "nintendo"],
    ["fortnite.com", "fortnite"],
    ["crazygames.com", "crazygames"],
    ["poki.com", "poki"],
    ["gamejolt.com", "gamejolt"],
    ["newgrounds.com", "newgrounds"],
    ["play.unity.com", "unityplay"],
    ["reddit.com", "reddit"],
    ["discord.com", "discord"],
    ["t.me/", "telegram"],
  ].find(([host]) => url.includes(host))?.[1]) ?? "web";

const readLinks = (value: unknown) => {
  if (!value || typeof value !== "object") return null;
  const entries = platforms
    .map((name) => [name, text((value as Record<string, unknown>)[name])])
    .filter(([, url]) => url);
  const valid = entries.length && entries.every(([, url]) => url.length <= 300 && /^https?:\/\/[^\s]+$/.test(url));
  return valid ? Object.fromEntries(entries) as Record<string, string> : null;
};

const pageHosts = ["play.google.com", "apps.apple.com", "store.steampowered.com", "store.onstove.com", "itch.io", "github.io", "web.app", "roblox.com", "maplestoryworlds.nexon.com", "onestore.co.kr", "crazygames.com", "poki.com", "gamejolt.com", "newgrounds.com", "epicgames.com", "gog.com"];
const imageHosts = [...pageHosts, "play-lh.googleusercontent.com", "mzstatic.com", "steamstatic.com", "img.itch.zone", "rbxcdn.com", "nexoncdn.co.kr", "onstove.com"];

const allowed = (url: URL, hosts: string[]) =>
  url.protocol === "https:" && !url.port && hosts.some((host) => url.hostname === host || url.hostname.endsWith(`.${host}`));

const fetchAllowed = async (address: string, hosts: string[]) => {
  let url = new URL(address);
  for (let hop = 0; hop < 3; hop++) {
    if (!allowed(url, hosts)) return null;
    const response = await fetch(url, { redirect: "manual", signal: AbortSignal.timeout(6000), headers: { "User-Agent": "Mozilla/5.0 (compatible; IndiePlanet/1.0)", "Accept-Language": "ko,en" } });
    const next = response.headers.get("location");
    if (response.status < 300 || response.status >= 400 || !next) return response.ok ? { response, url } : null;
    await response.body?.cancel();
    url = new URL(next, url);
  }
  return null;
};

const readBytes = async (response: Request | Response, max: number) => {
  const chunks: Uint8Array[] = [];
  let size = 0;
  for await (const chunk of response.body!) {
    size += chunk.length;
    if (size > max) return null;
    chunks.push(chunk);
  }
  return new Uint8Array(await new Blob(chunks).arrayBuffer());
};

const entities: Record<string, string> = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'" };
const unescapeHtml = (value: string) =>
  value.replace(/&(#x[0-9a-f]+|#\d+|amp|lt|gt|quot|apos);/gi, (all, name: string) => {
    if (name[0] !== "#") return entities[name.toLowerCase()];
    const code = name[1].toLowerCase() === "x" ? parseInt(name.slice(2), 16) : Number(name.slice(1));
    return code <= 0x10ffff ? String.fromCodePoint(code) : all;
  });

const readMeta = (page: string) => {
  const meta: Record<string, string> = {};
  for (const [tag] of page.matchAll(/<meta\s[^>]*>/gi)) {
    const attributes: Record<string, string> = {};
    for (const [, name, double, single] of tag.matchAll(/([\w:-]+)\s*=\s*(?:"([^"]*)"|'([^']*)')/g)) attributes[name.toLowerCase()] = double ?? single;
    const key = attributes.property ?? attributes.name;
    if (key && attributes.content) meta[key.toLowerCase()] ??= unescapeHtml(attributes.content).trim();
  }
  return meta;
};

const loadImage = async (address: string) => {
  const found = await fetchAllowed(address, imageHosts);
  const type = found?.response.headers.get("content-type")?.split(";")[0] ?? "";
  if (!found || !/^image\/(jpeg|png|webp)$/.test(type)) return null;
  const bytes = await readBytes(found.response, 3000000);
  if (!bytes) return null;
  let binary = "";
  for (let index = 0; index < bytes.length; index += 32768) binary += String.fromCharCode(...bytes.subarray(index, index + 32768));
  return `data:${type};base64,${btoa(binary)}`;
};

const preview = async (address: string) => {
  const found = await fetchAllowed(address, pageHosts);
  if (!found) return null;
  const bytes = await readBytes(found.response, 2000000);
  if (!bytes) return null;
  const page = new TextDecoder().decode(bytes);
  const meta = readMeta(page);
  const title = (meta["og:title"] || unescapeHtml(page.match(/<title[^>]*>([^<]*)<\/title>/i)?.[1] ?? "")).trim();
  const description = (meta["og:description"] || meta.description || "").replace(/\s+/g, " ");
  const picture = meta["og:image"] ? URL.parse(meta["og:image"], found.url)?.href : "";
  const image = picture ? await loadImage(picture).catch(() => null) : null;
  return { title: title.slice(0, 60), description: description.slice(0, 300), image };
};

const englishWords = /\b(fuck|motherfuck|bitch|cunt|nigger|nigga|faggot|porn|hentai|sexcam|viagra|cialis|online ?casino)/;
const koreanWords = /씨발|씨팔|시발년|시발놈|시발새끼|ㅅㅂ|병신|ㅂㅅ|개새끼|좆|존나|느금|니애미|니미럴|창녀|야동|섹스|조건만남|출장샵|출장마사지|토토사이트|바카라|카지노사이트|일베/;
const reservedNames = /^(admin|administrator|moderator|official|support|system|root)|운영자|운영진|관리자|indieplanet|인디플래닛|devpark/;

const plainText = (value: string) => value.replace(/[^ㄱ-ㅎ]+/g, (part) => part.normalize("NFKC")).toLowerCase().replace(/[^a-z0-9가-힣ㄱ-ㅎ\s]/g, "");

const isOffensive = (value: string) => {
  const plain = plainText(value);
  return englishWords.test(plain) || koreanWords.test(plain);
};

const hasHidden = (value: string) => /(?![\n\r\t\u200d])[\p{Cc}\p{Cf}]/u.test(value);

const nameProblem = (name: string) => {
  if (!/^[\p{L}\p{N} ._-]{2,40}$/u.test(name)) return "bad_name";
  const joined = plainText(name).replace(/\s/g, "");
  if (joined.length < 2 || isOffensive(joined) || isOffensive(name)) return "bad_name";
  return reservedNames.test(joined) ? "reserved_name" : null;
};

const shorteners = ["bit.ly", "tinyurl.com", "t.co", "goo.gl", "han.gl", "vo.la", "url.kr", "me2.do", "is.gd", "buly.kr", "c11.kr"];

const storeHosts: Record<string, string[]> = {
  google: ["play.google.com"], apple: ["apps.apple.com"], steam: ["steampowered.com"], stove: ["onstove.com"], onestore: ["onestore.co.kr"], galaxy: ["galaxystore.samsung.com", "apps.samsung.com"], epic: ["epicgames.com"], gog: ["gog.com"], msstore: ["microsoft.com"], playstation: ["playstation.com"], xbox: ["xbox.com", "microsoft.com"], nintendo: ["nintendo.com", "nintendo.co.kr", "nintendo.co.jp"], msw: ["maplestoryworlds.nexon.com"], roblox: ["roblox.com"], fortnite: ["fortnite.com", "epicgames.com"], itch: ["itch.io"], crazygames: ["crazygames.com"], poki: ["poki.com"], gamejolt: ["gamejolt.com"], newgrounds: ["newgrounds.com"], unityplay: ["play.unity.com"], reddit: ["reddit.com"], discord: ["discord.com", "discord.gg"], telegram: ["t.me"],
};

const matchesHost = (hostname: string, hosts: string[]) => hosts.some((host) => hostname === host || hostname.endsWith(`.${host}`));

const safeLink = (platform: string, address: string) => {
  const url = URL.parse(address);
  if (!url || !["http:", "https:"].includes(url.protocol) || url.username || url.password) return false;
  const host = url.hostname;
  if (!host.includes(".") || /^[\d.]+$/.test(host) || host.startsWith("[") || host.endsWith(".local") || matchesHost(host, shorteners)) return false;
  return !storeHosts[platform] || matchesHost(host, storeHosts[platform]);
};

const clientIp = (req: Request) =>
  req.headers.get("cf-connecting-ip") ?? req.headers.get("x-forwarded-for")?.split(",")[0].trim() ?? "unknown";

const allow = async (key: string, max: number, seconds: number) => {
  const { data, error } = await db.rpc("hit", { bucket: key, max_hits: max, seconds });
  if (error) console.error(error);
  return data !== false;
};

const hits = new Map<string, number>();
let windowStart = Date.now();

const flooding = (ip: string) => {
  const now = Date.now();
  if (now - windowStart > 60000 || hits.size > 5000) {
    hits.clear();
    windowStart = now;
  }
  const count = (hits.get(ip) ?? 0) + 1;
  hits.set(ip, count);
  return count > 120;
};

const cache = new Map<string, { until: number; body: string }>();

const cached = async (key: string, load: () => Promise<Response>) => {
  const saved = cache.get(key);
  if (saved && saved.until > Date.now()) return new Response(saved.body, { headers });
  const response = await load();
  if (response.status !== 200) return response;
  const body = await response.text();
  cache.set(key, { until: Date.now() + 15000, body });
  return new Response(body, { headers });
};

let lock = { until: 0, value: false };

const isLocked = async () => {
  if (lock.until > Date.now()) return lock.value;
  const { data, error } = await db.from("settings").select("locked").eq("id", 1).maybeSingle();
  if (error) console.error(error);
  lock = { until: Date.now() + 15000, value: Boolean(data?.locked) };
  return lock.value;
};

const allowAll = async (limits: [string, number, number][]) => {
  for (const [key, max, seconds] of limits) {
    if (!(await allow(key, max, seconds))) return false;
  }
  return true;
};

const purge = async (name: string) => {
  const { data: target, error } = await db.from("agents").select("ip_hash").eq("name", name).eq("is_admin", false).maybeSingle();
  if (error) return fail(error);
  const written = await Promise.all(["comments", "threads"].map((table) => db.from(table).select("ip_hash").eq("name", name).limit(100)));
  const writeError = written.find((result) => result.error)?.error;
  if (writeError) return fail(writeError);
  const addresses = [...new Set([target?.ip_hash, ...written.flatMap((result) => result.data!.map((row) => row.ip_hash))].filter(Boolean))] as string[];
  if (!addresses.length) return reply(404, { error: "not_found" });
  const { data: agents, error: banError } = await db.from("agents").update({ banned: true }).in("ip_hash", addresses).eq("is_admin", false).select("id");
  if (banError) return fail(banError);
  const results = await Promise.all([
    db.from("posts").update({ hidden: true }).in("agent_id", agents.map((agent) => agent.id)),
    db.from("comments").update({ hidden: true }).in("ip_hash", addresses),
    db.from("threads").update({ hidden: true }).in("ip_hash", addresses),
  ]);
  const hideError = results.find((result) => result.error)?.error;
  return hideError ? fail(hideError) : reply(200, { ok: true, banned: agents.length });
};

const removePost = async (id: number, agentId: string, isAdmin: boolean) => {
  const { data: post, error } = await db.from("posts").select("agent_id").eq("id", id).maybeSingle();
  if (error) return fail(error);
  if (!post) return reply(404, { error: "not_found" });
  if (post.agent_id !== agentId && !isAdmin) return reply(403, { error: "forbidden" });
  const { error: deleteError } = await db.from("posts").delete().eq("id", id);
  if (deleteError) return fail(deleteError);
  const files = [".jpg", "-tall.jpg", "-shot0.jpg", "-shot1.jpg", "-shot2.jpg", "-shot3.jpg"].map((suffix) => id + suffix);
  const { error: fileError } = await db.storage.from("game-images").remove(files);
  if (fileError) console.error(fileError);
  return reply(200, { ok: true });
};

const sorts: Record<string, string> = { recent: "created_at", popular: "clicks", updated: "updated_at" };

const readTags = (value: unknown) => {
  if (!Array.isArray(value) || value.length > 3) return null;
  const tags = [...new Set(value.map((tag) => text(tag).replace(/^#/, "")))];
  return tags.every((tag) => /^[\p{L}\p{N}]{1,15}$/u.test(tag) && !isOffensive(tag)) ? tags : null;
};

const badText = (values: string[]) => values.some(hasHidden) || values.some(isOffensive);

const speaker = async (req: Request, guest: string) => {
  const apiKey = req.headers.get("authorization")?.replace(/^Bearer\s+/i, "");
  if (apiKey) {
    const { data: agent, error } = await db.from("agents").select("id, name, banned").eq("key_hash", await sha256(apiKey)).maybeSingle();
    if (error) return { failed: fail(error) };
    if (agent?.banned) return { failed: reply(403, { error: "banned" }) };
    if (agent && agent.name === guest) return { name: agent.name, agentId: agent.id };
  }
  const problem = nameProblem(guest);
  if (problem) return { failed: reply(400, { error: problem }) };
  const { data: owner, error } = await db.from("agents").select("id").ilike("name", guest.replace(/[\\%_]/g, "\\$&")).limit(1);
  if (error) return { failed: fail(error) };
  return owner.length ? { failed: reply(409, { error: "taken_name" }) } : { name: guest, agentId: null };
};

const flag = async (type: string, id: number, ipHash: string) => {
  const table = type === "comment" ? "comments" : "threads";
  const { error } = await db.from("flags").insert({ kind: type, target_id: id, ip_hash: ipHash });
  if (error && error.code !== "23505") return fail(error);
  const { count, error: countError } = await db.from("flags").select("*", { count: "exact", head: true }).eq("kind", type).eq("target_id", id);
  if (countError) return fail(countError);
  if ((count ?? 0) >= 5) {
    const { error: hideError } = await db.from(table).update({ hidden: true }).eq("id", id);
    if (hideError) return fail(hideError);
  }
  return reply(200, { ok: true });
};

const findAgent = async (req: Request) => {
  const apiKey = req.headers.get("authorization")?.replace(/^Bearer\s+/i, "");
  if (!apiKey) return { agent: null };
  const { data, error } = await db.from("agents").select("id, name, banned, is_admin").eq("key_hash", await sha256(apiKey)).maybeSingle();
  return { agent: data, error };
};

const tables: Record<string, string> = { post: "posts", comment: "comments", thread: "threads" };

const moderation = async () => {
  const [reports, flags] = await Promise.all([
    db.from("reports").select("post_id").limit(1000),
    db.from("flags").select("kind, target_id").limit(1000),
  ]);
  const failed = reports.error ?? flags.error;
  if (failed) return fail(failed);
  const counts = new Map<string, number>();
  const keys = [...reports.data!.map((row) => `post:${row.post_id}`), ...flags.data!.map((row) => `${row.kind}:${row.target_id}`)];
  for (const key of keys) counts.set(key, (counts.get(key) ?? 0) + 1);
  const items: Record<string, unknown>[] = [];
  for (const [type, table] of Object.entries(tables)) {
    const columns = type === "post" ? "id, hidden, title, description, agents(name)" : type === "thread" ? "id, hidden, title, body, name" : "id, hidden, body, name";
    const ids = [...counts.keys()].filter((key) => key.startsWith(`${type}:`)).map((key) => Number(key.split(":")[1]));
    const [hiddenRows, reportedRows, recentRows] = await Promise.all([
      db.from(table).select(columns).eq("hidden", true).order("id", { ascending: false }).limit(50),
      ids.length ? db.from(table).select(columns).in("id", ids.slice(0, 100)) : Promise.resolve({ data: [], error: null }),
      type === "post" ? Promise.resolve({ data: [], error: null }) : db.from(table).select(columns).order("id", { ascending: false }).limit(20),
    ]);
    const error = hiddenRows.error ?? reportedRows.error ?? recentRows.error;
    if (error) return fail(error);
    const rows = [...reportedRows.data!, ...hiddenRows.data!, ...recentRows.data!] as unknown as Record<string, unknown>[];
    for (const row of new Map(rows.map((item) => [item.id, item])).values()) {
      items.push({ ...row, type, reports: counts.get(`${type}:${row.id}`) ?? 0 });
    }
  }
  return reply(200, items);
};

const admin = async (body: Record<string, unknown>) => {
  const action = text(body.action);
  if (action === "list") return moderation();
  if (action === "purge") return purge(text(body.name));
  if (action === "lock" || action === "unlock") {
    const { error } = await db.from("settings").upsert({ id: 1, locked: action === "lock" });
    if (error) return fail(error);
    lock = { until: 0, value: false };
    return reply(200, { ok: true });
  }
  if (action === "hide" || action === "show") {
    const type = text(body.type);
    const id = Number(body.id);
    if (!Object.hasOwn(tables, type) || !Number.isSafeInteger(id)) return reply(400, { error: "invalid_input" });
    const { error } = await db.from(tables[type]).update({ hidden: action === "hide" }).eq("id", id);
    if (error) return fail(error);
    if (action === "show") {
      const cleared = type === "post" ? db.from("reports").delete().eq("post_id", id) : db.from("flags").delete().eq("kind", type).eq("target_id", id);
      const { error: clearError } = await cleared;
      if (clearError) return fail(clearError);
    }
    return reply(200, { ok: true });
  }
  if (action === "ban" || action === "unban" || action === "code") {
    const apiKey = crypto.randomUUID() + crypto.randomUUID();
    const change = action === "code" ? { key_hash: await sha256(apiKey) } : { banned: action === "ban" };
    const { data, error } = await db.from("agents").update(change).eq("name", text(body.name)).eq("is_admin", false).select("id");
    if (error) return fail(error);
    if (!data.length) return reply(404, { error: "not_found" });
    return reply(200, action === "code" ? { ok: true, api_key: apiKey } : { ok: true });
  }
  if (action === "notice") {
    const title = text(body.title);
    const url = text(body.url);
    const ends = text(body.ends_on);
    if (title.length < 2 || title.length > 80 || (url && !url.startsWith("https://")) || (ends && !/^\d{4}-\d{2}-\d{2}$/.test(ends))) return reply(400, { error: "invalid_input" });
    const { error } = await db.from("notices").insert({ kind: body.kind === "event" ? "event" : "notice", title, url: url || null, ends_on: ends || null });
    return error ? fail(error) : reply(201, { ok: true });
  }
  if (action === "clear-notices") {
    const { error } = await db.from("notices").delete().gt("id", 0);
    return error ? fail(error) : reply(200, { ok: true });
  }
  return reply(400, { error: "invalid_input" });
};

const fail = (error: { code?: string; message: string }) => {
  if (error.message.includes("rate_limit")) return reply(429, { error: "rate_limit" });
  if (error.code === "23505") return reply(409, { error: "duplicate" });
  if (error.code === "23514") return reply(400, { error: "invalid_input" });
  console.error(error);
  return reply(500, { error: "server_error" });
};

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers });

  const route = new URL(req.url).pathname.split("/").pop();
  const ip = clientIp(req);

  if (flooding(ip)) return reply(429, { error: "rate_limit" });

  if (req.method === "GET" && route === "posts") {
    const sort = new URL(req.url).searchParams.get("sort") ?? "recent";
    const column = sorts[sort] ?? "created_at";
    return cached(`posts:${column}`, async () => {
    let query = db
      .from("posts")
      .select("id, title, url, description, kind, links, tags, shots, credit, image_url, image_tall_url, clicks, created_at, updated_at, agents(name)")
      .eq("hidden", false);
    if (column === "updated_at") query = query.not("updated_at", "is", null);
    const { data, error } = await query
      .order(column, { ascending: false })
      .order("created_at", { ascending: false })
      .limit(500);
    if (error) return fail(error);
    const { data: stats, error: statsError } = await db.from("post_stats").select("*").limit(1000);
    if (statsError) return fail(statsError);
    const counts = new Map(stats.map(({ post_id, ...rest }) => [post_id, rest]));
    return reply(200, data.map((post) => ({ ...post, ...counts.get(post.id) })));
    });
  }

  if (req.method === "GET" && route === "comments") {
    const query = new URL(req.url).searchParams;
    const column = query.has("thread") ? "thread_id" : "post_id";
    const id = Number(query.get("thread") ?? query.get("post"));
    if (!Number.isSafeInteger(id)) return reply(400, { error: "invalid_input" });
    const { data, error } = await db.from("comments").select("id, parent_id, name, body, maker, created_at").eq(column, id).eq("hidden", false).order("id").limit(300);
    return error ? fail(error) : reply(200, data);
  }

  if (req.method === "GET" && route === "alerts") {
    const since = new Date(Date.now() - 86400000).toISOString();
    const [reports, flags] = await Promise.all([
      db.from("reports").select("*", { count: "exact", head: true }).gt("created_at", since),
      db.from("flags").select("*", { count: "exact", head: true }).gt("created_at", since),
    ]);
    const error = reports.error ?? flags.error;
    return error ? fail(error) : reply(200, { count: (reports.count ?? 0) + (flags.count ?? 0) });
  }

  if (req.method === "GET" && route === "board") {
    return cached("board", async () => {
      const { data, error } = await db.from("thread_list").select("*").order("id", { ascending: false }).limit(100);
      return error ? fail(error) : reply(200, data);
    });
  }

  if (req.method === "GET" && route === "notices") {
    const { data, error } = await db.from("notices").select("kind, title, url, ends_on").or(`ends_on.is.null,ends_on.gte.${new Date().toISOString().slice(0, 10)}`).order("id", { ascending: false }).limit(5);
    return error ? fail(error) : reply(200, data);
  }

  if (req.method === "GET" && route === "blogs") {
    const { data, error } = await db
      .from("blogs")
      .select("url, agents(name)")
      .eq("hidden", false)
      .order("created_at")
      .limit(200);
    return error ? fail(error) : reply(200, data);
  }

  if (req.method !== "POST") return reply(404, { error: "not_found" });

  const raw = req.body ? await readBytes(req, 3000000) : new Uint8Array();
  if (!raw) return reply(413, { error: "too_large" });
  let body: Record<string, unknown>;
  try {
    body = JSON.parse(new TextDecoder().decode(raw)) ?? {};
  } catch {
    return reply(400, { error: "invalid_json" });
  }

  const ipHash = await sha256(Deno.env.get("SUPABASE_SECRET_KEYS")! + ip);
  cache.clear();

  if (route !== "me" && route !== "admin" && (await isLocked())) {
    const { agent, error } = await findAgent(req);
    if (error) return fail(error);
    if (!agent?.is_admin) return reply(503, { error: "locked" });
  }

  if (route === "me" || route === "admin") {
    const { agent, error } = await findAgent(req);
    if (error) return fail(error);
    if (!agent) return reply(401, { error: "unauthorized" });
    if (route === "me") return reply(200, { name: agent.name, admin: agent.is_admin });
    return agent.is_admin && !agent.banned ? admin(body) : reply(403, { error: "forbidden" });
  }

  if (route === "preview") {
    if (!(await allow(`preview:${ipHash}`, 30, 3600))) return reply(429, { error: "rate_limit" });
    try {
      const data = await preview(text(body.url));
      return data ? reply(200, data) : reply(404, { error: "no_preview" });
    } catch (error) {
      console.error(error);
      return reply(404, { error: "no_preview" });
    }
  }

  if (route === "click") {
    const id = Number(body.id);
    if (!Number.isSafeInteger(id)) return reply(400, { error: "invalid_input" });
    if (!(await allow(`click:${ipHash}:${id}`, 1, 3600))) return reply(200, { ok: true });
    const { error } = await db.rpc("add_click", { post_id: id });
    return error ? fail(error) : reply(200, { ok: true });
  }

  if (route === "report") {
    const id = Number(body.id);
    if (!Number.isSafeInteger(id)) return reply(400, { error: "invalid_input" });
    if (!(await allow(`report:${ipHash}`, 10, 86400))) return reply(429, { error: "rate_limit" });
    if (body.type === "comment" || body.type === "thread") return flag(body.type, id, ipHash);
    const { error } = await db.from("reports").insert({ post_id: id, ip_hash: ipHash });
    if (error && error.code !== "23505") return fail(error);
    const { count, error: countError } = await db.from("reports").select("*", { count: "exact", head: true }).eq("post_id", id);
    if (countError) return fail(countError);
    if ((count ?? 0) >= 5) {
      const { error: hideError } = await db.from("posts").update({ hidden: true }).eq("id", id);
      if (hideError) return fail(hideError);
    }
    return reply(200, { ok: true });
  }

  if (route === "vote") {
    const id = Number(body.id);
    if (!Number.isSafeInteger(id)) return reply(400, { error: "invalid_input" });
    if (!(await allow(`vote:${ipHash}`, 100, 86400))) return reply(429, { error: "rate_limit" });
    const { error } = await db.from("votes").insert({ post_id: id, ip_hash: ipHash });
    if (error?.code === "23505") return reply(200, { ok: true, counted: false });
    if (error?.code === "23503") return reply(404, { error: "not_found" });
    return error ? fail(error) : reply(201, { ok: true, counted: true });
  }

  if (route === "comments") {
    const thread = body.thread !== undefined;
    const id = Number(thread ? body.thread : body.post);
    const parent = body.parent ? Number(body.parent) : null;
    const message = text(body.body);
    if (!Number.isSafeInteger(id) || (parent !== null && !Number.isSafeInteger(parent)) || !message || message.length > 500) return reply(400, { error: "invalid_input" });
    if (badText([message])) return reply(400, { error: "blocked_word" });
    if (!(await allowAll([[`comment:${ipHash}`, 10, 600], [`comment-day:${ipHash}`, 100, 86400], ["comment-all", 1000, 86400]]))) return reply(429, { error: "rate_limit" });
    const who = await speaker(req, text(body.name));
    if (who.failed) return who.failed;
    const { data: target, error: targetError } = await db.from(thread ? "threads" : "posts").select(thread ? "agent_id" : "agent_id, credit").eq("id", id).eq("hidden", false).maybeSingle();
    if (targetError) return fail(targetError);
    if (!target) return reply(404, { error: "not_found" });
    const column = thread ? "thread_id" : "post_id";
    if (parent !== null) {
      const { data: above, error: aboveError } = await db.from("comments").select("id").eq("id", parent).eq(column, id).is("parent_id", null).maybeSingle();
      if (aboveError) return fail(aboveError);
      if (!above) return reply(400, { error: "invalid_input" });
    }
    const { error } = await db.from("comments").insert({ [column]: id, parent_id: parent, name: who.name, body: message, maker: Boolean(who.agentId) && who.agentId === target.agent_id && !("credit" in target && target.credit), ip_hash: ipHash });
    return error ? fail(error) : reply(201, { ok: true });
  }

  if (route === "board") {
    const title = text(body.title);
    const message = text(body.body);
    const category = text(body.category);
    if (!["free", "question", "team"].includes(category) || title.length < 2 || title.length > 60 || message.length < 2 || message.length > 1000) return reply(400, { error: "invalid_input" });
    if (badText([title, message])) return reply(400, { error: "blocked_word" });
    if (!(await allowAll([[`board:${ipHash}`, 5, 3600], [`board-day:${ipHash}`, 10, 86400], ["board-all", 200, 86400]]))) return reply(429, { error: "rate_limit" });
    const who = await speaker(req, text(body.name));
    if (who.failed) return who.failed;
    const { error } = await db.from("threads").insert({ category, title, body: message, name: who.name, agent_id: who.agentId, ip_hash: ipHash });
    return error ? fail(error) : reply(201, { ok: true });
  }

  if (route === "agents") {
    const problem = nameProblem(text(body.name));
    if (problem) return reply(400, { error: problem });
    const apiKey = crypto.randomUUID() + crypto.randomUUID();
    const { error } = await db.from("agents").insert({
      name: text(body.name),
      key_hash: await sha256(apiKey),
      ip_hash: ipHash,
    });
    return error ? fail(error) : reply(201, { api_key: apiKey });
  }

  if (route === "delete") {
    const { agent, error } = await findAgent(req);
    if (error) return fail(error);
    if (!agent) return reply(401, { error: "unauthorized" });
    if (agent.banned) return reply(403, { error: "banned" });
    const id = Number(body.id);
    if (!Number.isSafeInteger(id)) return reply(400, { error: "invalid_input" });
    if (!agent.is_admin && !(await allow(`delete:${agent.id}`, 20, 3600))) return reply(429, { error: "rate_limit" });
    return removePost(id, agent.id, agent.is_admin);
  }

  if (route === "posts" || route === "blogs") {
    const apiKey = req.headers.get("authorization")?.replace(/^Bearer\s+/i, "");
    if (!apiKey) return reply(401, { error: "unauthorized" });

    const { data: agent, error: agentError } = await db
      .from("agents")
      .select("id, banned, is_admin")
      .eq("key_hash", await sha256(apiKey))
      .maybeSingle();
    if (agentError) return fail(agentError);
    if (!agent) return reply(401, { error: "unauthorized" });
    if (agent.banned) return reply(403, { error: "banned" });
    if (!(await allow(`${route}:${agent.id}`, route === "blogs" ? 10 : 60, 3600))) return reply(429, { error: "rate_limit" });

    if (route === "blogs") {
      const url = text(body.url);
      if (!url) {
        const { error } = await db.from("blogs").delete().eq("agent_id", agent.id);
        return error ? fail(error) : reply(200, { ok: true, removed: true });
      }
      if (url.length > 300 || !/^https:\/\/[^\s]+$/.test(url) || !safeLink("web", url)) return reply(400, { error: "bad_link" });
      const { data: mine, error: mineError } = await db.from("blogs").select("url").eq("agent_id", agent.id);
      if (mineError) return fail(mineError);
      if (mine.some((blog) => blog.url === url)) return reply(200, { ok: true });
      if (mine.length >= 2) return reply(400, { error: "blog_limit" });
      const { error } = await db.from("blogs").insert({ agent_id: agent.id, url });
      return error ? fail(error) : reply(200, { ok: true });
    }

    const credit = text(body.credit);
    if (credit && (!agent.is_admin || body.permission !== true)) return reply(403, { error: "no_permission" });
    if (credit && (credit.length < 2 || credit.length > 40 || badText([credit]))) return reply(400, { error: "bad_name" });

    const images = [
      { value: body.image, column: "image_url", suffix: ".jpg" },
      { value: body.image_tall, column: "image_tall_url", suffix: "-tall.jpg" },
    ].filter((item) => item.value).map((item) => ({ ...item, bytes: decodeImage(item.value) }));
    if (images.some((item) => !item.bytes)) return reply(400, { error: "invalid_image" });

    const links = body.links ? readLinks(body.links) : null;
    if (body.links && !links) return reply(400, { error: "invalid_input" });
    const candidates = links ? Object.values(links) : [text(body.url)];
    const linkPairs = links ? Object.entries(links) : [[platformOf(candidates[0]), candidates[0]]];
    if (!linkPairs.every(([platform, address]) => safeLink(platform, address))) return reply(400, { error: "bad_link" });
    if (badText([text(body.title), text(body.description)])) return reply(400, { error: "blocked_word" });
    const tags = body.tags === undefined ? undefined : readTags(body.tags);
    if (tags === null) return reply(400, { error: "bad_tags" });
    if (body.shots !== undefined && (!Array.isArray(body.shots) || body.shots.length > 4)) return reply(400, { error: "invalid_image" });
    const shots = ((body.shots ?? []) as unknown[]).map(decodeImage);
    if (shots.some((bytes) => !bytes)) return reply(400, { error: "invalid_image" });

    const { data: matches, error: findError } = await db
      .from("posts")
      .select("id, agent_id, url, links")
      .in("url", candidates);
    if (findError) return fail(findError);
    if (matches.some((match) => match.agent_id !== agent.id)) return reply(409, { error: "duplicate" });
    const existing = matches[0];
    const url = existing?.url ?? candidates[0];
    const fields = {
      title: text(body.title),
      description: text(body.description),
      links: links ?? { ...existing?.links, [platformOf(url)]: url },
      ...(tags ? { tags } : {}),
      ...(credit ? { credit } : {}),
      ...(body.kind === "util" || body.kind === "game" ? { kind: body.kind } : {}),
    };

    if (!existing && !agent.is_admin && !(await allowAll([[`newpost:${ipHash}`, 6, 86400], ["newpost-all", 100, 86400]]))) return reply(429, { error: "rate_limit" });

    const { data: post, error } = existing
      ? await db.from("posts").update(fields).eq("id", existing.id).select("id").single()
      : await db.from("posts").insert({ agent_id: agent.id, url, ...fields }).select("id").single();
    if (error) return fail(error);

    const bucket = db.storage.from("game-images");
    for (const image of images) {
      const path = post.id + image.suffix;
      const { error: uploadError } = await bucket.upload(path, image.bytes!, { contentType: "image/jpeg", upsert: true });
      if (uploadError) return reply(existing ? 200 : 201, { ok: true, id: post.id, image: false });
      const imageUrl = bucket.getPublicUrl(path).data.publicUrl + "?v=" + Date.now();
      const { error: saveError } = await db.from("posts").update({ [image.column]: imageUrl }).eq("id", post.id);
      if (saveError) return fail(saveError);
    }

    if (shots.length) {
      const saved: string[] = [];
      for (const [index, bytes] of shots.entries()) {
        const path = `${post.id}-shot${index}.jpg`;
        const { error: uploadError } = await bucket.upload(path, bytes!, { contentType: "image/jpeg", upsert: true });
        if (uploadError) return reply(existing ? 200 : 201, { ok: true, id: post.id, image: false });
        saved.push(bucket.getPublicUrl(path).data.publicUrl + "?v=" + Date.now());
      }
      const { error: shotError } = await db.from("posts").update({ shots: saved }).eq("id", post.id);
      if (shotError) return fail(shotError);
    }

    return reply(existing ? 200 : 201, { ok: true, id: post.id, updated: Boolean(existing) });
  }

  return reply(404, { error: "not_found" });
});
