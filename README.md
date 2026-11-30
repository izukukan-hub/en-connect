# en-connect クーポンアプリ

宿泊客限定で、伊東エリアの提携店舗クーポンを利用できるWebアプリです。

## 仕組み

- 予約確定時に、宿スタッフが管理画面（`/admin`）から客ごとに一意のURL（`/c/[token]`）を発行する
- 客はそのURLを開くと、利用できる提携店舗の一覧とクーポン内容が表示される
- 店舗データは、HP制作でも使っているNotionの「en-connect スポット」データベースを流用する（「クーポン対象」にチェックが入った店舗のみアプリに表示）
- 来店時、店舗スタッフが客の画面上で「来店済みにする」を押すと、そのクーポンは使用済みになり以後使えなくなる

## セットアップ

```bash
npm install
cp .env.example .env
```

`.env` に以下を設定する。

| 変数 | 説明 |
| --- | --- |
| `DATABASE_URL` | Postgresの接続文字列（[Neon](https://neon.tech/)想定。VercelにNeon連携を追加すると自動発行される） |
| `ADMIN_PASSWORD` | 管理画面（`/admin`）のログインパスワード |
| `ADMIN_SESSION_SECRET` | セッション署名用のランダムな文字列（`openssl rand -hex 32` などで生成） |
| `NOTION_TOKEN` | Notion Integrationのトークン（[notion.so/my-integrations](https://www.notion.so/my-integrations)で発行） |
| `NOTION_STORES_DATABASE_ID` | 店舗一覧を管理するNotionデータベースのID |
| `NOTION_STORES_ACTIVE_PROPERTY` | 店舗をアプリに掲載するかのチェックボックスのプロパティ名（省略時 `クーポン対象`） |

DBを初期化する（有効なPostgres接続文字列が`DATABASE_URL`に必要）。

```bash
npx prisma migrate dev
```

開発サーバーを起動する。

```bash
npm run dev
```

## Notion連携

HP制作で使っている「en-connect スポット」データベース（既存の店舗一覧）をそのまま流用している。アプリ用に以下の2プロパティを追加済み。

| プロパティ名 | 型 | 用途 |
| --- | --- | --- |
| クーポン対象 | チェックボックス | チェックが入っている店舗だけがクーポンアプリに表示される |
| クーポン内容 | テキスト | クーポンの内容（例: 「ソフトドリンク1杯無料」） |

店舗名は「名前」、説明は「概要」、住所は「住所」プロパティを使用。画像はNotionページのカバー画像を使う（Filesプロパティは不要）。

新しい店舗をアプリに載せたい場合は、Notion側でその店舗の「クーポン対象」にチェックを入れ、「クーポン内容」を記入するだけでよい（コード変更不要、キャッシュは60秒）。

データベースを使うには、作成したIntegrationをそのデータベース（またはその親ページ）の「コネクト」から接続しておく必要がある。

## 管理画面（客URLの発行）

`/admin` にアクセスし、`ADMIN_PASSWORD` でログインする。客の名前・チェックイン/アウト日（任意）を入力して「URLを発行」を押すと、一覧に専用URLが表示される。これをコピーして予約確定メールなどで客に送る。

## 客用ページ（クーポン一覧）

`/c/[token]` は各客専用のページ。利用可能な店舗とクーポン内容が並び、各店舗に「来店済みにする（店舗スタッフ操作）」ボタンがある。**このボタンは客が来店した店舗のスタッフが押す想定**（客のスマホ画面を見せてもらい、その場でスタッフが押す）。押すと確認ダイアログが出て、OKを押すとそのクーポンは使用済みになり再利用できなくなる。

## デプロイ

Vercelを想定。DBはVercel Marketplace経由の[Neon](https://vercel.com/marketplace/neon)（Postgres）を使う。

1. VercelプロジェクトにGitHubリポジトリをImport
2. Environment Variablesに `ADMIN_PASSWORD` `ADMIN_SESSION_SECRET` を設定（Notion関連は後回しでも可、未設定だと店舗一覧の取得だけエラー表示になる）
3. デプロイ後、プロジェクトの「Storage」タブから「Neon」を追加（無料プランでOK）→ `DATABASE_URL` が自動で環境変数に追加される
4. ローカルから `vercel env pull` などでその接続文字列を取得し、`npx prisma migrate deploy` を実行してテーブルを作成する
5. 再デプロイして完了

## 未返信メールアラート（Google Apps Script）

`info@ennokama.com` 宛のメール（`res.enkama@gmail.com` に転送されているもの）に、24時間以上返信していないスレッドがあれば、毎朝9時に、`res.enkama@gmail.com` のGmailから `info@ennokama.com` 宛にまとめて通知メールを送る（転送設定により `res.enkama@gmail.com` の受信箱にも届く）。クーポンアプリ本体とは独立しており、コードは `gas/unreplied-alert/` にある。

### 設定手順

1. `res.enkama@gmail.com` でログインした状態で [script.google.com](https://script.google.com/) から新規プロジェクトを作成
2. `gas/unreplied-alert/Code.gs` の内容を貼り付け、「プロジェクトの設定」で「appsscript.json をエディタで表示」をオンにして、`appsscript.json` も同じ内容に置き換える
3. 関数 `setup` を選んで1回実行し、権限（Gmailの閲覧・送信）を承認する → 毎朝9時のトリガーが作成される
4. 動作確認として関数 `checkUnreplied` を手動実行する（該当スレッドがあれば通知メールが届く）

### 仕様・調整

- 「スレッドの最後のメッセージが相手からで、24時間以上経過」したものを未返信とみなす。自分側のアドレス（`@ennokama.com` の全アドレス / `res.enkama@gmail.com` / Gmailのエイリアス）から返信すれば解消される。別のメールソフトから返信する場合は、送信時に `info@ennokama.com` をBccに入れておくこと（そのコピーが転送されて `res.enkama` のGmailに届き、返信済みと判定される）
- 返信済みと判定されたスレッドは、毎朝の処理で Gmail 上も既読になる（`res.enkama` 側の受信箱が対象）
- 返信不要のスレッドには Gmail で `返信不要` ラベルを付けると通知対象から外れる
- プロモーション/ソーシャル/フォーラムタブのメール、noreply系からのメールは除外
- 判定時間・通知時刻・対象期間（直近14日）などは `Code.gs` 冒頭の `CONFIG` で変更できる
- Gmailの転送では宛先ヘッダーが `info@ennokama.com` のまま残る前提で `to:` 検索している。届かない場合は `CONFIG.WATCH_ADDRESS` 周りの検索条件（`checkUnreplied` 内の `query`）を調整する
