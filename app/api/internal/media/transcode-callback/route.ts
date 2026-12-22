import {NextRequest,NextResponse} from "next/server";
import {createHmac,timingSafeEqual} from "node:crypto";
import {getConnectPool} from "@/lib/server/connect-database";
export const runtime="nodejs";export const dynamic="force-dynamic";
export async function POST(req:NextRequest){
 const secret=process.env.CONNECT_TRANSCODE_CALLBACK_SECRET||"",sig=req.headers.get("x-connect-media-signature")||"",raw=await req.text();
 if(!secret||!sig)return NextResponse.json({error:"Unauthorized"},{status:401});
 const expected=createHmac("sha256",secret).update(raw).digest("hex"),a=Buffer.from(sig),b=Buffer.from(expected);
 if(a.length!==b.length||!timingSafeEqual(a,b))return NextResponse.json({error:"Invalid signature"},{status:401});
 const data=JSON.parse(raw) as {jobId?:string;status?:string;outputObjectKey?:string;outputScanStatus?:string;error?:string};
 if(!data.jobId||!["ready","failed"].includes(data.status||"")||(data.status==="ready"&&(!data.outputObjectKey||!data.outputObjectKey.startsWith("transcoded/")||data.outputScanStatus!=="clean")) )return NextResponse.json({error:"Invalid callback"},{status:400});
 try{
  const r=await getConnectPool().query("update connect.media_transcode_jobs set status=$2,locked_at=null,output_object_key=$3,last_error=$4,updated_at=now() where id=$1::uuid returning id",[data.jobId,data.status,data.status==="ready"?data.outputObjectKey||null:null,data.status==="failed"?(data.error||"Transcoding failed or output was not scanner-cleared").slice(0,500):null]);
  if(!r.rowCount)return NextResponse.json({error:"Unknown media job"},{status:404});
  return NextResponse.json({received:true});
 }catch{return NextResponse.json({error:"Media callback could not be recorded."},{status:503});}
}
