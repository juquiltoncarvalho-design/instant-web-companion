import { createFileRoute, Outlet, redirect } from "@tanstack/react-router";
import { supabase } from "@/integrations/supabase/client";

export const Route = createFileRoute("/_authenticated")({
  ssr: false,
  beforeLoad: async () => {
    const { data } = await supabase.auth.getUser();
    if (!data.user) throw redirect({ to: "/auth" });

    const { data: profile } = await supabase
      .from("profiles")
      .select("blocked")
      .eq("id", data.user.id)
      .maybeSingle();

    if (profile?.blocked) {
      await supabase.auth.signOut();
      throw redirect({ href: "/auth?blocked=1" });
    }
  },
  component: () => <Outlet />,
});
