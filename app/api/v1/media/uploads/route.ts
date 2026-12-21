import {NextRequest,NextResponse} from "next/server";
import {getConnectSessionCookieName,openConnectSession} from "@/lib/identity/session";
import {getConnectPool} from "@/lib/server/connect-database";
import {createS3PresignedUrl,newMediaObjectKey} from "@/lib/server/s3-presign";
export const runtime="nodejs";export const dynamic="force-dynamic";
const fail=(message:string,status:number)=>NextResponse.json({error:message},{status,headers:{"Cache-Control":"no-store",Vary:"Cookie, Origin"}});
const allowed=new Set(["image/jpeg","image/png","image/webp","image/gif","video/mp4","video/webm","audio/mpeg","audio/mp4","audio/ogg"]);
export async function POST(request:NextRequest){
 if(request.headers.get("origin")!==request.nextUrl.origin)return fail("Uploads must originate from Connect.",403);
 if(!request.headers.get("content-type")?.toLowerCase().startsWith("application/json"))return fail("Content-Type must be application/json.",415);
 const user=openConnectSession(request.cookies.get(getConnectSessionCookieName())?.value);if(!user)return fail("Sign in with Barkalmo Account first.",401);
 const body=await request.json().catch(()=>null) as Record<string,unknown>|null;
 const contentType=typeof body?.contentType==="string"?body.contentType.toLowerCase():"";
 const byteSize=typeof body?.byteSize==="number"?body.byteSize:0;
 if(!allowed.has(contentType)||!Number.isSafeInteger(byteSize)||byteSize<1||byteSize>262144000)return fail("Unsupported media type or file size. Maximum size is 250 MB.",400);
 try{
  const objectKey=newMediaObjectKey();
  const signed=createS3PresignedUrl({method:"PUT",objectKey,contentType,expiresSeconds:300});
  const r=await getConnectPool().query(`insert into connect.media_assets(owner_subject,object_key,declared_content_type,byte_size,scan_status)
   select $1,$2,$3,$4,'pending' where exists(select 1 from connect.profiles where central_subject=$1)
   returning id,object_key as "objectKey",scan_status as "scanStatus",created_at as "createdAt"`,[user.centralSubject,objectKey,contentType,byteSize]);
  if(!r.rowCount)return fail("Create your Connect profile before uploading media.",409);
  return NextResponse.json({media:r.rows[0],uploadUrl:signed.url,uploadHeaders:signed.headers,expiresAt:signed.expiresAt,scanRequired:true},{status:201,headers:{"Cache-Control":"no-store"}});
 }catch{return fail("Media storage is not configured or could not issue a secure upload URL.",503);}
}
