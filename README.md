# Kazuya’s Diner

自分のお店を持つ感覚でレシピを管理し、今日の献立から買い物メモを作る個人用Webアプリです。

## Premium試験版

ZIPを展開し、`public/premium-test.html` をMacのSafariなどで開きます。最初から **Premium 解放済み** と表示されるので、**店舗を追加** を押して店名やジャンルを入力してください。店舗の追加だけなら、支払い・ログイン・Stripe・Supabaseの設定は不要です。

試験版では、毎月の2店舗の枠を使い切ると新規追加が止まります。最初からやり直すには **データ管理 → 初期データに戻す** を使います。試験用の店舗・レシピ・注文は、通常版とは別に保存されます。既存のレシピなども試験したいときは、通常版から書き出したバックアップを試験版に読み込み、コピーとして編集できます。

ファイルを直接開くと保存を許可しないブラウザでは、このフォルダで `python3 -m http.server 8000 --bind 127.0.0.1 --directory public` を実行し、`http://127.0.0.1:8000/premium-test.html` を開きます。

## Vercelで月額決済なしの試験版を開く

1. この版の `api/`、`server/`、`public/` と `vercel.json` を、VercelにつながっているGitHubリポジトリのルートに反映します。VercelのRoot Directoryはそのルートにしてください。
2. Macのターミナルで `openssl rand -hex 16` を実行します。表示された32文字のコードを、Vercelの **Settings → Environment Variables** で `DINER_TRIAL_ACCESS_CODE` として **Production** に登録します。コードはGitHubやURLに貼り付けず、手元に控えます。
3. 最新コミットを再デプロイし、アプリの「店舗を増やす」から **Premium試験版を開く** を押すか、URLの末尾に `/premium-test.html` を付けて開きます。試験用コードを入力すると店舗を追加できます。

ここまででStripe、Supabase、APIクレジットの購入なしで、店舗追加、レシピ、画像ファイルからの外観や背景の設定を試せます。試験データは通常版と別に、この配信先URLのブラウザ内に保存されます。別のURLやMacの試験版から引き継ぐときは、データ管理でJSONを書き出して読み込みます。コードの入力は24時間有効です。「試験版から退出」でもロックできます。

