import Link from "next/link";

export default function LoginPage() {
  return (
    <main className="login-shell">
      <section className="login-panel">
        <Link className="brand" href="/"><span className="brand-mark">b</span><span>Barkalmo <b>Connect</b></span></Link>
        <span className="login-eyebrow">ONE ACCOUNT · THE WHOLE BARKALMO WORLD</span>
        <h1>Sign in with your Barkalmo account.</h1>
        <p>Connect uses the existing Barkalmo Ecosystem Account Centre. Your account password, verification and recovery stay with Barkalmo; Connect does not create a separate password.</p>
        <a className="login-primary" href="/api/auth/barkalmo/start">Continue to Barkalmo Account Centre <span>↗</span></a>
        <p className="login-foot">You will return to Barkalmo Connect after secure sign-in. Your Connect profile and permissions remain separate from other Barkalmo products.</p>
        <Link className="login-back" href="/community">Return to community preview</Link>
      </section>
    </main>
  );
}
