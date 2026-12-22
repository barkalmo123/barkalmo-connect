"use client";
import {useEffect,useState} from "react";
import Link from "next/link";
type Business={id:string;slug:string;businessName:string;category:string;description:string;verificationState:string;ownerHandle:string;catalogueCount:number};
export default function BusinessesPage(){
 const [items,setItems]=useState<Business[]>([]),[q,setQ]=useState(""),[show,setShow]=useState(false),[slug,setSlug]=useState(""),[name,setName]=useState(""),[category,setCategory]=useState(""),[description,setDescription]=useState(""),[notice,setNotice]=useState(""),[loading,setLoading]=useState(true);
 async function load(term=q){setLoading(true);try{const r=await fetch("/api/v1/businesses?q="+encodeURIComponent(term),{cache:"no-store"});const d=await r.json();if(!r.ok)throw new Error(d.error||"Business directory unavailable.");setItems(d.businesses||[]);}catch(e){setNotice(e instanceof Error?e.message:"Business directory unavailable.");}finally{setLoading(false);}}
 useEffect(()=>{void load("");},[]);
 async function create(e:React.FormEvent<HTMLFormElement>){e.preventDefault();try{const r=await fetch("/api/v1/businesses",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({slug,businessName:name,category,description})});const d=await r.json();if(!r.ok)throw new Error(d.error||"Business profile could not be created.");setNotice(d.notice||"Business profile submitted.");setShow(false);setSlug("");setName("");setCategory("");setDescription("");await load("");}catch(e){setNotice(e instanceof Error?e.message:"Business profile could not be created.");}}
 return <main className="social-shell">
  <header className="social-topbar"><Link className="brand" href="/community"><span className="brand-mark">b</span><span>Barkalmo <b>Connect</b></span></Link><nav><Link href="/community">Home</Link><Link href="/discover">Discover</Link><Link className="active" href="/businesses">Businesses</Link><Link href="/calendar">Events</Link><Link href="/creator-studio">Creator Studio</Link><Link href="/settings">Settings</Link></nav><Link className="social-profile" href="/profile">ME</Link></header>
  <section className="messages-page">
   <div className="messages-title"><div><span className="feed-kicker">BUSINESS · PROFESSIONAL · COMMUNITY</span><h1>Business network</h1><p>Discover businesses and establish your verified business identity on Connect.</p></div><button className="primary-btn" onClick={()=>setShow(v=>!v)}>{show?"Close":"Register business"}</button></div>
   {notice&&<div className="messages-preview-note" role="status">{notice}</div>}
   <div className="settings-grid"><input value={q} onChange={e=>setQ(e.target.value)} placeholder="Search businesses"/><button className="text-btn" onClick={()=>void load(q)}>Search</button></div>
   {show&&<form className="creator-editor" onSubmit={create}>
    <h2>Register a business profile</h2>
    <label>Business name<input required minLength={2} maxLength={140} value={name} onChange={e=>setName(e.target.value)}/></label>
    <label>Public address / slug<input required pattern="[a-z0-9-]+" minLength={3} maxLength={80} value={slug} onChange={e=>setSlug(e.target.value.toLowerCase())} placeholder="your-business"/></label>
    <label>Category<input required minLength={2} maxLength={80} value={category} onChange={e=>setCategory(e.target.value)}/></label>
    <label>Description<textarea maxLength={4000} value={description} onChange={e=>setDescription(e.target.value)}/></label>
    <button className="primary-btn" type="submit">Create business profile</button>
    <p>New business profiles remain pending verification until reviewed.</p>
   </form>}
   {loading?<p>Loading businesses…</p>:items.length===0?<div className="messages-preview-note">No verified businesses found yet. You can register a business profile.</div>:<div className="community-grid">{items.map(b=><article className="community-card" key={b.id}>
    <span className="feed-kicker">{b.category.toUpperCase()} · {b.verificationState.toUpperCase()}</span>
    <h2>{b.businessName}</h2><p>{b.description}</p><p>@{b.ownerHandle} · {b.catalogueCount} catalogue items</p>
    <small>/{b.slug}</small>
   </article>)}</div>}
  </section>
 </main>;
}
