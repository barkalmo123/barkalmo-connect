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
   `select creator_subject as "creatorSubject",public_name as "publicName",biography,
      monetization_state as "monetizationState",created_at as "createdAt",updated_at as "updatedAt"
    from connect.creator_profiles where creator_subject=$1`,
   [user.centralSubject]
  );
  return NextResponse.json({creator:result.rows[0]||null},{headers:{"Cache-Control":"no-store"}});
 }catch{return fail("Creator profile is unavailable.",503);}
}
export async function PUT(request:NextRequest){
 if(request.headers.get("origin")!==request.nextUrl.origin)return fail("Creator profile changes must originate from Connect.",403);
 if(!request.headers.get("content-type")?.toLowerCase().startsWith("application/json"))return fail("Content-Type must be application/json.",415);
 const user=openConnectSession(request.cookies.get(getConnectSessionCookieName())?.value);if(!user)return fail("Sign in with Barkalmo Account first.",401);
 const body=await request.json().catch(()=>null) as Record<string,unknown>|null;
 if(Object.keys(body||{}).some(k=>!["publicName","biography"].includes(k)))return fail("Unsupported creator profile fields.",400);
 const name=typeof body?.publicName==="string"?body.publicName.trim():"";
 const biography=typeof body?.biography==="string"?body.biography.trim():"";
 if(name.length<1||name.length>100||biography.length>2000)return fail("Creator name or biography is invalid.",400);
 try{
  const result=await getConnectPool().query(
   `insert into connect.creator_profiles(creator_subject,public_name,biography,monetization_state)
    values($1,$2,$3,'not_enabled')
    on conflict(creator_subject) do update set public_name=excluded.public_name,biography=excluded.biography,updated_at=now()
    returning creator_subject as "creatorSubject",public_name as "publicName",biography,
      monetization_state as "monetizationState",updated_at as "updatedAt"`,
   [user.centralSubject,name,biography]
  );
  return NextResponse.json({creator:result.rows[0],notice:"Creator profile saved. Monetisation remains disabled until separate verification and payment compliance checks."},{headers:{"Cache-Control":"no-store"}});
 }catch{return fail("Creator profile could not be saved.",503);}
}
