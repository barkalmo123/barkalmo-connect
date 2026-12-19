"use client";

import Link from "next/link";

import { FormEvent, useState } from "react";

export default function ProfilePage() {
  const [editing, setEditing] = useState(false);
  const [name, setName] = useState("Your Name");
  const [handle, setHandle] = useState("yourhandle");
  const [bio, setBio] = useState("Building, learning and connecting with people who turn ideas into meaningful work.");
  const [location, setLocation] = useState("Your location");
  const [website, setWebsite] = useState("https://");
  const [saved, setSaved] = useState(false);
  function save(event: FormEvent<HTMLFormElement>) { event.preventDefault(); setEditing(false); setSaved(true); }
  return (
    <main className="social-shell">
      <header className="social-topbar"><Link className="brand" href="/"><span className="brand-mark">b</span><span>Barkalmo <b>Connect</b></span></Link><nav><Link href="/community">Home</Link><Link href="/discover">Discover</Link><Link href="/messages">Messages</Link><Link className="active" href="/profile">Profile</Link></nav><Link className="social-profile" href="/profile">YO</Link></header>
      <div className="profile-page">
        <div className="profile-cover"><div className="cover-orbit orbit-a"/><div className="cover-orbit orbit-b"/><span>YOUR STORY. YOUR SPACE.</span></div>
        <section className="profile-identity"><div className="profile-avatar">YO</div><div className="profile-identity-copy"><h1>{name}</h1><span>@{handle}</span><p>{location} · Member preview</p></div><button className="profile-edit-button" type="button" onClick={() => {setEditing(!editing);setSaved(false);}}>{editing ? "Close editor" : "✎ Edit profile"}</button></section>
        {saved && <p className="profile-saved" role="status">Your changes are saved in this local preview only.</p>}
        {editing && <form className="profile-editor" onSubmit={save}><div className="profile-editor-heading"><span className="feed-kicker">PERSONALISE YOUR SPACE</span><h2>Edit profile</h2><p>Shape how people discover and understand you.</p></div><label>Display name<input value={name} onChange={e=>setName(e.target.value)} maxLength={60}/></label><label>Username<input value={handle} onChange={e=>setHandle(e.target.value.replace(/[^a-zA-Z0-9_]/g,"").slice(0,30))} maxLength={30}/></label><label>About you<textarea value={bio} onChange={e=>setBio(e.target.value)} maxLength={240}/><small>{bio.length}/240</small></label><label>Location<input value={location} onChange={e=>setLocation(e.target.value)} maxLength={80}/></label><label>Website<input value={website} onChange={e=>setWebsite(e.target.value)} maxLength={120}/></label><button className="follow-button" type="submit">Save preview changes</button></form>}
        <div className="profile-content-grid"><section className="profile-main-card"><span className="rail-eyebrow">ABOUT</span><h2>A little about me</h2><p>{bio}</p><div className="profile-facts"><div><span>LOCATION</span><b>{location}</b></div><div><span>WEBSITE</span><b>{website === "https://" ? "Not added" : website}</b></div></div><div className="profile-interests"><span className="rail-eyebrow">INTERESTS</span><div><i>Technology</i><i>Creativity</i><i>Learning</i><i>Community</i></div></div></section><aside className="profile-side-card"><span className="rail-eyebrow">YOUR CONNECT SPACE</span><h3>Connections start with a story.</h3><p>Your profile will become your home for posts, communities, media and the people you connect with.</p><div className="profile-stats"><div><b>—</b><span>Followers</span></div><div><b>—</b><span>Following</span></div><div><b>—</b><span>Posts</span></div></div><Link href="/discover">Discover communities ↗</Link></aside></div>
        <p className="profile-preview-note">This is a private profile design preview. Your edits are held in this browser session only; profile publishing, identity verification and avatar uploads are not connected.</p>
      </div>
    </main>
  );
}
