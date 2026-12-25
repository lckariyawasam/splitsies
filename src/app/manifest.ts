import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Splitsies",
    short_name: "Splitsies",
    description: "Split trip costs with friends.",
    start_url: "/",
    display: "standalone",
    background_color: "#0a5cff",
    theme_color: "#0a5cff",
    icons: [
      { src: "/icon-192.png", sizes: "192x192", type: "image/png" },
      { src: "/icon-512.png", sizes: "512x512", type: "image/png" },
      { src: "/icon-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  };
}
