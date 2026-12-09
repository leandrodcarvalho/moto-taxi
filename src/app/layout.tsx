import type { Metadata, Viewport } from "next";
import { Barlow_Condensed, Inter } from "next/font/google";
import { CapturarErros } from "@/components/CapturarErros";
import { RegistrarApp } from "@/components/RegistrarApp";
import { Rodape } from "@/components/Rodape";
import "./globals.css";

const inter = Inter({ variable: "--font-inter", subsets: ["latin"] });
const barlow = Barlow_Condensed({
  variable: "--font-barlow",
  subsets: ["latin"],
  weight: ["800", "900"],
  style: ["italic"],
});

export const metadata: Metadata = {
  title: "Millenio Mobilidade",
  description: "Chame um moto-táxi em Avaré/SP. Tradição e confiança em todos os destinos!",
  applicationName: "Millenio",
  appleWebApp: { capable: true, title: "Millenio", statusBarStyle: "black-translucent" },
  icons: {
    icon: [{ url: "/icones/icone-192.png", sizes: "192x192", type: "image/png" }],
    apple: [{ url: "/icones/apple-touch-icon.png", sizes: "180x180" }],
  },
};

export const viewport: Viewport = { themeColor: "#0b5d1e" };

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="pt-BR" suppressHydrationWarning>
      <head>
        {/* Dentro do app da loja (Capacitor), marca a página para ajustar as margens do celular. */}
        <script
          dangerouslySetInnerHTML={{
            __html:
              "if(/MillenioApp/.test(navigator.userAgent))document.documentElement.classList.add('app-nativo')",
          }}
        />
      </head>
      <body className={`${inter.variable} ${barlow.variable} antialiased`}>
        {children}
        <Rodape />
        <RegistrarApp />
        <CapturarErros />
      </body>
    </html>
  );
}
