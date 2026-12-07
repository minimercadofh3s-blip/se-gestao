// Imagem do resumo do dia (estilo dashboard) para mandar no WhatsApp. Só para quem está logado; nada fica guardado.
import { ImageResponse } from "next/og";
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import type { NextRequest } from "next/server";
import { lojaAtual } from "@/lib/dados";
import { decodificar, type Tom } from "@/lib/resumoFoto";

export const runtime = "nodejs";

const LARANJA = "#ea580c", ESCURO = "#1c1917", CINZA = "#78716c", LINHA = "#ebe7e3", FUNDO = "#f5f4f2";
const corTom = (t?: Tom) => (t === "bom" ? "#15803d" : t === "ruim" ? "#dc2626" : CINZA);
const fundoTom = (t?: Tom) => (t === "bom" ? "#ecfdf3" : t === "ruim" ? "#fef2f2" : "#f5f5f4");

export async function GET(req: NextRequest) {
  const sessao = await lojaAtual();
  if (!sessao?.loja) return new Response("Faça login.", { status: 401 });
  const lido = decodificar(req.nextUrl.searchParams.get("d") ?? "");
  if (!lido) return new Response("Resumo inválido.", { status: 400 });
  // A fonte não tem ▲▼ (o sinal + ou − já diz se subiu) e o "R$" não pode ficar separado do número
  const r = JSON.parse(JSON.stringify(lido).replace(/[▲▼]\s*/g, "").replace(/R\$ /g, "R$\u00a0")) as typeof lido;
  const fonte = (w: number) => readFile(join(process.cwd(), "assets/fontes", `inter-${w}.woff`));
  const [f4, f7, f8] = await Promise.all([fonte(400), fonte(700), fonte(800)]);

  const max = Math.max(1, ...r.barras.map((b) => Math.max(b.v, b.ref ?? 0)));
  const ALT = 170;

  return new ImageResponse(
    (
      <div style={{ width: 1080, height: 1350, display: "flex", flexDirection: "column", background: FUNDO, fontFamily: "Inter", color: ESCURO }}>
        {/* Cabeçalho */}
        <div style={{ display: "flex", alignItems: "center", gap: 24, padding: "44px 56px 40px", background: "linear-gradient(135deg, #f97316, #c2410c)", color: "#fff" }}>
          <div style={{ display: "flex", width: 84, height: 84, borderRadius: 22, background: "#fff", color: LARANJA, alignItems: "center", justifyContent: "center", fontSize: 36, fontWeight: 800 }}>SE</div>
          <div style={{ display: "flex", flexDirection: "column", flex: 1 }}>
            <div style={{ display: "flex", fontSize: 24, fontWeight: 700, opacity: 0.85, letterSpacing: 2 }}>RESUMO DO DIA</div>
            <div style={{ display: "flex", fontSize: 44, fontWeight: 800 }}>{r.loja}</div>
            <div style={{ display: "flex", fontSize: 24, opacity: 0.9 }}>{r.data} · atualizado às {r.hora}</div>
          </div>
        </div>

        <div style={{ display: "flex", flexDirection: "column", gap: 22, padding: "32px 56px", flex: 1 }}>
          {/* Destaques */}
          <div style={{ display: "flex", gap: 18 }}>
            {r.kpis.map((k) => (
              <div key={k.rot} style={{ display: "flex", flexDirection: "column", flex: 1, background: "#fff", borderRadius: 20, padding: "22px 24px", border: `1px solid ${LINHA}` }}>
                <div style={{ display: "flex", fontSize: 21, fontWeight: 700, color: CINZA }}>{k.rot}</div>
                <div style={{ display: "flex", fontSize: 36, fontWeight: 800, marginTop: 8, whiteSpace: "nowrap" }}>{k.v}</div>
                {k.delta ? <div style={{ display: "flex", alignSelf: "flex-start", marginTop: 10, fontSize: 20, fontWeight: 700, color: corTom(k.tom), background: fundoTom(k.tom), borderRadius: 99, padding: "4px 12px" }}>{k.delta}</div> : null}
                {k.sub ? <div style={{ display: "flex", marginTop: 8, fontSize: 18, color: CINZA }}>{k.sub}</div> : null}
              </div>
            ))}
          </div>

          {/* Venda dos últimos dias */}
          {r.barras.length > 0 && (
            <div style={{ display: "flex", flexDirection: "column", background: "#fff", borderRadius: 20, padding: "22px 28px", border: `1px solid ${LINHA}` }}>
              <div style={{ display: "flex", justifyContent: "space-between", fontSize: 22, fontWeight: 700 }}>
                <span>Venda dos últimos dias</span>
                <span style={{ display: "flex", gap: 18, fontSize: 18, fontWeight: 400, color: CINZA }}>
                  <span style={{ display: "flex", alignItems: "center", gap: 6 }}><span style={{ width: 16, height: 16, borderRadius: 4, background: LARANJA }} />venda do dia</span>
                  <span style={{ display: "flex", alignItems: "center", gap: 6 }}><span style={{ width: 16, height: 4, background: ESCURO }} />semana anterior</span>
                </span>
              </div>
              <div style={{ display: "flex", alignItems: "flex-end", gap: 14, height: ALT + 60, marginTop: 14 }}>
                {r.barras.map((b) => (
                  <div key={b.rot} style={{ display: "flex", flexDirection: "column", alignItems: "center", flex: 1 }}>
                    <div style={{ display: "flex", fontSize: 16, color: CINZA, marginBottom: 4 }}>{(b.v / 1000).toFixed(1).replace(".", ",")} mil</div>
                    <div style={{ display: "flex", position: "relative", width: "100%", height: ALT, alignItems: "flex-end", justifyContent: "center" }}>
                      <div style={{ display: "flex", width: "70%", height: Math.max(4, (b.v / max) * ALT), background: b.ontem ? LARANJA : "#fdba74", borderRadius: "8px 8px 2px 2px" }} />
                      {b.ref ? <div style={{ display: "flex", position: "absolute", left: "8%", width: "84%", bottom: (b.ref / max) * ALT, height: 4, background: ESCURO, borderRadius: 2 }} /> : null}
                    </div>
                    <div style={{ display: "flex", fontSize: 18, fontWeight: b.ontem ? 800 : 400, marginTop: 6 }}>{b.rot}</div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Dinheiro e contas + pendências */}
          <div style={{ display: "flex", gap: 18, flex: 1 }}>
            <div style={{ display: "flex", flexDirection: "column", flex: 1.1, background: "#fff", borderRadius: 20, padding: "22px 28px", border: `1px solid ${LINHA}` }}>
              <div style={{ display: "flex", fontSize: 22, fontWeight: 700, marginBottom: 6 }}>Dinheiro e contas</div>
              {r.linhas.map((l) => (
                <div key={l.rot} style={{ display: "flex", justifyContent: "space-between", alignItems: "center", padding: "11px 0", borderBottom: `1px solid ${LINHA}`, fontSize: 21 }}>
                  <span style={{ display: "flex", color: CINZA }}>{l.rot}</span>
                  <span style={{ display: "flex", fontWeight: 800, color: l.tom ? corTom(l.tom) : ESCURO }}>{l.v}</span>
                </div>
              ))}
            </div>
            <div style={{ display: "flex", flexDirection: "column", flex: 0.9, background: "#fff", borderRadius: 20, padding: "22px 28px", border: `1px solid ${LINHA}` }}>
              <div style={{ display: "flex", fontSize: 22, fontWeight: 700, marginBottom: 10 }}>Pendências</div>
              {r.pend.length ? r.pend.map((p, i) => (
                <div key={i} style={{ display: "flex", gap: 10, fontSize: 20, lineHeight: 1.35, marginBottom: 12 }}>
                  <span style={{ display: "flex", width: 10, height: 10, borderRadius: 5, background: LARANJA, marginTop: 9, flexShrink: 0 }} />
                  <span style={{ display: "flex", flex: 1 }}>{p}</span>
                </div>
              )) : <div style={{ display: "flex", fontSize: 21, color: "#15803d", fontWeight: 700 }}>Tudo em dia</div>}
            </div>
          </div>
        </div>
        <div style={{ display: "flex", justifyContent: "space-between", padding: "0 56px 30px", fontSize: 18, color: CINZA }}>
          <span>SE Gestão</span><span>Uso interno da loja · não compartilhe fora da equipe</span>
        </div>
      </div>
    ),
    {
      width: 1080, height: 1350,
      fonts: [{ name: "Inter", data: f4, weight: 400 }, { name: "Inter", data: f7, weight: 700 }, { name: "Inter", data: f8, weight: 800 }],
      headers: { "Cache-Control": "private, no-store" },
    },
  );
}
