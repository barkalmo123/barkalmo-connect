"use client";
import Link from "next/link";
import {useEffect,useMemo,useState} from "react";
type Notice={id:string;category:string;safePreview:string;targetType:string|null;targetId:string|null;readAt:string|null;createdAt:string;actor?:{handle:string;displayName:string}|null};
export default function NotificationsPage(){
 const [items,setItems]=useState<Notice[]>([]),[filter,setFilter]=useState("All"),[loading,setLoading]=useState(true),[error,setError]=useState(""),[unread,setUnread]=useState(0);
 async function load(){setLoading(true);try{const r=await fetch("/api/v1/notifications",{cache:"no-store"});const d=await r.json();if(!r.ok)throw new Error(d.error||"Notifications are unavailable.");setItems(d.notifications||[]);setUnread(d.unreadCount||0);setError("");}catch(e){setError(e instanceof Error?e.message:"Notification service unavailable.");}finally{setLoading(false);}}
 useEffect(()=>{void load();const onRealtime=()=>{void load();};window.addEventListener("barkalmo:connect-event",onRealtime);return()=>window.removeEventListener("barkalmo:connect-event",onRealtime);},[]);
 const shown=useMemo(()=>items.filter(x=>filter==="All"||!x.readAt),[items,filter]);
 async function mark(id:string){const r=await fetch("/api/v1/notifications",{method:"PATCH",headers:{"Content-Type":"application/json"},body:JSON.stringify({notificationId:id})});if(r.ok){setItems(xs=>xs.map(x=>x.id===id?{...x,readAt:new Date().toISOString()}:x));setUnread(n=>Math.max(0,n-1));}}
 async function markAll(){const r=await fetch("/api/v1/notifications",{method:"PATCH",headers:{"Content-Type":"application/json"},body:JSON.stringify({markAllRead:true})});if(r.ok){setItems(xs=>xs.map(x=>({...x,readAt:x.readAt||new Date().toISOString()})));setUnread(0);}}
 const title=(x:Notice)=>x.category==="messages"?"New message":x.category==="communities"?"Community update":x.category==="security"?"Security update":x.category==="social"?"Social activity":"Barkalmo Connect update";
 const symbol=(x:Notice)=>x.category==="messages"?"✉":x.category==="communities"?"▦":x.category==="security"?"◇":"♡";
 return <main className="social-shell"><header className="social-topbar"><Link className="brand" href="/community"><span className="brand-mark">b</span><span>Barkalmo <b>Connect</b></span></Link><nav><Link href="/community">Home</Link><Link href="/discover">Discover</Link><Link href="/communities">Communities</Link><Link href="/messages">Messages</Link><Link className="active" href="/notifications">Notifications</Link></nav><Link className="social-profile" href="/profile">YO</Link></header>
 <section className="messages-page"><div className="messages-title"><div><span className="feed-kicker">STAY IN THE LOOP</span><h1>Notifications</h1><p>{unread} unread updates from your people and communities.</p></div><button className="community-create" onClick={()=>void markAll()} type="button" disabled={!unread}>Mark all as read</button></div>
 <div className="messages-preview-note"><b>Account notifications</b><span>These updates are loaded from your Connect account. Email and push delivery depend on the configured delivery workers.</span></div>
 <div className="feed-tabs">{["All","Unread"].map(x=><button type="button" key={x} className={filter===x?"chosen":""} onClick={()=>setFilter(x)}>{x}</button>)}</div>
 {loading?<p>Loading your notifications…</p>:error?<div className="empty-feed">{error}</div>:<div className="notification-list">{shown.map(n=><article className={n.readAt?"notification-item":"notification-item unread"} key={n.id}><span className="notification-symbol">{symbol(n)}</span><div><b>{title(n)}</b><p>{n.safePreview||"There is an update in your Connect account."}</p><small>{new Date(n.createdAt).toLocaleString()}</small>{n.actor&&<small> · @{n.actor.handle}</small>}</div>{!n.readAt&&<button type="button" onClick={()=>void mark(n.id)}>Mark read</button>}</article>)}</div>}
 {!loading&&!error&&!shown.length&&<div className="empty-feed">You&apos;re all caught up.</div>}
 </section></main>;
}
