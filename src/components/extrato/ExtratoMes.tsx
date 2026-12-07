// Banco › Conciliação feita a partir do extrato anexado: o mesmo roteiro da conciliação de toda segunda.
// 1) o saldo bateu semana a semana? 2) o que falta responder; 3) para onde foi o dinheiro; 4) de onde veio.
import { Kpi, Pill } from "@/components/ui";
import { brl } from "@/lib/formato";
import { nomeMes } from "@/lib/datas";
import type { ResumoExtrato } from "@/lib/extrato/resumo";
import { Perguntas } from "./Perguntas";
import { DIAS_CEASA } from "@/lib/extrato/classificar";
import { TrocarGrupo } from "./TrocarGrupo";

const dm = (iso: string) => iso.slice(8, 10) + "/" + iso.slice(5, 7);
const PESSOAL = "Pró-labore e gastos pessoais";
/** O que é cada grupo, em uma linha (o motivo de o dinheiro estar ali). */
const MOTIVO: Record<string, string> = {
  "Cartão débito (Cielo)": "Vendas no débito · caem no dia útil seguinte",
  "Cartão crédito (Cielo)": "Vendas no crédito · caem em ~30 dias",
  "Vale-alimentação": "Ticket, Pluxee, VR · caem em ~30 dias",
  "Pix das vendas": "Pix recebido no caixa da loja",
  "Depósito de dinheiro": "Dinheiro da gaveta levado ao banco",
  "Empréstimo recebido": "Dinheiro emprestado · vai ter que voltar",
  "Aporte ou transferência": "Dinheiro seu colocado na loja",
  "Devolução": "Fornecedor devolvendo diferença",
  "Rendimento": "Juros da conta",
  "Outra entrada": "Sem explicação · responda acima",
  "Boleto de fornecedor": "Boletos pagos pela conta",
  "Compra de mercadoria": "Compras pagas no Pix",
  "Compra do Ceasa": "Ceasa pago no Pix (terça e sábado)",
  "Despesa da loja": "Contas, serviços, maquininha",
  "Folha e encargos": "Salários e adiantamentos",
  "Impostos": "DAS e guias",
  "Tarifas e juros": "Cobranças do banco",
  "Empréstimo": "Pagamento de empréstimo",
  "Pró-labore e gastos pessoais": "Seu, não é da loja",
  "Repasse (não é da loja)": "Entrou e saiu, não é da loja",
  "Não identificado": "Sem explicação · responda acima",
};
const ORIGEM: Record<string, string> = { manual: "corrigido", regra: "respondido", planilha: "da planilha", auto: "automático", pergunta: "a responder" };

