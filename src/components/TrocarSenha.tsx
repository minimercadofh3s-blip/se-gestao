"use client";
// Configurações › Mudar senha (de quem já está logado).
import { useState, type FormEvent } from "react";
import { supabaseNavegador } from "@/lib/supabase/navegador";

export function TrocarSenha() {
  const [senha, setSenha] = useState("");
  const [repetir, setRepetir] = useState("");
  const [msg, setMsg] = useState<{ ok: boolean; texto: string } | null>(null);
  const [ocupado, setOcupado] = useState(false);

  async function enviar(e: FormEvent) {
    e.preventDefault();
    setMsg(null);
    if (senha !== repetir) { setMsg({ ok: false, texto: "As duas senhas não estão iguais." }); return; }
    setOcupado(true);
    const { error } = await supabaseNavegador().auth.updateUser({ password: senha });
    setOcupado(false);
    if (!error) { setSenha(""); setRepetir(""); setMsg({ ok: true, texto: "Senha trocada! Use a nova no próximo acesso." }); return; }
    const m = error.message;
    setMsg({ ok: false, texto: /should be different|same/i.test(m) ? "A nova senha precisa ser diferente da atual." : /at least 6|password should be/i.test(m) ? "A senha precisa ter pelo menos 6 caracteres." : /session|jwt|auth|reauth/i.test(m) ? "Por segurança, saia e entre de novo antes de trocar a senha." : "Não deu certo: " + m });
  }

  return (
    <form onSubmit={enviar} className="entrada-form" style={{ maxWidth: 380 }}>
      <label>Senha nova<input type="password" required minLength={6} autoComplete="new-password" value={senha} onChange={(e) => setSenha(e.target.value)} /></label>
      <label>Repita a senha nova<input type="password" required minLength={6} autoComplete="new-password" value={repetir} onChange={(e) => setRepetir(e.target.value)} /></label>
      {msg && <p className={"entrada-msg " + (msg.ok ? "ok" : "erro")}>{msg.texto}</p>}
      <button className="btn" disabled={ocupado}>{ocupado ? "Aguarde…" : "Salvar senha nova"}</button>
    </form>
  );
}
