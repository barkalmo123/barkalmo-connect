import {NextRequest,NextResponse} from "next/server";
import {getConnectSessionCookieName,openConnectSession} from "@/lib/identity/session";
import {getConnectPool} from "@/lib/server/connect-database";
export const runtime="nodejs";export const dynamic="force-dynamic";
const fail=(message:string,status:number)=>NextResponse.json({error:message},{status,headers:{"Cache-Control":"no-store",Vary:"Cookie, Origin"}});
export async function POST(request:NextRequest){
 if(request.headers.get("origin")!==request.nextUrl.origin)return fail("Group creation must originate from Connect.",403);
 if(!request.headers.get("content-type")?.toLowerCase().startsWith("application/json"))return fail("Content-Type must be application/json.",415);
 const user=openConnectSession(request.cookies.get(getConnectSessionCookieName())?.value);if(!user)return fail("Sign in with Barkalmo Account first.",401);
 const body=await request.json().catch(()=>null) as Record<string,unknown>|null;
 const name=typeof body?.name==="string"?body.name.trim():"";
 const description=typeof body?.description==="string"?body.description.trim():"";
 const raw=Array.isArray(body?.participantSubjects)?body.participantSubjects:[];
 const targets=[...new Set(raw.filter((x):x is string=>typeof x==="string"&&x.length>0&&x.length<=255&&x!==user.centralSubject))];
 if(name.length<2||name.length>80||description.length>500||targets.length<2||targets.length>49)return fail("Provide a group name and choose between 2 and 49 other Connect accounts.",400);
 const pool=getConnectPool();const client=await pool.connect();
 try{
  await client.query("begin");
  const eligible=await client.query(`select p.central_subject from connect.profiles p
   where p.central_subject=any($1::text[])
   and not exists(select 1 from connect.blocks b where (b.blocker_subject=$2 and b.blocked_subject=p.central_subject) or (b.blocker_subject=p.central_subject and b.blocked_subject=$2))
   and coalesce((select s.allow_message_requests from connect.profile_settings s where s.central_subject=p.central_subject),true)=true`,[targets,user.centralSubject]);
  if(eligible.rowCount!==targets.length){await client.query("rollback");return fail("One or more selected accounts are unavailable for group invitations.",403);}
  const c=await client.query("insert into connect.conversations(conversation_type,created_by_subject) values('group',$1) returning id",[user.centralSubject]);
  const id=c.rows[0].id as string;
  await client.query("insert into connect.conversation_groups(conversation_id,name,description) values($1,$2,$3)",[id,name,description]);
  await client.query("insert into connect.conversation_participants(conversation_id,participant_subject,participant_role) select $1,subject,case when subject=$2 then 'owner' else 'member' end from unnest($3::text[]) as subject",[id,user.centralSubject,[user.centralSubject,...targets]]);
  await client.query("commit");
  return NextResponse.json({conversationId:id,name,participantCount:targets.length+1},{status:201,headers:{"Cache-Control":"no-store"}});
 }catch{await client.query("rollback").catch(()=>undefined);return fail("Group conversation could not be created.",503);}finally{client.release();}
}
