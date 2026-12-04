/**
 * Clean Green Guam v2 page generator (Scalority).
 * Writes plain HTML into site/. The result needs no server and no build step to open.
 * Run: node gen/build.mjs
 * Edit copy in this file, then run it again. Relative links are used everywhere,
 * so site/index.html opens by double-click and also works on any host.
 */
import { readFileSync, writeFileSync, mkdirSync, existsSync, statSync } from 'node:fs';
import { join, dirname } from 'node:path';

const ROOT = new URL('..', import.meta.url).pathname;
const OUT = join(ROOT, 'site');
const J = (p) => JSON.parse(readFileSync(join(ROOT, p), 'utf8'));
const site = J('data/site.json');
const pagesList = J('data/pages.json');
const models = J('data/models.json');
const nsf = J('data/nsf.json');
const timeline = J('data/timeline.json');
const resources = J('data/resources.json');
const photoList = J('data/photos.json').photos;
const manifest = J('data/photos.generated.json');
const confirms = [];

const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const P = Object.fromEntries(pagesList.map((p) => [p.slug, p]));

/* ---------- link and image helpers (all relative) ---------- */
let R = './'; // prefix for the page being rendered
const L = (path) => {
  const [p, h] = path.split('#');
  const hash = h ? '#' + h : '';
  if (p.endsWith('/')) return R + p.slice(1) + 'index.html' + hash;
  return R + p.slice(1) + hash;
};
const A = (p) => `${R}assets/${p}`;

const HERO_DIM = { lift: [1400, 1050], visit: [1400, 1050] };
function heroPic(id, { pos = '50% 50%', eager = false } = {}) {
  const [w, h] = HERO_DIM[id] || [1400, 788];
  const set = [800, 1400, 2200].filter((x) => existsSync(join(OUT, `assets/img/hero/${id}-${x}.avif`))).map((x) => `${A(`img/hero/${id}-${x}.avif`)} ${x}w`).join(', ');
  return `<div class="hero__media"><picture><source type="image/avif" srcset="${set}" sizes="100vw"><img src="${A(`img/hero/${id}-1400.jpg`)}" width="${w}" height="${h}" alt="" style="object-position:${pos}" ${eager ? 'fetchpriority="high"' : 'loading="lazy"'} decoding="async"></picture></div>`;
}
const photoById = (id) => photoList.find((p) => p.id === id);
function photoPic(id, sizes = '(min-width: 62rem) 33vw, 100vw', { alt, lazy = true } = {}) {
  const p = photoById(id), m = manifest[id];
  if (!p || !m) throw new Error('Missing photo ' + id);
  const set = (f) => m.widths.map((w) => `${A(`img/photos/${id}-${w}.${f}`)} ${w}w`).join(', ');
  const fb = m.widths.includes(800) ? 800 : m.widths[m.widths.length - 1];
  return `<picture><source type="image/avif" srcset="${set('avif')}" sizes="${sizes}"><source type="image/webp" srcset="${set('webp')}" sizes="${sizes}"><img src="${A(`img/photos/${id}-${fb}.jpg`)}" width="${m.w}" height="${m.h}" alt="${esc(alt ?? p.alt)}" ${lazy ? 'loading="lazy"' : ''} decoding="async"></picture>`;
}
function mosaic(group, limit = 99) {
  const items = photoList.filter((p) => p.group === group && manifest[p.id]).slice(0, limit);
  return `<ul class="mosaic">${items.map((p) => `<li><figure>${photoPic(p.id, '(min-width: 62rem) 40vw, 100vw')}<figcaption>${esc(p.caption)}</figcaption></figure></li>`).join('')}</ul>`;
}

/* ---------- data renderers ---------- */
function specTable(key) {
  const s = models[key];
  const cols = s.models.length + 1;
  const head = `<tr><th scope="col">Model</th>${s.models.map((m) => `<th scope="col">${esc(m)}</th>`).join('')}</tr>`;
  const body = s.groups.map((g) => {
    const title = g.title ? `<tr class="spec__group"><th scope="rowgroup" colspan="${cols}">${esc(g.title)}</th></tr>` : '';
    const rows = g.rows.map(([label, vals]) => {
      if (vals.length !== s.models.length) throw new Error(`models.json row ${label} in ${key}`);
      return `<tr><th scope="row">${esc(label)}</th>${vals.map((v) => `<td>${esc(v)}</td>`).join('')}</tr>`;
    }).join('');
    return title + rows;
  }).join('');
  return `<div class="table-scroll" role="region" aria-labelledby="${key}-spec-title" tabindex="0"><table class="spec"><caption class="visually-hidden">${esc(s.title)} design specifications by model</caption><thead>${head}</thead><tbody>${body}</tbody></table></div><p class="note" style="margin-top:.75rem">${esc(s.effluent)} ${esc(s.footnote)}</p>`;
}
function nsfTables() {
  return nsf.tests.map((t) => `<div class="nsf" id="nsf-${t.id}"><h3 class="nsf__title" id="nsf-${t.id}-title">${esc(t.title)}</h3><p class="nsf__meta">${esc(t.standard)}. ${esc(t.subtitle)} Test conditions: ${esc(t.conditions)}.</p><div class="table-scroll" role="region" aria-labelledby="nsf-${t.id}-title" tabindex="0"><table class="data"><thead><tr><th scope="col">Parameter</th><th scope="col">Influent average (mg/L)</th><th scope="col">Effluent average (mg/L)</th></tr></thead><tbody>${t.rows.map(([p, a, b]) => `<tr><th scope="row">${esc(p)}</th><td>${esc(a)}</td><td>${esc(b)}</td></tr>`).join('')}</tbody></table></div><ul class="note-list">${t.notes.map((n) => `<li>${esc(n)}</li>`).join('')}</ul></div>`).join('');
}
function fileSize(f) {
  const p = join(OUT, 'assets/pdf', f);
  if (!existsSync(p)) return '';
  const kb = statSync(p).size / 1024;
  return kb > 1024 ? (kb / 1024).toFixed(1) + ' MB' : Math.round(kb) + ' KB';
}
function fileList(items = resources) {
  return `<ul class="files">${items.map((r) => `<li><div><h3>${esc(r.title)}</h3><p>${esc(r.description)}</p></div><p class="files__actions"><a class="textlink" href="${L(r.readPath)}">Read online</a><a class="btn btn--line btn--small" href="${A('pdf/' + r.file)}" download>Download PDF (${esc(r.pages)}, ${fileSize(r.file)})</a></p></li>`).join('')}</ul>`;
}
function timelineHTML(rows = timeline, cls = '') {
  return `<ol class="timeline ${cls}">${rows.map((t) => `<li><time>${esc(t.date)}</time><h3>${esc(t.title)}</h3><p>${esc(t.text)}</p></li>`).join('')}</ol>`;
}
const lawRows = timeline.filter((t) => /^Public Law/.test(t.title));
const histRows = timeline.filter((t) => !/^Public Law/.test(t.title));

