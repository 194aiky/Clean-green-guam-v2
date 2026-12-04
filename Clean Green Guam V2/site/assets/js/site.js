/* Clean Green Guam v2: small progressive enhancements. Everything works without JS except the animation. */
(function () {
  'use strict';
  var reduce = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  /* Header turns solid after the first scroll */
  var header = document.querySelector('.site-header');
  function onScroll() { if (header) header.classList.toggle('is-solid', window.scrollY > 40); }
  onScroll();
  window.addEventListener('scroll', onScroll, { passive: true });

  /* Mobile menu */
  var btn = document.querySelector('.menu-btn');
  var nav = document.getElementById('site-nav');
  if (btn && nav) {
    function setOpen(open) {
      btn.setAttribute('aria-expanded', String(open));
      btn.querySelector('.menu-btn__text').textContent = open ? 'Close' : 'Menu';
      nav.classList.toggle('is-open', open);
      document.body.classList.toggle('menu-open', open);
    }
    btn.addEventListener('click', function () { setOpen(btn.getAttribute('aria-expanded') !== 'true'); });
    document.addEventListener('keydown', function (e) { if (e.key === 'Escape') setOpen(false); });
    nav.addEventListener('click', function (e) { if (e.target.closest('a')) setOpen(false); });
  }

  /* Water story: steps drive which chambers are "on" */
  var story = document.querySelector('[data-story]');
  if (story) {
    var steps = [].slice.call(story.querySelectorAll('.story__step'));
    var parts = [].slice.call(story.querySelectorAll('[data-from]'));
    var outs = story.querySelector('.reading--out');
    var counted = false;
    var current = 0;
    [].forEach.call(outs.querySelectorAll('[data-to]'), function (el) { el.textContent = '\u2013'; });

    function countUp() {
      if (counted) return;
      counted = true;
      [].forEach.call(outs.querySelectorAll('[data-to]'), function (el) {
        var to = +el.getAttribute('data-to');
        if (reduce) { el.textContent = to; return; }
        var from = +el.getAttribute('data-start'), t0 = null;
        function tick(t) {
          if (t0 === null) t0 = t;
          var p = Math.min((t - t0) / 1400, 1), e = 1 - Math.pow(1 - p, 3);
          el.textContent = Math.round(from + (to - from) * e);
          if (p < 1) requestAnimationFrame(tick);
        }
        requestAnimationFrame(tick);
      });
    }
    function apply(n) {
      current = n;
      steps.forEach(function (s, i) { s.classList.toggle('is-active', i === n - 1); });
      parts.forEach(function (p) { p.classList.toggle('is-on', n >= +p.getAttribute('data-from')); });
      if (n >= 5) { outs.classList.add('is-on'); countUp(); }
    }
    var ticking = false;
    function measure() {
      ticking = false;
      var line = window.innerHeight * 0.6, n = 0;
      steps.forEach(function (s, i) { var r = s.getBoundingClientRect(); if (r.top + r.height / 2 < line) n = i + 1; });
      if (n !== current) apply(n);
    }
    window.addEventListener('scroll', function () { if (!ticking) { ticking = true; requestAnimationFrame(measure); } }, { passive: true });
    window.addEventListener('resize', measure);
    measure();
  }

  /* Result bars grow when they scroll into view */
  var bars = document.querySelector('.bars');
  if (bars) {
    if (reduce || !('IntersectionObserver' in window)) { bars.classList.add('is-static'); }
    else {
      new IntersectionObserver(function (entries, obs) {
        entries.forEach(function (e) { if (e.isIntersecting) { bars.classList.add('is-in'); obs.disconnect(); } });
      }, { threshold: 0.35 }).observe(bars);
    }
  }
})();
