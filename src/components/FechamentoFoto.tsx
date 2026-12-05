"use client";
// Fechamento por foto, em 3 passos: ① mandar as fotos ou arquivos → ② conferir o que o Claude leu → ③ salvar.
// As fotos são reduzidas no próprio celular antes de enviar (envio mais rápido e dentro do limite de 4 MB).
import Link from "next/link";
import { useMemo, useRef, useState } from "react";
import { fechamentoDoDia, lerArquivos, salvarPorFoto, type Existente } from "@/app/(sistema)/banco/foto/acoes";
import type { LeituraFechamento } from "@/lib/lerFechamento";
import { notaContaVariavel, notaDiferenca, notaDinheiro, notaSangria, TIPOS_SANGRIA, type Sangria } from "@/lib/fechamentoNotas";
import { brl } from "@/lib/formato";
import { ddmmaaaa } from "@/lib/datas";
import { lerValor } from "@/lib/valor";
import { Pill } from "./ui";

type Item = { id: number; nome: string; arquivo: File; previa: string | null };
type Campo = "venda" | "debito" | "credito" | "alimentacao" | "convenio" | "pix";

const n2 = (v: number | null | undefined) => (v || v === 0 ? v.toLocaleString("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 }) : "");
const ler = (t: string) => { const v = t.trim() ? lerValor(t) : 0; return Number.isFinite(v) ? v : 0; };
const r2 = (v: number) => Math.round(v * 100) / 100;

const DOCS = [
  ["Relatório Completo de Sessão", "a fita do sistema de caixa, com a venda total, as formas de pagamento e as sangrias"],
  ["Relatório da Cielo", "débito, crédito e vales (Pluxee, Ticket, VR…)"],
  ["Relatório Pix da Cielo", "total do Pix do dia"],
  ["Máquina Laranjinha (Itaú)", "Alelo e outros vales, se tiver venda nela"],
];
const CAMPOS: [Campo, string][] = [
  ["venda", "Venda do sistema"], ["debito", "Débito"], ["credito", "Crédito"], ["alimentacao", "Alimentação (vales)"], ["convenio", "Convênio"], ["pix", "Pix"],
];

/** Reduz a foto para no máximo 1600 px no lado maior, em JPEG. PDF vai como está. */
async function reduzir(f: File): Promise<File> {
  if (f.type === "application/pdf" || !f.type.startsWith("image/")) return f;
  try {
    const img = await createImageBitmap(f);
    const k = Math.min(1, 1600 / Math.max(img.width, img.height));
    const c = document.createElement("canvas");
    c.width = Math.round(img.width * k); c.height = Math.round(img.height * k);
    c.getContext("2d")!.drawImage(img, 0, 0, c.width, c.height);
    const blob = await new Promise<Blob | null>((ok) => c.toBlob(ok, "image/jpeg", 0.82));
    return blob ? new File([blob], f.name.replace(/\.\w+$/, "") + ".jpg", { type: "image/jpeg" }) : f;
  } catch {
    return f;
  }
}

/** Valores da tela a partir da leitura do Claude. */
function preencher(l: LeituraFechamento, contado: string | undefined, ex: Existente): Record<string, string> {
  return {
    venda: n2(l.venda.valor), debito: n2(l.debito.valor), credito: n2(l.credito.valor), alimentacao: n2(l.alimentacao.valor),
    convenio: n2(l.convenio.valor ?? 0), pix: n2(l.pix.valor), suprimento: n2(l.sistema.suprimento ?? 0),
    contado: contado || n2(l.dinheiro.valor),
    sangria: n2(r2(l.sangrias.reduce((s, a) => s + a.valor, 0))),
    contaVariavel: n2(r2(l.sangrias.filter((a) => a.tipo === "conta_variavel").reduce((s, a) => s + a.valor, 0)) || ex?.contaVariavel || 0),
  };
}

/** `demo`: só para testar a tela sem chamar o Claude (abre direto no passo 2). */
export function FechamentoFoto({ hoje, demo }: { hoje: string; demo?: LeituraFechamento }) {
  const [passo, setPasso] = useState<1 | 2 | 3>(demo ? 2 : 1);
  const [itens, setItens] = useState<Item[]>([]);
  const [data, setData] = useState(demo?.data ?? hoje);
  const [lendo, setLendo] = useState(false);
  const [erro, setErro] = useState("");
  const [leitura, setLeitura] = useState<LeituraFechamento | null>(demo ?? null);
  const [existente, setExistente] = useState<Existente>(null);
  const [v, setV] = useState<Record<string, string>>(() => (demo ? preencher(demo, "", null) : {}));
  const [sangrias, setSangrias] = useState<Sangria[]>(demo?.sangrias ?? []);
  const [salvando, setSalvando] = useState(false);
  const [fim, setFim] = useState("");
  const proximo = useRef(1);
  const camera = useRef<HTMLInputElement>(null);
  const arquivo = useRef<HTMLInputElement>(null);

  async function adicionar(lista: FileList | null) {
    if (!lista?.length) return;
    setErro("");
    const novos: Item[] = [];
    for (const f of Array.from(lista)) {
      const r = await reduzir(f);
      novos.push({ id: proximo.current++, nome: f.name, arquivo: r, previa: r.type.startsWith("image/") ? URL.createObjectURL(r) : null });
    }
    setItens((x) => [...x, ...novos]);
  }

  async function ler_() {
    setLendo(true); setErro("");
    const form = new FormData();
    itens.forEach((i) => form.append("arquivo", i.arquivo));
    form.append("data", data);
    const r = await lerArquivos(form).catch(() => ({ ok: false, erro: "Não consegui enviar. Confira a internet e tente de novo.", leitura: undefined }));
    if (!r.ok || !r.leitura) { setErro(r.erro ?? "Erro ao ler."); setLendo(false); return; }
    const l = r.leitura;
    const dia = l.data && /^\d{4}-\d{2}-\d{2}$/.test(l.data) && l.data <= hoje ? l.data : data;
    const ex = await fechamentoDoDia(dia).catch(() => null);
    setLeitura(l); setExistente(ex); setData(dia);
    setSangrias(l.sangrias);
    setV((x) => ({ ...x, ...preencher(l, x.contado, ex) }));
    setLendo(false); setPasso(2);
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  const conta = useMemo(() => {
    if (!leitura) return null;
    const contado = ler(v.contado ?? ""), suprimento = ler(v.suprimento ?? ""), sangria = ler(v.sangria ?? "");
    const dinheiro = r2(contado - suprimento);
    const conferido = r2(dinheiro + ler(v.debito ?? "") + ler(v.credito ?? "") + ler(v.alimentacao ?? "") + ler(v.convenio ?? "") + ler(v.pix ?? ""));
    const venda = ler(v.venda ?? "");
    return {
      contado, suprimento, sangria, dinheiro, conferido, venda, dif: r2(conferido + sangria - venda),
      notaDin: v.contado?.trim() ? notaDinheiro(data, contado, suprimento, leitura.sistema.dinheiro, sangria) : "",
      notaDif: notaDiferenca({ conferido, sangria, venda, dinheiro, sistemaDinheiro: leitura.sistema.dinheiro, sistemaCartoes: leitura.sistema.cartoesPix, maquinas: leitura.maquinas }),
    };
  }, [leitura, v, data]);

  async function salvar() {
    if (!leitura || !conta) return;
    if (!v.contado?.trim()) { setErro("Informe o dinheiro contado na gaveta."); return; }
    setSalvando(true); setErro("");
    const venda = leitura.venda.nota + (leitura.sistema.resumo ? "\n" + leitura.sistema.resumo : "") + (leitura.avisos.length ? "\n" + leitura.avisos.join("\n") : "");
    const r = await salvarPorFoto({
      data,
      valores: {
        dinheiro: conta.dinheiro, debito: ler(v.debito), credito: ler(v.credito), alimentacao: ler(v.alimentacao), convenio: ler(v.convenio),
        pix: ler(v.pix), venda_sistema: conta.venda, sangria: conta.sangria, conta_variavel: ler(v.contaVariavel ?? ""),
      },
      notas: {
        venda_sistema: venda, dinheiro: conta.notaDin, debito: leitura.debito.nota, credito: leitura.credito.nota, alimentacao: leitura.alimentacao.nota,
        convenio: leitura.convenio.nota, pix: leitura.pix.nota, sangria: notaSangria(data, sangrias), conta_variavel: notaContaVariavel(data, sangrias),
        diferenca: conta.notaDif + (v.comentario?.trim() ? "\n" + v.comentario.trim() : ""),
      },
    }).catch(() => ({ ok: false, erro: "Não consegui salvar. Confira a internet e tente de novo.", aviso: "" }));
    setSalvando(false);
    if (!r.ok) { setErro(r.erro ?? "Erro ao salvar."); return; }
    setFim(r.aviso ?? ""); setPasso(3);
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  function recomecar() {
    itens.forEach((i) => i.previa && URL.revokeObjectURL(i.previa));
    setItens([]); setLeitura(null); setV({}); setSangrias([]); setErro(""); setFim(""); setData(hoje); setPasso(1);
  }

  const campo = (k: string, rotulo: string, duvida = false, nota?: string) => (
    <label key={k} className={"c-4 meia-cel" + (duvida ? " ff-duvida" : "")}>{rotulo} (R$)
      <input inputMode="decimal" autoComplete="off" placeholder="0,00" value={v[k] ?? ""} onChange={(e) => setV((x) => ({ ...x, [k]: e.target.value }))} />
      {duvida && <small className="ff-aviso">confira este valor</small>}
      {nota && <small className="ff-nota">{nota}</small>}
    </label>
  );

  return (
    <>
      <div className="card c12">
        <ol className="ff-passos">
          {["Fotos ou arquivos", "Conferir", "Pronto"].map((t, i) => <li key={t} className={passo === i + 1 ? "on" : passo > i + 1 ? "feito" : ""}><b>{i + 1}</b>{t}</li>)}
        </ol>
      </div>

      {passo === 1 && (
        <div className="card c12">
          <div className="ch"><h2>① Mande os relatórios do caixa</h2></div>
          <div className="cb ff-cb">
            <p className="ff-p">Tire uma foto de cada relatório (ou escolha os arquivos no computador). O Claude lê os números e preenche o fechamento para você conferir. Nada é salvo antes de você confirmar.</p>
            <ul className="ff-docs">{DOCS.map(([t, d]) => <li key={t}><b>{t}</b><span>{d}</span></li>)}</ul>
            <p className="ff-dica">Dica: foto de cima, com o papel inteiro aparecendo, sem sombra e sem dobra. Pode mandar várias de uma vez.</p>
            <div className="ff-botoes">
              <button type="button" className="btn" onClick={() => camera.current?.click()}>📷 Tirar foto</button>
              <button type="button" className="btn-sec" onClick={() => arquivo.current?.click()}>📎 Escolher arquivo (foto ou PDF)</button>
              <input ref={camera} type="file" accept="image/*" capture="environment" hidden onChange={(e) => { adicionar(e.target.files); e.target.value = ""; }} />
              <input ref={arquivo} type="file" accept="image/*,application/pdf" multiple hidden onChange={(e) => { adicionar(e.target.files); e.target.value = ""; }} />
            </div>
            {itens.length > 0 && (
              <ul className="ff-thumbs">
                {itens.map((i) => (
                  <li key={i.id}>
                    {/* eslint-disable-next-line @next/next/no-img-element -- prévia local (blob:) da foto escolhida */}
                    {i.previa ? <img src={i.previa} alt={i.nome} /> : <span className="ff-pdf">PDF</span>}
                    <small>{i.nome}</small>
                    <button type="button" aria-label={"Tirar " + i.nome} onClick={() => setItens((x) => x.filter((y) => y.id !== i.id))}>×</button>
                  </li>
                ))}
              </ul>
            )}
            <div className="form-grade ff-form">
              <label className="c-4">Dia do fechamento<input type="date" max={hoje} value={data} onChange={(e) => setData(e.target.value)} /></label>
              <label className="c-4">Dinheiro contado na gaveta (R$)<input inputMode="decimal" autoComplete="off" placeholder="0,00" value={v.contado ?? ""} onChange={(e) => setV((x) => ({ ...x, contado: e.target.value }))} /><small className="ff-nota">pode informar agora ou no próximo passo</small></label>
            </div>
            <div className="ff-botoes">
              <button type="button" className="btn" disabled={!itens.length || lendo} onClick={ler_}>{lendo ? "Lendo… (leva uns 30 segundos)" : `Ler ${itens.length || ""} ${itens.length === 1 ? "arquivo" : "arquivos"} com o Claude`}</button>
              <Link className="btn-sec" href="/vendas">Lançar à mão</Link>
            </div>
            {erro && <p className="entrada-msg erro">{erro}</p>}
          </div>
        </div>
      )}

      {passo === 2 && leitura && conta && (
        <>
          <div className="card c12">
            <div className="ch"><h2>② Confira o fechamento de {ddmmaaaa(data)}</h2><button type="button" className="btn-sec" onClick={() => setPasso(1)}>Voltar</button></div>
            <div className="cb ff-cb">
              <p className="ff-p">O que o Claude encontrou:</p>
              <ul className="ff-docs">{leitura.documentos.map((d, i) => <li key={i}><b>{({ sessao: "Sessão do sistema", cielo: "Cielo", pix: "Pix Cielo", laranjinha: "Laranjinha", outro: "Outro" })[d.tipo]}</b><span>{d.resumo}</span></li>)}</ul>
              {leitura.avisos.length > 0 && <ul className="ff-avisos">{leitura.avisos.map((a, i) => <li key={i}>{a}</li>)}</ul>}
              {existente?.temVenda && <p className="entrada-msg erro">Este dia já tem fechamento lançado. Ao salvar, os valores de venda serão substituídos (compras e custo fixo continuam como estão).</p>}
            </div>
            <div className="form-grade">
              <label className="c-4">Dia do fechamento<input type="date" max={hoje} value={data} onChange={(e) => setData(e.target.value)} /></label>
              <div className="c-12 form-sec">Valores lidos (amarelo = confira)</div>
              {CAMPOS.map(([k, rot]) => campo(k, rot, leitura[k].duvida || leitura[k].valor === null, leitura[k].nota))}
              <div className="c-12 form-sec">Dinheiro</div>
              {campo("contado", "Dinheiro contado na gaveta", !v.contado?.trim(), leitura.sistema.dinheiro !== null ? `o sistema registrou ${brl(leitura.sistema.dinheiro)} em dinheiro` : undefined)}
              {campo("suprimento", "Suprimento (troco colocado, não é venda)")}
              {campo("sangria", "Sangria total")}
            </div>
          </div>

          {sangrias.length > 0 && (
            <div className="card c12">
              <div className="ch"><h2>Para onde vai cada sangria?</h2></div>
              <div className="cb ff-cb">
                <p className="ff-p">Mercadoria vai para Compras. Gás, água, retiradas vão para Conta variável. Cliente que vai pagar depois é valor a receber.</p>
                <ul className="ff-sang">
                  {sangrias.map((s, i) => (
                    <li key={i}>
                      <div><b>{brl(s.valor)}</b><span>{s.descricao}</span></div>
                      <select value={s.tipo} onChange={(e) => {
                        const nova = sangrias.map((x, j) => (j === i ? { ...x, tipo: e.target.value as Sangria["tipo"] } : x));
                        setSangrias(nova);
                        setV((x) => ({ ...x, contaVariavel: n2(r2(nova.filter((a) => a.tipo === "conta_variavel").reduce((t, a) => t + a.valor, 0))) }));
                      }}>{TIPOS_SANGRIA.map(([t, r]) => <option key={t} value={t}>{r}</option>)}</select>
                    </li>
                  ))}
                </ul>
                <div className="form-grade ff-form">{campo("contaVariavel", "Conta variável do dia")}</div>
              </div>
            </div>
          )}

          <div className="card c12">
            <div className="ch"><h2>Resultado</h2></div>
            <div className="cb ff-cb">
              <div className="fech-res">
                <span>Total conferido <b>{brl(conta.conferido)}</b></span>
                <span>Venda <b>{brl(conta.venda)}</b></span>
                <span>Diferença <Pill tipo={conta.dif >= 0 ? "p-ok" : "p-bad"}>{(conta.dif > 0 ? "+" : "") + brl(conta.dif)}</Pill> <small>{conta.dif > 0 ? "sobra" : conta.dif < 0 ? "falta" : ""}</small></span>
              </div>
              <pre className="ff-expl">{[conta.notaDin, conta.notaDif].filter(Boolean).join("\n\n")}</pre>
              <label className="ff-coment">Seu comentário (opcional)
                <textarea rows={2} value={v.comentario ?? ""} placeholder="Ex.: a Irene paga amanhã os R$ 22,89" onChange={(e) => setV((x) => ({ ...x, comentario: e.target.value }))} />
              </label>
              <div className="ff-botoes">
                <button type="button" className="btn" disabled={salvando} onClick={salvar}>{salvando ? "Salvando…" : "Salvar fechamento"}</button>
              </div>
              {erro && <p className="entrada-msg erro">{erro}</p>}
              <p className="ff-dica">Os comentários de cada valor ficam guardados junto com o fechamento e também nas notas da planilha Fluxo de Caixa.</p>
            </div>
          </div>
        </>
      )}

      {passo === 3 && (
        <div className="card c12">
          <div className="soon">
            <h3>③ Fechamento de {ddmmaaaa(data)} salvo</h3>
            <p>{conta ? `Diferença do dia: ${(conta.dif > 0 ? "+" : "") + brl(conta.dif)}.` : ""} {fim && `(${fim})`}</p>
            <div className="ff-botoes" style={{ justifyContent: "center" }}>
              <Link className="btn" href="/vendas">Ver no Fluxo de caixa</Link>
              <button type="button" className="btn-sec" onClick={recomecar}>Fazer outro fechamento</button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
