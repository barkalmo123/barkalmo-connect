"use client";

import Link from "next/link";

import { useMemo, useState } from "react";

type Suggestion = { id: number; name: string; handle: string; initials: string; category: string; description: string; followers: string; accent: string };

const suggestions: Suggestion[] = [
  { id: 1, name: "Makers & Builders", handle: "@makers", initials: "MB", category: "Technology", description: "A home for founders, developers, problem-solvers and people who enjoy making useful things.", followers: "2.4k", accent: "blue" },
  { id: 2, name: "Creative Corner", handle: "@creativecorner", initials: "CC", category: "Creative", description: "Photography, visual design, writing, illustration and creative experiments.", followers: "1.8k", accent: "violet" },
  { id: 3, name: "Learning Together", handle: "@learning", initials: "LT", category: "Education", description: "Share learning paths, resources, questions and progress with curious people.", followers: "980", accent: "cyan" },
  { id: 4, name: "Barkalmo Community", handle: "@barkalmo", initials: "BC", category: "Community", description: "Official updates, conversations and opportunities across the Barkalmo world.", followers: "3.1k", accent: "pink" },
  { id: 5, name: "Digital Business Network", handle: "@digitalbusiness", initials: "DB", category: "Business", description: "Connect with entrepreneurs, teams and people building digital businesses.", followers: "1.2k", accent: "gold" },
  { id: 6, name: "Open Knowledge", handle: "@openknowledge", initials: "OK", category: "Education", description: "Ideas, explainers and thoughtful discussions across science and technology.", followers: "760", accent: "blue" }
];

const categories = ["All", "Technology", "Creative", "Education", "Business", "Community"];

export default function DiscoverPage() {
  const [category, setCategory] = useState("All");
  const [query, setQuery] = useState("");
  const [following, setFollowing] = useState<number[]>([]);
  const filtered = useMemo(() => suggestions.filter(item => (category === "All" || item.category === category) && (item.name + " " + item.handle + " " + item.description).toLowerCase().includes(query.toLowerCase())), [category, query]);
  return (
    <main className="social-shell">
      <header className="social-topbar"><Link className="brand" href="/"><span className="brand-mark">b</span><span>Barkalmo <b>Connect</b></span></Link><nav><Link href="/community">Home</Link><Link className="active" href="/discover">Discover</Link><Link href="/messages">Messages</Link><Link href="/profile">Profile</Link></nav><Link className="social-profile" href="/profile">YO</Link></header>
      <div className="social-layout discover-layout">
        <aside className="social-sidebar"><Link className="side-link" href="/community">⌂ <span>Home feed</span></Link><Link className="side-link selected" href="/discover">⌕ <span>Discover</span></Link><Link className="side-link" href="#communities">▦ <span>Communities</span></Link><Link className="side-link" href="/messages">✉ <span>Messages</span></Link><Link className="side-link" href="/profile">◎ <span>My profile</span></Link><div className="sidebar-card"><b>Make discovery yours.</b><p>Follow topics and communities that reflect your interests.</p></div></aside>
        <section className="discover-main">
          <div className="feed-heading"><div><span className="feed-kicker">EXPLORE BARKALMO CONNECT</span><h1>Find your people.</h1><p>Discover communities, creators and conversations.</p></div><span className="preview-chip">PREVIEW</span></div>
          <div className="discover-hero"><span>✧ DISCOVERY, REIMAGINED</span><h2>Curiosity brings us<br/><em>closer together.</em></h2><p>Explore new interests, find your communities and build meaningful connections.</p></div>
          <label className="discover-search"><span>⌕</span><input aria-label="Search people and communities" placeholder="Search people, communities or interests..." value={query} onChange={e => setQuery(e.target.value)}/><kbd>SEARCH</kbd></label>
          <div className="discover-categories">{categories.map(item => <button type="button" key={item} className={category === item ? "active-category" : ""} onClick={() => setCategory(item)}>{item}</button>)}</div>
          <div className="discover-section-head"><div><span className="feed-kicker">CURATED FOR EXPLORATION</span><h2>Communities to explore</h2></div><span>{filtered.length} spaces</span></div>
          <div className="discover-grid">{filtered.map(item => <article className="discover-card" key={item.id}><div className={"discover-card-art " + item.accent}><span>{item.initials}</span><i>✧</i></div><div className="discover-card-content"><span className="discover-tag">{item.category}</span><h3>{item.name}</h3><small>{item.handle} · {item.followers} members</small><p>{item.description}</p><button type="button" className={following.includes(item.id) ? "following-button" : "follow-button"} onClick={() => setFollowing(current => current.includes(item.id) ? current.filter(id => id !== item.id) : [...current, item.id])}>{following.includes(item.id) ? "✓ Following" : "+ Follow community"}</button></div></article>)}</div>
          {!filtered.length && <div className="empty-feed">No matches yet. Try a different search or category.</div>}
          <p className="discover-disclaimer">Community suggestions and follow states are demonstration data for this preview. No real accounts are followed.</p>
        </section>
        <aside className="right-rail"><div className="rail-card"><span className="rail-eyebrow">POPULAR INTERESTS</span><h3>Explore a new path.</h3>{["Artificial intelligence","Entrepreneurship","Digital creativity","Data & analytics","Open learning"].map((tag,i)=><div className="interest-row" key={tag}><span>0{i+1}</span><b>{tag}</b><i>↗</i></div>)}</div><div className="rail-card principles-card"><span className="rail-eyebrow">A BETTER SOCIAL SPACE</span><h3>More signal. More connection.</h3><p>Discoveries should be relevant, respectful and shaped by your choices.</p><Link href="/#principles">Our principles ↗</Link></div><div className="rail-foot">Barkalmo Connect · Early preview</div></aside>
      </div>
    </main>
  );
}