/* ---------- shared chrome ---------- */
const NAV = [['systems', 'Systems'], ['specifications', 'Specifications'], ['services', 'Services'], ['law', 'Guam law'], ['resources', 'Resources'], ['about', 'About']];

function header(page) {
  const links = NAV.map(([k, label]) => `<li><a href="${L(P[k].path)}"${page.slug === k ? ' aria-current="page"' : ''}>${label}</a></li>`).join('');
  return `<header class="site-header"><div class="site-header__bar">
<a class="brand" href="${L('/')}" aria-label="${esc(site.shortName)}, home"><img src="${A('img/logo-white.png')}" width="259" height="52" alt="CGSS, Clean Green Sustainable Solutions"></a>
<button class="menu-btn" type="button" aria-expanded="false" aria-controls="site-nav"><span class="menu-btn__bars" aria-hidden="true"></span><span class="menu-btn__text">Menu</span></button>
<nav class="nav" id="site-nav" aria-label="Main"><ul class="nav__list">${links}</ul>
<div class="nav__panel"><p>Call the office</p><p><a href="tel:${site.officeTel}">${site.officePhone}</a></p><p><a href="mailto:${site.email}">${site.email}</a></p><p class="actions"><a class="btn btn--leaf" href="${L('/contact/')}" style="color:#041f33">Get a quote</a></p></div></nav>
<a class="btn btn--leaf btn--small header-cta" href="${L('/contact/')}">Get a quote</a>
</div></header>`;
}

function footer() {
  const li = (k, label) => `<li><a href="${L(P[k].path)}">${label}</a></li>`;
  return `<footer class="site-footer">
<svg class="site-footer__wave" viewBox="0 0 1440 80" preserveAspectRatio="none" aria-hidden="true"><path d="M0 44C200 92 420 4 720 40s560 40 720-14V80H0z" fill="#041f33"/></svg>
<div class="wrap"><div class="site-footer__top">
<div><img src="${A('img/logo-white.png')}" width="259" height="52" alt="CGSS, Clean Green Sustainable Solutions" loading="lazy"><p class="site-footer__tag">${esc(site.tagline)}.</p></div>
<div><h2>Explore</h2><ul>${li('systems', 'FujiClean systems')}${li('specifications', 'Specifications')}${li('services', 'Services')}${li('law', 'Guam Public Law 37-105')}${li('resources', 'Resources')}</ul></div>
<div><h2>Company</h2><ul>${li('about', 'About CGSS')}${li('events', 'Events')}${li('tips', 'Water-saving tips')}${li('contact', 'Request a quote')}</ul></div>
<div><h2>Visit and call</h2><address>${esc(site.street)}<br>${esc(site.unit)}<br>${esc(site.city)}, ${esc(site.region)} ${esc(site.postal)}<br><a href="tel:${site.officeTel}">${site.officePhone}</a><br><a href="tel:${site.phoneTel}">${site.phone}</a><br><a href="mailto:${site.email}">${site.email}</a></address></div>
</div><p class="site-footer__giant" aria-hidden="true">Clean Green Guam</p>
<div class="site-footer__bottom"><span>&copy; ${new Date().getFullYear()} ${esc(site.name)}. All rights reserved.</span><span>Website by <a href="${site.credit.url}" rel="noopener">${site.credit.name}</a></span></div></div></footer>
<div class="mobile-bar"><a class="btn btn--glass" href="tel:${site.officeTel}">Call us</a><a class="btn btn--leaf" href="${L('/contact/')}">Get a quote</a></div>`;
}

function jsonld(page) {
  const d = site.domain, g = [];
  const want = page.jsonld || [];
  if (want.includes('business')) g.push({ '@type': 'LocalBusiness', '@id': `${d}/#business`, name: site.name, alternateName: [site.shortName, site.abbr], url: `${d}/`, logo: `${d}/assets/img/logo.png`, image: `${d}/assets/img/og-image.jpg`, description: pagesList[0].description, slogan: site.tagline, telephone: site.officeTel, email: site.email, address: { '@type': 'PostalAddress', streetAddress: `${site.street}, ${site.unit}`, addressLocality: site.city, addressRegion: site.region, postalCode: site.postal, addressCountry: site.country }, areaServed: [{ '@type': 'AdministrativeArea', name: 'Guam' }, { '@type': 'Place', name: 'Micronesia' }], knowsAbout: ['Onsite wastewater treatment systems', 'Johkasou', 'FujiClean'], contactPoint: [{ '@type': 'ContactPoint', contactType: 'customer service', telephone: site.officeTel, email: site.email, areaServed: 'GU' }, { '@type': 'ContactPoint', contactType: 'customer service', telephone: site.phoneTel, email: site.email, areaServed: 'GU' }] });
  if (want.includes('website')) g.push({ '@type': 'WebSite', '@id': `${d}/#website`, url: `${d}/`, name: site.shortName, publisher: { '@id': `${d}/#business` } });
  if (want.includes('breadcrumb') && page.path !== '/') g.push({ '@type': 'BreadcrumbList', itemListElement: [{ '@type': 'ListItem', position: 1, name: 'Home', item: `${d}/` }, { '@type': 'ListItem', position: 2, name: page.crumb, item: `${d}${page.path}` }] });
  return g.length ? `<script type="application/ld+json">${JSON.stringify({ '@context': 'https://schema.org', '@graph': g })}</script>` : '';
}

