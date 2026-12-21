"use client";
import {useCallback,useEffect,useState} from "react";
import Link from "next/link";
type Member={subject:string;handle:string;displayName:string;joinedAt:string};
type Group={id:string;slug:string;name:string;ownerSubject:string;ownerDisplayName:string;ownerHandle:string;memberCount:number;transferStatus:string|null;transferAfter:string|null;proposedOwnerSubject:string|null;proposedOwnerDisplayName:string;proposedOwnerHandle:string;appealReason:string;members:Member[]};
export default function SuperadminOwnershipPage(){
 const [groups,setGroups]=useState<Group[]>([]),[reasons,setReasons]=useState<Record<string,string>>({}),[successors,setSuccessors]=useState<Record<string,string>>({}),[loading,setLoading]=useState(true),[busy,setBusy]=useState(""),[notice,setNotice]=useState("");
 const load=useCallback(async()=>{setLoading(true);try{const r=await fetch("/api/v1/superadmin/ownership",{cache:"no-store"});const d=await r.json();if(!r.ok)throw new Error(d.error||"Ownership directory unavailable.");setGroups(d.groups||[]);}catch(e){setNotice(e instanceof Error?e.message:"Ownership directory unavailable.");}finally{setLoading(false);}},[]);
 useEffect(()=>{void load();},[load]);
 async function act(group:Group,action:"schedule"|"approve_appeal"|"cancel"){
  const reason=(reasons[group.id]||"").trim();if(reason.length<10){setNotice("A reason of at least 10 characters is required for every administrative decision.");return;}
  setBusy(group.id);setNotice("");
  try{
   const body:Record<string,unknown>={action,reason};
   if(action==="schedule"&&successors[group.id])body.alternativeOwnerSubject=successors[group.id];
   const r=await fetch("/api/v1/groups/"+group.id+"/ownership",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(body)});
   const d=await r.json();if(!r.ok)throw new Error(d.error||"Ownership action failed.");
   setNotice(action==="schedule"?"One-month succession scheduled and audit-recorded.":action==="approve_appeal"?"Appeal approved; succession is queued for immediate processing.":"Pending succession cancelled and audit-recorded.");
   setReasons(v=>({...v,[group.id]:""}));await load();
  }catch(e){setNotice(e instanceof Error?e.message:"Ownership action failed.");}finally{setBusy("");}
 }
 return <main className="social-shell"><header className="social-topbar"><Link className="brand" href="/community">Barkalmo <b>Connect</b></Link><nav><Link href="/superadmin/control-center">Control Centre</Link><Link href="/superadmin/accounts">Account profiles</Link><Link href="/superadmin/reports">Report review</Link><Link className="active" href="/superadmin/ownership">Ownership</Link><Link href="/settings">Settings</Link></nav></header>
 <section className="messages-page"><span className="feed-kicker">PLATFORM GOVERNANCE</span><h1>Superadmin · Community ownership</h1><p>Schedule group-owner succession, review owner appeals and cancel pending transfers. Every administrative decision requires a reason and is written to the ownership audit history.</p>
 <div className="messages-preview-note"><b>Succession policy</b><span>Scheduled transfers observe the one-month grace period. An approved active-member nominee takes priority; otherwise the earliest active non-owner member by join date is selected. Actual execution is performed by the database scheduler.</span></div>
 {notice&&<p className="feed-feedback" role="status">{notice}</p>}
 {loading?<p>Loading communities…</p>:groups.length===0?<p>No communities are available for ownership management.</p>:<div className="community-grid">{groups.map(group=><article className="community-card" key={group.id}>
  <div><b>{group.name}</b><small>/{group.slug} · {group.memberCount} active members</small></div>
  <p><b>Current owner:</b> {group.ownerDisplayName}{group.ownerHandle?" (@"+group.ownerHandle+")":""}</p>
  {group.transferStatus?<div className="security-note"><b>{group.transferStatus==="appeal_pending"?"Owner appeal pending":"Succession scheduled"}</b><br/>{group.transferAfter?"Due: "+new Date(group.transferAfter).toLocaleString():""}{group.proposedOwnerDisplayName?" · Nominee: "+group.proposedOwnerDisplayName:""}{group.appealReason?" · Reason: "+group.appealReason:""}</div>:<p>No pending ownership transfer.</p>}
  <label className="settings-field">Alternative successor (optional)
   <select value={successors[group.id]||""} onChange={e=>setSuccessors(v=>({...v,[group.id]:e.target.value}))}>
    <option value="">Automatic: earliest active member</option>
    {group.members.map(m=><option key={m.subject} value={m.subject}>{m.displayName}{m.handle?" (@"+m.handle+")":""}</option>)}
   </select>
  </label>
  <label className="settings-field">Administrative reason<textarea minLength={10} maxLength={2000} value={reasons[group.id]||""} onChange={e=>setReasons(v=>({...v,[group.id]:e.target.value}))} placeholder="Explain the succession or review decision."/></label>
  <div className="moderation-actions">
   <button type="button" disabled={busy===group.id||group.transferStatus==="appeal_pending"} onClick={()=>void act(group,"schedule")}>Schedule one-month transfer</button>
   {group.transferStatus==="appeal_pending"&&<button type="button" disabled={busy===group.id} onClick={()=>void act(group,"approve_appeal")}>Approve appeal</button>}
   {group.transferStatus&&<button type="button" disabled={busy===group.id} onClick={()=>void act(group,"cancel")}>Cancel transfer</button>}
  </div>
 </article>)}</div>}
 <p className="security-note">This console changes group ownership workflows only. It does not transfer page ownership, change Central Account credentials, or execute transfers itself.</p>
 </section></main>;
}