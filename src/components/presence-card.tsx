import { useCallback, useEffect, useMemo, useState } from "react";
import { UserPlus, Users, X } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { parsePerson, planPresenceChange, type SensorRow } from "@/lib/presence-state";

const NOMES: Record<string, string> = { sala: "Sala", quarto1: "Quarto Principal", quarto2: "Quarto 2", cozinha: "Cozinha", banheiro: "Casa de Banho", corredor: "Corredor" };

export function PresenceCard({ homeId, canControl }: { homeId: string | null; canControl: boolean }) {
  const [rows, setRows] = useState<SensorRow[]>([]);
  const [members, setMembers] = useState<string[]>([]);
  const [extraPeople, setExtraPeople] = useState<string[]>([]);
  const [selected, setSelected] = useState<string | null>(null);
  const [newName, setNewName] = useState("");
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

  const loadMembers = useCallback(async () => {
    if (!homeId) return;
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return setMembers([]);
    const { data: profile } = await supabase.from("profiles").select("display_name, email").eq("id", user.id).maybeSingle();
    const name = (profile?.display_name || profile?.email || user.email || "Eu").trim();
    setMembers(name ? [name] : ["Eu"]);
    setSelected((cur) => cur ?? (name || "Eu"));
  }, [homeId]);

  useEffect(() => {
    setRows([]); setMembers([]); setSelected(null);
    if (!homeId) return;
    void loadSensors(); void loadMembers();
    const name = `presence_card_${homeId}`;
    // evita colisÃ£o com canal antigo jÃ¡ subscrito
    for (const c of supabase.getChannels()) {
      if (c.topic === `realtime:${name}`) void supabase.removeChannel(c);
    }
    const channel = supabase.channel(name);
    channel.on("postgres_changes", { event: "*", schema: "public", table: "presence_sensors", filter: `home_id=eq.${homeId}` }, () => void loadSensors());
    channel.subscribe();
    return () => { void supabase.removeChannel(channel); };
  }, [homeId, loadSensors, loadMembers]);

  const people = useMemo(() => {
    const detected = rows.map(parsePerson).filter((name): name is string => Boolean(name));
    const base = members.length ? members : [...new Set([...extraPeople, ...detected])];
    return [...new Set([...base, ...detected])].sort((a, b) => a.localeCompare(b, "pt")).slice(0, 1);
  }, [rows, members, extraPeople]);

  useEffect(() => {
    if (!selected && people.length === 1) setSelected(people[0]);
  }, [people, selected]);

  const roomOf = (person: string) => rows.find((row) => parsePerson(row) === person)?.room ?? null;

  const handleRoomClick = async (room: string) => {
    if (!homeId || busy) return;
    const changes = planPresenceChange(rows, room, selected, canControl);
    if (!changes.length) return;
    const previous = rows;
    setBusy(true); setError(null);
    setRows((current) => current.map((row) => changes.find((change) => change.room === row.room) ?? row));
    try {
      for (const change of changes) {
        // Grava sÃ³ o campo `source` para nÃ£o disparar o gatilho de auditoria
        // desatualizado (audit_log sem coluna home_id) na base ao vivo.
        const { error: updateError } = await supabase
          .from("presence_sensors")
          .update({ source: change.source })
          .eq("home_id", homeId)
          .eq("room", change.room);
        if (updateError) throw updateError;
      }
    } catch {
      setRows(previous);
      setError("NÃ£o foi possÃ­vel guardar a alteraÃ§Ã£o. Tenta novamente.");
      void loadSensors();
    } finally { setBusy(false); }
  };

  const addPerson = () => {
    const name = newName.trim();
    if (!name) return;
    if (!people.includes(name)) setExtraPeople((current) => [...current, name]);
    setSelected(name); setNewName("");
  };

  return (
    <section className="rounded-2xl border border-border bg-card p-4">
      <div className="mb-3 flex items-center gap-2"><Users className="h-4 w-4 text-primary" /><h3 className="font-medium">Detetores de PresenÃ§a</h3></div>
      <p className="mb-2 text-xs text-muted-foreground">{canControl ? "Clica na divisÃ£o onde estÃ¡s para marcar a tua presenÃ§a (sÃ³ 1 pessoa por divisÃ£o)." : "PresenÃ§a registada"}</p>
      <div className="flex flex-wrap gap-1.5">
        {!people.length && <span className="text-xs text-muted-foreground">A carregar...</span>}
        {people.map((name) => {
          const room = roomOf(name);
          const isExtra = extraPeople.includes(name) && !members.includes(name) && !room;
          return (
            <span key={name} className={`inline-flex items-center rounded-full text-xs ${selected === name ? "bg-primary text-primary-foreground" : room ? "bg-accent text-accent-foreground" : "bg-muted text-muted-foreground"}`}>
              <Button type="button" variant="ghost" size="sm" aria-pressed={selected === name} disabled={!canControl} onClick={() => setSelected((current) => current === name ? null : name)} className="h-auto whitespace-normal break-all px-3 py-1 text-inherit disabled:cursor-default">
                {name}{room ? ` Â· ${NOMES[room] ?? room}` : ""}
              </Button>
              {isExtra && canControl && <Button type="button" variant="ghost" size="icon" aria-label={`Remover ${name}`} title={`Remover ${name}`} onClick={() => { setExtraPeople((current) => current.filter((p) => p !== name)); if (selected === name) setSelected(null); }} className="h-6 w-6 shrink-0"><X className="h-3 w-3" /></Button>}
            </span>
          );
        })}
      </div>
      <div className="mt-3 grid grid-cols-2 gap-2 md:grid-cols-3">
        {rows.map((row) => {
          const person = parsePerson(row);
          const occupied = Boolean(person);
          return (
            <Button key={row.room} type="button" variant={occupied ? "default" : "secondary"} disabled={!canControl || busy} onClick={() => void handleRoomClick(row.room)}
              className={`h-auto min-h-16 flex-col items-start gap-0 whitespace-normal break-words rounded-lg px-3 py-2.5 text-left text-xs transition disabled:opacity-60 ${selected && person === selected ? "ring-2 ring-ring" : ""}`}>
              <span className="block font-medium">{NOMES[row.room] ?? row.room}</span>
              <span className="mt-0.5 block opacity-90">{occupied ? (person !== "AlguÃ©m" ? `Presente: ${person}` : "AlguÃ©m presente") : "Vazio"}</span>
            </Button>
          );
        })}
      </div>
      {selected && canControl && <p className="mt-2 text-[11px] text-muted-foreground"><strong>{selected}</strong>: clica numa divisÃ£o para marcar. Clica na mesma para retirar.</p>}
      {error && <p role="alert" className="mt-2 text-xs text-destructive">{error}</p>}
    </section>
  );
}
