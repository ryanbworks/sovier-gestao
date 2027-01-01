import type { Metadata, Viewport } from "next";
import { Fraunces, Manrope } from "next/font/google";
import { OUVIR_CEDO } from "@/componentes/teclasCedo";
import "./globals.css";

const titulo = Fraunces({
  variable: "--fonte-titulo",
  subsets: ["latin"],
  axes: ["SOFT", "WONK", "opsz"],
});

const texto = Manrope({ variable: "--fonte-texto", subsets: ["latin"] });

export const metadata: Metadata = {
  title: { default: "Sovier Gestão", template: "%s | Sovier Gestão" },
  description: "Estoque e vendas da Loja Sovier",
  robots: { index: false, follow: false },
};

export const viewport: Viewport = { themeColor: "#131210" };

export default function LayoutRaiz({ children }: LayoutProps<"/">) {
  return (
    <html lang="pt-BR" className={`${titulo.variable} ${texto.variable}`}>
      <body className="font-sans antialiased">
        <script dangerouslySetInnerHTML={{ __html: OUVIR_CEDO }} />
        {children}
      </body>
    </html>
  );
}
