import {NextRequest,NextResponse} from "next/server";
import {getConnectSessionCookieName,openConnectSession} from "@/lib/identity/session";
import {getConnectPool} from "@/lib/server/connect-database";
export const runtime="nodejs";export const dynamic="force-dynamic";
const fail=(message:string,status:number)=>NextResponse.json({error:message},{status,headers:{"Cache-Control":"no-store",Vary:"Cookie, Origin"}});
const account=(r:NextRequest)=>openConnectSession(r.cookies.get(getConnectSessionCookieName())?.value);
const sameOrigin=(r:NextRequest)=>r.headers.get("origin")===r.nextUrl.origin&&(!r.headers.get("sec-fetch-site")||["same-origin","none"].includes(r.headers.get("sec-fetch-site")!));
export async function GET(request:NextRequest){
 const user=account(request);if(!user)return fail("Sign in with Barkalmo Account first.",401);
 const q=(request.nextUrl.searchParams.get("q")??"").trim().slice(0,80);
 try{
  const r=await getConnectPool().query(`select g.id,g.slug,g.name,case when g.visibility='private' and mine.membership_state is distinct from 'active' then '' else g.description end as description,g.visibility,g.created_at as "createdAt",
   (select count(*)::int from connect.group_memberships gm where gm.group_id=g.id and gm.membership_state='active') as "memberCount",
   coalesce(mine.membership_state,'not_member') as "membershipState",coalesce(mine.member_role,'') as "myRole"
   from connect.groups g left join connect.group_memberships mine on mine.group_id=g.id and mine.member_subject=$1
   where (g.moderation_state='approved' or g.creator_subject=$1)
   and ($2='' or g.name ilike '%'||$2||'%' or g.description ilike '%'||$2||'%')
   order by g.created_at desc limit 60`,[user.centralSubject,q]);
  return NextResponse.json({groups:r.rows},{headers:{"Cache-Control":"no-store"}});
 }catch{return fail("Community directory is unavailable.",503);}
}
export async function POST(request:NextRequest){
 if(!sameOrigin(request))return fail("Community creation must come from this Connect site.",403);
 const user=account(request);if(!user)return fail("Sign in first.",401);
 const body=await request.json().catch(()=>null) as Record<string,unknown>|null;
 const name=typeof body?.name==="string"?body.name.trim():"",description=typeof body?.description==="string"?body.description.trim():"",visibility=body?.visibility==="private"?"private":"public";
 if(name.length<2||name.length>100||description.length>2000||!body)return fail("Community name or description is invalid.",400);
 const slug=name.toLowerCase().normalize("NFKD").replace(/[^a-z0-9]+/g,"-").replace(/^-|-$/g,"").slice(0,56)+"-"+crypto.randomUUID().slice(0,6);
 const client=await getConnectPool().connect();
 try{await client.query("begin");const r=await client.query(`insert into connect.groups(creator_subject,slug,name,description,visibility,moderation_state)
 values($1,$2,$3,$4,$5,'pending') returning id,slug,name,description,visibility,moderation_state as "moderationState"`,[user.centralSubject,slug,name,description,visibility]);
 const g=r.rows[0];await client.query("insert into connect.group_memberships(group_id,member_subject,member_role,membership_state) values($1,$2,'owner','active')",[g.id,user.centralSubject]);await client.query("commit");
 return NextResponse.json({group:g},{status:201,headers:{"Cache-Control":"no-store"}});
 }catch{await client.query("rollback").catch(()=>undefined);return fail("Community could not be created.",503);}finally{client.release();}
}
