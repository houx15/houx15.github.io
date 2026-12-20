// Bespoke 1.6px sepia-ink hand-drawn SVG icon library for /lab/house/
// Zero emoji codepoints anywhere in UI, HUD, dock, widgets, or collection journal.

const SVG_ATTRS = 'viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.65" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false" class="house-svg-ico"';

const PATHS = {
  journal: '<path d="M3.5 4.5c2.2-.8 4.5-.6 6.5.6 2-1.2 4.3-1.4 6.5-.6v11c-2.2-.7-4.5-.5-6.5.7-2-1.2-4.3-1.4-6.5-.7z"/><path d="M10 5.2v10.9"/><path d="M5.5 8h2.5M5.5 10.8h2.5M12 8h2.5M12 10.8h2.5"/>',
  soundOff: '<path d="M3.5 7.8h3l4.2-3.4v11.2L6.5 12.2h-3z"/><path d="M13.5 7.8l3.6 4.4M17.1 7.8l-3.6 4.4"/>',
  soundOn: '<path d="M3.5 7.8h3l4.2-3.4v11.2L6.5 12.2h-3z"/><path d="M13.5 7.2a3.8 3.8 0 0 1 0 5.6"/><path d="M15.8 5.2a6.6 6.6 0 0 1 0 9.6"/>',
  door: '<path d="M5 17V5.5a3.5 3.5 0 0 1 3.5-3.5h3A3.5 3.5 0 0 1 15 5.5V17"/><path d="M3 17h14"/><circle cx="12.2" cy="10.5" r="0.9" fill="currentColor"/>',
  spark: '<path d="M10 2.5l1.7 5.1 5.1 1.7-5.1 1.7-1.7 5.1-1.7-5.1-5.1-1.7 5.1-1.7z"/>',
  check: '<path d="M4.2 10.5l3.8 3.8 7.8-8.2"/>',
  hint: '<path d="M10 3a5 5 0 0 1 3.2 8.8c-.7.6-1.2 1.4-1.2 2.2H8c0-.8-.5-1.6-1.2-2.2A5 5 0 0 1 10 3z"/><path d="M8.2 16.5h3.6"/>',
  returnBack: '<path d="M8 5L3.5 9.5 8 14"/><path d="M4 9.5h8.5a4 4 0 0 1 0 8H10"/>',

  // 16 physical container types
  box: '<path d="M10 2.8l6.5 3.4v7.6L10 17.2l-6.5-3.4V6.2z"/><path d="M3.5 6.2L10 9.6l6.5-3.4"/><path d="M10 9.6v7.6"/><path d="M6.8 4.5l6.4 3.4"/>',
  drawer: '<rect x="3" y="4.5" width="14" height="11" rx="1.8"/><path d="M3 10h14"/><circle cx="10" cy="7.3" r="0.8" fill="currentColor"/><circle cx="10" cy="12.8" r="0.8" fill="currentColor"/>',
  book: '<path d="M4.5 3.5h10a1.5 1.5 0 0 1 1.5 1.5v11.5H6a2 2 0 0 1-2-2V5a1.5 1.5 0 0 1 .5-1.5z"/><path d="M4.5 14h11.5"/><path d="M8 3.5v5l1.6-1.1L11.2 8.5v-5"/>',
  jar: '<path d="M7 3.5h6v2H7z"/><rect x="5" y="5.5" width="10" height="11" rx="2.6"/><path d="M8 13c0-2 1.8-3.4 4-3.6-.2 2.2-1.6 3.6-4 3.6z"/>',
  envelope: '<rect x="2.8" y="4.8" width="14.4" height="10.4" rx="1.6"/><path d="M3.2 5.5L10 10.6l6.8-5.1"/><circle cx="10" cy="10.4" r="1.4" fill="currentColor"/>',
  locker: '<rect x="5" y="2.5" width="10" height="15" rx="1.4"/><path d="M7.5 5.5h5M7.5 7.5h5"/><circle cx="12.5" cy="10.5" r="0.9" fill="currentColor"/>',
  tv: '<rect x="3" y="6" width="14" height="10.5" rx="1.8"/><path d="M7 3l3 3 3-3"/><rect x="5" y="8" width="7.5" height="6.5" rx="0.8"/><circle cx="14.6" cy="9.5" r="0.7" fill="currentColor"/><circle cx="14.6" cy="12.2" r="0.7" fill="currentColor"/>',
  gashapon: '<circle cx="10" cy="7.5" r="4.8"/><path d="M6.2 11.5h7.6l1 5.5H5.2z"/><circle cx="10" cy="14.2" r="1.2"/><circle cx="8.5" cy="7.2" r="1" fill="currentColor"/><circle cx="11.5" cy="8.2" r="1" fill="currentColor"/>',
  scroll: '<path d="M6 4.5h9a2 2 0 0 1 0 4H6a2 2 0 0 1 0-4z"/><path d="M6 8.5v6a2 2 0 0 0 2 2h7"/><path d="M8 8.5v7"/>',
  'tape-deck': '<rect x="2.8" y="5" width="14.4" height="10" rx="1.8"/><circle cx="6.8" cy="10" r="2.2"/><circle cx="13.2" cy="10" r="2.2"/><path d="M6.8 7.8h6.4"/>',
  'time-machine': '<circle cx="10" cy="10" r="6.8"/><path d="M10 6v4l2.8 1.8"/><path d="M10 2v1.2M10 16.8V18M2 10h1.2M16.8 10H18"/>',
  map: '<path d="M3 5.2l4.6-1.7 4.8 1.7 4.6-1.7v11.3l-4.6 1.7-4.8-1.7L3 16.5z"/><path d="M7.6 3.5v11.3M12.4 5.2v11.3"/>',
  board: '<rect x="3" y="4" width="14" height="12" rx="1.4"/><rect x="5.2" y="6.4" width="3.8" height="3.4"/><rect x="11" y="9.2" width="3.8" height="3.4"/><path d="M9 8.1l2 2.5"/>',
  mug: '<path d="M4.5 7.5h8.5v6a3.5 3.5 0 0 1-3.5 3.5H8a3.5 3.5 0 0 1-3.5-3.5z"/><path d="M13 8.8h1.8a1.8 1.8 0 0 1 0 3.6H13"/><path d="M7 3.2c0 1.2 1 1.4 1 2.5M10.2 3.2c0 1.2 1 1.4 1 2.5"/>',
  monitor: '<rect x="2.8" y="3.8" width="14.4" height="9.8" rx="1.5"/><path d="M7 16.5h6M10 13.6v2.9"/>',
  mobile: '<path d="M10 2.5v3.2"/><path d="M4.5 8.5c3.5-2 7.5-2 11 0"/><circle cx="4.5" cy="11.2" r="1.7"/><circle cx="15.5" cy="11.8" r="1.7"/><circle cx="10" cy="14.5" r="2.1"/><path d="M4.5 8.5v1M15.5 8.5v1.6M10 5.7v6.7"/>',
  vinyl: '<circle cx="9.2" cy="10.4" r="6.2"/><circle cx="9.2" cy="10.4" r="2.1"/><circle cx="9.2" cy="10.4" r="0.6" fill="currentColor"/><path d="M16.2 4.2v5.4l-2.6 2.1"/><circle cx="16.2" cy="4.2" r="1"/>',
  stamp: '<path d="M7.5 4.5a2.5 2.5 0 1 1 5 0c0 1.8-1 2.5-1 4.2h-3c0-1.7-1-2.4-1-4.2z"/><rect x="4.5" y="10.5" width="11" height="2.8" rx="1"/><path d="M5.5 15.8h9"/>',

  // Widget & placeholder line-art icons
  doc: '<path d="M5.5 3h6.2l3.3 3.3V17H5.5z"/><path d="M11.5 3v3.5H15M7.8 9.5h4.8M7.8 12.5h4.8"/>',
  chat: '<path d="M3.5 5.5a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v6a2 2 0 0 1-2 2H8.5l-3.8 2.8v-2.8H5.5a2 2 0 0 1-2-2z"/><path d="M7 8h6M7 10.5h4"/>',
  receipt: '<path d="M5 3h10v14l-2-1.4-1.5 1.4L10 15.6 8.5 17 7 15.6 5 17z"/><path d="M7.5 7h5M7.5 10h5M7.5 13h3"/>',
  key: '<circle cx="7.2" cy="10" r="3.2"/><path d="M10.4 10H17M14.5 10v2.5M16.8 10v2.5"/>',
  scissors: '<circle cx="5.8" cy="6.2" r="2.1"/><circle cx="5.8" cy="13.8" r="2.1"/><path d="M7.6 7.4L16 14.5M16 5.5L7.6 12.6"/>',
  drop: '<path d="M10 3.2c2.8 3.6 4.6 6.2 4.6 8.4a4.6 4.6 0 0 1-9.2 0c0-2.2 1.8-4.8 4.6-8.4z"/>',
  hourglass: '<path d="M5.5 3.5h9M5.5 16.5h9"/><path d="M6.5 3.5c0 3.5 3.5 4.8 3.5 6.5s-3.5 3-3.5 6.5h7c0-3.5-3.5-4.8-3.5-6.5s3.5-3 3.5-6.5z"/>',
  sun: '<circle cx="10" cy="10" r="3.4"/><path d="M10 2.5v2M10 15.5v2M2.5 10h2M15.5 10h2M4.7 4.7l1.4 1.4M13.9 13.9l1.4 1.4M15.3 4.7l-1.4 1.4M6.1 13.9l-1.4 1.4"/>',
  rain: '<path d="M5.8 11.5a3.3 3.3 0 0 1-.3-6.5 4.5 4.5 0 0 1 8.7-.8 3 3 0 0 1 .6 5.9z"/><path d="M7 14l-1 2.8M10.5 14l-1 2.8M14 14l-1 2.8"/>',
  lamp: '<path d="M6.5 3.8h7l2 5.7h-11z"/><path d="M10 9.5v6.5M7 16h6"/>',
  orange: '<circle cx="10" cy="10" r="6.2"/><path d="M10 3.8v12.4M3.8 10h12.4M5.6 5.6l8.8 8.8M14.4 5.6l-8.8 8.8"/>',
  cup: '<path d="M5.5 6h9l-1.1 10.5H6.6z"/><path d="M10 6l1.8-3h2.2"/><path d="M6.2 9.5h7.6"/>',
  mountain: '<path d="M2.5 15.8L8.2 6l3.4 5.2 2.2-3.2 3.7 7.8z"/><path d="M6.4 9.1l1.8 1.2 1.8-1.2"/>',
  campus: '<path d="M3 8l7-4.2L17 8z"/><path d="M5.2 8v6.8M8.4 8v6.8M11.6 8v6.8M14.8 8v6.8M3 15.2h14"/>',
  leaf: '<path d="M4.5 15.5c1-6.5 5-10.5 11-11-0.5 6-4.5 10-11 11z"/><path d="M4.5 15.5L12 8"/>',
  mic: '<rect x="7.5" y="3" width="5" height="8.5" rx="2.5"/><path d="M5 9.8a5 5 0 0 0 10 0M10 14.8v2.5M7.2 17.3h5.6"/>',
};

