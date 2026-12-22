import {NextRequest,NextResponse} from "next/server";
import {getConnectSessionCookieName,openConnectSession} from "@/lib/identity/session";
import {getConnectPool} from "@/lib/server/connect-database";
export const runtime="nodejs";
export const dynamic="force-dynamic";
const fail=(message:string,status:number)=>NextResponse.json({error:message},{status,headers:{"Cache-Control":"no-store",Vary:"Cookie, Origin"}});
export async function GET(request:NextRequest){
 const user=openConnectSession(request.cookies.get(getConnectSessionCookieName())?.value);if(!user)return fail("Sign in with Barkalmo Account first.",401);
 try{
  const result=await getConnectPool().query(
   `select id,platform,device_label as "deviceLabel",status,last_seen_at as "lastSeenAt",created_at as "createdAt"
    from connect.device_installations where profile_subject=$1 order by last_seen_at desc nulls last,created_at desc limit 50`,
   [user.centralSubject]
  );
  return NextResponse.json({devices:result.rows},{headers:{"Cache-Control":"no-store"}});
 }catch{return fail("Device registrations are unavailable.",503);}
}
export async function POST(request:NextRequest){
 if(request.headers.get("origin")!==request.nextUrl.origin)return fail("Device registration must originate from Connect.",403);
 if(!request.headers.get("content-type")?.toLowerCase().startsWith("application/json"))return fail("Content-Type must be application/json.",415);
 const user=openConnectSession(request.cookies.get(getConnectSessionCookieName())?.value);if(!user)return fail("Sign in with Barkalmo Account first.",401);
 const body=await request.json().catch(()=>null) as Record<string,unknown>|null;
 const platform=typeof body?.platform==="string"?body.platform:"";
 const label=typeof body?.deviceLabel==="string"?body.deviceLabel.trim():"";
 if(!["web","android","ios","windows","macos","linux"].includes(platform)||label.length>100||Object.keys(body||{}).some(k=>!["platform","deviceLabel"].includes(k)))return fail("Device platform or label is invalid.",400);
 try{
  const result=await getConnectPool().query(
   `insert into connect.device_installations(profile_subject,platform,device_label,last_seen_at)
    values($1,$2,$3,now())
    returning id,platform,device_label as "deviceLabel",status,last_seen_at as "lastSeenAt",created_at as "createdAt"`,
   [user.centralSubject,platform,label]
  );
  return NextResponse.json({device:result.rows[0],notice:"Device registered. Push notifications and device-to-device sync are not activated by this registration."},{status:201,headers:{"Cache-Control":"no-store"}});
 }catch{return fail("Device could not be registered.",503);}
}
export async function DELETE(request:NextRequest){
 if(request.headers.get("origin")!==request.nextUrl.origin)return fail("Device revocation must originate from Connect.",403);
 const user=openConnectSession(request.cookies.get(getConnectSessionCookieName())?.value);if(!user)return fail("Sign in with Barkalmo Account first.",401);
 const id=request.nextUrl.searchParams.get("id")||"";
 if(!/^[0-9a-f-]{36}$/i.test(id))return fail("Device ID is invalid.",400);
 try{
  const result=await getConnectPool().query("update connect.device_installations set status='revoked',updated_at=now() where id=$1::uuid and profile_subject=$2 and status='active' returning id",[id,user.centralSubject]);
  if(!result.rowCount)return fail("Active device registration not found.",404);
  return new NextResponse(null,{status:204,headers:{"Cache-Control":"no-store"}});
 }catch{return fail("Device registration could not be revoked.",503);}
}


import {createCipheriv,createHash,randomBytes} from "node:crypto";
function deviceKey(){const raw=process.env.CONNECT_DEVICE_DATA_KEY||"";const key=/^[0-9a-f]{64}$/i.test(raw)?Buffer.from(raw,"hex"):Buffer.from(raw,"base64");if(key.length!==32)throw new Error("Device encryption key is not configured.");return key;}
export async function PUT(request:NextRequest){
 if(request.headers.get("origin")!==request.nextUrl.origin)return fail("Push subscription changes must originate from Connect.",403);
 const user=openConnectSession(request.cookies.get(getConnectSessionCookieName())?.value);if(!user)return fail("Sign in with Barkalmo Account first.",401);
 const body=await request.json().catch(()=>null) as Record<string,unknown>|null,id=typeof body?.id==="string"?body.id:"",sub=body?.subscription as Record<string,unknown>|undefined;
 const endpoint=typeof sub?.endpoint==="string"?sub.endpoint:"",keys=sub?.keys as Record<string,unknown>|undefined,p256dh=typeof keys?.p256dh==="string"?keys.p256dh:"",auth=typeof keys?.auth==="string"?keys.auth:"";
 if(!/^[0-9a-f-]{36}$/i.test(id)||!endpoint.startsWith("https://")||endpoint.length>2048||!p256dh||!auth||p256dh.length>512||auth.length>256||Object.keys(body||{}).some(k=>!["id","subscription"].includes(k)))return fail("Push subscription is invalid.",400);
 try{
  const serialized=JSON.stringify({endpoint,keys:{p256dh,auth}}),iv=randomBytes(12),cipher=createCipheriv("aes-256-gcm",deviceKey(),iv),encrypted=Buffer.concat([iv,cipher.getAuthTag(),cipher.update(serialized,"utf8"),cipher.final()]);
  const result=await getConnectPool().query("update connect.device_installations set push_token_ciphertext=$3,push_token_sha256=$4,updated_at=now(),last_seen_at=now() where id=$1::uuid and profile_subject=$2 and status='active' returning id",[id,user.centralSubject,encrypted,createHash("sha256").update(endpoint).digest("hex")]);
  if(!result.rowCount)return fail("Active device registration not found.",404);
  return NextResponse.json({saved:true,notice:"Push subscription saved securely for this device."},{headers:{"Cache-Control":"no-store"}});
 }catch{return fail("Push subscription could not be saved.",503);}
}
