import {createHmac,timingSafeEqual} from "node:crypto";
import {NextRequest,NextResponse} from "next/server";
import {getConnectPool} from "@/lib/server/connect-database";
export const runtime="nodejs";export const dynamic="force-dynamic";
const fail=(message:string,status:number)=>NextResponse.json({error:message},{status,headers:{"Cache-Control":"no-store"}});
const allowed=new Set(["image/jpeg","image/png","image/webp","image/gif","video/mp4","video/webm","audio/mpeg","audio/mp4","audio/ogg"]);
export async function POST(request:NextRequest){
 const secret=process.env.CONNECT_BOUNCER_WEBHOOK_SECRET;if(!secret||secret.length<32)return fail("Media scanner webhook is not configured.",503);
 const signature=request.headers.get("x-connect-scanner-signature")??"";
 const raw=await request.text().catch(()=>"");if(Buffer.byteLength(raw)>16384)return fail("Scanner event is too large.",413);
 const expected=createHmac("sha256",secret).update(raw).digest();
 let supplied:Buffer;try{supplied=Buffer.from(signature.replace(/^sha256=/,""),"hex");}catch{return fail("Scanner signature is invalid.",401);}
 if(supplied.length!==expected.length||!timingSafeEqual(supplied,expected))return fail("Scanner signature is invalid.",401);
 let body:Record<string,unknown>;try{body=JSON.parse(raw);}catch{return fail("Scanner event must be valid JSON.",400);}
 const mediaId=typeof body.mediaId==="string"?body.mediaId:"",objectKey=typeof body.objectKey==="string"?body.objectKey:"";
 const status=body.scanStatus,detected=typeof body.detectedContentType==="string"?body.detectedContentType.toLowerCase():"";
 if(!/^[0-9a-f-]{36}$/i.test(mediaId)||!objectKey.startsWith("uploads/")||!["clean","infected","error"].includes(String(status)))return fail("Scanner event fields are invalid.",400);
 if(status==="clean"&&!allowed.has(detected))return fail("Scanner did not confirm an allowed media type.",422);
 const sha=typeof body.sha256Hex==="string"?body.sha256Hex.toLowerCase():null;if(sha!==null&&!/^[0-9a-f]{64}$/.test(sha))return fail("Scanner hash is invalid.",400);
 try{
  const r=await getConnectPool().query(`update connect.media_assets set scan_status=$3,detected_content_type=$4,sha256_hex=coalesce($5,sha256_hex),
   scanner_name=$6,scanner_version=$7,scan_completed_at=now(),updated_at=now()
   where id=$1::uuid and object_key=$2 and scan_status='pending'
   returning id,scan_status as "scanStatus",detected_content_type as "detectedContentType",scan_completed_at as "scannedAt"`,
   [mediaId,objectKey,status,detected||null,sha,typeof body.scannerName==="string"?body.scannerName.slice(0,80):"configured-scanner",typeof body.scannerVersion==="string"?body.scannerVersion.slice(0,80):null]);
  if(!r.rowCount)return fail("Pending media record was not found.",404);
  return NextResponse.json({media:r.rows[0]},{headers:{"Cache-Control":"no-store"}});
 }catch{return fail("Media scan result could not be saved.",503);}
}
