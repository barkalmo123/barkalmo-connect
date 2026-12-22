import {createHash,createHmac,randomUUID} from "node:crypto";
function hash(value:string){return createHash("sha256").update(value).digest("hex");}
function hmac(key:Buffer|string,value:string){return createHmac("sha256",key).update(value).digest();}
function encode(value:string){return encodeURIComponent(value).replace(/[!'()*]/g,c=>"%"+c.charCodeAt(0).toString(16).toUpperCase());}
export function createS3PresignedUrl(input:{method:"PUT"|"GET"|"DELETE";objectKey:string;contentType?:string;expiresSeconds?:number;now?:Date}){
 const endpoint=process.env.CONNECT_S3_ENDPOINT,region=process.env.CONNECT_S3_REGION,bucket=process.env.CONNECT_S3_BUCKET,access=process.env.CONNECT_S3_ACCESS_KEY_ID,secret=process.env.CONNECT_S3_SECRET_ACCESS_KEY;
 if(!endpoint||!region||!bucket||!access||!secret)throw new Error("Connect media storage is not configured.");
 const base=new URL(endpoint);if(base.protocol!=="https:"&&process.env.NODE_ENV==="production")throw new Error("Connect media endpoint must use HTTPS.");
 const now=input.now??new Date(),stamp=now.toISOString().replace(/[:-]|\.\d{3}/g,""),date=stamp.slice(0,8),scope=date+"/"+region+"/s3/aws4_request";
 const keyPath=input.objectKey.split("/").map(encode).join("/");
 const path=(base.pathname.replace(/\/$/,"")+"/"+encode(bucket)+"/"+keyPath).replace(/\/+/g,"/");
 const host=base.host,expires=Math.max(1,Math.min(input.expiresSeconds??300,900));
 const params:Record<string,string>={"X-Amz-Algorithm":"AWS4-HMAC-SHA256","X-Amz-Credential":access+"/"+scope,"X-Amz-Date":stamp,"X-Amz-Expires":String(expires),"X-Amz-SignedHeaders":input.contentType?"content-type;host":"host"};
 
 const canonicalQuery=Object.keys(params).sort().map(k=>encode(k)+"="+encode(params[k])).join("&");
 const canonicalHeaders=(input.contentType?"content-type:"+input.contentType+"\n":"")+"host:"+host+"\n";
 const canonicalRequest=[input.method,path,canonicalQuery,canonicalHeaders,(input.contentType?"content-type;host":"host"),"UNSIGNED-PAYLOAD"].join("\n");
 const stringToSign=["AWS4-HMAC-SHA256",stamp,scope,hash(canonicalRequest)].join("\n");
 const dateKey=hmac("AWS4"+secret,date),regionKey=hmac(dateKey,region),serviceKey=hmac(regionKey,"s3"),signingKey=hmac(serviceKey,"aws4_request");
 const signature=createHmac("sha256",signingKey).update(stringToSign).digest("hex");
 return {url:base.origin+path+"?"+canonicalQuery+"&X-Amz-Signature="+signature,expiresAt:new Date(now.getTime()+expires*1000).toISOString(),headers:input.contentType?{"Content-Type":input.contentType}:{}};
}
export function newMediaObjectKey(){return "uploads/"+randomUUID();}
