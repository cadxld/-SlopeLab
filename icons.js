const drawings = {
  flow: '<rect x="3" y="3" width="7" height="6" rx="1.5"/><rect x="14" y="15" width="7" height="6" rx="1.5"/><path d="M6.5 9v7.5A1.5 1.5 0 0 0 8 18h5m-3-3 3 3-3 3M13 6h4.5V12"/>',
  home: '<rect x="3" y="3" width="7" height="7" rx="1.25"/><rect x="14" y="3" width="7" height="7" rx="1.25"/><rect x="3" y="14" width="7" height="7" rx="1.25"/><rect x="14" y="14" width="7" height="7" rx="1.25"/>',
  book: '<path d="M12 6.5C9 4.2 6 4 3 5v14c3-1 6-.8 9 1.5 3-2.3 6-2.5 9-1.5V5c-3-1-6-.8-9 1.5Zm0 0v14"/>',
  mountain: '<path d="M2.5 19h19l-6.8-11-3.6 5.2L8 8 2.5 19Z"/><path d="m12.1 11.8 2 .9 1.8-1.8"/>',
  folder: '<path d="M3 7a2 2 0 0 1 2-2h4l2.2 2H19a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2Z"/><path d="M3 10h18"/>',
  spark: '<path d="M11 3l2 6 6 2-6 2-2 6-2-6-6-2 6-2 2-6Zm7.5 12.5v5m-2.5-2.5h5M19 3v4m-2-2h4"/>',
  review: '<path d="M7 4h10a2 2 0 0 1 2 2v14H5V6a2 2 0 0 1 2-2Z"/><path d="M9 4V2h6v2m-6 9 2 2 4-4"/>',
  search: '<circle cx="10.8" cy="10.8" r="6.3"/><path d="m16 16 4.2 4.2"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  right: '<path d="M4 12h15m-6-6 6 6-6 6"/>',
  upRight: '<path d="M7 17 17 7M7 7h10v10"/>',
  chevron: '<path d="m9 6 6 6-6 6"/>',
  down: '<path d="m6 9 6 6 6-6"/>',
  rain: '<path d="M7 15h10a4 4 0 0 0 .6-8 6 6 0 0 0-11-1A4.5 4.5 0 0 0 7 15Zm1 3-1 2m6-2-1 2m6-2-1 2"/>',
  layers: '<path d="m12 3 9 5-9 5-9-5 9-5Zm-9 9 9 5 9-5M3 16l9 5 9-5"/>',
  pin: '<path d="M20 10c0 5-8 11-8 11S4 15 4 10a8 8 0 1 1 16 0Z"/><circle cx="12" cy="10" r="2.5"/>',
  lock: '<rect x="5" y="10" width="14" height="11" rx="2"/><path d="M8 10V7a4 4 0 0 1 8 0v3m-4 4v3"/>',
  upload: '<path d="M12 16V4m-5 5 5-5 5 5M4 16v3a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1v-3"/>',
  download: '<path d="M12 4v12m-5-5 5 5 5-5M4 16v3a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1v-3"/>',
  image: '<rect x="3" y="3" width="18" height="18" rx="2"/><circle cx="8.5" cy="8.5" r="1.5"/><path d="m3 17 5-5 4 4 3-3 6 6"/>',
  check: '<path d="m5 12 4 4L19 6"/>',
  filter: '<path d="M4 7h16M7 12h10m-7 5h4"/>',
  list: '<path d="M9 6h12M9 12h12M9 18h12M3 6h1m-1 6h1m-1 6h1"/>',
  grid: '<rect x="3" y="3" width="8" height="8" rx="1"/><rect x="13" y="3" width="8" height="8" rx="1"/><rect x="3" y="13" width="8" height="8" rx="1"/><rect x="13" y="13" width="8" height="8" rx="1"/>',
  menu: '<path d="M4 6h16M4 12h16M4 18h16"/>',
  close: '<path d="m6 6 12 12M18 6 6 18"/>',
  info: '<circle cx="12" cy="12" r="9"/><path d="M12 11v5m0-8h.01"/>',
  compare: '<path d="M12 3v18M3 6h5v12H3zm13 0h5v12h-5z"/>',
  text: '<path d="M6 3h9l4 4v14H6Z"/><path d="M14 3v5h5M9 12h7m-7 4h7"/>',
  link: '<path d="M10 13a4 4 0 0 0 5.7.3l4-4a4 4 0 0 0-5.7-5.7l-2.3 2.3M14 11a4 4 0 0 0-5.7-.3l-4 4a4 4 0 0 0 5.7 5.7l2.3-2.3"/>',
  edit: '<path d="m13 6 5 5M4 20l4.6-1 11-11a2 2 0 0 0-4-4l-11 11L4 20Z"/>',
  user: '<circle cx="12" cy="8" r="3.5"/><path d="M4 21a8 8 0 0 1 16 0"/>',
  copy: '<rect x="8" y="8" width="12" height="12" rx="2"/><path d="M16 8V6a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v8a2 2 0 0 0 2 2h2"/>',
  arrowLeft: '<path d="M20 12H5m6-6-6 6 6 6"/>'
};

export function icon(name, size = 18) {
  return '<svg width="' + size + '" height="' + size +
    '" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
    (drawings[name] ?? drawings.info) + '</svg>';
}
