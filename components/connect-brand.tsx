import Link from "next/link";

export default function ConnectBrand({href="/community"}:{href?:string}){
 return <Link className="connect-brand" href={href} aria-label="Barkalmo Connect home">
  <img src="/icon.svg" alt="" width="38" height="38"/>
  <span className="connect-brand-word" aria-label="Barkalmo Connect"><span>Barkalmo Connect</span></span>
 </Link>;
}
