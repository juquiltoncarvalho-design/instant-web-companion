type VercelRequest = {
  method?: string;
  headers: Record<string, string | string[] | undefined>;
  body?: unknown;
};
type VercelResponse = {
  status: (code: number) => VercelResponse;
  json: (body: unknown) => void;
};

type PresenceRecord = {
  home_id?: string;
  room?: string;
  source?: string | null;
  occupied?: boolean | null;
};

type WebhookPayload = {
  type?: string;
  table?: string;
  record?: PresenceRecord;
  old_record?: PresenceRecord;
};

const ROOM_NAMES: Record<string, string> = {
  sala: "Sala",
  quarto1: "Quarto Principal",
  quarto2: "Quarto 2",
  cozinha: "Cozinha",
  banheiro: "Casa de Banho",
  corredor: "Corredor",
};

const DEFAULT_TO = "+351923346087";
const COOLDOWN_MS = 2 * 60 * 1000;

function isActive(record?: PresenceRecord | null): boolean {
  const source = String(record?.source ?? "").trim();
  if (source.startsWith("manual:")) return source.slice("manual:".length).trim().length > 0;
  // fallback for older rows
  return Boolean(record?.occupied);
}

function roomLabel(room?: string): string {
  if (!room) return "Divisao desconhecida";
  return ROOM_NAMES[room] ?? room;
}

function smsText(room?: string): string {
  return `ALERTA v0 Home Timer: Movimento detetado na ${roomLabel(room)}.`;
}

async function supabaseFetch(path: string, init: RequestInit, env: { url: string; key: string }) {
  const res = await fetch(`${env.url}${path}`, {
    ...init,
    headers: {
      apikey: env.key,
      Authorization: `Bearer ${env.key}`,
      "Content-Type": "application/json",
      ...(init.headers || {}),
    },
  });
  const text = await res.text();
  let data: unknown = null;
  try { data = text ? JSON.parse(text) : null; } catch { data = text; }
  return { ok: res.ok, status: res.status, data };
}

async function sendTwilioSms(message: string, env: {
  sid: string; token: string; from: string; to: string;
}) {
  const url = `https://api.twilio.com/2010-04-01/Accounts/${encodeURIComponent(env.sid)}/Messages.json`;
  const body = new URLSearchParams({
    To: env.to,
    From: env.from,
    Body: message,
  });
  const auth = Buffer.from(`${env.sid}:${env.token}`).toString("base64");
  const res = await fetch(url, {
    method: "POST",
    headers: {
      Authorization: `Basic ${auth}`,
      "Content-Type": "application/x-www-form-urlencoded",
    },
    body: body.toString(),
  });
  const text = await res.text();
  let data: any = null;
  try { data = text ? JSON.parse(text) : null; } catch { data = { raw: text }; }
  if (!res.ok) {
    const msg = data?.message || data?.error_message || `Twilio HTTP ${res.status}`;
    throw new Error(msg);
  }
  return { sid: (data?.sid as string | undefined) ?? undefined };
}

