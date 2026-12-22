import {NextRequest,NextResponse} from "next/server";
import {getConnectSessionCookieName,openConnectSession} from "@/lib/identity/session";
import {getConnectPool} from "@/lib/server/connect-database";
export const runtime="nodejs";
export const dynamic="force-dynamic";
const fail=(message:string,status:number)=>NextResponse.json({error:message},{status,headers:{"Cache-Control":"no-store",Vary:"Cookie, Origin"}});
const actor=(r:NextRequest)=>openConnectSession(r.cookies.get(getConnectSessionCookieName())?.value);
export async function GET(request:NextRequest){
 const user=actor(request);if(!user)return fail("Sign in with Barkalmo Account first.",401);
 try{
  const result=await getConnectPool().query(
   `select p.id,p.owner_subject as "ownerSubject",p.title,p.description,p.visibility,p.status,
      p.created_at as "createdAt",p.updated_at as "updatedAt",
      m.member_role as "myRole",m.membership_state as "membershipState",
      (select count(*)::int from connect.collaboration_project_members members where members.project_id=p.id and members.membership_state='active') as "memberCount"
    from connect.collaboration_projects p
    join connect.collaboration_project_members m on m.project_id=p.id and m.member_subject=$1
    where p.owner_subject=$1 or (m.membership_state in ('active','invited') and p.status<>'archived')
    order by p.updated_at desc limit 50`,
   [user.centralSubject]
  );
  return NextResponse.json({projects:result.rows},{headers:{"Cache-Control":"no-store"}});
 }catch{return fail("Collaboration projects are unavailable until Connect storage is configured.",503);}
}
export async function POST(request:NextRequest){
 if(request.headers.get("origin")!==request.nextUrl.origin)return fail("Projects must be created from Connect.",403);
 if(!request.headers.get("content-type")?.toLowerCase().startsWith("application/json"))return fail("Content-Type must be application/json.",415);
 const user=actor(request);if(!user)return fail("Sign in with Barkalmo Account first.",401);
 const raw=await request.text().catch(()=>"");if(Buffer.byteLength(raw)>8000)return fail("Project request is too large.",413);
 let body:Record<string,unknown>;try{body=JSON.parse(raw);}catch{return fail("A valid JSON object is required.",400);}
 if(Object.keys(body).some(k=>!["title","description","visibility"].includes(k)))return fail("Unsupported project fields.",400);
 const title=typeof body.title==="string"?body.title.trim():"";
 const description=typeof body.description==="string"?body.description.trim():"";
 const visibility=typeof body.visibility==="string"?body.visibility:"invite_only";
 if(title.length<3||title.length>140||description.length>4000||!["public","invite_only"].includes(visibility))return fail("Project details are invalid.",400);
 const client=await getConnectPool().connect();
 try{
  await client.query("begin");
  const created=await client.query(
   `insert into connect.collaboration_projects(owner_subject,title,description,visibility)
    values($1,$2,$3,$4) returning id,title,description,visibility,status,created_at as "createdAt"`,
   [user.centralSubject,title,description,visibility]
  );
  const project=created.rows[0];
  await client.query(
   "insert into connect.collaboration_project_members(project_id,member_subject,member_role,membership_state,granted_by_subject) values($1,$2,'owner','active',$2)",
   [project.id,user.centralSubject]
  );
  await client.query("commit");
  return NextResponse.json({project},{status:201,headers:{"Cache-Control":"no-store"}});
 }catch{
  await client.query("rollback").catch(()=>{});
  return fail("Project could not be created.",503);
 }finally{client.release();}
}