function layout(page, content, extraScripts = '') {
  const canon = site.domain + (page.path === '/404' ? '/404.html' : page.path);
  const og = `${site.domain}/assets/img/og-image.jpg`;
  const t = esc(page.title), d = esc(page.description);
  return `<!doctype html>
<html lang="en" class="no-js">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${t}</title>
<meta name="description" content="${d}">
<meta name="robots" content="${page.noindex ? 'noindex' : 'index,follow'}">
<meta name="theme-color" content="#041f33">
<link rel="canonical" href="${canon}">
<link rel="icon" href="${A('img/favicon.svg')}" type="image/svg+xml">
<link rel="apple-touch-icon" href="${A('img/apple-touch-icon.png')}">
<meta property="og:type" content="website"><meta property="og:site_name" content="${esc(site.name)}"><meta property="og:title" content="${t}"><meta property="og:description" content="${d}"><meta property="og:url" content="${canon}"><meta property="og:image" content="${og}"><meta property="og:image:width" content="1200"><meta property="og:image:height" content="630"><meta property="og:locale" content="en_US">
<meta name="twitter:card" content="summary_large_image"><meta name="twitter:title" content="${t}"><meta name="twitter:description" content="${d}"><meta name="twitter:image" content="${og}">
<script>document.documentElement.className='js'</script>
<link rel="stylesheet" href="${A('css/site.css')}">
${jsonld(page)}
</head>
<body>
<a class="skip-link" href="#main">Skip to content</a>
${header(page)}
<main id="main">
${content}
</main>
${footer()}
<script src="${A('js/site.js')}" defer></script>
${extraScripts}
</body>
</html>
`;
}

const crumbs = (page) => `<ol class="crumbs" aria-label="Breadcrumb"><li><a href="${L('/')}">Home</a></li><li aria-current="page">${esc(page.crumb)}</li></ol>`;
function pageHero(page, img, pos, lead, extra = '') {
  return `<section class="page-hero" aria-labelledby="pg-title">${img ? heroPic(img, { pos, eager: true }) : ''}<div class="wrap page-hero__body">${crumbs(page)}<h1 id="pg-title" class="rise">${page.h1}</h1><p class="page-hero__lead rise" style="--i:1">${lead}</p>${extra}</div></section>`;
}
const cta = (title, text, img = 'house', pos = '50% 60%') => `<section class="cta" aria-labelledby="cta-title">${heroPic(img, { pos })}<div class="wrap"><h2 id="cta-title">${title}</h2><p>${text}</p><p class="actions"><a class="btn btn--leaf" href="${L('/contact/')}">Request a quote</a><a class="btn btn--glass" href="tel:${site.officeTel}">Call ${site.officePhone}</a></p></div></section>`;
const confirm = (t) => { confirms.push(t); return ''; };

/* ---------- the water story (signature moment) ---------- */
const STEPS = [
  ['Sedimentation chamber', 'Solids settle out of the incoming wastewater before anything else happens.'],
  ['Anaerobic chamber', 'Bacteria that work without oxygen start breaking down organic matter.'],
  ['Aerobic contact filtration chamber', 'Air from the blower feeds bacteria that remove more of the organic matter.'],
  ['Clarification chamber', 'Remaining solids settle and clearer water moves on. Some water returns to the first chamber by air lift.'],
  ['Disinfection chamber', 'Treated water is disinfected before it leaves the tank.']
];
function story() {
  const chambers = [[40, 210], [250, 220], [470, 230], [700, 150], [850, 110]];
  const centers = chambers.map(([x, w]) => x + w / 2);
  const rects = chambers.map(([x, w], i) => `<rect class="ch c${i + 1}" data-from="${i + 1}" x="${x}" y="165" width="${w}" height="155"/>`).join('');
  const walls = [250, 470, 700, 850].map((x) => `<line class="tank__wall" x1="${x}" y1="130" x2="${x}" y2="320"/>`).join('');
  const nums = centers.map((cx, i) => `<g class="tank__num"><circle cx="${cx}" cy="147" r="15"/><text x="${cx}" y="153">${i + 1}</text></g>`).join('');
  const dots = [95, 130, 165, 200, 120, 185].map((x, i) => `<circle class="dot" data-from="1" cx="${x}" cy="${185 + (i % 3) * 8}" r="5" style="--d:${i * 0.6}s"/>`).join('') + [735, 770, 805].map((x, i) => `<circle class="dot" data-from="4" cx="${x}" cy="190" r="4" style="--d:${i * 0.8}s"/>`).join('');
  const bubs = [520, 555, 590, 625, 660].map((x, i) => `<circle class="bub" data-from="3" cx="${x}" cy="305" r="${4 + (i % 2)}" style="--d:${i * 0.55}s"/>`).join('');
  const stepsHtml = STEPS.map(([h, p], i) => `<li class="story__step${i === 0 ? ' is-active' : ''}"><span class="story__tag" aria-hidden="true">${i + 1}</span><h3>${h}</h3><p>${p}</p></li>`).join('');
  return `<section class="story" data-story aria-labelledby="story-title">
<div class="wrap story__head"><p class="kicker">How it works</p><h2 id="story-title">Follow the water through one tank</h2><p style="font-size:1.25rem;margin-top:1rem;max-width:40ch;color:rgba(255,255,255,.85)">Scroll to move from the inlet to the outlet. The numbers are NSF/ANSI 40/245 test averages for the FujiClean CEN5.</p></div>
<div class="wrap story__grid">
<ol class="story__steps">${stepsHtml}</ol>
<div class="story__viz"><div class="tank-card">
<div class="readings">
<div class="reading reading--in"><h4>Wastewater in</h4><dl><div><dt>BOD</dt><dd>190</dd></div><div><dt>TSS</dt><dd>305</dd></div><div><dt>TN</dt><dd>40</dd></div></dl><small>mg/L, influent average</small></div>
<div class="reading reading--out"><h4>Treated water out</h4><dl><div><dt>BOD</dt><dd data-to="5" data-start="190">5</dd></div><div><dt>TSS</dt><dd data-to="6" data-start="305">6</dd></div><div><dt>TN</dt><dd data-to="10" data-start="40">10</dd></div></dl><small>mg/L, effluent average</small></div>
</div>
<svg class="tank" viewBox="0 0 1000 340" role="img" aria-label="Diagram of a FujiClean tank with five chambers in a row: sedimentation, anaerobic, aerobic contact filtration, clarification and disinfection. A blower feeds air to the third chamber and a dashed line returns water from the fourth chamber to the first.">
<defs><clipPath id="tank-clip"><rect x="40" y="130" width="920" height="190" rx="56"/></clipPath></defs>
<path class="tank__loop" data-from="4" d="M775 128V86H145V128"/>
<rect class="tank__blower" data-from="3" x="530" y="18" width="110" height="46" rx="10"/>
<path class="tank__air" data-from="3" d="M585 64V300"/>
<g clip-path="url(#tank-clip)">${rects}</g>
<rect class="tank__shell" x="40" y="130" width="920" height="190" rx="56"/>${walls}
<g clip-path="url(#tank-clip)">${dots}${bubs}</g>
<path class="tank__pipe" d="M0 215H40"/><path class="tank__pipe" d="M960 215H1000"/>
<path class="tank__arrow" d="M34 205l16 10-16 10z"/><path class="tank__arrow" d="M994 205l16 10-16 10z"/>
${nums}
<text class="tank__label" x="585" y="46" fill="#8adbe6" style="font:600 18px Outfit,sans-serif;text-anchor:middle">Blower</text>
<text class="tank__label" x="460" y="76">Air-lift recirculation</text>
</svg></div></div>
</div></section>`;
}

