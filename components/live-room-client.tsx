"use client";
import {useCallback,useEffect,useRef,useState} from "react";
type Person={peerId:string;displayName:string;handle:string;role:string;isMe:boolean};
type Signal={id:number;senderPeerId:string;signalType:"offer"|"answer"|"ice-candidate"|"hangup";payload:RTCSessionDescriptionInit|RTCIceCandidateInit};
type Props={roomId:string};
export default function LiveRoomClient({roomId}:Props){
 const [room,setRoom]=useState<{title:string;roomType:string;status:string;isHost:boolean}|null>(null),[active,setActive]=useState(false),[notice,setNotice]=useState("Loading room…"),[people,setPeople]=useState<Person[]>([]),[remote,setRemote]=useState<Record<string,MediaStream>>({}),[muted,setMuted]=useState(false),[camera,setCamera]=useState(true);
 const localVideo=useRef<HTMLVideoElement>(null),localStream=useRef<MediaStream|null>(null),pcs=useRef<Map<string,RTCPeerConnection>>(new Map()),initiated=useRef<Set<string>>(new Set()),pendingIce=useRef<Map<string,RTCIceCandidateInit[]>>(new Map()),cursor=useRef(0),self=useRef<string|null>(null),activeRef=useRef(false),ice=useRef<RTCConfiguration>({iceServers:[{urls:"stun:stun.l.google.com:19302"}]});
 const send=useCallback(async(to:string,type:string,payload:object)=>{const r=await fetch(`/api/v1/live-rooms/${roomId}/signals`,{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({to,type,payload})});if(!r.ok){const d=await r.json().catch(()=>({}));throw new Error(d.error||"Could not send call signal.");}},[roomId]);
 const connection=useCallback((peer:Person)=>{
  let pc=pcs.current.get(peer.peerId);if(pc)return pc;
  pc=new RTCPeerConnection(ice.current);pcs.current.set(peer.peerId,pc);
  localStream.current?.getTracks().forEach(track=>pc!.addTrack(track,localStream.current!));
  pc.onicecandidate=e=>{if(e.candidate)void send(peer.peerId,"ice-candidate",e.candidate.toJSON()).catch(err=>setNotice(err.message));};
  pc.ontrack=e=>{const stream=e.streams[0];if(stream)setRemote(prev=>({...prev,[peer.peerId]:stream}));};
  pc.onconnectionstatechange=()=>{if(pc!.connectionState==="failed")setNotice("A peer connection failed. A TURN relay is required on some networks.");};
  return pc;
 },[send]);
 const start=useCallback(async()=>{
  try{
   const roomResponse=await fetch("/api/v1/live-rooms",{cache:"no-store"}),roomData=await roomResponse.json();
   const found=(roomData.rooms||[]).find((x:{id:string})=>x.id===roomId);if(!found)throw new Error("Room is not available.");
   setRoom(found);
   if(found.status==="scheduled"&&!found.isHost)throw new Error("Only the room host can start this scheduled room.");
   if(found.status==="scheduled"){
     const sr=await fetch(`/api/v1/live-rooms/${roomId}/start`,{method:"POST",headers:{"Content-Type":"application/json"},body:"{}"});
    if(!sr.ok){const d=await sr.json();throw new Error(d.error||"Only the host can start this room.");}
   }else{
    const jr=await fetch(`/api/v1/live-rooms/${roomId}/participants`,{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({action:"join"})});
    if(!jr.ok){const d=await jr.json();throw new Error(d.error||"Could not join room.");}
   }
   setRoom({...found,status:"live"});
   const ir=await fetch(`/api/v1/live-rooms/ice-config`,{cache:"no-store"});if(ir.ok){const id=await ir.json();ice.current={iceServers:id.iceServers};if(!id.turnConfigured)setNotice("Connected to room. STUN only: configure TURN for reliable calls across mobile networks and restrictive NATs.");}
   if(found.roomType!=="discussion"){
    const stream=await navigator.mediaDevices.getUserMedia({audio:true,video:found.roomType==="video"});
    localStream.current=stream;if(localVideo.current)localVideo.current.srcObject=stream;
   }
   activeRef.current=true;setActive(true);setNotice(found.roomType==="discussion"?"You joined the discussion room.":"You joined. Allow camera/microphone access and keep this page open.");
  }catch(e){setNotice(e instanceof Error?e.message:"Could not enter room.");}
 },[roomId]);
 useEffect(()=>{void (async()=>{try{const r=await fetch("/api/v1/live-rooms",{cache:"no-store"}),d=await r.json();const x=(d.rooms||[]).find((v:{id:string})=>v.id===roomId);if(x)setRoom(x);else setNotice("Room not found or not visible to your account.");}catch{setNotice("Room details are unavailable.");}})();},[roomId]);
 useEffect(()=>{
  if(!active)return;
  let stopped=false;let currentRoster:Person[]=[];
  const poll=async()=>{
   try{
    const pr=await fetch(`/api/v1/live-rooms/${roomId}/participants`,{cache:"no-store"});if(pr.ok){const pd=await pr.json();const roster:Person[]=pd.participants||[];currentRoster=roster;setPeople(roster);const me=roster.find(p=>p.isMe);if(me)self.current=me.peerId;
     if(room?.roomType==="discussion")return;
     for(const peer of roster){if(peer.peerId===self.current)continue;const pc=connection(peer);
      if(self.current&&self.current<peer.peerId&&!initiated.current.has(peer.peerId)&&pc.signalingState==="stable"){initiated.current.add(peer.peerId);const offer=await pc.createOffer();await pc.setLocalDescription(offer);await send(peer.peerId,"offer",offer);}
     }
    }
    const sr=await fetch(`/api/v1/live-rooms/${roomId}/signals?after=${cursor.current}`,{cache:"no-store"});if(sr.ok){const sd=await sr.json();for(const s of (sd.signals||[]) as Signal[]){cursor.current=Math.max(cursor.current,s.id);const peer=currentRoster.find(p=>p.peerId===s.senderPeerId);if(!peer)continue;const pc=connection(peer);
      if(s.signalType==="offer"){await pc.setRemoteDescription(s.payload as RTCSessionDescriptionInit);for(const candidate of pendingIce.current.get(peer.peerId)||[])await pc.addIceCandidate(candidate);pendingIce.current.delete(peer.peerId);const answer=await pc.createAnswer();await pc.setLocalDescription(answer);await send(peer.peerId,"answer",answer);}
      else if(s.signalType==="answer"&&pc.signalingState==="have-local-offer"){await pc.setRemoteDescription(s.payload as RTCSessionDescriptionInit);for(const candidate of pendingIce.current.get(peer.peerId)||[])await pc.addIceCandidate(candidate);pendingIce.current.delete(peer.peerId);}
      else if(s.signalType==="ice-candidate"){const candidate=s.payload as RTCIceCandidateInit;if(pc.remoteDescription)await pc.addIceCandidate(candidate);else pendingIce.current.set(peer.peerId,[...(pendingIce.current.get(peer.peerId)||[]),candidate]);}
      else if(s.signalType==="hangup"){pc.close();pcs.current.delete(peer.peerId);setRemote(prev=>{const n={...prev};delete n[peer.peerId];return n;});}
    }}
   }catch(e){if(!stopped)setNotice(e instanceof Error?e.message:"Call signaling interrupted.");}
  };
  void poll();const timer=setInterval(()=>{if(!stopped)void poll();},1200);
  return()=>{stopped=true;clearInterval(timer);};
 },[active,roomId,connection,send,room]);
 useEffect(()=>()=>{activeRef.current=false;pcs.current.forEach(pc=>pc.close());localStream.current?.getTracks().forEach(t=>t.stop());},[]);
 async function leave(){activeRef.current=false;setActive(false);for(const [peerId,pc] of pcs.current){try{await send(peerId,"hangup",{});}catch{}pc.close();}pcs.current.clear();localStream.current?.getTracks().forEach(t=>t.stop());localStream.current=null;if(room?.isHost)await fetch(`/api/v1/live-rooms/${roomId}/end`,{method:"POST",headers:{"Content-Type":"application/json"},body:"{}"});else await fetch(`/api/v1/live-rooms/${roomId}/participants`,{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({action:"leave"})});setRemote({});setNotice("You left the room.");}
 function toggleMute(){const next=!muted;localStream.current?.getAudioTracks().forEach(t=>t.enabled=!next);setMuted(next);}
 function toggleCamera(){const next=!camera;localStream.current?.getVideoTracks().forEach(t=>t.enabled=next);setCamera(next);}
 return <section className="messages-page"><div className="messages-title"><div><span className="feed-kicker">BARKALMO CONNECT · LIVE</span><h1>{room?.title||"Live room"}</h1><p>{room?.roomType||"Room"} · {room?.status||"Loading"}</p></div></div>
  <div className="messages-preview-note" role="status">{notice}</div>
  {!active?<button className="primary-btn" onClick={()=>void start()} disabled={!room||(room.status==="scheduled"&&!room.isHost)}>{room?.status==="scheduled"?(room.isHost?"Start live room":"Waiting for host"):"Join live room"}</button>:<div className="settings-grid">
   {room?.roomType!=="discussion"&&<div className="community-card"><h2>You</h2><video ref={localVideo} autoPlay muted playsInline style={{width:"100%",maxHeight:320,background:"#080b16",borderRadius:12}}/><div><button className="secondary-btn" onClick={toggleMute}>{muted?"Unmute":"Mute"}</button> {room?.roomType==="video"&&<button className="secondary-btn" onClick={toggleCamera}>{camera?"Turn camera off":"Turn camera on"}</button>}</div></div>}
   {Object.entries(remote).map(([peerId,stream])=><div className="community-card" key={peerId}><h2>{people.find(p=>p.peerId===peerId)?.displayName||"Participant"}</h2><RemoteVideo stream={stream}/></div>)}
   <div className="community-card"><h2>Participants ({people.length})</h2>{people.map(p=><p key={p.peerId}>{p.displayName} · {p.role}</p>)}</div>
   <button className="primary-btn" onClick={()=>void leave()}>Leave room</button>
  </div>}
 </section>;
}
function RemoteVideo({stream}:{stream:MediaStream}){const ref=useRef<HTMLVideoElement>(null);useEffect(()=>{if(ref.current)ref.current.srcObject=stream;},[stream]);return <video ref={ref} autoPlay playsInline style={{width:"100%",maxHeight:320,background:"#080b16",borderRadius:12}}/>;}
