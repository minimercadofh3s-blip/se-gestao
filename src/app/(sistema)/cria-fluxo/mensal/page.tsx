// Cria Fluxo › Plano do mês: a meta do mês (política: % da venda prevista) dividida semana a semana,
// com o pró-labore orçado, o teto de compras, o saldo-alvo de cada domingo e o que a agenda de títulos prevê.
import Link from "next/link";
import { redirect } from "next/navigation";
import { CardTopo, Prog } from "@/components/ui";
import { planoDoMes } from "@/lib/criaFluxo";
import { configDaLoja, fluxoDaLoja } from "@/lib/criaFluxoDados";
import { fechamentosDaLoja, lojaAtual } from "@/lib/dados";
import { ddmm, ddmmaaaa, hojeISO, somarDias } from "@/lib/datas";
import { brl, pc } from "@/lib/formato";
import type { DiaPrevisao } from "@/lib/previsao";

const seguro = <T,>(p: Promise<T>, padrao: T) => p.catch(() => padrao);
const MESES = ["janeiro", "fevereiro", "março", "abril", "maio", "junho", "julho", "agosto", "setembro", "outubro", "novembro", "dezembro"];
const brl0 = (v: number) => (v < 0 ? "-" : "") + "R$ " + Math.round(Math.abs(v)).toLocaleString("pt-BR");

