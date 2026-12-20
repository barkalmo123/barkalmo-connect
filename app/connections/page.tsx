import Link from "next/link";

export const metadata = {
  title: "Your Connect Network | Barkalmo Connect",
  description: "Explore and manage your independent Barkalmo Connect social network."
};

const spaces = [
  { href: "/community", mark: "⌂", title: "Your feed", copy: "Posts and updates from people and pages you follow." },
  { href: "/discover", mark: "✦", title: "Discover", copy: "Find creators, conversations, communities and new interests." },
  { href: "/communities", mark: "◎", title: "Communities", copy: "Build groups around shared interests and local conversations." },
  { href: "/messages", mark: "✉", title: "Messages", copy: "Private conversations within Barkalmo Connect." },
  { href: "/notifications", mark: "◉", title: "Notifications", copy: "Follow activity and updates from your Connect network." },
  { href: "/creator-studio", mark: "▣", title: "Creator Studio", copy: "Prepare and manage original content for your audience." }
];

export default function ConnectionsPage() {
  return <main className="social-shell">
    <header className="social-topbar">
      <Link className="brand" href="/community"><span className="brand-mark">b</span><span>Barkalmo <b>Connect</b></span></Link>
      <nav><Link href="/community">Home</Link><Link href="/discover">Discover</Link><Link href="/communities">Communities</Link><Link className="active" href="/connections">Your network</Link><Link href="/creator-studio">Creator Studio</Link></nav>
      <Link className="social-signin" href="/login">Sign in</Link>
    </header>
    <section className="messages-page">
      <div className="messages-title"><div><span className="feed-kicker">ONE COMMUNITY · BUILT BY BARKALMO</span><h1>Your social network</h1><p>Barkalmo Connect is its own social platform. Your profile, posts, followers, communities, messages and creator activity live here.</p></div><span className="preview-chip">INDEPENDENT NETWORK</span></div>
      <div className="messages-preview-note"><b>No external social accounts required</b><span>Connect does not depend on Facebook, Instagram, TikTok, X or other networks. Create your identity here, find your people, publish original content and build your community directly on Barkalmo Connect.</span></div>
      <div className="post-list">{spaces.map(space=><article className="post-card" key={space.href}><div className="post-head"><div className="avatar">{space.mark}</div><div className="post-author"><b>{space.title}</b><span>Barkalmo Connect</span></div><Link className="preview-chip" href={space.href}>Open</Link></div><p className="post-body">{space.copy}</p></article>)}</div>
      <div className="creator-checklist"><b>Built around your community</b><span>Connect&apos;s own services and dedicated data space power the social experience. Third-party social-network API keys, app reviews and external account linking are not prerequisites. Offline drafts remain on your device until you choose to sync them.</span></div>
    </section>
  </main>;
}
