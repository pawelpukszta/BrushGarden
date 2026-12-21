// Small line icons drawn in code, for the top bar and the tips: kept plain on purpose, so they read as another set than the toolbar's pictures.
// The toolbar icons are image files: assets/icons/<tool id>.png.

/** @param {string} body SVG markup on a 24 x 24 grid; drawn in the colour of the text around it */
const lineIcon = (body) => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${body}</svg>`;

export const ICONS = {
  day: lineIcon('<circle cx="12" cy="12" r="4" fill="#ffd84a" stroke="#ffd84a"/><path stroke="#ffd84a" d="M12 2.500v2.500M12 19v2.500M2.500 12H5M19 12h2.500M5.300 5.300l1.800 1.800M16.900 16.900l1.800 1.800M5.300 18.700l1.800-1.800M16.900 7.100l1.800-1.800"/>'),
  night: lineIcon('<path fill="#ffe9a8" stroke="#ffe9a8" d="M20 14.500A8 8 0 0 1 9.500 4a8 8 0 1 0 10.500 10.500z"/>'),
  camera: lineIcon('<path d="M3 8.500A1.500 1.500 0 0 1 4.500 7H7l1.500-2.500h7L17 7h2.500A1.500 1.500 0 0 1 21 8.500v9a1.500 1.500 0 0 1-1.500 1.500h-15A1.500 1.500 0 0 1 3 17.500z"/><circle cx="12" cy="13" r="3.500"/>'),
  settings: lineIcon('<path d="M4 7h9M17 7h3M4 12h3M11 12h9M4 17h11M19 17h1"/><circle cx="15" cy="7" r="2"/><circle cx="9" cy="12" r="2"/><circle cx="17" cy="17" r="2"/>'),
  tip: lineIcon('<path d="M9 18h6M10 21h4M12 3a6 6 0 0 0-3.500 10.900c.600.500 1 1.200 1 2.100h5c0-.900.400-1.600 1-2.100A6 6 0 0 0 12 3z"/>'),
  home: lineIcon('<path d="M3.500 11.500L12 4l8.500 7.500M6 10v9.500h4.500V15h3v4.500H18V10"/>'),
};

/** Where the picture of a tool lives. @param {string} toolId */
export const toolIconUrl = (toolId) => `./assets/icons/${toolId}.png`;
