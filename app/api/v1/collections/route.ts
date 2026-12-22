import {NextRequest,NextResponse} from "next/server";
import {getConnectSessionCookieName,openConnectSession} from "@/lib/identity/session";
import {getConnectPool} from "@/lib/server/connect-database";
export const runtime="nodejs";export const dynamic="force-dynamic";
const fail=(m:string,s:number)=>NextResponse.json({error:m},{status:s,headers:{"Cache-Control":"no-store",Vary:"Cookie, Origin"}});
const actor=(r:NextRequest)=>openConnectSession(r.cookies.get(getConnectSessionCookieName())?.value);
export async function GET(request:NextRequest){
 const user=actor(request);if(!user)return fail("Sign in with Barkalmo Account first.",401);
 try{const result=await getConnectPool().query(
  `select c.id,c.name,c.description,c.visibility,c.created_at as "createdAt",c.updated_at as "updatedAt",
    (select count(*)::int from connect.collection_items i where i.collection_id=c.id) as "itemCount"
   from connect.content_collections c where c.owner_subject=$1 or c.visibility='public'
   order by (c.owner_subject=$1) desc,c.updated_at desc limit 100`,[user.centralSubject]);
  return NextResponse.json({collections:result.rows},{headers:{"Cache-Control":"no-store"}});
 }catch{return fail("Collections are unavailable.",503);}
}
export async function POST(request:NextRequest){
 if(request.headers.get("origin")!==request.nextUrl.origin)return fail("Collections must be created from Connect.",403);
 const user=actor(request);if(!user)return fail("Sign in with Barkalmo Account first.",401);
 if(!request.headers.get("content-type")?.toLowerCase().startsWith("application/json"))return fail("Content-Type must be application/json.",415);
 const b=await request.json().catch(()=>null) as Record<string,unknown>|null;
 if(Object.keys(b||{}).some(k=>!["name","description","visibility"].includes(k)))return fail("Unsupported collection fields.",400);
 const name=typeof b?.name==="string"?b.name.trim():"",description=typeof b?.description==="string"?b.description.trim():"",visibility=typeof b?.visibility==="string"?b.visibility:"private";
 if(name.length<1||name.length>80||description.length>500||!["private","public"].includes(visibility))return fail("Collection details are invalid.",400);
 try{const r=await getConnectPool().query(
  `insert into connect.content_collections(owner_subject,name,description,visibility) values($1,$2,$3,$4)
   returning id,name,description,visibility,created_at as "createdAt"`,[user.centralSubject,name,description,visibility]);
  return NextResponse.json({collection:r.rows[0]},{status:201,headers:{"Cache-Control":"no-store"}});
 }catch(e){const code=(e as {code?:string})?.code;return fail(code==="23505"?"A collection with that name already exists.":"Collection could not be created.",code==="23505"?409:503);}
}
