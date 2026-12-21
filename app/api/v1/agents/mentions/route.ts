import {NextRequest,NextResponse} from "next/server";
import {getConnectSessionCookieName,openConnectSession} from "@/lib/identity/session";
import {getConnectPool} from "@/lib/server/connect-database";
export const runtime="nodejs";
export const dynamic="force-dynamic";
export async function GET(request:NextRequest){
 const account=openConnectSession(request.cookies.get(getConnectSessionCookieName())?.value);
 if(!account)return NextResponse.json({error:"Sign in first."},{status:401});
 const query=(request.nextUrl.searchParams.get("q")??"").trim().replace(/^@/,"").slice(0,60);
 if(query.length<2)return NextResponse.json({agents:[]},{headers:{"Cache-Control":"no-store"}});
 try{
  const result=await getConnectPool().query(
   `select a.id,a.name,a.description,a.visibility,
           (a.owner_subject=$1) as is_owner
    from connect.ai_agents a
    left join connect.ai_agent_shares s on s.agent_id=a.id and s.recipient_subject=$1
    where a.status='active' and (
      a.owner_subject=$1 or s.recipient_subject=$1 or a.visibility='public'
    ) and lower(a.name) like lower($2)
    order by a.updated_at desc limit 10`,
   [account.centralSubject,"%"+query+"%"]
  );
  return NextResponse.json({agents:result.rows},{headers:{"Cache-Control":"no-store"}});
 }catch{return NextResponse.json({error:"Agent mention search is unavailable."},{status:503});}
}
