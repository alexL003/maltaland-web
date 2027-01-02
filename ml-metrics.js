/* Malta Land: only opted-in page views on the public production site. */
(() => {
  'use strict';
  const id = 116791734;
  const origin = 'https://maltaland.online';
  const pages = new Set(["/", "/guide.html", "/jobs.html", "/commands.html", "/map.html", "/jojo.html", "/ratings.html", "/cars.html", "/rent.html", "/transport.html"]);
  const link = document.querySelector('link[rel="canonical"]');
  if (location.origin !== origin || window !== window.top || !link) return;
  const canonical = new URL(link.href);
  if (!pages.has(canonical.pathname)) return;
  const path = canonical.pathname;
  if (canonical.origin !== origin || ![path, path === '/' ? '/index.html' : path.slice(0,-5)].includes(location.pathname)) return;

  // Run before paths.3112.js can remove an old player parameter or redirect.
  const hash = location.hash.slice(1);
  if (path === '/ratings.html' && /^(play|pvp|mobs|travel|fish|sbr)$/.test(hash)) return;
  const sensitive = /^(?:player|nick(?:name)?|name|email|uuid|user(?:name|id)?|code|passport|key|token|access_token|auth|password|session(?:id)?)$/i;
  if ([location.search, hash].some(part => Array.from(new URLSearchParams(part).keys()).some(key => sensitive.test(key)))) return;

  const key = 'ml:metrika:consent:1';
  const flag = 'disableYaCounter' + id;
  if (window[flag] || navigator.globalPrivacyControl === true || navigator.doNotTrack === '1') return;
  if (document.getElementById('ml-metrics')) return;
  let active = false;
  function readChoice() {
    try { return localStorage.getItem(key); } catch { return null; }
  }
  function publicSource() {
    if (!document.referrer) return '';
    try {
      const ref = new URL(document.referrer);
      if (!['https:', 'http:'].includes(ref.protocol)) return '';
      // Keep public site navigation and external origin only. Never copy a query or a hash.
      if (ref.origin === origin) return origin + (pages.has(ref.pathname) ? ref.pathname : '/');
      if (ref.hostname.endsWith('.maltaland.online')) return origin + '/';
      return ref.origin + '/';
    } catch { return ''; }
  }
  function enable() {
    if (active || window[flag] || !Number.isSafeInteger(id) || id <= 0) return;
    if (document.prerendering) return;
    active = true;
    const ym = window.ym = window.ym || function () { (ym.a = ym.a || []).push(arguments); };
    ym.l = Date.now();
    const tag = document.createElement('script');
    tag.async = true;
    tag.referrerPolicy = 'no-referrer';
    tag.src = 'https://mc.yandex.ru/metrika/tag.js?id=' + id;
    ym(id, 'init', {
      url: origin + path, referrer: publicSource(), ssr: true,
      sendTitle: false, trackHash: false, trackLinks: false, clickmap: false,
      webvisor: false, childIframe: false, ecommerce: false, disableYtm: true,
      accurateTrackBounce: true
    });
    document.head.appendChild(tag);
  }
  function disable() {
    if (!active) return;
    window[flag] = true;
    if (typeof window.ym === 'function') window.ym(id, 'destruct');
    active = false;
  }

  const ui = document.createElement('section');
  ui.id = 'ml-metrics';
  ui.setAttribute('aria-labelledby', 'ml-metrics-title');
  ui.setAttribute('data-nosnippet', '');
  ui.hidden = true;
  ui.innerHTML = [
    '<div><strong id="ml-metrics-title">Статистика посещений</strong>',
    '<p>Разрешить Яндекс Метрике использовать cookie для подсчёта посещений публичных страниц, источников переходов и типов устройств? ',
    'Паспорт, карта с игроками и таблицы лидеров исключены. Выбор можно изменить в настройках аналитики. ',
    '<a href="https://yandex.ru/legal/confidential/" rel="noopener noreferrer" target="_blank">Политика Яндекса</a></p></div>',
    '<div class="ml-metrics-actions"><button type="button" value="no">Отказаться</button>',
    '<button type="button" value="yes">Разрешить</button></div>'
  ].join('');
  document.body.appendChild(ui);
  const control = document.createElement('button');
  control.type = 'button';
  control.id = 'ml-metrics-options';
  control.setAttribute('aria-controls', ui.id);
  control.setAttribute('aria-label', 'Аналитика — изменить выбор cookie');
  control.textContent = 'Аналитика';
  control.title = 'Настройки Яндекс Метрики';
  const point = document.querySelector('footer') || document.querySelector('.tabs, .foot');
  if (path === '/map.html') {
    control.innerHTML = '<svg aria-hidden="true" width="21" height="21" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-linecap="round" stroke-width="1.8"><path d="M4 3v17h17M9 15V9m5 6V4m5 11v-4"/></svg>';
    document.querySelector('aside .tabs').appendChild(control);
  } else if (point) point.appendChild(control);
  else document.body.appendChild(control);

  let choice = readChoice();
  let reopened = false;
  function show(visible) {
    ui.hidden = !visible;
    control.setAttribute('aria-expanded', String(visible));
    for (const button of ui.querySelectorAll('button')) {
      button.setAttribute('aria-pressed', String(button.value === choice));
    }
  }
  function apply(value) {
    choice = value;
    show(choice !== 'yes' && choice !== 'no');
    if (choice === 'yes') {
      if (window[flag]) {
        // A previously unloaded tag must not be re-used after withdrawal.
        if (readChoice() === 'yes') location.reload();
        return;
      }
      enable();
    } else disable();
  }
  control.addEventListener('click', () => {
    reopened = ui.hidden;
    show(reopened);
    if (reopened) ui.querySelector('button').focus({preventScroll: true});
  });
  ui.addEventListener('click', event => {
    const button = event.target.closest('button');
    if (!button) return;
    try { localStorage.setItem(key, button.value); } catch { /* current page only */ }
    apply(button.value);
    if (reopened) control.focus({preventScroll: true});
  });
  ui.addEventListener('keydown', event => {
    if (event.key === 'Escape') {
      show(false);
      control.focus({preventScroll:true});
    }
  });
  window.addEventListener('storage', e => {
    if (e.key === key || e.key === null) apply(readChoice());
  });
  window.addEventListener('pageshow', event => {
    if (event.persisted) apply(readChoice());
  });
  document.addEventListener('prerenderingchange', () => {
    if (choice === 'yes') enable();
  }, {once:true});
  apply(choice);
})();
