"use client";
import {useEffect} from "react";
export default function ServiceWorkerRegister(){useEffect(()=>{if(!("serviceWorker"in navigator))return;let refreshing=false;const changed=()=>{if(refreshing)return;refreshing=true;window.location.reload()};navigator.serviceWorker.addEventListener("controllerchange",changed);navigator.serviceWorker.register("/sw.js",{updateViaCache:"none"}).then(r=>r.update().catch(()=>undefined)).catch(()=>undefined);return()=>navigator.serviceWorker.removeEventListener("controllerchange",changed)},[]);return null;}
