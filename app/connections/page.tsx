import Link from "next/link";
import { getProviderReadiness } from "@/lib/providers/registry";

export const metadata = {
  title: "Social Connections | Barkalmo Connect",
  description: "Manage approved connections to external social networks."
};

export default function ConnectionsPage() {
  const providers = getProviderReadiness();
  return <main className="social-shell">
    <header className="social-topbar"><Link className="brand" href="/community"><span className="brand-mark">b</span><span>Barkalmo <b>Connect</b></span></Link><nav><Link href="/community">Home</Link><Link href="/ecosystem">Barkalmo Ecosystem</Link><Link className="active" href="/connections">Social connections</Link><Link href="/creator-studio">Creator Studio</Link></nav><Link className="social-signin" href="/login">Sign in</Link></header>
    <section className="messages-page">
      <div className="messages-title"><div><span className="feed-kicker">ONE DASHBOARD · APPROVED CONNECTIONS</span><h1>Social connections</h1><p>Connect supported external networks through their official authorization flows and manage permissions in one place.</p></div><span className="preview-chip">SECURE CONNECTIONS</span></div>
      <div className="messages-preview-note"><b>First-party Barkalmo page</b><span>The Barkalmo Ecosystem page is already a native Connect destination. External network connections are separate and remain disabled until their official API access, app review, permissions and owner approval are in place.</span></div>
      <div className="post-list">{providers.map(provider=><article className="post-card" key={provider.id}><div className="post-head"><div className="avatar">{provider.label.slice(0,2).toUpperCase()}</div><div className="post-author"><b>{provider.label}</b><span>{provider.id}</span></div><span className="preview-chip">{provider.authorization.replaceAll("_"," ")}</span></div><p className="post-body">Supported capabilities: {provider.supportedCapabilities.length ? provider.supportedCapabilities.join(", ") : "Not enabled"}.</p><ul>{provider.restrictions.map(item=><li key={item}>{item}</li>)}</ul><button type="button" disabled>Connect account — awaiting official approval</button></article>)}</div>
      <div className="creator-checklist"><b>Security</b><span>Connect never asks for your social-network password. Provider tokens will be encrypted server-side, scoped to the permissions you approve, and revocable from this page.</span></div>
    </section>
  </main>;
}
