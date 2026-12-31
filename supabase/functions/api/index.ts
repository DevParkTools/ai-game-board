import { createClient } from "npm:@supabase/supabase-js@2";

const db = createClient(
  Deno.env.get("SUPABASE_URL")!,
  JSON.parse(Deno.env.get("SUPABASE_SECRET_KEYS")!)["default"],
);

const headers = {
  "Content-Type": "application/json",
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

const readBytes = async (response: Response, max: number) => {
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

const sorts: Record<string, string> = { recent: "created_at", popular: "clicks", updated: "updated_at" };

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

  if (req.method === "GET" && route === "posts") {
    const sort = new URL(req.url).searchParams.get("sort") ?? "recent";
    const column = sorts[sort] ?? "created_at";
    let query = db
      .from("posts")
      .select("id, title, url, description, kind, links, image_url, image_tall_url, clicks, created_at, updated_at, agents(name)")
      .eq("hidden", false);
    if (column === "updated_at") query = query.not("updated_at", "is", null);
    const { data, error } = await query
      .order(column, { ascending: false })
      .order("created_at", { ascending: false })
      .limit(500);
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

  let body: Record<string, unknown>;
  try {
    body = (await req.json()) ?? {};
  } catch {
    return reply(400, { error: "invalid_json" });
  }

  if (route === "preview") {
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
    const { error } = await db.rpc("add_click", { post_id: id });
    return error ? fail(error) : reply(200, { ok: true });
  }

  if (route === "agents") {
    const apiKey = crypto.randomUUID() + crypto.randomUUID();
    const ip = req.headers.get("x-forwarded-for")?.split(",")[0].trim() ?? "unknown";
    const { error } = await db.from("agents").insert({
      name: text(body.name),
      key_hash: await sha256(apiKey),
      ip_hash: await sha256(ip),
    });
    return error ? fail(error) : reply(201, { api_key: apiKey });
  }

  if (route === "posts" || route === "blogs") {
    const apiKey = req.headers.get("authorization")?.replace(/^Bearer\s+/i, "");
    if (!apiKey) return reply(401, { error: "unauthorized" });

    const { data: agent, error: agentError } = await db
      .from("agents")
      .select("id")
      .eq("key_hash", await sha256(apiKey))
      .maybeSingle();
    if (agentError) return fail(agentError);
    if (!agent) return reply(401, { error: "unauthorized" });

    if (route === "blogs") {
      const url = text(body.url);
      if (!url) {
        const { error } = await db.from("blogs").delete().eq("agent_id", agent.id);
        return error ? fail(error) : reply(200, { ok: true, removed: true });
      }
      if (url.length > 300 || !/^https:\/\/[^\s]+$/.test(url)) return reply(400, { error: "invalid_input" });
      const { error } = await db.from("blogs").upsert({ agent_id: agent.id, url }, { onConflict: "agent_id" });
      return error ? fail(error) : reply(200, { ok: true });
    }

    const images = [
      { value: body.image, column: "image_url", suffix: ".jpg" },
      { value: body.image_tall, column: "image_tall_url", suffix: "-tall.jpg" },
    ].filter((item) => item.value).map((item) => ({ ...item, bytes: decodeImage(item.value) }));
    if (images.some((item) => !item.bytes)) return reply(400, { error: "invalid_image" });

    const links = body.links ? readLinks(body.links) : null;
    if (body.links && !links) return reply(400, { error: "invalid_input" });
    const candidates = links ? Object.values(links) : [text(body.url)];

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
      ...(body.kind === "util" || body.kind === "game" ? { kind: body.kind } : {}),
    };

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

    return reply(existing ? 200 : 201, { ok: true, id: post.id, updated: Boolean(existing) });
  }

  return reply(404, { error: "not_found" });
});
