# みかんの読みもの — 静的ブログフロントエンド

WordPress.com を記事CMSとして利用し、公開REST APIから記事・カテゴリー・タグを取得する、ビルド不要の静的ブログです。フロントエンドはCloudflare Pagesで配信し、GitHubの `main` ブランチへのpushで自動デプロイします。

## 構成

- `index.html` — 記事一覧、キーワード検索、カテゴリー／タグ絞り込み、ページ送り
- `article.html?id=<投稿ID>` — 記事本文、シリーズ目次、画像ライトボックス、外部埋め込み
- `series.html` — `series:連載名` タグが付いた記事のシリーズ別一覧
- `css/style.css` — レスポンシブ表示とライト／ダークテーマ
- `js/config.js` — WordPress.com のサイトID、API URL、ページ件数
- `js/api.js` — 公開API、sessionStorageキャッシュ、記事HTMLの安全化

## 日常の更新

記事本文・画像・カテゴリー・タグは WordPress.com のGutenbergから入稿してください。公開記事はフロントに自動で表示されます。コード変更やGit操作は通常不要です。

連載にまとめる場合は、記事に `series:連載名` というタグを付けます（例：`series:読書ノート`）。複数の `series:` タグを付ければ複数シリーズにも掲載できます。タグ名は前後の空白を避け、シリーズ名を統一してください。

アイキャッチ画像・本文画像はWordPressメディアライブラリへのアップロードを推奨します。公開APIの読み取りは認証不要です。APIから取得した記事一覧（各ページ）・分類マスタは、現在のタブ内だけで最大5分キャッシュします。全記事をブラウザに保存しません。

## Cloudflare Pages

このリポジトリはCloudflare PagesのGit連携で `main` ブランチから公開します。ビルド不要の静的サイトのため、ビルドコマンドは空欄、出力ディレクトリはリポジトリのルート（`/`）に設定します。Cloudflare PagesがGitHubへのpushを検知して自動デプロイします。公開URLは `https://mikanblog9.pages.dev/` です。

GitHub ActionsによるGitHub Pages公開は使用しません。Cloudflare Pagesのプロジェクト設定はCloudflareダッシュボードで管理します。

## WordPress.com API

- サイト: <https://mikanblog9.wordpress.com/>
- Site ID: `260146152`
- API: `https://public-api.wordpress.com/rest/v1.1/sites/260146152`
- 記事の読み取り: `posts?number=9&page=1`
- 記事検索: `posts?search=キーワード`
- 分類一覧: `categories?number=100` / `tags?number=100`

このプロジェクトは記事の公開・編集を行いません。APIで公開中の投稿だけを読み取ります。
