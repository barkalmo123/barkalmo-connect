import Link from "next/link";

export const dynamic = "force-dynamic";
export const metadata = { title: "Trust & Safety Console | Barkalmo Connect" };

export default function TrustSafetyConsolePage() {
  return (
    <main className="social-shell">
      <section className="messages-page">
        <div className="messages-title">
          <div>
            <span className="feed-kicker">BARKALMO CONNECT · PRIVILEGED OPERATIONS</span>
            <h1>Trust &amp; Safety Console</h1>
            <p>Case investigation, account protection, enforcement approvals and appeals.</p>
          </div>
        </div>
        <div className="messages-preview-note">
          <b>Console locked — authorization is not configured</b>
          <span>
            No case data or moderation controls are exposed here. Access requires a verified
            Barkalmo Central Account session, server-verified Superadmin or delegated-manager
            permissions, step-up MFA and the live Trust &amp; Safety persistence adapter.
          </span>
        </div>
        <div className="settings-card">
          <h2>Protected operational areas</h2>
          <ul className="trust-list">
            <li>Incoming reports and automated risk-review summaries</li>
            <li>Evidence provenance, integrity and restricted-access history</li>
            <li>Manager assignments with case scope, permissions and expiry</li>
            <li>Human decisions and Superadmin approval for high-impact sanctions</li>
            <li>Account suspension, termination and lifecycle requests</li>
            <li>Independent appeals, reversals and immutable audit events</li>
          </ul>
          <p className="security-note">
            Automated findings are recommendations, not proof. Permanent account actions
            cannot be initiated by an automated model or a report-count threshold.
          </p>
          <Link href="/settings" className="trust-primary-link">Return to Account &amp; Trust Centre ↗</Link>
        </div>
      </section>
    </main>
  );
}
