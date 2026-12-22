import {NextRequest,NextResponse} from "next/server";
import {createHash,randomBytes} from "node:crypto";
import {getConnectSessionCookieName,openConnectSession} from "@/lib/identity/session";
import {getConnectPool} from "@/lib/server/connect-database";
export const runtime="nodejs";export const dynamic="force-dynamic";
type Ctx={params:Promise<{provider:string}>};
const providers:Record<string,{authorize:string;scopes:string[];clientEnv:string;secretEnv:string}>={
 google:{authorize:"https://accounts.google.com/o/oauth2/v2/auth",scopes:["openid","email","profile"],clientEnv:"CONNECT_OAUTH_GOOGLE_CLIENT_ID",secretEnv:"CONNECT_OAUTH_GOOGLE_CLIENT_SECRET"},
 meta:{authorize:"https://www.facebook.com/v21.0/dialog/oauth",scopes:["public_profile","email","pages_show_list","pages_manage_posts","instagram_basic","instagram_content_publish"],clientEnv:"CONNECT_OAUTH_META_CLIENT_ID",secretEnv:"CONNECT_OAUTH_META_CLIENT_SECRET"},
 tiktok:{authorize:"https://www.tiktok.com/v2/auth/authorize/",scopes:["user.info.basic","video.publish"],clientEnv:"CONNECT_OAUTH_TIKTOK_CLIENT_ID",secretEnv:"CONNECT_OAUTH_TIKTOK_CLIENT_SECRET"},
 x:{authorize:"https://x.com/i/oauth2/authorize",scopes:["users.read","tweet.read","tweet.write","offline.access"],clientEnv:"CONNECT_OAUTH_X_CLIENT_ID",secretEnv:"CONNECT_OAUTH_X_CLIENT_SECRET"}
};
export async function GET(req:NextRequest,ctx:Ctx){
 const user=openConnectSession(req.cookies.get(getConnectSessionCookieName())?.value);if(!user)return NextResponse.json({error:"Sign in first."},{status:401});
 const {provider}=await ctx.params,config=providers[provider];if(!config)return NextResponse.json({error:"Unsupported social provider."},{status:404});
 const clientId=process.env[config.clientEnv];if(!clientId||!process.env[config.secretEnv])return NextResponse.json({error:provider+" OAuth credentials are not configured."},{status:503});
 const redirectUri=new URL("/api/v1/integrations/oauth/"+provider+"/callback",req.nextUrl.origin).toString(),state=randomBytes(32).toString("base64url"),verifier=randomBytes(48).toString("base64url"),challenge=createHash("sha256").update(verifier).digest("base64url");
 try{
  await getConnectPool().query("insert into connect.external_oauth_states(profile_subject,provider_key,state_hash,pkce_verifier,redirect_uri,expires_at) values($1,$2,$3,$4,$5,now()+interval '10 minutes')",[user.centralSubject,provider,createHash("sha256").update(state).digest("hex"),verifier,redirectUri]);
  const url=new URL(config.authorize);url.searchParams.set("client_id",clientId);url.searchParams.set("redirect_uri",redirectUri);url.searchParams.set("response_type","code");url.searchParams.set("scope",config.scopes.join(" "));url.searchParams.set("state",state);url.searchParams.set("code_challenge",challenge);url.searchParams.set("code_challenge_method","S256");
  if(provider==="google")url.searchParams.set("access_type","offline");
  if(provider==="tiktok"){url.searchParams.delete("client_id");url.searchParams.set("client_key",clientId);}
  return NextResponse.redirect(url);
 }catch{return NextResponse.json({error:"Could not start secure social authorization."},{status:503});}
}
