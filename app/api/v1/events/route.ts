import {NextRequest,NextResponse} from "next/server";
import {getConnectSessionCookieName,openConnectSession} from "@/lib/identity/session";
import {getConnectPool} from "@/lib/server/connect-database";
export const runtime="nodejs";export const dynamic="force-dynamic";
const fail=(message:string,status:number)=>NextResponse.json({error:message},{status,headers:{"Cache-Control":"no-store"}});
const UUID=/^[0-9a-f-]{36}$/i;
export async function GET(request:NextRequest){
 const user=openConnectSession(request.cookies.get(getConnectSessionCookieName())?.value);if(!user)return fail("Sign in with Barkalmo Account first.",401);
 const raw=request.nextUrl.searchParams.get("cursor")||request.headers.get("last-event-id");let at=new Date(Date.now()-60_000).toISOString(),id="00000000-0000-0000-0000-000000000000";
 if(raw){const split=raw.indexOf("~");if(split<1||!Number.isFinite(Date.parse(raw.slice(0,split)))||!UUID.test(raw.slice(split+1)))return fail("Realtime cursor is invalid.",400);at=new Date(raw.slice(0,split)).toISOString();id=raw.slice(split+1);}
 const encoder=new TextEncoder();let closed=false;let timer:ReturnType<typeof setInterval>|undefined;let busy=false;
 const stream=new ReadableStream<Uint8Array>({
  start(controller){
   const send=(event:string,data:unknown,eventId?:string)=>{if(!closed)controller.enqueue(encoder.encode((eventId?"id: "+eventId+"\n":"")+"event: "+event+"\ndata: "+JSON.stringify(data)+"\n\n"));};
   send("connected",{version:1,cursor:at+"~"+id});
   const poll=async()=>{
    if(closed||busy)return;busy=true;
    try{
     const result=await getConnectPool().query("select id,event_version,event_type,payload,occurred_at from connect.realtime_events where recipient_subject=$1 and (occurred_at,id)>($2::timestamptz,$3::uuid) order by occurred_at,id limit 100",[user.centralSubject,at,id]);
     for(const row of result.rows as Array<Record<string,unknown>>){at=new Date(row.occurred_at as string).toISOString();id=String(row.id);send("connect-event",{id,eventVersion:row.event_version,type:row.event_type,payload:row.payload,occurredAt:at,cursor:at+"~"+id},at+"~"+id);}
    }catch{send("service-warning",{code:"REALTIME_POLL_FAILED",retryable:true});}
    finally{busy=false;}
   };
   void poll();timer=setInterval(()=>{if(closed)return;send("heartbeat",{at:new Date().toISOString()});void poll();},15000);
   request.signal.addEventListener("abort",()=>{closed=true;if(timer)clearInterval(timer);try{controller.close();}catch{}},{once:true});
  },
  cancel(){closed=true;if(timer)clearInterval(timer);}
 });
 return new NextResponse(stream,{headers:{"Content-Type":"text/event-stream; charset=utf-8","Cache-Control":"no-cache, no-transform","Connection":"keep-alive","X-Accel-Buffering":"no","Vary":"Cookie"}});
}
