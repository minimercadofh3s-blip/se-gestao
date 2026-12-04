import type { Metadata } from "next";
import { Inter } from "next/font/google";
import Link from "next/link";
import "./globals.css";
import { NavModulos } from "@/components/Navegacao";
import { AssistFH } from "@/components/AssistFH";
import { LOJA, pendencias } from "@/lib/dados-exemplo";

const inter = Inter({ variable: "--font-inter", subsets: ["latin"] });

export const metadata: Metadata = {
  title: "SE Gestão",
  description: "Gestão para minimercados e supermercados de bairro",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="pt-BR" className={inter.variable}>
      <body>
        <header className="hdr">
          <div className="hin">
            <Link className="logo" href="/">
              <div className="m">SE</div>
              <div><b>SE Gestão</b><small>{LOJA.nome}</small></div>
            </Link>
            <div className="hr">
              <span className="chipx st">{LOJA.razao} · CNPJ {LOJA.cnpj}</span>
              <span className="chipx"><i />Atualizado {LOJA.atualizado}</span>
              <span className="av">{LOJA.iniciais}</span>
            </div>
          </div>
        </header>
        <NavModulos pendencias={pendencias.length} />
        <main>{children}</main>
        <AssistFH />
      </body>
    </html>
  );
}