/* ---------- pages ---------- */
const pages = {};

pages.home = () => `
<section class="hero" aria-labelledby="home-title">${heroPic('coast', { pos: '50% 42%', eager: true })}
<div class="wrap hero__body"><p class="kicker rise">Clean Green Guam, Tamuning</p>
<h1 id="home-title" class="rise" style="--i:1">Onsite wastewater treatment, made for island living</h1>
<p class="hero__lead rise" style="--i:2">We bring FujiClean Johkasou systems to Guam and Micronesia. They are NSF/ANSI certified, and the first one on Guam has been tested since 2010.</p>
<p class="actions rise" style="--i:3"><a class="btn btn--leaf" href="${L('/contact/')}">Request a quote</a><a class="btn btn--glass" href="${L('/fujiclean-systems/')}">See how it works</a></p>
<ul class="hero__facts rise" style="--i:4"><li><strong>NSF/ANSI</strong>40 and 40/245 certified</li><li><strong>Since 2010</strong>Tested on Guam with WERI</li><li><strong>70%+</strong>nitrogen removal, CEN series</li></ul></div></section>

${story()}

<section class="section" aria-labelledby="results-title"><div class="wrap">
<div class="section__head"><p class="kicker">Proof, not promises</p><h2 id="results-title">What goes in is not what comes out</h2><p>FujiClean CEN5 results from NSF/ANSI 40/245 testing at 450 gallons per day. Shorter bars mean cleaner water.</p></div>
<p class="legend"><span><i style="background:#a68a4a"></i>Influent (in)</span><span><i style="background:var(--ocean)"></i>Effluent (out)</span></p>
<div class="bars">
${[['BOD', 'Biochemical oxygen demand', 190, 5], ['TSS', 'Total suspended solids', 305, 6], ['TN', 'Total nitrogen', 40, 10]].map(([n, full, a, b]) => `<div class="bar"><p class="bar__name">${n} <span>${full}, mg/L</span></p><div class="bar__track"><div class="bar__row"><div class="bar__lane"><div class="bar__fill bar__fill--in" style="--w:100%"></div></div><span class="bar__val">${a}</span></div><div class="bar__row"><div class="bar__lane"><div class="bar__fill bar__fill--out" style="--w:${Math.max((b / a) * 100, 1.5).toFixed(1)}%"></div></div><span class="bar__val">${b}</span></div></div></div>`).join('')}
</div>
<p class="note" style="margin-top:2rem">Averages as printed in the NSF test summary. <a class="textlink" href="${L('/specifications/#nsf-results')}">See all test results</a>.</p>
</div></section>

<section class="section section--foam" aria-labelledby="tiles-title"><div class="wrap">
<div class="section__head"><p class="kicker">Built for how Guam builds</p><h2 id="tiles-title">Whatever you are building, there is a size for it</h2></div>
<div class="tiles">
<a class="tile" href="${L('/contact/')}">${photoPic('guam-house-excavation', '(min-width: 64rem) 25vw, 50vw', { alt: '' })}<div class="tile__body"><h3>New homes</h3><p>Match a model to your daily flow before the ground is broken.</p><span class="tile__go">Request a quote</span></div></a>
<a class="tile" href="${L('/guam-pl-37-105/')}">${photoPic('guam-lids-house', '(min-width: 64rem) 25vw, 50vw', { alt: '' })}<div class="tile__body"><h3>Accessory dwelling units</h3><p>Public Law 38-7 allows ADUs. Some need an onsite treatment system.</p><span class="tile__go">Read the summary</span></div></a>
<a class="tile" href="${L('/guam-pl-37-105/')}">${photoPic('guam-site-visit', '(min-width: 64rem) 25vw, 50vw', { alt: '' })}<div class="tile__body"><h3>Unsewered lots</h3><p>Public Law 37-105 requires onsite treatment in certain unsewered areas.</p><span class="tile__go">What the law says</span></div></a>
<a class="tile" href="${L('/specifications/')}">${photoPic('usa-tanks', '(min-width: 64rem) 25vw, 50vw', { alt: '' })}<div class="tile__body"><h3>Commercial and larger loads</h3><p>Models run up to 6,000 gallons a day.</p><span class="tile__go">Compare models</span></div></a>
</div></div></section>

<section class="section" aria-labelledby="why-title"><div class="wrap split">
<div class="split__head"><p class="kicker">Why FujiClean</p><h2 id="why-title">Less to install, less to run, less to go wrong</h2></div>
<div><ul class="ticks">
<li>One tank, with no moving parts inside it.</li>
<li>Built-in equalization smooths out uneven daily flows.</li>
<li>A small footprint and a lightweight fibre-reinforced plastic tank that is easier to handle on site.</li>
<li>Lower power use than competing systems, according to the manufacturer, and quick operation and maintenance.</li>
<li>Rapid start-up for seasonal homes.</li>
<li>Nitrogen removal of 70% or more with the CEN series.</li></ul>
<p class="note" style="margin-top:1.5rem">Source: FujiClean technical specification sheet. <a class="textlink" href="${L('/resources/')}">Download it</a>.</p>
${confirm('home: Tech sheet says "over 2 million installed systems worldwide"; the flyer says "9 million users". Which figure may be published? (Not shown on the site until confirmed.)')}
</div></div></section>

<section class="section section--abyss" aria-labelledby="mosaic-title"><div class="wrap">
<div class="section__head"><p class="kicker">On the ground</p><h2 id="mosaic-title">Real installs, in real Guam soil</h2><p>From coral limestone excavations to finished access covers at grade.</p></div>
${mosaic('guam', 6)}
<p class="actions"><a class="btn btn--glass" href="${L('/services/')}">See more projects</a></p>
${confirm('Photo captions name a place only where the file name did. Please confirm locations and dates, and say if any person, licence plate or shirt with a name/number should be blurred or removed.')}
</div></section>

<section class="section" aria-labelledby="hist-title"><div class="wrap">
<div class="section__head"><p class="kicker">Our history</p><h2 id="hist-title">Proven on Guam since 2010</h2></div>
${timelineHTML(timeline, 'timeline--light')}
<p style="margin-top:2.5rem"><a class="textlink" href="${L('/about/')}">More about CGSS</a></p>
</div></section>

<section class="section section--foam" aria-labelledby="law-title"><div class="wrap">
<div class="banner"><p class="kicker" style="color:var(--leaf)">Guam law</p><h2 id="law-title">Public Law 37-105 and what it means for your lot</h2><p>Guam now requires onsite treatment systems in certain unsewered areas. Find out where that leaves your property.</p><p class="actions"><a class="btn btn--leaf" href="${L('/guam-pl-37-105/')}">Read the summary</a><a class="btn btn--glass" href="${L('/contact/')}">Ask us about your lot</a></p></div>
</div></section>

<section class="section" aria-labelledby="res-title"><div class="wrap">
<div class="section__head"><p class="kicker">For engineers and builders</p><h2 id="res-title">Every document, readable and downloadable</h2></div>
<div class="cards">
<a class="card" href="${L('/specifications/#design-specification')}"><h3>Design specification table</h3><p>Hydraulic load, blower and tank details for every CE and CEN model.</p><span class="card__go">Read the tables</span></a>
<a class="card" href="${L('/specifications/#nsf-results')}"><h3>NSF/ANSI test results</h3><p>Influent and effluent averages for the CE5 and CEN5.</p><span class="card__go">See the results</span></a>
<a class="card" href="${L('/fujiclean-systems/')}"><h3>Installation overview</h3><p>Advantages, process and construction notes from the technical sheet.</p><span class="card__go">Read the overview</span></a>
</div></div></section>

${cta('Planning a build, an ADU or a septic replacement?', 'Tell us about your property and we will reply with the right system and next steps.', 'house', '50% 55%')}`;

