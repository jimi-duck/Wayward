// The title is plain HTML, so it is on screen before the game's code has arrived and built the world behind it (1 to 4 s on
// an iPhone, from its performance reports). Until then a press is not lost: the row shows it is waiting, a quiet line says the
// game is getting ready, and main.ts presses that row once its buttons are wired (boot's end). A classic script in the head,
// because the page's policy runs no inline script (public/_headers): it marks the page before its first paint, and does the
// rest as soon as the page's markup is read (readyState "interactive", before the game's own script runs).
(function () {
  var root = document.documentElement;
  var q = location.search;
  // An online game is its own page: it shows the loading screen, never the home menu, until its own
  // screen replaces it (the Duel's and the Race's app clear #app). The title calls __stAway too, as a press leaves for one,
  // so the menu never shows between the two pages (owner, 26 December 2026). title.css hides the title under .st-away.
  var away = /[?&]duel(&|=|$)/.test(q) ? 'duel' : /[?&]race(&|=|$)/.test(q) || /\/race\/?$/.test(location.pathname) ? 'race' : null;
  window.__stAway = function (what) {
    root.classList.add('st-away');
    var cb = document.getElementById('calib');
    if (!cb) return;
    var start = document.getElementById('start');
    if (start) start.hidden = true;
    cb.classList.add('on', 'idle', 'locked');
    // against the computer nobody is joined: the duel or race is started
    var solo = /[?&]practice(&|=|$)/.test(location.search) || (what === 'race' && !/[?&](r|quick)(&|=|$)/.test(location.search));
    document.getElementById('cb-s').textContent = what === 'duel' ? (solo ? 'Starting the duel' : 'Joining the duel') : what === 'race' ? (solo ? 'Wayward Race' : 'Joining the race') : 'Loading';
    document.getElementById('cb-sub').textContent = what === 'duel' ? 'Getting the arena ready…' : what === 'race' ? 'Getting the engines warm…' : 'One moment…';
  };
  if (away) root.classList.add('st-away');
  else root.classList.add('st-boot');
  // the title's presses, kept until main.ts answers them
  document.addEventListener('click', function (e) {
    if (!root.classList.contains('st-boot')) return;
    var row = e.target instanceof Element ? e.target.closest('#start .st-row') : null;
    if (!row || !row.id) return;
    e.preventDefault();
    e.stopImmediatePropagation();
    var was = document.querySelector('#start .st-wait');
    if (was) was.classList.remove('st-wait');
    row.classList.add('st-wait');
    window.__stTap = row.id;
  }, true);
  // Safari shows :active on a tap only where a page listens for touches
  document.addEventListener('touchstart', function () {}, { passive: true });
  var read = function () {
    if (away) { window.__stAway(away); return; }
    // Online (the Duel and the Race) stays off the live site's menu for now (owner, 26 December 2026): previews, local
    // builds and a link back from an online game (?online) show it. docs/ONLINE.md
    var live = location.hostname === 'wayward.jimi-duck.workers.dev';
    var online = document.getElementById('m-online');
    if (online && (!live || /[?&]online(&|=|$)/.test(q))) online.hidden = false;
    // a saved journey puts Continue at the top: shown now, so the rows do not jump down under a thumb when the game arrives
    try {
      var raw = localStorage.getItem('wayward.journey');
      var j = raw && JSON.parse(raw);
      if (j && j.status !== 'over') document.getElementById('m-continue').hidden = false;
    } catch (e) { /* main.ts decides */ }
  };
  if (document.readyState !== 'loading') read();
  else document.addEventListener('readystatechange', function once() { document.removeEventListener('readystatechange', once); read(); });
})();
