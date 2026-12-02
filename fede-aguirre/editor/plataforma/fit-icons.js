(() => {
  const paths={
    home:'<rect x="3" y="3" width="7" height="7" rx="1"/><rect x="14" y="3" width="7" height="7" rx="1"/><rect x="3" y="14" width="7" height="7" rx="1"/><rect x="14" y="14" width="7" height="7" rx="1"/>',
    inbox:'<path d="M3 13 6 5h12l3 8v5a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2zM3 13h5l2 3h4l2-3h5"/>',
    students:'<circle cx="9" cy="8" r="3"/><path d="M3 21v-2a6 6 0 0 1 12 0v2M17 5a3 3 0 0 1 0 6m4 10v-2a5 5 0 0 0-4-5"/>',
    training:'<rect x="3" y="6" width="4" height="12" rx="1"/><rect x="17" y="6" width="4" height="12" rx="1"/><path d="M7 12h10"/>',
    nutrition:'<path d="M3 3v5a3 3 0 0 0 6 0V3M6 3v18M20 3c-4 4-5 7-5 10h5m0-10v18"/>',
    supplements:'<path d="M8 3h8v4H8zm1 4v3l-3 3v6a2 2 0 0 0 2 2h8a2 2 0 0 0 2-2v-6l-3-3V7m-9 8h12"/>',
    calendar:'<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M8 3v4m8-4v4M3 11h18m-13 5h2m4 0h2"/>',
    progress:'<path d="M4 4v16h16M7 15l4-4 4 2 5-7"/>',
    templates:'<rect x="7" y="3" width="13" height="15" rx="2"/><path d="M16 22H6a2 2 0 0 1-2-2V8m6-1h7m-7 4h7"/>',
    notifications:'<path d="M18 8a6 6 0 0 0-12 0c0 5-2 7-2 7h16s-2-2-2-7m-8 10a2 2 0 0 0 4 0"/>',
    messages:'<path d="M4 4h16a1 1 0 0 1 1 1v11a1 1 0 0 1-1 1h-9l-5 4v-4H4a1 1 0 0 1-1-1V5a1 1 0 0 1 1-1Zm3 5h10M7 13h7"/>',
    backup:'<path d="M20 13a4 4 0 0 0-1-8 6 6 0 0 0-11 1 4 4 0 0 0-3 7m7-2v10m-4-4 4 4 4-4"/>',
    add:'<path d="M12 5v14M5 12h14"/>',
    copy:'<rect x="8" y="8" width="12" height="12" rx="2"/><path d="M16 8V6a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v8a2 2 0 0 0 2 2h2"/>',
    remove:'<path d="M4 7h16M9 7V4h6v3m3 0-1 14H7L6 7m4 4v6m4-6v6"/>',
    up:'<path d="M12 19V5m-6 6 6-6 6 6"/>',
    down:'<path d="M12 5v14m-6-6 6 6 6-6"/>',
    back:'<path d="m15 6-6 6 6 6"/>',
    next:'<path d="m9 6 6 6-6 6"/>',
    download:'<path d="M12 3v12m-5-5 5 5 5-5M4 16v4h16v-4"/>',
    save:'<path d="M5 3h11l4 4v13H4V4zm2 0v6h9V3m-8 17v-7h8v7"/>',
    logout:'<path d="M11 4H5v16h6m4-12 4 4-4 4m-5-4h9"/>',
    send:'<path d="m22 2-7 20-4-9-9-4 20-7ZM22 2 11 13"/>'
  };
  window.fitIcon=name=>paths[name]?'<svg class="fit-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">'+paths[name]+'</svg>':'';
})();
