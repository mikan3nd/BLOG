import { SITE } from './config.js';
import { getPost, getPosts, getCategories, getSeriesCategoryEntriesForPost, isSeriesTaxonomyTerm, getTermName, termLabel, formatDate, readingMinutes, prepareEmbeds, sanitizeArticleHtml, enhanceArticleContent, setupThemeToggle } from './api.js';

setupThemeToggle();
const id = new URLSearchParams(location.search).get('id');
const state = document.querySelector('#article-state');
const article = document.querySelector('#article');
const fail = document.querySelector('#article-error');
const content = document.querySelector('#article-content');
const lightbox = document.querySelector('#lightbox');
const lightboxImage = document.querySelector('#lightbox-image');
function terms(post, property) { const value = post?.[property]; return value ? (Array.isArray(value) ? value : Object.values(value)) : []; }
function showTerms(container, values, className) {
  container.replaceChildren(); values.forEach(value => { const name = getTermName(value); if (!name) return; const chip = document.createElement('span'); chip.className = className; chip.textContent = termLabel(name); container.append(chip); });
}
async function allPostsForFilter(filter) {
  const first = await getPosts({ page: 1, number: 100, ...filter });
  const pages = Math.min(Math.ceil(first.found / 100), 10);
  const extra = await Promise.all(Array.from({ length: Math.max(0, pages - 1) }, (_, index) => getPosts({ page: index + 2, number: 100, ...filter })));
  return [...first.posts, ...extra.flatMap(result => result.posts)];
}
function buildSeriesToc(seriesName, posts, currentId) {
  const toc = document.querySelector('#series-toc');
  const ordered = [...posts].sort((a, b) => new Date(a.date) - new Date(b.date));
  if (ordered.length < 1) return;
  const group = document.createElement('section'); group.className = 'series-toc-group';
  const heading = document.createElement('h2'); heading.className = 'series-toc-title'; heading.textContent = `連載目次｜${seriesName}`;
  const list = document.createElement('ul');
  ordered.forEach((post, index) => {
    const item = document.createElement('li'); if (String(post.ID) === String(currentId)) item.className = 'current';
    const link = document.createElement('a'); link.href = `./article.html?id=${encodeURIComponent(post.ID)}`;
    const number = document.createElement('span'); number.className = 'episode-number'; number.textContent = `第${index + 1}回`;
    const title = document.createElement('span'); title.textContent = post.title?.rendered || post.title || 'タイトルなし';
    link.append(number, title); item.append(link); list.append(item);
  });
  group.append(heading, list); toc.append(group); toc.hidden = false;
}
function buildSeriesNavigation(seriesName, posts, currentId) {
  const nav = document.querySelector('#series-navigation');
  const ordered = [...posts].sort((a,b) => new Date(a.date) - new Date(b.date));
  const index = ordered.findIndex(post => String(post.ID) === String(currentId));
  if (index < 0) return;
  const previous = ordered[index - 1], next = ordered[index + 1];
  const group = document.createElement('section'); group.className = 'series-nav-group';
  const heading = document.createElement('h2'); heading.className = 'series-toc-title'; heading.textContent = `連載の続きを読む｜${seriesName}`;
  const wrap = document.createElement('div'); wrap.className = 'series-nav-links';
  const create = (post, label, side) => {
    const link = document.createElement(post ? 'a' : 'div'); link.className = `series-nav-link${post ? '' : ' disabled'}`;
    if (post) link.href = `./article.html?id=${encodeURIComponent(post.ID)}`;
    const small = document.createElement('small'); small.textContent = label;
    const title = document.createElement('span'); title.textContent = post ? post.title?.rendered || post.title || '記事' : side === 'previous' ? '最初の記事です' : '最新の記事です';
    link.append(small, title); return link;
  };
  wrap.append(create(previous, '← 前の記事', 'previous'), create(next, '次の記事 →', 'next'));
  group.append(heading, wrap); nav.append(group);
}
function openLightbox({ src, alt }) { lightboxImage.src = src; lightboxImage.alt = alt; lightbox.hidden = false; document.body.style.overflow = 'hidden'; }
function closeLightbox() { lightbox.hidden = true; lightboxImage.removeAttribute('src'); document.body.style.overflow = ''; }
window.addEventListener('article:image', event => openLightbox(event.detail));
document.querySelector('.lightbox-close').addEventListener('click', closeLightbox);
lightbox.addEventListener('click', event => { if (event.target === lightbox) closeLightbox(); });
window.addEventListener('keydown', event => { if (event.key === 'Escape' && !lightbox.hidden) closeLightbox(); });

