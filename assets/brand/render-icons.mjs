// Renders the Kash Wallet mark (gold K with a superscript +) into every icon asset the app needs.
import { Resvg } from '@resvg/resvg-js';
import { writeFileSync, mkdirSync } from 'node:fs';

const out = process.argv[2] ?? './out';
mkdirSync(out, { recursive: true });

const GOLD = `
  <linearGradient id="gold" gradientUnits="userSpaceOnUse" x1="250" y1="180" x2="800" y2="820">
    <stop offset="0" stop-color="#FBE3A0"/>
    <stop offset="0.45" stop-color="#EDBE4F"/>
    <stop offset="1" stop-color="#B9801A"/>
  </linearGradient>
  <linearGradient id="shine" gradientUnits="userSpaceOnUse" x1="0" y1="200" x2="0" y2="800">
    <stop offset="0" stop-color="#FFF6D8" stop-opacity="0.55"/>
    <stop offset="0.5" stop-color="#FFF6D8" stop-opacity="0"/>
  </linearGradient>`;

/** The K+ mark in a 1024 box, centred on (512,512). `fill` is a paint for the strokes. */
const mark = (fill, withShine = true) => `
  <g fill="none" stroke-linecap="round" stroke-linejoin="round" transform="translate(-38 20)">
    <g stroke="${fill}" stroke-width="112">
      <path d="M332 300 V724"/>
      <path d="M622 300 L392 512 L640 724"/>
    </g>
    ${withShine ? `<g stroke="url(#shine)" stroke-width="112"><path d="M332 300 V724"/><path d="M622 300 L392 512 L640 724"/></g>` : ''}
    <g stroke="${fill}" stroke-width="46">
      <path d="M790 164 V280"/>
      <path d="M732 222 H848"/>
    </g>
  </g>`;

const bg = `
  <radialGradient id="bg" cx="0.38" cy="0.3" r="0.95">
    <stop offset="0" stop-color="#2A1F0C"/>
    <stop offset="0.55" stop-color="#140F07"/>
    <stop offset="1" stop-color="#090806"/>
  </radialGradient>`;

const svg = (body, defs = '') => `<svg xmlns="http://www.w3.org/2000/svg" width="1024" height="1024" viewBox="0 0 1024 1024"><defs>${GOLD}${defs}</defs>${body}</svg>`;
/** Scale the mark about the centre so it fits Android's adaptive-icon safe zone. */
const scaled = (s, inner) => `<g transform="translate(512 512) scale(${s}) translate(-512 -512)">${inner}</g>`;

const files = {
  // iOS / store icon: full square, the OS rounds the corners
  'icon.png': svg(`<rect width="1024" height="1024" fill="url(#bg)"/>${scaled(0.86, mark('url(#gold)'))}`, bg),
  // Android adaptive icon layers: launchers crop to a circle/squircle inside the middle ~66%
  'android-icon-background.png': svg(`<rect width="1024" height="1024" fill="url(#bg)"/>`, bg),
  'android-icon-foreground.png': svg(scaled(0.7, mark('url(#gold)'))),
  'android-icon-monochrome.png': svg(scaled(0.7, mark('#FFFFFF', false))),
  // splash: the mark alone on the app background colour
  'splash-icon.png': svg(scaled(0.9, mark('url(#gold)'))),
  'logo.png': svg(scaled(0.9, mark('url(#gold)'))),
};
for (const [name, s] of Object.entries(files)) {
  writeFileSync(`${out}/${name}`, new Resvg(s, { fitTo: { mode: 'width', value: 1024 } }).render().asPng());
}
writeFileSync(`${out}/favicon.png`, new Resvg(files['icon.png'], { fitTo: { mode: 'width', value: 48 } }).render().asPng());
// preview: the icon as a launcher would show it (circle and rounded square), for checking by eye
const preview = `<svg xmlns="http://www.w3.org/2000/svg" width="1100" height="520" viewBox="0 0 1100 520"><defs>${GOLD}${bg}
  <clipPath id="c"><circle cx="512" cy="512" r="512"/></clipPath><clipPath id="r"><rect width="1024" height="1024" rx="230"/></clipPath></defs>
  <rect width="1100" height="520" fill="#2b2b2b"/>
  <g transform="translate(40 40) scale(0.43)" clip-path="url(#c)"><rect width="1024" height="1024" fill="url(#bg)"/>${scaled(0.7, mark('url(#gold)'))}</g>
  <g transform="translate(560 40) scale(0.43)" clip-path="url(#r)"><rect width="1024" height="1024" fill="url(#bg)"/>${scaled(0.86, mark('url(#gold)'))}</g>
  <g transform="translate(40 500) scale(0.43)"></g>
</svg>`;
writeFileSync(`${out}/preview.png`, new Resvg(preview, { fitTo: { mode: 'width', value: 1100 } }).render().asPng());
console.log('rendered', Object.keys(files).length + 1, 'assets to', out);
