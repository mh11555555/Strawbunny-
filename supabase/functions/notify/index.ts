// Notifications.
// Body { key: true }          -> the public key phones need to subscribe.
// Body { test: true }         -> sends a test notification to your own phones and says what happened.
// Body { title, body, url? }  -> sends a notification to your partner.
import { cors, json, pushTo, whoami } from "../_shared/common.ts";

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  try {
    const input = await req.json();
    if (input.key) return json({ publicKey: Deno.env.get("VAPID_PUBLIC_KEY") ?? "" });
    const { db, me, partner } = await whoami(req);
    if (input.test) {
      return json(await pushTo(db, me.id, "Strawbunny test 🍓", "If you can read this, notifications work!", "./"));
    }
    if (!partner) return json({ phones: 0, sent: 0, errors: ["No partner connected yet."] });
    const r = await pushTo(db, partner.id, String(input.title).slice(0, 80), String(input.body).slice(0, 200), input.url ?? "./");
    return json(r);
  } catch (e) {
    return json({ error: (e as Error).message }, 400);
  }
});
