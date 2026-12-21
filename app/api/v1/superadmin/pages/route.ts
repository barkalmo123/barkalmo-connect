import {NextRequest,NextResponse} from "next/server";
import {getConnectSessionCookieName,openConnectSession,hasConnectCapability} from "@/lib/identity/session";
import {getConnectPool} from "@/lib/server/connect-database";
export const runtime="nodejs";export const dynamic="force-dynamic";
export async function GET(request:NextRequest){
 const actor=openConnectSession(request.cookies.get(getConnectSessionCookieName())?.value);
 if(!hasConnectCapability(actor,"connect:pages:manage"))return NextResponse.json({error:"Connect Page-management authority is required."},{status:403,headers:{"Cache-Control":"no-store"}});
 try{
  const [pages,accounts]=await Promise.all([
   getConnectPool().query("select p.id,p.slug,p.display_name,p.page_type,p.owner_subject,p.created_at from connect.pages p order by p.created_at desc limit 250"),
   getConnectPool().query("select central_subject,handle,display_name from connect.profiles order by display_name asc limit 1000")
  ]);
  return NextResponse.json({pages:pages.rows,accounts:accounts.rows},{headers:{"Cache-Control":"no-store"}});
 }catch{return NextResponse.json({error:"Page ownership directory is unavailable."},{status:503});}
}