pages.systems = () => `
${pageHero(P.systems, 'lift', '50% 35%', 'One tank, five chambers, two series. Here is what each does and how to use it responsibly.')}
<section class="section" aria-labelledby="series-title"><div class="wrap">
<div class="section__head"><p class="kicker">Two series</p><h2 id="series-title">CE for BOD and TSS. CEN when nitrogen matters.</h2></div>
<div class="series">
<div class="series__card"><span class="series__pill">ANSI/NSF 40</span><h3>CE series</h3><p>Treats biochemical oxygen demand and suspended solids. Models CE5 to CE30, plus the CE6KG for larger loads.</p><p class="note">Nitrogen removal for CE systems is based on field testing. Contact FujiClean USA for details.</p></div>
<div class="series__card series__card--cen"><span class="series__pill">ANSI/NSF 40/245</span><h3>CEN series</h3><p>Adds enhanced nitrogen removal, with total nitrogen removal of 70% or more. Models CEN5 to CEN50.</p><p class="note">Which series suits a property depends on the site and the rules that apply. See <a style="color:#8cc63f" href="${L('/guam-pl-37-105/')}">Guam Public Law 37-105</a>, then <a style="color:#8cc63f" href="${L('/contact/')}">ask us</a>.</p></div>
</div>
${confirm('systems: The flyer says the CEN model is an "approved option for 1/4 acre lots" under PL 37-105 and meets the nitrate-reducing requirement. Confirm exact wording against the official text before publishing.')}
</div></section>

<section class="section section--abyss" aria-labelledby="proc-title"><div class="wrap">
<div class="section__head"><p class="kicker">Treatment process</p><h2 id="proc-title">Five chambers, one tank</h2><p>Water moves through each chamber in turn. See it animate on the <a href="${L('/')}">home page</a>.</p></div>
<ol class="chain">${STEPS.map(([h, p]) => `<li><h3>${h}</h3><p>${p}</p></li>`).join('')}</ol>
${confirm('systems: The five process descriptions are plain-language summaries of chamber names from the old Product page. Please have the technical team check each one.')}
</div></section>

<section class="section" aria-labelledby="adv-title"><div class="wrap split">
<div class="split__head"><p class="kicker">Advantages</p><h2 id="adv-title">What the manufacturer highlights</h2></div>
<ul class="ticks"><li>RIDEM Category 1 approved.</li><li>A one-tank system with no moving parts in the tank.</li><li>Built-in equalization.</li><li>NSF 40 and NSF 40/245 certified.</li><li>Smallest footprint and lowest power use compared with competitors, according to the manufacturer.</li><li>Lightweight tank and quick operation and maintenance.</li><li>Rapid start-up for seasonal homes.</li></ul></div></section>

<section class="section section--foam" aria-labelledby="inst-title"><div class="wrap">
<div class="section__head"><p class="kicker">Installation</p><h2 id="inst-title">What a typical installation looks like</h2></div>
${INSTALL_SVG}
<h3 style="margin:3rem 0 1.25rem">Notes from the manufacturer</h3>
<ul class="ticks" style="grid-template-columns:repeat(auto-fit,minmax(18rem,1fr))"><li>A septic tank is not required.</li><li>Access covers are rated for body weight at grade. Engineer for H-20 loads where heavy traffic is expected.</li><li>Maximum riser height is 24 inches.</li><li>Power: 120 V, 60 Hz.</li><li>The air line can run up to 100 feet with up to five 90-degree turns.</li><li>Soil bearing capacity of at least 1,200 lbs per square foot.</li><li>Backfill with flowable material such as sand.</li><li>Send water-softener backwash to the drainfield, not into the tank.</li><li>Use uplift restraint where groundwater is high.</li></ul>
<p class="note" style="margin-top:1.5rem">The installer is responsible for following the full manufacturer guidelines. <a class="textlink" href="${L('/resources/')}">Download the technical specification sheet</a>.</p>
${confirm('systems: The tech sheet drawing labels a 12 inch maximum riser height, but its construction notes say 24 inches. The site uses 24. Which is correct?')}
</div></section>

<section class="section" aria-labelledby="rules-title"><div class="wrap split">
<div class="split__head"><p class="kicker">For owners</p><h2 id="rules-title">Using your system responsibly</h2></div>
<div class="prose"><p>FujiClean publishes key rules and guidelines for system owners. Ask us for them, and we will go through any that apply to your property.</p>
${confirm('systems: Paste the "FujiClean OWTS Key Rules and Guidelines" text from the old Product page, or send the flyer/brochure PDFs. We did not guess at the list.')}
<p class="actions"><a class="btn btn--ocean" href="${L('/contact/')}">Ask about your property</a></p></div></div></section>
${cta('Not sure which series fits?', 'Send us your property details and we will point you to the right model.', 'house')}`;

