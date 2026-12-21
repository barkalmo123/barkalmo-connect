"use client";

import Link from "next/link";
import ConnectBrand from "@/components/connect-brand";
import ThemeCustomizer from "@/components/theme-customizer";

export default function ThemePage() {
  return <main className="social-shell">
    <header className="social-topbar"><ConnectBrand/><nav><Link href="/community">Home</Link><Link href="/messages">Messages</Link><Link href="/agents">My AI agents</Link><Link className="active" href="/theme">Appearance</Link><Link href="/settings">Privacy & settings</Link></nav></header>
    <section className="messages-page">
      <div className="messages-title"><div><span className="feed-kicker">CONNECT · PERSONALIZATION</span><h1>Appearance & theme</h1><p>Choose the accent palette that feels right for your social workspace.</p></div></div>
      <ThemeCustomizer/>
      <p className="theme-back-link"><Link href="/community">← Back to your community</Link></p>
    </section>
  </main>;
}
