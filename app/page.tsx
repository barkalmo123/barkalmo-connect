const highlights = [
  { icon: "◉", title: "Your social home", text: "Build your profile, share updates, follow people, and shape a feed that belongs to the Barkalmo community." },
  { icon: "▤", title: "Communities", text: "Bring people together around interests, projects, learning, and local conversations." },
  { icon: "✉", title: "Unified conversations", text: "A foundation for direct messages and community discussions, with privacy and safety built in." },
  { icon: "↗", title: "Social workspace", text: "Connect supported networks through official authorization and see exactly what each integration can do." }
];

const roadmap = ["Profiles and identity", "Native feed and publishing", "Communities and messaging", "Media and creator tools", "Official network integrations"];

export default function Home() {
  return (
    <main>
      <nav className="topbar">
        <a className="brand" href="/" aria-label="Barkalmo Connect home"><span className="brand-mark">b</span><span>Barkalmo <b>Connect</b></span></a>
        <div className="nav-links"><a href="/community">Community</a><a href="#features">Explore</a><a href="#roadmap">Roadmap</a><a href="#principles">Our promise</a></div>
        <a className="nav-cta" href="#start">Get started <span>↗</span></a>
      </nav>

      <section className="hero" id="start">
        <div className="hero-copy">
          <div className="eyebrow"><span className="pulse" /> THE SOCIAL WORLD, REIMAGINED</div>
          <h1>One account.<br /><span>One world.</span><br />More connected.</h1>
          <p className="hero-text">A new social home built around people, communities, and creativity — with your wider social world in one thoughtful workspace.</p>
          <div className="hero-actions"><a className="primary-btn" href="/community">Open community <span>→</span></a><a className="text-btn" href="#principles">What makes us different</a></div>
          <div className="hero-note"><span className="shield">◇</span> Your identity. Your choices. Your connections.</div>
        </div>
        <div className="orbit-wrap" aria-label="Illustration of connected communities">
          <div className="orbit orbit-one" /><div className="orbit orbit-two" /><div className="orbit orbit-three" />
          <div className="orbit-core"><span className="core-symbol">b</span><strong>Barkalmo</strong><small>CONNECT</small></div>
          <div className="node node-a"><span>◎</span><small>People</small></div>
          <div className="node node-b"><span>▦</span><small>Spaces</small></div>
          <div className="node node-c"><span>✧</span><small>Create</small></div>
          <div className="node node-d"><span>↗</span><small>Networks</small></div>
          <div className="orbit-caption">A connected experience,<br />built around you.</div>
        </div>
      </section>

      <section className="ticker"><span>CONNECT WITH PURPOSE</span><i /> <span>CREATE WITHOUT LIMITS</span><i /> <span>COMMUNITIES THAT MATTER</span><i /> <span>YOUR WORLD, TOGETHER</span></section>

      <section className="section" id="features">
        <div className="section-heading"><div><div className="eyebrow">A BETTER SOCIAL EXPERIENCE</div><h2>Everything starts<br />with <span>connection.</span></h2></div><p>Not just another place to post. A platform designed to bring your digital life closer together — while keeping you in control.</p></div>
        <div className="feature-grid">{highlights.map((item, index) => <article className="feature-card" key={item.title}><div className="feature-top"><span className="feature-icon">{item.icon}</span><span className="feature-number">0{index + 1}</span></div><h3>{item.title}</h3><p>{item.text}</p><span className="card-arrow">↗</span></article>)}</div>
      </section>

      <section className="promise" id="principles"><div className="promise-art"><div className="promise-ring"><span>BC</span></div><div className="floating-tag tag-one">Privacy first</div><div className="floating-tag tag-two">Official integrations</div><div className="floating-tag tag-three">Native by design</div></div><div className="promise-copy"><div className="eyebrow">BUILT ON TRUST</div><h2>Your connections.<br /><span>Your control.</span></h2><p>Barkalmo Connect is being built as an independent social network first. External services will connect only through their official APIs and the permissions they grant. No hidden scraping, no pretending an integration can do more than it can, and no paid services without approval.</p><ul><li><b>01</b> Transparent permissions and capabilities</li><li><b>02</b> Privacy and security from the foundation</li><li><b>03</b> No unapproved subscriptions or spending</li></ul></div></section>

      <section className="section roadmap" id="roadmap"><div className="eyebrow">THE BUILD JOURNEY</div><h2>Thoughtfully built.<br /><span>Step by step.</span></h2><div className="roadmap-list">{roadmap.map((item, index) => <div className="roadmap-item" key={item}><span>0{index + 1}</span><strong>{item}</strong><small>{index === 0 ? "Foundation" : "Planned phase"}</small><b>↗</b></div>)}</div></section>

      <footer><a className="brand" href="/"><span className="brand-mark">b</span><span>Barkalmo <b>Connect</b></span></a><p>One Account. One World. Connected.</p><small>© {new Date().getFullYear()} Barkalmo Connect. An independent Barkalmo project.</small></footer>
    </main>
  );
}