pages.specifications = () => `
${pageHero(P.specifications, 'inspect', '50% 60%', 'Design tables for every CE and CEN model, NSF/ANSI test results, and a sample drawing.')}
<section class="section" style="padding-bottom:0"><div class="wrap"><h2 class="visually-hidden">On this page</h2><ul class="jump"><li><a href="#design-specification">Design specification</a></li><li><a href="#nsf-results">NSF test results</a></li><li><a href="#drawing">Sample drawing</a></li></ul></div></section>
<section class="section" id="design-specification" aria-labelledby="ds-title"><div class="wrap">
<h2 id="ds-title">Design specification table</h2><p class="note" style="margin-top:.75rem">Values as printed in the FujiClean Design Specification Table. <a class="textlink" href="${A('pdf/fujiclean-design-specification-table.pdf')}" download>Download the PDF</a>.</p>
<h3 id="ce-spec-title" style="margin-top:2.5rem">${esc(models.ce.title)} <span class="note">${esc(models.ce.subtitle)}</span></h3>${specTable('ce')}
<h3 id="cen-spec-title" style="margin-top:3rem">${esc(models.cen.title)} <span class="note">${esc(models.cen.subtitle)}</span></h3>${specTable('cen')}
${confirm('specifications: Power use is 1.2 kWh/day for CE5 and CEN5 in the spec table but 1.3 kWh/day in the NSF summary. Both shown as printed. Which to publish?')}
${confirm('specifications: The tech sheet lists design effluent limits with a symbol that prints as "!" (probably a less-than-or-equal sign). Left out until confirmed.')}
${confirm('specifications: CEN50 blower details and BOD removal are blank in the source PDFs and show a dash.')}
</div></section>
<section class="section section--foam" id="nsf-results" aria-labelledby="nsf-title"><div class="wrap"><h2 id="nsf-title">NSF/ANSI test results</h2><p class="note" style="margin-top:.75rem">Concentrations in mg/L unless noted. <a class="textlink" href="${A('pdf/fujiclean-nsf-test-results-summary.pdf')}" download>Download the PDF</a>.</p><div style="margin-top:2rem">${nsfTables()}</div></div></section>
<section class="section" id="drawing" aria-labelledby="dr-title"><div class="wrap"><h2 id="dr-title">Sample drawing: FC-1</h2>
<figure class="drawing" style="margin-top:2rem"><picture><source type="image/avif" srcset="${A('img/photos/fc1-drawing-900.avif')} 900w, ${A('img/photos/fc1-drawing-1400.avif')} 1400w" sizes="(min-width: 75rem) 1100px, 100vw"><source type="image/webp" srcset="${A('img/photos/fc1-drawing-900.webp')} 900w, ${A('img/photos/fc1-drawing-1400.webp')} 1400w" sizes="(min-width: 75rem) 1100px, 100vw"><img src="${A('img/photos/fc1-drawing-1400.jpg')}" width="1400" height="1048" alt="FC-1 onsite wastewater treatment drawing showing the tank, risers, blower and piping in plan and section." loading="lazy" decoding="async"></picture><figcaption>FC-1 onsite wastewater treatment drawing. <a class="textlink" href="${A('pdf/fc-1-onsite-wastewater-treatment-drawing.pdf')}" download>Download the full PDF</a>.</figcaption></figure></div></section>`;

const SERVICE_ROWS = [
  ['System supply', 'FujiClean Johkasou tanks and blowers, certified to NSF/ANSI 40 and 40/245 and suited to homes and commercial properties across Guam and Micronesia.', 'guam-backfill-ce7'],
  ['Design support', 'We help you match a model to your daily flow and your site. Technical materials are available for engineers and architects, including specification tables and a sample drawing.', 'guam-site-visit'],
  ['Installation and maintenance', 'Our affiliate Green Tech installs and maintains systems and handles documentation, following the manufacturer’s guidelines.', 'guam-tank-in-trench']
];
pages.services = () => `
${pageHero(P.services, 'house', '50% 50%', 'CGSS supplies FujiClean systems across Guam and Micronesia. Our affiliate Green Tech handles installation and maintenance.', `<p class="actions rise" style="--i:2"><a class="btn btn--leaf" href="${L('/contact/')}">Request a quote</a></p>`)}
<section class="section" aria-labelledby="svc-title"><div class="wrap"><h2 id="svc-title" class="visually-hidden">What we do</h2><div class="rows">
${SERVICE_ROWS.map(([h, p, img]) => `<div class="row"><div class="row__media">${photoPic(img, '(min-width: 52rem) 50vw, 100vw', { alt: '' })}</div><div><h2>${h}</h2><p style="font-size:1.2rem">${p}</p></div></div>`).join('')}
</div>
${confirm('services: Should Green Tech’s full name, website or contact be shown or linked? We only have the name from the old site.')}
<p class="actions" style="margin-top:3rem"><a class="btn btn--ocean" href="${L('/contact/')}">Tell us about your project</a><a class="btn btn--line" href="${L('/resources/')}">Technical materials</a></p></div></section>
<section class="section section--abyss" aria-labelledby="work-title"><div class="wrap"><div class="section__head"><p class="kicker">Projects</p><h2 id="work-title">On Guam</h2></div>${mosaic('guam')}</div></section>
<section class="section" aria-labelledby="world-title"><div class="wrap"><div class="section__head"><p class="kicker">Further afield</p><h2 id="world-title">Projects beyond Guam</h2><p>The old site shows projects in Japan, the USA, Australia and Vietnam.</p></div>${mosaic('world')}</div></section>
${cta('Have a site in mind?', 'Send the location and what you are building, and we will take it from there.', 'lot', '50% 65%')}`;

