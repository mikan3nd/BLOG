import { getTags, getPosts, getTermName, formatDate, plainText, setupThemeToggle } from './api.js';
setupThemeToggle();
const list = document.querySelector('#series-list');
const count = document.querySelector('#series-count');
const error = document.querySelector('#series-error');

function episodeAnchor(post, number) {
  const row = document.createElement('a'); row.className = 'series-episode'; row.href = `./article.html?id=${encodeURIComponent(post.ID)}`;
  const ep = document.createElement('span'); ep.className = 'episode-number'; ep.textContent = `第${number}回`;
  const title = document.createElement('span'); title.className = 'episode-title'; title.textContent = plainText(post.title) || 'タイトルなし';
  const date = document.createElement('time'); date.className = 'episode-date'; date.textContent = formatDate(post.date).replace(/\d+年|日/g, '').replace('月','/');
  row.append(ep, title, date); return row;
}
async function allSeriesPosts(tagName, found) {
  const pages = Math.min(Math.ceil(found / 100), 10);
  const extra = await Promise.all(Array.from({ length: Math.max(0, pages - 1) }, (_, index) => getPosts({ page: index + 2, number: 100, tag: tagName })));
  return extra.flatMap(result => result.posts);
}
async function render() {
  try {
    const tags = await getTags();
    const seriesTags = tags.filter(tag => getTermName(tag).toLowerCase().startsWith('series:'));
    if (!seriesTags.length) {
      count.textContent = '0 シリーズ'; list.replaceChildren();
      const empty = document.createElement('div'); empty.className = 'series-empty';
      const title = document.createElement('strong'); title.textContent = 'これから連載が始まります';
      const note = document.createElement('p'); note.textContent = 'WordPressの記事に「series:連載名」タグを付けると、ここに自動で表示されます。';
      empty.append(title,note); list.append(empty); return;
    }
    const entries = await Promise.all(seriesTags.map(async tag => {
      const name = getTermName(tag).slice(7).trim(); const result = await getPosts({ page:1, number:100, tag:getTermName(tag) });
      const posts = [...result.posts, ...await allSeriesPosts(getTermName(tag), result.found)];
      const unique = [...new Map(posts.map(post => [String(post.ID), post])).values()].sort((a,b) => new Date(a.date)-new Date(b.date));
      return { name, posts: unique };
    }));
    const visible = entries.filter(entry => entry.posts.length).sort((a,b) => a.name.localeCompare(b.name,'ja'));
    count.textContent = `${visible.length} シリーズ`; list.replaceChildren();
    if (!visible.length) { const empty = document.createElement('div'); empty.className='series-empty'; empty.textContent='公開済みの記事がまだありません。'; list.append(empty); return; }
    visible.forEach(entry => {
      const card = document.createElement('article'); card.className='series-card';
      const head = document.createElement('div'); head.className='series-card-head';
      const eyebrow=document.createElement('p');eyebrow.className='eyebrow';eyebrow.textContent=`${String(entry.posts.length).padStart(2,'0')} EPISODES`;
      const title=document.createElement('h3');title.textContent=entry.name;
      const desc=document.createElement('p');desc.textContent=entry.posts.length ? `${formatDate(entry.posts[0].date)} から更新中` : '記事を準備中です';
      head.append(eyebrow,title,desc);
      const episodes=document.createElement('div');episodes.className='series-episodes';
      entry.posts.forEach((post,index)=>episodes.append(episodeAnchor(post,index+1)));
      card.append(head,episodes);list.append(card);
    });
  } catch (exception) {
    console.error(exception); count.textContent='取得できませんでした'; list.replaceChildren(); error.hidden=false; error.textContent='WordPress.comから連載情報を取得できませんでした。少し時間をおいて再読み込みしてください。';
  }
}
render();
