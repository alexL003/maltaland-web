(() => {
  'use strict';
  const page = document.querySelector('link[rel="canonical"]');
  if (!page) return;
  const path = new URL(page.href).pathname;
  const query = new URLSearchParams(location.search);
  const fragment = new URLSearchParams(location.hash.slice(1));
  if (path === '/map.html' || path === '/map-live.html') {
    // Older in-game links carried a nickname. Hand it off only inside the same tab.
    const name = fragment.get('player') || query.get('player');
    if (name) {
      query.delete('player');
      const route = query.get('route') === 'survival' ? '?route=survival' : '';
      history.replaceState(null, '', path + route);
      if (/^[A-Za-z0-9_.-]{1,24}$/.test(name)) {
        try {
          sessionStorage.setItem('ml:jump',JSON.stringify({name,until:Date.now()+15000}));
        } catch {}
        if (path === '/map.html') {
          location.replace('/map-live.html' + route);
          return;
        }
      }
    }
  }
  if (path === '/ratings.html' && /^#(play|pvp|mobs|travel|fish|sbr)$/.test(location.hash)) {
    location.replace('/ratings-live.html' + location.hash);
    return;
  }
  if (location.pathname === '/index.html' && path === '/' ||
      path.endsWith('.html') && location.pathname === path.slice(0,-5)) {
    history.replaceState(history.state,'',path + location.search + location.hash);
  }
})();
