import Link from "next/link";
import Image from "next/image";

export default function ConnectBrand({ href = "/community" }: { href?: string }) {
  return (
    <Link
      className="connect-brand connect-brand-clear"
      href={href}
      aria-label="Barkalmo Connect home"
    >
      <Image src="/icon.svg" alt="" width={48} height={48} priority />
      <span className="connect-brand-word-clear" aria-label="Barkalmo Connect">
        Barkalmo Connect
      </span>
      <style jsx global>{`
        .connect-brand-clear {
          display: inline-flex !important;
          align-items: center;
          flex: 0 0 auto;
          gap: 13px;
          width: max-content;
          max-width: 100%;
          min-width: max-content;
          padding: 4px 8px 4px 0;
          color: #071a38 !important;
          text-decoration: none;
          font-weight: 900;
          letter-spacing: -0.025em;
          opacity: 1 !important;
        }
        .connect-brand-clear img {
          display: block;
          width: 48px !important;
          height: 48px !important;
          flex: 0 0 48px;
          filter: none !important;
          opacity: 1 !important;
        }
        .connect-brand-word-clear {
          display: inline-block !important;
          flex: 0 0 auto;
          width: max-content;
          max-width: none !important;
          overflow: visible !important;
          white-space: nowrap;
          border: 0 !important;
          color: #071a38 !important;
          -webkit-text-fill-color: #071a38 !important;
          font-family: "Space Grotesk", ui-sans-serif, system-ui, sans-serif;
          font-size: clamp(18px, 2.5vw, 22px) !important;
          font-weight: 900 !important;
          line-height: 1.15;
          letter-spacing: -0.035em;
          text-shadow: none !important;
          filter: none !important;
          opacity: 1 !important;
          animation: none !important;
        }
        .connect-brand-word-clear::after {
          content: none !important;
        }
        @media (max-width: 380px) {
          .connect-brand-clear { gap: 9px; }
          .connect-brand-clear img {
            width: 42px !important;
            height: 42px !important;
            flex-basis: 42px;
          }
          .connect-brand-word-clear {
            font-size: 17px !important;
            letter-spacing: -0.04em;
          }
        }
      `}</style>
    </Link>
  );
}
