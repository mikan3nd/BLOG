import { SITE } from './config.js';

const CACHE_PREFIX = 'mikan-blog:v1:';
const TERM_LIMIT = 100;
const ALLOWED_TAGS = new Set(['A','ABBR','B','BLOCKQUOTE','BR','CAPTION','CODE','DD','DEL','DETAILS','DIV','DL','DT','EM','FIGCAPTION','FIGURE','H2','H3','H4','H5','HR','I','IFRAME','IMG','INS','KBD','LI','MARK','OL','P','PRE','Q','S','SAMP','SMALL','SPAN','STRONG','SUB','SUMMARY','SUP','TABLE','TBODY','TD','TH','THEAD','TR','U','UL','VIDEO','SOURCE']);
const VOID_TAGS = new Set(['BR','HR','IMG','SOURCE']);

function readCache(key) {
  try {
    const item = JSON.parse(sessionStorage.getItem(CACHE_PREFIX + key) || 'null');
    if (item && Date.now() - item.at < SITE.cacheTtlMs) return item.value;
    if (item) sessionStorage.removeItem(CACHE_PREFIX + key);
  } catch { /* storage may be disabled or full */ }
  return null;
}
function writeCache(key, value) {
  try { sessionStorage.setItem(CACHE_PREFIX + key, JSON.stringify({ at: Date.now(), value })); } catch { /* best-effort cache */ }
}

async function requestJson(path, params = {}) {
  const url = new URL(`${SITE.apiBase}/${path.replace(/^\//, '')}`);
  Object.entries(params).forEach(([key, value]) => {
    if (value !== undefined && value !== null && String(value).trim() !== '') url.searchParams.set(key, value);
  });
  const response = await fetch(url, { headers: { Accept: 'application/json' } });
  if (!response.ok) throw new Error(`WordPress API error (${response.status})`);
  return response.json();
}

export async function getPosts({ page = 1, number = SITE.postsPerPage, search = '', category = '', tag = '' } = {}) {
  const params = { page, number, order_by: 'date', order: 'DESC' };
  if (search.trim()) params.search = search.trim();
  if (category) params.category = category;
  if (tag) params.tag = tag;
  const cacheKey = `posts:${new URLSearchParams(params).toString()}`;
  const cached = readCache(cacheKey);
  if (cached) return cached;
  const result = await requestJson('posts', params);
  const normalized = { posts: result.posts || [], found: Number(result.found || 0) };
  writeCache(cacheKey, normalized);
  return normalized;
}

export async function getPost(id) {
  const key = `post:${id}`;
  const cached = readCache(key);
  if (cached) return cached;
  const post = await requestJson(`posts/${encodeURIComponent(id)}`);
  writeCache(key, post);
  return post;
}

async function getTerms(type) {
  const cacheKey = `terms:${type}`;
  const cached = readCache(cacheKey);
  if (cached) return cached;
  const first = await requestJson(type, { number: TERM_LIMIT, page: 1, order_by: 'name', order: 'ASC' });
  const listKey = type === 'categories' ? 'categories' : 'tags';
  const terms = first[listKey] || [];
  const found = Number(first.found || terms.length);
  const pages = Math.min(Math.ceil(found / TERM_LIMIT), 10);
  for (let page = 2; page <= pages; page++) {
    const next = await requestJson(type, { number: TERM_LIMIT, page, order_by: 'name', order: 'ASC' });
    terms.push(...(next[listKey] || []));
  }
  terms.sort((a, b) => String(a.name).localeCompare(String(b.name), 'ja'));
  writeCache(cacheKey, terms);
  return terms;
}
export const getCategories = () => getTerms('categories');
export const getTags = () => getTerms('tags');

