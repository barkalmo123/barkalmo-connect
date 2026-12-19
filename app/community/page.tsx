"use client";

import { FormEvent, useMemo, useState } from "react";

type Post = { id: number; name: string; handle: string; initials: string; time: string; body: string; topic: string; likes: number; comments: number; liked: boolean };

const starterPosts: Post[] = [
  { id: 1, name: "Barkalmo Community", handle: "@barkalmo", initials: "BC", time: "12 min ago", body: "Welcome to the first community preview. This is where ideas, useful updates, creative work, and conversations will come together. What would you love to see in Barkalmo Connect?", topic: "Community", likes: 28, comments: 6, liked: false },
  { id: 2, name: "Makers & Builders", handle: "@makers", initials: "MB", time: "1 hr ago", body: "A good digital community should help people learn from one another, share progress, and discover opportunities. Build in public, celebrate small wins, and leave room for thoughtful feedback.", topic: "Ideas", likes: 16, comments: 3, liked: false },
  { id: 3, name: "Creative Corner", handle: "@creativecorner", initials: "CC", time: "3 hrs ago", body: "A space for photography, design, writing, music, and experiments. Share the process behind the finished work — the story is part of the creation.", topic: "Creativity", likes: 42, comments: 9, liked: false }
];
const stories = [{ initials: "BC", name: "Barkalmo", tone: "story-blue" }, { initials: "MB", name: "Makers", tone: "story-violet" }, { initials: "CC", name: "Creative", tone: "story-cyan" }, { initials: "DS", name: "Design", tone: "story-pink" }, { initials: "LT", name: "Learning", tone: "story-gold" }];

