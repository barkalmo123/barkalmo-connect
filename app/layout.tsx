import type { Metadata } from "next";
import "./globals.css";
import ServiceWorkerRegister from "@/components/service-worker-register";
import PresenceHeartbeat from "@/components/presence-heartbeat";
import ConnectMobileNavigation from "@/components/connect-mobile-navigation";\nimport ConnectRealtimeBridge from "@/components/connect-realtime-bridge";

export const metadata: Metadata = {
  metadataBase: new URL("https://connect.barkalmo.co.ke"),
  title: { default: "Barkalmo Connect", template: "%s | Barkalmo Connect" },
  description: "One Account. One World. Connected.",
  applicationName: "Barkalmo Connect",
  alternates: { canonical: "/" },
  icons: { icon: "/icon.svg", shortcut: "/icon.svg", apple: "/icon.svg" },
  openGraph: { type: "website", siteName: "Barkalmo Connect", title: "Barkalmo Connect — One Account. One World. Connected.", description: "A native social network and unified social workspace from Barkalmo." },
  twitter: { card: "summary_large_image", title: "Barkalmo Connect", description: "One Account. One World. Connected." }
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return <html lang="en"><body><ServiceWorkerRegister /><PresenceHeartbeat /><ConnectMobileNavigation /><ConnectRealtimeBridge />{children}</body></html>;
}