pages.law = () => `
${pageHero(P.law, 'lot', '50% 55%', 'A plain-language summary of the laws that affect onsite wastewater systems on Guam.')}
<section class="section" aria-labelledby="law-title"><div class="wrap split">
<div class="split__head"><p class="kicker">What the laws say</p><h2 id="law-title">Two laws, one direction</h2></div>
<div class="stack">${timelineHTML(lawRows, 'timeline--light timeline--vertical')}
<div class="callout"><p><strong>This is a summary, not legal advice.</strong> Read the official text and check with the relevant Guam agency before you design or buy.</p></div>
${confirm('law: Please send the official PL 37-105 / PL 38-7 text or the Governor’s letter, and the exact wording on lot-size rules. We only have the one-line summaries from the old About page.')}
<p class="actions"><a class="btn btn--ocean" href="${L('/contact/')}">Ask how this applies to your property</a><a class="btn btn--line" href="${L('/fujiclean-systems/')}">FujiClean systems</a></p></div>
</div></section>`;

pages.resources = () => `
${pageHero(P.resources, 'lids', '50% 45%', 'Every PDF is readable on this site and available to download.')}
<section class="section" aria-labelledby="files-title"><div class="wrap"><h2 id="files-title" class="visually-hidden">Downloadable documents</h2>${fileList()}
${confirm('resources: The old site mentions a flyer and a brochure ("View Flyer", "View Brochure"). We were not sent those PDFs.')}</div></section>`;

pages.about = () => `
${pageHero(P.about, 'pit', '50% 45%', 'Our mission is healthier communities and sustainable island living on Guam and across Micronesia.')}
<section class="section" aria-labelledby="story-t"><div class="wrap split">
<div class="split__head"><p class="kicker">Our story</p><h2 id="story-t">From a field trip to the first system at Yigo</h2></div>
<div class="prose"><p>CGSS brings FujiClean Johkasou onsite wastewater treatment systems to Guam and Micronesia. The company is led by David Damian.</p><p>In 2010 we studied the Japanese Johkasou system in the field. In December of that year the first system on Guam went in at Yigo. It was tested and monitored with the Water and Environmental Research Institute (WERI), led by Dr. Joseph Rouse.</p><p>The system kept running through island power outages, typhoons and earthquakes.</p>
${confirm('about: May we name David Damian and Dr. Rouse? Is "WERI" described correctly? Do you have a team portrait and bios?')}</div></div></section>
<section class="section section--abyss" aria-labelledby="tl-t"><div class="wrap"><div class="section__head"><p class="kicker">Timeline</p><h2 id="tl-t">Where we have been</h2></div>${timelineHTML()}</div></section>
<section class="section" aria-labelledby="field-t"><div class="wrap"><div class="section__head"><p class="kicker">In the field</p><h2 id="field-t">The work behind the claims</h2></div>${mosaic('about')}</div></section>
<section class="section section--foam" aria-labelledby="visit-t"><div class="wrap split"><div class="split__head"><h2 id="visit-t">Visit our Tamuning office</h2></div><div><address style="font-style:normal;font-size:1.25rem;line-height:1.7">${esc(site.street)}<br>${esc(site.unit)}<br>${esc(site.city)}, ${esc(site.region)} ${esc(site.postal)}<br><a href="tel:${site.officeTel}">${site.officePhone}</a></address><p class="actions"><a class="btn btn--ocean" href="${L('/contact/')}">Request a quote</a></p></div></div></section>`;

pages.events = () => `
${pageHero(P.events, 'coast', '15% 50%', 'Learn effective and efficient solutions for a smarter and cleaner future.')}
<section class="section" aria-labelledby="ev-title"><div class="wrap"><div class="event"><h2 id="ev-title">Upcoming event</h2><p class="event__when">Date to be announced</p><p>For architects, engineers, contractors, plumbers, system users and friends.</p>
${confirm('events: Event date, time, venue and how to register.')}
<p class="actions"><a class="btn btn--leaf" href="${L('/contact/')}">Ask to be notified</a></p></div></div></section>`;

const ICON = {
  drop: '<path d="M12 3c3 4 6 7 6 10a6 6 0 0 1-12 0c0-3 3-6 6-10z"/>',
  up: '<path d="M12 19V6M6 12l6-6 6 6"/>',
  clock: '<circle cx="12" cy="12" r="8"/><path d="M12 8v4l3 2"/>',
  rain: '<path d="M7 15a4 4 0 0 1 .5-8 5 5 0 0 1 9.5 1.5A3.5 3.5 0 0 1 17 15zM9 18l-1 2M13 18l-1 2M17 18l-1 2"/>',
  plate: '<circle cx="12" cy="12" r="8"/><circle cx="12" cy="12" r="3"/>',
  leaf: '<path d="M5 19c0-8 4-13 14-14 0 10-5 14-13 14M5 19l7-7"/>',
  gauge: '<path d="M4 16a8 8 0 1 1 16 0M12 16l4-5"/>'
};
const TIPS = [
  ['drop', 'Fix leaks', 'A dripping tap or running toilet wastes water around the clock. Check them regularly and repair them quickly.'],
  ['up', 'Upgrade fixtures', 'Water-efficient toilets, shower heads and taps use less for the same job.'],
  ['clock', 'Shorten showers', 'Cutting a few minutes from each shower adds up across a household.'],
  ['rain', 'Collect rainwater', 'Rain barrels give you free water for the garden.'],
  ['plate', 'Adjust how you wash dishes', 'Run the dishwasher only when it is full, and avoid rinsing under a running tap.'],
  ['leaf', 'Landscape with native plants', 'Native plants are suited to local rainfall and need less watering.'],
  ['gauge', 'Monitor your usage', 'Read your meter and bill so you notice a jump early.']
];
pages.tips = () => `
${pageHero(P.tips, 'coast', '85% 62%', 'Using less water helps every system, from your meter to your drainfield.')}
<section class="section" aria-labelledby="tips-title"><div class="wrap"><h2 id="tips-title" class="visually-hidden">Seven tips</h2><ul class="tips">${TIPS.map(([i, h, p]) => `<li><span class="tips__icon"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICON[i]}</svg></span><div><h3>${h}</h3><p>${p}</p></div></li>`).join('')}</ul>
${confirm('tips: Tip text is rewritten from the old page, which had typos. Please check each tip still says what you intend.')}</div></section>`;

