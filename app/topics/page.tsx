"use client";
import {useEffect,useState} from "react";import Link from "next/link";
type Topic={id:string;slug:string;displayName:string;description:string;recentPostCount:number;selected:boolean};
export default function TopicsPage(){
 const [topics,setTopics]=useState<Topic[]>([]),[chosen,setChosen]=useState<string[]>([]),[notice,setNotice]=useState(""),[loading,setLoading]=useState(true);
 async function load(){setLoading(true);try{const r=await fetch("/api/v1/topics",{cache:"no-store"}),d=await r.json();if(!r.ok)throw new Error(d.error||"Topics unavailable.");setTopics(d.topics||[]);setChosen((d.topics||[]).filter((t:Topic)=>t.selected).map((t:Topic)=>t.id));}catch(e){setNotice(e instanceof Error?e.message:"Topics unavailable.");}finally{setLoading(false);}}
 useEffect(()=>{void load();},[]);
 function toggle(id:string){setChosen(old=>old.includes(id)?old.filter(x=>x!==id):old.length<50?[...old,id]:old);}
 async function save(){try{const r=await fetch("/api/v1/topics",{method:"PUT",headers:{"Content-Type":"application/json"},body:JSON.stringify({topicIds:chosen})}),d=await r.json();if(!r.ok)throw new Error(d.error||"Preferences could not be saved.");setNotice(d.notice||"Interests saved.");}catch(e){setNotice(e instanceof Error?e.message:"Preferences could not be saved.");}}
 return <main className="social-shell"><header className="social-topbar"><Link className="brand" href="/community"><span className="brand-mark">b</span><span>Barkalmo <b>Connect</b></span></Link><nav><Link href="/community">Home</Link><Link href="/discover">Discover</Link><Link href="/collections">Collections</Link><Link className="active" href="/topics">Topics</Link><Link href="/communities">Communities</Link><Link href="/settings">Settings</Link></nav><Link className="social-profile" href="/profile">ME</Link></header>
 <section className="messages-page"><div className="messages-title"><div><span className="feed-kicker">YOUR INTERESTS · YOUR DISCOVERY</span><h1>Topics and interests</h1><p>Choose what you want to see more often. Your selections are editable and never require location tracking.</p></div><button className="primary-btn" onClick={()=>void save()} disabled={loading}>Save interests ({chosen.length})</button></div>
 {notice&&<div className="messages-preview-note" role="status">{notice}</div>}
 {loading?<p>Loading topics…</p>:<div className="community-grid">{topics.map(t=><button type="button" className="community-card" key={t.id} aria-pressed={chosen.includes(t.id)} onClick={()=>toggle(t.id)} style={{textAlign:"left",border:chosen.includes(t.id)?"2px solid var(--accent, #6b7cff)":undefined}}><span className="feed-kicker">{t.recentPostCount} RECENT POSTS {chosen.includes(t.id)?"· SELECTED":""}</span><h2>{t.displayName}</h2><p>{t.description}</p><small>#{t.slug}</small></button>)}</div>}
 {!loading&&!topics.length&&<div className="messages-preview-note">Topics will appear here when community administrators publish the topic catalogue.</div>}
 </section></main>;
}