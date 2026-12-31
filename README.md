# AtCoder で提出したコードのまとめ

[tatt61880](https://x.com/tatt61880) が AtCoder に提出して AC したコードをまとめています。公開ページでは、このうち Kuin のコードをコンテスト別に閲覧できます。

[AC 提出一覧を開く](https://tatt61880.github.io/atcoder/) ・ [tatt61880 - AtCoder](https://atcoder.jp/users/tatt61880)

## コードの探し方

- コンテスト名を選ぶと、そのコンテストのコードをまとめて読めます。[ABC285 の一覧](https://tatt61880.github.io/atcoder/?contest=abc285) には A と B が掲載されています。
- 問題記号を選ぶと、[ABC285 の B 問題](https://tatt61880.github.io/atcoder/?contest=abc285&task=abc285_b) のように 1 問だけ開けます。「問題名を表示」をオンにすると、一覧にも問題名が表示されます。

## ファイルの構成

| ファイル | 役割 |
| --- | --- |
| [index.html](index.html)、[src/main.js](src/main.js)、[css/](css/) | 一覧と詳細ページの表示。ページ切り替えは [lib/table-pager.js](lib/table-pager.js) が担当します。 |
| [submissions/](submissions/) | コンテストIDごとに、問題IDをファイル名とするコードと提出ページへのリンクを保存します。例は [abc285_b.kn](submissions/abc285/abc285_b.kn) と `abc285_b.url` です。 |
| [submissions/kuinSubmissions.json](submissions/kuinSubmissions.json) | 公開ページが読み込む Kuin の提出一覧です。更新時に `.kn` ファイルとコンテスト・問題情報から生成します。 |

[kuin-web](https://github.com/tatt61880/kuin-web/blob/main/src/ace-loader.js) から Ace Editor を読み込み、コードを色分けします。Ace を読み込めない場合はプレーンテキストで表示します。

## 提出データの更新

Windows で Python 3 を `python` コマンドから使えるようにし、[update_data.bat](update_data.bat) を実行します。

1. [download_submissions.py](download_submissions.py) が AtCoder Problems から提出履歴を取得します。初回は何日前から取得するかを入力します（既定は 10 日前）。次回以降は `tmp/submissions.json` の最新提出の 7 日前から再取得し、提出IDで統合します。
2. [update_resources_if_needed.py](update_resources_if_needed.py) がコンテストや問題の情報に不足があれば補助 JSON を更新します。
3. [update_submission_files.py](update_submission_files.py) がコンテストIDと問題IDの組ごとに最新の AC 提出と Kuin の最新 AC 提出を選び、新規・変更分のコードと `.url` を保存して一覧を再生成します。Kuin と別言語が混在する場合、`問題ID.url` は Kuin 用、`問題ID.拡張子.url` は別言語用です。言語と拡張子の対応は [extensions.csv](extensions.csv) にあります。

## ローカルでの確認と公開

リポジトリのルートで `python -m http.server 8000 --bind 127.0.0.1` を実行し、ブラウザで <http://127.0.0.1:8000/> を開きます。

公開版のヘッダーには、配信用のHTMLを生成した日付を日本時間で表示します。日付にマウスを合わせるかタップすると、時刻も確認できます。ローカル版は `LOCAL` と表示します。

画面側の検査と自動整形には Node.js を使います。`npm ci` の後に `npm run lint` と `npm test` を実行してください。`make` は提出データの更新も行います。
`npm run lint:check` はファイルを書き換えずに検査します。GitHub Pages には、整形チェックを含む検査に合格したコミットだけを公開します。

`main` にプッシュすると [GitHub Actions](.github/workflows/pages-hash.yml) が公開用ファイルを選び、GitHub Pages に公開します。

## 作者欄のロゴ

[X](https://about.x.com/ja/who-we-are/brand-toolkit)、[Bluesky](https://bsky.social/about/support/icons)、[GitHub](https://brand.github.com/foundations/logo) のロゴの権利は各社に帰属します。
