import {NextRequest,NextResponse} from "next/server";
import {getConnectSessionCookieName,openConnectSession} from "@/lib/identity/session";
import {getConnectPool} from "@/lib/server/connect-database";
export const runtime="nodejs";
export const dynamic="force-dynamic";
type Context={params:Promise<{businessId:string}>};
const UUID=/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const fail=(message:string,status:number)=>NextResponse.json({error:message},{status,headers:{"Cache-Control":"no-store",Vary:"Cookie, Origin"}});
export async function GET(request:NextRequest,context:Context){
 const user=openConnectSession(request.cookies.get(getConnectSessionCookieName())?.value);
 const {businessId}=await context.params;if(!UUID.test(businessId))return fail("Business ID is invalid.",400);
 try{
  const result=await getConnectPool().query(
   `select i.id,i.name,i.description,i.currency,i.price_minor as "priceMinor",
      i.availability,i.destination_url as "destinationUrl",i.updated_at as "updatedAt"
    from connect.business_catalog_items i join connect.business_profiles b on b.id=i.business_id
    where i.business_id=$1::uuid and i.availability<>'discontinued'
      and (b.verification_state='verified' or exists(
        select 1 from connect.business_staff s where s.business_id=b.id and s.staff_subject=$2))
    order by i.updated_at desc limit 100`,
   [businessId,user?.centralSubject??null]
  );
  return NextResponse.json({items:result.rows},{headers:{"Cache-Control":"no-store",Vary:"Cookie"}});
 }catch{return fail("Business catalogue is unavailable.",503);}
}
export async function POST(request:NextRequest,context:Context){
 if(request.headers.get("origin")!==request.nextUrl.origin)return fail("Catalogue changes must originate from Connect.",403);
 if(!request.headers.get("content-type")?.toLowerCase().startsWith("application/json"))return fail("Content-Type must be application/json.",415);
 const user=openConnectSession(request.cookies.get(getConnectSessionCookieName())?.value);if(!user)return fail("Sign in with Barkalmo Account first.",401);
 const {businessId}=await context.params;if(!UUID.test(businessId))return fail("Business ID is invalid.",400);
 const body=await request.json().catch(()=>null) as Record<string,unknown>|null;
 if(Object.keys(body||{}).some(k=>!["name","description","currency","priceMinor","destinationUrl"].includes(k)))return fail("Unsupported catalogue fields.",400);
 const name=typeof body?.name==="string"?body.name.trim():"";
 const description=typeof body?.description==="string"?body.description.trim():"";
 const currency=typeof body?.currency==="string"?body.currency.toUpperCase():null;
 const price=typeof body?.priceMinor==="number"?body.priceMinor:null;
 const destination=typeof body?.destinationUrl==="string"?body.destinationUrl.trim():null;
 if(name.length<2||name.length>160||description.length>4000
   ||((currency===null)!==(price===null))
   ||(currency!==null&&!/^[A-Z]{3}$/.test(currency))
   ||(price!==null&&(!Number.isSafeInteger(price)||price<0)))return fail("Catalogue item details or price are invalid.",400);
 if(destination){try{const url=new URL(destination);if(url.protocol!=="https:"||destination.length>2000)return fail("Destination links must use HTTPS.",400);}catch{return fail("Destination URL is invalid.",400);}}
 try{
  const result=await getConnectPool().query(
   `insert into connect.business_catalog_items(business_id,name,description,currency,price_minor,destination_url)
    select $1::uuid,$3,$4,$5,$6,$7 where exists(
      select 1 from connect.business_staff s where s.business_id=$1::uuid and s.staff_subject=$2
        and s.staff_role in ('owner','admin','editor'))
    returning id,name,description,currency,price_minor as "priceMinor",availability,destination_url as "destinationUrl"`,
   [businessId,user.centralSubject,name,description,currency,price,destination]
  );
  if(!result.rowCount)return fail("Only business owners, administrators and editors may add catalogue items.",403);
  return NextResponse.json({item:result.rows[0]},{status:201,headers:{"Cache-Control":"no-store"}});
 }catch{return fail("Catalogue item could not be saved.",503);}
}
