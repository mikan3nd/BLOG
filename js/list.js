import { SITE } from './config.js';
import { getPosts, getCategories, getTags, getSeriesNamesForPost, isSeriesTaxonomyTerm, getTermName, termLabel, plainText, formatDate, setupThemeToggle } from './api.js';

setupThemeToggle();
const params = new URLSearchParams(location.search);
const state = { page: Math.max(1, Number.parseInt(params.get('page') || '1', 10) || 1), q: params.get('q') || '', category: params.get('category') || '', tag: params.get('tag') || '' };
const grid = document.querySelector('#post-grid');
const notice = document.querySelector('#notice');
const resultCount = document.querySelector('#result-count');
const searchInput = document.querySelector('#search-input');
searchInput.value = state.q;

function setUrlState(next = {}) {
  Object.assign(state, next);
  const url = new URL(location.href);
  ['page','q','category','tag'].forEach(key => {
    const value = state[key];
    if (key === 'page' ? value > 1 : Boolean(value)) url.searchParams.set(key, value);
    else url.searchParams.delete(key);
  });
  history.pushState({}, '', url);
  searchInput.value = state.q;
  renderPosts();
}
window.addEventListener('popstate', () => {
  const p = new URLSearchParams(location.search);
  state.page = Math.max(1, Number.parseInt(p.get('page') || '1', 10) || 1); state.q = p.get('q') || ''; state.category = p.get('category') || ''; state.tag = p.get('tag') || ''; searchInput.value = state.q;
  renderFilters(); renderPosts();
});

document.querySelector('#search-form').addEventListener('submit', event => {
  event.preventDefault(); setUrlState({ q: searchInput.value.trim(), page: 1 });
});

document.querySelector('#category-filters').addEventListener('click', event => {
  const button = event.target.closest('[data-filter-value]'); if (!button) return;
  const value = button.dataset.filterValue; setUrlState({ category: state.category === value ? '' : value, page: 1 }); renderFilters();
});
document.querySelector('#tag-filters').addEventListener('click', event => {
  const button = event.target.closest('[data-filter-value]'); if (!button) return;
  const value = button.dataset.filterValue; setUrlState({ tag: state.tag === value ? '' : value, page: 1 }); renderFilters();
});

document.querySelector('#pagination').addEventListener('click', event => {
  const button = event.target.closest('[data-page]'); if (!button || button.disabled) return;
  setUrlState({ page: Number(button.dataset.page) }); document.querySelector('#articles').scrollIntoView({ behavior: 'smooth', block: 'start' });
});

