import {
  getCategories,
  getSeriesCategoryEntries,
  getTags,
  getTermName,
  getPosts,
  formatDate,
  plainText,
  setupThemeToggle
} from './api.js';

setupThemeToggle();
const list = document.querySelector('#series-list');
const count = document.querySelector('#series-count');
const error = document.querySelector('#series-error');

function episodeAnchor(post, number) {
  const row = document.createElement('a');
  row.className = 'series-episode';
  row.href = `./article.html?id=${encodeURIComponent(post.ID)}`;

  const ep = document.createElement('span');
  ep.className = 'episode-number';
  ep.textContent = `第${number}回`;

  const title = document.createElement('span');
  title.className = 'episode-title';
  title.textContent = plainText(post.title) || 'タイトルなし';

  const date = document.createElement('time');
  date.className = 'episode-date';
  date.textContent = formatDate(post.date).replace(/\d+年|日/g, '').replace('月', '/');

  row.append(ep, title, date);
  return row;
}

async function postsForFilter(filter) {
  const first = await getPosts({ page: 1, number: 100, ...filter });
  const pages = Math.min(Math.ceil(first.found / 100), 10);
  const extra = await Promise.all(Array.from(
    { length: Math.max(0, pages - 1) },
    (_, index) => getPosts({ page: index + 2, number: 100, ...filter })
  ));
  return [...first.posts, ...extra.flatMap(result => result.posts)];
}

async function render() {
  try {
    const [categories, tags] = await Promise.all([getCategories(), getTags()]);
    const definitions = new Map();
    const register = (name, filter) => {
      const normalized = name.trim();
      if (!normalized) return;
      if (!definitions.has(normalized)) definitions.set(normalized, []);
      definitions.get(normalized).push(filter);
    };

    tags.filter(tag => getTermName(tag).toLowerCase().startsWith('series:'))
      .forEach(tag => register(getTermName(tag).slice(7), { tag: getTermName(tag) }));
    getSeriesCategoryEntries(categories)
      .forEach(entry => register(entry.name, { category: getTermName(entry.term) }));

    if (!definitions.size) {
      count.textContent = '0 シリーズ';
      list.replaceChildren();
      const empty = document.createElement('div');
      empty.className = 'series-empty';
      const title = document.createElement('strong');
      title.textContent = 'これから連載が始まります';
      const note = document.createElement('p');
      note.textContent = 'WordPressで親カテゴリー「連載」を作り、その下に作品ごとの子カテゴリーを作成してください。各記事で子カテゴリーにチェックすると自動で連載になります。';
      empty.append(title, note);
      list.append(empty);
      return;
    }

    const entries = await Promise.all([...definitions].map(async ([name, filters]) => {
      const resultSets = await Promise.all(filters.map(postsForFilter));
      const posts = [...new Map(resultSets.flat().map(post => [String(post.ID), post])).values()]
        .sort((a, b) => new Date(a.date) - new Date(b.date));
      return { name, posts };
    }));

    const visible = entries.filter(entry => entry.posts.length).sort((a, b) => a.name.localeCompare(b.name, 'ja'));
    count.textContent = `${visible.length} シリーズ`;
    list.replaceChildren();

    if (!visible.length) {
      const empty = document.createElement('div');
      empty.className = 'series-empty';
      empty.textContent = '公開済みの記事がまだありません。連載用の子カテゴリーが各記事に設定されているか確認してください。';
      list.append(empty);
      return;
    }

    visible.forEach(entry => {
      const card = document.createElement('article');
      card.className = 'series-card';
      const head = document.createElement('div');
      head.className = 'series-card-head';

      const eyebrow = document.createElement('p');
      eyebrow.className = 'eyebrow';
      eyebrow.textContent = `${String(entry.posts.length).padStart(2, '0')} EPISODES`;
      const title = document.createElement('h3');
      title.textContent = entry.name;
      const desc = document.createElement('p');
      desc.textContent = `${formatDate(entry.posts[0].date)} から更新中`;
      head.append(eyebrow, title, desc);

      const episodes = document.createElement('div');
      episodes.className = 'series-episodes';
      entry.posts.forEach((post, index) => episodes.append(episodeAnchor(post, index + 1)));
      card.append(head, episodes);
      list.append(card);
    });
  } catch (exception) {
    console.error(exception);
    count.textContent = '取得できませんでした';
    list.replaceChildren();
    error.hidden = false;
    error.textContent = 'WordPress.comから連載情報を取得できませんでした。少し時間をおいて再読み込みしてください。';
  }
}

render();
