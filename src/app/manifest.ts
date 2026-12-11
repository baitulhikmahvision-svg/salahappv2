import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Baitul Hikmah",
    short_name: "Baitul Hikmah",
    description: "Salah, attendance, books, and messages for Baitul Hikmah branches",
    start_url: "/",
    scope: "/",
    display: "standalone",
    orientation: "portrait",
    background_color: "#f7f4ee",
    theme_color: "#004838",
    icons: [{ src: "/logo.png", sizes: "any", type: "image/png", purpose: "any" }],
  };
}