/** `semPerguntas`: na semana, as perguntas já estão no relatório (checklist) acima. */
export function ExtratoMes({ r, podeResponder, semana, semPerguntas }: { r: ResumoExtrato; podeResponder: boolean; semana?: boolean; semPerguntas?: boolean }) {
  const mes = semana ? "na semana" : "em " + nomeMes(r.mes + "-01");
  const comSaldo = r.semanas.filter((s) => s.diferenca != null);
  const bateram = comSaldo.filter((s) => Math.abs(s.diferenca!) < 0.01);
  const aResponder = r.perguntas.reduce((s, p) => s + Math.abs(p.total), 0);
  const repasse = r.saidas.find((s) => s.grupo === "Repasse (não é da loja)")?.total ?? 0;
  const pessoal = r.saidas.find((s) => s.grupo === PESSOAL)?.total ?? 0;
  const saidasLoja = r.totalSaidas - repasse;
  const perguntas = r.perguntas.map((p) => ({
    nome: p.nome, total: p.total, qtd: p.qtd, exemplo: p.lancamentos[0].descricao,
    datas: [...new Set(p.lancamentos.map((l) => dm(l.data)))].slice(0, 6),
    // Pix para um nome novo numa terça ou sábado (dias de Ceasa): sugere Ceasa
    ceasa: p.total < 0 && p.lancamentos.every((l) => l.valor < 0 && !/^BOLETO PAGO/i.test(l.descricao) && DIAS_CEASA.includes(new Date(l.data + "T12:00:00Z").getUTCDay())),
  }));
  const lista = (lado: "e" | "s") => (lado === "e" ? r.entradas : r.saidas);
  const tabela = (lado: "e" | "s", total: number) => (
    <div className="ex-grupos">
      {lista(lado).map((g) => {
        const ls = r.lancamentos.filter((l) => l.grupo === g.grupo && (lado === "e" ? l.valor > 0 : l.valor < 0)).sort((a, b) => Math.abs(b.valor) - Math.abs(a.valor));
        const pct = total > 0 ? (g.total / total) * 100 : 0;
        return (
          <details key={g.grupo} className={"ex-g" + (g.grupo === PESSOAL ? " pessoal" : "") + (g.grupo === "Não identificado" ? " falta" : "")}>
            <summary>
              <span className="ex-g-nome">{g.grupo}<small>{g.qtd} {g.qtd > 1 ? "lançamentos" : "lançamento"}</small></span>
              <span className="ex-g-val"><b>{brl(g.total)}</b><small>{pct.toLocaleString("pt-BR", { maximumFractionDigits: 1 })}%</small></span>
              <span className="ex-barra"><i style={{ width: Math.max(1, Math.min(100, pct)) + "%" }} /></span>
            </summary>
            <div className="scroll"><table>
              <tbody>
                {ls.slice(0, 80).map((l) => (
                  <tr key={l.chave}>
                    <td className="ex-d">{dm(l.data)}</td>
                    <td>{l.nome || l.descricao}<span className="s ex-desc">{l.descricao !== l.nome ? l.descricao : ""}{ORIGEM[l.origem] ? " · " + ORIGEM[l.origem] : ""}</span>
                      {podeResponder && !(l.origem === "auto" && l.valor > 0) && l.nome.length >= 3 && <TrocarGrupo descricao={l.descricao} grupo={l.grupo} entrada={l.valor > 0} />}</td>
                    <td className="n">{brl(Math.abs(l.valor))}</td>
                  </tr>
                ))}
                {ls.length > 80 && <tr><td colSpan={3} className="hf-mute">+ {ls.length - 80} lançamentos menores</td></tr>}
              </tbody>
            </table></div>
          </details>
        );
      })}
    </div>
  );

  return (
    <>
      <Kpi icone="check" rotulo={semana ? "Saldo da semana" : "Semanas conferidas"} valor={semana ? (bateram.length ? "Bateu" : comSaldo.length ? "Não bateu" : "Sem saldo") : `${bateram.length} de ${r.semanas.length}`}
        detalhe={<Pill tipo={bateram.length === r.semanas.length ? "p-ok" : "p-warn"}>{bateram.length === r.semanas.length ? (semana ? "conciliada" : "saldo bateu em todas") : comSaldo.length < r.semanas.length ? "falta saldo em alguma semana" : "tem semana que não bateu"}</Pill>}
        cor={bateram.length === r.semanas.length ? "g" : "y"} />
      <Kpi icone="up" rotulo={"Entradas " + mes} valor={brl(r.totalEntradas)} detalhe={`de ${dm(r.de)} a ${dm(r.ate)}`} cor="g" />
      <Kpi icone="down" rotulo={"Saídas " + mes} valor={brl(r.totalSaidas)} detalhe={pessoal > 0 ? `${brl(pessoal)} foram pró-labore e gastos pessoais` : "boletos, Pix e despesas"} cor="r" />
      <Kpi icone="alert" rotulo="Para responder" valor={String(r.perguntas.length)} detalhe={r.perguntas.length ? brl(aResponder) + " sem explicação" : "tudo explicado"} cor={r.perguntas.length ? "y" : "g"} />

      <div className="card c12">
        <div className="ch"><h2>Entradas × Saídas</h2><span className="sub2">{semana ? "da semana" : "do mês"} · lado a lado</span></div>
        <div className="ex-t">
          {(["e", "s"] as const).map((lado) => (
            <div key={lado} className={"ex-tl " + (lado === "e" ? "ent" : "sai")}>
              <div className="ex-tc"><span>{lado === "e" ? "Entradas" : "Saídas"}</span><b>{brl(lado === "e" ? r.totalEntradas : r.totalSaidas)}</b></div>
              {lista(lado).map((g) => (
                <div key={g.grupo} className={"ex-ti" + (g.grupo === "Não identificado" || g.grupo === "Outra entrada" ? " falta" : "") + (g.grupo === PESSOAL ? " pessoal" : "")}>
                  <span>{g.grupo}<small>{MOTIVO[g.grupo] ?? ""}</small></span>
                  <b>{brl(g.total)}</b>
                </div>
              ))}
            </div>
          ))}
        </div>
        <div className="ex-tconta">
          <span>Saldo inicial <b>{r.saldoInicial != null ? brl(r.saldoInicial) : "—"}</b></span>
          <span>+ Entradas <b>{brl(r.totalEntradas)}</b></span>
          <span>− Saídas <b>{brl(r.totalSaidas)}</b></span>
          <span>= Saldo final <b>{r.saldoFinal != null ? brl(r.saldoFinal) : "—"}</b>{comSaldo.length === r.semanas.length && bateram.length === r.semanas.length ? " ✓ bateu com o extrato" : ""}</span>
        </div>
      </div>

      {!semPerguntas && <div className="card c12">
        <div className="ch"><h2>O que é cada um?</h2><span className="sub2">O site reconheceu sozinho o resto · a resposta vale para os próximos extratos</span></div>
        <div className="ex-corpo"><Perguntas perguntas={perguntas} podeResponder={podeResponder} /></div>
      </div>}

      <div className="card c12">
        <div className="ch"><h2>Fechamento por semana</h2><span className="sub2">Saldo inicial + entradas − saídas tem que dar o saldo final do extrato</span></div>
        <div className="scroll"><table>
          <thead><tr><th>Semana</th><th className="n">Saldo inicial</th><th className="n">Entradas</th><th className="n">Saídas</th><th className="n">Saldo final</th><th>Situação</th></tr></thead>
          <tbody>
            {r.semanas.map((s) => (
              <tr key={s.ini}>
                <td><b>{s.rotulo.split(" · ")[0]}</b><span className="s">{s.rotulo.split(" · ")[1]}</span></td>
                <td className="n">{s.saldoInicial != null ? brl(s.saldoInicial) : "—"}</td>
                <td className="n" style={{ color: "var(--ok)" }}>+{brl(s.entradas)}</td>
                <td className="n" style={{ color: "var(--bad)" }}>−{brl(s.saidas)}</td>
                <td className="n"><b>{s.saldoFinal != null ? brl(s.saldoFinal) : "—"}</b></td>
                <td>{s.diferenca == null ? <Pill tipo="p-mute">Sem saldo</Pill> : Math.abs(s.diferenca) < 0.01 ? <Pill tipo="p-ok">Conciliado</Pill> : <Pill tipo="p-warn">{`Diferença ${brl(s.diferenca)}`}</Pill>}</td>
              </tr>
            ))}
          </tbody>
        </table></div>
      </div>

      <div className="card c6">
        <div className="ch"><h2>Lançamentos das saídas</h2><span className="sub2">Toque num grupo para ver · errado? troque na lista</span></div>
        <div className="ex-corpo">
        <div className="kv"><span>Saídas da loja</span><b>{brl(saidasLoja - pessoal)}</b></div>
        <div className="kv"><span>Pró-labore e gastos pessoais</span><b>{brl(pessoal)}</b></div>
        {repasse > 0 && <div className="kv"><span>Repasse (entrou e saiu, não é da loja)</span><b>{brl(repasse)}</b></div>}
        {tabela("s", r.totalSaidas)}
        </div>
      </div>

      <div className="card c6">
        <div className="ch"><h2>Lançamentos das entradas</h2><span className="sub2">Toque num grupo para ver · errado? troque na lista</span></div>
        <div className="ex-corpo">{tabela("e", r.totalEntradas)}</div>
      </div>
    </>
  );
}
