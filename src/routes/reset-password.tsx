import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";

export const Route = createFileRoute("/reset-password")({
  ssr: false,
  head: () => ({ meta: [{ title: "Recuperar palavra-passe — Casa Inteligente" }] }),
  component: ResetPasswordPage,
});

function ResetPasswordPage() {
  const navigate = useNavigate();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [msg, setMsg] = useState("");
  const [modoRecuperacao, setModoRecuperacao] = useState(false);

  useEffect(() => {
    const hash = window.location.hash;
    if (hash.includes("type=recovery")) setModoRecuperacao(true);

    const { data: sub } = supabase.auth.onAuthStateChange((event) => {
      if (event === "PASSWORD_RECOVERY") setModoRecuperacao(true);
    });

    void (async () => {
      const { data } = await supabase.auth.getSession();
      if (data.session && hash.includes("type=recovery")) setModoRecuperacao(true);
    })();

    return () => sub.subscription.unsubscribe();
  }, []);

  const enviar = async (e: React.FormEvent) => {
    e.preventDefault();
    setMsg("");
    const { error } = await supabase.auth.resetPasswordForEmail(email, {
      redirectTo: window.location.origin + "/reset-password",
    });
    setMsg(error ? error.message : "Enviámos um link de recuperação para o teu email.");
  };

  const definirNovaPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setMsg("");
    if (password.length < 10) return setMsg("A palavra-passe precisa de pelo menos 10 caracteres.");
    const { error } = await supabase.auth.updateUser({ password });
    if (error) return setMsg(error.message);
    setMsg("Palavra-passe atualizada. A entrar...");
    setTimeout(() => navigate({ to: "/casa" }), 800);
  };

  return (
    <div className="flex min-h-screen items-center justify-center bg-background p-4 text-foreground">
      <form onSubmit={modoRecuperacao ? definirNovaPassword : enviar} className="w-full max-w-sm space-y-3 rounded-2xl border border-border bg-card p-6">
        <h1 className="text-2xl font-light">{modoRecuperacao ? "Nova palavra-passe" : "Recuperar palavra-passe"}</h1>
        {modoRecuperacao ? (
          <>
            <p className="text-sm text-muted-foreground">Escolhe uma nova palavra-passe para a tua conta.</p>
            <input className="w-full rounded-md border border-border bg-background px-3 py-2" type="password" required placeholder="Nova palavra-passe (mín. 10 caracteres)" value={password} onChange={(e) => setPassword(e.target.value)} />
            <button className="w-full rounded-md bg-primary px-3 py-2 text-primary-foreground">Guardar palavra-passe</button>
          </>
        ) : (
          <>
            <input className="w-full rounded-md border border-border bg-background px-3 py-2" type="email" required placeholder="Email" value={email} onChange={(e) => setEmail(e.target.value)} />
            <button className="w-full rounded-md bg-primary px-3 py-2 text-primary-foreground">Enviar link</button>
          </>
        )}
        <button type="button" onClick={() => navigate({ to: "/auth" })} className="w-full text-sm text-muted-foreground">Voltar ao login</button>
        {msg && <p className="text-sm text-muted-foreground">{msg}</p>}
      </form>
    </div>
  );
}