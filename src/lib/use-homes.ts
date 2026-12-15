import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
export interface HomeRef { id: string; name: string; role: string }
export function useHomes() {
  const [list, setList] = useState<HomeRef[]>([]);
  const [current, setCurrent] = useState<HomeRef | null>(null);
  const [loading, setLoading] = useState(true);
  useEffect(() => {
    (async () => {
      const { data: u } = await supabase.auth.getUser();
      if (!u.user) { setLoading(false); return; }
      const { data } = await supabase
        .from("home_members")
        .select("role, home_id, homes(name)")
        .eq("user_id", u.user.id)
        .is("removed_at", null);
      const homes = (data ?? []).map((m: any) => ({ id: m.home_id, name: m.homes?.name ?? "Casa", role: m.role }));
      setList(homes);
      const saved = localStorage.getItem("casa_atual");
      const savedHome = homes.find((h) => h.id === saved) ?? null;
      // Se o utilizador foi convidado para uma casa (member/viewer), prefere essa casa
      // em vez da casa pessoal criada automaticamente.
      const preferred =
        savedHome ??
        homes.find((h) => h.role === "member" || h.role === "viewer") ??
        homes.find((h) => h.role === "owner") ??
        homes[0] ??
        null;
      setCurrent(preferred);
      setLoading(false);
    })();
  }, []);
  const select = (id: string) => {
    localStorage.setItem("casa_atual", id);
    setCurrent(list.find((h) => h.id === id) ?? null);
  };
  const refresh = async () => {
    const { data: u } = await supabase.auth.getUser();
    if (!u.user) return;
    const { data } = await supabase
      .from("home_members")
      .select("role, home_id, homes(name)")
      .eq("user_id", u.user.id)
      .is("removed_at", null);
    const homes = (data ?? []).map((m: any) => ({ id: m.home_id, name: m.homes?.name ?? "Casa", role: m.role }));
    setList(homes);
    const saved = localStorage.getItem("casa_atual");
    setCurrent(homes.find((h) => h.id === saved) ?? homes.find((h) => h.role === "member" || h.role === "viewer") ?? homes.find((h) => h.role === "owner") ?? homes[0] ?? null);
  };
  return { list, current, select, loading, refresh };
}
