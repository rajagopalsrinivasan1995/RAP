const paths = {
  brand: '<path d="M5 18.5 9 5.5h9l-4 13H5Z" fill="none"/><path d="M10 15.5 13 6m-5 7h8m-7-3h8m-5.5 8 1-3"/>',
  file: '<path d="M13 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V9z"/><path d="M13 2v7h7M8 13h8m-8 4h6"/>',
  folder: '<path d="M3 18V6a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v2M3 18a2 2 0 0 0 2 2h13a2 2 0 0 0 2-1.5L22 12a1 1 0 0 0-1-1H7a2 2 0 0 0-2 1.4z"/>',
  download: '<path d="M12 3v12m-4-4 4 4 4-4M4 16v4h16v-4"/>',
  chevronRight: '<path d="m9 18 6-6-6-6"/>',
  chevronLeft: '<path d="m15 18-6-6 6-6"/>',
  chevronDown: '<path d="m6 9 6 6 6-6"/>',
  ellipsis: '<circle cx="5" cy="12" r="1"/><circle cx="12" cy="12" r="1"/><circle cx="19" cy="12" r="1"/>',
  panelLeft: '<rect x="3" y="4" width="18" height="16" rx="2"/><path d="M9 4v16"/>',
  panelRight: '<rect x="3" y="4" width="18" height="16" rx="2"/><path d="M15 4v16"/>',
  layers: '<path d="m12 3 9 5-9 5-9-5 9-5Zm-9 9 9 5 9-5M3 16l9 5 9-5"/>',
  fit: '<path d="M8 4H4v4m12-4h4v4M4 16v4h4m8 0h4v-4"/><rect x="8" y="8" width="8" height="8" rx="1"/>',
  minus: '<path d="M5 12h14"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  undo: '<path d="M9 9H4m0 0 4-4M4 9l4 4m1-4h6a5 5 0 0 1 0 10h-3"/>',
  redo: '<path d="M15 9h5m0 0-4-4m4 4-4 4m-1-4H9a5 5 0 0 0 0 10h3"/>',
  select: '<path d="m5 3 14.5 10-7 1.5L9 21 5 3z"/>',
  hand: '<path d="M8 13V6a1.5 1.5 0 0 1 3 0v5-7a1.5 1.5 0 0 1 3 0v7-5a1.5 1.5 0 0 1 3 0v6-3a1.5 1.5 0 0 1 3 0v5a7 7 0 0 1-7 7h-1a6 6 0 0 1-5-2.7L3.5 13a1.6 1.6 0 0 1 2.5-2z"/>',
  note: '<path d="M21 11.5a7.5 7.5 0 0 1-7.5 7.5H9l-5 3v-6a7 7 0 0 1-1-3.6V10a7 7 0 0 1 7-7h4a7 7 0 0 1 7 7z"/><path d="M8 9h8m-8 4h5"/>',
  rect: '<rect x="4" y="5" width="16" height="14" rx="1.5"/>',
  arrow: '<path d="M5 19 19 5m-9 0h9v9"/>',
  highlight: '<path d="m14 4 6 6-8.5 8.5L5 20l1.5-6.5zM6.5 13.5l5 5M3 21h9"/>',
  ruler: '<path d="m4 14 10-10a1 1 0 0 1 1.4 0l4.6 4.6a1 1 0 0 1 0 1.4l-10 10a1 1 0 0 1-1.4 0L4 15.4A1 1 0 0 1 4 14Z"/><path d="m7.5 11 2 2m1-5 2 2m1-5 2 2"/>',
  polyLength: '<path d="m4 18 5-11 6 9 5-10"/><circle cx="4" cy="18" r="1.3" fill="currentColor"/><circle cx="9" cy="7" r="1.3" fill="currentColor"/><circle cx="15" cy="16" r="1.3" fill="currentColor"/><circle cx="20" cy="6" r="1.3" fill="currentColor"/>',
  area: '<path d="m5 6 13-2 2 13-15 3z"/><circle cx="5" cy="6" r="1.5" fill="currentColor"/><circle cx="18" cy="4" r="1.5" fill="currentColor"/><circle cx="20" cy="17" r="1.5" fill="currentColor"/><circle cx="5" cy="20" r="1.5" fill="currentColor"/>',
  search: '<circle cx="10.5" cy="10.5" r="6"/><path d="m15 15 5 5"/>',
  filter: '<path d="M4 7h16M7 12h10m-7 5h4"/>',
  close: '<path d="m6 6 12 12M18 6 6 18"/>',
  trash: '<path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13M10 11v5m4-5v5"/>',
  check: '<path d="m5 12 4 4L19 6"/>',
  checkCircle: '<circle cx="12" cy="12" r="9"/><path d="m8 12 3 3 5-6"/>',
  info: '<circle cx="12" cy="12" r="9"/><path d="M12 11v5m0-8h.01"/>',
  edit: '<path d="m5 16-1 4 4-1L20 7l-3-3L5 16Zm10-10 3 3"/>',
};

export function icon(name) {
  return `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.65" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${paths[name] ?? ''}</svg>`;
}

export function hydrateIcons() {
  document.querySelectorAll('[data-icon]').forEach(element => { element.innerHTML = icon(element.dataset.icon); });
}
