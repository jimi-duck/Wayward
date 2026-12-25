// The title is plain HTML, so it is on screen before the game's code has arrived and built the world behind it (1 to 4 s on
// an iPhone, from its performance reports). Until then a press is not lost: the row shows it is waiting, a quiet line says the
// game is getting ready, and main.ts presses that row once its buttons are wired (boot's end). A classic script in public/,
// because the page's policy runs no inline script (public/_headers).
(function () {
  var root = document.documentElement;
  root.classList.add('st-boot');
  // a saved journey puts Continue at the top: shown now, so the rows do not jump down under a thumb when the game arrives
  try {
    var raw = localStorage.getItem('wayward.journey');
    var j = raw && JSON.parse(raw);
    if (j && j.status !== 'over') document.getElementById('m-continue').hidden = false;
  } catch (e) { /* main.ts decides */ }
  document.getElementById('start').addEventListener('click', function (e) {
    if (!root.classList.contains('st-boot')) return;
    var row = e.target instanceof Element ? e.target.closest('.st-row') : null;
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
})();
