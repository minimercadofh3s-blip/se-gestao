// Configurações: aparência (tema, cor, tamanho do texto), como o site chama você, senha e atalhos.
import Link from "next/link";
import { redirect } from "next/navigation";
import { Aparencia } from "@/components/Aparencia";
import { TrocarApelido } from "@/components/TrocarApelido";
import { TrocarSenha } from "@/components/TrocarSenha";
import { lojaAtual } from "@/lib/dados";
import { apelidoAtual } from "@/lib/apelido";
import { preferencias } from "@/lib/preferenciasServidor";
import { cookies } from "next/headers";
import { QuadrosPainel } from "@/components/QuadrosPainel";
import { COOKIE_QUADROS, lerOcultos } from "@/lib/quadrosPainel";

export default async function Configuracoes() {
  const sessao = await lojaAtual();
  if (!sessao?.loja) redirect("/entrar");
  const [pref, apelido, ck] = await Promise.all([preferencias(), apelidoAtual(), cookies()]);
  return (
    <div className="grid">
      <div className="card c6">
        <div className="ch"><h2>Aparência</h2><span className="sub2">Vale só para este aparelho</span></div>
        <div className="cb"><Aparencia atual={pref} /></div>
      </div>
      <div className="card c6">
        <div className="ch"><h2>Como o site chama você</h2><span className="sub2">Aparece no Painel, no Plano de ação e na Assist FH</span></div>
        <div className="cb"><p style={{ margin: 0, fontSize: 15 }}>Oi, <TrocarApelido atual={apelido} />, tudo bem?</p><p className="sub2" style={{ margin: "8px 0 0" }}>Toque no nome sublinhado para trocar.</p></div>
      </div>
      <div className="card c12" id="quadros">
        <div className="ch"><h2>Quadros do Painel</h2><span className="sub2">Vale só para este aparelho</span></div>
        <QuadrosPainel ocultos={lerOcultos(ck.get(COOKIE_QUADROS)?.value)} />
      </div>
      <div className="card c6" id="senha">
        <div className="ch"><h2>Mudar senha</h2><span className="sub2">{sessao.email}</span></div>
        <div className="cb"><TrocarSenha /></div>
      </div>
      <div className="card c6">
        <div className="ch"><h2>Ajuda</h2></div>
        <div className="cb">
          <div className="kv"><span>Manual da plataforma<small>A rotina do dia, da segunda-feira e do mês, passo a passo</small></span><Link className="btn-sec" href="/configuracoes/manual">Abrir</Link></div>
          <div className="kv"><span>Loja<small>{sessao.loja.razao_social ?? sessao.loja.nome} · CNPJ {sessao.loja.cnpj}</small></span><b>{sessao.loja.papel === "dono" ? "Dono" : sessao.loja.papel === "gerente" ? "Gerente" : "Equipe"}</b></div>
          <form action="/auth/sair" method="post" style={{ marginTop: 14 }}><button className="btn-sec">Sair do sistema</button></form>
        </div>
      </div>
    </div>
  );
}
