import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Barkalmo Connect",
    short_name: "Connect",
    description: "One Account. One World. Connected.",
    start_url: "/community",
    scope: "/",
    display: "standalone",
    background_color: "#0b1429",
    theme_color: "#101c35",
    orientation: "portrait-primary",
    categories: ["social", "communication"],
    icons: [
      { src: "/favicon.ico", sizes: "any", type: "image/x-icon" }
    ]
  };
}
