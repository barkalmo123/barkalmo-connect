"use client";

import Link from "next/link";
import { FormEvent, useEffect, useState } from "react";
import { listOfflineItems, saveOfflineItem, syncOfflineItems, type OfflineOutboxItem } from "@/lib/offline/outbox";

type Account = { subject: string; displayName: string; email: string };
type DraftKind = "post" | "story" | "reel" | "campaign";

export default function EcosystemPageWorkspace() {
  const [account, setAccount] = useState<Account | null>(null);
  const [items, setItems] = useState<OfflineOutboxItem[]>([]);
  const [kind, setKind] = useState<DraftKind>("post");
  const [topic, setTopic] = useState("");
  const [tone, setTone] = useState("warm, confident and community-focused");
  const [notes, setNotes] = useState("");
  const [draft, setDraft] = useState("");
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState("");

  useEffect(() => {
    let active = true;
    let onlineHandler: (() => void) | undefined;
    fetch("/api/v1/me", { cache: "no-store" })
      .then(async response => response.ok ? response.json() : null)
      .then(async data => {
        if (!active || !data?.authenticated || !data.account?.subject) return;
        const current = data.account as Account;
        setAccount(current);
        const refreshAndSync = async () => {
          if (navigator.onLine) await syncOfflineItems(current.subject);
          const saved = await listOfflineItems(current.subject);
          if (active) setItems(saved);
        };
        await refreshAndSync();
        onlineHandler = () => { void refreshAndSync(); };
        window.addEventListener("online", onlineHandler);
      })
      .catch(() => { if (active) setNotice("Sign in to save drafts to your private device workspace."); });
    return () => { active = false; if (onlineHandler) window.removeEventListener("online", onlineHandler); };
  }, []);

  async function refreshItems(subject: string) {
    setItems(await listOfflineItems(subject));
  }

  async function generate(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!account || !topic.trim()) return;
    setBusy(true);
    setNotice("");
    try {
      const response = await fetch("/api/v1/ai/draft", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ kind, topic, tone, notes })
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Barkalmo AI is unavailable.");
      setDraft(data.draft);
      setNotice("Barkalmo AI prepared a draft. Review and edit it before saving or publishing.");
    } catch (error) {
      setNotice(error instanceof Error ? error.message : "Could not generate the draft.");
    } finally {
      setBusy(false);
    }
  }

  async function saveDraft() {
    if (!account || !draft.trim()) return;
    try {
      await saveOfflineItem({
        accountSubject: account.subject,
        kind: kind === "campaign" ? "post" : kind,
        payload: { body: draft, page: "barkalmo-ecosystem", topic, source: "barkalmo-ai" },
        media: []
      });
      await refreshItems(account.subject);
      setNotice("Saved on this device. It has not been published or synchronized.");
    } catch (error) {
      setNotice(error instanceof Error ? error.message : "Could not save this draft locally.");
    }
  }

  return <main className="social-shell">
    <header className="social-topbar"><Link className="brand" href="/community"><span className="brand-mark">b</span><span>Barkalmo <b>Connect</b></span></Link><nav><Link href="/community">Home</Link><Link href="/discover">Discover</Link><Link className="active" href="/ecosystem">Barkalmo Ecosystem</Link><Link href="/creator-studio">Creator Studio</Link></nav><Link className="social-signin" href="/login">{account?.displayName || "Sign in"}</Link></header>
    <section className="messages-page">
      <div className="messages-title"><div><span className="feed-kicker">OFFICIAL FIRST-PARTY PAGE</span><h1>Barkalmo Ecosystem</h1><p>The official Barkalmo community page — follow updates, stories, creator work and announcements in one place.</p></div><span className="preview-chip">VERIFIED PAGE SPACE</span></div>
      <div className="messages-preview-note"><b>Official page connection</b><span>This is the dedicated first-party page workspace. Live follow counts, feed delivery and manager publishing become active when the Connect page database and Central Account page-role service are deployed.</span></div>
      <div className="creator-workspace">
        <section className="creator-editor">
          <span className="rail-eyebrow">BARKALMO AI · CONTENT ASSISTANT</span><h2>Prepare page content</h2>
          <p className="muted">Generate drafts for posts, stories, reels and campaigns. AI never publishes automatically.</p>
          <form onSubmit={generate}>
            <label>Content format<select value={kind} onChange={e=>setKind(e.target.value as DraftKind)}><option value="post">Feed post</option><option value="story">Story sequence</option><option value="reel">Reel script</option><option value="campaign">Campaign copy</option></select></label>
            <label>Topic<input value={topic} onChange={e=>setTopic(e.target.value)} required maxLength={300} placeholder="What should the page communicate?"/></label>
            <label>Tone<input value={tone} onChange={e=>setTone(e.target.value)} maxLength={80}/></label>
            <label>Extra guidance<textarea value={notes} onChange={e=>setNotes(e.target.value)} maxLength={2000} placeholder="Audience, key facts, call to action..."/></label>
            <button type="submit" disabled={!account || !topic.trim() || busy}>{busy ? "Preparing with Barkalmo AI…" : "✧ Generate with Barkalmo AI"}</button>
          </form>
          {!account && <p className="muted">Sign in with Barkalmo Account to use AI and save drafts.</p>}
        </section>
        <section className="creator-preview">
          <span className="rail-eyebrow">REVIEW BEFORE USE</span>
          <h3>{draft ? "AI draft — edit before approval" : "Your generated content appears here"}</h3>
          <textarea aria-label="Review AI draft" value={draft} onChange={e=>setDraft(e.target.value)} placeholder="Your AI-generated draft will appear here. You can edit it before saving."/>
          <button type="button" onClick={saveDraft} disabled={!account || !draft.trim()}>Save to this device</button>
          {notice && <p className="feed-feedback" role="status">{notice}</p>}
        </section>
      </div>
      <section className="rail-card" style={{marginTop:24}}>
        <span className="rail-eyebrow">LOCAL CONTENT QUEUE</span><h3>Saved drafts on this device</h3>
        <p>Drafts are private to the signed-in account on this device. They are not published automatically.</p>
        {items.length ? items.map(item=><div className="suggested-space" key={item.id}><span className="suggest-icon">✎</span><div><b>{item.kind.toUpperCase()} · {item.status}</b><small>{String(item.payload.body || "").slice(0,110)}</small></div></div>) : <p className="muted">No local drafts saved yet.</p>}
      </section>
      <section className="creator-checklist"><b>Page permissions and external connections</b><span>Only assigned page managers will receive publishing controls. External social networks connect separately through their official authorization and supported publishing APIs. This workspace does not request social passwords or bypass provider permissions.</span></section>
    </section>
  </main>;
}
