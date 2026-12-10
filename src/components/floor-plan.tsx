import planta from "@/assets/planta.jpg";
import { Lightbulb, AppWindow, PanelTopClose, Tv, Home, Radar, UserRound } from "lucide-react";
import { Button } from "@/components/ui/button";
import { lazy, Suspense, useEffect, useState, type ComponentType } from "react";
import type { Scene3D } from "@/components/house-3d";
const House3D = lazy(() => import("@/components/house-3d"));

interface Room {
  light: boolean;
  window: boolean;
  ac: { on: boolean };
  tv: { on: boolean };
}
interface Quarto {
  id: string;
  nome: string;
  Icon: ComponentType<{ className?: string }>;
  cor: string;
  tv: boolean;
}

const WIN: Record<string, { x: number; y: number }> = {
  quarto1: { x: 6, y: 22 },
  banheiro: { x: 54, y: 3 },
  quarto2: { x: 95, y: 24 },
  corredor: { x: 70, y: 42.9 },
  sala: { x: 8, y: 70 },
  cozinha: { x: 95, y: 75 },
};

const POS: Record<string, { x: number; y: number }> = {
  quarto1: { x: 20.7, y: 22.1 },
  banheiro: { x: 54.1, y: 10.5 },
  quarto2: { x: 80.1, y: 23.8 },
  corredor: { x: 58, y: 42.9 },
  sala: { x: 46, y: 67 },
  cozinha: { x: 87, y: 63 },
};

// PosiÃ§Ãµes dos detetores de presenÃ§a (dentro de cada divisÃ£o)
const RADAR_POS: Record<string, { x: number; y: number }> = {
  quarto1: { x: 30, y: 32 },
  banheiro: { x: 54, y: 24 },
  quarto2: { x: 78, y: 32 },
  corredor: { x: 52, y: 52 },
  sala: { x: 56, y: 78 },
  cozinha: { x: 76, y: 78 },
};

