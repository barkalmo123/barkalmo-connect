"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { saveOfflineItem, syncOfflineItems } from "@/lib/offline/outbox";

type Account = { subject: string; displayName: string };

export default function CreatorStudioPage() {
  const [title, setTitle] = useState("");
  const [caption, setCaption] = useState("");
  const [kind, setKind] = useState("Short video");
  const [file, setFile] = useState<File | null>(null);
  const [notice, setNotice] = useState("");
  const [account, setAccount] = useState<Account | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    let active = true;
    let onlineHandler: (() => void) | undefined;
    fetch("/api/v1/me", { cache: "no-store" })
      .then(async response => response.ok ? response.json() : null)
      .then(async data => {
        if (!active || !data?.authenticated || !data.account?.subject) return;
        const current = data.account as Account;
        setAccount(current);
        if (navigator.onLine) await syncOfflineItems(current.subject);
        onlineHandler = () => { if (navigator.onLine) void syncOfflineItems(current.subject); };
        window.addEventListener("online", onlineHandler);
      })
      .catch(() => {});
    return () => { active = false; if (onlineHandler) window.removeEventListener("online", onlineHandler); };
  }, []);

  async function prepareDraft() {
    if (!account) {
      setNotice("Sign in with Barkalmo Account to save this creation to your private device workspace.");
      return;
    }
    if (!title.trim() && !caption.trim() && !file) return;
    setSaving(true);
    try {
      const mappedKind = kind === "Short video" ? "reel" : kind === "Photo story" ? "story" : "post";
      await saveOfflineItem({
        accountSubject: account.subject,
        kind: mappedKind,
        payload: { title: title.trim(), body: caption.trim(), format: kind, source: "creator-studio" },
        media: file ? [{
          id: crypto.randomUUID(),
          name: file.name,
          type: file.type || "application/octet-stream",
          size: file.size,
          blob: file
        }] : []
      });
      setNotice(file
        ? "Saved on this device. The media stays local until secure upload and scanning are enabled."
        : "Saved on this device. It will synchronize when you are online and signed in.");
    } catch (error) {
      setNotice(error instanceof Error ? error.message : "Could not save this creation.");
    } finally {
      setSaving(false);
    }
  }

  return <main className="social-shell">
    <header className="social-topbar">
      <Link className="brand" href="/community"><span className="brand-mark">b</span><span>Barkalmo <b>Connect</b></span></Link>
      <nav><Link href="/community">Home</Link><Link href="/ecosystem">Barkalmo Ecosystem</Link><Link href="/connections">Social connections</Link><Link href="/messages">Messages</Link><Link className="active" href="/creator-studio">Creator Studio</Link></nav>
      <Link className="social-profile" href="/profile">{account?.displayName?.slice(0,2).toUpperCase() || "YO"}</Link>
    </header>
    <section className="messages-page">
      <div className="messages-title"><div><span className="feed-kicker">MAKE · SHARE · GROW</span><h1>Creator Studio</h1><p>Create posts, stories and reels, even when you're offline.</p></div><span className="preview-chip">DEVICE WORKSPACE</span></div>
      <div className="messages-preview-note"><b>Offline-first creator workspace</b><span>Draft text and selected media are stored in this device's IndexedDB. Text-only drafts can sync when online. Media stays local until secure upload, scanning and storage are enabled.</span></div>
      <div className="creator-workspace">
        <section className="creator-editor">
          <span className="rail-eyebrow">NEW CREATION</span><h2>Shape your next story.</h2>
          <label>Content format<select value={kind} onChange={e=>setKind(e.target.value)}><option>Short video</option><option>Photo story</option><option>Text post</option><option>Long-form article</option></select></label>
          <label>Title<input value={title} onChange={e=>setTitle(e.target.value)} maxLength={90} placeholder="Give your creation a title"/></label>
          <label>Caption<textarea value={caption} onChange={e=>setCaption(e.target.value)} maxLength={1000} placeholder="Tell people what this is about..."/></label>
          <label className="creator-file">Choose a media file<input type="file" accept="image/*,video/*" onChange={e=>setFile(e.target.files?.[0] || null)}/><small>{file?.name || "Images and videos · kept on this device"}</small></label>
          <button type="button" onClick={()=>void prepareDraft()} disabled={saving || (!title.trim()&&!caption.trim()&&!file)}>{saving ? "Saving locally…" : "Save draft on this device"}</button>
          {!account && <p className="muted">Sign in to save drafts to your account's private device workspace.</p>}
          {notice&&<p className="feed-feedback" role="status">{notice}</p>}
        </section>
        <aside className="creator-preview">
          <span className="rail-eyebrow">PREVIEW CARD</span><div className="creator-art"><span>✧</span><small>{kind.toUpperCase()}</small></div>
          <h3>{title||"Your creation title"}</h3><p>{caption||"Your caption will appear here as you shape your next post."}</p><small>{file?.name||"No media selected"}</small>
        </aside>
      </div>
      <div className="creator-checklist"><b>Publishing pipeline</b><span>Text drafts synchronize to Connect. Media publication remains gated until signed uploads, file validation, malware scanning, transcoding, thumbnails and storage lifecycle controls are configured.</span></div>
    </section>
  </main>;
}