export default function CommunityPage() {
  const [posts, setPosts] = useState(starterPosts);
  const [draft, setDraft] = useState("");
  const [filter, setFilter] = useState("For you");
  const [notice, setNotice] = useState("");
  const visiblePosts = useMemo(() => filter === "For you" ? posts : posts.filter(post => post.topic === filter), [filter, posts]);
  function publish(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const body = draft.trim();
    if (!body) return;
    setPosts(current => [{ id: Date.now(), name: "You", handle: "@you", initials: "YO", time: "Just now", body, topic: "Community", likes: 0, comments: 0, liked: false }, ...current]);
    setDraft(""); setFilter("For you"); setNotice("Your post has been added to this local preview.");
  }
  function toggleLike(id: number) {
    setPosts(current => current.map(post => post.id === id ? { ...post, liked: !post.liked, likes: post.likes + (post.liked ? -1 : 1) } : post));
  }
  return (
    <main className="social-shell">
      <header className="social-topbar">
        <a className="brand" href="/"><span className="brand-mark">b</span><span>Barkalmo <b>Connect</b></span></a>
        <nav><a className="active" href="/community">Home</a><a href="#discover">Discover</a><a href="/messages">Messages</a><a href="/#principles">About</a></nav>
        <a className="social-profile" href="/profile">BC</a>
      </header>
      <div className="social-layout">
        <aside className="social-sidebar">
          <a className="side-link selected" href="/community">⌂ <span>Home feed</span></a>
          <a className="side-link" href="/discover">⌕ <span>Discover</span></a>
          <a className="side-link" href="#communities">▦ <span>Communities</span></a>
          <a className="side-link" href="/messages">✉ <span>Messages</span></a>
          <a className="side-link" href="#shorts">▷ <span>Shorts & videos</span></a>
          <a className="side-link" href="#marketplace">◇ <span>Marketplace</span></a>
          <a className="side-link" href="#live">◉ <span>Live spaces</span></a>
          <div className="sidebar-rule" /><p className="sidebar-label">YOUR SPACES</p>
          <a className="space-link" href="#makers"><i className="space-dot blue" /> Makers & Builders</a>
          <a className="space-link" href="#creative"><i className="space-dot cyan" /> Creative Corner</a>
          <div className="sidebar-card"><b>Your world, together.</b><p>Follow topics and join communities as the platform grows.</p><a href="/#roadmap">Explore the vision ↗</a></div>
          <div className="sidebar-card ai-card"><b>✧ Barkalmo AI</b><p>Creative assistance and smarter ways to explore your ideas.</p><a href="/#features">Explore tools ↗</a></div>
        </aside>
        <section className="feed-column">
          <div className="feed-heading"><div><span className="feed-kicker">BARKALMO CONNECT · YOUR SOCIAL WORLD</span><h1>Good to see you.</h1><p>Discover people, ideas, and conversations worth your time.</p></div><span className="preview-chip">LIVE PREVIEW</span></div>
          <div className="stories-panel"><div className="stories-head"><b>Your circles</b><span>Explore communities</span></div><div className="stories-row">{stories.map(story => <button className="story-item" type="button" key={story.name} onClick={() => setNotice(story.name + " stories are visual placeholders in this preview.")}><span className={"story-ring " + story.tone}><i>{story.initials}</i></span><small>{story.name}</small></button>)}</div></div>
          <div className="demo-notice"><span>ⓘ</span><div><b>Interactive product preview</b><p>Posts and reactions are temporary local demo data. Sign-in, shared feeds and permanent publishing are not connected yet.</p></div></div>
          <form className="composer" onSubmit={publish}><div className="avatar avatar-you">YO</div><div className="composer-main"><textarea aria-label="Write a post" placeholder="What's happening in your world?" value={draft} onChange={event => setDraft(event.target.value)} maxLength={1000} /><div className="composer-tools"><span>▧ Media</span><span>◉ Feeling</span><span>⌖ Check in</span></div><div className="composer-bottom"><span>{draft.length}/1000</span><button type="submit" disabled={!draft.trim()}>Share with community <span>↗</span></button></div></div></form>
          {notice && <p className="feed-feedback" role="status">{notice}</p>}
          <div className="feed-tabs">{["For you", "Community", "Ideas", "Creativity"].map(tab => <button key={tab} className={filter === tab ? "chosen" : ""} onClick={() => setFilter(tab)} type="button">{tab}</button>)}</div>
          <div className="post-list">{visiblePosts.length ? visiblePosts.map(post => <article className="post-card" key={post.id}><div className="post-head"><div className="avatar">{post.initials}</div><div className="post-author"><b>{post.name}</b><span>{post.handle} · {post.time}</span></div><button className="more-button" aria-label="More post options" type="button">•••</button></div><p className="post-body">{post.body}</p><span className="post-topic">{post.topic}</span><div className="post-actions"><button type="button" className={post.liked ? "liked" : ""} onClick={() => toggleLike(post.id)}>{post.liked ? "♥" : "♡"} <span>{post.likes} likes</span></button><button type="button" onClick={() => setNotice("Comments are part of the upcoming connected community release.")}>▢ <span>{post.comments} comments</span></button><button type="button" onClick={() => setNotice("Sharing will be available when accounts and publishing are connected.")}>↗ <span>Share</span></button><button type="button" onClick={() => setNotice("Saving posts will be available with connected accounts.")}>⌑ <span>Save</span></button></div></article>) : <div className="empty-feed">No posts in this topic yet. Choose another feed to keep exploring.</div>}</div>
        </section>
        <aside className="right-rail" id="discover">
          <div className="rail-card"><span className="rail-eyebrow">DISCOVER</span><h3>Find your people.</h3><p>Explore spaces built around what you care about.</p><div className="suggested-space"><span className="suggest-icon">MB</span><div><b>Makers & Builders</b><small>Ideas · Learning · Projects</small></div></div><div className="suggested-space"><span className="suggest-icon aqua">CC</span><div><b>Creative Corner</b><small>Art · Design · Expression</small></div></div></div>
          <div className="rail-card trends-card"><span className="rail-eyebrow">TRENDING TOPICS</span><h3>What people explore</h3><div className="trend-row"><span>#</span><div><b>Digital creativity</b><small>Design · Demo topic</small></div></div><div className="trend-row"><span>#</span><div><b>Build in public</b><small>Technology · Demo topic</small></div></div><div className="trend-row"><span>#</span><div><b>Learning together</b><small>Community · Demo topic</small></div></div></div>
          <div className="rail-card principles-card"><span className="rail-eyebrow">OUR PRINCIPLES</span><h3>Connection with control.</h3><p>Respectful communities, transparent integrations, and privacy built into the foundation.</p><a href="/#principles">Read our promise ↗</a></div>
          <div className="rail-foot">Barkalmo Connect · Early preview<br />One Account. One World. Connected.</div>
        </aside>
      </div>
    </main>
  );
}
