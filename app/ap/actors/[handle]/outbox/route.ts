import {NextRequest,NextResponse} from "next/server";
import {getConnectPool} from "@/lib/server/connect-database";
export const runtime="nodejs";export const dynamic="force-dynamic";
type Ctx={params:Promise<{handle:string}>};
export async function GET(req:NextRequest,ctx:Ctx){
 const {handle}=await ctx.params;const page=Number(req.nextUrl.searchParams.get("page")||"1");if(!Number.isInteger(page)||page<1||page>1000)return NextResponse.json({error:"Page is invalid."},{status:400});
 try{
  const r=await getConnectPool().query(`select p.id,p.body,p.created_at from connect.posts p join connect.profiles a on a.central_subject=p.author_subject
   where lower(a.handle)=lower($1) and a.visibility='public' and p.visibility='public' and p.moderation_state='approved'
   order by p.created_at desc limit 20 offset $2`,[handle,(page-1)*20]);
  const actor=new URL("/ap/actors/"+handle,req.nextUrl.origin).toString(),items=r.rows.map(p=>({id:actor+"/statuses/"+p.id,type:"Create",actor, published:new Date(p.created_at).toISOString(),to:["https://www.w3.org/ns/activitystreams#Public"],object:{id:actor+"/statuses/"+p.id,type:"Note",attributedTo:actor,content:String(p.body||"").replace(/</g,"&lt;").replace(/>/g,"&gt;"),published:new Date(p.created_at).toISOString(),to:["https://www.w3.org/ns/activitystreams#Public"],url:actor+"/statuses/"+p.id}}));
  return NextResponse.json({ "@context":"https://www.w3.org/ns/activitystreams",id:actor+"/outbox?page="+page,type:"OrderedCollectionPage",partOf:actor+"/outbox",orderedItems:items},{headers:{"Content-Type":"application/activity+json","Cache-Control":"public,max-age=60"}});
 }catch{return NextResponse.json({error:"Federated outbox unavailable."},{status:503});}
}
