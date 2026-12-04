"use client";
// Troca a senha de quem está logado (chegou pelo link do e-mail de recuperação).
import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { supabaseNavegador } from "@/lib/supabase/navegador";

export function FormularioNovaSenha() {
  const router = useRouter();
  const [senha, setSenha] = useState("");
  const [repetir, setRepetir] = useState("");
  const [erro, setErro] = useState("");
  const [ocupado, setOcupado] = useState(false);

  async function enviar(e: FormEvent) {
    e.preventDefault();
    setErro("");
    if (senha !== repetir) { setErro("As duas senhas não estão iguais."); return; }
    setOcupado(true);
    const { error } = await supabaseNavegador().auth.updateUser({ password: senha });
    if (!error) { router.replace("/"); router.refresh(); return; }
    const m = error.message;
    setErro(
      /should be different|same/i.test(m) ? "A nova senha precisa ser diferente da antiga."
      : /at least 6|password should be/i.test(m) ? "A senha precisa ter pelo menos 6 caracteres."
      : /session|jwt|auth/i.test(m) ? "O link expirou. Volte para a tela de entrada e peça outro em \"Esqueci minha senha\"."
      : "Não deu certo: " + m,
    );
    setOcupado(false);
  }

  return (
    <form onSubmit={enviar} className="entrada-form">
      <label>Senha nova<input type="password" required minLength={6} autoComplete="new-password" value={senha} onChange={(e) => setSenha(e.target.value)} /></label>
      <label>Repita a senha nova<input type="password" required minLength={6} autoComplete="new-password" value={repetir} onChange={(e) => setRepetir(e.target.value)} /></label>
      {erro && <p className="entrada-msg erro">{erro}</p>}
      <button className="btn" disabled={ocupado}>{ocupado ? "Aguarde…" : "Salvar senha nova"}</button>
    </form>
  );
}
