/* JS Golden Company — website admin panel.
   Content lives in Firestore (site/content), images in Firebase Storage (uploads/), leads in Firestore (leads).
   Without firebase-config.js it runs in demo mode: changes are kept in this browser only. */

const FB = window.FIREBASE_CONFIG && window.FIREBASE_CONFIG.apiKey ? window.FIREBASE_CONFIG : null;
const SDK = 'https://www.gstatic.com/firebasejs/10.12.2/';
const DEFAULTS = JSON.parse(JSON.stringify(window.SITE_DEFAULTS));
const ICONS = window.SITE_ICON_PATHS || {};
const LS_SAVED = 'jsg-demo-content', LS_DRAFT = 'jsg-draft';
const BASE = window.SITE_BASE ?? '../';

const $ = s => document.querySelector(s);
const isObj = v => v && typeof v === 'object' && !Array.isArray(v);
const clone = v => JSON.parse(JSON.stringify(v));
const merge = (a, b) => { if (!isObj(b)) return b === undefined ? a : b; const o = { ...a }; for (const k in b) o[k] = isObj(a?.[k]) && isObj(b[k]) ? merge(a[k], b[k]) : b[k]; return o; };

/* tiny DOM builder: text always goes in as text, never as HTML */
function h(tag, props = {}, ...kids) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(props || {})) {
    if (v == null || v === false) continue;
    if (k === 'class') el.className = v;
    else if (k === 'text') el.textContent = v;
    else if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
    else if (k === 'value') el.value = v;
    else if (k === 'checked') el.checked = !!v;
    else if (k === 'style') el.style.cssText = v;
    else el.setAttribute(k, v === true ? '' : v);
  }
  for (const c of kids.flat()) if (c != null && c !== false) el.append(c.nodeType ? c : document.createTextNode(String(c)));
  return el;
}
const svgIcon = (paths, cls = '') => { const s = document.createElementNS('http://www.w3.org/2000/svg', 'svg'); s.setAttribute('viewBox', '0 0 24 24'); if (cls) s.setAttribute('class', cls); s.innerHTML = paths; return s; };
const UI = { up: '<path d="m18 15-6-6-6 6"/>', down: '<path d="m6 9 6 6 6-6"/>', del: '<path d="M3 6h18M8 6V4h8v2M19 6l-1 14H6L5 6"/>', copy: '<rect x="9" y="9" width="12" height="12" rx="2"/><path d="M5 15V5a2 2 0 0 1 2-2h10"/>' };

/* ---------- state ---------- */
let C = clone(DEFAULTS), dirty = false, current = 'dashboard', user = null, leadsCache = [], leadFilter = 'all';
let fbApp, auth, db, st, A, F, S; // firebase handles + modules

function toast(msg) { const t = $('#toast'); t.textContent = msg; t.classList.add('on'); clearTimeout(toast.t); toast.t = setTimeout(() => t.classList.remove('on'), 2600); }
function setDirty(v = true) {
  dirty = v; const s = $('#status'), b = $('#saveBtn');
  b.disabled = !v; s.className = 'status' + (v ? ' dirty' : ' okc'); s.textContent = v ? 'Unsaved changes' : 'All changes saved';
}
window.addEventListener('beforeunload', e => { if (dirty) { e.preventDefault(); e.returnValue = ''; } });

