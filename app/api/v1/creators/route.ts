import {NextRequest,NextResponse} from "next/server";
import {getConnectPool} from "@/lib/server/connect-database";
export const runtime="nodejs";export const dynamic="force-dynamic";
export async function GET(_req:NextRequest){
 try{
  const r=await getConnectPool().query(`select c.creator_subject as "creatorSubject",c.public_name as "publicName",c.biography,p.handle,p.display_name as "displayName"
   from connect.creator_profiles c join connect.profiles p on p.central_subject=c.creator_subject
   where c.monetization_state='enabled' and p.visibility='public' order by c.created_at desc limit 100`);
  return NextResponse.json({creators:r.rows},{headers:{"Cache-Control":"public,max-age=60"}});
 }catch{return NextResponse.json({error:"Creator directory is unavailable."},{status:503});}
}
