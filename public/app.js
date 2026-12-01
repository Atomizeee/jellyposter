'use strict';
const $ = (id) => document.getElementById(id);

let state = { nowPlaying: [], recent: [], config: { slideSeconds: 12, pollSeconds: 5, title: '' } };
let lastMode = null;
let idx = 0;
let shown = null; // the item currently on screen
let slideTimer = null;
let pollTimer = null;
let kbFlip = false;

const wide = window.matchMedia('(min-aspect-ratio: 5/4)');
const mode = () => (state.nowPlaying.length ? 'playing' : 'recent');
const list = () => (mode() === 'playing' ? state.nowPlaying : state.recent);

// Crossfade a new image into a container. kenburns adds a slow zoom.
function crossfade(container, url, { kenburns = false, detectShape = false } = {}) {
  if (!url) {
    const old = [...container.children];
    old.forEach((o) => o.classList.remove('in'));
    setTimeout(() => old.forEach((o) => o.remove()), 1400);
    return;
  }
  const img = new Image();
  img.className = 'layer';
  img.alt = '';
  img.onload = () => {
    const old = [...container.children];
    if (detectShape) {
      // Album art is ~1:1; movie and show posters stay 2:3.
      const r = img.naturalWidth / (img.naturalHeight || 1);
      container.classList.toggle('square', r > 0.85 && r < 1.18);
    }
    if (kenburns) {
      kbFlip = !kbFlip;
      img.classList.add(kbFlip ? 'kb-a' : 'kb-b');
    }
    container.appendChild(img);
    requestAnimationFrame(() => requestAnimationFrame(() => img.classList.add('in')));
    old.forEach((o) => o.classList.remove('in'));
    setTimeout(() => old.forEach((o) => o.remove()), 1500);
  };
  img.src = url;
}

function replay(el) {
  el.classList.remove('swap');
  void el.offsetWidth; // restart the CSS animation
  el.classList.add('swap');
}

function renderInfo(item) {
  const playing = mode() === 'playing';
  const label = $('label');
  label.textContent = playing ? 'Now playing' : 'Recently added';
  label.classList.toggle('playing', playing);
  $('screen-title').textContent = state.config.title || '';

  $('title').textContent = item.title;
  $('subtitle').textContent = item.subtitle || (playing && item.user ? `Watched by ${item.user}` : '');
  const meta = [...item.meta, ...item.genres];
  if (playing && item.subtitle && item.user) meta.push(item.user);
  $('meta').textContent = meta.join('  ·  ');
  $('overview').textContent = item.overview || '';
  updateProgress(item);
}

function updateProgress(item) {
  const box = $('progress');
  const showBar = mode() === 'playing' && item.progress != null;
  box.hidden = !showBar;
  if (!showBar) return;
  box.classList.toggle('paused', !!item.paused);
  $('bar').style.width = `${Math.round(item.progress * 1000) / 10}%`;
}

// Backdrops are only used in the landscape layout, so don't download them otherwise.
function paintBackdrop(item) {
  crossfade($('backdrop'), wide.matches ? item.backdrop : null, { kenburns: true });
}

function show(item) {
  shown = item;
  $('empty').hidden = true;
  renderInfo(item);
  replay($('info'));
  crossfade($('poster'), item.poster, { detectShape: true });
  crossfade($('bg'), item.poster);
  paintBackdrop(item);
}

function showEmpty() {
  shown = null;
  $('empty').hidden = false;
  $('title').textContent = '';
  $('subtitle').textContent = '';
  $('meta').textContent = '';
  $('overview').textContent = '';
  $('progress').hidden = true;
  $('label').textContent = '';
  crossfade($('poster'), null);
  crossfade($('bg'), null);
  crossfade($('backdrop'), null);
}

function tick() {
  const l = list();
  if (!l.length) return showEmpty();
  idx = (idx + 1) % l.length;
  if (!shown || l[idx].key !== shown.key) show(l[idx]);
}

async function poll() {
  try {
    const res = await fetch('/api/state', { cache: 'no-store' });
    if (!res.ok) throw new Error(res.status);
    const next = await res.json();
    $('err').hidden = true;

    const prevSlide = state.config.slideSeconds;
    state = next;

    const l = list();
    if (!l.length) {
      lastMode = null;
      return showEmpty();
    }

    if (mode() !== lastMode) {
      // switched between "now playing" and "recently added": show right away
      lastMode = mode();
      idx = 0;
      show(l[0]);
    } else if (!shown) {
      idx = 0;
      show(l[0]);
    } else if (mode() === 'playing') {
      // keep progress bar and pause state live; move on if the item stopped
      const cur = l.find((i) => i.key === shown.key);
      if (cur) updateProgress(cur);
      else { idx = 0; show(l[0]); }
    }

    if (!slideTimer || prevSlide !== next.config.slideSeconds) {
      clearInterval(slideTimer);
      slideTimer = setInterval(tick, next.config.slideSeconds * 1000);
    }
  } catch (e) {
    $('err').hidden = false;
  } finally {
    clearTimeout(pollTimer);
    pollTimer = setTimeout(poll, (state.config.pollSeconds || 5) * 1000);
  }
}

// Rotate a screen or resize the window: load/unload the backdrop for the new layout.
wide.addEventListener('change', () => { if (shown) paintBackdrop(shown); });

poll();
