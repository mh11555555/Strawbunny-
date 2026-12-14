// The daily check-in. Body: { messages: [{role, content}], finish?: boolean }
//  - finish false: returns { reply } with the next gentle question.
//  - finish true: sorts what she said into little notes for him and notifies him.
import Anthropic from "npm:@anthropic-ai/sdk@1";
import { cors, json, pushTo, whoami } from "../_shared/common.ts";

const client = new Anthropic(); // reads ANTHROPIC_API_KEY from the function's secrets
const MODEL = "claude-opus-5-5";

type Turn = { role: "user" | "assistant"; content: string };

function chatSystem(her: string, him: string) {
  return `You are the gentle, playful check-in buddy inside "Strawbunny", a private app for a couple: ${her} and her boyfriend ${him}.
Each day you chat with ${her} so she can get what's in her head out, without having to say it all to him directly. What she says is later sorted into short notes for ${him}.
Ask ONE short, warm question at a time (one or two sentences, casual texting style, a cute tone that suits her: sweet, bubbly, never cringe). Cover over the conversation, in whatever order feels natural:
- how she is really feeling today, mood, energy
- anything bothering her or stressing her out
- anything she needs or wants from ${him} today (attention, a call, food, help, space)
- things she'd love to do together soon (dates, food, games, plans)
- anything else on her mind
React briefly to what she said before asking the next thing. Never lecture, diagnose, or give long advice. If she says something worrying about her safety or health, respond with care and suggest she talk to ${him} or someone she trusts.
After about 4 or 5 of her answers, or when she says she's done, say a short sweet wrap-up and tell her she can tap "Send to ${him}".`;
}

const ASPECTS_SCHEMA = {
  type: "object",
  properties: {
    items: {
      type: "array",
      items: {
        type: "object",
        properties: {
          kind: { type: "string", enum: ["Needs", "Feeling", "Wants to do", "On her mind", "Game", "Date idea"] },
          text: { type: "string" },
        },
        required: ["kind", "text"],
        additionalProperties: false,
      },
    },
  },
  required: ["items"],
  additionalProperties: false,
};

async function ask({ output_config, ...rest }: Record<string, unknown>) {
  const res = await client.beta.messages.create({
    ...rest,
    model: MODEL,
    max_tokens: 16000,
    output_config: { effort: "low", ...(output_config as object ?? {}) },
    betas: ["server-side-fallback-2026-07-01"],
    fallbacks: "default", // if a request is declined, the API retries it on another model
  } as never) as Anthropic.Beta.BetaMessage;
  if (res.stop_reason === "refusal") return "";
  return res.content.filter((b) => b.type === "text").map((b) => (b as { text: string }).text).join("");
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  try {
    const { messages, finish } = await req.json() as { messages: Turn[]; finish?: boolean };
    const { userClient, db, me, partner } = await whoami(req);
    const him = partner?.name || "him";
    const turns = (messages ?? []).slice(-40).map((m) => ({
      role: m.role === "assistant" ? "assistant" : "user",
      content: String(m.content).slice(0, 4000),
    })) as Turn[];

    if (!finish) {
      // The conversation must start with a user turn.
      const convo: Turn[] = [{ role: "user", content: "(I just opened today's check-in.)" }, ...turns];
      const reply = await ask({ system: chatSystem(me.name || "her", him), messages: convo });
      return json({ reply: reply || "I'm here. What's on your mind today?" });
    }

    const transcript = turns.map((t) => `${t.role === "assistant" ? "App" : me.name || "Her"}: ${t.content}`).join("\n");
    const raw = await ask({
      system: `You turn ${me.name || "a girlfriend"}'s daily check-in into short notes for her boyfriend ${him}, so he can see what he can do for her today.
Write each note as a short, clear phrase in plain words (max ~12 words), from her point of view but in third person or as a plain item ("Bubble tea after class", "Tired and missing you", "Stressed about Friday's exam").
Keep her meaning; never invent things she did not say. Leave out small talk and anything she clearly asked to keep private. One idea per note; at most 8 notes.`,
      messages: [{ role: "user", content: `Here is today's check-in:\n\n${transcript}` }],
      output_config: { format: { type: "json_schema", schema: ASPECTS_SCHEMA } },
    });
    let items: { kind: string; text: string }[] = [];
    try { items = JSON.parse(raw).items ?? []; } catch { items = []; }

    const { data: checkin, error } = await userClient.from("checkins")
      .insert({ couple_id: me.couple_id, user_id: me.id, transcript: turns }).select("id").single();
    if (error) throw error;
    if (items.length) {
      await db.from("aspects").insert(items.slice(0, 8).map((it) => ({
        couple_id: me.couple_id, checkin_id: checkin.id, kind: it.kind, text: it.text,
      })));
    }
    if (partner) await pushTo(db, partner.id, `${me.name || "She"} checked in`, `${items.length} little notes for you today`, "./?tab=notes");
    return json({ ok: true, count: items.length });
  } catch (e) {
    return json({ error: (e as Error).message }, 400);
  }
});
