import sharp from "sharp";

const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="1024" height="1024" viewBox="0 0 1024 1024">
  <defs>
    <linearGradient id="bg" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0" stop-color="#2878ff"/>
      <stop offset="1" stop-color="#16c7b7"/>
    </linearGradient>
  </defs>
  <rect width="1024" height="1024" rx="220" fill="#101c35"/>
  <rect x="92" y="92" width="840" height="840" rx="190" fill="url(#bg)"/>
  <path d="M330 250h190c174 0 264 74 264 202 0 77-39 133-109 165 92 25 143 88 143 177 0 145-111 230-298 230H330V250zm156 139v172h46c67 0 99-28 99-86 0-57-34-86-102-86h-43zm0 306v190h70c75 0 111-31 111-95 0-63-39-95-116-95h-65z" fill="#fff" transform="translate(0 -110) scale(.88 .88) translate(70 80)"/>
</svg>`;
await sharp(Buffer.from(svg)).resize(1024, 1024).png().toFile("src-tauri/icon-source.png");
