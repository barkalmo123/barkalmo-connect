"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { saveOfflineItem, syncOfflineItems } from "@/lib/offline/outbox";

type Account = { subject: string; displayName: string };

export default function CreatorStudioPage() {
  const [title, setTitle] = useState("");
  const [caption, setCaption] = useState("");
  const [kind, setKind] = useState("Short video");
  const [file, setFile] = useState<File | null>(null);
  const [notice, setNotice] = useState("");
  const [account, setAccount] = useState<Account | null>(null);
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [uploadedMediaId, setUploadedMediaId] = useState<string | null>(null);
  const [mediaStatus, setMediaStatus] = useState<string>("not-uploaded");
  const [transcodeStatus,setTranscodeStatus]=useState<string>("not-requested");
  const [transcodedUrl,setTranscodedUrl]=useState<string|null>(null);
  const [creatorName, setCreatorName] = useState("");
  const [creatorBio, setCreatorBio] = useState("");
  const [creatorStatus, setCreatorStatus] = useState("not_enabled");
  const [finance,setFinance]=useState<{balances:Array<{currency:string;available_minor:number|string}>}|null>(null);
  const [subscriptions,setSubscriptions]=useState<{activeCount:number;subscriptions:Array<{id:string;status:string;amountMinor:number;currency:string;billingInterval:string}>}|null>(null);
  const [payouts,setPayouts]=useState<Array<{id:string;amountMinor:number;currency:string;status:string}>>([]);
  const [payoutAmount,setPayoutAmount]=useState("100");
  const [payoutCurrency,setPayoutCurrency]=useState("KES");

  useEffect(() => {
    let active = true;
    let onlineHandler: (() => void) | undefined;
    fetch("/api/v1/me", { cache: "no-store" })
      .then(async response => response.ok ? response.json() : null)
      .then(async data => {
        if (!active || !data?.authenticated || !data.account?.subject) return;
        const current = data.account as Account;
        setAccount(current);
        if (navigator.onLine) await syncOfflineItems(current.subject);
        onlineHandler = () => { if (navigator.onLine) void syncOfflineItems(current.subject); };
        window.addEventListener("online", onlineHandler);
      })
      .catch(() => {});
    return () => { active = false; if (onlineHandler) window.removeEventListener("online", onlineHandler); };
  }, []);

  useEffect(() => {
    if (!account) return;
    let active = true;
    fetch("/api/v1/creators/me", { cache: "no-store" })
      .then(async response => response.ok ? response.json() : null)
      .then(data => {
        if (!active || !data?.creator) return;
        setCreatorName(data.creator.publicName || "");
        setCreatorBio(data.creator.biography || "");
        setCreatorStatus(data.creator.monetizationState || "not_enabled");
      }).catch(() => {});
    return () => { active = false; };
  }, [account]);

  useEffect(()=>{if(!account)return;let active=true;Promise.all([fetch("/api/v1/creators/me/ledger",{cache:"no-store"}),fetch("/api/v1/creators/me/subscriptions",{cache:"no-store"}),fetch("/api/v1/creators/me/payouts",{cache:"no-store"})]).then(async([ledgerResponse,subscriptionResponse,payoutResponse])=>{const [ledgerData,subscriptionData,payoutData]=await Promise.all([ledgerResponse.json(),subscriptionResponse.json(),payoutResponse.json()]);if(!active)return;if(ledgerResponse.ok)setFinance(ledgerData);if(subscriptionResponse.ok)setSubscriptions(subscriptionData);if(payoutResponse.ok)setPayouts(payoutData.payouts||[]);}).catch(()=>{});return()=>{active=false;};},[account]);
  async function requestCreatorPayout(){const amountMinor=Math.round(Number(payoutAmount)*100);if(!Number.isSafeInteger(amountMinor)||amountMinor<100){setNotice("Enter a valid payout amount.");return;}try{const r=await fetch("/api/v1/creators/me/payouts",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({amountMinor,currency:payoutCurrency})});const d=await r.json();if(!r.ok)throw new Error(d.error||"Payout request failed.");setPayouts(old=>[{id:d.payoutRequestId,amountMinor,currency:payoutCurrency,status:d.status},...old]);setNotice("Payout request submitted for central review.");}catch(e){setNotice(e instanceof Error?e.message:"Payout request failed.");}}
  async function saveCreatorProfile(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    try {
      const response = await fetch("/api/v1/creators/me", { method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ publicName: creatorName, biography: creatorBio }) });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Creator profile could not be saved.");
      setCreatorStatus(data.creator.monetizationState || "not_enabled");
      setNotice("Creator profile saved. Monetisation remains disabled pending separate verification.");
    } catch (error) { setNotice(error instanceof Error ? error.message : "Creator profile could not be saved."); }
  }

  async function uploadSelectedMedia() {
    if (!account || !file) { setNotice("Sign in and choose a media file first."); return; }
    setUploading(true);
    try {
      const init = await fetch("/api/v1/media/uploads", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ contentType: file.type, byteSize: file.size }) });
      const data = await init.json();
      if (!init.ok) throw new Error(data.error || "Secure upload could not be started.");
      const put = await fetch(data.uploadUrl, { method: "PUT", headers: data.uploadHeaders || { "Content-Type": file.type }, body: file });
      if (!put.ok) throw new Error("Storage rejected the upload. Check the bucket CORS configuration and try again.");
      setUploadedMediaId(data.media.id);
      setMediaStatus("pending");
      setNotice("Upload complete. The file is quarantined until the configured malware scanner verifies it.");
    } catch (error) { setNotice(error instanceof Error ? error.message : "Secure upload failed."); }
    finally { setUploading(false); }
  }

  async function checkMediaScan() {
    if (!uploadedMediaId) return;
    try {
      const response = await fetch("/api/v1/media/" + uploadedMediaId + "/status", { cache: "no-store" });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Scan status is unavailable.");
      setMediaStatus(data.media.status);
      setNotice(data.media.status === "clean" ? "Media verified. It is ready to attach to a post." : "Media scan status: " + data.media.status + ".");
    } catch (error) { setNotice(error instanceof Error ? error.message : "Could not check media status."); }
  }

  async function requestTranscode(){if(!uploadedMediaId){setNotice("Upload a video first.");return;}try{const r=await fetch("/api/v1/media/"+uploadedMediaId+"/transcode",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({profile:"adaptive-hls"})});const d=await r.json();if(!r.ok)throw new Error(d.error||"Transcoding could not be queued.");setTranscodeStatus(d.job.status);setNotice(d.notice||"Transcoding queued.");}catch(e){setNotice(e instanceof Error?e.message:"Transcoding request failed.");}}
  async function checkTranscode(){if(!uploadedMediaId)return;try{const r=await fetch("/api/v1/media/"+uploadedMediaId+"/transcode",{cache:"no-store"});const d=await r.json();if(!r.ok)throw new Error(d.error||"Transcoding status unavailable.");setTranscodeStatus(d.job?.status||"not-requested");setTranscodedUrl(d.job?.outputUrl||null);setNotice(d.job?.status==="ready"?"Transcoded output is ready and scanner-cleared.":d.job?.status==="failed"?(d.job.lastError||"Transcoding failed."):"Transcoding status: "+(d.job?.status||"not requested"));}catch(e){setNotice(e instanceof Error?e.message:"Transcoding status unavailable.");}}
  async function publishCreation() {
    if (!account) { setNotice("Sign in with Barkalmo Account to publish."); return; }
    if (!caption.trim() && !uploadedMediaId) { setNotice("Add a caption or upload media before publishing."); return; }
    if (file && !uploadedMediaId) { setNotice("Upload the selected media securely before publishing."); return; }
    if (uploadedMediaId && mediaStatus !== "clean") { setNotice("Publishing is locked until the malware scan marks this media clean."); return; }
    setSaving(true);
    try {
      const response = await fetch("/api/v1/feed", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ body: caption.trim() || title.trim(), visibility: "public", mediaIds: uploadedMediaId ? [uploadedMediaId] : [] }) });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Post could not be published.");
      setNotice("Published to Connect for moderation review. It will appear publicly after approval.");
      setTitle(""); setCaption(""); setFile(null); setUploadedMediaId(null); setMediaStatus("not-uploaded");
    } catch (error) { setNotice(error instanceof Error ? error.message : "Publishing failed."); }
    finally { setSaving(false); }
  }

  async function prepareDraft() {
    if (!account) {
      setNotice("Sign in with Barkalmo Account to save this creation to your private device workspace.");
      return;
    }
    if (!title.trim() && !caption.trim() && !file) return;
    setSaving(true);
    try {
      const mappedKind = kind === "Short video" ? "reel" : kind === "Photo story" ? "story" : "post";
      await saveOfflineItem({
        accountSubject: account.subject,
        kind: mappedKind,
        payload: { title: title.trim(), body: caption.trim(), format: kind, source: "creator-studio" },
        media: file ? [{
          id: crypto.randomUUID(),
          name: file.name,
          type: file.type || "application/octet-stream",
          size: file.size,
          blob: file
        }] : []
      });
      setNotice(file
        ? "Saved on this device. The media stays local until secure upload and scanning are enabled."
        : "Saved on this device. It will synchronize when you are online and signed in.");
    } catch (error) {
      setNotice(error instanceof Error ? error.message : "Could not save this creation.");
    } finally {
      setSaving(false);
    }
  }

  return <main className="social-shell">
    <header className="social-topbar">
      <Link className="brand" href="/community"><span className="brand-mark">b</span><span>Barkalmo <b>Connect</b></span></Link>
      <nav><Link href="/community">Home</Link><Link href="/ecosystem">Barkalmo Ecosystem</Link><Link href="/connections">Social connections</Link><Link href="/messages">Messages</Link><Link className="active" href="/creator-studio">Creator Studio</Link></nav>
      <Link className="social-profile" href="/profile">{account?.displayName?.slice(0,2).toUpperCase() || "YO"}</Link>
    </header>
    <section className="messages-page">
      <div className="messages-title"><div><span className="feed-kicker">MAKE · SHARE · GROW</span><h1>Creator Studio</h1><p>Create posts, stories and reels, even when you are offline.</p></div><span className="preview-chip">DEVICE WORKSPACE</span></div>
      <div className="messages-preview-note"><b>Offline-first creator workspace</b><span>Draft text and selected media are stored in this device IndexedDB. Text-only drafts can sync when online. Media stays local until secure upload, scanning and storage are enabled.</span></div>
      <form className="creator-editor" onSubmit={saveCreatorProfile}>
        <span className="rail-eyebrow">CREATOR IDENTITY</span><h2>Your creator profile</h2>
        <label>Public creator name<input required maxLength={100} value={creatorName} onChange={event => setCreatorName(event.target.value)} placeholder="How your audience knows you"/></label>
        <label>Biography<textarea maxLength={2000} value={creatorBio} onChange={event => setCreatorBio(event.target.value)} placeholder="Tell people what you create"/></label>
        <p>Monetisation status: <b>{creatorStatus.replace("_"," ")}</b>. Earnings and payouts stay disabled until verification and payment compliance are completed.</p>
        <button className="primary-btn" type="submit" disabled={!account}>Save creator profile</button>
      </form>
      <section className="creator-editor"><span className="rail-eyebrow">CREATOR MEMBERSHIPS & SETTLEMENT</span><h2>Subscriptions and earnings</h2><p>Active paid subscribers: <b>{subscriptions?.activeCount??0}</b></p><p>Creator monetisation: <b>{creatorStatus.replace("_"," ")}</b></p><div className="settings-grid">{(finance?.balances||[]).map(balance=><div className="account-detail" key={balance.currency}><span>Available settled balance · {balance.currency}</span><b>{(Number(balance.available_minor)/100).toFixed(2)}</b></div>)}</div><label>Payout amount<input type="number" min="1" step="0.01" value={payoutAmount} onChange={e=>setPayoutAmount(e.target.value)}/></label><label>Payout currency<select value={payoutCurrency} onChange={e=>setPayoutCurrency(e.target.value)}><option value="KES">KES</option><option value="USD">USD</option><option value="GBP">GBP</option><option value="EUR">EUR</option></select></label><button type="button" className="primary-btn" onClick={()=>void requestCreatorPayout()} disabled={!account||creatorStatus!=="enabled"}>Request creator payout</button><p className="security-note">Checkout, recurring billing, payment settlement, refunds and payouts are routed through Central Barkalmo Payments. Payout requests reserve the available settled balance and remain subject to compliance review.</p>{subscriptions?.subscriptions?.length?<div>{subscriptions.subscriptions.slice(0,10).map(s=><div className="account-detail" key={s.id}><span>{s.currency} {(s.amountMinor/100).toFixed(2)} · {s.billingInterval}</span><b>{s.status}</b></div>)}</div>:<p>No creator subscriptions recorded yet.</p>}<h3>Payout history</h3>{payouts.length?payouts.slice(0,10).map(p=><div className="account-detail" key={p.id}><span>{p.currency} {(p.amountMinor/100).toFixed(2)}</span><b>{p.status}</b></div>):<p>No payout requests yet.</p>}</section>
      <div className="creator-workspace">
        <section className="creator-editor">
          <span className="rail-eyebrow">NEW CREATION</span><h2>Shape your next story.</h2>
          <label>Content format<select value={kind} onChange={e=>setKind(e.target.value)}><option>Short video</option><option>Photo story</option><option>Text post</option><option>Long-form article</option></select></label>
          <label>Title<input value={title} onChange={e=>setTitle(e.target.value)} maxLength={90} placeholder="Give your creation a title"/></label>
          <label>Caption<textarea value={caption} onChange={e=>setCaption(e.target.value)} maxLength={1000} placeholder="Tell people what this is about..."/></label>
          <label className="creator-file">Choose a media file<input type="file" accept="image/*,video/*" onChange={e=>setFile(e.target.files?.[0] || null)}/><small>{file?.name || "Images, videos and audio · secure upload available when configured"}</small></label>
          <button type="button" onClick={()=>void prepareDraft()} disabled={saving || (!title.trim()&&!caption.trim()&&!file)}>{saving ? "Saving…" : "Save draft on this device"}</button>\n          <button type="button" onClick={()=>void uploadSelectedMedia()} disabled={uploading || !file || !account}>{uploading ? "Uploading securely…" : "Upload media securely"}</button>\n          {uploadedMediaId && <button type="button" onClick={()=>void checkMediaScan()}>Check media scan ({mediaStatus})</button>}{uploadedMediaId&&mediaStatus==="clean"&&file?.type.startsWith("video/")&&<><button type="button" onClick={()=>void requestTranscode()}>Transcode video</button><button type="button" onClick={()=>void checkTranscode()}>Check transcoding ({transcodeStatus})</button>{transcodedUrl&&<a href={transcodedUrl} target="_blank" rel="noreferrer">Open transcoded preview ↗</a>}</>}\n          <button type="button" onClick={()=>void publishCreation()} disabled={saving || (!caption.trim()&&!uploadedMediaId)}>{saving ? "Publishing…" : "Publish to Connect"}</button>
          {!account && <p className="muted">Sign in to save drafts to your private device workspace.</p>}
          {notice&&<p className="feed-feedback" role="status">{notice}</p>}
        </section>
        <aside className="creator-preview">
          <span className="rail-eyebrow">PREVIEW CARD</span><div className="creator-art"><span>✧</span><small>{kind.toUpperCase()}</small></div>
          <h3>{title||"Your creation title"}</h3><p>{caption||"Your caption will appear here as you shape your next post."}</p><small>{file?.name||"No media selected"}</small>
        </aside>
      </div>
      <div className="creator-checklist"><b>Publishing pipeline</b><span>Text drafts synchronize to Connect. Media uploads now use short-lived signed URLs and remain quarantined until the signed scanner callback confirms a clean file. Transcoding, thumbnails and provider-specific scanner activation still require infrastructure setup.</span></div>
    </section>
  </main>;
}
