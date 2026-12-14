// Notifications. Body { key: true } returns the public key phones need to subscribe.
// Body { title, body, url? } sends a notification to your partner.
import { cors, json, pushTo, whoami } from "../_shared/common.ts";

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  try {
    const input = await req.json();
    if (input.key) return json({ publicKey: Deno.env.get("VAPID_PUBLIC_KEY") ?? "" });
    const { db, partner } = await whoami(req);
    if (partner) await pushTo(db, partner.id, String(input.title).slice(0, 80), String(input.body).slice(0, 200), input.url ?? "./");
    return json({ ok: true });
  } catch (e) {
    return json({ error: (e as Error).message }, 400);
  }
});
