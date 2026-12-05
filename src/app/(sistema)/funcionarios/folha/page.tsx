// Funcionários › Folha do mês: custo REAL de cada funcionário no mês, lido dos holerites (ou digitado),
// comparado com o custo fixo previsto, e conferência das guias de FGTS e INSS.
// Salários e holerites são dados pessoais (LGPD): só o dono e o gerente veem esta tela.
import { FolhaEnvio } from "@/components/FolhaEnvio";
import { SoGestor } from "@/components/SoGestor";
import { Kpi, Pill } from "@/components/ui";
import { brl, soma } from "@/lib/formato";
import { hojeISO } from "@/lib/datas";
import { carregarEquipe } from "@/lib/funcionarios";
import { custoFixo } from "@/lib/custoFuncionario";
import { custoReal, vazio, type ValoresFolha } from "@/lib/holerite";
import { supabaseServidor } from "@/lib/supabase/servidor";
import type { PessoaLida } from "./acoes";

const MESES = ["janeiro", "fevereiro", "março", "abril", "maio", "junho", "julho", "agosto", "setembro", "outubro", "novembro", "dezembro"];

export default async function FolhaMes({ searchParams }: PageProps<"/funcionarios/folha">) {
  const sp = await searchParams;
  const hoje = hojeISO();
  const anterior = (() => { const [a, m] = hoje.split("-").map(Number); return m === 1 ? `${a - 1}-12` : `${a}-${String(m - 1).padStart(2, "0")}`; })();
  const mes = typeof sp.mes === "string" && /^\d{4}-(0[1-9]|1[0-2])$/.test(sp.mes) ? sp.mes : anterior;
  const nomeMes = MESES[Number(mes.slice(5)) - 1] + " de " + mes.slice(0, 4);

  const { dados, quadro, permitido, pessoas: equipe } = await carregarEquipe();
  if (!permitido) return <SoGestor />;
  if (!dados) return <div className="grid">{quadro}</div>;

  const supabase = await supabaseServidor();
  const [{ data: folha, error }, { data: guias }] = await Promise.all([
    supabase.from("folha_mes").select("*").eq("mes", mes + "-01"),
    supabase.from("folha_guias").select("tipo, valor").eq("mes", mes + "-01"),
  ]);
  const faltaTabela = !!error;
  const salvos = new Map((folha ?? []).map((r) => [r.nome as string, r]));
  const deLinha = (r: Record<string, unknown>): ValoresFolha => ({
    salario: Number(r.salario), horasExtras: Number(r.horas_extras), domingos: Number(r.domingos), beneficio: Number(r.beneficio),
    outrosProventos: Number(r.outros_proventos), inss: Number(r.inss), irrf: Number(r.irrf), outrosDescontos: Number(r.outros_descontos),
    liquido: Number(r.liquido), fgts: Number(r.fgts),
  });

  const linhas = equipe.map((p) => {
    const r = salvos.get(p.nome);
    const v = r ? deLinha(r) : null;
    const real = v ? custoReal(v, p.res13 > 0, p.resFerias > 0) : null;
    return { p, v, real, previsto: custoFixo(p).total, origem: (r?.origem as string) ?? null };
  });
  const comFolha = linhas.filter((l) => l.v);
  const totReal = soma(comFolha.map((l) => l.real!.total));
  const totPrev = soma(comFolha.map((l) => l.previsto));
  const extras = soma(comFolha.map((l) => l.v!.horasExtras + l.v!.domingos + l.v!.outrosProventos));
  const fgtsHolerites = soma(comFolha.map((l) => l.v!.fgts));
  const inssHolerites = soma(comFolha.map((l) => l.v!.inss));
  const guia = (t: string) => { const g = (guias ?? []).find((x) => x.tipo === t); return g ? Number(g.valor) : null; };
  const gF = guia("fgts"), gI = guia("inss");
  const bate = (a: number, b: number | null) => b != null && Math.abs(a - b) < 1;

  const base: PessoaLida[] = linhas.map(({ p, v, origem }) => ({
    nome: p.nome, registrado: p.registrado, achou: origem === "holerite",
    valores: v ?? { ...vazio(), salario: p.salario, beneficio: p.cesta },
    avisos: v ? [] : [p.registrado ? "Ainda sem holerite neste mês." : "Sem registro (recibo): confira e preencha à mão."],
  }));

  return (
    <div className="grid">
      {quadro}
      <form className="card c12" method="get" style={{ display: "flex", gap: 12, alignItems: "flex-end", flexWrap: "wrap", padding: 16 }}>
        <label className="campo">Mês da folha<input type="month" name="mes" defaultValue={mes} /></label>
        <button className="btn btn-sec">Ver mês</button>
        <span className="sub2">Mostrando a folha de <b>{nomeMes}</b>.</span>
      </form>
      {faltaTabela && <div className="card c12"><div className="cb"><p style={{ color: "var(--bad)", fontWeight: 600, margin: 0 }}>Para usar a Folha do mês, falta criar a folha no Supabase (etapa 8).</p></div></div>}

      <Kpi icone="wallet" rotulo="Custo real da folha" valor={comFolha.length ? brl(totReal) : "—"} detalhe={comFolha.length + " de " + equipe.length + " funcionários lançados"} />
      <Kpi icone="chart" rotulo="Previsto (custo fixo)" valor={comFolha.length ? brl(totPrev) : "—"} detalhe={comFolha.length ? "diferença " + brl(totReal - totPrev) : "lance a folha do mês"} cor={totReal - totPrev > 0.5 ? "y" : "g"} />
      <Kpi icone="up" rotulo="Horas extras, domingos e outros" valor={brl(extras)} detalhe="o que passou do salário" />
      <Kpi icone="check" rotulo="Conferência das guias" valor={gF == null && gI == null ? "—" : bate(fgtsHolerites, gF) && (gI == null || bate(inssHolerites, gI)) ? "Bate" : "Confira"}
        detalhe={<>FGTS {gF == null ? "sem guia" : bate(fgtsHolerites, gF) ? "ok" : "diferente"} · INSS {gI == null ? "sem guia" : bate(inssHolerites, gI) ? "ok" : "diferente"}</>}
        cor={(gF != null && !bate(fgtsHolerites, gF)) || (gI != null && !bate(inssHolerites, gI)) ? "r" : "g"} />

      <div className="card c12">
        <div className="ch"><h2>Custo real por funcionário · {nomeMes}</h2><span className="sub2">ganhos + benefício + FGTS + reservas de 13º e férias</span></div>
        <div className="scroll"><table>
          <thead><tr><th>Funcionário</th><th className="n hide-s">Salário</th><th className="n">Extras</th><th className="n hide-s">Benefício</th><th className="n hide-m">FGTS</th><th className="n hide-m">Reservas</th><th className="n hide-m">Líquido pago</th><th className="n">Custo real</th><th className="n">Previsto</th><th className="n">Diferença</th></tr></thead>
          <tbody>
            {linhas.map(({ p, v, real, previsto, origem }) => (
              <tr key={p.nome}>
                <td><b>{p.nome}</b><span className="s">{v ? <Pill tipo={origem === "holerite" ? "p-ok" : "p-mute"}>{origem === "holerite" ? "do holerite" : "digitado"}</Pill> : <Pill tipo="p-warn">falta lançar</Pill>}</span></td>
                <td className="n hide-s">{v ? brl(v.salario) : "—"}</td>
                <td className="n">{v ? brl(v.horasExtras + v.domingos + v.outrosProventos) : "—"}</td>
                <td className="n hide-s">{v ? brl(v.beneficio) : "—"}</td>
                <td className="n hide-m">{v ? brl(v.fgts) : "—"}</td>
                <td className="n hide-m">{real ? brl(real.reservas) : "—"}</td>
                <td className="n hide-m">{v ? brl(v.liquido) : "—"}</td>
                <td className="n"><b>{real ? brl(real.total) : "—"}</b></td>
                <td className="n">{brl(previsto)}</td>
                <td className="n" style={{ color: real && real.total - previsto > 0.5 ? "var(--bad)" : "var(--ok)", fontWeight: 600 }}>{real ? (real.total - previsto > 0 ? "+" : "") + brl(real.total - previsto) : "—"}</td>
              </tr>
            ))}
          </tbody>
          <tfoot><tr><td>Total</td><td className="hide-s" /><td className="n">{brl(extras)}</td><td className="hide-s" /><td className="n hide-m">{brl(fgtsHolerites)}</td><td className="hide-m" /><td className="hide-m" /><td className="n">{brl(totReal)}</td><td className="n">{brl(totPrev)}</td><td className="n">{brl(totReal - totPrev)}</td></tr></tfoot>
        </table></div>
        <div className="cb sub2">
          Guias: FGTS dos holerites {brl(fgtsHolerites)}{gF != null ? " · guia " + brl(gF) : ""} — INSS descontado dos funcionários {brl(inssHolerites)}{gI != null ? " · guia " + brl(gI) : ""}.
          {" "}No Simples Nacional, o INSS da empresa normalmente já vem no DAS; a guia de INSS da folha costuma ser só o desconto dos funcionários. Confirme com o contador.
        </div>
      </div>

      <FolhaEnvio mes={mes} base={base} />
    </div>
  );
}
