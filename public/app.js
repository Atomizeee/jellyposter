'use strict';
const $ = (id) => document.getElementById(id);

let state = { nowPlaying: [], recent: [], config: { slideSeconds: 12, pollSeconds: 5, title: '' } };
let lastMode = null;
let idx = 0;
let shownKey = null;
let slideTimer = null;
let pollTimer = null;

const mode = () => (state.nowPlaying.length ? 'playing' : 'recent');
const list = () => (mode() === 'playing' ? state.nowPlaying : state.recent);

function crossfade(container, url) {
  if (!url) {
    container.replaceChildren();
    return;
  }
  const img = new Image();
  img.className = 'layer';
  img.alt = '';
  img.onload = () => {
    const old = [...container.children];
    container.appendChild(img);
    requestAnimationFrame(() => img.classList.add('in'));
    setTimeout(() => old.forEach((o) => o.remove()), 1300);
  };
  img.src = url;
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
  updateProgress(item);
}

function updateProgress(item) {
  const box = $('progress');
  const show = mode() === 'playing' && item.progress != null;
  box.hidden = !show;
  if (!show) return;
  box.classList.toggle('paused', !!item.paused);
  $('bar').style.width = `${Math.round(item.progress * 1000) / 10}%`;
}

function show(item) {
  shownKey = item.key;
  renderInfo(item);
  crossfade($('poster'), item.poster);
  crossfade($('bg'), item.poster);
}

function showEmpty() {
  shownKey = null;
  $('empty').hidden = false;
  $('title').textContent = '';
  $('subtitle').textContent = '';
  $('meta').textContent = '';
  $('progress').hidden = true;
  $('label').textContent = '';
  $('poster').replaceChildren();
  $('bg').replaceChildren();
}

function tick() {
  const l = list();
  if (!l.length) return showEmpty();
  idx = (idx + 1) % l.length;
  if (l[idx].key !== shownKey) show(l[idx]);
}

async function poll() {
  try {
    const res = await fetch('/api/state', { cache: 'no-store' });
    if (!res.ok) throw new Error(res.status);
    const next = await res.json();
    $('err').hidden = true;

    const prevSlide = state.config.slideSeconds;
    state = next;
    $('empty').hidden = true;

    const l = list();
    if (!l.length) return showEmpty();

    if (mode() !== lastMode) {
      // switched between "now playing" and "recently added": show right away
      lastMode = mode();
      idx = 0;
      show(l[0]);
    } else if (shownKey == null) {
      idx = 0;
      show(l[0]);
    } else if (mode() === 'playing') {
      // keep progress bar and pause state live; drop slides that ended
      const cur = l.find((i) => i.key === shownKey);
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

poll();
