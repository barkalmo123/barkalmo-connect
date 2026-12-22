import {NextRequest,NextResponse} from "next/server";
import {getConnectSessionCookieName,openConnectSession} from "@/lib/identity/session";
import {getConnectPool} from "@/lib/server/connect-database";
export const runtime="nodejs";
export const dynamic="force-dynamic";
type Context={params:Promise<{projectId:string}>};
const UUID=/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const fail=(message:string,status:number)=>NextResponse.json({error:message},{status,headers:{"Cache-Control":"no-store",Vary:"Cookie, Origin"}});
export async function GET(request:NextRequest,context:Context){
 const user=openConnectSession(request.cookies.get(getConnectSessionCookieName())?.value);if(!user)return fail("Sign in with Barkalmo Account first.",401);
 const {projectId}=await context.params;if(!UUID.test(projectId))return fail("Project ID is invalid.",400);
 try{
  const access=await getConnectPool().query(
   "select 1 from connect.collaboration_project_members where project_id=$1::uuid and member_subject=$2 and membership_state='active'",
   [projectId,user.centralSubject]
  );
  if(!access.rowCount)return fail("Project not found or access is not active.",404);
  const result=await getConnectPool().query(
   `select t.id,t.title,t.description,t.status,t.due_at as "dueAt",
     t.created_by_subject as "createdBySubject",t.assigned_to_subject as "assignedToSubject",
     t.created_at as "createdAt",t.updated_at as "updatedAt"
    from connect.collaboration_tasks t where t.project_id=$1::uuid
    order by case t.status when 'blocked' then 0 when 'in_progress' then 1 when 'todo' then 2 else 3 end,t.due_at nulls last,t.created_at desc limit 100`,
   [projectId]
  );
  return NextResponse.json({tasks:result.rows},{headers:{"Cache-Control":"no-store"}});
 }catch{return fail("Project tasks are unavailable.",503);}
}
export async function POST(request:NextRequest,context:Context){
 if(request.headers.get("origin")!==request.nextUrl.origin)return fail("Tasks must be created from Connect.",403);
 if(!request.headers.get("content-type")?.toLowerCase().startsWith("application/json"))return fail("Content-Type must be application/json.",415);
 const user=openConnectSession(request.cookies.get(getConnectSessionCookieName())?.value);if(!user)return fail("Sign in with Barkalmo Account first.",401);
 const {projectId}=await context.params;if(!UUID.test(projectId))return fail("Project ID is invalid.",400);
 const raw=await request.text().catch(()=>"");if(Buffer.byteLength(raw)>8000)return fail("Task request is too large.",413);
 let body:Record<string,unknown>;try{body=JSON.parse(raw);}catch{return fail("A valid JSON object is required.",400);}
 if(Object.keys(body).some(k=>!["title","description","assignedToSubject","dueAt"].includes(k)))return fail("Unsupported task fields.",400);
 const title=typeof body.title==="string"?body.title.trim():"";
 const description=typeof body.description==="string"?body.description.trim():"";
 const assigned=typeof body.assignedToSubject==="string"?body.assignedToSubject:null;
 const due=typeof body.dueAt==="string"?Date.parse(body.dueAt):null;
 if(title.length<2||title.length>180||description.length>4000||(body.dueAt!==undefined&&(!Number.isFinite(due))))return fail("Task details or due date are invalid.",400);
 try{
  const result=await getConnectPool().query(
   `insert into connect.collaboration_tasks(project_id,created_by_subject,assigned_to_subject,title,description,due_at)
    select $1::uuid,$2,$3,$4,$5,$6::timestamptz
    where exists(select 1 from connect.collaboration_project_members m
      where m.project_id=$1::uuid and m.member_subject=$2 and m.membership_state='active'
        and m.member_role in ('owner','manager'))
      and ($3::text is null or exists(select 1 from connect.collaboration_project_members target
        where target.project_id=$1::uuid and target.member_subject=$3 and target.membership_state='active'))
    returning id,title,description,status,due_at as "dueAt",created_at as "createdAt"`,
   [projectId,user.centralSubject,assigned,title,description,due===null?null:new Date(due).toISOString()]
  );
  if(!result.rowCount)return fail("Only project owners/managers may create tasks and assignments must be active project members.",403);
  return NextResponse.json({task:result.rows[0]},{status:201,headers:{"Cache-Control":"no-store"}});
 }catch{return fail("Task could not be created.",503);}
}


export async function PATCH(request:NextRequest,context:Context){
 if(request.headers.get("origin")!==request.nextUrl.origin)return fail("Task changes must originate from Connect.",403);
 if(!request.headers.get("content-type")?.toLowerCase().startsWith("application/json"))return fail("Content-Type must be application/json.",415);
 const user=openConnectSession(request.cookies.get(getConnectSessionCookieName())?.value);if(!user)return fail("Sign in with Barkalmo Account first.",401);
 const {projectId}=await context.params;if(!UUID.test(projectId))return fail("Project ID is invalid.",400);
 const body=await request.json().catch(()=>null) as Record<string,unknown>|null;
 const taskId=typeof body?.taskId==="string"?body.taskId:"";
 const status=typeof body?.status==="string"?body.status:"";
 if(!UUID.test(taskId)||!["todo","in_progress","blocked","done","cancelled"].includes(status)||Object.keys(body||{}).some(k=>!["taskId","status"].includes(k)))return fail("Task ID or status is invalid.",400);
 try{
  const result=await getConnectPool().query(
   `update connect.collaboration_tasks t set status=$4,updated_at=now()
    from connect.collaboration_project_members m
    where t.id=$1::uuid and t.project_id=$2::uuid and m.project_id=$2::uuid
      and m.member_subject=$3 and m.membership_state='active'
      and m.member_role in ('owner','manager')
    returning t.id,t.title,t.status,t.updated_at as "updatedAt"`,
   [taskId,projectId,user.centralSubject,status]);
  if(!result.rowCount)return fail("Task not found or your project role cannot update it.",404);
  return NextResponse.json({task:result.rows[0]},{headers:{"Cache-Control":"no-store"}});
 }catch{return fail("Task status could not be updated.",503);}
}
