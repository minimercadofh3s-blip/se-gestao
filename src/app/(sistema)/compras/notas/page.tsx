// Compras › Notas fiscais: NF-e emitidas contra a loja (XML), conferidas com Boletos e com as compras da aba SEMANA.
// É uma visão de gestão: não dá entrada em estoque (isso continua no sistema de caixa).
import Link from "next/link";
import { redirect } from "next/navigation";
import { CorrigirChegadas, EnviarParaPlanilha, EnviarXml, LancarTodas, ListaNotas, type NotaCartao } from "@/components/NotasFiscais";
import { CartaoReceita, type CertTela } from "@/components/BuscaReceita";
import { supabaseServidor } from "@/lib/supabase/servidor";
import { Kpi } from "@/components/ui";
import { brl, soma } from "@/lib/formato";
import { hojeISO, nomeMes, somarDias } from "@/lib/datas";
import { SeletorMes } from "@/components/SeletorMes";
import { lojaAtual } from "@/lib/dados";
import { carregarNotas, diasDesde, mesesComNotas, precisaAtencao, type NotaTela } from "@/lib/notas";
import { semCusto } from "@/lib/conferirNotas";

export default async function NotasFiscais({ searchParams }: PageProps<"/compras/notas">) {
  const sessao = await lojaAtual();
  if (!sessao?.loja) redirect("/entrar");
  const sp = await searchParams;
  // Abre nas notas do mês; depois vêm "Por dia que chegou" e "Para conferir".
  const ver = sp.ver === "conferir" || sp.ver === "pendentes" ? "pendentes" : sp.ver === "dia" ? "dia" : "mes";
  const hoje = hojeISO();
  // Por dia que chegou: as notas marcadas como Chegou nesse dia (padrão: hoje)
  const dia = typeof sp.dia === "string" && /^\d{4}-\d{2}-\d{2}$/.test(sp.dia) && sp.dia <= hoje ? sp.dia : hoje;
  const paraCartao = (n: NotaTela): NotaCartao => ({
    chave: n.chave, cnpj: n.cnpj, numero: n.numero, emissao: n.emissao, emitente: n.emitente, fantasia: n.fantasia, nome: n.nome,
    valor: n.valor, parcelas: n.parcelas, itens: n.itens, formas: n.formas, situacao: n.situacao, achado: n.achado?.texto ?? null,
    dias: n.emissao ? diasDesde(n.emissao, hoje) : 0, cancelada: n.cancelada, completa: n.completa,
    prazo: n.prazo ?? null, vencSugerido: n.vencSugerido ?? null, desconto: n.desconto, boletos: n.boletos,
    chegouEm: n.situacao === "chegou" && n.conferidaEm ? new Date(Date.parse(n.conferidaEm) - 3 * 3600_000).toISOString().slice(0, 10) : null,
  });
  /** O que a nota vale de fato: valor da nota menos o desconto do fornecedor no boleto (bonificação não custa nada). */
  const vale = (n: NotaCartao) => (semCusto(n) ? 0 : n.valor - (n.desconto ?? 0));
  const emAberto = (n: NotaCartao) => precisaAtencao(n);

  // Pendentes (últimos 60 dias + antigas sem conferir): sempre, para o número da aba
  const recentes = await carregarNotas(sessao.loja.id, somarDias(hoje, -60));
  const { fornecedores } = recentes;
  const abertas = recentes.notas.map(paraCartao).filter(emAberto);

  // Por mês
  const meses = ver === "mes" ? await mesesComNotas(sessao.loja.id) : [];
  const mesAtual = hoje.slice(0, 7);
  const mes = typeof sp.mes === "string" && /^\d{4}-(0[1-9]|1[0-2])$/.test(sp.mes) ? sp.mes : (meses[0]?.mes ?? mesAtual);
  const opcoes = [...new Set([mesAtual, mes, ...meses.map((m) => m.mes)])].sort().reverse().map((m) => {
    const x = meses.find((y) => y.mes === m);
    const nome = nomeMes(m + "-01");
    return { valor: m, rotulo: `${nome[0].toUpperCase() + nome.slice(1)} de ${m.slice(0, 4)}${x ? ` · ${x.qtd} nota${x.qtd > 1 ? "s" : ""}` : ""}` };
  });
  const doMes = ver === "mes" ? await carregarNotas(sessao.loja.id, mes + "-01", fimDoMes(mes)) : null;
  // A nota é emitida antes de chegar: busca as emitidas nos 60 dias antes do dia e fica com as que chegaram nele.
  const doDia = ver === "dia" ? await carregarNotas(sessao.loja.id, somarDias(dia, -60), dia) : null;
  const erro = doMes?.erro ?? doDia?.erro ?? recentes.erro;

  const cartoes = doMes ? doMes.notas.map(paraCartao) : doDia ? doDia.notas.map(paraCartao).filter((n) => n.chegouEm === dia) : recentes.notas.map(paraCartao);
  const validas = cartoes.filter((n) => !n.cancelada);
  const abertasVis = cartoes.filter(emAberto);
  const naoRec = cartoes.filter((n) => n.situacao === "nao_recebida");
  const ok = cartoes.filter((n) => n.achado && !n.cancelada);
  const lista = doMes || doDia ? cartoes : abertas;
  // Chegada 2+ dias depois da emissão, nas últimas 3 semanas: quase sempre ficou o dia do clique, não o da entrega.
  const chegadasDuvidosas = recentes.notas.map(paraCartao)
    .filter((n) => n.situacao === "chegou" && n.chegouEm && n.emissao && !n.cancelada && !semCusto(n) && n.chegouEm >= somarDias(hoje, -21) && diasDesde(n.emissao, n.chegouEm) >= 2)
    .map((n) => ({ chave: n.chave, fornecedor: n.nome ?? (n.fantasia || n.emitente), numero: n.numero, valor: n.valor, emissao: n.emissao, chegouEm: n.chegouEm! }));
  const diaTxt = `${dia.slice(8, 10)}/${dia.slice(5, 7)}/${dia.slice(0, 4)}`;
  const semana = ["domingo", "segunda", "terça", "quarta", "quinta", "sexta", "sábado"][new Date(dia + "T12:00:00Z").getUTCDay()];
  const rotuloMes = nomeMes(mes + "-01") + " de " + mes.slice(0, 4);
  const porFornecedor = doMes ? [...validas.reduce((m, n) => {
    const k = n.nome ?? (n.fantasia || n.emitente);
    const x = m.get(k) ?? { qtd: 0, valor: 0 };
    x.qtd++; x.valor += vale(n); m.set(k, x); return m;
  }, new Map<string, { qtd: number; valor: number }>())].sort((a, b) => b[1].valor - a[1].valor) : [];
  // Para o "Lançar todas": notas do mês com boleto, ainda não lançadas, não canceladas e não marcadas como não recebidas
  const paraLancar = doMes ? abertasVis.filter((n) => n.parcelas.length) : [];
  const vencidas = paraLancar.reduce((t, n) => t + n.parcelas.filter((p) => p.vencimento < hoje).length, 0);
  const receita = await situacaoReceita(sessao.loja.id, ["dono", "gerente"].includes(sessao.loja.papel));

  return (
    <div className="grid">
      {erro && <div className="card c12"><div className="cb"><p style={{ color: "var(--bad)", fontWeight: 600, margin: 0 }}>{erro}</p></div></div>}
      <CartaoReceita d={receita} />
      <CorrigirChegadas notas={chegadasDuvidosas} />
      <EnviarXml />

      <Kpi icone="list" rotulo={doMes ? "Notas de " + rotuloMes : doDia ? "Chegaram em " + diaTxt : "Notas emitidas contra a loja"} valor={validas.length} detalhe={brl(soma(validas.map(vale))) + (doMes || doDia ? "" : " · últimos 60 dias")} />
      <Kpi icone="alert" rotulo="Sem lançamento" valor={abertasVis.length} detalhe={abertasVis.length ? brl(soma(abertasVis.map((n) => n.valor))) : "tudo conferido"} cor={abertasVis.some((n) => n.dias >= 2) ? "r" : abertasVis.length ? "y" : "g"} />
      <Kpi icone="check" rotulo="Já lançadas" valor={ok.length} detalhe="Em Boletos ou na aba SEMANA" cor="g" />
      <Kpi icone="swap" rotulo="Não recebidas" valor={naoRec.length} detalhe={naoRec.length ? brl(soma(naoRec.map((n) => n.valor))) + " · confira com o fornecedor" : "nenhuma"} cor={naoRec.length ? "r" : ""} />

      <div className="card c12">
        <div className="ch" style={{ flexWrap: "wrap", gap: 8 }}>
          <h2>{doMes ? "Notas de " + rotuloMes : doDia ? `Notas que chegaram em ${diaTxt} (${semana})` : "Notas para conferir"}</h2>
          <div className="seg">
            <Link href="/compras/notas" className={ver === "mes" ? "on" : ""} scroll={false}>Do mês</Link>
            <Link href="/compras/notas?ver=dia" className={ver === "dia" ? "on" : ""} scroll={false}>Por dia que chegou</Link>
            <Link href="/compras/notas?ver=conferir" className={ver === "pendentes" ? "on" : ""} scroll={false}>Para conferir ({abertas.length})</Link>
          </div>
        </div>
        {doDia && (
          <div className="cb notas-dia">
            <Link href={`/compras/notas?ver=dia&dia=${somarDias(dia, -1)}`} className="btn-sec" scroll={false} aria-label="Dia anterior">‹ Dia anterior</Link>
            <form action="/compras/notas" className="notas-dia-f">
              <input type="hidden" name="ver" value="dia" />
              <input type="date" name="dia" defaultValue={dia} max={hoje} aria-label="Dia que chegou" />
              <button className="btn">Ver</button>
            </form>
            {dia < hoje && <Link href={`/compras/notas?ver=dia&dia=${somarDias(dia, 1)}`} className="btn-sec" scroll={false} aria-label="Dia seguinte">Dia seguinte ›</Link>}
            <span className="sub2">{validas.length ? `${validas.length} nota${validas.length === 1 ? "" : "s"} · ${brl(soma(validas.map(vale)))}` : ""} · data errada? Abra a nota e toque em <b>Mudar data</b>.</span>
          </div>
        )}
        {doMes && (
          <div className="cb" style={{ display: "flex", flexWrap: "wrap", gap: 10, alignItems: "center", paddingBottom: 0 }}>
            <SeletorMes meses={opcoes} atual={mes} base="/compras/notas?ver=mes&mes=" />
            <LancarTodas chaves={paraLancar.map((n) => n.chave)} valor={soma(paraLancar.map((n) => n.valor))} vencidas={vencidas} mes={rotuloMes} />
            <EnviarParaPlanilha chaves={validas.filter((n) => n.situacao === "chegou" && !semCusto(n)).map((n) => n.chave)} mes={rotuloMes} />
            <span className="sub2">{validas.length} nota{validas.length === 1 ? "" : "s"} · {brl(soma(validas.map(vale)))}{cartoes.length > validas.length ? ` · ${cartoes.length - validas.length} cancelada${cartoes.length - validas.length > 1 ? "s" : ""}` : ""}</span>
          </div>
        )}
        <ListaNotas notas={lista} fornecedores={fornecedores} vazio={doMes ? "Nenhuma nota emitida contra a loja nesse mês." : doDia ? `Nenhuma nota marcada como chegou em ${diaTxt}.` : "Nenhuma nota esperando conferência. 👍"} />
      </div>

      {porFornecedor.length > 0 && (
        <div className="card c12">
          <div className="ch"><h2>Por fornecedor · {rotuloMes}</h2></div>
          <div className="cb" style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(260px, 1fr))", gap: "4px 24px" }}>
            {porFornecedor.map(([nome, x]) => (
              <div key={nome} style={{ display: "flex", gap: 8, alignItems: "baseline", padding: "6px 0", borderBottom: "1px solid var(--line)" }}>
                <span style={{ flex: 1, minWidth: 0, overflowWrap: "anywhere" }}>{nome} <span className="sub2">· {x.qtd}</span></span>
                <b style={{ whiteSpace: "nowrap" }}>{brl(x.valor)}</b>
              </div>
            ))}
          </div>
        </div>
      )}

      <div className="card c12">
        <div className="ch"><h2>Como funciona</h2></div>
        <div className="cb sub2" style={{ lineHeight: 1.6 }}>
          • Cada nota é conferida sozinha com <b>Boletos</b> (pelo número da nota ou pelas parcelas) e com as compras da <b>aba SEMANA</b> (pelo valor). Achou: sai da lista.<br />
          • Se a nota foi lançada por foto ou direto na planilha, o aviso some na próxima leitura das planilhas.<br />
          • <b>Não recebi</b>: a nota foi emitida contra a loja mas a mercadoria não veio. Confira com o fornecedor.<br />
          • Na primeira nota de cada fornecedor, salve o nome que você usa na planilha: o site lembra pelo CNPJ.<br />
          • Aqui é gestão: a entrada no estoque continua no sistema de caixa. Com o certificado digital, as notas vêm da Receita quando você aperta <b>Buscar notas agora</b>: o site não busca sozinho, para não atrapalhar o sistema de caixa. Para liberar o XML completo, o site registra a “ciência da operação”: isso só avisa que a loja viu a nota, não confirma nem recusa a compra.
        </div>
      </div>
    </div>
  );
}