export function termLabel(name) {
  return decodeHtml(String(name || ''));
}
export function getSeriesNames(tags = []) {
  return tags.map(tag => typeof tag === 'string' ? tag : tag.name).filter(name => name && name.toLowerCase().startsWith('series:')).map(name => name.slice(7).trim()).filter(Boolean);
}
export function getSeriesTag(tags = [], seriesName) {
  return tags.find(tag => {
    const name = typeof tag === 'string' ? tag : tag.name;
    return name && name.toLowerCase() === `series:${seriesName}`.toLowerCase();
  });
}
export function getTermName(term) { return typeof term === 'string' ? term : (term?.name || ''); }
export function getTermSlug(term) { return typeof term === 'string' ? term : (term?.slug || term?.name || ''); }

export function decodeHtml(value) {
  const node = document.createElement('textarea');
  node.innerHTML = value;
  return node.value;
}
export function plainText(html = '') {
  const doc = new DOMParser().parseFromString(String(html), 'text/html');
  doc.querySelectorAll('script,style,iframe,svg').forEach(node => node.remove());
  return (doc.body.textContent || '').replace(/\s+/g, ' ').trim();
}
export function formatDate(value) {
  if (!value) return '';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '';
  return new Intl.DateTimeFormat('ja-JP', { year: 'numeric', month: 'long', day: 'numeric' }).format(date);
}
export function readingMinutes(html = '') {
  const count = [...plainText(html)].filter(ch => !/\s/.test(ch)).length;
  return Math.max(1, Math.ceil(count / 500));
}

function embedUrl(value) {
  try {
    const url = new URL(value.trim());
    const host = url.hostname.toLowerCase();
    if (['youtube.com','www.youtube.com','youtube-nocookie.com','www.youtube-nocookie.com','youtu.be'].includes(host)) {
      const id = host === 'youtu.be' ? url.pathname.split('/').filter(Boolean)[0] : url.searchParams.get('v') || url.pathname.match(/\/embed\/([\w-]+)/)?.[1];
      return id && /^[\w-]{6,20}$/.test(id) ? `https://www.youtube-nocookie.com/embed/${id}` : '';
    }
    if (['vimeo.com','www.vimeo.com','player.vimeo.com'].includes(host)) {
      const id = url.pathname.match(/(?:video\/)?(\d{5,15})/)?.[1];
      return id ? `https://player.vimeo.com/video/${id}` : '';
    }
    if (host === 'codepen.io' || host === 'www.codepen.io') {
      const match = url.pathname.match(/^\/([\w-]+)\/(?:pen|embed)\/([\w-]+)/);
      return match ? `https://codepen.io/${match[1]}/embed/${match[2]}?default-tab=result` : '';
    }
    if (host === 'gist.github.com') {
      const match = url.pathname.match(/^\/([\w-]+)\/([a-f\d]{8,40})(?:\.js|\.pibb)?$/i);
      return match ? `https://gist.github.com/${match[1]}/${match[2]}.pibb` : '';
    }
  } catch { /* not a supported embed URL */ }
  return '';
}

export function prepareEmbeds(html = '') {
  const parsed = new DOMParser().parseFromString(String(html), 'text/html');
  parsed.querySelectorAll('script[src]').forEach(script => {
    const src = script.getAttribute('src') || '';
    const frameSrc = embedUrl(src);
    if (!frameSrc) return;
    const frame = document.createElement('iframe'); frame.src = frameSrc; frame.title = '埋め込みコンテンツ'; frame.loading = 'lazy';
    script.replaceWith(frame);
  });
  parsed.querySelectorAll('.wp-block-embed__wrapper').forEach(wrapper => {
    if (wrapper.querySelector('iframe')) return;
    const url = wrapper.textContent.trim();
    const frameSrc = embedUrl(url);
    if (!frameSrc) return;
    wrapper.replaceChildren();
    const frame = document.createElement('iframe'); frame.src = frameSrc; frame.title = '埋め込みコンテンツ'; frame.loading = 'lazy'; wrapper.append(frame);
  });
  return parsed.body.innerHTML;
}

