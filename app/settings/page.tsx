"use client";

import Link from "next/link";
import {useEffect,useState} from "react";
import ConnectBrand from "@/components/connect-brand";
import ThemeCustomizer from "@/components/theme-customizer";

type Settings={discoverable:boolean;allow_mentions:"everyone"|"following"|"none";allow_message_requests:boolean;show_activity_status:boolean;presence_visibility:"everyone"|"following"|"nobody";anonymous_mode:boolean;anonymous_display_name:string};
type NotificationFrequency="immediate"|"daily_digest"|"off";
type ExportRequest={id:string;format:string;status:string;requestedAt:string;completedAt:string|null;expiresAt:string|null};
type Device={id:string;platform:string;deviceLabel:string;status:string;lastSeenAt:string|null};
const notificationCategories=[{key:"social",label:"Social activity"},{key:"messages",label:"Messages"},{key:"communities",label:"Communities"},{key:"security",label:"Security updates"}] as const;
const notificationChannels=[{key:"in_app",label:"In-app"},{key:"email",label:"Email"},{key:"push",label:"Push"}] as const;
const defaultNotificationPrefs:Record<string,NotificationFrequency>=Object.fromEntries(notificationCategories.flatMap(c=>notificationChannels.map(ch=>[ch.key+":"+c.key,ch.key==="in_app"?"immediate":"off"]))) as Record<string,NotificationFrequency>;
const defaults:Settings={discoverable:true,allow_mentions:"everyone",allow_message_requests:true,show_activity_status:true,presence_visibility:"everyone",anonymous_mode:false,anonymous_display_name:"Anonymous member"};

