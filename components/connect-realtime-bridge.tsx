"use client";
import {useEffect} from "react";
export default function ConnectRealtimeBridge(){
 useEffect(()=>{
  let source:EventSource|null=null,alive=true;
  fetch("/api/auth/session",{cache:"no-store"}).then(r=>r.json()).then(data=>{
   if(!alive||!data?.authenticated)return;
   source=new EventSource("/api/v1/events");
   source.addEventListener("connect-event",event=>{
    try{const detail=JSON.parse((event as MessageEvent).data);window.dispatchEvent(new CustomEvent("barkalmo:connect-event",{detail}));}catch{}
   });
   source.addEventListener("service-warning",event=>{
    try{window.dispatchEvent(new CustomEvent("barkalmo:realtime-warning",{detail:JSON.parse((event as MessageEvent).data)}));}catch{}
   });
  }).catch(()=>{});
  return()=>{alive=false;source?.close();};
 },[]);
 return null;
}
