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

/** Who is calling, and who their partner is. */
export async function whoami(req: Request) {
  const userClient = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_ANON_KEY")!, {
    global: { headers: { Authorization: req.headers.get("Authorization") ?? "" } },
  });
  const { data: { user } } = await userClient.auth.getUser();
  if (!user) throw new Error("not signed in");
  const db = admin();
  const { data: me } = await db.from("profiles").select("id,name,role,couple_id").eq("id", user.id).single();
  if (!me?.couple_id) throw new Error("not paired yet");
  const { data: partner } = await db.from("profiles").select("id,name,role")
    .eq("couple_id", me.couple_id).neq("id", user.id).maybeSingle();
  return { userClient, db, me: me as Me, partner: partner as { id: string; name: string; role: string } | null };
}

/** Send a notification to every phone a person has turned notifications on for. */
export async function pushTo(db: SupabaseClient, userId: string, title: string, body: string, url = "/") {
  const pub = Deno.env.get("VAPID_PUBLIC_KEY"), priv = Deno.env.get("VAPID_PRIVATE_KEY");
  if (!pub || !priv) return;
  webpush.setVapidDetails("mailto:strawbunny@example.com", pub, priv);
  const { data: subs } = await db.from("push_subs").select("endpoint,sub").eq("user_id", userId);
  await Promise.all((subs ?? []).map(async (s) => {
    try {
      await webpush.sendNotification(s.sub, JSON.stringify({ title, body, url }));
    } catch (e) {
      const code = (e as { statusCode?: number }).statusCode;
      if (code === 404 || code === 410) await db.from("push_subs").delete().eq("endpoint", s.endpoint);
    }
  }));
}