export default function SettingsPage(){
 const [settings,setSettings]=useState<Settings>(defaults),[loading,setLoading]=useState(true),[saving,setSaving]=useState(false),[notice,setNotice]=useState("");
 const [centralAccount,setCentralAccount]=useState("checking");
 const [exportRequests,setExportRequests]=useState<ExportRequest[]>([]),[devices,setDevices]=useState<Device[]>([]),[dataNotice,setDataNotice]=useState(""),[exportFormat,setExportFormat]=useState("json"),[dataLoading,setDataLoading]=useState(true),[registeringDevice,setRegisteringDevice]=useState(false);
 const [notificationPrefs,setNotificationPrefs]=useState<Record<string,NotificationFrequency>>(defaultNotificationPrefs),[notificationsLoading,setNotificationsLoading]=useState(true),[savingNotifications,setSavingNotifications]=useState(false),[notificationNotice,setNotificationNotice]=useState("");
 useEffect(()=>{
  let live=true;
  fetch("/api/v1/me/settings",{cache:"no-store"}).then(r=>r.json().then(d=>({r,d}))).then(({r,d})=>{if(!live)return;if(!r.ok)throw new Error(d.error||"Could not load your settings.");if(d.settings)setSettings({...defaults,...d.settings});}).catch(e=>{if(live)setNotice(e instanceof Error?e.message:"Settings unavailable.");}).finally(()=>{if(live)setLoading(false);});
  fetch("/api/health",{cache:"no-store"}).then(r=>r.json()).then(d=>{if(live)setCentralAccount(d?.integrations?.centralAccount==="configured"?"configured":"not-configured");}).catch(()=>{if(live)setCentralAccount("unknown");});
  fetch("/api/v1/me/notification-preferences",{cache:"no-store"}).then(r=>r.json().then(d=>({r,d}))).then(({r,d})=>{if(!r.ok)throw new Error(d.error||"Notification preferences unavailable.");if(live){const next={...defaultNotificationPrefs};for(const p of d.preferences||[])next[p.channel+":"+p.category]=p.frequency;setNotificationPrefs(next);}}).catch(e=>{if(live)setNotificationNotice(e instanceof Error?e.message:"Notification preferences unavailable.");}).finally(()=>{if(live)setNotificationsLoading(false);});
  return()=>{live=false;};
 },[]);
 useEffect(()=>{
  let live=true;
  Promise.all([
   fetch("/api/v1/me/data-exports",{cache:"no-store"}).then(async r=>({r,d:await r.json()})),
   fetch("/api/v1/me/devices",{cache:"no-store"}).then(async r=>({r,d:await r.json()}))
  ]).then(([exportsResult,devicesResult])=>{
   if(!live)return;
   if(exportsResult.r.ok)setExportRequests(exportsResult.d.requests||[]);
   else setDataNotice(exportsResult.d.error||"Data export status unavailable.");
   if(devicesResult.r.ok)setDevices(devicesResult.d.devices||[]);
   else setDataNotice(devicesResult.d.error||"Device registrations unavailable.");
  }).catch(()=>{if(live)setDataNotice("Data controls are unavailable.");}).finally(()=>{if(live)setDataLoading(false);});
  return()=>{live=false;};
 },[]);
 async function requestExport(){
  setDataNotice("");
  try{const r=await fetch("/api/v1/me/data-exports",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({format:exportFormat})});const d=await r.json();if(!r.ok)throw new Error(d.error||"Export request failed.");setDataNotice(d.notice||"Export request queued.");setExportRequests(old=>[d.request,...old]);}
  catch(e){setDataNotice(e instanceof Error?e.message:"Export request failed.");}
 }
 async function registerCurrentDevice(){
  setRegisteringDevice(true);setDataNotice("");
  try{
   const ua=navigator.userAgent;
   const platform=/android/i.test(ua)?"android":/iphone|ipad|ipod/i.test(ua)?"ios":/windows/i.test(ua)?"windows":/macintosh|mac os/i.test(ua)?"macos":/linux/i.test(ua)?"linux":"web";
   const label=platform==="android"?"Android device":platform==="ios"?"Apple mobile device":platform==="windows"?"Windows device":platform==="macos"?"Mac device":platform==="linux"?"Linux device":"Web browser";
   const r=await fetch("/api/v1/me/devices",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({platform,deviceLabel:label})});
   const d=await r.json();if(!r.ok)throw new Error(d.error||"Device registration failed.");
   setDevices(old=>[d.device,...old.filter(x=>x.id!==d.device.id)]);setDataNotice(d.notice||"This device is registered.");
   const configResponse=await fetch("/api/v1/me/devices/push-config",{cache:"no-store"}),config=await configResponse.json();
   if(config.enabled&&"serviceWorker"in navigator&&"PushManager"in window&&"Notification"in window){
    const permission=Notification.permission==="default"?await Notification.requestPermission():Notification.permission;
    if(permission==="granted"){
     const reg=await navigator.serviceWorker.ready,publicKey=String(config.publicKey),applicationServerKey=Uint8Array.from(atob(publicKey.replace(/-/g,"+").replace(/_/g,"/")),ch=>ch.charCodeAt(0));
     const subscription=await reg.pushManager.subscribe({userVisibleOnly:true,applicationServerKey});
     const saved=await fetch("/api/v1/me/devices",{method:"PUT",headers:{"Content-Type":"application/json"},body:JSON.stringify({id:d.device.id,subscription:subscription.toJSON()})});
     const pushResult=await saved.json();if(!saved.ok)throw new Error(pushResult.error||"Push subscription could not be saved.");
     setDataNotice("Device registered and push notifications enabled.");
    }else setDataNotice("Device registered. Push permission was not granted.");
   }else setDataNotice("Device registered. Push delivery is awaiting VAPID and gateway configuration.");
  }catch(e){setDataNotice(e instanceof Error?e.message:"Device registration failed.");}
  finally{setRegisteringDevice(false);}
 }
 async function revokeDevice(id:string){
  try{const r=await fetch("/api/v1/me/devices?id="+encodeURIComponent(id),{method:"DELETE"});const d=r.status===204?{}:await r.json();if(!r.ok)throw new Error(d.error||"Device could not be revoked.");setDevices(old=>old.map(x=>x.id===id?{...x,status:"revoked"}:x));setDataNotice("Device registration revoked.");}
  catch(e){setDataNotice(e instanceof Error?e.message:"Device could not be revoked.");}
 }
 function change<K extends keyof Settings>(key:K,value:Settings[K]){setSettings(s=>({...s,[key]:value}));}
 async function save(){
  setSaving(true);setNotice("");
  try{
   const r=await fetch("/api/v1/me/settings",{method:"PATCH",headers:{"Content-Type":"application/json"},body:JSON.stringify({discoverable:settings.discoverable,allowMentions:settings.allow_mentions,allowMessageRequests:settings.allow_message_requests,showActivityStatus:settings.show_activity_status,presenceVisibility:settings.presence_visibility,anonymousMode:settings.anonymous_mode,anonymousDisplayName:settings.anonymous_display_name})});
   const d=await r.json();if(!r.ok)throw new Error(d.error||"Could not save settings.");
   setSettings({...defaults,...d.settings});setNotice("Your settings have been saved.");
  }catch(e){setNotice(e instanceof Error?e.message:"Save failed.");}finally{setSaving(false);}
 }
 function setNotificationFrequency(channel:string,category:string,value:NotificationFrequency){setNotificationPrefs(v=>({...v,[channel+":"+category]:value}));}
 async function saveNotificationPreferences(){
  setSavingNotifications(true);setNotificationNotice("");
  try{
   const preferences=notificationCategories.flatMap(category=>notificationChannels.map(channel=>({channel:channel.key,category:category.key,frequency:notificationPrefs[channel.key+":"+category.key]})));
   const r=await fetch("/api/v1/me/notification-preferences",{method:"PATCH",headers:{"Content-Type":"application/json"},body:JSON.stringify({preferences})});
   const d=await r.json();if(!r.ok)throw new Error(d.error||"Notification preferences could not be saved.");
   const next={...defaultNotificationPrefs};for(const p of d.preferences||[])next[p.channel+":"+p.category]=p.frequency;setNotificationPrefs(next);setNotificationNotice("Notification preferences saved to your Connect account.");
  }catch(e){setNotificationNotice(e instanceof Error?e.message:"Notification preferences could not be saved.");}finally{setSavingNotifications(false);}
 }
 const toggle=(label:string,description:string,value:boolean,onChange:(v:boolean)=>void)=><label className="settings-toggle"><span><b>{label}</b><small>{description}</small></span><input type="checkbox" checked={value} onChange={e=>onChange(e.target.checked)}/></label>;
 return <main className="social-shell">
  <header className="social-topbar"><ConnectBrand/><nav><Link href="/community">Home</Link><Link href="/messages">Messages</Link><Link href="/agents">My AI agents</Link><Link className="active" href="/settings">Settings</Link></nav></header>
  <section className="messages-page settings-hub">
   <div className="messages-title"><div><span className="feed-kicker">BARKALMO CONNECT · PREFERENCES & CONTROLS</span><h1>Settings</h1><p>One place to manage your appearance, privacy, security information, notifications and account preferences.</p></div></div>
   <div className="settings-workspace">
    <nav className="settings-nav" aria-label="Settings sections">
     <a href="#appearance">Appearance</a><a href="#privacy">Privacy & identity</a><a href="#security">Security & sign-in</a><a href="#notifications">Notifications</a><a href="#account">Account</a><a href="#data">Data & devices</a><a href="#accessibility">Accessibility</a>
    </nav>
    <div className="settings-content">
     <section id="appearance" className="settings-card"><span className="rail-eyebrow">APPEARANCE</span><h2>Make Connect yours</h2><p>Choose the theme palette used across your Connect workspace. Appearance is part of Settings and is not a separate navigation destination.</p><ThemeCustomizer/></section>
     <section id="privacy" className="settings-card" style={{marginTop:15}}><span className="rail-eyebrow">PRIVACY & IDENTITY</span><h2>Control your visibility</h2><p>Choose how people discover, mention and contact you. These controls are saved to your Connect account.</p>
      {toggle("Allow profile discovery","Let your profile appear in Connect search and discovery.",settings.discoverable,v=>change("discoverable",v))}
      <label className="settings-field">Who can mention me<select value={settings.allow_mentions} onChange={e=>change("allow_mentions",e.target.value as Settings["allow_mentions"])}><option value="everyone">Everyone</option><option value="following">People I follow</option><option value="none">Nobody</option></select></label>
      {toggle("Allow message requests","Allow other users to request a conversation.",settings.allow_message_requests,v=>change("allow_message_requests",v))}
      <div className="security-note">Anonymous mode changes your public display identity where supported. It does not make direct messages anonymous to recipients or hide your identity from authorized safety staff.</div>
      {toggle("Appear anonymously","Replace your public author name with your anonymous display name where supported.",settings.anonymous_mode,v=>change("anonymous_mode",v))}
      <label className="settings-field">Anonymous display name<input value={settings.anonymous_display_name} onChange={e=>change("anonymous_display_name",e.target.value)} minLength={3} maxLength={40}/></label>
      {toggle("Show my online/activity status","Turn this off to hide your presence from everyone.",settings.show_activity_status,v=>change("show_activity_status",v))}
      <label className="settings-field">Who can see when you are online<select value={settings.presence_visibility} onChange={e=>change("presence_visibility",e.target.value as Settings["presence_visibility"])}><option value="everyone">Everyone who can view my profile</option><option value="following">People I follow</option><option value="nobody">Nobody</option></select></label>
     </section>
     <section id="security" className="settings-card" style={{marginTop:15}}><span className="rail-eyebrow">SECURITY & SIGN-IN</span><h2>Protect your account</h2><p>Connect uses a server-validated account session. Password changes, multi-factor authentication, verified email, recovery and session revocation belong to Barkalmo Central Account, not a separate Connect password store.</p>
      <div className="account-detail"><span>Central Account connection</span><b>{centralAccount==="checking"?"Checking…":centralAccount==="configured"?"Connected":centralAccount==="not-configured"?"Not configured":"Status unavailable"}</b></div>
      {centralAccount==="not-configured"&&<div className="security-note">Central Account security controls are not yet connected to this deployment. Do not treat password, MFA or session-management actions as available in Connect until the account integration is completed and verified.</div>}
      {centralAccount==="configured"&&<div className="security-note">The account integration is configured. Password, MFA and recovery operations still require the Central Account security-management endpoints and their authorization checks.</div>}
      <ul className="trust-list"><li>Connect profile and moderation permissions are checked server-side.</li><li>Private agent knowledge is owner-only by default and encrypted before storage.</li><li>Report review and privileged profile corrections have separate audit records.</li></ul>
     </section>
     <section id="notifications" className="settings-card" style={{marginTop:15}}><span className="rail-eyebrow">NOTIFICATIONS</span><h2>Choose what reaches you</h2><p>Set delivery frequency for each notification category and channel. In-app notifications are available now. Email and push preferences are saved, but delivery still depends on the production workers being activated.</p><div className="notification-preference-grid"><div className="notification-preference-head"><b>Category</b>{notificationChannels.map(ch=><b key={ch.key}>{ch.label}</b>)}</div>{notificationCategories.map(category=><div className="notification-preference-row" key={category.key}><b>{category.label}</b>{notificationChannels.map(channel=><label key={channel.key}><span className="sr-only">{category.label} via {channel.label}</span><select aria-label={category.label+" via "+channel.label} value={notificationPrefs[channel.key+":"+category.key]} onChange={e=>setNotificationFrequency(channel.key,category.key,e.target.value as NotificationFrequency)}><option value="immediate">Immediate</option><option value="daily_digest">Daily digest</option>{channel.key!=="in_app"&&<option value="off">Off</option>}</select></label>)}</div>)}</div><div className="settings-save-row"><span>{notificationsLoading?"Loading notification preferences…":"Notification preferences are saved separately from privacy settings."}</span><button type="button" disabled={notificationsLoading||savingNotifications} onClick={()=>void saveNotificationPreferences()}>{savingNotifications?"Saving…":"Save notification preferences"}</button></div>{notificationNotice&&<p className="feed-feedback" role="status">{notificationNotice}</p>}<Link className="trust-primary-link" href="/notifications">Open notification inbox ↗</Link></section>
     <section id="account" className="settings-card" style={{marginTop:15}}><span className="rail-eyebrow">ACCOUNT</span><h2>Your Connect identity</h2><p>Update your display name, profile biography, profile visibility and verified profile image from your account profile.</p><Link className="trust-primary-link" href="/profile">Manage my profile ↗</Link><p>Manage your personal Barkalmo AI agents and the knowledge you choose to share.</p><Link className="trust-primary-link" href="/agents">Manage my AI agents ↗</Link><Link className="trust-primary-link" href="/subscriptions">Manage creator subscriptions ↗</Link><Link className="trust-primary-link" href="/creators">Discover creators ↗</Link><p>Connect external social accounts through official OAuth consent screens.</p><div className="settings-grid"><button type="button" className="trust-primary-link" onClick={()=>window.location.assign("/api/v1/integrations/oauth/google/start")}>Connect Google ↗</button><button type="button" className="trust-primary-link" onClick={()=>window.location.assign("/api/v1/integrations/oauth/meta/start")}>Connect Facebook / Instagram ↗</button><button type="button" className="trust-primary-link" onClick={()=>window.location.assign("/api/v1/integrations/oauth/tiktok/start")}>Connect TikTok ↗</button><button type="button" className="trust-primary-link" onClick={()=>window.location.assign("/api/v1/integrations/oauth/x/start")}>Connect X ↗</button></div></section>
     <section id="data" className="settings-card" style={{marginTop:15}}><span className="rail-eyebrow">DATA OWNERSHIP</span><h2>Your data and devices</h2><p>Request a portable copy of your Connect data and review devices registered to your account. Exports are generated by the protected worker and downloads are private, account-bound and expire after 24 hours.</p>
      <div className="settings-grid"><label className="settings-field">Export format<select value={exportFormat} onChange={e=>setExportFormat(e.target.value)}><option value="json">JSON</option><option value="csv">CSV</option></select></label><button type="button" className="primary-btn" onClick={()=>void requestExport()}>Request my data export</button></div>
      {dataNotice&&<p className="feed-feedback" role="status">{dataNotice}</p>}
      <h3>Export requests</h3>{dataLoading?<p>Loading data controls…</p>:exportRequests.length?exportRequests.map(item=><div className="account-detail" key={item.id}><span>{item.format.toUpperCase()} · {new Date(item.requestedAt).toLocaleString()}</span><b>{item.status==="ready"?<a href={"/api/v1/me/data-exports/"+item.id+"/download"}>Download</a>:item.status.replace("_"," ")}</b></div>):<p>No export requests yet.</p>}
      <h3>Registered devices</h3><button type="button" className="primary-btn" disabled={registeringDevice} onClick={()=>void registerCurrentDevice()}>{registeringDevice?"Registering…":"Register this device"}</button>{devices.length?devices.map(device=><div className="account-detail" key={device.id}><span>{device.deviceLabel||device.platform} · {device.platform.toUpperCase()}<small>{device.lastSeenAt?new Date(device.lastSeenAt).toLocaleString():"No recent activity"}</small></span><b>{device.status==="active"? <button type="button" onClick={()=>void revokeDevice(device.id)}>Revoke</button>:"Revoked"}</b></div>):<p>No device registrations found.</p>}
      <div className="security-note">Device registration alone does not activate push notifications or remote sign-out from a device. Export downloads are available only to the requesting account and automatically expire after 24 hours. Device registration does not activate push notifications until the push provider is configured.</div>
     </section>
     <section id="accessibility" className="settings-card" style={{marginTop:15}}><span className="rail-eyebrow">ACCESSIBILITY</span><h2>Make Connect easier to use</h2><p>Connect supports keyboard-accessible controls, responsive layouts and the device&apos;s reduced-motion preference. You can also use your phone, tablet or computer display settings to increase text size, contrast and magnification.</p><div className="account-detail"><span>Reduced motion</span><b>Follows your device preference</b></div><div className="account-detail"><span>Responsive layout</span><b>Phone · Tablet · Desktop</b></div></section>
    </div>
   </div>
   <div className="settings-save-row"><span>{loading?"Loading your account settings…":"Privacy and identity changes are not active until saved."}</span><button disabled={loading||saving} onClick={()=>void save()}>{saving?"Saving…":"Save settings"}</button></div>
   {notice&&<p className="feed-feedback" role="status">{notice}</p>}
   <div className="safety-links"><Link href="/privacy">Privacy notice</Link><Link href="/terms">Terms & conditions</Link><Link href="/admin/trust-safety">Trust & safety</Link></div>
  </section>
 </main>;
}
