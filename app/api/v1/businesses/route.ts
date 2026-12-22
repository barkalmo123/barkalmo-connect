import {NextRequest,NextResponse} from "next/server";
import {getConnectSessionCookieName,openConnectSession} from "@/lib/identity/session";
import {getConnectPool} from "@/lib/server/connect-database";
export const runtime="nodejs";
export const dynamic="force-dynamic";
const fail=(message:string,status:number)=>NextResponse.json({error:message},{status,headers:{"Cache-Control":"no-store",Vary:"Cookie, Origin"}});
const actor=(r:NextRequest)=>openConnectSession(r.cookies.get(getConnectSessionCookieName())?.value);
export async function GET(request:NextRequest){
 const user=actor(request);const q=(request.nextUrl.searchParams.get("q")||"").trim().slice(0,80);
 try{
  const result=await getConnectPool().query(
   `select b.id,b.slug,b.business_name as "businessName",b.category,b.description,
           b.verification_state as "verificationState",p.handle as "ownerHandle",
           (select count(*)::int from connect.business_catalog_items i where i.business_id=b.id and i.availability='available') as "catalogueCount"
    from connect.business_profiles b join connect.profiles p on p.central_subject=b.owner_subject
    where (b.verification_state='verified' or b.owner_subject=$1)
      and ($2='' or b.business_name ilike '%'||$2||'%' or b.category ilike '%'||$2||'%')
    order by (b.verification_state='verified') desc,b.updated_at desc limit 50`,
   [user?.centralSubject??null,q]
  );
  return NextResponse.json({businesses:result.rows},{headers:{"Cache-Control":"no-store",Vary:"Cookie"}});
 }catch{return fail("Business directory is unavailable until Connect storage is configured.",503);}
}
export async function POST(request:NextRequest){
 if(request.headers.get("origin")!==request.nextUrl.origin)return fail("Business profiles must be created from Connect.",403);
 if(!request.headers.get("content-type")?.toLowerCase().startsWith("application/json"))return fail("Content-Type must be application/json.",415);
 const user=actor(request);if(!user)return fail("Sign in with Barkalmo Account first.",401);
 const raw=await request.text().catch(()=>"");if(Buffer.byteLength(raw)>8000)return fail("Business profile request is too large.",413);
 let body:Record<string,unknown>;try{body=JSON.parse(raw);}catch{return fail("A valid JSON object is required.",400);}
 if(Object.keys(body).some(k=>!["slug","businessName","category","description"].includes(k)))return fail("Unsupported business profile fields.",400);
 const slug=typeof body.slug==="string"?body.slug.trim().toLowerCase():"";
 const name=typeof body.businessName==="string"?body.businessName.trim():"";
 const category=typeof body.category==="string"?body.category.trim():"";
 const description=typeof body.description==="string"?body.description.trim():"";
 if(!/^[a-z0-9](?:[a-z0-9-]{1,78}[a-z0-9])$/.test(slug)||name.length<2||name.length>140||category.length<2||category.length>80||description.length>4000)return fail("Business name, slug, category or description is invalid.",400);
 const client=await getConnectPool().connect();
 try{
  await client.query("begin");
  const created=await client.query(
   `insert into connect.business_profiles(owner_subject,slug,business_name,category,description,verification_state)
    values($1,$2,$3,$4,$5,'pending')
    returning id,slug,business_name as "businessName",category,description,verification_state as "verificationState"`,
   [user.centralSubject,slug,name,category,description]
  );
  const business=created.rows[0];
  await client.query(
   "insert into connect.business_staff(business_id,staff_subject,staff_role,granted_by_subject) values($1,$2,'owner',$2)",
   [business.id,user.centralSubject]
  );
  await client.query("commit");
  return NextResponse.json({business,notice:"Business profile created and queued for verification. It will be publicly discoverable after approval."},{status:201,headers:{"Cache-Control":"no-store"}});
 }catch(error){
  await client.query("rollback").catch(()=>{});
  const code=(error as {code?:string})?.code;
  return fail(code==="23505"?"That business address is already in use.":"Business profile could not be created.",code==="23505"?409:503);
 }finally{client.release();}
}
