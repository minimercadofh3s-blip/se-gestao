"use client";
// Simulador de rescisão: escolhe a pessoa, a data e o tipo de saída e vê cada verba.
import { useMemo, useState } from "react";
import { Pill } from "@/components/ui";
import { brl, pc } from "@/lib/formato";
import { calcularRescisao, TIPOS, type Aviso, type Pessoa, type TipoRescisao } from "@/lib/rescisao";

const br = (d: string) => d.split("-").reverse().join("/");

export function SimuladorRescisao({ pessoas, hoje }: { pessoas: Pessoa[]; hoje: string }) {
  const [nome, setNome] = useState(pessoas[0]?.nome ?? "");
  const [saida, setSaida] = useState(hoje);
  const [tipo, setTipo] = useState<TipoRescisao>("sem_justa_causa");
  const [aviso, setAviso] = useState<Aviso>("indenizado");
  const [adiantado, setAdiantado] = useState("");
  const pessoa = pessoas.find((p) => p.nome === nome);
  const r = useMemo(() => {
    if (!pessoa || !/^\d{4}-\d{2}-\d{2}$/.test(saida) || saida < pessoa.admissao) return null;
    const ad = Number(adiantado.replace(/\./g, "").replace(",", ".")) || 0;
    return calcularRescisao({ pessoa, saida, tipo, aviso, adiantado13: ad });
  }, [pessoa, saida, tipo, aviso, adiantado]);

  if (!pessoas.length) return <div className="cb"><p className="sub2">Informe a data de admissão na aba Equipe e clique em Salvar datas para simular.</p></div>;
  const opcoesAviso: [Aviso, string][] = tipo === "pedido"
    ? [["trabalhado", "Cumpre o aviso (trabalha 30 dias)"], ["indenizado", "Não cumpre (desconta 30 dias)"]]
    : [["indenizado", "Indenizado (paga sem trabalhar)"], ["trabalhado", "Trabalhado (a data é o último dia)"]];

  return (
    <>
      <div className="cb" style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit,minmax(200px,1fr))", gap: 12 }}>
        <label className="campo"><span>Funcionário</span>
          <select value={nome} onChange={(e) => setNome(e.target.value)}>{pessoas.map((p) => <option key={p.nome}>{p.nome}</option>)}</select>
        </label>
        <label className="campo"><span>Último dia de trabalho</span><input type="date" value={saida} onChange={(e) => setSaida(e.target.value)} /></label>
        <label className="campo"><span>Tipo de saída</span>
          <select value={tipo} onChange={(e) => setTipo(e.target.value as TipoRescisao)}>{TIPOS.map(([k, t]) => <option key={k} value={k}>{t}</option>)}</select>
        </label>
        {tipo !== "justa_causa" && (
          <label className="campo"><span>Aviso prévio</span>
            <select value={aviso} onChange={(e) => setAviso(e.target.value as Aviso)}>{opcoesAviso.map(([k, t]) => <option key={k} value={k}>{t}</option>)}</select>
          </label>
        )}
        {tipo !== "justa_causa" && (
          <label className="campo"><span>13º já adiantado este ano (R$)</span><input inputMode="decimal" placeholder="0,00" value={adiantado} onChange={(e) => setAdiantado(e.target.value)} /></label>
        )}
      </div>
      {pessoa && saida < pessoa.admissao && <div className="cb"><p className="sub2">A data de saída é antes da admissão ({br(pessoa.admissao)}).</p></div>}
      {r && pessoa && (
        <>
          <div className="cb">
            <p className="sub2" style={{ margin: 0 }}>
              Admissão {br(pessoa.admissao)} · {r.anos} {r.anos === 1 ? "ano completo" : "anos completos"} · remuneração para o cálculo {brl(r.remuneracao)} (salário {brl(pessoa.salario)}{pessoa.horasExtras ? ` + média de horas extras ${brl(pessoa.horasExtras)}` : ""})
              {r.projecao !== saida && <> · com o aviso, o tempo de serviço conta até {br(r.projecao)}</>}
            </p>
          </div>
          <div className="scroll"><table>
            <thead><tr><th>Verba</th><th className="hide-s">Como foi calculado</th><th className="n">Valor</th></tr></thead>
            <tbody>
              {r.verbas.map((v) => (
                <tr key={v.nome}><td><b>{v.nome}</b><span className="s show-s">{v.detalhe}</span></td><td className="hide-s" style={{ color: "var(--mute)" }}>{v.detalhe}</td><td className="n" style={v.valor < 0 ? { color: "var(--bad)" } : undefined}>{brl(v.valor)}</td></tr>
              ))}
            </tbody>
            <tfoot>
              <tr><td>Total a pagar ao funcionário (bruto)</td><td className="hide-s" /><td className="n">{brl(r.total)}</td></tr>
            </tfoot>
          </table></div>
          <div className="cb">
            {r.fgts && (
              <div className="kv"><span>FGTS: multa de {pc(r.fgts.multaPct, 0)} sobre o saldo estimado de {brl(r.fgts.saldoEstimado)}</span><b>{brl(r.fgts.multa)}</b></div>
            )}
            {r.fgts && <div className="kv"><span>FGTS de 8% sobre a rescisão (depositar)</span><b>{brl(r.fgts.sobreRescisao)}</b></div>}
            <div className="kv"><span><b>Custo total para a loja</b></span><b style={{ color: "var(--brand2)" }}>{brl(r.custoTotal)}</b></div>
            <div className="kv"><span>Prazo para pagar</span><b>até {br(r.prazoPagamento)} <Pill tipo="p-mute">10 dias corridos</Pill></b></div>
            {r.fgts && <div className="kv"><span>Pode sacar o FGTS?</span><b>{r.fgts.saque ? (r.fgts.multaPct === 0.2 ? "Sim, até 80%; sem seguro-desemprego" : "Sim, e tem seguro-desemprego") : "Não"}</b></div>}
            {r.riscoSemRegistro != null && <div className="kv"><span>Risco se entrar na Justiça: FGTS não depositado{r.fgts ? "" : " + multa"} (estimativa)</span><b style={{ color: "var(--bad)" }}>{brl(r.riscoSemRegistro)}</b></div>}
          </div>
          <div className="cb">
            {r.avisos.map((a) => <p key={a} className="sub2" style={{ margin: "0 0 6px" }}>• {a}</p>)}
          </div>
        </>
      )}
    </>
  );
}