function termEntries(post, property) {
  const value = post?.[property];
  if (!value) return [];
  return Array.isArray(value) ? value : Object.values(value);
}
function drawFilterContainer(id, terms, selected, includeReset = true) {
  const container = document.getElementById(id); container.replaceChildren();
  if (includeReset) {
    const reset = document.createElement('button'); reset.type = 'button'; reset.className = `chip chip-reset${selected ? '' : ' active'}`; reset.dataset.filterValue = ''; reset.textContent = 'すべて'; container.append(reset);
  }
  if (!terms.length) { const span = document.createElement('span'); span.className = 'muted'; span.textContent = 'まだありません'; container.append(span); return; }
  terms.forEach(term => {
    const name = getTermName(term); if (!name) return;
    const button = document.createElement('button'); button.type = 'button'; button.className = `chip${selected === name ? ' active' : ''}`; button.dataset.filterValue = name; button.textContent = termLabel(name); container.append(button);
  });
}
let categories = [], tags = [];
const categoriesPromise = getCategories().then(data => { categories = data; return data; }).catch(error => { console.warn('Category loading failed', error); return []; });
function renderFilters() {
  drawFilterContainer('category-filters', categories.filter(category => !isSeriesTaxonomyTerm(category, categories)), state.category);
  drawFilterContainer('tag-filters', tags.filter(tag => !getTermName(tag).toLowerCase().startsWith('series:')), state.tag);
}
async function loadFilters() {
  try {
    const [categoryData, tagData] = await Promise.all([categoriesPromise, getTags()]);
    categories = categoryData; tags = tagData; renderFilters();
  } catch (error) {
    document.querySelector('#category-filters').innerHTML = '<span class="muted">分類を取得できませんでした</span>';
    document.querySelector('#tag-filters').innerHTML = '<span class="muted">分類を取得できませんでした</span>';
    console.warn('Term loading failed', error);
  }
}
function imageUrl(post) { return post.featured_image || post.post_thumbnail?.URL || post.post_thumbnail?.url || ''; }
function createCard(post) {
  const card = document.createElement('article'); card.className = 'post-card';
  const link = document.createElement('a'); link.href = `./article.html?id=${encodeURIComponent(post.ID)}`; link.setAttribute('aria-label', `${plainText(post.title)}を読む`);
  const imageBox = document.createElement('div'); imageBox.className = 'card-image'; const src = imageUrl(post);
  if (src && /^https?:\/\//i.test(src)) { const img = document.createElement('img'); img.src = src; img.alt = ''; img.loading = 'lazy'; img.decoding = 'async'; img.onerror = () => { imageBox.replaceChildren(placeholder()); }; imageBox.append(img); }
  else imageBox.append(placeholder());
  const body = document.createElement('div'); body.className = 'card-body';
  const badges = document.createElement('div'); badges.className = 'badge-row';
  termEntries(post, 'categories').filter(category => !isSeriesTaxonomyTerm(category, categories)).slice(0, 2).forEach(category => { const badge = document.createElement('span'); badge.className = 'badge'; badge.textContent = termLabel(getTermName(category)); badges.append(badge); });
  const title = document.createElement('h3'); title.className = 'card-title'; title.textContent = plainText(post.title) || 'タイトルなし';
  const excerpt = document.createElement('p'); excerpt.className = 'card-excerpt'; excerpt.textContent = plainText(post.excerpt || post.content || '').slice(0, 155);
  const meta = document.createElement('div'); meta.className = 'card-meta'; const date = document.createElement('time'); date.textContent = formatDate(post.date); const arrow = document.createElement('span'); arrow.className = 'card-arrow'; arrow.textContent = '↗'; meta.append(date, arrow);
  body.append(badges, title, excerpt, meta);
  const series = getSeriesNamesForPost(post, categories);
  if (series.length) { const note = document.createElement('div'); note.className = 'card-series'; note.textContent = `連載：${series.join('・')}`; body.append(note); }
  link.append(imageBox, body); card.append(link); return card;
}
function placeholder() { const placeholder = document.createElement('div'); placeholder.className = 'card-placeholder'; const mark = document.createElement('span'); mark.textContent = 'm.'; placeholder.append(mark); return placeholder; }
function drawPagination(found, currentPage) {
  const container = document.querySelector('#pagination'); container.replaceChildren();
  const total = Math.max(1, Math.ceil(found / SITE.postsPerPage)); if (total <= 1) return;
  const add = (label, page, disabled = false, current = false) => { const button = document.createElement('button'); button.type = 'button'; button.className = `page-button${current ? ' current' : ''}`; button.textContent = label; button.dataset.page = String(page); button.disabled = disabled; if (current) button.setAttribute('aria-current','page'); container.append(button); };
  add('←', currentPage - 1, currentPage <= 1);
  let start = Math.max(1, currentPage - 2), end = Math.min(total, start + 4); start = Math.max(1, end - 4);
  if (start > 1) { add('1', 1, false, currentPage === 1); if (start > 2) { const dots = document.createElement('span'); dots.className = 'pagination-label'; dots.textContent = '…'; container.append(dots); } }
  for (let page = start; page <= end; page++) add(String(page), page, false, currentPage === page);
  if (end < total) { if (end < total - 1) { const dots = document.createElement('span'); dots.className = 'pagination-label'; dots.textContent = '…'; container.append(dots); } add(String(total), total, false, currentPage === total); }
  add('→', currentPage + 1, currentPage >= total);
}
async function renderPosts() {
  grid.replaceChildren(); const loading = document.createElement('div'); loading.className = 'loading-card'; loading.innerHTML = '<span class="spinner"></span><span>記事を読み込んでいます</span>'; grid.append(loading); notice.hidden = true;
  try {
    const result = await getPosts({ page: state.page, number: SITE.postsPerPage, search: state.q, category: state.category, tag: state.tag });
    await categoriesPromise;
    grid.replaceChildren(); resultCount.textContent = result.found ? `${result.found.toLocaleString('ja-JP')} 件の記事` : '記事がありません';
    if (!result.posts.length) {
      const empty = document.createElement('div'); empty.className = 'empty-results'; empty.innerHTML = '<span class="empty-mark">…</span><h3>記事が見つかりませんでした</h3><p>検索語や絞り込み条件を変えてお試しください。</p>'; grid.append(empty);
    } else result.posts.forEach(post => grid.append(createCard(post)));
    drawPagination(result.found, state.page);
  } catch (error) {
    console.error(error); grid.replaceChildren(); resultCount.textContent = '取得できませんでした';
    notice.hidden = false; notice.textContent = 'WordPress.comから記事を取得できませんでした。少し時間をおいて再読み込みしてください。';
    const retry = document.createElement('button'); retry.className = 'outline-button'; retry.type = 'button'; retry.textContent = '再読み込み'; retry.addEventListener('click', renderPosts); notice.append(' ', retry);
  }
}
loadFilters(); renderPosts();
