import { useCallback, useEffect, useState } from "react";
import { Radar, Wifi } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { parsePerson, type SensorRow } from "@/lib/presence-state";

const NOMES: Record<string, string> = { sala: "Sala", quarto1: "Quarto Principal", quarto2: "Quarto 2", cozinha: "Cozinha", banheiro: "Casa de Banho", corredor: "Corredor" };

function ocupado(row: SensorRow) {
  return Boolean(parsePerson(row));
}

export function PresenceCard({ homeId, canControl }: { homeId: string | null; canControl: boolean }) {
  const [rows, setRows] = useState<SensorRow[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const loadSensors = useCallback(async () => {
    if (!homeId) return;
    const { data, error: loadError } = await supabase
      .from("presence_sensors")
      .select("room, occupied, source")
      .eq("home_id", homeId)
      .order("room");
    if (loadError) {
      setError("NÃ£o foi possÃ­vel carregar os sensores.");
      return;
    }
    setRows(((data ?? []) as any[]).map((r) => ({ ...r, person_name: null })));
  }, [homeId]);

  useEffect(() => {
    setRows([]);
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
    if (!row) return;
    const nextSource = ocupado(row) ? "manual" : "manual:Detetado";
    const previous = rows;
    setBusy(true); setError(null);
    setRows((current) => current.map((r) => r.room === room ? { ...r, source: nextSource, occupied: !ocupado(row) } : r));
    try {
      const { error: updateError } = await supabase
        .from("presence_sensors")
        .update({ source: nextSource })
        .eq("home_id", homeId)
        .eq("room", room);
      if (updateError) throw updateError;
    } catch {
      setRows(previous);
      setError("NÃ£o foi possÃ­vel guardar a alteraÃ§Ã£o. Tenta novamente.");
      void loadSensors();
    } finally { setBusy(false); }
  };

  const ativos = rows.filter(ocupado).length;

  return (
    <section className="rounded-2xl border border-border bg-card p-4">
      <div className="mb-3 flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Radar className="h-4 w-4 text-primary" />
          <h3 className="font-medium">Detetores de PresenÃ§a</h3>
        </div>
        <span className={`text-xs px-2 py-1 rounded-full ${ativos > 0 ? "bg-emerald-500/15 text-emerald-400" : "bg-muted text-muted-foreground"}`}>
          {ativos > 0 ? `${ativos} com movimento` : "Sem movimento"}
        </span>
      </div>
      <p className="mb-3 text-xs text-muted-foreground">
        {canControl ? "Clica numa divisÃ£o para ativar/desativar o sensor de movimento." : "Estado dos sensores de movimento."}
      </p>
      <div className="grid grid-cols-2 gap-2 md:grid-cols-3">
        {rows.map((row) => {
          const on = ocupado(row);
          return (
            <Button key={row.room} type="button" variant={on ? "default" : "secondary"} disabled={!canControl || busy} onClick={() => void handleRoomClick(row.room)}
              className={`h-auto min-h-16 flex-col items-start gap-0 whitespace-normal break-words rounded-lg px-3 py-2.5 text-left text-xs transition disabled:opacity-60 ${on ? "bg-emerald-600 hover:bg-emerald-600/90 text-white" : ""}`}>
              <span className="block font-medium">{NOMES[row.room] ?? row.room}</span>
              <span className="mt-0.5 block opacity-90">{on ? "â— Movimento detetado" : "â—‹ Sem movimento"}</span>
            </Button>
          );
        })}
      </div>
      {error && <p role="alert" className="mt-2 text-xs text-destructive">{error}</p>}
    </section>
  );
}
