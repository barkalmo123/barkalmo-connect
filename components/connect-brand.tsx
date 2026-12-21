import Link from "next/link";
import Image from "next/image";

export default function ConnectBrand({href="/community"}:{href?:string}){
 return <Link className="connect-brand" href={href} aria-label="Barkalmo Connect home">
  <Image src="/icon.svg" alt="" width={38} height={38} priority/>
  <span className="connect-brand-word" aria-label="Barkalmo Connect"><span>Barkalmo Connect</span></span>
 </Link>;
}
