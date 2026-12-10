import { useCallback, useEffect, useRef, useState } from "react";
import { Radar } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { parsePerson, type SensorRow } from "@/lib/presence-state";

const ROOMS = [
  { id: "sala", nome: "Sala" },
  { id: "quarto1", nome: "Quarto Principal" },
  { id: "quarto2", nome: "Quarto 2" },
  { id: "cozinha", nome: "Cozinha" },
  { id: "banheiro", nome: "Casa de Banho" },
  { id: "corredor", nome: "Corredor" },
] as const;

function ocupado(row: SensorRow | undefined) {
  return row ? Boolean(parsePerson(row)) : false;
}

function playDetectionSound() {
  try {
    const Ctx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    const ctx = new Ctx();
    const o = ctx.createOscillator();
    const g = ctx.createGain();
    o.connect(g);
    g.connect(ctx.destination);
    o.type = "sine";
    o.frequency.setValueAtTime(880, ctx.currentTime);
    o.frequency.setValueAtTime(1174.66, ctx.currentTime + 0.12);
    g.gain.setValueAtTime(0.0001, ctx.currentTime);
    g.gain.exponentialRampToValueAtTime(0.18, ctx.currentTime + 0.02);
    g.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + 0.4);
    o.start(ctx.currentTime);
    o.stop(ctx.currentTime + 0.42);
    o.onended = () => { void ctx.close().catch(() => {}); };
  } catch {
    // sem audio disponivel
  }
}

export function PresenceCard({ homeId, canControl }: { homeId: string | null; canControl: boolean }) {
  const [rows, setRows] = useState<SensorRow[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const prevRef = useRef<Record<string, boolean> | null>(null);

  const loadSensors = useCallback(async () => {
    if (!homeId) return;
    const { data, error: loadError } = await supabase
      .from("presence_sensors")
      .select("room, occupied, source")
      .eq("home_id", homeId);
    if (loadError) {
      setError("NÃ£o foi possÃ­vel carregar os sensores.");
      return;
    }
    const next = ((data ?? []) as any[]).map((r) => ({ ...r, person_name: null })) as SensorRow[];
    const nextMap: Record<string, boolean> = {};
    for (const room of ROOMS) {
      const row = next.find((r) => r.room === room.id);
      nextMap[room.id] = ocupado(row);
    }
    if (prevRef.current) {
      const appeared = ROOMS.some((room) => nextMap[room.id] && !prevRef.current?.[room.id]);
      if (appeared) playDetectionSound();
    }
    prevRef.current = nextMap;
    setRows(next);
  }, [homeId]);

  useEffect(() => {
    setRows([]);
    prevRef.current = null;
    if (!homeId) return;
    void loadSensors();
    const name = `presence_card_${homeId}`;
    for (const c of supabase.getChannels()) {
      if (c.topic === `realtime:${name}`) void supabase.removeChannel(c);
    }
    const channel = supabase.channel(name);
    channel.on("postgres_changes", { event: "*", schema: "public", table: "presence_sensors", filter: `home_id=eq.${homeId}` }, () => void loadSensors());
    channel.subscribe();
    return () => { void supabase.removeChannel(channel); };
  }, [homeId, loadSensors]);

  const handleRoomClick = async (room: string) => {
    if (!homeId || busy || !canControl) return;
    const row = rows.find((r) => r.room === room);
    const was = ocupado(row);
    const nextSource = was ? "manual" : "manual:Detetado";
    const previous = rows;
    const prevMap = prevRef.current;
    setBusy(true);
    setError(null);
    if (!was) playDetectionSound();

    const nextRows = row
      ? rows.map((r) => r.room === room ? { ...r, source: nextSource, occupied: !was } : r)
      : [...rows, { room, source: nextSource, occupied: !was, person_name: null }];
    setRows(nextRows);
    prevRef.current = Object.fromEntries(ROOMS.map((r) => [r.id, ocupado(nextRows.find((x) => x.room === r.id))]));

    try {
      const { data, error: updateError } = await supabase
        .from("presence_sensors")
        .update({ source: nextSource })
        .eq("home_id", homeId)
        .eq("room", room)
        .select("room");
      if (updateError) throw updateError;
      // Se a linha nÃ£o existia, tenta criar (upsert mÃ­nimo) para cobrir a casa toda.
      if (!data || data.length === 0) {
        const { error: upsertError } = await supabase
          .from("presence_sensors")
          .upsert({ home_id: homeId, room, source: nextSource }, { onConflict: "home_id,room" });
        if (upsertError) throw upsertError;
      }
    } catch {
      setRows(previous);
      prevRef.current = prevMap;
      setError("NÃ£o foi possÃ­vel guardar a alteraÃ§Ã£o. Tenta novamente.");
      void loadSensors();
    } finally {
      setBusy(false);
    }
  };

  const ativos = ROOMS.filter((room) => ocupado(rows.find((r) => r.room === room.id))).length;

  return (
    <section className="rounded-2xl border border-border bg-card p-4">
      <div className="mb-3 flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Radar className="h-4 w-4 text-primary" />
          <h3 className="font-medium">Detetores de PresenÃ§a</h3>
        </div>
        <span className={`text-xs px-2 py-1 rounded-full ${ativos > 0 ? "bg-emerald-500/15 text-emerald-400" : "bg-muted text-muted-foreground"}`}>
          {ativos}/6 com movimento
        </span>
      </div>
      <p className="mb-3 text-xs text-muted-foreground">
        {canControl ? "Clica numa divisÃ£o para ativar/desativar o sensor de movimento." : "Estado dos sensores de movimento."}
      </p>
      <div className="grid grid-cols-2 gap-2 md:grid-cols-3">
        {ROOMS.map((room) => {
          const row = rows.find((r) => r.room === room.id);
          const on = ocupado(row);
          return (
            <Button
              key={room.id}
              type="button"
              variant={on ? "default" : "secondary"}
              disabled={!canControl || busy}
              onClick={() => void handleRoomClick(room.id)}
              className={`h-auto min-h-[72px] flex-col items-start justify-center gap-1 whitespace-normal break-words rounded-xl px-3 py-3 text-left text-xs transition disabled:opacity-60 ${on ? "bg-emerald-600 hover:bg-emerald-600/90 text-white shadow-sm" : "bg-muted/60"}`}
            >
              <span className="flex w-full items-center gap-2">
                <Radar className={`h-3.5 w-3.5 shrink-0 ${on ? "animate-pulse" : "opacity-70"}`} />
                <span className="font-medium">{room.nome}</span>
              </span>
              <span className="block pl-5 opacity-90">{on ? "Movimento detetado" : "Sem movimento"}</span>
            </Button>
          );
        })}
      </div>
      {error && <p role="alert" className="mt-2 text-xs text-destructive">{error}</p>}
    </section>
  );
}
