import { createClient, SupabaseClient } from "npm:@supabase/supabase-js@2";
import webpush from "npm:web-push@3";

export const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

export function json(data: unknown, status = 200) {
  return new Response(JSON.stringify(data), { status, headers: { ...cors, "Content-Type": "application/json" } });
}

export const admin = () =>
  createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);

export type Me = { id: string; name: string; role: string; couple_id: string };

/** The public key the app called us with (or the project's own), to talk to the database as the caller. */
function publicKey(req: Request) {
  let fromList = "";
  try { fromList = Object.values(JSON.parse(Deno.env.get("SUPABASE_PUBLISHABLE_KEYS") ?? "{}"))[0] as string ?? ""; } catch { /* none */ }
  return req.headers.get("apikey") || Deno.env.get("SUPABASE_ANON_KEY") || fromList;
}

/**
 * Who is calling, and who their partner is. Everything runs as the signed-in person,
 * exactly like the app does, so it works with both old and new Supabase keys.
 */
export async function whoami(req: Request) {
  const token = (req.headers.get("Authorization") ?? "").replace(/^Bearer\s+/i, "");
  if (!token) throw new Error("not signed in (no login sent)");
  const db = createClient(Deno.env.get("SUPABASE_URL")!, publicKey(req), {
    global: { headers: { Authorization: `Bearer ${token}` } },
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const { data: { user }, error: authError } = await db.auth.getUser(token);
  if (!user) throw new Error(`not signed in (${authError?.message ?? "unknown"})`);
  const { data: me, error } = await db.from("profiles").select("id,name,role,couple_id").eq("id", user.id).maybeSingle();
  if (error) throw new Error(`could not read your profile: ${error.message}`);
  if (!me?.couple_id) throw new Error("not paired yet");
  const { data: partner } = await db.from("profiles").select("id,name,role")
    .eq("couple_id", me.couple_id).neq("id", user.id).maybeSingle();
  return { db, me: me as Me, partner: partner as { id: string; name: string; role: string } | null };
}

export type PushResult = { phones: number; sent: number; errors: string[] };

/**
 * Send a notification to every phone a person has turned notifications on for.
 * Uses fetch (not web-push's own HTTP code) so it runs the same on Supabase's servers,
 * and reports what Apple or Google said, so problems are visible in the app.
 */
export async function pushTo(db: SupabaseClient, userId: string, title: string, body: string, url = "./"): Promise<PushResult> {
  const pub = Deno.env.get("VAPID_PUBLIC_KEY"), priv = Deno.env.get("VAPID_PRIVATE_KEY");
  const result: PushResult = { phones: 0, sent: 0, errors: [] };
  if (!pub || !priv) { result.errors.push("Notification keys are missing on the server."); return result; }
  // Apple wants a real https or mailto contact here; a made-up address can be refused.
  const subject = Deno.env.get("VAPID_SUBJECT") || "https://mh11555555.github.io/Strawbunny-/";
  const { data: subs, error } = await db.rpc("push_subs_for", { target: userId });
  if (error) { result.errors.push(`Could not look up phones: ${error.message}`); return result; }
  result.phones = subs?.length ?? 0;
  await Promise.all(((subs ?? []) as { endpoint: string; sub: Parameters<typeof webpush.generateRequestDetails>[0] }[]).map(async (s) => {
    try {
      const req = webpush.generateRequestDetails(s.sub, JSON.stringify({ title, body, url }), {
        vapidDetails: { subject, publicKey: pub, privateKey: priv },
        TTL: 60 * 60 * 24,
        urgency: "high",
      });
      const res = await fetch(req.endpoint, { method: req.method, headers: req.headers as Record<string, string>, body: req.body });
      if (res.ok) { result.sent++; return; }
      const why = (await res.text()).slice(0, 200);
      if (res.status === 404 || res.status === 410) {
        await db.rpc("forget_push_sub", { ep: s.endpoint });
        result.errors.push(`A phone's notification link expired (${res.status}); turn notifications on again on that phone.`);
      } else {
        result.errors.push(`${new URL(req.endpoint).host} said ${res.status} ${why}`);
      }
    } catch (e) {
      result.errors.push((e as Error).message);
    }
  }));
  if (result.errors.length) console.error("push problems", userId, result.errors);
  return result;
}
