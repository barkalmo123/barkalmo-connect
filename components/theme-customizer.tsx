"use client";

import { useEffect, useState } from "react";

const themes = [
  { id: "barkalmo", name: "Barkalmo Blue", accent: "#315fce", soft: "#e9efff", cyan: "#24aaa8", description: "Balanced blue and teal on a soft neutral background." },
  { id: "teal", name: "Ocean Teal", accent: "#087f83", soft: "#e3f5f3", cyan: "#22aaa3", description: "A calmer teal-led palette." },
  { id: "violet", name: "Indigo Violet", accent: "#6550c8", soft: "#efebff", cyan: "#8b75e8", description: "A creative violet accent." },
  { id: "amber", name: "Warm Amber", accent: "#a76516", soft: "#fff2df", cyan: "#d18a32", description: "A warm, understated accent." },
] as const;

type ThemeId = typeof themes[number]["id"];

function applyTheme(id: ThemeId) {
  const theme = themes.find(item => item.id === id) ?? themes[0];
  const root = document.documentElement;
  root.dataset.connectTheme = theme.id;
  root.style.setProperty("--connect-accent", theme.accent);
  root.style.setProperty("--connect-accent-soft", theme.soft);
  root.style.setProperty("--connect-accent-cyan", theme.cyan);
}

export default function ThemeCustomizer() {
  const [selected, setSelected] = useState<ThemeId>("barkalmo");
  const [ready, setReady] = useState(false);

  useEffect(() => {
    try {
      const saved = window.localStorage.getItem("barkalmo-connect-theme") as ThemeId | null;
      if (saved && themes.some(theme => theme.id === saved)) setSelected(saved);
      applyTheme(saved && themes.some(theme => theme.id === saved) ? saved : "barkalmo");
    } catch {
      applyTheme("barkalmo");
    }
    setReady(true);
  }, []);

  function choose(id: ThemeId) {
    setSelected(id);
    applyTheme(id);
    try { window.localStorage.setItem("barkalmo-connect-theme", id); } catch { /* Theme remains active for this session. */ }
  }

  return <section className="theme-customizer-card" aria-labelledby="connect-theme-heading">
    <span className="rail-eyebrow">APPEARANCE</span>
    <h2 id="connect-theme-heading">Make Connect feel like yours.</h2>
    <p>Choose a coordinated accent palette. Text, surfaces and contrast stay tuned for readability.</p>
    <div className="theme-options">
      {themes.map(theme => <button key={theme.id} type="button" className={selected === theme.id ? "theme-option selected" : "theme-option"} onClick={() => choose(theme.id)} aria-pressed={selected === theme.id}>
        <span className="theme-swatches"><i style={{ background: theme.accent }}/><i style={{ background: theme.cyan }}/><i style={{ background: theme.soft }}/></span>
        <span className="theme-option-copy"><b>{theme.name}</b><small>{theme.description}</small></span>
        <span className="theme-check" aria-hidden="true">{selected === theme.id ? "✓" : ""}</span>
      </button>)}
    </div>
    <p className="theme-storage-note">{ready ? "Your theme is saved on this device and applied across Connect pages in this browser." : "Loading your appearance preference…"}</p>
  </section>;
}