export default async function handler(req: VercelRequest, res: VercelResponse) {
  if (req.method !== "POST") {
    res.status(405).json({ ok: false, error: "Method not allowed" });
    return;
  }

  const secret = process.env.PRESENCE_WEBHOOK_SECRET;
  if (secret) {
    const got = req.headers["x-webhook-secret"];
    if (got !== secret) {
      res.status(401).json({ ok: false, error: "Unauthorized" });
      return;
    }
  }

  const payload = (typeof req.body === "string" ? JSON.parse(req.body) : req.body) as WebhookPayload;
  if (payload?.table !== "presence_sensors" || payload?.type !== "UPDATE") {
    res.status(200).json({ ok: true, ignored: "not_presence_update" });
    return;
  }

  const record = payload.record;
  const oldRecord = payload.old_record;
  const homeId = record?.home_id;
  const room = record?.room;
  if (!homeId || !room) {
    res.status(200).json({ ok: true, ignored: "missing_home_or_room" });
    return;
  }

  const nowActive = isActive(record);
  const wasActivePayload = isActive(oldRecord);
  const nowIso = new Date().toISOString();

  const supabaseUrl = process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL;
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!supabaseUrl || !serviceKey) {
    res.status(500).json({ ok: false, error: "Missing SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY" });
    return;
  }
  const sb = { url: supabaseUrl.replace(/\/$/, ""), key: serviceKey };

  // Read current notification state for this room
  const stateRes = await supabaseFetch(
    `/rest/v1/presence_sms_notifications?home_id=eq.${encodeURIComponent(homeId)}&room=eq.${encodeURIComponent(room)}&select=home_id,room,movement_active,last_notified_at,last_movement_ended_at`,
    { method: "GET" },
    sb,
  );

  const state = Array.isArray(stateRes.data) ? (stateRes.data[0] as any) : null;
  const wasActive = wasActivePayload || (oldRecord === undefined ? Boolean(state?.movement_active) : false);

  // Transition to inactive: record end of movement episode (allows next alert after cooldown)
  if (!nowActive) {
    if (wasActive) {
      await supabaseFetch(
        `/rest/v1/presence_sms_notifications?on_conflict=home_id,room`,
        {
          method: "POST",
          headers: { Prefer: "resolution=merge-duplicates,return=minimal" },
          body: JSON.stringify({
            home_id: homeId,
            room,
            movement_active: false,
            last_movement_ended_at: nowIso,
          }),
        },
        sb,
      );
    }
    res.status(200).json({ ok: true, ignored: "movement_inactive" });
    return;
  }

  // Still active and was already active: do not resend during same movement episode
  if (wasActive) {
    await supabaseFetch(
      `/rest/v1/presence_sms_notifications?on_conflict=home_id,room`,
      {
        method: "POST",
        headers: { Prefer: "resolution=merge-duplicates,return=minimal" },
        body: JSON.stringify({ home_id: homeId, room, movement_active: true }),
      },
      sb,
    );
    res.status(200).json({ ok: true, ignored: "already_active_episode" });
    return;
  }

  // New activation: enforce 2-minute cooldown after movement ended
  const lastEnded = state?.last_movement_ended_at ? Date.parse(state.last_movement_ended_at) : null;
  if (lastEnded && Date.now() - lastEnded < COOLDOWN_MS) {
    await supabaseFetch(
      `/rest/v1/presence_sms_notifications?on_conflict=home_id,room`,
      {
        method: "POST",
        headers: { Prefer: "resolution=merge-duplicates,return=minimal" },
        body: JSON.stringify({ home_id: homeId, room, movement_active: true }),
      },
      sb,
    );
    res.status(200).json({ ok: true, ignored: "cooldown" });
    return;
  }

  const to = process.env.SMS_TO_NUMBER || DEFAULT_TO;
  const sid = process.env.TWILIO_ACCOUNT_SID;
  const token = process.env.TWILIO_AUTH_TOKEN;
  const from = process.env.TWILIO_FROM_NUMBER;

  if (!sid || !token || !from) {
    await supabaseFetch(
      `/rest/v1/presence_sms_notifications?on_conflict=home_id,room`,
      {
        method: "POST",
        headers: { Prefer: "resolution=merge-duplicates,return=minimal" },
        body: JSON.stringify({
          home_id: homeId,
          room,
          movement_active: true,
          last_error: "Missing Twilio env vars",
        }),
      },
      sb,
    );
    res.status(500).json({ ok: false, error: "Missing Twilio env vars (TWILIO_ACCOUNT_SID, TWILIO_AUTH_TOKEN, TWILIO_FROM_NUMBER)" });
    return;
  }

  try {
    const result = await sendTwilioSms(smsText(room), { sid, token, from, to });
    await supabaseFetch(
      `/rest/v1/presence_sms_notifications?on_conflict=home_id,room`,
      {
        method: "POST",
        headers: { Prefer: "resolution=merge-duplicates,return=minimal" },
        body: JSON.stringify({
          home_id: homeId,
          room,
          movement_active: true,
          last_notified_at: nowIso,
          last_error: null,
          last_message_sid: result.sid ?? null,
        }),
      },
      sb,
    );
    res.status(200).json({ ok: true, sent: true, room, to });
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    await supabaseFetch(
      `/rest/v1/presence_sms_notifications?on_conflict=home_id,room`,
      {
        method: "POST",
        headers: { Prefer: "resolution=merge-duplicates,return=minimal" },
        body: JSON.stringify({
          home_id: homeId,
          room,
          movement_active: true,
          last_error: message.slice(0, 500),
        }),
      },
      sb,
    );
    res.status(500).json({ ok: false, error: "SMS send failed" });
  }
}