- [Vercelの環境変数と再デプロイ](https://vercel.com/docs/environment-variables/managing-environment-variables)

## 5ドルの前払いでAI画像生成を試す

店舗の作成・編集画面で、ジャンルと雰囲気を選びます。**AIで外観を生成** と **AIでメニュー背景を生成** はそれぞれ1枚生成します。**店舗を保存** を押すと、外観は街の一覧と店舗画面に、背景は店舗のメニュー表に反映されます。紙の質感や装飾は画像で表現し、料理名やカテゴリはアプリで描画します。既定画像に戻したり、画像ファイルを選んだりすることもできます。

### Macで試す

1. [OpenAI APIの請求設定](https://platform.openai.com/settings/organization/billing/overview)で初回クレジットを **5ドル** にし、**自動チャージをオフ** にしてから支払います。既に利用できるAPI残高があれば、その残高で試せます。
2. [OpenAI APIキー](https://platform.openai.com/api-keys)でDiner用のキーを作ります。Node.js 22以降が入ったMacで、展開した `kazuyas-diner-web` フォルダをターミナルで開きます。
3. 同じフォルダの `.env.local` に `OPENAI_API_KEY=発行したキー` と記入します。このファイルはGitHubや `public/` に置きません。
4. `node --env-file=.env.local preview-premium.mjs` を実行し、ブラウザで `http://127.0.0.1:8000/` を開きます。

APIクレジットはChatGPT Plusと別です。日本で2026年11月13日より後に購入したクレジットは180日で失効します。以前の試験版との間で店舗やレシピを移すときは、データ管理でJSONを書き出して読み込んでください。ファイルを直接開く場合も、手元の画像を読み込めます。

### Vercel版で有効にする

Vercelの試験版でもAI生成を使う場合は、SupabaseのSQL Editorで `database/storefront-images.sql` を実行し、Vercelの環境変数に `SUPABASE_URL`、`SUPABASE_SERVICE_ROLE_KEY`、`OPENAI_API_KEY` を登録して再デプロイします。Supabaseは生成回数の記録に使います。すでに設定済みの環境変数やSQLは引き続き使えます。必要に応じてサイト全体の月間生成回数を `DINER_IMAGE_MONTHLY_LIMIT` で設定できます。初期値は20回です。実際に生成した分だけOpenAI APIの利用料がかかります。

### 生成枠と保存

試験版とVercel版の各Premiumアカウントは、外観・メニュー背景を合わせて日本時間の暦月ごとに2回まで生成できます。生成ボタンを押すと、選んだジャンル・雰囲気をもとにサーバーが指示文を組み立て、GPT-Image-2.6 Flareに1枚の生成を依頼します。作り直しや、APIへの送信を開始した後のエラーも生成枠を1回使います。生成済みの画像の保存・表示、画像ファイルの読み込みではAPIを呼び出しません。画像はブラウザに保存され、JSONバックアップに含まれます。

- [OpenAI APIの前払いと自動チャージ](https://help.openai.com/en/articles/8264644-setting-up-and-managing-prepaid-api-billing)
- [OpenAIの画像生成モデルと料金](https://developers.openai.com/api/docs/models/gpt-image-2.6-flare)

## 起動する

ZIPを展開し、展開先の `kazuyas-diner-web` フォルダを開きます。Macのブラウザで試すには `public/index.html` を開きます。ブラウザがファイルを直接開いた場合の保存を制限しているときは、フォルダ内で以下を実行し、`http://localhost:8000` を開きます。Python 3 が必要です。

```sh
python3 -m http.server 8000 --directory public
```

## 基本機能

- **街・お店** — 外観写真を大きく並べた一覧からお店に入ります。町中華、ビストロ、カフェ、和食料理屋、大衆居酒屋、鉄板焼き、エスニック料理屋、大衆洋食堂の8業態があり、選んだジャンルに合わせてお品書きのデザインが変わります。
- **料理カテゴリ** — 店のメニューで前菜や麺類などを絞り込めます。レシピの編集画面で「メニューに載せるお店」を選び、その下のカテゴリを指定すると、同じ料理でもお店ごとに違う場所に載せられます。既存レシピは引き継がれ、分類がないものは「未分類」に並びます。
- **レシピ帳** — 料理とソースを別に登録し、必要な店のメニューに載せられます。「レシピを編集 → 料理の写真」で撮った写真を選び、レシピを保存すると、店のメニューやレシピ帳に表示されます。材料の分量は「1周」「2秒」「手のひら半分」など自由入力です。編集画面で取り消した材料は線を引いて残り、戻すか完全削除できます。
- **今日のオーダー** — 料理にソースを組み合わせ、複数の料理を献立に追加できます。レシピを編集せず、今回だけ省く材料も指定できます。
- **買い物メモ** — 献立から材料を集め、同じ材料名で単位が一致する数値を合算します。目分量や単位が異なる分量は別々に表示します。チェックとコピーが使えます。
- **データ管理** — レシピ・お店・献立・買い物のチェックをJSONに書き出して復元できます。旧デモ v0.2のJSONにも対応しています。

初回はサンプルの8店舗・12レシピと献立が入っています。初期の3店舗版から更新する場合は、登録済みのデータに5店舗と各店のサンプルレシピが追加されます。献立を空にするには「オーダー」で「オーダーをすべて外す」を選びます。

## GitHubからVercelで使う

既存のデプロイを更新するときは、ZIPの `public/`、`api/`、`database/` を同じGitHubリポジトリの直下に配置します。引き続き同じVercel URLを使うと、そのブラウザの保存データを引き継げます。

1. GitHubに空の **Private** リポジトリを作り、展開した `kazuyas-diner-web` フォルダの中身を追加します。`vercel.json` と `public/` がリポジトリ直下に並ぶようにします。ZIPそのものや個人のバックアップJSONはリポジトリに入れません。
2. Vercelで **Add New → Project** を開き、そのリポジトリを **Import** します。ルートはリポジトリ直下です。フレームワークは **Other** 相当で、基本機能を使うためのビルドや環境変数は不要です。同梱の `vercel.json` が `public/` を配信対象に指定します。
3. デプロイ先のHTTPS URLをSafariで開きます。GitHubに変更をpushすると、連携したVercelが次のデプロイを作成します。

- [GitHubの既存コード取り込み手順](https://docs.github.com/en/migrations/importing-source-code/using-the-command-line-to-import-source-code/adding-locally-hosted-code-to-github)
- [VercelのGitHub連携](https://vercel.com/docs/git/vercel-for-github)
- [Vercelの公開範囲とアクセス保護](https://vercel.com/docs/deployment-protection)

## Premiumの店舗追加をテストする

Premiumは480円/月で、新規店舗を日本時間の暦月ごとに2店舗まで追加できます。削除してもその月の枠は戻りません。標準店舗や登録済みの店舗はプランにかかわらず使えます。まず `test` で試すと実際の請求は発生しません。

1. **Supabase** のSQL Editorで `database/premium.sql` を実行します。メール認証を有効にし、**Confirm sign up** と **Magic link or OTP** の両方のメールテンプレートに `{{ .Token }}` を入れ、確認コードを送る設定にします。プロジェクト外のユーザーにもコードを送る場合はカスタムSMTPを設定してください。
2. **Stripeのテスト環境**で、JPY・480円・1か月ごとの継続価格を作り、価格ID `price_…` を控えます。同じ環境のCustomer Portalも有効にします。
3. **Vercel** の対象環境に下の変数を登録し、再デプロイします。秘密鍵はGitHubや `public/` に置きません。

| 変数 | 値 |
| --- | --- |
| `BILLING_MODE` | 最初は `test` |
| `BILLING_ORIGIN` | 対象のHTTPS URL。末尾のスラッシュ・パスなし |
| `STRIPE_SECRET_KEY` | Stripeテスト環境の秘密鍵 `sk_test_…` |
| `STRIPE_PREMIUM_PRICE_ID` | 同じ環境で作った月額480円の価格ID |
| `SUPABASE_URL` | SupabaseプロジェクトのHTTPS URL。末尾のスラッシュなし |
| `SUPABASE_ANON_KEY` | Supabaseのanonキー、またはPublishableキー |
| `SUPABASE_SERVICE_ROLE_KEY` | SupabaseのLegacy service_roleキー |

4. アプリの **店舗を増やす** を開き、メールの確認コードでログインします。Stripeのテスト決済で契約を作成し、アプリへ戻って **店舗を追加** を試します。1・2店舗目の保存と3店舗目の制限、Customer Portalからの解約も確認できます。

アプリのサーバーは、プランの表示と店舗の追加時にStripeの契約状態を確認します。実決済に切り替える場合は、Stripeの本番アカウント・本番の価格とCustomer Portalを準備し、対象環境の `BILLING_MODE` と鍵・価格IDを本番用に設定します。本番とテストの追加枠は独立しています。

- [Supabaseのメール確認コード](https://supabase.com/docs/guides/auth/auth-email-passwordless)
- [Stripeのテスト環境](https://docs.stripe.com/testing)
- [StripeのCustomer Portal設定](https://docs.stripe.com/customer-management/configure-portal)

## 保存先と公開範囲

レシピ・写真・オーダーはブラウザの `localStorage` に保存されます。登録した写真はブラウザで縮小・圧縮して保存し、JSONバックアップにも含まれます。SafariとChrome、MacとiPhone、Vercelの本番URLとプレビューURLなど、ブラウザやURLが変わると保存先も変わります。移動前に「データ管理」でJSONを書き出してください。

Premiumを使う場合は、メール認証・契約情報・初回作成時の店舗情報が認証・決済サービスやデータベースに保存されます。店舗詳細の編集やレシピの引き継ぎには従来通りJSONバックアップを使います。
