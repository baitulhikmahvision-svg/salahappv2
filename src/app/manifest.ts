import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Baitul Hikmah Salah Tracker",
    short_name: "Salah Tracker",
    description: "Daily salah tracker for Baitul Hikmah, Al Khuwair Branch",
    start_url: "/",
    scope: "/",
    display: "standalone",
    orientation: "portrait",
    background_color: "#f3efe4",
    theme_color: "#f3efe4",
    icons: [{ src: "/logo.png", sizes: "any", type: "image/png", purpose: "any" }],
  };
}
