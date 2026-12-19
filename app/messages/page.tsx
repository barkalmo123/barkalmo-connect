"use client";

import Link from "next/link";

import { FormEvent, useMemo, useState } from "react";

type Message = { id: number; from: "them" | "me"; text: string; time: string };
type Thread = { id: number; name: string; initials: string; handle: string; preview: string; unread: number; messages: Message[] };

const initialThreads: Thread[] = [
  { id: 1, name: "Barkalmo Community", initials: "BC", handle: "@barkalmo", preview: "Welcome to Barkalmo Connect!", unread: 2, messages: [
    { id: 1, from: "them", text: "Welcome to Barkalmo Connect. This is the beginning of a more connected community.", time: "10:42" },
    { id: 2, from: "them", text: "You can use this preview to explore how private conversations will feel.", time: "10:43" }
  ]},
  { id: 2, name: "Makers & Builders", initials: "MB", handle: "@makers", preview: "Are you working on something new?", unread: 0, messages: [
    { id: 3, from: "them", text: "Are you working on something new? Share your progress with the community.", time: "Yesterday" }
  ]},
  { id: 3, name: "Creative Corner", initials: "CC", handle: "@creativecorner", preview: "That design concept looks great.", unread: 0, messages: [
    { id: 4, from: "them", text: "That design concept looks great. Looking forward to seeing the next version.", time: "Mon" }
  ]}
];

export default function MessagesPage() {
  const [threads, setThreads] = useState(initialThreads);
  const [activeId, setActiveId] = useState(1);
  const [draft, setDraft] = useState("");
  const [search, setSearch] = useState("");
  const active = threads.find(thread => thread.id === activeId) ?? threads[0];
  const filtered = useMemo(() => threads.filter(thread => thread.name.toLowerCase().includes(search.toLowerCase()) || thread.handle.toLowerCase().includes(search.toLowerCase())), [threads, search]);

  function send(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const text = draft.trim();
    if (!text || !active) return;
    setThreads(current => current.map(thread => thread.id === active.id ? {
      ...thread,
      preview: text,
      messages: [...thread.messages, { id: Date.now(), from: "me", text, time: "Just now" }]
    } : thread));
    setDraft("");
  }

  return (
    <main className="social-shell">
      <header className="social-topbar">
        <Link className="brand" href="/"><span className="brand-mark">b</span><span>Barkalmo <b>Connect</b></span></Link>
        <nav><Link href="/community">Home</Link><Link href="/communities">Communities</Link><Link className="active" href="/messages">Messages</Link><Link href="/notifications">Notifications</Link><Link href="/creator-studio">Creator Studio</Link></nav>
        <Link className="social-profile" href="/">BC</Link>
      </header>
      <section className="messages-page">
        <div className="messages-title"><div><span className="feed-kicker">YOUR CONNECTIONS</span><h1>Messages</h1><p>Private conversations, built around your community.</p></div><span className="preview-chip">PREVIEW</span></div>
        <div className="messages-preview-note"><b>Interactive preview</b><span>Messages are temporary local demo data. No account, network delivery, or persistent storage is connected.</span></div>
        <div className="messages-workspace">
          <aside className="messages-inbox">
            <div className="messages-inbox-head"><h2>Inbox</h2><span>{threads.length} chats</span></div>
            <input aria-label="Search conversations" placeholder="Search conversations..." value={search} onChange={event => setSearch(event.target.value)} />
            <div className="messages-thread-list">
              {filtered.map(thread => <button type="button" key={thread.id} className={activeId === thread.id ? "message-thread active-thread" : "message-thread"} onClick={() => setActiveId(thread.id)}>
                <span className="message-avatar">{thread.initials}</span><span className="message-thread-copy"><b>{thread.name}</b><small>{thread.preview}</small></span>{thread.unread > 0 && <i>{thread.unread}</i>}
              </button>)}
              {!filtered.length && <p className="messages-empty">No conversations match your search.</p>}
            </div>
          </aside>
          <section className="messages-chat">
            {active ? <>
              <header className="messages-chat-head"><span className="message-avatar">{active.initials}</span><div><b>{active.name}</b><small>{active.handle} · Preview conversation</small></div><span className="chat-status">Local demo</span></header>
              <div className="messages-bubbles">
                <div className="chat-day-label">RECENT CONVERSATION</div>
                {active.messages.map(message => <div key={message.id} className={message.from === "me" ? "chat-line mine" : "chat-line"}><div className="chat-bubble">{message.text}<small>{message.time}</small></div></div>)}
              </div>
              <form className="messages-compose" onSubmit={send}><input aria-label="Write a message" placeholder="Write a message..." value={draft} onChange={event => setDraft(event.target.value)} maxLength={2000} /><button type="submit" disabled={!draft.trim()}>Send <span>↗</span></button></form>
            </> : <div className="messages-empty">Choose a conversation to begin.</div>}
          </section>
        </div>
      </section>
    </main>
  );
}
