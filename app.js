const $ = s => document.querySelector(s);
const byId = Object.fromEntries(GAMES.map(g => [g.id, g]));
const KEY = 'errrermath-library';
let save = {};
try { save = JSON.parse(localStorage.getItem(KEY)) || {}; } catch {}
save.favs ||= [];
save.stats ||= {};
const persist = () => { try { localStorage.setItem(KEY, JSON.stringify(save)); } catch {} };

const esc = s => s.replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const hue = s => [...s].reduce((h, c) => (h * 31 + c.charCodeAt(0)) % 360, 7);
const colours = g => `--h:${hue(g.id)};--h2:${(hue(g.id) + 60) % 360}`;
const art = g => `<div class="art" data-letter="${esc(g.title[0])}" style="${colours(g)}"></div>`;
const link = g => '#game/' + encodeURIComponent(g.id);
const card = g => `<a class="card" href="${link(g)}" title="${esc(g.title)}">${art(g)}<span>${esc(g.title)}</span></a>`;
const stat = id => save.stats[id] || { last: 0, secs: 0 };

const time = s => s < 60 ? 'None yet' : s < 3600 ? Math.floor(s / 60) + ' minutes' : (s / 3600).toFixed(1) + ' hours';
const when = t => !t ? 'Never' : new Date(t).toDateString() === new Date().toDateString() ? 'Today' : new Date(t).toLocaleDateString();

let sort = 'az';
const sorters = {
  az: (a, b) => a.title.localeCompare(b.title),
  recent: (a, b) => stat(b.id).last - stat(a.id).last || sorters.az(a, b),
  played: (a, b) => stat(b.id).secs - stat(a.id).secs || sorters.az(a, b),
};

function sidebar() {
  const q = $('#search').value.trim().toLowerCase();
  const current = location.hash.startsWith('#game/') ? decodeURIComponent(location.hash.slice(6)) : '';
  const closed = new Set([...document.querySelectorAll('#list details:not([open])')].map(d => d.dataset.cat));
  const groups = {};
  GAMES.filter(g => g.title.toLowerCase().includes(q)).forEach(g => (groups[g.cat] ||= []).push(g));
  $('#list').innerHTML = Object.keys(groups).sort().map(cat => `
    <details data-cat="${esc(cat)}" ${q || !closed.has(cat) ? 'open' : ''}>
      <summary>${esc(cat)} (${groups[cat].length})</summary>
      ${groups[cat].map(g => `<a href="${link(g)}" class="${g.id === current ? 'on' : ''}"><i style="background:hsl(${hue(g.id)} 55% 42%)"></i>${esc(g.title)}</a>`).join('')}
    </details>`).join('') || '<p class="empty" style="padding:12px">No games match.</p>';
}

function home(favsOnly) {
  const recent = GAMES.filter(g => stat(g.id).last).sort(sorters.recent).slice(0, 12);
  const games = GAMES.filter(g => !favsOnly || save.favs.includes(g.id)).sort(sorters[sort]);
  $('#main').innerHTML = `<div class="page">
    ${!favsOnly && recent.length ? `<h2>Recent games</h2><div class="shelf">${recent.map(card).join('')}</div>` : ''}
    <h2>${favsOnly ? 'Favourites' : 'All games'} <small>(${games.length})</small>
      <select id="sort" aria-label="Sort games"><option value="az">A to Z</option><option value="recent">Recently played</option><option value="played">Most played</option></select></h2>
    ${games.length ? `<div class="grid">${games.map(card).join('')}</div>` : '<p class="empty">Open a game and press ★ to add it here.</p>'}
  </div>`;
  $('#sort').value = sort;
  $('#sort').onchange = e => { sort = e.target.value; home(favsOnly); };
}

function detail(g) {
  const s = stat(g.id), fav = save.favs.includes(g.id);
  const more = GAMES.filter(x => x.cat === g.cat && x.id !== g.id);
  $('#main').innerHTML = `
    <div class="hero">${art(g)}<h1>${esc(g.title)}</h1></div>
    <div class="playbar">
      <button class="play" id="play">▶ PLAY</button>
      <div class="stat">Last played<b>${when(s.last)}</b></div>
      <div class="stat">Play time<b>${time(s.secs)}</b></div>
      <div class="stat">Category<b>${esc(g.cat)}</b></div>
      <button class="fav ${fav ? 'on' : ''}" id="fav" title="Favourite" aria-pressed="${fav}">★</button>
    </div>
    <div class="page"><h2>More ${esc(g.cat)} games</h2><div class="shelf">${more.map(card).join('')}</div></div>`;
  $('#play').onclick = () => play(g);
  $('#fav').onclick = () => {
    save.favs = fav ? save.favs.filter(i => i !== g.id) : [...save.favs, g.id];
    persist();
    detail(g);
  };
}

let session = null;

function mount(g) {
  const stage = $('#stage');
  stage.innerHTML = '';
  if (g.flash) {
    const start = () => {
      if (session?.game !== g) return;
      stage.innerHTML = '';
      const p = window.RufflePlayer.newest().createPlayer();
      stage.append(p);
      p.load(g.url);
    };
    if (window.RufflePlayer?.newest) return start();
    const s = document.createElement('script');
    s.src = 'https://unpkg.com/@ruffle-rs/ruffle';
    s.onload = start;
    s.onerror = () => { stage.innerHTML = '<p class="empty" style="padding:30px">The Flash player could not load on this network.</p>'; };
    document.head.append(s);
  } else {
    const f = document.createElement('iframe');
    // No allow-top-navigation: a game cannot redirect the whole site.
    f.setAttribute('sandbox', 'allow-scripts allow-same-origin allow-forms allow-pointer-lock allow-modals allow-orientation-lock allow-downloads');
    f.allow = 'autoplay; fullscreen; gamepad; pointer-lock';
    f.src = g.url;
    f.title = g.title;
    f.onload = () => f.focus();
    stage.append(f);
  }
}

function play(g) {
  session = { game: g, start: Date.now() };
  save.stats[g.id] = { ...stat(g.id), last: Date.now() };
  persist();
  $('#ptitle').textContent = g.title;
  $('#newtab').href = g.url;
  $('#newtab').hidden = !!g.flash;
  $('#player').hidden = false;
  mount(g);
}

function bank() {
  if (!session) return;
  const { game, start } = session;
  save.stats[game.id] = { ...stat(game.id), secs: stat(game.id).secs + (Date.now() - start) / 1000 };
  session.start = Date.now();
  persist();
}

function close() {
  if (!session) return;
  bank();
  session = null;
  if (document.fullscreenElement) document.exitFullscreen();
  $('#stage').innerHTML = '';
  $('#player').hidden = true;
}

function route() {
  close();
  const h = location.hash;
  if (h === '#random') {
    location.replace(link(GAMES[Math.floor(Math.random() * GAMES.length)]));
    return;
  }
  const g = h.startsWith('#game/') && byId[decodeURIComponent(h.slice(6))];
  if (g) detail(g); else home(h === '#favs');
  document.querySelectorAll('[data-nav]').forEach(a => a.classList.toggle('on', a.dataset.nav === (h === '#favs' ? 'favs' : 'home')));
  $('#main').scrollTop = 0;
  $('aside').classList.remove('open');
  sidebar();
}

$('#search').oninput = sidebar;
$('#menu').onclick = () => $('aside').classList.toggle('open');
$('#back').onclick = () => { close(); route(); };
$('#reload').onclick = () => session && mount(session.game);
$('#full').onclick = () => $('#stage').requestFullscreen?.();
addEventListener('hashchange', route);
addEventListener('pagehide', bank);
route();
