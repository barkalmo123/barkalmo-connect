"use client";
import {useCallback,useEffect,useState} from "react";

type Kind="page"|"group";
type Grant={id:string;central_subject:string;permissions:Record<string,boolean>;granted_at:string;expires_at:string|null};
type GovernanceData={resourceType:Kind;resourceId:string;isSoleOwner:boolean;settings:Record<string,unknown>;permissions:Record<string,boolean>;grants:Grant[]};
type PageSuccession={ownerSubject:string|null;eligibleMembers:{central_subject:string;role:string;granted_at:string}[];pendingTransfer:{id:string;proposed_owner_subject:string|null;transfer_after:string;request_state:string;reason:string}|null};
type PendingContent={id:string;authorSubject:string;kind:string;body:string;status:string;createdAt:string};
type Insights={resourceType:Kind;followers?:{total:number;last_30_days:number};contentByStatus?:{status:string;count:number}[];members?:{active:number;pending:number;suspended:number};group?:{createdAt:string;visibility:string;moderationState:string}};
const initialSettings={description:"",visibility:"public",joinApproval:false,postApproval:false,allowMemberInvites:true,allowExternalSharing:true,allowSearchIndexing:true,slowModeSeconds:0,contentRetentionDays:0,analyticsEnabled:true};

export default function ResourceGovernanceSettings({kind,id}:{kind:Kind;id:string}){
 const [data,setData]=useState<GovernanceData|null>(null);
 const [error,setError]=useState("");
 const [busy,setBusy]=useState(false);
 const [subject,setSubject]=useState("");
 const [reason,setReason]=useState("");
 const [permissions,setPermissions]=useState<Record<string,boolean>>({});
 const [settings,setSettings]=useState(initialSettings);
 const [succession,setSuccession]=useState<PageSuccession|null>(null);
 const [successor,setSuccessor]=useState("");
 const [successionReason,setSuccessionReason]=useState("");
 const [pending,setPending]=useState<PendingContent[]>([]);
 const [reviewReason,setReviewReason]=useState("");
 const [insights,setInsights]=useState<Insights|null>(null);
 const endpoint="/api/v1/resources/"+kind+"/"+id+"/governance";
 const capabilities=(kind==="page"?[["publish_content","Publish and schedule content"],["moderate_content","Review and moderate Page submissions"]]:[["manage_members","Approve join requests and manage members"]]).concat([["view_insights","View analytics and insights"],["manage_settings","Edit operating settings"]]);

 const load=useCallback(async()=>{
  try{
   const r=await fetch(endpoint,{cache:"no-store"}),d=await r.json();
   if(!r.ok)throw new Error(d.error||"Settings unavailable.");
   setData(d as GovernanceData);
   setSettings(v=>({...v,...d.settings}));
   if(kind==="page"){
    const sr=await fetch("/api/v1/pages/"+id+"/ownership",{cache:"no-store"});
    if(sr.ok)setSuccession(await sr.json() as PageSuccession);
   }
   if(d.isSoleOwner||d.permissions?.moderate_content){
    const mr=await fetch("/api/v1/resources/"+kind+"/"+id+"/moderation",{cache:"no-store"});
    if(mr.ok){const md=await mr.json();setPending(md.pending||[]);}
   }else setPending([]);
   if(d.isSoleOwner||d.permissions?.view_insights){
    const ir=await fetch("/api/v1/resources/"+kind+"/"+id+"/insights",{cache:"no-store"});
    if(ir.ok)setInsights(await ir.json() as Insights);
   }else setInsights(null);
  }catch(e){setError(e instanceof Error?e.message:"Settings unavailable.");}
 },[endpoint,kind,id]);
 useEffect(()=>{void load();},[load]);

 async function send(method:"PATCH"|"POST",body:unknown){
  setBusy(true);setError("");
  try{
   const r=await fetch(endpoint,{method,headers:{"Content-Type":"application/json"},body:JSON.stringify(body)}),d=await r.json();
   if(!r.ok)throw new Error(d.error||"Could not save changes.");
   await load();
  }catch(e){setError(e instanceof Error?e.message:"Could not save changes.");}
  finally{setBusy(false);}
 }
 async function successionAction(action:"appeal"|"schedule"|"approve_appeal"|"cancel"){
  setBusy(true);setError("");
  try{
   const r=await fetch("/api/v1/pages/"+id+"/ownership",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({action,successorSubject:successor||null,reason:successionReason})}),d=await r.json();
   if(!r.ok)throw new Error(d.error||"Could not update ownership succession.");
   setSuccessionReason("");await load();
  }catch(e){setError(e instanceof Error?e.message:"Could not update ownership succession.");}
  finally{setBusy(false);}
 }
 async function review(contentId:string,decision:"approve"|"reject"){
  setBusy(true);setError("");
  try{
   const r=await fetch("/api/v1/resources/"+kind+"/"+id+"/moderation",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({contentId,decision,reason:reviewReason})}),d=await r.json();
   if(!r.ok)throw new Error(d.error||"Content review failed.");
   setReviewReason("");await load();
  }catch(e){setError(e instanceof Error?e.message:"Content review failed.");}
  finally{setBusy(false);}
 }
 const field=(key:keyof typeof initialSettings,label:string)=><label className="governance-field">{label}<input value={String(settings[key])} onChange={e=>setSettings(v=>({...v,[key]:key==="slowModeSeconds"||key==="contentRetentionDays"?Number(e.target.value):e.target.value}))}/></label>;
 if(!data)return <section className="governance-panel"><p>{error||"Loading governance settings…"}</p></section>;

 return <section className="governance-panel">
  <header><div><span className="feed-kicker">OWNER CONTROL CENTRE</span><h1>{kind==="page"?"Page":"Group"} settings</h1><p>Advanced controls for identity, safety, publishing, membership, analytics and delegated access.</p></div><span className="governance-owner">Sole owner: {data.isSoleOwner?"You":"Owner-managed"}</span></header>
  {error&&<p role="alert" className="feed-feedback">{error}</p>}
  <div className="governance-section">
   <h2>Identity and discovery</h2>{field("description","Description")}
   <label className="governance-field">Visibility<select value={settings.visibility} onChange={e=>setSettings(v=>({...v,visibility:e.target.value}))}><option value="public">Public</option><option value="private">Private</option>{kind==="page"&&<option value="unlisted">Unlisted</option>}</select></label>
   <div className="governance-switches">
    {(["allowExternalSharing","allowSearchIndexing","allowMemberInvites"] as const).map(k=><label key={k}><input type="checkbox" checked={!!settings[k]} onChange={e=>setSettings(v=>({...v,[k]:e.target.checked}))}/>{{allowExternalSharing:"Allow external sharing",allowSearchIndexing:"Allow search engine discovery",allowMemberInvites:"Allow member invitations"}[k]}</label>)}
   </div>
  </div>
  <div className="governance-section">
   <h2>Membership and publishing</h2>
   <div className="governance-switches">
    <label><input type="checkbox" checked={settings.joinApproval} onChange={e=>setSettings(v=>({...v,joinApproval:e.target.checked}))}/>Require approval to join</label>
    {kind==="page"&&<label><input type="checkbox" checked={settings.postApproval} onChange={e=>setSettings(v=>({...v,postApproval:e.target.checked}))}/>Review Page submissions before publication</label>}
    <label><input type="checkbox" checked={settings.analyticsEnabled} onChange={e=>setSettings(v=>({...v,analyticsEnabled:e.target.checked}))}/>Enable audience insights</label>
   </div>
   {field("slowModeSeconds","Slow mode (seconds; 0 disables)")}
   {field("contentRetentionDays","Content retention (days; 0 means platform default)")}
  </div>
  <button disabled={busy||(!data.isSoleOwner&&!data.permissions?.manage_settings)} onClick={()=>void send("PATCH",{settings})}>Save settings</button>

  {insights&&<div className="governance-section">
   <h2>Live insights</h2>
   {kind==="page"&&<><p>Followers: <b>{insights.followers?.total??0}</b> · New in 30 days: <b>{insights.followers?.last_30_days??0}</b></p><p>Content: {(insights.contentByStatus||[]).map(x=>x.status+" "+x.count).join(" · ")||"No content yet"}</p></>}
   {kind==="group"&&<><p>Active members: <b>{insights.members?.active??0}</b> · Pending: <b>{insights.members?.pending??0}</b> · Suspended: <b>{insights.members?.suspended??0}</b></p><p>Visibility: {insights.group?.visibility} · Status: {insights.group?.moderationState}</p></>}
  </div>}

  {kind==="page"&&(data.isSoleOwner||data.permissions?.moderate_content)&&<div className="governance-section">
   <h2>Submission review</h2><p>Items remain unpublished until an authorized reviewer approves them.</p>
   {pending.length===0?<p>No Page submissions are awaiting review.</p>:pending.map(item=><article className="governance-grant" key={item.id}><b>{item.kind} · {item.authorSubject}</b><p>{item.body}</p><label>Review reason<input value={reviewReason} onChange={e=>setReviewReason(e.target.value)} placeholder="Reason (at least 10 characters)"/></label><button disabled={busy||reviewReason.trim().length<10} onClick={()=>void review(item.id,"approve")}>Approve</button><button disabled={busy||reviewReason.trim().length<10} onClick={()=>void review(item.id,"reject")}>Reject</button></article>)}
  </div>}

  {kind==="page"&&data.isSoleOwner&&succession&&<div className="governance-section">
   <h2>Page ownership succession</h2><p>Ownership remains with one account. A nominee must already have an active Page role. The default succession period is one month.</p>
   {succession.pendingTransfer&&<p>Pending: {succession.pendingTransfer.request_state} · successor: {succession.pendingTransfer.proposed_owner_subject||"earliest eligible active member"} · {new Date(succession.pendingTransfer.transfer_after).toLocaleString()}</p>}
   <label className="governance-field">Nominate an active Page administrator<select value={successor} onChange={e=>setSuccessor(e.target.value)}><option value="">Use earliest eligible active member</option>{succession.eligibleMembers.map(m=><option key={m.central_subject} value={m.central_subject}>{m.central_subject} · {m.role}</option>)}</select></label>
   <label className="governance-field">Reason<input value={successionReason} onChange={e=>setSuccessionReason(e.target.value)} placeholder="Explain the succession request (at least 10 characters)"/></label>
   <button disabled={busy||successionReason.trim().length<10} onClick={()=>void successionAction("appeal")}>Submit succession appeal</button>
  </div>}

  <div className="governance-section">
   <h2>Delegated administrators</h2><p>The owner remains the only account with ownership, transfer and administrator-granting authority. Delegates receive only selected capabilities.</p>
   {data.grants.map(g=><div className="governance-grant" key={g.id}><b>{g.central_subject}</b><span>{Object.keys(g.permissions||{}).filter(k=>g.permissions[k]).join(" · ")}</span><button disabled={!data.isSoleOwner||busy} onClick={()=>void send("POST",{action:"revoke",centralSubject:g.central_subject,reason:"Owner revoked delegated access after reviewing the access assignment."})}>Revoke</button></div>)}
   {data.isSoleOwner&&<div className="governance-grant-form">
    <label>Existing Barkalmo account subject<input value={subject} onChange={e=>setSubject(e.target.value)} placeholder="Account subject identifier"/></label>
    <div className="governance-switches">{capabilities.map(([key,label])=><label key={key}><input type="checkbox" checked={!!permissions[key]} onChange={e=>setPermissions(v=>({...v,[key]:e.target.checked}))}/>{label}</label>)}</div>
    <label>Reason for granting access<input value={reason} onChange={e=>setReason(e.target.value)} placeholder="Explain why this account needs access"/></label>
    <button disabled={busy||!subject.trim()||reason.trim().length<10||!Object.values(permissions).some(Boolean)} onClick={()=>void send("POST",{action:"grant",centralSubject:subject,permissions,reason})}>Grant selected permissions</button>
   </div>}
  </div>
 </section>;
}
