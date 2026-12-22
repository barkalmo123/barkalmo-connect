import {NextRequest,NextResponse} from "next/server";
import {createCipheriv,createHash,randomBytes} from "node:crypto";
import {getConnectSessionCookieName,openConnectSession} from "@/lib/identity/session";
import {getConnectPool} from "@/lib/server/connect-database";
export const runtime="nodejs";export const dynamic="force-dynamic";
type Ctx={params:Promise<{provider:string}>};
const configs:Record<string,{tokenUrl:string;profileUrl:string;clientEnv:string;secretEnv:string}>={
 google:{tokenUrl:"https://oauth2.googleapis.com/token",profileUrl:"https://openidconnect.googleapis.com/v1/userinfo",clientEnv:"CONNECT_OAUTH_GOOGLE_CLIENT_ID",secretEnv:"CONNECT_OAUTH_GOOGLE_CLIENT_SECRET"},
 meta:{tokenUrl:"https://graph.facebook.com/v21.0/oauth/access_token",profileUrl:"https://graph.facebook.com/me?fields=id,name",clientEnv:"CONNECT_OAUTH_META_CLIENT_ID",secretEnv:"CONNECT_OAUTH_META_CLIENT_SECRET"},
 tiktok:{tokenUrl:"https://open.tiktokapis.com/v2/oauth/token/",profileUrl:"https://open.tiktokapis.com/v2/user/info/?fields=open_id,display_name,username",clientEnv:"CONNECT_OAUTH_TIKTOK_CLIENT_ID",secretEnv:"CONNECT_OAUTH_TIKTOK_CLIENT_SECRET"},
 x:{tokenUrl:"https://api.x.com/2/oauth2/token",profileUrl:"https://api.x.com/2/users/me?user.fields=name,username",clientEnv:"CONNECT_OAUTH_X_CLIENT_ID",secretEnv:"CONNECT_OAUTH_X_CLIENT_SECRET"}
};
function encrypt(value:string){const raw=process.env.CONNECT_OAUTH_ENCRYPTION_KEY||"";const key=/^[0-9a-f]{64}$/i.test(raw)?Buffer.from(raw,"hex"):Buffer.from(raw,"base64");if(key.length!==32)throw new Error("CONNECT_OAUTH_ENCRYPTION_KEY must be a 32-byte key");const iv=randomBytes(12),cipher=createCipheriv("aes-256-gcm",key,iv),data=Buffer.concat([cipher.update(value,"utf8"),cipher.final()]);return Buffer.concat([iv,cipher.getAuthTag(),data]);}
export async function GET(req:NextRequest,ctx:Ctx){
 const user=openConnectSession(req.cookies.get(getConnectSessionCookieName())?.value);if(!user)return NextResponse.redirect(new URL("/settings?social_link_error=sign_in",req.nextUrl.origin));
 const {provider}=await ctx.params,config=configs[provider],code=req.nextUrl.searchParams.get("code"),state=req.nextUrl.searchParams.get("state");
 if(!config||!code||!state)return NextResponse.redirect(new URL("/settings?social_link_error=invalid_callback",req.nextUrl.origin));
 const clientId=process.env[config.clientEnv],clientSecret=process.env[config.secretEnv];if(!clientId||!clientSecret)return NextResponse.redirect(new URL("/settings?social_link_error=provider_unconfigured",req.nextUrl.origin));
 try{
  const stateHash=createHash("sha256").update(state).digest("hex"),pool=getConnectPool();
  const consumed=await pool.query(`update connect.external_oauth_states set consumed_at=now() where state_hash=$1 and provider_key=$2 and profile_subject=$3 and consumed_at is null and expires_at>now() returning pkce_verifier,redirect_uri`,[stateHash,provider,user.centralSubject]);
  if(!consumed.rowCount)return NextResponse.redirect(new URL("/settings?social_link_error=state_expired",req.nextUrl.origin));
  const form=new URLSearchParams({grant_type:"authorization_code",code,redirect_uri:consumed.rows[0].redirect_uri,client_id:clientId,client_secret:clientSecret,code_verifier:consumed.rows[0].pkce_verifier});
  if(provider==="tiktok"){form.delete("client_id");form.set("client_key",clientId);}
  if(provider==="x"){form.delete("client_id");form.delete("client_secret");}
  let tokenResponse:Response;
  if(provider==="meta"){
   const tokenUrl=new URL(config.tokenUrl);tokenUrl.search=form.toString();tokenResponse=await fetch(tokenUrl,{headers:{Accept:"application/json"}});
  }else{
   const headers:Record<string,string>={"Content-Type":"application/x-www-form-urlencoded",Accept:"application/json"};
   if(provider==="x")headers.Authorization="Basic "+Buffer.from(clientId+":"+clientSecret).toString("base64");
   tokenResponse=await fetch(config.tokenUrl,{method:"POST",headers,body:form});
  }
  const token=await tokenResponse.json().catch(()=>({}));if(!tokenResponse.ok||typeof token.access_token!=="string")throw new Error("Provider token exchange failed");
  const profileResponse=await fetch(config.profileUrl,{headers:{Authorization:"Bearer "+token.access_token,Accept:"application/json"}});
  const profile=await profileResponse.json().catch(()=>({}));if(!profileResponse.ok)throw new Error("Provider profile lookup failed");
  const subject=provider==="google"?profile.sub:provider==="meta"?profile.id:provider==="tiktok"?profile.data?.user?.open_id:profile.data?.id;
  const handle=provider==="x"?profile.data?.username:provider==="tiktok"?profile.data?.user?.username:profile.name||profile.data?.user?.display_name||"";
  if(typeof subject!=="string"||!subject)throw new Error("Provider did not return a stable account identifier");
  const link=await pool.query(`insert into connect.external_identity_links(profile_subject,provider_key,provider_subject,provider_handle,profile_url,granted_scopes,connection_state)
   values($1,$2,$3,$4,null,$5,'active') on conflict(profile_subject,provider_key) do update set provider_subject=excluded.provider_subject,provider_handle=excluded.provider_handle,granted_scopes=excluded.granted_scopes,connection_state='active',updated_at=now() returning id`,[user.centralSubject,provider,subject,typeof handle==="string"?handle:null,typeof token.scope==="string"?token.scope.split(/[ ,]+/).filter(Boolean):[]]);
  await pool.query(`insert into connect.external_oauth_credentials(external_identity_id,access_token_ciphertext,refresh_token_ciphertext,token_type,expires_at)
   values($1,$2,$3,$4,case when $5::numeric is null then null else now()+($5::text||' seconds')::interval end)
   on conflict(external_identity_id) do update set access_token_ciphertext=excluded.access_token_ciphertext,refresh_token_ciphertext=coalesce(excluded.refresh_token_ciphertext,connect.external_oauth_credentials.refresh_token_ciphertext),token_type=excluded.token_type,expires_at=excluded.expires_at,updated_at=now()`,
   [link.rows[0].id,encrypt(token.access_token),typeof token.refresh_token==="string"?encrypt(token.refresh_token):null,token.token_type||"Bearer",Number.isFinite(Number(token.expires_in))?Number(token.expires_in):null]);
  return NextResponse.redirect(new URL("/settings?social_linked="+encodeURIComponent(provider)+"#account",req.nextUrl.origin));
 }catch{return NextResponse.redirect(new URL("/settings?social_link_error=connection_failed#account",req.nextUrl.origin));}
}
