# en-connect クーポンアプリ

宿泊客限定で、伊東エリアの提携店舗クーポンを利用できるWebアプリです。

## 仕組み

- 客ごとに一意のURL（`/c/[token]`）を発行する。発行方法は2通り
  - Booking.com予約の場合: チェックイン前メール（`/api/cron/checkin-mails`、現在はチェックイン3日前）の送信時に自動発行され、メール本文にURLが載る（`COUPON_MAIL_ENABLED="true"` の間だけ。クーポン内容の準備ができるまでは未設定 or `"false"` にしておき、URLを載せない）
  - それ以外（直接予約など）: 宿スタッフが管理画面（`/admin`）から手動で発行する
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
| `COUPON_BASE_URL` | クーポンアプリの公開URL。チェックイン前メールに載せるリンクの生成に使う（独自ドメイン`coupon.en-connect.jp`が使えるようになったら書き換える） |
| `COUPON_MAIL_ENABLED` | チェックイン前メールにクーポンURLを載せるか（`"true"`でON）。クーポン内容の準備ができて taku さんがOKするまでは未設定 or `"false"` のままにする |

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

Booking.com予約（`Reservation`）は、チェックイン前メール送信時に自動でURLが発行されるため、ここで手動発行する必要はない。`/admin`の一覧には両方の客（手動発行・自動発行）が表示される。

## 客用ページ（クーポン一覧）

`/c/[token]` は各客専用のページ。利用可能な店舗とクーポン内容が並び、各店舗に「来店済みにする（店舗スタッフ操作）」ボタンがある。**このボタンは客が来店した店舗のスタッフが押す想定**（客のスマホ画面を見せてもらい、その場でスタッフが押す）。押すと確認ダイアログが出て、OKを押すとそのクーポンは使用済みになり再利用できなくなる。

## デプロイ

Vercelを想定。DBはVercel Marketplace経由の[Neon](https://vercel.com/marketplace/neon)（Postgres）を使う。

1. VercelプロジェクトにGitHubリポジトリをImport
2. Environment Variablesに `ADMIN_PASSWORD` `ADMIN_SESSION_SECRET` を設定（Notion関連は後回しでも可、未設定だと店舗一覧の取得だけエラー表示になる）
3. デプロイ後、プロジェクトの「Storage」タブから「Neon」を追加（無料プランでOK）→ `DATABASE_URL` が自動で環境変数に追加される
4. ローカルから `vercel env pull` などでその接続文字列を取得し、`npx prisma migrate deploy` を実行してテーブルを作成する
5. 再デプロイして完了
