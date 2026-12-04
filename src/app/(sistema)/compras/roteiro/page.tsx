// Compras › Roteiro de compras (planilha Teto de Gasto, abas "Roteiro Compras <mês>").
import { redirect } from "next/navigation";
import { Roteiro } from "@/components/Roteiro";
import { lojaAtual } from "@/lib/dados";
import { hojeISO, quandoFoi } from "@/lib/datas";
import { roteirosDaLoja, semanaDeHoje } from "@/lib/planilhas/teto";

export default async function RoteiroPage() {
  const sessao = await lojaAtual();
  if (!sessao?.loja) redirect("/entrar");
  const hoje = hojeISO();
  const r = await roteirosDaLoja(sessao.loja.cnpj, hoje);
  const atual = r ? semanaDeHoje(r.roteiros, hoje) : null;
  if (!r || !atual) {
    return (
      <div className="card"><div className="soon">
        <h3>Roteiro de compras indisponível</h3>
        <p>{r?.erro ?? "Não achei abas \"Roteiro Compras <mês>\" na planilha Teto de Gasto. Ela precisa estar na pasta SE Gestão do Drive."}</p>
      </div></div>
    );
  }
  return (
    <>
      <p className="sub2" style={{ margin: "0 0 12px" }}>Lido da planilha Teto de Gasto em {quandoFoi(r.lidoEm)} · anote o que comprou na coluna &quot;Comprei&quot; da planilha.</p>
      <Roteiro roteiros={r.roteiros} mesInicial={atual.mes} semanaInicial={atual.n} />
    </>
  );
}
