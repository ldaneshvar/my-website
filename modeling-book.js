// Modeling page (/modeling): shoot rows + full-screen viewer.
// Runs after script.js, which handles Lenis, the nav, email links and
// .reveal fades.

(() => {
  'use strict';

  const root = document.documentElement;
  const nav = document.getElementById('nav');
  const setNavHeight = () => {
    if (nav) root.style.setProperty('--nav-h', `${nav.offsetHeight}px`);
  };
  setNavHeight();

  const book = document.querySelector('.book');
  if (!book) return;

  const ratio = img => img.getAttribute('width') / img.getAttribute('height');

  const shoots = [...book.querySelectorAll('.book__shoot')].map(el => ({
    el,
    singleRow: el.hasAttribute('data-single-row'),
    // data-rows="3,3" fixes how many photos go in each row on wider screens
    rowCounts: (el.dataset.rows || '').split(',').map(Number).filter(n => n > 0),
    tiles: [],
  }));

  // Set further down once the viewer is ready; until then taps do nothing.
  let openViewer = null;

  // Wrap every photo in a button so it can open the viewer.
  const photos = [];
  shoots.forEach(shoot => {
    [...shoot.el.querySelectorAll('img')].forEach(img => {
      const index = photos.length;
      photos.push(img);
      const tile = document.createElement('button');
      tile.type = 'button';
      tile.className = 'book__open';
      tile.setAttribute('aria-label', `View larger: ${img.alt}`);
      // Grow in proportion to aspect ratio so every photo in a row is the
      // same height. x100 keeps flex-grow above 1 for lone portraits.
      tile.style.flex = `${ratio(img) * 100} 1 0%`;
      const media = img.closest('picture') || img;
      media.replaceWith(tile);
      tile.appendChild(media);
      tile.addEventListener('click', () => openViewer?.(index));
      shoot.tiles.push(tile);
    });
  });

  const tileRatio = tile => ratio(tile.querySelector('img'));

  // Split one shoot into rows whose summed aspect ratios land close to
  // `target`, choosing the split with the least total error.
  const splitIntoRows = (tiles, target) => {
    const n = tiles.length;
    const best = new Array(n + 1).fill(Infinity);
    const end = new Array(n);
    best[n] = 0;
    for (let i = n - 1; i >= 0; i--) {
      let sum = 0;
      for (let j = i; j < n; j++) {
        sum += tileRatio(tiles[j]);
        const cost = Math.log(sum / target) ** 2 + best[j + 1];
        if (cost < best[i]) {
          best[i] = cost;
          end[i] = j + 1;
        }
      }
    }
    const rows = [];
    for (let i = 0; i < n; i = end[i]) rows.push(tiles.slice(i, end[i]));
    return rows;
  };

  const rowObserver = 'IntersectionObserver' in window
    ? new IntersectionObserver((entries, obs) => {
        entries.forEach(entry => {
          if (entry.isIntersecting) {
            entry.target.classList.add('is-in');
            obs.unobserve(entry.target);
          }
        });
      }, { threshold: 0, rootMargin: '0px 0px -40px 0px' })
    : null;

  const narrow = window.matchMedia('(max-width: 699px)');
  let lastPlan = '';
  let rows = [];

  const layout = () => {
    setNavHeight();
    const width = shoots[0].el.clientWidth;
    const viewH = window.innerHeight;
    // Aim for rows about 70% of the screen tall, so photos read large.
    const targetHeight = Math.min(Math.max(viewH * 0.72, 360), 720);
    const target = width / targetHeight;

    const plan = shoots.map(shoot => {
      if (narrow.matches) return shoot.tiles.map(t => [t]);
      if (shoot.singleRow) return [shoot.tiles];
      if (shoot.rowCounts.length) {
        let i = 0;
        return shoot.rowCounts.map(n => shoot.tiles.slice(i, (i += n))).filter(row => row.length);
      }
      return splitIntoRows(shoot.tiles, target);
    });

    const key = plan.map(r => r.map(row => row.length).join(',')).join('|');
    if (key !== lastPlan) {
      const firstBuild = lastPlan === '';
      lastPlan = key;
      rows = [];
      plan.forEach((shootRows, i) => {
        const els = shootRows.map(rowTiles => {
          const el = document.createElement('div');
          el.className = 'book__row';
          rowTiles.forEach(t => el.appendChild(t));
          rows.push({ el, sum: rowTiles.reduce((a, t) => a + tileRatio(t), 0), count: rowTiles.length });
          return el;
        });
        shoots[i].el.replaceChildren(...els);
      });
      rows.forEach(({ el }) => {
        if (firstBuild && rowObserver) rowObserver.observe(el);
        else el.classList.add('is-in');
      });
    }

    // Cap row height so a lone wide photo never runs past the screen;
    // the row narrows and centres instead of cropping.
    const gap = parseFloat(getComputedStyle(rows[0].el).columnGap) || 0;
    const maxHeight = Math.min(viewH * 0.86, 980);
    rows.forEach(({ el, sum, count }) => {
      el.style.maxWidth = narrow.matches ? '' : `${maxHeight * sum + gap * (count - 1)}px`;
    });
  };

  layout();
  let frame = 0;
  window.addEventListener('resize', () => {
    cancelAnimationFrame(frame);
    frame = requestAnimationFrame(layout);
  });

  /* ---------------------------------------------------------------
     Full-screen viewer
     --------------------------------------------------------------- */
  const viewer = document.querySelector('.book-viewer');
  if (!viewer || typeof viewer.showModal !== 'function') return;

  const viewerImg = viewer.querySelector('.book-viewer__img');
  const counter = viewer.querySelector('.book-viewer__count');
  let current = 0;

  const show = i => {
    current = (i + photos.length) % photos.length;
    const photo = photos[current];
    viewerImg.src = photo.dataset.full || photo.getAttribute('src');
    viewerImg.alt = photo.alt;
    counter.textContent = `${current + 1} / ${photos.length}`;
    // Warm the neighbours so arrowing feels instant.
    [current + 1, current - 1].forEach(j => {
      const next = photos[(j + photos.length) % photos.length];
      new Image().src = next.dataset.full || next.getAttribute('src');
    });
  };

  openViewer = i => {
    show(i);
    root.classList.add('book-viewer-open');
    viewer.showModal();
  };

  viewer.addEventListener('close', () => root.classList.remove('book-viewer-open'));
  viewer.querySelector('.book-viewer__close').addEventListener('click', () => viewer.close());
  viewer.querySelector('.book-viewer__prev').addEventListener('click', () => show(current - 1));
  viewer.querySelector('.book-viewer__next').addEventListener('click', () => show(current + 1));

  viewer.addEventListener('keydown', e => {
    if (e.key === 'ArrowRight') { e.preventDefault(); show(current + 1); }
    if (e.key === 'ArrowLeft')  { e.preventDefault(); show(current - 1); }
  });

  // Swipe left or right on touch screens; tap the dark area to close.
  let startX = null;
  let startY = 0;
  let swiped = false;
  viewer.addEventListener('pointerdown', e => {
    startX = e.clientX;
    startY = e.clientY;
    swiped = false;
  });
  viewer.addEventListener('pointerup', e => {
    if (startX === null) return;
    const dx = e.clientX - startX;
    const dy = e.clientY - startY;
    startX = null;
    if (Math.abs(dx) > 40 && Math.abs(dx) > Math.abs(dy)) {
      swiped = true;
      show(current + (dx < 0 ? 1 : -1));
    }
  });
  viewer.addEventListener('pointercancel', () => { startX = null; });
  viewer.addEventListener('click', e => {
    if (swiped) { swiped = false; return; }
    if (e.target === viewer) viewer.close();
  });
})();

// Dated notes (like a temporary city) hide themselves once their last day has passed.
document.querySelectorAll('[data-until]').forEach(el => {
  if (Date.now() > new Date(`${el.dataset.until}T23:59:59`).getTime()) el.hidden = true;
});
