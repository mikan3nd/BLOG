import { SITE } from './config.js';
import { getPost, getPosts, getTags, getSeriesNames, getSeriesTag, getTermName, termLabel, formatDate, readingMinutes, prepareEmbeds, sanitizeArticleHtml, enhanceArticleContent, setupThemeToggle } from './api.js';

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
function allPostsForTag(tagName, found = 0) {
  const pages = Math.min(Math.max(1, Math.ceil(found / 100)), 10);
  return Promise.all(Array.from({ length: pages }, (_, index) => getPosts({ page: index + 1, number: 100, tag: tagName }))).then(results => results.flatMap(result => result.posts));
}
function buildSeriesToc(seriesName, posts, currentId) {
  const toc = document.querySelector('#series-toc');
  const ordered = [...posts].sort((a, b) => new Date(a.date) - new Date(b.date));
  if (ordered.length < 1) return;
  const heading = document.createElement('h2'); heading.className = 'series-toc-title'; heading.textContent = `連載目次｜${seriesName}`;
  const list = document.createElement('ul');
  ordered.forEach((post, index) => {
    const item = document.createElement('li'); if (String(post.ID) === String(currentId)) item.className = 'current';
    const link = document.createElement('a'); link.href = `./article.html?id=${encodeURIComponent(post.ID)}`;
    const number = document.createElement('span'); number.className = 'episode-number'; number.textContent = `第${index + 1}回`;
    const title = document.createElement('span'); title.textContent = post.title?.rendered || post.title || 'タイトルなし';
    link.append(number, title); item.append(link); list.append(item);
  });
  toc.replaceChildren(heading, list); toc.hidden = false;
}
function buildSeriesNavigation(posts, currentId) {
  const nav = document.querySelector('#series-navigation');
  const ordered = [...posts].sort((a,b) => new Date(a.date) - new Date(b.date));
  const index = ordered.findIndex(post => String(post.ID) === String(currentId));
  if (index < 0) return;
  const previous = ordered[index - 1], next = ordered[index + 1];
  const wrap = document.createElement('div'); wrap.className = 'series-nav-links';
  const create = (post, label, side) => {
    const link = document.createElement(post ? 'a' : 'div'); link.className = `series-nav-link${post ? '' : ' disabled'}`;
    if (post) link.href = `./article.html?id=${encodeURIComponent(post.ID)}`;
    const small = document.createElement('small'); small.textContent = label;
    const title = document.createElement('span'); title.textContent = post ? post.title?.rendered || post.title || '記事' : side === 'previous' ? '最初の記事です' : '最新の記事です';
    link.append(small, title); return link;
  };
  wrap.append(create(previous, '← 前の記事', 'previous'), create(next, '次の記事 →', 'next')); nav.replaceChildren(wrap);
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
    const title = post.title || 'タイトルなし';
    document.title = `${title} | ${SITE.name}`;
    document.querySelector('#article-title').textContent = title;
    document.querySelector('#article-date').dateTime = post.date || '';
    document.querySelector('#article-date').textContent = formatDate(post.date);
    document.querySelector('#article-author').textContent = post.author?.name || SITE.name;
    document.querySelector('#reading-time').textContent = `約${readingMinutes(post.content)}分`;
    showTerms(document.querySelector('#article-categories'), terms(post,'categories'), 'badge');
    showTerms(document.querySelector('#article-tags'), terms(post,'tags').filter(t => !getTermName(t).toLowerCase().startsWith('series:')), 'tag');
    document.querySelector('#source-link').href = post.URL || SITE.wordpressUrl;
    const imageUrl = post.featured_image || post.post_thumbnail?.URL || post.post_thumbnail?.url;
    if (imageUrl && /^https?:\/\//i.test(imageUrl)) { const img = document.querySelector('#featured-image'); img.src = imageUrl; img.alt = title; document.querySelector('#featured-wrap').hidden = false; }
    content.innerHTML = sanitizeArticleHtml(prepareEmbeds(post.content || '<p>この記事には本文がありません。</p>'));
    enhanceArticleContent(content);
    const seriesNames = getSeriesNames(terms(post,'tags'));
    const tagTerms = await getTags();
    for (const name of seriesNames) {
      const seriesTerm = getSeriesTag(tagTerms, name) || terms(post,'tags').find(tag => getTermName(tag).toLowerCase() === `series:${name}`.toLowerCase());
      const seriesTagName = getTermName(seriesTerm) || `series:${name}`;
      try {
        const first = await getPosts({ page: 1, number: 100, tag: seriesTagName });
        const posts = [...first.posts];
        const pages = Math.min(Math.ceil(first.found / 100), 10);
        if (pages > 1) posts.push(...(await allPostsForTag(seriesTagName, first.found)).filter(item => !posts.some(existing => String(existing.ID) === String(item.ID))));
        buildSeriesToc(name, posts, id); buildSeriesNavigation(posts, id);
      } catch (error) { console.warn('Series navigation unavailable', error); }
    }
    state.hidden = true; article.hidden = false;
  } catch (error) {
    console.warn('Article could not be loaded', error); state.hidden = true; fail.hidden = false;
  }
}
renderArticle();
