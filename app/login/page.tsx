import Link from "next/link";

export default function LoginPage() {
  const enabled = process.env.CONNECT_SSO_ENABLED === "true";
  return (
    <main className="login-shell">
      <section className="login-panel">
        <Link className="brand" href="/"><span className="brand-mark">b</span><span>Barkalmo <b>Connect</b></span></Link>
        <span className="login-eyebrow">ONE ACCOUNT · THE WHOLE BARKALMO WORLD</span>
        <h1>Sign in with your Barkalmo account.</h1>
        <p>Connect uses the existing Barkalmo Ecosystem Account Centre. Your account password, verification and recovery stay with Barkalmo; Connect does not create a separate password.</p>
        {enabled ? (
          <a className="login-primary" href="/api/auth/barkalmo/start">Continue to Barkalmo Account Centre <span>↗</span></a>
        ) : (
          <div className="login-pending" role="status">
            <b>Account Centre connection is being activated.</b>
            <span>The Connect sign-in flow is prepared, but the central account API still needs its next successful deployment. You can explore the interactive preview in the meantime.</span>
          </div>
        )}
        <p className="login-foot">You will return to Barkalmo Connect after secure sign-in. Your Connect profile and permissions remain separate from other Barkalmo products.</p>
        <Link className="login-back" href="/community">Return to community preview</Link>
      </section>
    </main>
  );
}