function safeUrl(value, kind, tagName) {
  if (!value) return '';
  try {
    const url = new URL(value, window.location.href);
    if (kind === 'href') return ['http:', 'https:', 'mailto:', 'tel:'].includes(url.protocol) ? url.href : '';
    if (!['http:', 'https:'].includes(url.protocol)) return '';
    if (tagName === 'IFRAME') {
      const host = url.hostname.toLowerCase();
      if (!['www.youtube.com','youtube.com','www.youtube-nocookie.com','youtube-nocookie.com','player.vimeo.com','vimeo.com','codepen.io','www.codepen.io','gist.github.com'].includes(host)) return '';
    }
    return url.href;
  } catch { return ''; }
}

export function sanitizeArticleHtml(html = '') {
  const parsed = new DOMParser().parseFromString(String(html), 'text/html');
  const copyNode = (source, parent) => {
    if (source.nodeType === Node.TEXT_NODE) { parent.append(document.createTextNode(source.nodeValue || '')); return; }
    if (source.nodeType !== Node.ELEMENT_NODE) return;
    const name = source.tagName.toUpperCase();
    if (['SCRIPT','STYLE','OBJECT','EMBED','FORM','INPUT','BUTTON','SVG','MATH','TEMPLATE','NOSCRIPT'].includes(name)) return;
    if (!ALLOWED_TAGS.has(name)) { [...source.childNodes].forEach(child => copyNode(child, parent)); return; }
    const node = document.createElement(name.toLowerCase());
    const allowedAttrs = ['class','id','title','alt','width','height','colspan','rowspan','start','reversed','open','datetime','cite','lang','dir','loading','controls','poster'];
    for (const attr of allowedAttrs) {
      if (!source.hasAttribute(attr)) continue;
      const value = source.getAttribute(attr) || '';
      if (attr === 'class' && /[^\w\s-]/.test(value)) continue;
      if (attr === 'id' && !/^[A-Za-z][\w:.-]{0,150}$/.test(value)) continue;
      if (attr === 'width' || attr === 'height' || attr === 'colspan' || attr === 'rowspan' || attr === 'start') {
        if (!/^\d{1,5}$/.test(value)) continue;
      }
      node.setAttribute(attr, value.slice(0, 500));
    }
    if (name === 'A') {
      const href = safeUrl(source.getAttribute('href'), 'href', name);
      if (href) { node.setAttribute('href', href); node.setAttribute('rel', 'noopener noreferrer'); if (source.getAttribute('target') === '_blank') node.setAttribute('target', '_blank'); }
    }
    if (name === 'IMG') {
      const src = safeUrl(source.getAttribute('src'), 'src', name);
      if (!src) return;
      node.setAttribute('src', src); node.setAttribute('loading', 'lazy'); node.setAttribute('decoding', 'async');
      if (source.hasAttribute('srcset')) {
        const candidates = source.getAttribute('srcset').split(',').map(part => part.trim().split(/\s+/)).filter(([url]) => safeUrl(url, 'src', name));
        if (candidates.length) node.setAttribute('srcset', candidates.map(([url, size]) => `${safeUrl(url,'src',name)} ${/^\d+(w|x)$/.test(size || '') ? size : ''}`.trim()).join(', '));
      }
    }
    if (name === 'IFRAME') {
      const src = safeUrl(source.getAttribute('src'), 'src', name);
      if (!src) return;
      node.setAttribute('src', src); node.setAttribute('loading', 'lazy'); node.setAttribute('title', source.getAttribute('title') || '埋め込みコンテンツ'); node.setAttribute('allowfullscreen', ''); node.setAttribute('referrerpolicy', 'strict-origin-when-cross-origin');
    }
    if (name === 'VIDEO' || name === 'SOURCE') {
      const src = safeUrl(source.getAttribute('src'), 'src', name);
      if (src) node.setAttribute('src', src); else if (name === 'SOURCE') return;
      const type = source.getAttribute('type'); if (type && /^video\/[\w.+-]+$/.test(type)) node.setAttribute('type', type);
    }
    parent.append(node);
    if (!VOID_TAGS.has(name)) [...source.childNodes].forEach(child => copyNode(child, node));
  };
  const output = document.createElement('div');
  [...parsed.body.childNodes].forEach(child => copyNode(child, output));
  return output.innerHTML;
}