/* ---------- schema ---------- */
const T = k => ({ t: 'text', key: k }), TA = k => ({ t: 'area', key: k });
const GROUPS = [
  { id: 'dashboard', title: 'Dashboard', grp: 'Overview' },
  { id: 'leads', title: 'Quote requests', grp: 'Overview' },
  { id: 'general', title: 'Company & contact', grp: 'Settings' },
  { id: 'sections', title: 'Show / hide sections', grp: 'Settings' },
  { id: 'seo', title: 'SEO (Google)', grp: 'Settings', fields: [T('seoTitle'), TA('seoDesc')] },
  { id: 'top', title: 'Top bar & menu', grp: 'Page sections', fields: [T('topFree'), T('topBook'), T('nHome'), T('nAbout'), T('nServices'), T('nContracts'), T('nProjects'), T('nEstimate'), T('nContact'), T('getQuote')] },
  { id: 'hero', title: 'Hero (first screen)', grp: 'Page sections', images: ['hero'], fields: [T('heroTag'), TA('heroH'), TA('heroP'), T('freeConsult'), T('viewWork'), T('hm1b'), T('hm1'), T('hm2b'), T('hm2'), T('hm3b'), T('hm3'), T('tagB'), T('tagS')] },
  { id: 'ticker', title: 'Scrolling services bar', grp: 'Page sections', lists: ['ticker'] },
  { id: 'reasons', title: 'Why choose us', grp: 'Page sections', fields: [T('rTag'), TA('rH')], lists: ['reasons'] },
  { id: 'about', title: 'About us', grp: 'Page sections', images: ['aboutA', 'aboutB'], fields: [T('aTag'), TA('aH'), TA('aP'), T('expB'), T('expT'), T('ourServices')], lists: ['about'] },
  { id: 'services', title: 'Services', grp: 'Page sections', fields: [T('sTag'), TA('sH'), TA('sP'), T('details'), T('alsoH'), TA('alsoP'), T('askUs')], lists: ['services'] },
  { id: 'contracts', title: 'Building contracts', grp: 'Page sections', images: ['contracts'], fields: [T('kTag'), TA('kH'), TA('kP'), T('kBtn')], lists: ['kChecks', 'ctypes'] },
  { id: 'palettes', title: 'Colour palettes', grp: 'Page sections', fields: [T('palTag'), TA('palH'), T('palCta')], lists: ['pals'] },
  { id: 'projects', title: 'Projects / gallery', grp: 'Page sections', fields: [T('gTag'), TA('gH'), T('allLabel'), T('demoGal')], lists: ['cats', 'projects'] },
  { id: 'counters', title: 'Numbers bar', grp: 'Page sections', fields: [T('demoNum')], lists: ['counters'] },
  { id: 'reviews', title: 'Client reviews', grp: 'Page sections', fields: [T('tTag'), TA('tH'), T('demoRev')], lists: ['reviews'] },
  { id: 'process', title: 'Work process', grp: 'Page sections', fields: [T('prTag'), TA('prH')], lists: ['steps'] },
  { id: 'estimate', title: 'Cost estimator', grp: 'Page sections', fields: [T('eTag'), TA('eH'), TA('eP'), T('eSvcL'), T('eAreaL'), T('eHint'), T('eRes'), T('demoPrice'), T('bookVisit')], lists: ['rates'], currency: true },
  { id: 'faq', title: 'FAQ', grp: 'Page sections', fields: [T('faqTag'), TA('fH')], lists: ['faqs'] },
  { id: 'contact', title: 'Contact & form', grp: 'Page sections', fields: [T('ctTag'), TA('ctH'), T('ciH'), T('lHot'), T('lMail'), T('lOffice'), T('office'), T('demo'), T('lHours'), T('hours'), T('mapLink'), T('fmH'), T('fmName'), T('fmPhone'), T('fmSvc'), T('fmType'), T('fmArea'), T('fmSize'), T('fmMsg'), T('fmSend'), TA('fmOk'), TA('fmSent'), TA('fmErr')], lists: ['types'] },
  { id: 'cta', title: 'Bottom call-to-action', grp: 'Page sections', fields: [TA('ctaH'), TA('ctaP'), T('callNow')] },
  { id: 'footer', title: 'Footer', grp: 'Page sections', fields: [TA('ftP'), T('ftLinks'), T('rights')] },
  { id: 'other', title: 'Other texts', grp: 'Page sections' },
  { id: 'backup', title: 'Backup & restore', grp: 'Settings' }
];
const LABELS = { seoTitle: 'Browser tab / Google title', seoDesc: 'Google description', heroH: 'Main heading', heroP: 'Intro text', heroTag: 'Small label above heading', freeConsult: 'Main button', viewWork: 'Second button', hm1b: 'Fact 1 (bold)', hm1: 'Fact 1 (text)', hm2b: 'Fact 2 (bold)', hm2: 'Fact 2 (text)', hm3b: 'Fact 3 (bold)', hm3: 'Fact 3 (text)', tagB: 'Logo card title', tagS: 'Logo card subtitle', getQuote: 'Header button', topFree: 'Top bar (highlighted)', topBook: 'Top bar (rest)', demoNum: 'Small note under numbers (leave empty to hide)', demoGal: 'Small note under gallery (leave empty to hide)', demoRev: 'Small note under reviews (leave empty to hide)', demoPrice: 'Small note beside rates (leave empty to hide)', demo: 'Badge beside office address (leave empty to hide)', office: 'Office address', hours: 'Office hours', fmOk: 'Form message (Firebase not connected)', fmSent: 'Form message (sent)', fmErr: 'Form message (error)' };
const EXTRA = { nHome: 'Menu: Home', nAbout: 'Menu: About', nServices: 'Menu: Services', nContracts: 'Menu: Contracts', nProjects: 'Menu: Projects', nEstimate: 'Menu: Estimate', nContact: 'Menu: Contact', expB: 'Photo badge (bold)', expT: 'Photo badge (text)', ourServices: 'Button', details: 'Card link text', alsoH: '"Also available" title', alsoP: '"Also available" text', askUs: '"Also available" button', kBtn: 'Button', palCta: 'Button', allLabel: '"All" filter label', eSvcL: 'Service field label', eAreaL: 'Area field label', eHint: 'Hint under area', eRes: 'Result label', bookVisit: 'Result button', ciH: 'Contact panel title', lHot: 'Phone label', lMail: 'Email label', lOffice: 'Office label', lHours: 'Hours label', mapLink: 'Map button', fmH: 'Form title', fmName: 'Name field', fmPhone: 'Phone field', fmSvc: 'Service field', fmType: 'Property type field', fmArea: 'City field', fmSize: 'Area size field', fmMsg: 'Details field', fmSend: 'Send button', ctaH: 'Heading', ctaP: 'Text', callNow: 'Call button', ftP: 'Footer text', ftLinks: 'Quick links title', rights: 'Copyright text', faqTag: 'Small label above heading' };
const label = k => LABELS[k] || EXTRA[k] || (/Tag$/.test(k) ? 'Small label above heading' : /^[a-z]+H$/.test(k) ? 'Heading' : /^[a-z]+P$/.test(k) ? 'Text under heading' : k.replace(/^([a-z]+)([A-Z])/, '$1 $2').replace(/^./, c => c.toUpperCase()));

