import {NextRequest,NextResponse} from "next/server";
import {getConnectSessionCookieName,openConnectSession} from "@/lib/identity/session";
import {getConnectPool} from "@/lib/server/connect-database";
import {createS3PresignedUrl} from "@/lib/server/s3-presign";
export const runtime="nodejs";export const dynamic="force-dynamic";
type Ctx={params:Promise<{exportId:string}>};
export async function GET(req:NextRequest,ctx:Ctx){
 const user=openConnectSession(req.cookies.get(getConnectSessionCookieName())?.value);if(!user)return NextResponse.json({error:"Sign in first."},{status:401,headers:{"Cache-Control":"no-store"}});
 const {exportId}=await ctx.params;if(!/^[0-9a-f-]{36}$/i.test(exportId))return NextResponse.json({error:"Export ID is invalid."},{status:400});
 try{
  const r=await getConnectPool().query(`select result_payload,private_object_key,result_mime,result_filename,result_checksum,expires_at from connect.data_export_requests
   where id=$1::uuid and profile_subject=$2 and status='ready' and expires_at>now()`,[exportId,user.centralSubject]);
  if(!r.rowCount)return NextResponse.json({error:"This export is not ready, has expired, or does not belong to your account."},{status:404,headers:{"Cache-Control":"no-store"}});
  const row=r.rows[0];
  if(!row.result_payload){const signed=createS3PresignedUrl({method:"GET",objectKey:String(row.private_object_key),expiresSeconds:120});return NextResponse.redirect(signed.url,302);}
  const bytes=Buffer.from(row.result_payload);
  return new NextResponse(bytes,{status:200,headers:{"Content-Type":row.result_mime,"Content-Disposition":'attachment; filename="'+String(row.result_filename).replace(/["\\\r\n]/g,"")+'"',"Content-Length":String(bytes.byteLength),"Cache-Control":"private, no-store, max-age=0","X-Content-Type-Options":"nosniff","X-Export-SHA256":row.result_checksum}});
 }catch{return NextResponse.json({error:"Secure export download is unavailable."},{status:503,headers:{"Cache-Control":"no-store"}});}
}