export function enhanceArticleContent(container) {
  container.querySelectorAll('p').forEach(p => {
    const links = p.querySelectorAll(':scope > a');
    if (links.length !== 1 || p.childNodes.length !== 1) return;
    const anchor = links[0], href = anchor.href;
    if (!/^https?:\/\//i.test(href) || !/^https?:\/\//i.test(anchor.textContent.trim())) return;
    try {
      const card = document.createElement('a'); card.className = 'article-link-card'; card.href = href; card.target = '_blank'; card.rel = 'noopener noreferrer';
      const title = document.createElement('strong'); title.textContent = anchor.textContent.trim();
      const host = document.createElement('small'); host.textContent = new URL(href).hostname;
      card.append(title, host); p.replaceWith(card);
    } catch { /* leave original link */ }
  });
  container.querySelectorAll('img').forEach(img => img.addEventListener('click', () => window.dispatchEvent(new CustomEvent('article:image', { detail: { src: img.currentSrc || img.src, alt: img.alt || '' } }))));
  if (container.querySelector('blockquote.twitter-tweet')) {
    const script = document.createElement('script'); script.async = true; script.src = 'https://platform.twitter.com/widgets.js'; script.charset = 'utf-8';
    document.body.append(script);
  }
}

export function setupThemeToggle() {
  const root = document.documentElement;
  const saved = localStorage.getItem('mikan-theme');
  const preferredDark = window.matchMedia?.('(prefers-color-scheme: dark)').matches;
  root.dataset.theme = saved || (preferredDark ? 'dark' : 'light');
  document.querySelectorAll('.theme-toggle').forEach(button => button.addEventListener('click', () => {
    root.dataset.theme = root.dataset.theme === 'dark' ? 'light' : 'dark';
    localStorage.setItem('mikan-theme', root.dataset.theme);
  }));
}


const SERIES_ROOT_CATEGORY = '連載';
function categoryId(term) { return String(term?.ID ?? term?.id ?? ''); }
function categoryParentId(term) { return String(term?.parent ?? 0); }
function prefixedSeriesName(term) {
  const match = getTermName(term).trim().match(/^連載[:：]\s*(.+)$/);
  return match?.[1]?.trim() || '';
}

export function getSeriesCategoryEntries(categories = []) {
  const roots = new Set(categories
    .filter(category => getTermName(category).trim() === SERIES_ROOT_CATEGORY && categoryParentId(category) === '0')
    .map(categoryId).filter(Boolean));
  return categories.flatMap(term => {
    const childName = roots.has(categoryParentId(term)) ? getTermName(term).trim() : '';
    const name = childName || prefixedSeriesName(term);
    return name ? [{ id: categoryId(term), term, name }] : [];
  });
}

export function isSeriesTaxonomyTerm(term, categories = []) {
  const name = getTermName(term).trim();
  if (name === SERIES_ROOT_CATEGORY && categoryParentId(term) === '0') return true;
  const id = categoryId(term);
  return Boolean(prefixedSeriesName(term)) || getSeriesCategoryEntries(categories).some(entry => entry.id && entry.id === id);
}

export function getSeriesCategoryEntriesForPost(post, categories = []) {
  const assigned = post?.categories;
  const terms = !assigned ? [] : (Array.isArray(assigned) ? assigned : Object.values(assigned));
  const ids = new Set(terms.map(categoryId).filter(Boolean));
  const names = new Set(terms.map(term => getTermName(term).trim()).filter(Boolean));
  return getSeriesCategoryEntries(categories).filter(entry =>
    (entry.id && ids.has(entry.id)) || names.has(getTermName(entry.term).trim()));
}

export function getSeriesNamesForPost(post, categories = []) {
  const assignedTags = post?.tags;
  const tags = !assignedTags ? [] : (Array.isArray(assignedTags) ? assignedTags : Object.values(assignedTags));
  const tagNames = getSeriesNames(tags);
  const categoryNames = getSeriesCategoryEntriesForPost(post, categories).map(entry => entry.name);
  return [...new Set([...tagNames, ...categoryNames])];
}
