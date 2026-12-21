import Link from "next/link";
import Image from "next/image";

export default function ConnectBrand({ href = "/community" }: { href?: string }) {
  return (
    <>
      <Link
        className="connect-brand connect-brand-clear"
        href={href}
        aria-label="Barkalmo Connect home"
      >
        <Image src="/icon.svg" alt="" width={42} height={42} priority />
        <span className="connect-brand-word-clear" aria-label="Barkalmo Connect">
          <span>Barkalmo Connect</span>
        </span>
      </Link>
      <style jsx global>{`
        .connect-brand-clear {
          display: inline-flex;
          align-items: center;
          gap: 11px;
          min-width: 0;
          max-width: 100%;
          color: #122447 !important;
          text-decoration: none;
          font-weight: 900;
          letter-spacing: -0.025em;
        }
        .connect-brand-clear img {
          width: 42px;
          height: 42px;
          flex: 0 0 42px;
          filter: none !important;
          opacity: 1 !important;
        }
        .connect-brand-word-clear {
          display: inline-block;
          position: relative;
          max-width: none !important;
          overflow: visible !important;
          white-space: nowrap;
          border: 0 !important;
          color: #122447 !important;
          font-family: "Space Grotesk", ui-sans-serif, system-ui, sans-serif;
          font-size: clamp(14px, 2.1vw, 18px);
          font-weight: 800;
          line-height: 1.2;
          letter-spacing: -0.045em;
          text-shadow: none !important;
          filter: none !important;
          opacity: 1 !important;
        }
        .connect-brand-word-clear > span {
          display: inline-block;
          max-width: none !important;
          overflow: visible !important;
          white-space: nowrap;
          color: #122447 !important;
          background: none !important;
          -webkit-text-fill-color: #122447 !important;
          clip-path: inset(0 100% 0 0);
          animation: connect-wordmark-reveal 1.7s steps(18, end) 0.15s forwards;
        }
        @keyframes connect-wordmark-reveal {
          to { clip-path: inset(0 0 0 0); }
        }
        @media (prefers-reduced-motion: reduce) {
          .connect-brand-word-clear > span {
            clip-path: none;
            animation: none;
          }
        }
        @media (max-width: 380px) {
          .connect-brand-clear { gap: 8px; }
          .connect-brand-clear img {
            width: 36px;
            height: 36px;
            flex-basis: 36px;
          }
          .connect-brand-word-clear { font-size: 14px; }
        }
      `}</style>
    </>
  );
}