const I = (path, lab, area) => ({ t: area ? 'i18nArea' : 'i18n', path, label: lab });
const LISTS = {
  ticker: { title: 'Scrolling items', item: [I('', 'Text')], name: o => o.en },
  reasons: { title: 'Reason cards', item: [{ t: 'icon', path: 'icon', label: 'Icon' }, I('t', 'Title'), I('p', 'Text', 1)], name: o => o.en?.t },
  about: { title: 'Mission / vision / story', item: [I('t', 'Title'), I('p', 'Text', 1)], name: o => o.en?.t },
  services: { title: 'Service cards', item: [{ t: 'icon', path: 'icon', label: 'Icon' }, { t: 'image', path: 'img', label: 'Photo' }, I('t', 'Title'), I('p', 'Description', 1)], name: o => o.en?.t },
  kChecks: { title: 'Checklist', item: [I('', 'Point')], name: o => o.en },
  ctypes: { title: 'Building types', item: [I('t', 'Title'), I('s', 'Subtitle')], name: o => o.en?.t },
  pals: { title: 'Palettes', item: [{ t: 'image', path: 'img', label: 'Room photo' }, I('t', 'Name'), I('p', 'Description', 1), { t: 'colors', path: 'colors', label: 'Colours' }], name: o => o.en?.t },
  cats: { title: 'Gallery categories', item: [{ t: 'text', path: 'key', label: 'ID (short, no spaces)' }, I('', 'Label')], name: o => o.en },
  projects: { title: 'Projects', item: [{ t: 'cat', path: 'cat', label: 'Category' }, { t: 'image', path: 'img', label: 'Photo' }, I('t', 'Project name'), I('loc', 'Location')], name: o => o.en?.t },
  counters: { title: 'Numbers', item: [{ t: 'row', fields: [{ t: 'text', path: 'value', label: 'Number' }, { t: 'text', path: 'suffix', label: 'Suffix (e.g. +)' }] }, I('', 'Label')], name: o => `${o.value || ''}${o.suffix || ''} ${o.en || ''}` },
  reviews: { title: 'Reviews', item: [{ t: 'image', path: 'img', label: 'Photo' }, I('q', 'Review text', 1), I('n', 'Client name'), I('r', 'Role · city')], name: o => o.en?.n },
  steps: { title: 'Steps', item: [{ t: 'icon', path: 'icon', label: 'Icon' }, I('t', 'Title'), I('p', 'Text')], name: o => o.en?.t },
  rates: { title: 'Price rates per m²', item: [I('', 'Service name'), { t: 'row', fields: [{ t: 'number', path: 'min', label: 'Min price' }, { t: 'number', path: 'max', label: 'Max price' }] }], name: o => `${o.en || ''} (${o.min}–${o.max})` },
  faqs: { title: 'Questions', item: [I('q', 'Question'), I('a', 'Answer', 1)], name: o => o.en?.q },
  types: { title: 'Property types (form dropdown)', item: [I('', 'Type')], name: o => o.en }
};

/* path helpers inside a list item */
const getP = (o, p) => p ? p.split('.').reduce((a, k) => a?.[k], o) : o;
const setP = (o, p, v) => { const ks = p.split('.'); let x = o; ks.slice(0, -1).forEach(k => { if (!isObj(x[k])) x[k] = {}; x = x[k]; }); x[ks.at(-1)] = v; };
function blank(schema) {
  const o = {};
  for (const f of schema) {
    if (f.t === 'row') Object.assign(o, blank(f.fields));
    else if (f.t === 'i18n' || f.t === 'i18nArea') { if (f.path) { (o.en ||= {})[f.path] = ''; (o.ar ||= {})[f.path] = ''; } else { o.en = ''; o.ar = ''; } }
    else if (f.t === 'icon') o[f.path] = 'roller';
    else if (f.t === 'number') o[f.path] = 0;
    else if (f.t === 'colors') o[f.path] = [{ hex: '#e9e4da', en: '', ar: '' }];
    else if (f.t === 'cat') o[f.path] = C.lists.cats?.[0]?.key || '';
    else o[f.path] = '';
  }
  return o;
}

