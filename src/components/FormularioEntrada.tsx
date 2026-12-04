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
  : /should be different|same.*password/i.test(m) ? "A nova senha precisa ser diferente da antiga."
  : /rate limit|too many|security purposes/i.test(m) ? "Muitas tentativas seguidas. Espere alguns minutos e tente de novo."
  : "Não deu certo: " + m;

export function FormularioEntrada({ erroLink }: { erroLink: boolean }) {
  const router = useRouter();
  const [modo, setModo] = useState<"entrar" | "criar" | "recuperar">("entrar");
  const [emailDigitado, setEmail] = useState("");
  const [senha, setSenha] = useState("");
  const [msg, setMsg] = useState<{ tipo: "ok" | "erro"; texto: string } | null>(
    erroLink ? { tipo: "erro", texto: "O link de confirmação não funcionou ou já foi usado. Tente entrar com e-mail e senha." } : null,
  );
  const [ocupado, setOcupado] = useState(false);
  const [ver, setVer] = useState(false);

  async function enviar(e: FormEvent) {
    e.preventDefault();
    setOcupado(true);
    setMsg(null);
    const email = emailDigitado.trim().toLowerCase();
    const supabase = supabaseNavegador();
    if (modo === "recuperar") {
      const { error } = await supabase.auth.resetPasswordForEmail(email, {
        redirectTo: window.location.origin + "/auth/confirmar?proximo=/nova-senha",
      });
      if (error) setMsg({ tipo: "erro", texto: traduzir(error.message) });
      else setMsg({ tipo: "ok", texto: "Pronto. Se " + email + " tiver conta, chega um e-mail em instantes. Abra o link nesse mesmo aparelho e navegador para criar a senha nova." });
    } else if (modo === "entrar") {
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
      <label>E-mail<input type="email" required autoComplete="email" autoCapitalize="none" autoCorrect="off" spellCheck={false} value={emailDigitado} onChange={(e) => setEmail(e.target.value)} /></label>
      {modo === "recuperar" ? (
        <p style={{ fontSize: 13, color: "var(--mute)", margin: 0 }}>Digite seu e-mail. Vamos mandar um link para você criar uma senha nova.</p>
      ) : (<>
        <label>Senha<input type={ver ? "text" : "password"} required minLength={6} autoCapitalize="none" autoCorrect="off" spellCheck={false} autoComplete={modo === "entrar" ? "current-password" : "new-password"} value={senha} onChange={(e) => setSenha(e.target.value)} /></label>
        <label style={{ flexDirection: "row", alignItems: "center", gap: 8, fontWeight: 500 }}><input type="checkbox" checked={ver} onChange={(e) => setVer(e.target.checked)} style={{ width: 18, height: 18, padding: 0, accentColor: "var(--brand)" }} /> Mostrar senha</label>
      </>)}
      {msg && <p className={"entrada-msg " + msg.tipo}>{msg.texto}</p>}
      <button className="btn" disabled={ocupado}>{ocupado ? "Aguarde…" : modo === "entrar" ? "Entrar" : modo === "criar" ? "Criar conta" : "Enviar link"}</button>
      {modo === "entrar" && (
        <button type="button" className="btn-sec" onClick={() => { setModo("recuperar"); setMsg(null); }}>Esqueci minha senha</button>
      )}
      {modo === "recuperar" && (
        <button type="button" className="btn-sec" onClick={() => { setModo("entrar"); setMsg(null); }}>Voltar para entrar</button>
      )}
    </form>
  );
}
