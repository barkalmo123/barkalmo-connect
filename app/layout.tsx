import type { Metadata } from "next";
import "./globals.css";
import ServiceWorkerRegister from "@/components/service-worker-register";

export const metadata: Metadata = {
  metadataBase: new URL("https://connect.barkalmo.co.ke"),
  title: {
    default: "Barkalmo Connect",
    template: "%s | Barkalmo Connect"
  },
  description: "One Account. One World. Connected.",
  applicationName: "Barkalmo Connect",
  alternates: {
    canonical: "/"
  },
  openGraph: {
    type: "website",
    siteName: "Barkalmo Connect",
    title: "Barkalmo Connect — One Account. One World. Connected.",
    description: "A native social network and unified social workspace from Barkalmo."
  },
  twitter: {
    card: "summary_large_image",
    title: "Barkalmo Connect",
    description: "One Account. One World. Connected."
  }
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en">
      <body><ServiceWorkerRegister />{children}</body>
    </html>
  );
}
