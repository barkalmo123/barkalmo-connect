"use client";
import {useEffect,useState} from "react";
import Link from "next/link";
type Room={id:string;title:string;roomType:string;visibility:string;status:string;isHost:boolean;scheduledAt:string|null;startedAt:string|null;hostDisplayName:string;hostHandle:string};
export default function LiveRoomsPage(){
 const [rooms,setRooms]=useState<Room[]>([]),[show,setShow]=useState(false),[title,setTitle]=useState(""),[roomType,setRoomType]=useState("video"),[visibility,setVisibility]=useState("public"),[scheduledAt,setScheduledAt]=useState(""),[notice,setNotice]=useState(""),[loading,setLoading]=useState(true);
 async function load(){setLoading(true);try{const r=await fetch("/api/v1/live-rooms",{cache:"no-store"});const d=await r.json();if(!r.ok)throw new Error(d.error||"Live rooms unavailable.");setRooms(d.rooms||[]);}catch(e){setNotice(e instanceof Error?e.message:"Live rooms unavailable.");}finally{setLoading(false);}}
 useEffect(()=>{void load();},[]);
 async function create(e:React.FormEvent<HTMLFormElement>){e.preventDefault();try{const r=await fetch("/api/v1/live-rooms",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({title,roomType,visibility,scheduledAt:scheduledAt||undefined})});const d=await r.json();if(!r.ok)throw new Error(d.error||"Room could not be scheduled.");setNotice(d.notice||"Room scheduled.");setShow(false);setTitle("");setScheduledAt("");await load();}catch(e){setNotice(e instanceof Error?e.message:"Room could not be scheduled.");}}
 async function join(id:string){try{const r=await fetch("/api/v1/live-rooms/"+id+"/participants",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({action:"join"})});const d=await r.json();if(!r.ok)throw new Error(d.error||"Could not join room.");setNotice(d.notice||"Attendance saved.");}catch(e){setNotice(e instanceof Error?e.message:"Could not join room.");}}
 return <main className="social-shell">
  <header className="social-topbar"><Link className="brand" href="/community"><span className="brand-mark">b</span><span>Barkalmo <b>Connect</b></span></Link><nav><Link href="/community">Home</Link><Link href="/discover">Discover</Link><Link href="/calendar">Events</Link><Link className="active" href="/live">Live rooms</Link><Link href="/messages">Messages</Link><Link href="/settings">Settings</Link></nav><Link className="social-profile" href="/profile">ME</Link></header>
  <section className="messages-page">
   <div className="messages-title"><div><span className="feed-kicker">WATCH · LISTEN · PARTICIPATE</span><h1>Live rooms</h1><p>Schedule audio, video and discussion rooms for your communities and audience.</p></div><button className="primary-btn" onClick={()=>setShow(v=>!v)}>{show?"Close":"Schedule room"}</button></div>
   <div className="messages-preview-note"><b>Streaming readiness</b><span>Room scheduling and attendance records are available. Live audio/video transport, recording and broadcasting remain disabled until a streaming provider is configured and tested.</span></div>
   {notice&&<div className="messages-preview-note" role="status">{notice}</div>}
   {show&&<form className="creator-editor" onSubmit={create}>
    <h2>Schedule a room</h2>
    <label>Room title<input required minLength={3} maxLength={140} value={title} onChange={e=>setTitle(e.target.value)}/></label>
    <div className="settings-grid">
     <label>Room format<select value={roomType} onChange={e=>setRoomType(e.target.value)}><option value="video">Video</option><option value="audio">Audio</option><option value="discussion">Discussion</option></select></label>
     <label>Audience<select value={visibility} onChange={e=>setVisibility(e.target.value)}><option value="public">Public</option><option value="followers">Followers</option><option value="invite_only">Invite only</option></select></label>
     <label>Scheduled time<input type="datetime-local" value={scheduledAt} onChange={e=>setScheduledAt(e.target.value)}/></label>
    </div>
    <button className="primary-btn" type="submit">Schedule room</button>
   </form>}
   {loading?<p>Loading rooms…</p>:rooms.length===0?<div className="messages-preview-note">No live or scheduled rooms yet.</div>:<div className="community-grid">{rooms.map(room=><article className="community-card" key={room.id}>
    <span className="feed-kicker">{room.status.toUpperCase()} · {room.roomType.toUpperCase()}</span>
    <h2>{room.title}</h2><p>Hosted by {room.hostDisplayName} (@{room.hostHandle})</p>
    {room.scheduledAt&&<p>{new Date(room.scheduledAt).toLocaleString()}</p>}
    {room.status==="live"?<Link className="primary-btn" href={"/live/"+room.id}>Join room</Link>:<small>Scheduled · waiting for host to start</small>}
   </article>)}</div>}
  </section>
 </main>;
}
