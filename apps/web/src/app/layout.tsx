import type { Metadata } from "next";
import "./globals.css";
import { TestnetBanner } from "@/components/layout/testnet-banner";

export const metadata: Metadata = {
  title: "Avalida — Certificación profesional descentralizada",
  description: "Hojas de vida con Ciudadanía Digital, tres garantes y garantías custodiadas en Ethereum.",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="es">
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="" />
        <link
          href="https://fonts.googleapis.com/css2?family=Fraunces:opsz,wght@9..144,560;9..144,650&family=Outfit:wght@380;460;560;680&display=swap"
          rel="stylesheet"
        />
      </head>
      <body>
        <TestnetBanner />
        {children}
      </body>
    </html>
  );
}
