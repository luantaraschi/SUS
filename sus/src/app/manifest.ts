import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "SUS",
    short_name: "SUS",
    description: "Tem alguém mentindo nessa mesa.",
    lang: "pt-BR",
    start_url: "/",
    display: "standalone",
    background_color: "#1a0f12",
    theme_color: "#1a0f12",
    icons: [
      { src: "/art/brand/icon-192.png", sizes: "192x192", type: "image/png" },
      { src: "/art/brand/icon-512.png", sizes: "512x512", type: "image/png" },
      { src: "/art/brand/icon-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  };
}
