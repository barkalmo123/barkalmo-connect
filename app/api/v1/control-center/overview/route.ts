import {NextRequest,NextResponse} from "next/server";
import {getConnectSessionCookieName,openConnectSession,hasConnectCapability} from "@/lib/identity/session";
import {getConnectPool} from "@/lib/server/connect-database";
export const runtime="nodejs";
export const dynamic="force-dynamic";
const fail=(message:string,status:number)=>NextResponse.json({error:message},{status,headers:{"Cache-Control":"no-store",Vary:"Cookie"}});
export async function GET(request:NextRequest){
 const actor=openConnectSession(request.cookies.get(getConnectSessionCookieName())?.value);
 if(!actor||!hasConnectCapability(actor,"connect:workspace:read"))return fail("Central Connect workspace authority is required.",403);
 try{
  const pool=getConnectPool();
  const [accounts,posts,communities,pages,memberships,reports,messages,delegates,media,cases,appeals,decisions,notifications,connections,realtime,stories,events,businesses,liveRooms,projects,creators,exports,devices]=await Promise.all([
   pool.query("select count(*)::int as total from connect.profiles"),
   pool.query("select count(*)::int as total from connect.posts"),
   pool.query("select count(*)::int as total from connect.groups"),
   pool.query("select count(*)::int as total from connect.pages"),
   pool.query("select count(*)::int as total from connect.group_memberships where membership_state='active'"),
   pool.query("select count(*)::int as total from connect.moderation_reports"),
   pool.query("select count(*)::int as total from connect.messages"),
   pool.query("select count(*)::int as total from connect.resource_admin_grants where revoked_at is null and (expires_at is null or expires_at>now())"),
   pool.query("select count(*)::int as total from connect.media_assets"),
   pool.query("select count(*)::int as total from connect.trust_cases"),
   pool.query("select count(*)::int as total from connect.trust_appeals"),
   pool.query("select count(*)::int as total from connect.trust_decisions"),
   pool.query("select count(*)::int as total from connect.notifications"),
   pool.query("select count(*)::int as total from connect.provider_connections"),
   pool.query("select count(*)::int as total from connect.realtime_events"),\n   pool.query("select count(*)::int as total from connect.stories"),\n   pool.query("select count(*)::int as total from connect.events"),\n   pool.query("select count(*)::int as total from connect.business_profiles"),\n   pool.query("select count(*)::int as total from connect.live_rooms"),\n   pool.query("select count(*)::int as total from connect.collaboration_projects"),\n   pool.query("select count(*)::int as total from connect.creator_profiles"),\n   pool.query("select count(*)::int as total from connect.data_export_requests"),\n   pool.query("select count(*)::int as total from connect.device_installations")
  ]);
  const counts={accounts:accounts.rows[0].total,posts:posts.rows[0].total,communities:communities.rows[0].total,pages:pages.rows[0].total,activeMemberships:memberships.rows[0].total,moderationReports:reports.rows[0].total,messages:messages.rows[0].total,activeDelegatedAuthorities:delegates.rows[0].total,mediaAssets:media.rows[0].total,trustCases:cases.rows[0].total,trustAppeals:appeals.rows[0].total,trustDecisions:decisions.rows[0].total,notifications:notifications.rows[0].total,providerConnections:connections.rows[0].total,realtimeEvents:realtime.rows[0].total,stories:stories.rows[0].total,events:events.rows[0].total,businessProfiles:businesses.rows[0].total,liveRooms:liveRooms.rows[0].total,collaborationProjects:projects.rows[0].total,creatorProfiles:creators.rows[0].total,dataExportRequests:exports.rows[0].total,deviceRegistrations:devices.rows[0].total};
  return NextResponse.json({workspace:"Barkalmo Connect",generatedAt:new Date().toISOString(),authority:{centralSuperadmin:actor.isSuperAdmin===true,roles:actor.roles||[],capabilities:actor.capabilities||[]},counts,controls:{accounts:hasConnectCapability(actor,"connect:accounts:manage"),contentModeration:hasConnectCapability(actor,"connect:content:moderate"),contentReview:hasConnectCapability(actor,"connect:content:moderate"),businessVerification:actor.isSuperAdmin===true,communities:hasConnectCapability(actor,"connect:communities:manage"),pages:hasConnectCapability(actor,"connect:pages:manage"),authorities:hasConnectCapability(actor,"connect:authorities:manage"),security:hasConnectCapability(actor,"connect:security:manage"),analytics:hasConnectCapability(actor,"connect:analytics:read"),workspace:hasConnectCapability(actor,"connect:workspace:manage")}},{headers:{"Cache-Control":"no-store",Vary:"Cookie"}});
 }catch{return fail("Connect workspace monitoring is temporarily unavailable.",503);}
}