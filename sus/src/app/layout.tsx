import type { Metadata, Viewport } from "next";
import { Gabarito, Londrina_Solid } from "next/font/google";
import { Stage } from "@/stage/Stage";
import "./globals.css";
import { Providers } from "./providers";

const londrina = Londrina_Solid({ weight: "900", subsets: ["latin"], variable: "--font-londrina" });
const gabarito = Gabarito({ subsets: ["latin"], variable: "--font-gabarito" });

const title = "SUS: tem alguém mentindo nessa mesa";
const description =
  "Jogo de dedução para 3 a 12 pessoas, cada uma no seu celular. Todo mundo sabe o segredo, menos o SUS. Dê pistas, responda ou desenhe, e ache quem finge. Sem cadastro.";

export const viewport: Viewport = {
  themeColor: "#1a0f12",
  viewportFit: "cover",
  interactiveWidget: "resizes-content",
};

export const metadata: Metadata = {
  metadataBase: new URL(
    process.env.VERCEL_PROJECT_PRODUCTION_URL
      ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}`
      : "http://localhost:3000",
  ),
  title: { default: title, template: "%s | SUS" },
  description,
  applicationName: "SUS",
  icons: {
    icon: [
      { url: "/art/brand/icon-192.png", sizes: "192x192", type: "image/png" },
      { url: "/art/brand/icon-512.png", sizes: "512x512", type: "image/png" },
    ],
    apple: "/art/brand/apple-icon.png",
  },
  appleWebApp: { capable: true, statusBarStyle: "black-translucent", title: "SUS" },
  openGraph: {
    title,
    description,
    siteName: "SUS",
    locale: "pt_BR",
    type: "website",
    images: [{ url: "/art/brand/og.jpg", width: 1200, height: 630, alt: "Bonecos de feltro espiando no palco do SUS" }],
  },
  twitter: { card: "summary_large_image" },
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html
      lang="pt-BR"
      data-light="warm"
      data-camera="wide"
      className={`${londrina.variable} ${gabarito.variable}`}
      suppressHydrationWarning
    >
      <body className="antialiased">
        <Providers>
          <Stage>{children}</Stage>
        </Providers>
      </body>
    </html>
  );
}
