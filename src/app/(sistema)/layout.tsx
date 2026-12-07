// Moldura do sistema (só para quem fez login): cabeçalho, abas dos módulos e Assist FH.
import Link from "next/link";
import { redirect } from "next/navigation";
import { NavModulos } from "@/components/Navegacao";
import { AssistFH } from "@/components/AssistFH";
import { MenuUsuario } from "@/components/MenuUsuario";
import { BotaoAtualizar } from "@/components/BotaoAtualizar";
import { BuscaAutomatica } from "@/components/BuscaReceita";
import { BuscaGeral } from "@/components/BuscaGeral";
import { BarraInferior } from "@/components/BarraInferior";
import { lojaAtual, resumoDoDia } from "@/lib/dados";
import { apelidoAtual } from "@/lib/apelido";
import { agoraTexto } from "@/lib/datas";
import { lerPlanilhasSeAntigas } from "@/lib/planilhas/sincronizar";

export default async function SistemaLayout({ children }: { children: React.ReactNode }) {
  const sessao = await lojaAtual();
  if (!sessao) redirect("/entrar");
  const { loja, email } = sessao;
  // Lê as planilhas do Google se a última leitura foi há mais de 10 minutos.
  if (loja) await lerPlanilhasSeAntigas(loja.id);
  const pendencias = loja ? (await resumoDoDia(loja.id)).pendencias.length : 0;
  const iniciais = (loja?.razao_social ?? email).replace(/[^A-Za-zÀ-ú ]/g, "").split(" ").filter(Boolean).map((p) => p[0]).slice(0, 2).join("").toUpperCase();

  return (
    <>
      <header className="hdr">
        <div className="hin">
          <Link className="logo" href="/">
            <div className="m">SE</div>
            <div><b>SE Gestão</b><small>{loja?.nome ?? "Acesso pendente"}</small></div>
          </Link>
          <div className="hr">
            {loja && <span className="chipx st">{loja.razao_social} · CNPJ {loja.cnpj}</span>}
            {loja && <BuscaGeral />}
            <BotaoAtualizar hora={agoraTexto()} />
            <MenuUsuario iniciais={iniciais} email={email} loja={loja?.nome ?? null} />
          </div>
        </div>
      </header>
      {loja ? (
        <>
          <NavModulos pendencias={pendencias} />
          <main>{children}</main>
          <AssistFH apelido={await apelidoAtual()} />
          <BuscaAutomatica />
          <BarraInferior pendencias={pendencias} />
        </>
      ) : (
        <main>
          <div className="card" style={{ maxWidth: 560, margin: "40px auto" }}>
            <div className="soon">
              <h3>Seu acesso ainda não foi liberado</h3>
              <p>Você entrou como <b>{email}</b>, mas ainda não está ligado a nenhuma loja.</p>
              <p>Peça ao dono da loja para liberar o seu acesso. Depois, recarregue esta página.</p>
              <form action="/auth/sair" method="post" style={{ marginTop: 18 }}>
                <button className="btn-sec">Sair</button>
              </form>
            </div>
          </div>
        </main>
      )}
    </>
  );
}
