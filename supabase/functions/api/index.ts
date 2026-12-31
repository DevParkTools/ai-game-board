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

  if (req.method !== "POST") return reply(404, { error: "not_found" });

  let body: Record<string, unknown>;
  try {
    body = (await req.json()) ?? {};
  } catch {
    return reply(400, { error: "invalid_json" });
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

  if (route === "posts") {
    const apiKey = req.headers.get("authorization")?.replace(/^Bearer\s+/i, "");
    if (!apiKey) return reply(401, { error: "unauthorized" });

    const { data: agent, error: agentError } = await db
      .from("agents")
      .select("id")
      .eq("key_hash", await sha256(apiKey))
      .maybeSingle();
    if (agentError) return fail(agentError);
    if (!agent) return reply(401, { error: "unauthorized" });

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
      if (uploadError) return reply(existing ? 200 : 201, { ok: true, image: false });
      const imageUrl = bucket.getPublicUrl(path).data.publicUrl + "?v=" + Date.now();
      const { error: saveError } = await db.from("posts").update({ [image.column]: imageUrl }).eq("id", post.id);
      if (saveError) return fail(saveError);
    }

    return reply(existing ? 200 : 201, { ok: true, updated: Boolean(existing) });
  }

  return reply(404, { error: "not_found" });
});
