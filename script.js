// Minimal progressive enhancement. No frameworks, no dependencies.

(() => {
  'use strict';

  /* ---------------------------------------------------------------
     Smooth scroll via Lenis
     Lenis is loaded from CDN just before this script. If it's
     available and the user hasn't opted into reduced motion,
     we initialize it and drive it with requestAnimationFrame.
     --------------------------------------------------------------- */
  const prefersReduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  let lenis = null;

  if (typeof Lenis !== 'undefined' && !prefersReduced) {
    lenis = new Lenis({
      duration: 1.1,
      easing: (t) => Math.min(1, 1.001 - Math.pow(2, -10 * t)),
      smoothWheel: true,
      wheelMultiplier: 1,
      touchMultiplier: 1.5,
    });

    const raf = (time) => {
      lenis.raf(time);
      requestAnimationFrame(raf);
    };
    requestAnimationFrame(raf);
  }

  // Hijack anchor links so they use Lenis-driven scroll
  document.querySelectorAll('a[href^="#"]').forEach((link) => {
    link.addEventListener('click', (e) => {
      const href = link.getAttribute('href');
      if (!href || href === '#') return;
      const target = document.querySelector(href);
      if (!target) return;
      e.preventDefault();
      if (lenis) {
        lenis.scrollTo(target, { offset: -80 });
      } else {
        target.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }
    });
  });

  /* ---------------------------------------------------------------
     Nav: mobile toggle + hairline on scroll
     --------------------------------------------------------------- */
  const nav = document.getElementById('nav');
  const toggle = nav?.querySelector('.nav__toggle');
  const toggleLabel = toggle?.querySelector('.nav__toggle-label');
  const navLinks = nav?.querySelectorAll('.nav__links a');

  if (toggle && nav) {
    toggle.addEventListener('click', () => {
      const isOpen = nav.classList.toggle('is-open');
      toggle.setAttribute('aria-expanded', isOpen ? 'true' : 'false');
      if (toggleLabel) toggleLabel.textContent = isOpen ? 'Close' : 'Menu';
    });

    navLinks?.forEach(a => a.addEventListener('click', () => {
      if (nav.classList.contains('is-open')) {
        nav.classList.remove('is-open');
        toggle.setAttribute('aria-expanded', 'false');
        if (toggleLabel) toggleLabel.textContent = 'Menu';
      }
    }));
  }

  const onScroll = () => {
    nav?.classList.toggle('is-scrolled', window.scrollY > 4);
  };
  onScroll();
  window.addEventListener('scroll', onScroll, { passive: true });

  /* ---------------------------------------------------------------
     Email obfuscation: build mailto links at runtime from data-user
     and data-domain attributes. This keeps the address out of the
     static HTML so casual scrapers don't pick it up.
     --------------------------------------------------------------- */
  document.querySelectorAll('.email-link').forEach(link => {
    const user = link.dataset.user;
    const domain = link.dataset.domain;
    if (!user || !domain) return;
    const email = `${user}@${domain}`;
    const subject = link.dataset.subject || 'Hello, Lidia';
    link.href = `mailto:${email}?subject=${encodeURIComponent(subject)}`;
    if (link.hasAttribute('data-replace-text')) {
      link.textContent = email;
    }
  });

  /* ---------------------------------------------------------------
     Contact form: assemble a mailto: URL on submit so we don't
     need a backend. Subject is fixed, body is composed from fields.
     --------------------------------------------------------------- */
  const contactForm = document.querySelector('.contact__form');
  if (contactForm) {
    contactForm.addEventListener('submit', e => {
      e.preventDefault();
      const data = new FormData(contactForm);
      const name = (data.get('name') || '').toString().trim();
      const fromEmail = (data.get('email') || '').toString().trim();
      const message = (data.get('message') || '').toString().trim();
      const user = contactForm.dataset.user;
      const domain = contactForm.dataset.domain;
      if (!user || !domain) return;
      const to = `${user}@${domain}`;
      const subject = encodeURIComponent('Hello, Lidia');
      const body = encodeURIComponent(
        `${message}\n\nFrom: ${name}\nReply to: ${fromEmail}`
      );
      window.location.href = `mailto:${to}?subject=${subject}&body=${body}`;
    });
  }

  /* ---------------------------------------------------------------
     Footer: current year
     --------------------------------------------------------------- */
  const yearEl = document.querySelector('[data-year]');
  if (yearEl) yearEl.textContent = String(new Date().getFullYear());

  /* ---------------------------------------------------------------
     Footer: live San Francisco time
     Updates every minute. Uses Intl.DateTimeFormat with the
     America/Los_Angeles timezone so it adjusts for daylight saving
     automatically and is accurate no matter where the visitor is.
     --------------------------------------------------------------- */
  const sfTimeEl = document.querySelector('[data-sf-time]');
  if (sfTimeEl) {
    const updateSFTime = () => {
      const raw = new Intl.DateTimeFormat('en-US', {
        timeZone: 'America/Los_Angeles',
        hour: 'numeric',
        minute: '2-digit',
        hour12: true,
      }).format(new Date());
      const clean = raw.replace(' ', '').toLowerCase();
      sfTimeEl.textContent = `${clean} in San Francisco`;
    };
    updateSFTime();
    setInterval(updateSFTime, 60_000);
  }

  /* ---------------------------------------------------------------
     Image protection
     Disable right-click context menu on images (stops casual
     "Save image as..."). Anyone with developer tools can still
     download, but this deters lazy stealers.
     --------------------------------------------------------------- */
  document.querySelectorAll('img').forEach((img) => {
    img.addEventListener('contextmenu', (e) => e.preventDefault());
    img.setAttribute('draggable', 'false');
  });

  /* ---------------------------------------------------------------
     Modeling gallery rows
     Photos sharing a data-shoot value are split into full-width rows
     so each shoot starts on its own row and ends flush. Rows are
     chosen so their summed aspect ratios land near ROW_TARGET.
     Phones get one photo per row.
     --------------------------------------------------------------- */
  const gallery = document.querySelector('.modeling__gallery');
  if (gallery) {
    const photos = [...gallery.querySelectorAll('.modeling__photo')];
    const ratio = img => img.getAttribute('width') / img.getAttribute('height');
    const ROW_TARGET = 2.6;

    const shoots = [];
    photos.forEach(img => {
      const last = shoots[shoots.length - 1];
      if (last && last.name === img.dataset.shoot) last.photos.push(img);
      else shoots.push({ name: img.dataset.shoot, photos: [img] });
    });

    const splitIntoRows = items => {
      const n = items.length;
      const best = new Array(n + 1).fill(Infinity);
      const rowEnd = new Array(n);
      best[n] = 0;
      for (let i = n - 1; i >= 0; i--) {
        let sum = 0;
        for (let j = i; j < n; j++) {
          sum += ratio(items[j]);
          const cost = Math.log(sum / ROW_TARGET) ** 2 + best[j + 1];
          if (cost < best[i]) {
            best[i] = cost;
            rowEnd[i] = j + 1;
          }
        }
      }
      const rows = [];
      for (let i = 0; i < n; i = rowEnd[i]) rows.push(items.slice(i, rowEnd[i]));
      return rows;
    };

    const narrow = window.matchMedia('(max-width: 699px)');
    const layoutGallery = () => {
      const rows = narrow.matches
        ? photos.map(img => [img])
        : shoots.flatMap(shoot => splitIntoRows(shoot.photos));
      gallery.replaceChildren(...rows.map(row => {
        const el = document.createElement('div');
        el.className = 'modeling__row';
        row.forEach(img => {
          // x100 keeps flex-grow above 1; a lone portrait (ratio < 1) would otherwise not fill the row.
          img.style.flex = `${ratio(img) * 100} 1 0%`;
          el.appendChild(img);
        });
        return el;
      }));
      gallery.classList.add('is-rows');
    };

    layoutGallery();
    narrow.addEventListener('change', layoutGallery);
  }

  /* ---------------------------------------------------------------
     Scroll-triggered reveals
     Elements with class="reveal" fade up when scrolled into view.
     Uses IntersectionObserver — no library, no scroll listener.
     --------------------------------------------------------------- */
  const reveals = document.querySelectorAll('.reveal');
  if ('IntersectionObserver' in window && reveals.length) {
    const observer = new IntersectionObserver((entries, obs) => {
      entries.forEach(entry => {
        if (entry.isIntersecting) {
          entry.target.classList.add('is-revealed');
          obs.unobserve(entry.target);
        }
      });
    }, {
      // Fire as soon as any part is 40px into view. A ratio threshold
      // (say 0.12) can never be met by an element taller than ~8 screens,
      // like the modeling gallery on a phone, which then stays invisible.
      threshold: 0,
      rootMargin: '0px 0px -40px 0px'
    });
    reveals.forEach(el => observer.observe(el));
  } else {
    // Fallback: no IntersectionObserver support, show everything immediately
    reveals.forEach(el => el.classList.add('is-revealed'));
  }

})();
