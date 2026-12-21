import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "TOGETHER — a little cinema for two",
    short_name: "TOGETHER 🍿",
    description: "Watch together, wherever you are.",
    start_url: "/",
    display: "standalone",
    background_color: "#0d0d11",
    theme_color: "#0d0d11",
    orientation: "any",
    icons: [
      { src: "/icon.svg", sizes: "any", type: "image/svg+xml", purpose: "any" },
      { src: "/icon.svg", sizes: "any", type: "image/svg+xml", purpose: "maskable" },
    ],
  };
}