export default async function PlanoDoMes() {
  const sessao = await lojaAtual();
  if (!sessao?.loja) redirect("/entrar");
  const loja = sessao.loja;
  const hoje = hojeISO(), mes = hoje.slice(0, 7);
  const ultimo = somarDias(somarDias(mes + "-28", 4).slice(0, 7) + "-01", -1);
  const diasAteFim = Math.round((Date.parse(ultimo) - Date.parse(hoje)) / 864e5);

  const { cfg } = await configDaLoja(loja.id);
  const [fc, fech] = await Promise.all([
    seguro(fluxoDaLoja(loja, cfg, hoje, somarDias(hoje, Math.max(14, diasAteFim))), null),
    seguro(fechamentosDaLoja(loja.id, somarDias(hoje, -60), hoje), []),
  ]);
  // O plano usa o fluxo do Cria Fluxo (débito + Pix + dinheiro; banco + espécie).
  const diasFluxo = (fc?.dias ?? []).map((d) => ({ data: d.data, entradas: d.entradas, saidas: d.aPagar, saldo: d.resta, estimado: d.estimado }) as DiaPrevisao);
  const prev = fc ? { saldo: { data: fc.saldoEm, saldo: fc.saldoBanco + fc.especie }, dias: diasFluxo } : null;
  const antecipacaoMes = (fc?.dias ?? []).filter((d) => d.data.startsWith(mes)).reduce((s, d) => s + d.antecipar, 0);

  if (!cfg.abertura || cfg.saldoBanco == null) {
    return (
      <div className="card"><div className="soon">
        <h3>Defina o saldo de abertura</h3>
        <p>O plano do mês parte do saldo de abertura. Preencha em <Link href="/cria-fluxo/parametros">Parâmetros</Link>.</p>
      </div></div>
    );
  }

  const inicio = cfg.abertura.startsWith(mes) ? somarDias(cfg.abertura, 1) : hoje;
  const saldoIni = cfg.abertura.startsWith(mes) ? cfg.saldoBanco + (cfg.caixaFisico ?? 0) : prev?.saldo.saldo ?? cfg.saldoBanco;
  const semanas = planoDoMes({ mes, inicio, saldoAbertura: saldoIni, pctMeta: cfg.pctMeta, prolaboreSemana: cfg.prolaboreSemana, fechamentos: fech, hoje, dias: prev?.dias ?? [] });
  const metaTotal = semanas.reduce((s, w) => s + w.meta, 0);
  const proTotal = semanas.reduce((s, w) => s + w.prolabore, 0);
  const vendaTotal = semanas.reduce((s, w) => s + w.venda, 0);
  const alvoFim = semanas.at(-1)?.alvo ?? saldoIni;
  const prevFim = prev?.dias.find((d) => d.data === ultimo)?.saldo ?? null;
  const falta = prevFim == null ? null : alvoFim - prevFim;
  const nomeMes = MESES[Number(mes.slice(5, 7)) - 1];

  // Reserva: no ritmo da meta, quando a loja chega à reserva mínima e à de segurança.
  const saldoAgora = prev?.saldo.saldo ?? saldoIni;
  const ritmo = semanas.length ? semanas.reduce((s, w) => s + (w.meta * 7) / w.dias, 0) / semanas.length : 0;
  const semanasAte = (alvo: number) => (saldoAgora >= alvo ? 0 : ritmo > 0 ? Math.ceil((alvo - saldoAgora) / ritmo) : null);
  const ateMin = semanasAte(cfg.reservaMin), ateSeg = semanasAte(cfg.reservaSeg);

  const frase = falta == null
    ? `Para fechar ${nomeMes} com ${brl(alvoFim)} no banco, cada semana precisa gerar a sua parte da meta, além do pró-labore.`
    : falta <= 0
      ? `Pela agenda atual, a loja fecha ${nomeMes} com ${brl(prevFim!)} no banco, acima do saldo-alvo. Mantenha o pró-labore dentro do orçado.`
      : `Pela agenda atual faltam ${brl(falta)} para o saldo-alvo de 31/12. O plano abaixo mostra em que semana o caminho se desvia.`;

  return (
    <div className="grid">
      <div className="c5 acct">
        <span className="cf-selo">{nomeMes[0].toUpperCase() + nomeMes.slice(1)} · de {ddmm(inicio)} a {ddmm(ultimo)}</span>
        <div style={{ marginTop: 14, position: "relative", zIndex: 1 }}><small>Meta de geração de caixa no período ({pc(cfg.pctMeta, 0)} da venda)</small></div>
        <div className="cf-big">{brl(metaTotal)}</div>
        <p className="cf-frase">{frase}</p>
        <div className="mini">
          <div><small>Saldo-alvo {ddmm(ultimo)}</small><b>{brl(alvoFim)}</b></div>
          <div><small>Previsto pela agenda</small><b>{prevFim == null ? "—" : brl(prevFim)}</b></div>
          <div><small>Antecipação prevista</small><b>{brl(antecipacaoMes)}</b></div>
        </div>
      </div>

      <div className="c7 card">
        <CardTopo titulo="Como chegar lá"><span style={{ fontSize: 12.5, color: "var(--mute)" }}>Regras do mês</span></CardTopo>
        <div className="cb">
          <div className="kv"><span><b>1. Gerar o caixa de cada semana</b><small>Meta + pró-labore: é o que a semana precisa sobrar no banco antes da retirada. Venda prevista no período: {brl(vendaTotal)}.</small></span></div>
          <div className="kv"><span><b>2. Retirada de no máximo {brl(cfg.prolaboreSemana)} por semana</b><small>O que passar disso aparece na apuração de segunda como desvio com nome. Use o &quot;Pode retirar?&quot; antes.</small></span></div>
          <div className="kv"><span><b>3. Compras dentro do teto da semana</b><small>Venda da semana anterior × 65% (70% de CMV menos 5% que viram caixa).</small></span></div>
          <div className="kv"><span><b>4. Nenhum título novo em semana com saldo negativo</b><small>Antes de aceitar um boleto, confira o fluxo diário da semana do vencimento.</small></span></div>
          <div className="kv"><span><b>5. Toda segunda, apurar a semana anterior</b><small>Previsto × realizado: cada diferença ganha um nome (pró-labore, despesa, compra, empréstimo).</small></span></div>
        </div>
      </div>

      <div className="c12 card">
        <CardTopo titulo="Caminho semana a semana"><span style={{ fontSize: 12.5, color: "var(--mute)" }}>Meta da política × o que a agenda de títulos prevê</span></CardTopo>
        <div className="cb cf-semanas">
          {semanas.map((w) => {
            const ok = w.diferenca == null ? null : w.diferenca >= 0;
            return (
              <div key={w.ini} className={"cf-sem" + (ok === false ? " ruim" : ok ? " bom" : "")}>
                <div className="cf-sem-top"><b>{ddmm(w.ini)} a {ddmm(w.fim)}</b>{w.dias < 7 && <small> · {w.dias} dias</small>}</div>
                <div className="kv"><span>Venda prevista</span><b>{brl0(w.venda)}</b></div>
                <div className="kv"><span>Meta ({pc(cfg.pctMeta, 0)})</span><b>{brl0(w.meta)}</b></div>
                <div className="kv"><span>+ Pró-labore</span><b>{brl0(w.prolabore)}</b></div>
                <div className="kv tot"><span>= Gerar na semana</span><b>{brl0(w.necessaria)}</b></div>
                <div className="kv"><span>Teto de compras</span><b>{brl0(w.teto)}</b></div>
                <div className="kv"><span>Saldo-alvo dom.</span><b>{brl0(w.alvo)}</b></div>
                <div className="kv"><span>Previsto pela agenda<small>{w.prevista == null ? "fora do alcance da previsão" : `geração prevista ${brl0(w.prevista)}`}</small></span><b>{w.saldoPrevisto == null ? "—" : brl0(w.saldoPrevisto)}</b></div>
                <div className={"cf-sem-sit " + (ok === false ? "ruim" : ok ? "bom" : "")}>
                  {w.diferenca == null ? "Sem previsão ainda" : w.diferenca >= 0 ? `No caminho: ${brl0(w.diferenca)} acima do alvo` : `Fora do caminho: faltam ${brl0(-w.diferenca)}`}
                </div>
              </div>
            );
          })}
        </div>
        <p className="cf-nota" style={{ padding: "0 20px 16px", margin: 0 }}>Saldo-alvo = banco + espécie na abertura ({brl(saldoIni)} em {ddmmaaaa(cfg.abertura)}) + metas acumuladas. &quot;Previsto pela agenda&quot; é banco + espécie projetados com débito, Pix e dinheiro das vendas, os títulos lançados, as compras do roteiro, a folha (dias 15 e 30), e o 13º. Só pagamentos efetivos: nenhuma média de despesas. Crédito e vale não entram (antecipação). Pró-labore orçado no período: {brl(proTotal)}.</p>
      </div>

      <div className="c6 card">
        <CardTopo titulo="Reserva de caixa"><span style={{ fontSize: 12.5, color: "var(--mute)" }}>Alvo: {brl(cfg.reservaSeg)}</span></CardTopo>
        <div className="cb">
          <div className="kv"><span>Banco + espécie agora<small>{prev ? `saldo informado em ${ddmm(prev.saldo.data)}` : "abertura"}</small></span><b>{brl(saldoAgora)}</b></div>
          <Prog pct={(saldoAgora / cfg.reservaSeg) * 100} style={{ margin: "10px 0 6px" }} />
          <div className="kv"><span>Reserva mínima ({brl(cfg.reservaMin)})</span><b>{ateMin == null ? "—" : ateMin === 0 ? "alcançada" : `~${ateMin} semana${ateMin > 1 ? "s" : ""}`}</b></div>
          <div className="kv"><span>Reserva de segurança ({brl(cfg.reservaSeg)})</span><b>{ateSeg == null ? "—" : ateSeg === 0 ? "alcançada" : `~${ateSeg} semanas`}</b></div>
          <p className="cf-nota">No ritmo da meta (cerca de {brl(ritmo)} por semana, depois do pró-labore).</p>
        </div>
      </div>

      <div className="c6 card">
        <CardTopo titulo="Caixa físico"><span style={{ fontSize: 12.5, color: "var(--mute)" }}>Espécie</span></CardTopo>
        <div className="cb">
          <div className="kv"><span>Gaveta + cofre na abertura<small>{ddmmaaaa(cfg.abertura)}</small></span><b>{cfg.caixaFisico == null ? "—" : brl(cfg.caixaFisico)}</b></div>
          <p className="cf-nota">O dinheiro das vendas não entra no banco: paga fornecedores pelo caixa. A conferência diária (dinheiro do fechamento − fornecedores pagos em espécie = saldo esperado) chega na aba Caixa físico.</p>
        </div>
      </div>
    </div>
  );
}