pages.contact = () => `
${pageHero(P.contact, 'pit', '50% 85%', 'Tell us about your property and we will reply with the right system and next steps.')}
<section class="section section--foam" aria-labelledby="form-title"><div class="wrap contact-grid">
<div class="form-card"><h2 id="form-title" style="font-size:2rem;margin-bottom:1.5rem">Project details</h2>
<form id="lead-form" class="form" novalidate>
<div class="form__row"><div class="field"><label class="field__label" for="name">Full name</label><input class="field__input" id="name" name="name" type="text" autocomplete="name" required aria-describedby="err-name"><p class="field__error" id="err-name"></p></div>
<div class="field"><label class="field__label" for="email">Email</label><input class="field__input" id="email" name="email" type="email" autocomplete="email" required aria-describedby="err-email"><p class="field__error" id="err-email"></p></div></div>
<div class="form__row"><div class="field"><label class="field__label" for="phone">Phone</label><input class="field__input" id="phone" name="phone" type="tel" autocomplete="tel" required aria-describedby="err-phone"><p class="field__error" id="err-phone"></p></div>
<div class="field"><label class="field__label" for="propertyLocation">Property location</label><input class="field__input" id="propertyLocation" name="propertyLocation" type="text" required aria-describedby="hint-loc err-propertyLocation"><p class="field__hint" id="hint-loc">Village or street address</p><p class="field__error" id="err-propertyLocation"></p></div></div>
<div class="field"><label class="field__label" for="projectType">Project type</label><select class="field__select" id="projectType" name="projectType" required aria-describedby="err-projectType"><option value="">Choose one</option><option value="new-build">New build</option><option value="septic-replacement">Septic replacement</option><option value="adu">Accessory dwelling unit (ADU)</option><option value="commercial">Commercial property</option><option value="maintenance">Maintenance of an existing system</option><option value="other">Something else</option></select><p class="field__error" id="err-projectType"></p></div>
<div class="field"><label class="field__label" for="message">Message <span class="field__opt">(optional)</span></label><textarea class="field__textarea" id="message" name="message" aria-describedby="err-message"></textarea><p class="field__error" id="err-message"></p></div>
<div class="field"><div class="consent"><input id="consent" name="consent" type="checkbox" required aria-describedby="err-consent"><label for="consent">I agree that CGSS may contact me about this request.</label></div><p class="field__error" id="err-consent"></p></div>
<div class="hp" aria-hidden="true"><label for="website">Leave this field empty</label><input id="website" name="website" type="text" tabindex="-1" autocomplete="off"></div>
<button class="btn btn--leaf" type="submit"><span class="spinner" aria-hidden="true"></span><span class="btn__label">Send request</span></button>
<div class="form__status" id="form-status" role="status" tabindex="-1" hidden></div>
</form>
${confirm('contact: Privacy wording. Is there a privacy policy to link beside the consent box?')}</div>
<aside class="contact-card" aria-labelledby="cc-title"><h2 id="cc-title">Prefer to talk?</h2><dl><div><dt>Office</dt><dd><a href="tel:${site.officeTel}">${site.officePhone}</a></dd></div><div><dt>Mobile</dt><dd><a href="tel:${site.phoneTel}">${site.phone}</a></dd></div><div><dt>Email</dt><dd><a href="mailto:${site.email}">${site.email}</a></dd></div><div><dt>Visit</dt><dd>${esc(site.street)}<br>${esc(site.unit)}<br>${esc(site.city)}, ${esc(site.region)} ${esc(site.postal)}</dd></div></dl>
${confirm('contact: Opening hours, and confirm the mobile number is for public use.')}</aside></div>
<script type="application/json" id="form-config">${JSON.stringify({ endpoint: site.formEndpoint, timeoutMs: site.formTimeoutMs, officeTel: site.officeTel, officePhone: site.officePhone, email: site.email })}</script></section>`;

pages.notfound = () => `<section class="page-hero"><div class="wrap page-hero__body"><h1>Page not found</h1><p class="page-hero__lead">That address does not exist. Try the home page or the menu.</p><p class="actions"><a class="btn btn--leaf" href="${L('/')}">Go to the home page</a><a class="btn btn--glass" href="${L('/contact/')}">Contact us</a></p></div></section>`;

/* ---------- install diagram (live SVG, no baked text) ---------- */
const INSTALL_SVG = readFileSync(join(ROOT, 'data/install-diagram.html'), 'utf8');

/* ---------- stylesheet: fonts are inlined so pages work from disk in every browser ---------- */
{
  let css = readFileSync(join(ROOT, 'gen/site.src.css'), 'utf8');
  css = css.replace(/url\("\.\.\/fonts\/([^"]+\.woff2)"\)/g, (_m, f) => `url(data:font/woff2;base64,${readFileSync(join(OUT, 'assets/fonts', f)).toString('base64')})`);
  writeFileSync(join(OUT, 'assets/css/site.css'), css);
}

/* ---------- write ---------- */
function write(rel, html) { const f = join(OUT, rel); mkdirSync(dirname(f), { recursive: true }); writeFileSync(f, html); }
const H1 = {
  home: '', systems: 'FujiClean Johkasou systems', specifications: 'FujiClean specifications', services: 'Supply, design support and installation',
  law: 'Guam Public Law 37-105 and onsite treatment', resources: 'Resources and downloads', about: 'About Clean Green Sustainable Solutions',
  events: 'Events and workshops', tips: 'Water-saving tips for Guam homes', contact: 'Request a quote'
};
for (const p of pagesList) {
  p.h1 = H1[p.slug];
  const depth = p.path === '/' ? 0 : 1;
  R = depth ? '../' : './';
  const html = layout(p, pages[p.slug === 'home' ? 'home' : p.slug](), p.scripts?.includes('form') ? `<script src="${A('js/form.js')}" defer></script>` : '');
  write(p.path === '/' ? 'index.html' : `${p.path.slice(1)}index.html`, html);
}
R = './';
write('404.html', layout({ title: 'Page not found | Clean Green Guam', description: 'This page does not exist.', path: '/404', noindex: true, slug: '404', crumb: '' }, pages.notfound()));
write('robots.txt', `User-agent: *\nAllow: /\n\nSitemap: ${site.domain}/sitemap.xml\n`);
write('sitemap.xml', `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${pagesList.map((p) => `  <url><loc>${site.domain}${p.path}</loc></url>`).join('\n')}\n</urlset>\n`);

/* owner confirmation list, written beside the site folder */
writeFileSync(join(ROOT, 'OWNER-CONFIRM.md'), `# Items the owner must confirm before go-live\n\n${confirms.map((c) => `- ${c}`).join('\n')}\n- site: Form endpoint URL from Sedo (data/site.json, formEndpoint).\n- site: Logo vector files, official brand colours, domain access, YouTube video link (unverified, not used).\n`);
console.log(`Built ${pagesList.length + 1} pages. ${confirms.length} owner confirmations in OWNER-CONFIRM.md`);
