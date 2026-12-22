"use client";
import {useEffect,useState} from "react";
import Link from "next/link";
type EventItem={id:string;title:string;description:string;eventType:string;eventMode:string;locationLabel:string|null;startsAt:string;endsAt:string;ownerDisplayName:string;goingCount:number;myResponse:string|null;moderationState:string};
export default function CalendarPage(){
 const [events,setEvents]=useState<EventItem[]>([]);
 const [loading,setLoading]=useState(true);
 const [notice,setNotice]=useState("");
 const [showCreate,setShowCreate]=useState(false);
 const [title,setTitle]=useState("");
 const [description,setDescription]=useState("");
 const [eventType,setEventType]=useState("community");
 const [eventMode,setEventMode]=useState("online");
 const [location,setLocation]=useState("");
 const [startsAt,setStartsAt]=useState("");
 const [endsAt,setEndsAt]=useState("");
 const [visibility,setVisibility]=useState("public");
 async function load(){setLoading(true);try{const r=await fetch("/api/v1/calendar",{cache:"no-store"});const d=await r.json();if(!r.ok)throw new Error(d.error||"Calendar unavailable.");setEvents(d.events||[]);}catch(e){setNotice(e instanceof Error?e.message:"Calendar unavailable.");}finally{setLoading(false);}}
 useEffect(()=>{void load();},[]);
 async function create(e:React.FormEvent<HTMLFormElement>){e.preventDefault();try{const r=await fetch("/api/v1/calendar",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({title,description,eventType,eventMode,locationLabel:eventMode==="online"?null:location,startsAt:new Date(startsAt).toISOString(),endsAt:new Date(endsAt).toISOString(),visibility})});const d=await r.json();if(!r.ok)throw new Error(d.error||"Event could not be created.");setNotice(d.notice||"Event submitted.");setShowCreate(false);setTitle("");setDescription("");await load();}catch(e){setNotice(e instanceof Error?e.message:"Event could not be created.");}}
 async function rsvp(eventId:string,response:string){try{const r=await fetch("/api/v1/calendar/"+eventId+"/attendance",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({response})});const d=await r.json();if(!r.ok)throw new Error(d.error||"RSVP failed.");setNotice("Your response was saved.");await load();}catch(e){setNotice(e instanceof Error?e.message:"RSVP failed.");}}
 return <main className="social-shell">
  <header className="social-topbar"><Link className="brand" href="/community"><span className="brand-mark">b</span><span>Barkalmo <b>Connect</b></span></Link><nav><Link href="/community">Home</Link><Link href="/discover">Discover</Link><Link href="/communities">Communities</Link><Link href="/live">Live rooms</Link><Link className="active" href="/calendar">Events</Link><Link href="/settings">Settings</Link></nav><Link className="social-profile" href="/profile">ME</Link></header>
  <section className="messages-page">
   <div className="messages-title"><div><span className="feed-kicker">MEET · LEARN · CONNECT</span><h1>Events calendar</h1><p>Discover community, professional, creator and business events.</p></div><button className="primary-btn" onClick={()=>setShowCreate(v=>!v)}>{showCreate?"Close":"Create event"}</button></div>
   {notice&&<div className="messages-preview-note" role="status">{notice}</div>}
   {showCreate&&<form className="creator-editor" onSubmit={create}>
    <h2>Create an event</h2>
    <label>Event title<input required minLength={3} maxLength={140} value={title} onChange={e=>setTitle(e.target.value)}/></label>
    <label>Description<textarea value={description} maxLength={8000} onChange={e=>setDescription(e.target.value)}/></label>
    <div className="settings-grid">
     <label>Type<select value={eventType} onChange={e=>setEventType(e.target.value)}><option value="community">Community</option><option value="professional">Professional</option><option value="creator">Creator</option><option value="business">Business</option><option value="personal">Personal</option></select></label>
     <label>Format<select value={eventMode} onChange={e=>setEventMode(e.target.value)}><option value="online">Online</option><option value="in_person">In person</option><option value="hybrid">Hybrid</option></select></label>
     <label>Starts<input type="datetime-local" required value={startsAt} onChange={e=>setStartsAt(e.target.value)}/></label>
     <label>Ends<input type="datetime-local" required value={endsAt} onChange={e=>setEndsAt(e.target.value)}/></label>
     {eventMode!=="online"&&<label>Location label<input required maxLength={160} value={location} onChange={e=>setLocation(e.target.value)} placeholder="Venue or town (entered by you)"/></label>}
     <label>Audience<select value={visibility} onChange={e=>setVisibility(e.target.value)}><option value="public">Public</option><option value="followers">Followers</option><option value="private">Private</option></select></label>
    </div>
    <button className="primary-btn" type="submit">Submit event</button>
    <p>New events enter moderation before public discovery.</p>
   </form>}
   {loading?<p>Loading events…</p>:events.length===0?<div className="messages-preview-note">No approved events are available yet. Create an event to get started.</div>:<div className="community-grid">{events.map(item=><article className="community-card" key={item.id}>
    <span className="feed-kicker">{item.eventType.toUpperCase()} · {item.eventMode.replace("_"," ").toUpperCase()}</span>
    <h2>{item.title}</h2><p>{item.description}</p>
    <p><b>{new Date(item.startsAt).toLocaleString()}</b> – {new Date(item.endsAt).toLocaleString()}</p>
    {item.locationLabel&&<p>{item.locationLabel}</p>}
    <p>Hosted by {item.ownerDisplayName} · {item.goingCount} going</p>
    <div className="settings-grid"><button className="primary-btn" onClick={()=>void rsvp(item.id,"going")}>{item.myResponse==="going"?"Going ✓":"I'm going"}</button><button className="text-btn" onClick={()=>void rsvp(item.id,"interested")}>{item.myResponse==="interested"?"Interested ✓":"Interested"}</button></div>
   </article>)}</div>}
  </section>
 </main>;
}
