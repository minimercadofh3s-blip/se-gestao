"use client";
// Tela de entrada: entrar com e-mail e senha, ou criar a conta (com confirmação por e-mail).
import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { supabaseNavegador } from "@/lib/supabase/navegador";

const traduzir = (m: string) =>
  /invalid login credentials/i.test(m) ? "E-mail ou senha incorretos."
  : /email not confirmed/i.test(m) ? "Confirme seu e-mail antes de entrar: abra o link que enviamos para a sua caixa de entrada."
  : /already registered/i.test(m) ? "Este e-mail já tem conta. Use a opção Entrar."
  : /at least 6|password should be/i.test(m) ? "A senha precisa ter pelo menos 6 caracteres."
  : /failed to fetch|network|load failed/i.test(m) ? "Sem conexão com o banco de dados. Confira a internet e o endereço no arquivo .env.local."
  : /rate limit|too many/i.test(m) ? "Muitas tentativas seguidas. Espere alguns minutos e tente de novo."
  : "Não deu certo: " + m;

export function FormularioEntrada({ erroLink }: { erroLink: boolean }) {
  const router = useRouter();
  const [modo, setModo] = useState<"entrar" | "criar">("entrar");
  const [email, setEmail] = useState("");
  const [senha, setSenha] = useState("");
  const [msg, setMsg] = useState<{ tipo: "ok" | "erro"; texto: string } | null>(
    erroLink ? { tipo: "erro", texto: "O link de confirmação não funcionou ou já foi usado. Tente entrar com e-mail e senha." } : null,
  );
  const [ocupado, setOcupado] = useState(false);

  async function enviar(e: FormEvent) {
    e.preventDefault();
    setOcupado(true);
    setMsg(null);
    const supabase = supabaseNavegador();
    if (modo === "entrar") {
      const { error } = await supabase.auth.signInWithPassword({ email, password: senha });
      if (error) setMsg({ tipo: "erro", texto: traduzir(error.message) });
      else { router.replace("/"); router.refresh(); return; }
    } else {
      const { data, error } = await supabase.auth.signUp({
        email, password: senha, options: { emailRedirectTo: window.location.origin + "/auth/confirmar" },
      });
      if (error) setMsg({ tipo: "erro", texto: traduzir(error.message) });
      else if (data.session) { router.replace("/"); router.refresh(); return; }
      else setMsg({ tipo: "ok", texto: "Conta criada. Enviamos um link para " + email + ": abra o e-mail neste mesmo computador e clique no link para confirmar." });
    }
    setOcupado(false);
  }

  return (
    <form onSubmit={enviar} className="entrada-form">
      <div className="seg" style={{ width: "100%" }}>
        <button type="button" className={modo === "entrar" ? "on" : ""} style={{ flex: 1, justifyContent: "center" }} onClick={() => { setModo("entrar"); setMsg(null); }}>Entrar</button>
        <button type="button" className={modo === "criar" ? "on" : ""} style={{ flex: 1, justifyContent: "center" }} onClick={() => { setModo("criar"); setMsg(null); }}>Criar conta</button>
      </div>
      <label>E-mail<input type="email" required autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} /></label>
      <label>Senha<input type="password" required minLength={6} autoComplete={modo === "entrar" ? "current-password" : "new-password"} value={senha} onChange={(e) => setSenha(e.target.value)} /></label>
      {msg && <p className={"entrada-msg " + msg.tipo}>{msg.texto}</p>}
      <button className="btn" disabled={ocupado}>{ocupado ? "Aguarde…" : modo === "entrar" ? "Entrar" : "Criar conta"}</button>
    </form>
  );
}
