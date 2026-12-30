import type { MetadataRoute } from "next";
export default function manifest(): MetadataRoute.Manifest {
  return { id: "/", name: "Avtalsagenten", short_name: "Avtal", lang: "sv", description: "Din plan för el- och mobilavtal", start_url: "/", scope: "/", display: "standalone", background_color: "#f3f6f4", theme_color: "#ffffff",
    icons: [{ src: "/icon-192.png", sizes: "192x192", type: "image/png" }, { src: "/icon-512.png", sizes: "512x512", type: "image/png" }, { src: "/icon-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" }] };
}
