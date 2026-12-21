"use client";
import {useEffect} from "react";
export default function PresenceHeartbeat(){
 useEffect(()=>{
  let stopped=false;
  const send=()=>{if(!stopped&&document.visibilityState==="visible"&&navigator.onLine)void fetch("/api/v1/presence",{method:"POST",headers:{"Content-Type":"application/json"},body:"{}",credentials:"same-origin",cache:"no-store"}).catch(()=>{});};
  send();
  const timer=window.setInterval(send,30000);
  document.addEventListener("visibilitychange",send);
  window.addEventListener("online",send);
  return()=>{stopped=true;window.clearInterval(timer);document.removeEventListener("visibilitychange",send);window.removeEventListener("online",send);};
 },[]);
 return null;
}
