import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Barkalmo Connect",
  description: "One Account. One World. Connected.",
  applicationName: "Barkalmo Connect"
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
