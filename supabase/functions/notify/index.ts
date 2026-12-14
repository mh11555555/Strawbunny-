// Sends a notification to your partner. Body: { title, body, url? }
import { cors, json, pushTo, whoami } from "../_shared/common.ts";

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  try {
    const { title, body, url } = await req.json();
    const { db, partner } = await whoami(req);
    if (partner) await pushTo(db, partner.id, String(title).slice(0, 80), String(body).slice(0, 200), url ?? "/");
    return json({ ok: true });
  } catch (e) {
    return json({ error: (e as Error).message }, 400);
  }
});