/** Situação do certificado e da busca na Receita (sem o arquivo: ele fica cifrado e nunca vem para a tela). */
async function situacaoReceita(lojaId: string, gestor: boolean): Promise<CertTela> {
  const supabase = await supabaseServidor();
  const [{ data: c, error }, { data: e }] = await Promise.all([
    supabase.from("certificados").select("cnpj, titular, valido_ate").eq("loja_id", lojaId).maybeSingle(),
    supabase.from("dfe_estado").select("ultima_consulta, proxima_consulta, ultimo_status").eq("loja_id", lojaId).maybeSingle(),
  ]);
  return {
    temTabela: !error, gestor,
    cert: c ? { cnpj: String(c.cnpj), titular: String(c.titular ?? ""), validoAte: String(c.valido_ate ?? ""), dias: c.valido_ate ? Math.round((Date.parse(String(c.valido_ate)) - Date.parse(hojeISO())) / 864e5) : 0 } : null,
    ultima: e?.ultima_consulta ?? null, proxima: e?.proxima_consulta ?? null, status: e?.ultimo_status ?? null,
  };
}

/** Último dia do mês (aaaa-mm → aaaa-mm-dd). */
function fimDoMes(mes: string): string {
  const [a, m] = mes.split("-").map(Number);
  return `${mes}-${String(new Date(Date.UTC(a, m, 0)).getUTCDate()).padStart(2, "0")}`;
}
