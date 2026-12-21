"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";

const primary = [
  { href: "/community", label: "Home feed", icon: "⌂" },
  { href: "/discover", label: "Discover", icon: "⌕" },
  { href: "/communities", label: "Communities", icon: "▦" },
  { href: "/messages", label: "Messages", icon: "✉" },
  { href: "/notifications", label: "Notifications", icon: "♧" },
  { href: "/creator-studio", label: "Creator Studio", icon: "✧" },
  { href: "/agents", label: "AI agents", icon: "◇" },
  { href: "/profile", label: "My profile", icon: "◎" },
];
const settings = [
  { href: "/settings", label: "Security & privacy" },
  { href: "/settings#appearance", label: "Appearance" },
  { href: "/privacy", label: "Privacy notice" },
  { href: "/terms", label: "Terms & conditions" },
  { href: "/admin/trust-safety", label: "Trust & safety" },
];

export default function ConnectMobileNavigation() {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(pathname === "/settings" || pathname === "/theme" || pathname === "/privacy" || pathname === "/terms");
  return <>
    <button className="connect-mobile-menu-button" type="button" aria-label={open ? "Close navigation" : "Open navigation"} aria-expanded={open} onClick={() => setOpen(value => !value)}>{open ? "×" : "☰"}<span>Menu</span></button>
    {open && <button className="connect-mobile-scrim" aria-label="Close navigation" onClick={() => setOpen(false)} />}
    <aside className={"connect-mobile-drawer" + (open ? " is-open" : "")} aria-label="Connect navigation" aria-hidden={!open}>
      <div className="connect-mobile-drawer-head"><b>Barkalmo Connect</b><button type="button" aria-label="Close navigation" onClick={() => setOpen(false)}>×</button></div>
      <nav>
        <span className="connect-mobile-group-label">YOUR CONNECT</span>
        {primary.map(item => <Link key={item.href} href={item.href} onClick={() => setOpen(false)} className={pathname === item.href ? "is-active" : ""}><i>{item.icon}</i>{item.label}</Link>)}
        <div className="connect-mobile-settings">
          <button type="button" aria-expanded={settingsOpen} onClick={() => setSettingsOpen(value => !value)}><i>⚙</i>Settings <span>{settingsOpen ? "−" : "+"}</span></button>
          {settingsOpen && <div className="connect-mobile-subtree">{settings.map(item => <Link key={item.href} href={item.href} onClick={() => setOpen(false)} className={pathname === item.href.split("#")[0] ? "is-active" : ""}>{item.label}</Link>)}</div>}
        </div>
        <span className="connect-mobile-group-label">BARKALMO</span>
        <Link href="/ecosystem" onClick={() => setOpen(false)}><i>✦</i>Barkalmo Ecosystem</Link>
      </nav>
      <p>One account. One world. Connected.</p>
    </aside>
  </>;
}