export function FloorPlan({
  quartos,
  rooms,
  selected,
  onSelect,
  onToggleLight,
  onSetDoor,
  onSetAll,
  onToggleTV,
  onScene,
  presence,
  onTogglePresence,
  canControlPresence,
  sirenOn,
  onSiren,
}: {
  sirenOn?: boolean;
  onSiren?: () => void;
  onToggleTV?: (id: string) => void;
  onScene?: (s: Scene3D) => void;
  presence?: Record<string, string | null>;
  onTogglePresence?: (room: string) => void;
  canControlPresence?: boolean;
  quartos: readonly Quarto[];
  rooms: Record<string, Room>;
  selected: string;
  onSelect: (id: string) => void;
  onToggleLight: (id: string) => void;
  onSetDoor: (id: string, open: boolean) => void;
  onSetAll: (key: "light" | "window" | "ac" | "tv", on: boolean) => void;
}) {
  const [mode, setMode] = useState<"2d" | "3d">("2d");
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);

  if (mode === "3d" && mounted) {
    return (
      <Suspense fallback={<div className="col-span-12 h-[340px] lg:h-[520px] animate-pulse rounded-3xl bg-muted" />}>
        <House3D quartos={quartos} rooms={rooms} presence={presence ?? {}} selected={selected} onSelect={onSelect}
          onToggleLight={onToggleLight} onToggleWindow={(id) => onSetDoor(id, !rooms[id]?.window)}
          onToggleTV={(id) => onToggleTV?.(id)} onTogglePresence={onTogglePresence} canControlPresence={canControlPresence}
          onScene={(s) => onScene?.(s)}
          onAllOff={() => { onSetAll("light", false); }} onBack={() => setMode("2d")} sirenOn={!!sirenOn} onSiren={() => onSiren?.()} />
      </Suspense>
    );
  }

  const selecionado = quartos.find((q) => q.id === selected);
  const detetadoSelecionado = !!presence?.[selected];

  return (
    <section className="col-span-12 grid grid-cols-12 gap-4">
      <nav className="col-span-12 lg:col-span-2 flex lg:flex-col gap-2 overflow-x-auto rounded-2xl border border-border bg-card/60 p-2">
        <div className="flex items-center gap-2 rounded-xl bg-primary px-3 py-2.5 text-sm font-medium text-primary-foreground shrink-0">
          <Home className="h-4 w-4" /> Planta da Casa
        </div>
        {quartos.map((q) => (
          <button
            key={q.id}
            onClick={() => onSelect(q.id)}
            className={`flex items-center gap-2 rounded-xl px-3 py-2.5 text-sm shrink-0 transition ${
              selected === q.id ? "bg-accent text-foreground" : "text-muted-foreground hover:bg-accent/60"
            }`}
          >
            <span style={{ color: q.cor }}><q.Icon className="h-4 w-4" /></span>
            {q.nome}
          </button>
        ))}
      </nav>

      <div className="col-span-12 lg:col-span-7 relative overflow-hidden rounded-2xl border border-border bg-card/60 p-2">
        <button onClick={() => setMode("3d")} className="absolute right-4 top-4 z-10 rounded-full bg-primary px-3 py-1 text-xs font-semibold text-primary-foreground">Ver em 3D</button>
        <div className="relative">
          <img src={planta} alt="Planta da casa" className="w-full rounded-xl" />

          {quartos.map((q) => {
            const w = WIN[q.id];
            if (!w) return null;
            const open = rooms[q.id]?.window;
            return (
              <button
                key={`w-${q.id}`}
                onClick={() => { onSetDoor(q.id, !open); onSelect(q.id); }}
                title={`Janela - ${q.nome}`}
                aria-label={`Janela ${q.nome} ${open ? "aberta" : "fechada"}`}
                className="absolute -translate-x-1/2 -translate-y-1/2"
                style={{ left: `${w.x}%`, top: `${w.y}%` }}
              >
                <span
                  className={`flex h-7 w-7 items-center justify-center rounded-md border-2 transition ${open ? "bg-primary text-primary-foreground" : "bg-background text-foreground"}`}
                  style={{ borderColor: q.cor }}
                >
                  {open ? <AppWindow className="h-4 w-4" /> : <PanelTopClose className="h-4 w-4" />}
                </span>
              </button>
            );
          })}

          {quartos.map((q) => {
            const p = POS[q.id];
            const on = rooms[q.id]?.light;
            if (!p) return null;
            return (
              <button
                key={q.id}
                onClick={() => { onToggleLight(q.id); onSelect(q.id); }}
                title={`Luz - ${q.nome}`}
                className="absolute -translate-x-1/2 -translate-y-1/2 rounded-full transition"
                style={{ left: `${p.x}%`, top: `${p.y}%` }}
              >
                <span
                  className="block h-9 w-9 rounded-full border-2 flex items-center justify-center"
                  style={{
                    borderColor: q.cor,
                    background: on ? q.cor : "var(--background)",
                    boxShadow: on ? `0 0 28px 10px ${q.cor}` : "none",
                    opacity: on ? 1 : 0.85,
                  }}
                >
                  <Lightbulb className="h-4 w-4" />
                </span>
              </button>
            );
          })}

          {quartos.map((q) => {
            const p = RADAR_POS[q.id];
            if (!p) return null;
            const detetado = !!presence?.[q.id];
            return (
              <button
                key={`radar-${q.id}`}
                type="button"
                onClick={() => {
                  onSelect(q.id);
                  if (canControlPresence) onTogglePresence?.(q.id);
                }}
                title={detetado ? `Detetor ativo - ${q.nome} (clicar para desativar)` : `Detetor de presenÃ§a - ${q.nome} (clicar para ativar)`}
                aria-label={`Detetor de presenÃ§a ${q.nome}: ${detetado ? "movimento detetado" : "sem movimento"}`}
                aria-pressed={detetado}
                className={`absolute -translate-x-1/2 -translate-y-1/2 rounded-full border-2 p-1.5 shadow-md transition ${detetado ? "bg-emerald-500 text-white border-emerald-200 ring-2 ring-emerald-400/40" : "bg-background/95 text-muted-foreground border-border hover:bg-accent hover:text-foreground"} ${canControlPresence ? "cursor-pointer" : "cursor-default"}`}
                style={{ left: `${p.x}%`, top: `${p.y}%` }}
              >
                <Radar className={`h-4 w-4 ${detetado ? "animate-pulse" : ""}`} />
              </button>
            );
          })}

          {quartos.map((q) => {
            const p = RADAR_POS[q.id];
            if (!p || !presence?.[q.id]) return null;
            return (
              <div
                key={`person-${q.id}`}
                className="pointer-events-none absolute -translate-x-1/2 -translate-y-1/2"
                style={{ left: `${p.x}%`, top: `calc(${p.y}% + 28px)` }}
                title={`Pessoa detetada em ${q.nome}`}
              >
                <span className="flex h-7 w-7 items-center justify-center rounded-full bg-emerald-500 text-white shadow-md ring-2 ring-emerald-200/60">
                  <UserRound className="h-4 w-4" />
                </span>
              </div>
            );
          })}
        </div>
      </div>

      <aside className="col-span-12 lg:col-span-3 flex min-w-0 rounded-xl border border-border bg-muted/30 p-4">
        <div className="w-full">
          <p className="text-xs text-muted-foreground">PresenÃ§a por divisÃ£o</p>
          <h4 className="mt-1 text-lg font-semibold break-words">Detetores da casa</h4>
          <div className="mt-3 space-y-2">
            {quartos.map((q) => {
              const detetado = !!presence?.[q.id];
              const isSelected = selected === q.id;
              return (
                <button
                  key={q.id}
                  type="button"
                  onClick={() => { onSelect(q.id); if (canControlPresence) onTogglePresence?.(q.id); }}
                  className={`flex w-full items-center justify-between gap-2 rounded-lg border px-3 py-2 text-left text-sm transition ${isSelected ? "border-primary/40 bg-accent" : "border-transparent hover:bg-accent/60"} ${canControlPresence ? "cursor-pointer" : "cursor-default"}`}
                >
                  <span className="flex min-w-0 items-center gap-2">
                    <Radar className={`h-4 w-4 shrink-0 ${detetado ? "text-emerald-400" : "text-muted-foreground"}`} />
                    <span className="truncate">{q.nome}</span>
                  </span>
                  <span className={`shrink-0 rounded-full px-2 py-0.5 text-[11px] font-medium ${detetado ? "bg-emerald-500/15 text-emerald-400" : "bg-muted text-muted-foreground"}`}>
                    {detetado ? "Detetado" : "Sem movimento"}
                  </span>
                </button>
              );
            })}
          </div>
          <p className="mt-3 text-xs text-muted-foreground">
            {canControlPresence ? "Clica numa divisÃ£o para ligar/desligar o sensor." : "Estado dos sensores por divisÃ£o."}
          </p>
        </div>
      </aside>
    </section>
  );
}
