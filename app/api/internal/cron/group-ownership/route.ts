import {timingSafeEqual} from "node:crypto";
import {NextRequest,NextResponse} from "next/server";
import {getConnectPool} from "@/lib/server/connect-database";

export const runtime="nodejs";
export const dynamic="force-dynamic";

function authorized(request:NextRequest){
  const secret=process.env.CONNECT_CRON_SECRET;
  const supplied=request.headers.get("authorization")?.replace(/^Bearer\s+/i,"")??"";
  if(!secret||!supplied)return false;
  const expectedBytes=Buffer.from(secret,"utf8");
  const suppliedBytes=Buffer.from(supplied,"utf8");
  return expectedBytes.length===suppliedBytes.length&&timingSafeEqual(expectedBytes,suppliedBytes);
}

export async function POST(request:NextRequest){
  if(!authorized(request)){
    return NextResponse.json({error:"Unauthorized."},{status:401,headers:{"Cache-Control":"no-store"}});
  }
  try{
    const result=await getConnectPool().query<{processed:number}>(
      "select connect.process_due_group_ownership_transfers() as processed"
    );
    return NextResponse.json(
      {ok:true,processed:Number(result.rows[0]?.processed??0)},
      {headers:{"Cache-Control":"no-store"}}
    );
  }catch{
    return NextResponse.json(
      {error:"Ownership succession processing is unavailable."},
      {status:503,headers:{"Cache-Control":"no-store"}}
    );
  }
}
