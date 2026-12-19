"use client";

import { useMemo, useState } from "react";

type Space = { id: number; name: string; slug: string; category: string; description: string; members: number; initials: string; featured?: boolean };
const initialSpaces: Space[] = [
 {id:1,name:"Makers & Builders",slug:"makers",category:"Technology",description:"Build in public, exchange practical knowledge, and turn ideas into useful projects.",members:1280,initials:"MB",featured:true},
 {id:2,name:"Creative Corner",slug:"creative",category:"Creative",description:"A welcoming studio for design, photography, writing, and creative experiments.",members:946,initials:"CC",featured:true},
 {id:3,name:"Learning Together",slug:"learning",category:"Education",description:"Study groups, learning resources, mentorship, and shared progress.",members:734,initials:"LT"},
 {id:4,name:"Small Business Circle",slug:"business",category:"Business",description:"Ideas and conversations for founders, makers, and growing businesses.",members:612,initials:"SB"},
 {id:5,name:"Digital Futures",slug:"digital",category:"Technology",description:"Explore software, data, responsible AI, and the future of digital work.",members:508,initials:"DF"},
 {id:6,name:"Neighbourhood Voices",slug:"voices",category:"Community",description:"Local knowledge, helpful conversations, and community-led initiatives.",members:389,initials:"NV"}
];
const categories = ["All","Technology","Creative","Education","Business","Community"];
export default function CommunitiesPage(){
 const [spaces,setSpaces]=useState(initialSpaces),[joined,setJoined]=useState<number[]>([1,3]),[filter,setFilter]=useState("All"),[query,setQuery]=useState(""),[showCreate,setShowCreate]=useState(false),[name,setName]=useState(""),[description,setDescription]=useState(""),[category,setCategory]=useState("Community"),[notice,setNotice]=useState("");
 const visible=useMemo(()=>spaces.filter(s=>(filter==="All"||s.category===filter)&&(s.name+" "+s.description+" "+s.category).toLowerCase().includes(query.toLowerCase())),[spaces,filter,query]);
 function createSpace(e:React.FormEvent<HTMLFormElement>){e.preventDefault();const clean=name.trim(),detail=description.trim();if(!clean||!detail)return;const item:Space={id:Date.now(),name:clean,slug:"new-space",category,description:detail,members:1,initials:clean.split(/\s+/).slice(0,2).map(x=>x[0]).join("").toUpperCase()};setSpaces(s=>[item,...s]);setJoined(s=>[...s,item.id]);setName("");setDescription("");setShowCreate(false);setNotice("Community created in this local preview only.");}
 function toggle(id:number){setJoined(s=>s.includes(id)?s.filter(x=>x!==id):[...s,id]);}
 return <main className="social-shell"><header className="social-topbar"><a className="brand" href="/community"><span className="brand-mark">b</span><span>Barkalmo <b>Connect</b></span></a><nav><a href="/community">Home</a><a href="/discover">Discover</a><a className="active" href="/communities">Communities</a><a href="/messages">Messages</a><a href="/notifications">Notifications</a></nav><a className="social-profile" href="/profile">YO</a></header>
 <section className="messages-page"><div className="messages-title"><div><span className="feed-kicker">FIND YOUR PEOPLE</span><h1>Communities</h1><p>Join spaces built around shared interests, ideas, and goals.</p></div><button className="community-create" onClick={()=>setShowCreate(v=>!v)} type="button">＋ Create a community</button></div>
 <div className="messages-preview-note"><b>Interactive community preview</b><span>Membership and community creation are local demonstrations. Roles, invitations, moderation, and posts are not yet connected to a server.</span></div>
 {notice&&<p className="feed-feedback" role="status">{notice}</p>}
 {showCreate&&<form className="community-create-form" onSubmit={createSpace}><h2>Create a community</h2><input required maxLength={60} placeholder="Community name" value={name} onChange={e=>setName(e.target.value)}/><select value={category} onChange={e=>setCategory(e.target.value)}>{categories.slice(1).map(c=><option key={c}>{c}</option>)}</select><textarea required maxLength={240} placeholder="What is this community about?" value={description} onChange={e=>setDescription(e.target.value)}/><div><button type="button" onClick={()=>setShowCreate(false)}>Cancel</button><button type="submit" disabled={!name.trim()||!description.trim()}>Create space</button></div></form>}
 <div className="community-tools"><input aria-label="Search communities" placeholder="Search communities..." value={query} onChange={e=>setQuery(e.target.value)}/><div className="feed-tabs">{categories.map(c=><button type="button" key={c} className={filter===c?"chosen":""} onClick={()=>setFilter(c)}>{c}</button>)}</div></div>
 <div className="community-grid">{visible.map(s=><article className="community-card" key={s.id}><div className="community-card-top"><span className="community-avatar">{s.initials}</span><span className="post-topic">{s.category}</span></div><h2>{s.name}</h2><p>{s.description}</p><div className="community-card-meta"><span>{s.members.toLocaleString()} members</span>{s.featured&&<span>Featured</span>}</div><button type="button" className={joined.includes(s.id)?"community-joined":"community-join"} onClick={()=>toggle(s.id)}>{joined.includes(s.id)?"✓ Joined":"Join community"}</button></article>)}</div>
 {!visible.length&&<div className="empty-feed">No communities match that search. Try another topic.</div>}
 </section></main>;
}
