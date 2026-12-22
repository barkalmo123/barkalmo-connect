import {NextRequest,NextResponse} from "next/server";
import {getConnectSessionCookieName,openConnectSession} from "@/lib/identity/session";
import {getConnectPool} from "@/lib/server/connect-database";
export const runtime="nodejs";export const dynamic="force-dynamic";
export async function GET(req:NextRequest){
 const u=openConnectSession(req.cookies.get(getConnectSessionCookieName())?.value);if(!u)return NextResponse.json({error:"Sign in first."},{status:401});
 try{const r=await getConnectPool().query("select provider_key as provider,provider_handle as handle,connection_state as status,granted_scopes as scopes,updated_at as \"updatedAt\" from connect.external_identity_links where profile_subject=$1 order by provider_key",[u.centralSubject]);return NextResponse.json({connections:r.rows},{headers:{"Cache-Control":"no-store"}});}catch{return NextResponse.json({error:"Social connections are unavailable."},{status:503});}
}
