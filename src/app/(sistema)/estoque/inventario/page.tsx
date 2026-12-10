// Estoque › Inventário rotativo (planilha "Inventário Rotativo" do mês).
import { redirect } from "next/navigation";
import { BotaoPdf } from "@/components/BotaoPdf";
import { AtualizarPlanilha } from "@/components/AtualizarPlanilha";
import { Kpi, Pill, Prog } from "@/components/ui";
import { lojaAtual } from "@/lib/dados";
import { ddmm, hojeISO } from "@/lib/datas";
import { inventarioDaLoja } from "@/lib/planilhas/inventario";
import type { SetorInv } from "@/lib/planilhas/lerInventario";

function status(s: SetorInv, hoje: string): [string, string] {
  if (s.concluido) return ["Concluído", "p-ok"];
  if (s.data === hoje) return ["Hoje", "p-warn"];
  if (s.data && s.data < hoje) return ["Atrasado", "p-bad"];
  return ["A fazer", "p-mute"];
}
const qtd = (n: number | null) => (n == null ? "—" : n.toLocaleString("pt-BR"));

export default async function Inventario() {
  const sessao = await lojaAtual();
  if (!sessao?.loja) redirect("/entrar");
  const r = await inventarioDaLoja(sessao.loja.cnpj);
  if (!r) return <div className="aviso-exemplo">Esta loja ainda não tem a planilha de inventário rotativo ligada ao sistema.</div>;
  const quadro = <div className="card c12"><AtualizarPlanilha titulo={"Planilha " + (r.dados?.titulo ?? "Inventário Rotativo")} ultima={r.lidoEm ?? null} erro={r.erro ?? null} /></div>;
  if (!r.dados) return <div className="grid">{quadro}</div>;
  const { setores, itens, regras } = r.dados;
  const hoje = hojeISO();
  const feitos = setores.filter((s) => s.concluido).length;
  const atrasados = setores.filter((s) => status(s, hoje)[0] === "Atrasado");
  const deHoje = setores.find((s) => s.data === hoje);
  const proximo = setores.find((s) => !s.concluido && s.data && s.data >= hoje);
  const lancados = itens.filter((i) => i.lancado).length;
  const porSetor = [...new Set(itens.map((i) => i.setor || "Sem setor"))];

  return (
    <div className="grid">
      {quadro}
      <Kpi icone="list" rotulo="Setores concluídos" valor={`${feitos} de ${setores.length}`} detalhe={<Prog pct={setores.length ? (feitos / setores.length) * 100 : 0} />} cor={feitos === setores.length && feitos ? "g" : ""} />
      <Kpi icone="cal" rotulo={deHoje ? "Contar hoje" : "Próximo setor"} valor={(deHoje ?? proximo)?.setor ?? "—"} detalhe={(deHoje ?? proximo)?.data ? ddmm((deHoje ?? proximo)!.data!) : ""} cor={deHoje ? "y" : ""} />
      <Kpi icone="alert" rotulo="Setores atrasados" valor={String(atrasados.length)} detalhe={atrasados.map((s) => s.setor).join(", ") || "nenhum"} cor={atrasados.length ? "r" : "g"} />
      <Kpi icone="box" rotulo="Itens contados" valor={String(itens.length)} detalhe={`${lancados} lançados no sistema`} />

      <div className="card c12">
        <div className="ch"><h2>Cronograma</h2><span className="sub2">Um setor por dia · prateleira e depósito juntos</span></div>
        <div className="scroll"><table>
          <thead><tr><th>Dia</th><th>Setor</th><th className="n hide-s">Contados</th><th className="n hide-s">Lançados</th><th className="n">Situação</th></tr></thead>
          <tbody>
            {setores.map((s) => {
              const [t, c] = status(s, hoje);
              return (
                <tr key={s.setor + s.data} style={s.data === hoje ? { background: "var(--brandSoft)" } : undefined}>
                  <td><b>{s.dia} {s.data ? ddmm(s.data) : ""}</b></td>
                  <td><b>{s.setor}</b><span className="s" style={{ whiteSpace: "normal" }}>{s.oQue}{s.obs ? " · " + s.obs : ""}</span></td>
                  <td className="n hide-s">{s.contados}</td>
                  <td className="n hide-s">{s.lancados}</td>
                  <td className="n"><Pill tipo={c}>{t}</Pill></td>
                </tr>
              );
            })}
          </tbody>
        </table></div>
      </div>

      <div className="card c12">
        <div className="ch"><h2>Contagem</h2><span className="sub2">{itens.length ? `${itens.length} itens em ${porSetor.length} setores` : "ainda nenhum item contado"}</span>{itens.length > 0 && <BotaoPdf texto="Imprimir para conferir" soCartao />}</div>
        {itens.length > 0 ? (
          <div className="scroll"><table>
            <thead><tr><th>Produto</th><th className="n hide-s">Prateleira</th><th className="n hide-s">Depósito</th><th className="n">Total</th><th className="hide-m">Contado por</th><th className="n">Sistema</th><th className="so-print">Recontei</th></tr></thead>
            <tbody>
              {porSetor.flatMap((setor) => [
                <tr key={"h" + setor} style={{ background: "var(--soft)", fontWeight: 700 }}><td colSpan={7}>{setor}</td></tr>,
                ...itens.filter((i) => (i.setor || "Sem setor") === setor).map((i, k) => (
                  <tr key={setor + k}>
                    <td><b>{i.produto}</b><span className="s">{[i.codigo, i.data ? ddmm(i.data) : "", i.obs].filter(Boolean).join(" · ")}</span></td>
                    <td className="n hide-s">{qtd(i.prateleira)}</td>
                    <td className="n hide-s">{qtd(i.deposito)}</td>
                    <td className="n"><b>{qtd(i.total)}</b> {i.un}</td>
                    <td className="hide-m">{i.quem}</td>
                    <td className="n"><Pill tipo={i.lancado ? "p-ok" : "p-warn"}>{i.lancado ? "Lançado" : "Falta lançar"}</Pill></td>
                    <td className="so-print" />
                  </tr>
                )),
              ])}
            </tbody>
          </table></div>
        ) : <div className="cb"><p className="sub2">Quando a equipe anotar a contagem na aba Contagem da planilha, os itens aparecem aqui. A linha de exemplo da planilha não entra.</p></div>}
      </div>

      {regras.length > 0 && (
        <div className="card c12">
          <div className="ch"><h2>Como contar</h2></div>
          <div className="cb">{regras.map(([a, b]) => <div className="kv" key={a}><span style={{ width: 170, flex: "none" }}><b>{a}</b></span><span style={{ flex: 1 }}>{b}</span></div>)}</div>
        </div>
      )}
    </div>
  );
}