export function houseIcon(name, extraClass = '') {
  const inner = PATHS[name] || PATHS.spark;
  const clsAttr = extraClass ? SVG_ATTRS.replace('house-svg-ico', `house-svg-ico ${extraClass}`) : SVG_ATTRS;
  return `<svg ${clsAttr}>${inner}</svg>`;
}

// 4-stage illustrated botanical SVG art for the Glass Terrarium widget (replaces emoji seedlings/flowers)
export function renderGardenStageSvg(stageIdx) {
  const stage = ((stageIdx % 4) + 4) % 4;
  if (stage === 0) {
    return `<svg viewBox="0 0 120 76" class="hw-garden-svg" aria-hidden="true">
      <ellipse cx="60" cy="64" rx="38" ry="7" fill="#8b623f" stroke="#2b1d14" stroke-width="1.6"/>
      <path d="M60 63V44" stroke="#3f764b" stroke-width="2.6" stroke-linecap="round"/>
      <path d="M60 48c-8-1-13-7-12-13 7 0 12 5 12 13z" fill="#6fa368" stroke="#2b1d14" stroke-width="1.5"/>
      <path d="M60 45c8-2 13-8 11-14-7 1-11 6-11 14z" fill="#85b878" stroke="#2b1d14" stroke-width="1.5"/>
    </svg>`;
  }
  if (stage === 1) {
    return `<svg viewBox="0 0 120 76" class="hw-garden-svg" aria-hidden="true">
      <ellipse cx="60" cy="64" rx="40" ry="7" fill="#8b623f" stroke="#2b1d14" stroke-width="1.6"/>
      <path d="M60 63V29" stroke="#3a6e46" stroke-width="2.8" stroke-linecap="round"/>
      <path d="M60 53c-12-1-19-8-18-16 10 0 17 7 18 16z" fill="#58945e" stroke="#2b1d14" stroke-width="1.5"/>
      <path d="M60 49c12-2 19-9 17-17-10 1-17 8-17 17z" fill="#6fa66c" stroke="#2b1d14" stroke-width="1.5"/>
      <path d="M60 36c-9-2-14-8-13-14 8 0 13 6 13 14z" fill="#82b87a" stroke="#2b1d14" stroke-width="1.5"/>
      <path d="M60 33c9-2 14-8 12-14-8 1-12 6-12 14z" fill="#94c688" stroke="#2b1d14" stroke-width="1.5"/>
    </svg>`;
  }
  if (stage === 2) {
    return `<svg viewBox="0 0 120 76" class="hw-garden-svg" aria-hidden="true">
      <ellipse cx="60" cy="64" rx="40" ry="7" fill="#8b623f" stroke="#2b1d14" stroke-width="1.6"/>
      <path d="M60 63V28" stroke="#3a6e46" stroke-width="2.8" stroke-linecap="round"/>
      <path d="M60 52c-13-1-20-8-19-16 11 0 18 7 19 16z" fill="#58945e" stroke="#2b1d14" stroke-width="1.5"/>
      <path d="M60 48c13-2 20-9 18-17-11 1-18 8-18 17z" fill="#6fa66c" stroke="#2b1d14" stroke-width="1.5"/>
      <path d="M52 25c0-8 4-13 8-16 4 3 8 8 8 16a8 8 0 0 1-16 0z" fill="#df6d59" stroke="#2b1d14" stroke-width="1.6"/>
      <path d="M56 26c1-6 4-10 4-14" stroke="#f6b49d" stroke-width="1.3" stroke-linecap="round"/>
    </svg>`;
  }
  return `<svg viewBox="0 0 120 76" class="hw-garden-svg" aria-hidden="true">
    <ellipse cx="60" cy="64" rx="42" ry="7" fill="#8b623f" stroke="#2b1d14" stroke-width="1.6"/>
    <path d="M60 63V27" stroke="#3a6e46" stroke-width="3" stroke-linecap="round"/>
    <path d="M60 53c-14-1-21-8-20-16 11 0 19 7 20 16z" fill="#58945e" stroke="#2b1d14" stroke-width="1.5"/>
    <path d="M60 49c14-2 21-9 19-17-11 1-19 8-19 17z" fill="#6fa66c" stroke="#2b1d14" stroke-width="1.5"/>
    <g stroke="#2b1d14" stroke-width="1.3" fill="#f2bd46">
      <ellipse cx="60" cy="11" rx="4.2" ry="7"/>
      <ellipse cx="60" cy="31" rx="4.2" ry="7"/>
      <ellipse cx="50" cy="21" rx="7" ry="4.2"/>
      <ellipse cx="70" cy="21" rx="7" ry="4.2"/>
      <ellipse cx="53" cy="14" rx="5.5" ry="4" transform="rotate(45 53 14)"/>
      <ellipse cx="67" cy="28" rx="5.5" ry="4" transform="rotate(45 67 28)"/>
      <ellipse cx="67" cy="14" rx="5.5" ry="4" transform="rotate(-45 67 14)"/>
      <ellipse cx="53" cy="28" rx="5.5" ry="4" transform="rotate(-45 53 28)"/>
    </g>
    <circle cx="60" cy="21" r="5.5" fill="#7c4727" stroke="#2b1d14" stroke-width="1.5"/>
  </svg>`;
}
