type VercelRequest = {
  method?: string;
  headers: Record<string, string | string[] | undefined>;
  body?: unknown;
};
type VercelResponse = {
  status: (code: number) => VercelResponse;
  json: (body: unknown) => void;
};

export default async function handler(req: VercelRequest, res: VercelResponse) {
  if (req.method !== "POST") {
    res.status(405).json({ ok: false, error: "Method not allowed" });
    return;
  }

  const body = (typeof req.body === "string" ? JSON.parse(req.body) : req.body) as {
    email?: string;
    homeName?: string;
    role?: string;
    appUrl?: string;
  };

  const email = String(body?.email ?? "").trim().toLowerCase();
  if (!email) {
    res.status(400).json({ ok: false, error: "Missing email" });
    return;
  }

  const apiKey = process.env.RESEND_API_KEY;
  const from = process.env.INVITE_FROM_EMAIL || "Casa Inteligente <onboarding@resend.dev>";
  const appUrl = (body?.appUrl || process.env.APP_URL || "https://instant-web-companion.vercel.app").replace(/\/$/, "");
  const homeName = body?.homeName || "Casa Inteligente";
  const role = body?.role === "viewer" ? "Visitante" : "Utilizador";

  if (!apiKey) {
    res.status(500).json({ ok: false, error: "Missing RESEND_API_KEY" });
    return;
  }

  const subject = `Convite para ${homeName}`;
  const html = `
    <div style="font-family:Arial,sans-serif;line-height:1.5">
      <h2>Convite para ${homeName}</h2>
      <p>Foste convidado(a) como <strong>${role}</strong> na ${homeName}.</p>
      <p>Para entrar, cria conta ou inicia sessÃ£o com este email:</p>
      <p><a href="${appUrl}/auth">${appUrl}/auth</a></p>
      <p>Se jÃ¡ tens conta, basta entrares.</p>
    </div>
  `;

  try {
    const r = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${apiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        from,
        to: [email],
        subject,
        html,
      }),
    });
    const data = await r.json().catch(() => ({}));
    if (!r.ok) {
      res.status(500).json({ ok: false, error: (data as any)?.message || "Resend error" });
      return;
    }
    res.status(200).json({ ok: true, id: (data as any)?.id ?? null });
  } catch (err) {
    res.status(500).json({ ok: false, error: err instanceof Error ? err.message : "Send failed" });
  }
}