/* ---------- field widgets ---------- */
function textPair(labelText, getter, setter, area, keyName) {
  const mk = (lang) => {
    const id = 'f' + Math.random().toString(36).slice(2);
    const inp = area ? h('textarea', { id, dir: lang === 'ar' ? 'rtl' : 'ltr', rows: 2 }) : h('input', { id, type: 'text', dir: lang === 'ar' ? 'rtl' : 'ltr' });
    inp.value = getter(lang) ?? '';
    inp.addEventListener('input', () => { setter(lang, inp.value); setDirty(); });
    return h('div', {}, h('label', { for: id }, labelText, h('span', { class: 'lng' + (lang === 'ar' ? ' ar' : ''), text: lang.toUpperCase() }), keyName ? h('span', { class: 'key', text: keyName }) : null), inp);
  };
  return h('div', { class: 'i18n' }, mk('en'), mk('ar'));
}
function textField(lab, value, onChange, type = 'text', hint) {
  const id = 'f' + Math.random().toString(36).slice(2);
  const inp = h('input', { id, type, value: value ?? '' });
  inp.addEventListener('input', () => { onChange(type === 'number' ? +inp.value : inp.value); setDirty(); });
  return h('div', {}, h('label', { for: id, text: lab }), inp, hint ? h('p', { class: 'hint', text: hint }) : null);
}
function iconPicker(value, onChange) {
  const wrap = h('div', { class: 'icons', role: 'radiogroup' });
  for (const [name, paths] of Object.entries(ICONS)) {
    if (name === 'visit') continue;
    const b = h('button', { type: 'button', title: name, 'aria-label': name, class: name === value ? 'on' : '' }, svgIcon(paths));
    b.onclick = () => { wrap.querySelectorAll('button').forEach(x => x.classList.remove('on')); b.classList.add('on'); onChange(name); setDirty(); };
    wrap.append(b);
  }
  return h('div', {}, h('label', { text: 'Icon' }), wrap);
}
const imgSrc = u => !u ? '' : /^(https?:|data:)/.test(u) ? u : BASE + u.replace(/^\.?\//, '');
function imageField(lab, value, onChange) {
  const th = h('div', { class: 'th' });
  const show = u => th.style.backgroundImage = u ? `url("${imgSrc(u).replace(/"/g, '%22')}")` : 'none';
  show(value);
  const id = 'f' + Math.random().toString(36).slice(2);
  const url = h('input', { id, type: 'text', value: value || '', placeholder: 'https://… or img/photo.jpg' });
  url.addEventListener('input', () => { onChange(url.value.trim()); show(url.value.trim()); setDirty(); });
  const file = h('input', { type: 'file', accept: 'image/*', style: 'display:none' });
  const up = h('button', { type: 'button', class: 'btn sec sm', text: 'Upload photo' });
  up.onclick = () => file.click();
  file.onchange = async () => {
    const f = file.files[0]; if (!f) return;
    up.disabled = true; up.textContent = 'Uploading…';
    try { const u = await uploadImage(f); url.value = u; onChange(u); show(u); setDirty(); toast('Photo uploaded'); }
    catch (e) { console.error(e); toast('Upload failed: ' + (e.message || e)); }
    finally { up.disabled = false; up.textContent = 'Upload photo'; file.value = ''; }
  };
  return h('div', {}, h('label', { for: id, text: lab }), h('div', { class: 'imgf' }, th, h('div', { class: 'ctl' }, url, h('div', {}, up, file), h('p', { class: 'hint', text: 'Photos are resized to max 1920 px before upload.' }))));
}
function catSelect(value, onChange) {
  const id = 'f' + Math.random().toString(36).slice(2);
  const sel = h('select', { id }, ...(C.lists.cats || []).map(c => h('option', { value: c.key, text: `${c.en} / ${c.ar}` })));
  sel.value = value; sel.onchange = () => { onChange(sel.value); setDirty(); };
  return h('div', {}, h('label', { for: id, text: 'Category' }), sel);
}

function renderItemFields(item, schema, refreshTitle) {
  const out = [];
  for (const f of schema) {
    if (f.t === 'row') { out.push(h('div', { class: 'row2' }, ...renderItemFields(item, f.fields, refreshTitle))); continue; }
    const on = v => { setP(item, f.path, v); refreshTitle(); };
    if (f.t === 'i18n' || f.t === 'i18nArea') out.push(textPair(f.label, L => f.path ? item[L]?.[f.path] : item[L], (L, v) => { if (f.path) { if (!isObj(item[L])) item[L] = {}; item[L][f.path] = v; } else item[L] = v; refreshTitle(); }, f.t === 'i18nArea'));
    else if (f.t === 'icon') out.push(iconPicker(item[f.path], on));
    else if (f.t === 'image') out.push(imageField(f.label, item[f.path], on));
    else if (f.t === 'number') out.push(textField(f.label, item[f.path], on, 'number'));
    else if (f.t === 'cat') out.push(catSelect(item[f.path], on));
    else if (f.t === 'colors') out.push(colorsEditor(item));
    else out.push(textField(f.label, getP(item, f.path), on));
  }
  return out;
}
function colorsEditor(item) {
  item.colors ||= [];
  const box = h('div', { class: 'items colors' });
  const draw = () => {
    box.replaceChildren(...item.colors.map((c, i) => {
      const color = h('input', { type: 'color', value: /^#[0-9a-f]{6}$/i.test(c.hex) ? c.hex : '#cccccc', style: 'width:100%;height:64px;border-radius:10px;border:1px solid var(--line);padding:2px' });
      color.oninput = () => { c.hex = color.value; setDirty(); };
      const del = h('button', { type: 'button', class: 'icon-btn del', 'aria-label': 'Remove colour' }, svgIcon(UI.del));
      del.onclick = () => { item.colors.splice(i, 1); setDirty(); draw(); };
      return h('div', { class: 'item' }, h('div', { class: 'body' }, h('div', {}, color, h('div', { style: 'margin-top:6px' }, del)), textPair('Colour name', L => c[L], (L, v) => c[L] = v)));
    }), (() => { const b = h('button', { type: 'button', class: 'btn sec sm add', text: '+ Add colour' }); b.onclick = () => { item.colors.push({ hex: '#cccccc', en: '', ar: '' }); setDirty(); draw(); }; return b; })());
  };
  draw();
  return h('div', {}, h('label', { text: 'Colours' }), box);
}

function listEditor(key) {
  const def = LISTS[key]; C.lists[key] ||= [];
  const arr = C.lists[key];
  const box = h('div', { class: 'items' });
  const draw = (openIdx = -1) => {
    box.replaceChildren(...arr.map((item, i) => {
      const titleEl = h('b', { text: def.name(item) || '(empty)' });
      const refresh = () => titleEl.textContent = def.name(item) || '(empty)';
      const btn = (paths, labelTxt, fn, cls = '') => { const b = h('button', { type: 'button', class: 'icon-btn ' + cls, 'aria-label': labelTxt, title: labelTxt }, svgIcon(paths)); b.onclick = e => { e.stopPropagation(); fn(); }; return b; };
      const card = h('div', { class: 'item' + (i === openIdx ? '' : ' closed') });
      const head = h('header', { onclick: () => card.classList.toggle('closed') }, h('span', { class: 'n', text: i + 1 }), titleEl,
        btn(UI.up, 'Move up', () => { if (i > 0) { [arr[i - 1], arr[i]] = [arr[i], arr[i - 1]]; setDirty(); draw(i - 1); } }),
        btn(UI.down, 'Move down', () => { if (i < arr.length - 1) { [arr[i + 1], arr[i]] = [arr[i], arr[i + 1]]; setDirty(); draw(i + 1); } }),
        btn(UI.copy, 'Duplicate', () => { arr.splice(i + 1, 0, clone(item)); setDirty(); draw(i + 1); }),
        btn(UI.del, 'Delete', () => { if (head.dataset.arm) { arr.splice(i, 1); setDirty(); draw(); } else { head.dataset.arm = 1; titleEl.textContent = 'Click delete again to remove'; setTimeout(() => { delete head.dataset.arm; refresh(); }, 2500); } }, 'del'));
      card.append(head, h('div', { class: 'body' }, ...renderItemFields(item, def.item, refresh)));
      return card;
    }));
    const add = h('button', { type: 'button', class: 'btn sec add', text: '+ Add item' });
    add.onclick = () => { arr.push(blank(def.item)); setDirty(); draw(arr.length - 1); };
    box.append(add);
  };
  draw();
  return h('div', { class: 'panel' }, h('h2', { text: def.title }), h('p', { class: 'note', text: 'Click an item to edit it. Use the arrows to change order.' }), box);
}

/* ---------- views ---------- */
function textPanel(title, keys, note) {
  const fields = keys.map(f => textPair(label(f.key), L => C.text[L]?.[f.key], (L, v) => { (C.text[L] ||= {})[f.key] = v; }, f.t === 'area', f.key));
  return h('div', { class: 'panel' }, h('h2', { text: title }), h('p', { class: 'note', text: note || 'Tip: wrap words in [[double brackets]] to show them in the brand gradient colour.' }), h('div', { class: 'fields' }, ...fields));
}
function imagesPanel(keys) {
  const names = { hero: 'Hero photo', aboutA: 'About: large photo', aboutB: 'About: small photo', contracts: 'Building contracts background' };
  return h('div', { class: 'panel' }, h('h2', { text: 'Photos' }), h('div', { class: 'fields' }, ...keys.map(k => imageField(names[k] || k, C.images[k], v => C.images[k] = v))));
}
function usedTextKeys() { const s = new Set(); GROUPS.forEach(g => (g.fields || []).forEach(f => s.add(f.key))); return s; }

const VIEWS = {
  dashboard() {
    const L = C.lists, cnt = (k) => (L[k] || []).length;
    const stat = (n, t) => h('div', { class: 'panel', style: 'padding:18px' }, h('div', { style: 'font:800 30px Archivo;color:var(--purple)', text: n }), h('div', { class: 'note', text: t }));
    const newLeads = leadsCache.filter(l => l.status === 'new').length;
    return [
      h('div', { class: 'panel' }, h('h2', { text: 'Welcome' + (user?.email ? ', ' + user.email : '') }), h('p', { class: 'note', style: 'margin:6px 0 0', text: 'Pick a section on the left, edit the text or photos, then press "Save & publish". Changes go live on the website right away. Every text has an English and an Arabic box.' })),
      h('div', { class: 'row3' }, stat(FB ? newLeads : '—', 'New quote requests'), stat(cnt('services'), 'Services'), stat(cnt('projects'), 'Projects in gallery')),
      h('div', { class: 'row3' }, stat(cnt('reviews'), 'Reviews'), stat(cnt('faqs'), 'FAQ questions'), stat(Object.values(C.sections).filter(Boolean).length + ' / ' + Object.keys(C.sections).length, 'Sections visible'))
    ];
  },
  general() {
    const s = C.settings; s.social ||= {};
    const f = (lab, k, type, hint) => textField(lab, s[k], v => s[k] = v, type, hint);
    return [
      h('div', { class: 'panel' }, h('h2', { text: 'Company & contact' }), h('p', { class: 'note', text: 'Used in the header, contact section, footer and the WhatsApp / call buttons.' }),
        h('div', { class: 'fields' },
          h('div', { class: 'row2' }, f('Company name', 'companyName'), f('Phone (shown on site)', 'phone', 'tel', 'Example: +966 50 806 3323')),
          h('div', { class: 'row2' }, f('WhatsApp number', 'whatsapp', 'tel', 'Digits with country code, e.g. 966508063323'), f('Email', 'email', 'email')),
          f('Google Maps link', 'mapUrl', 'url', 'Open your office in Google Maps → Share → Copy link'),
          (() => { const id = 'dl'; const sel = h('select', { id }, h('option', { value: 'en', text: 'English' }), h('option', { value: 'ar', text: 'العربية (Arabic)' })); sel.value = s.defaultLang || 'en'; sel.onchange = () => { s.defaultLang = sel.value; setDirty(); }; return h('div', {}, h('label', { for: id, text: 'Language visitors see first' }), sel); })())),
      h('div', { class: 'panel' }, h('h2', { text: 'Social media' }), h('p', { class: 'note', text: 'Paste full links. Leave a box empty to hide that icon.' }),
        h('div', { class: 'fields row2' }, ...['facebook', 'instagram', 'tiktok', 'youtube'].map(k => textField(k[0].toUpperCase() + k.slice(1), s.social[k], v => s.social[k] = v, 'url'))))
    ];
  },
  sections() {
    const names = { ticker: 'Scrolling services bar', reasons: 'Why choose us', about: 'About us', services: 'Services', also: 'Services: "Also available" box', contracts: 'Building contracts', palettes: 'Colour palettes', projects: 'Projects / gallery', counters: 'Numbers bar', reviews: 'Client reviews', process: 'Work process', estimate: 'Cost estimator', faq: 'FAQ', contact: 'Contact & form', cta: 'Bottom call-to-action' };
    return h('div', { class: 'panel' }, h('h2', { text: 'Show / hide sections' }), h('p', { class: 'note', text: 'Turn a section off to hide it from the website without deleting its content.' }),
      h('div', { class: 'toggles' }, ...Object.keys(names).map(k => { const cb = h('input', { type: 'checkbox', checked: C.sections[k] !== false, 'aria-label': names[k] }); cb.onchange = () => { C.sections[k] = cb.checked; setDirty(); }; return h('label', { class: 'tg' }, names[k], h('span', { class: 'sw' }, cb, h('span'))); })));
  },
  other() {
    const used = usedTextKeys(); const keys = Object.keys(C.text.en).filter(k => !used.has(k)).map(k => ({ t: 'text', key: k }));
    return keys.length ? textPanel('Other texts', keys, 'Texts that are not shown in another section.') : h('div', { class: 'panel' }, h('p', { class: 'note', text: 'Every text is already in its own section.' }));
  },
  backup() {
    const exp = h('button', { type: 'button', class: 'btn sec', text: 'Download backup (.json)' });
    exp.onclick = () => { const b = new Blob([JSON.stringify(C, null, 1)], { type: 'application/json' }); const a = h('a', { href: URL.createObjectURL(b), download: `jsgolden-content-${new Date().toISOString().slice(0, 10)}.json` }); document.body.append(a); a.click(); a.remove(); };
    const file = h('input', { type: 'file', accept: 'application/json', style: 'display:none' });
    const imp = h('button', { type: 'button', class: 'btn sec', text: 'Restore from backup' }); imp.onclick = () => file.click();
    file.onchange = async () => { try { const data = JSON.parse(await file.files[0].text()); if (!data.text || !data.lists) throw new Error('Not a content backup'); C = merge(clone(DEFAULTS), data); setDirty(); toast('Backup loaded — press Save & publish'); show('backup'); } catch (e) { toast('Could not read file: ' + e.message); } };
    const reset = h('button', { type: 'button', class: 'btn dangr', text: 'Reset everything to original content' });
    reset.onclick = () => { if (reset.dataset.arm) { C = clone(DEFAULTS); setDirty(); toast('Reset — press Save & publish to apply'); show('backup'); } else { reset.dataset.arm = 1; reset.textContent = 'Click again to confirm reset'; setTimeout(() => { delete reset.dataset.arm; reset.textContent = 'Reset everything to original content'; }, 3000); } };
    return h('div', { class: 'panel' }, h('h2', { text: 'Backup & restore' }), h('p', { class: 'note', text: 'Download a copy of all website content before big changes. Restoring loads the file into the editor; press Save & publish to apply it.' }), h('div', { style: 'display:flex;flex-wrap:wrap;gap:10px' }, exp, imp, file, reset));
  },
  leads() { return leadsView(); }
};
function sectionView(g) {
  const out = [];
  if (g.images) out.push(imagesPanel(g.images));
  if (g.fields) out.push(textPanel('Texts', g.fields));
  if (g.currency) out.push(h('div', { class: 'panel' }, h('h2', { text: 'Currency' }), textField('Currency shown before prices', C.settings.currency || 'SAR', v => C.settings.currency = v)));
  (g.lists || []).forEach(k => out.push(listEditor(k)));
  return out;
}

/* ---------- leads ---------- */
function leadsView() {
  if (!FB) return h('div', { class: 'panel' }, h('h2', { text: 'Quote requests' }), h('p', { class: 'note', text: 'Quote requests from the website form appear here once Firebase is connected (see SETUP.md).' }));
  const wrap = h('div', { class: 'panel' });
  const sel = h('select', { 'aria-label': 'Filter' }, ...[['all', 'All'], ['new', 'New'], ['contacted', 'Contacted'], ['done', 'Done']].map(([v, t]) => h('option', { value: v, text: t })));
  sel.value = leadFilter; sel.onchange = () => { leadFilter = sel.value; draw(); };
  const refresh = h('button', { type: 'button', class: 'btn sec sm', text: 'Refresh' }); refresh.onclick = async () => { await loadLeads(); draw(); };
  const csv = h('button', { type: 'button', class: 'btn sec sm', text: 'Download CSV' });
  csv.onclick = () => {
    const cols = ['date', 'name', 'phone', 'service', 'propertyType', 'area', 'size', 'message', 'status'];
    const q = v => '"' + String(v ?? '').replace(/"/g, '""') + '"';
    const rows = [cols.join(',')].concat(leadsCache.map(l => cols.map(c => q(c === 'date' ? fmtDate(l.createdAt) : l[c])).join(',')));
    const a = h('a', { href: URL.createObjectURL(new Blob(['﻿' + rows.join('\n')], { type: 'text/csv' })), download: 'quote-requests.csv' }); document.body.append(a); a.click(); a.remove();
  };
  const list = h('div');
  const draw = () => {
    const items = leadsCache.filter(l => leadFilter === 'all' || (l.status || 'new') === leadFilter);
    if (!items.length) { list.replaceChildren(h('div', { class: 'empty', text: 'No quote requests yet.' })); return; }
    list.replaceChildren(...items.map(l => {
      const status = l.status || 'new';
      const ss = h('select', { 'aria-label': 'Status', style: 'width:auto' }, ...[['new', 'New'], ['contacted', 'Contacted'], ['done', 'Done']].map(([v, t]) => h('option', { value: v, text: t })));
      ss.value = status; ss.onchange = async () => { try { await F.updateDoc(F.doc(db, 'leads', l.id), { status: ss.value }); l.status = ss.value; draw(); updateNav(); } catch (e) { toast('Update failed'); } };
      const del = h('button', { type: 'button', class: 'btn dangr sm', text: 'Delete' });
      del.onclick = async () => { if (!del.dataset.arm) { del.dataset.arm = 1; del.textContent = 'Click again'; setTimeout(() => { delete del.dataset.arm; del.textContent = 'Delete'; }, 2500); return; } try { await F.deleteDoc(F.doc(db, 'leads', l.id)); leadsCache = leadsCache.filter(x => x.id !== l.id); draw(); updateNav(); } catch (e) { toast('Delete failed'); } };
      const digits = String(l.phone || '').replace(/[^\d+]/g, '');
      return h('div', { class: 'lead' },
        h('div', {}, h('h3', {}, l.name || '(no name)', ' ', h('span', { class: 'pill ' + status, text: status })),
          h('div', { class: 'meta' }, h('span', { text: fmtDate(l.createdAt) }), h('a', { href: 'tel:' + digits, text: l.phone || '' }), l.service ? h('span', { text: l.service }) : null, l.propertyType ? h('span', { text: l.propertyType }) : null, l.area ? h('span', { text: l.area }) : null, l.size ? h('span', { text: l.size + ' m²' }) : null, h('span', { text: (l.lang || '').toUpperCase() }))),
        h('div', { class: 'acts' }, h('a', { class: 'btn sm', href: 'https://wa.me/' + digits.replace(/\D/g, ''), target: '_blank', rel: 'noopener', text: 'WhatsApp' }), ss, del),
        l.message ? h('div', { class: 'msg', text: l.message }) : null);
    }));
  };
  draw();
  wrap.append(h('h2', { text: 'Quote requests' }), h('p', { class: 'note', text: 'Requests sent from the website form, newest first.' }), h('div', { class: 'leads-tools' }, sel, refresh, csv), list);
  return wrap;
}
const fmtDate = ts => { const d = ts?.toDate ? ts.toDate() : ts ? new Date(ts) : null; return d ? d.toLocaleString('en-GB', { dateStyle: 'medium', timeStyle: 'short' }) : ''; };
async function loadLeads() {
  if (!FB || !user) return;
  try { const q = F.query(F.collection(db, 'leads'), F.orderBy('createdAt', 'desc'), F.limit(300)); const snap = await F.getDocs(q); leadsCache = snap.docs.map(d => ({ id: d.id, ...d.data() })); }
  catch (e) { console.error(e); toast('Could not load quote requests'); }
  updateNav();
}

/* ---------- navigation ---------- */
function updateNav() {
  const nl = $('#navList'); nl.replaceChildren(); let grp = '';
  for (const g of GROUPS) {
    if (g.grp !== grp) { grp = g.grp; nl.append(h('div', { class: 'navgrp', text: grp })); }
    const n = g.id === 'leads' ? leadsCache.filter(l => (l.status || 'new') === 'new').length : 0;
    const b = h('button', { type: 'button', class: g.id === current ? 'on' : '' }, h('span', { text: g.title }), n ? h('span', { class: 'cnt', text: n }) : null);
    b.onclick = () => show(g.id); nl.append(b);
  }
}
function show(id) {
  current = id; const g = GROUPS.find(x => x.id === id);
  $('#pageTitle').textContent = g.title;
  const v = VIEWS[id] ? VIEWS[id]() : sectionView(g);
  $('#view').replaceChildren(...[].concat(v));
  updateNav(); window.scrollTo({ top: 0 });
}

/* ---------- saving / preview ---------- */
async function save() {
  const b = $('#saveBtn'); b.disabled = true; b.textContent = 'Saving…';
  try {
    C.updatedAt = new Date().toISOString();
    if (FB) await F.setDoc(F.doc(db, 'site', 'content'), JSON.parse(JSON.stringify(C)));
    else localStorage.setItem(LS_SAVED, JSON.stringify(C));
    setDirty(false); toast(FB ? 'Saved — the website is updated' : 'Saved in this browser (demo mode)');
  } catch (e) { console.error(e); toast('Save failed: ' + (e.code || e.message)); setDirty(true); }
  finally { b.textContent = 'Save & publish'; }
}
function preview() {
  try { localStorage.setItem(LS_DRAFT, JSON.stringify(C)); } catch (e) { toast('Preview too large for this browser — save instead'); return; }
  window.open(BASE + 'index.html?preview', '_blank', 'noopener');
}

/* ---------- images ---------- */
function resize(file, max = 1920, q = 0.82) {
  return new Promise((res, rej) => {
    if (file.type === 'image/svg+xml' || file.type === 'image/gif') return res(file);
    const img = new Image(); img.onload = () => {
      const s = Math.min(1, max / Math.max(img.width, img.height)); const c = document.createElement('canvas');
      c.width = Math.round(img.width * s); c.height = Math.round(img.height * s);
      c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
      c.toBlob(b => b ? res(b) : rej(new Error('Could not process image')), 'image/jpeg', q); URL.revokeObjectURL(img.src);
    }; img.onerror = () => rej(new Error('Not an image')); img.src = URL.createObjectURL(file);
  });
}
async function uploadImage(file) {
  if (!file.type.startsWith('image/')) throw new Error('Please choose an image file');
  const blob = await resize(file);
  if (!FB) return await new Promise(r => { const fr = new FileReader(); fr.onload = () => r(fr.result); fr.readAsDataURL(blob); });
  const name = `uploads/${Date.now()}-${file.name.replace(/[^\w.-]+/g, '-').replace(/\.\w+$/, '')}.${blob.type === 'image/jpeg' ? 'jpg' : file.name.split('.').pop()}`;
  const r = S.ref(st, name); await S.uploadBytes(r, blob, { contentType: blob.type || file.type, cacheControl: 'public,max-age=31536000' });
  return await S.getDownloadURL(r);
}

/* ---------- boot ---------- */
async function loadContent() {
  if (FB) { const snap = await F.getDoc(F.doc(db, 'site', 'content')); if (snap.exists()) C = merge(clone(DEFAULTS), snap.data()); }
  else { try { const s = JSON.parse(localStorage.getItem(LS_SAVED) || 'null'); if (s) C = merge(clone(DEFAULTS), s); } catch (e) { } }
}
function startApp() {
  $('#login').hidden = true; $('#app').classList.add('on');
  $('#who').textContent = user?.email || 'Demo mode';
  $('#saveBtn').onclick = save; $('#previewBtn').onclick = preview; $('#viewBtn').onclick = () => window.open(BASE + 'index.html', '_blank', 'noopener');
  if (!FB) $('#banner').replaceChildren(h('div', { class: 'banner', text: 'Demo mode: Firebase is not connected yet, so changes are saved only in this browser and are not visible to visitors. Follow SETUP.md to connect Firebase. Use "Preview" to see your edits on the site.' }));
  setDirty(false); show(current);
}

(async function boot() {
  if (!FB) { await loadContent(); startApp(); return; }
  [{ initializeApp: A }, F, S] = await Promise.all([import(SDK + 'firebase-app.js'), import(SDK + 'firebase-firestore.js'), import(SDK + 'firebase-storage.js')]);
  const AU = await import(SDK + 'firebase-auth.js');
  fbApp = A(FB); auth = AU.getAuth(fbApp); db = F.getFirestore(fbApp); st = S.getStorage(fbApp);
  $('#loginForm').onsubmit = async e => {
    e.preventDefault(); const btn = $('#loginBtn'); btn.disabled = true; $('#loginErr').textContent = '';
    try { await AU.signInWithEmailAndPassword(auth, $('#em').value.trim(), $('#pw').value); }
    catch (err) { $('#loginErr').textContent = err.code === 'auth/invalid-credential' || err.code === 'auth/wrong-password' ? 'Wrong email or password.' : 'Login failed: ' + (err.code || err.message); }
    finally { btn.disabled = false; }
  };
  $('#resetBtn').onclick = async () => { const em = $('#em').value.trim(); if (!em) { $('#loginErr').textContent = 'Type your email first.'; return; } try { await AU.sendPasswordResetEmail(auth, em); $('#loginErr').textContent = 'Password reset email sent.'; } catch (e) { $('#loginErr').textContent = 'Could not send reset email.'; } };
  $('#logout').onclick = async () => { if (dirty && !$('#logout').dataset.arm) { $('#logout').dataset.arm = 1; $('#logout').textContent = 'Unsaved changes! Click again'; return; } await AU.signOut(auth); location.reload(); };
  AU.onAuthStateChanged(auth, async u => {
    user = u;
    if (!u) { $('#app').classList.remove('on'); $('#login').hidden = false; return; }
    try { await loadContent(); } catch (e) { console.error(e); toast('Could not load content: ' + (e.code || e.message)); }
    startApp(); loadLeads().then(() => { if (current === 'dashboard' || current === 'leads') show(current); });
  });
})();
