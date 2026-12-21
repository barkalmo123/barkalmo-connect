import {NextRequest,NextResponse} from "next/server";
import {getConnectSessionCookieName,openConnectSession} from "@/lib/identity/session";
import {getConnectPool} from "@/lib/server/connect-database";
export const runtime="nodejs";export const dynamic="force-dynamic";
type Context={params:Promise<{mediaId:string}>};
export async function GET(request:NextRequest,context:Context){
 const user=openConnectSession(request.cookies.get(getConnectSessionCookieName())?.value);if(!user)return NextResponse.json({error:"Sign in first."},{status:401});
 const {mediaId}=await context.params;if(!/^[0-9a-f-]{36}$/i.test(mediaId))return NextResponse.json({error:"Media ID is invalid."},{status:400});
 try{const r=await getConnectPool().query("select id,scan_status as status,detected_content_type as \"detectedContentType\",scan_completed_at as \"scannedAt\" from connect.media_assets where id=$1::uuid and owner_subject=$2",[mediaId,user.centralSubject]);if(!r.rowCount)return NextResponse.json({error:"Media was not found."},{status:404,headers:{"Cache-Control":"no-store"}});return NextResponse.json({media:r.rows[0]},{headers:{"Cache-Control":"no-store"}});}
 catch{return NextResponse.json({error:"Media status is unavailable."},{status:503,headers:{"Cache-Control":"no-store"}});}
}