document.querySelector('#copy-link').addEventListener('click', async event => {
  const button = event.currentTarget;
  try { await navigator.clipboard.writeText(location.href); button.textContent = 'コピーしました'; }
  catch { button.textContent = 'URLを選択してコピーしてください'; }
  setTimeout(() => { button.textContent = '記事URLをコピー'; }, 2200);
});

async function renderArticle() {
  if (!id || !/^\d+$/.test(id)) { state.hidden = true; fail.hidden = false; return; }
  try {
    const post = await getPost(id);
    if (!post || post.status !== 'publish') throw new Error('not public');
    const allCategories = await getCategories().catch(error => { console.warn('Category loading failed', error); return []; });
    const title = post.title || 'タイトルなし';
    document.title = `${title} | ${SITE.name}`;
    document.querySelector('#article-title').textContent = title;
    document.querySelector('#article-date').dateTime = post.date || '';
    document.querySelector('#article-date').textContent = formatDate(post.date);
    document.querySelector('#article-author').textContent = post.author?.name || SITE.name;
    document.querySelector('#reading-time').textContent = `約${readingMinutes(post.content)}分`;
    showTerms(document.querySelector('#article-categories'), terms(post,'categories').filter(category => !isSeriesTaxonomyTerm(category, allCategories)), 'badge');
    showTerms(document.querySelector('#article-tags'), terms(post,'tags').filter(t => !getTermName(t).toLowerCase().startsWith('series:')), 'tag');
    const imageUrl = post.featured_image || post.post_thumbnail?.URL || post.post_thumbnail?.url;
    if (imageUrl && /^https?:\/\//i.test(imageUrl)) { const img = document.querySelector('#featured-image'); img.src = imageUrl; img.alt = title; document.querySelector('#featured-wrap').hidden = false; }
    content.innerHTML = sanitizeArticleHtml(prepareEmbeds(post.content || '<p>この記事には本文がありません。</p>'));
    enhanceArticleContent(content);
    const seriesToc = document.querySelector('#series-toc');
    seriesToc.replaceChildren(); seriesToc.hidden = true;
    const seriesNavigation = document.querySelector('#series-navigation');
    seriesNavigation.replaceChildren();
    const seriesFilters = new Map();
    const addSeriesFilter = (name, filter) => {
      if (!seriesFilters.has(name)) seriesFilters.set(name, []);
      seriesFilters.get(name).push(filter);
    };
    terms(post, 'tags').filter(tag => getTermName(tag).toLowerCase().startsWith('series:'))
      .forEach(tag => addSeriesFilter(getTermName(tag).slice(7).trim(), { tag: getTermName(tag) }));
    getSeriesCategoryEntriesForPost(post, allCategories)
      .forEach(entry => addSeriesFilter(entry.name, { category: getTermName(entry.term) }));
    for (const [name, filters] of seriesFilters) {
      try {
        const resultSets = await Promise.all(filters.map(allPostsForFilter));
        const posts = [...new Map(resultSets.flat().map(item => [String(item.ID), item])).values()];
        buildSeriesToc(name, posts, id);
        buildSeriesNavigation(name, posts, id);
      } catch (error) {
        console.warn('Series navigation unavailable', error);
      }
    }
    state.hidden = true; article.hidden = false;
  } catch (error) {
    console.warn('Article could not be loaded', error); state.hidden = true; fail.hidden = false;
  }
}
renderArticle();
