// The owner's reports page (src/ui/telemetry.ts sends, worker/index.ts keeps). Plain script: the page's CSP allows only files from this site.
(() => {
  const KEY_STORE = 'wayward.reportKey';
  const valid = (k) => typeof k === 'string' && /^[0-9a-f]{32}$/.test(k);
  const $ = (id) => document.getElementById(id);
  const params = new URLSearchParams(location.search);
  let key = params.get('key');
  if (valid(key)) { try { localStorage.setItem(KEY_STORE, key); } catch {} history.replaceState(null, '', location.pathname); }
  else { try { key = localStorage.getItem(KEY_STORE); } catch { key = null; } }
  if (!valid(key)) { $('nokey').hidden = false; return; }
  $('main').hidden = false;
  const link = `${location.origin}/reports?key=${key}`;
  $('link').textContent = link;
  $('copy').onclick = () => navigator.clipboard?.writeText(link).then(() => { $('copy').textContent = 'Copied'; });
  const api = `/api/report/${key}`;
  let rows = [];

  const el = (tag, props = {}, ...kids) => { const n = document.createElement(tag); Object.assign(n, props); n.append(...kids); return n; };
  const when = (t) => new Date(t).toLocaleString(undefined, { dateStyle: 'short', timeStyle: 'medium' });
  const fps = (ms) => (ms > 0 ? Math.round(1000 / ms) : '–');
  const cls = (ms) => (ms > 40 ? 'bad' : ms > 20 ? 'warn' : 'ok');
  const short = (ua) => { const m = ua.match(/(iPhone|iPad|Android[^;)]*|Macintosh|Windows NT [\d.]+|Linux)/); const b = ua.match(/(Edg|Chrome|Firefox|Version)\/[\d]+/); return `${m ? m[1] : '?'} · ${b ? b[0].replace('Version', 'Safari') : '?'}`; };

  function median(a) { if (!a.length) return 0; const s = [...a].sort((x, y) => x - y); return s[Math.floor(s.length / 2)]; }

  function render() {
    const notes = rows.filter((r) => r.kind === 'note');
    $('notes').replaceChildren(...(notes.length ? notes.map(noteView) : [el('p', { textContent: 'None yet.' })]));
    const by = new Map();
    for (const r of rows.filter((x) => x.kind === 'perf').reverse()) { const s = r.body.session || '?'; if (!by.has(s)) by.set(s, []); by.get(s).push(r); }
    const list = [...by.values()].reverse();
    $('sessions').replaceChildren(...(list.length ? list.map(sessionView) : [el('p', { textContent: 'None yet. Play for a minute with reports on.' })]));
  }

  function noteView(r) {
    const b = r.body, s = b.scene || {};
    const box = el('div', { className: 'sess' },
      el('h3', { textContent: `${when(r.at)} · ${s.mode || ''} ${s.where || ''} · ${s.tier || ''} ${s.size || ''}` }),
      el('p', { textContent: b.note || '(no text)' }),
      el('p', { className: 'note', textContent: `${short(b.device?.ua || '')} · ${b.device?.gpu || ''}` }));
    const bar = el('div', { className: 'bar' });
    if (b.hasShot || b.hasSave) {
      const open = el('button', { type: 'button', textContent: 'Picture and save' });
      open.onclick = async () => {
        open.disabled = true;
        const full = await (await fetch(`${api}/${r.id}`)).json();
        if (full.body.shot) box.append(el('img', { className: 'shot', src: full.body.shot, alt: 'The moment the note was sent' }));
        if (full.body.save) { const a = el('a', { textContent: 'Download the save', download: `wayward-save-${r.id}.json`, href: URL.createObjectURL(new Blob([full.body.save], { type: 'application/json' })) }); bar.append(a); }
      };
      bar.append(open);
    }
    box.append(bar);
    return box;
  }

  function sessionView(list) {
    const first = list[0].body, dev = first.device || {};
    const wins = list.filter((r) => r.body.window);
    const load = list.map((r) => r.body.load).find(Boolean);
    const p50 = median(wins.map((r) => r.body.window.p50Ms)), p95 = Math.max(0, ...wins.map((r) => r.body.window.p95Ms));
    const gpus = wins.map((r) => r.body.window.gpuMs).filter((v) => v != null);
    const head = el('h3', { textContent: `${when(list[0].at)} · ${short(dev.ua || '')} · ${dev.screen || ''}${dev.build ? ` · build ${dev.build}` : ''}` });
    const sub = el('p', { className: 'note', textContent: `${dev.gpu || '?'} · ${dev.cores || '?'} cores${dev.memory ? ` · ${dev.memory} GB` : ''} · ${wins.length * 30 >= 60 ? `${Math.round(wins.length / 2)} min` : `${wins.length * 30} s`} of play · median ${fps(p50)} fps · worst 95th ${p95} ms${gpus.length ? ` · GPU ${median(gpus).toFixed(1)} ms` : ' · no GPU timer'}` });
    const box = el('div', { className: 'sess' }, head, sub);
    if (load) box.append(el('p', { className: 'note', textContent: `Start-up (ms from page load): script ${load.script ?? '–'} · title answers ${load.title ?? '–'} · shaders warm ${load.warm ?? '–'} · launch ${load.launch ?? '–'} · ready ${load.ready ?? '–'} · first flight ${load.flight ?? '–'}` }));
    const t = el('table');
    t.append(el('tr', {}, ...['time', 'where', 'tier', 'size', 'fps', 'p50', 'p95', 'p99', 'hitches', 'cpu', 'gpu', 'draws', 'tris', 'worst frames'].map((h, i) => el('th', { textContent: h, className: i < 4 || i === 13 ? 'l' : '' }))));
    for (const r of wins) {
      const w = r.body.window, s = r.body.scene || {};
      const tr = el('tr', {},
        el('td', { textContent: new Date(r.body.t || r.at).toLocaleTimeString() }),
        el('td', { className: 'l', textContent: `${s.mode || ''} ${s.where || ''}` }),
        el('td', { className: 'l', textContent: `${s.tier || ''}${s.scale && s.scale < 1 ? ` ×${s.scale}` : ''}${s.thirty ? ` · 30 (${s.thirty})` : ''}` }),
        el('td', { className: 'l', textContent: `${s.size || ''} @${s.dpr || ''}` }),
        el('td', { className: cls(w.p50Ms), textContent: fps(w.p50Ms) }),
        el('td', { textContent: w.p50Ms }), el('td', { className: cls(w.p95Ms), textContent: w.p95Ms }), el('td', { textContent: w.p99Ms }),
        el('td', { className: w.hitches ? 'warn' : '', textContent: w.hitches }),
        el('td', { textContent: w.cpuMs }), el('td', { textContent: w.gpuMs ?? '–' }),
        el('td', { textContent: w.draws }), el('td', { textContent: `${Math.round(w.tris / 1000)}k` }),
        el('td', { className: 'l', textContent: (w.worst || []).slice(0, 3).map((x) => `${x.ms} ms ${x.scene?.phase || ''} ${x.scene?.where || ''}`).join(' · ') }));
      t.append(tr);
    }
    box.append(t);
    return box;
  }

  async function load() {
    $('state').textContent = 'Loading…';
    try {
      const r = await fetch(api);
      if (!r.ok) throw new Error(String(r.status));
      rows = await r.json();
      $('state').textContent = `${rows.length} records`;
      render();
    } catch (e) { $('state').textContent = `Couldn't load the reports (${e.message}).`; }
  }
  $('reload').onclick = load;
  $('dl').onclick = () => { const a = el('a', { download: 'wayward-reports.json', href: URL.createObjectURL(new Blob([JSON.stringify(rows, null, 1)], { type: 'application/json' })) }); a.click(); };
  $('clear').onclick = async () => { if (!confirm('Delete every report under this key?')) return; await fetch(api, { method: 'DELETE' }); load(); };
  load();
})();
