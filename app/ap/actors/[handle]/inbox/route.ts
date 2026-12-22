import {NextRequest,NextResponse} from "next/server";
import {createHash,createVerify} from "node:crypto";
import {getConnectPool} from "@/lib/server/connect-database";
export const runtime="nodejs";export const dynamic="force-dynamic";
type Ctx={params:Promise<{handle:string}>};
export async function POST(req:NextRequest,ctx:Ctx){
 const raw=await req.text();if(Buffer.byteLength(raw)>65536)return NextResponse.json({error:"Activity is too large."},{status:413});
 const sig=req.headers.get("signature")||"",digest=req.headers.get("digest")||"",date=req.headers.get("date")||"",host=req.headers.get("host")||"";
 const fields=Object.fromEntries([...sig.matchAll(/([a-zA-Z]+)="([^"]*)"/g)].map(m=>[m[1].toLowerCase(),m[2]]));
 if(fields.algorithm!=="rsa-sha256"||!fields.keyid||!fields.signature||fields.headers!=="(request-target) host date digest"||!date||Math.abs(Date.now()-Date.parse(date))>300000)return NextResponse.json({error:"A valid ActivityPub HTTP signature is required."},{status:401});
 const expected="SHA-256="+createHash("sha256").update(raw).digest("base64");if(digest!==expected)return NextResponse.json({error:"Activity digest does not match."},{status:401});
 let activity:Record<string,unknown>;try{activity=JSON.parse(raw);}catch{return NextResponse.json({error:"Activity JSON is invalid."},{status:400});}
 const actor=typeof activity.actor==="string"?activity.actor:"",keyId=fields.keyid,actorUri=keyId.replace(/#.*$/,"");if(!actor||actor!==actorUri||typeof activity.id!=="string"||typeof activity.type!=="string")return NextResponse.json({error:"Activity actor or identity is invalid."},{status:400});
 try{
  const {handle}=await ctx.params,local=await getConnectPool().query("select central_subject from connect.profiles where handle=$1 and visibility='public'",[handle]);if(!local.rowCount)return NextResponse.json({error:"Inbox not found."},{status:404});
  const remote=await getConnectPool().query("select id,public_key_pem from connect.federation_remote_actors where actor_uri=$1 and trust_state='trusted'",[actorUri]);if(!remote.rowCount||!remote.rows[0].public_key_pem)return NextResponse.json({error:"Remote actor is not trusted."},{status:403});
  const path=req.nextUrl.pathname+req.nextUrl.search,signing="(request-target): post "+path+"\nhost: "+host+"\ndate: "+date+"\ndigest: "+digest,verifier=createVerify("RSA-SHA256");verifier.update(signing);verifier.end();
  if(!verifier.verify(remote.rows[0].public_key_pem,Buffer.from(fields.signature,"base64")))return NextResponse.json({error:"Activity signature verification failed."},{status:401});
  await getConnectPool().query("insert into connect.federation_inbox(remote_actor_id,activity_id,activity_type,payload) values($1,$2,$3,$4::jsonb) on conflict(activity_id) do nothing",[remote.rows[0].id,activity.id,activity.type,raw]);
  return NextResponse.json({accepted:true},{status:202});
 }catch{return NextResponse.json({error:"Federated activity could not be accepted."},{status:503});}
}
