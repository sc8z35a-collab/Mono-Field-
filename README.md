# Mono FIELD — 公式オンラインストア（Cloudflare Workers + D1）

株式会社Mono FIELD（東京・目黒区青葉台）の公式オンラインストア実装です。
Cloudflare Workers + Workers Static Assets + Cloudflare D1（無料プラン構成）でフルスタック動作します。

## 主な構成・機能

- **フロントエンド**：React 19 + TypeScript + Vite（Pure Vanilla CSS / モダンWeb標準準拠）
- **バックエンド / DB**：Cloudflare Workers + Cloudflare D1 (`mono-field-db` / APACリージョン)
- **カタログ（全5製品）**：MF-01〜MF-05（残り在庫100未満表示、1〜5個購入制限、設計仕様・同梱物・詳細エンジニアリング説明）
- **購入者レビュー（全175件）**：発売開始日以降のリアルな評価（1★〜5★分布、投稿年月日表示、全件一括表示・星別絞り込み・並び替え・参考になった投票・新規投稿）
- **4種決済＆チェックアウト**：クレジットカード（入力ボタン展開・有効期限・3桁セキュリティコード）・PayPay・銀行振込（三菱UFJ銀行 渋谷明治通支店）・コンビニ支払い（手数料¥220）
- **送料・クーポン・ポイント**：税込3,000円以上送料無料／50円につき1ポイント付与／初回限定150円OFF（`FIRST150`・1回限り自動選択可）／税込6,000円以上対象1,000円OFF（`MF1000`）／メルマガ登録3%OFF（`MEMBER3`）
- **Googleアカウント連携**：OAuth 2.0（PKCE）による実Googleアカウントログイン・ログアウト（ログイン不要のゲスト購入にも対応。ログイン時は閲覧履歴・購入履歴・欲しいものリスト♥・ポイント残高をD1へ自動連携）
- **法務・運営開示**：会社概要・青葉台ショールーム・ヘルプセンター＆お客様サポート・特定商取引法に基づく表記・利用規約・プライバシーポリシー・返品＆2年保証ポリシー・配送ガイド・適格請求書（インボイス）印刷対応

## ローカル開発

```bash
npm install
npm run db:migrate:local
npm run dev
```

## Googleログイン（OAuth 2.0）設定

Cloudflare Workers のシークレットに Google Cloud OAuth 2.0 クライアント情報を設定すると、実際のGoogleアカウントでのログインが有効になります。

1. Google Cloud Console の「APIとサービス > 認証情報」で **OAuth 2.0 クライアント ID（ウェブアプリケーション）** を作成
2. **承認済みのリダイレクト URI** に以下を登録：
   - 本番：`https://mono-field.sc8z-35a.workers.dev/api/auth/google/callback`
   - ローカル：`http://localhost:5173/api/auth/google/callback`
3. Cloudflare Workers シークレットに設定：
   ```bash
   npx wrangler secret put GOOGLE_CLIENT_ID
   npx wrangler secret put GOOGLE_CLIENT_SECRET
   ```
   （ローカル開発時は `.dev.vars` に `GOOGLE_CLIENT_ID=...` / `GOOGLE_CLIENT_SECRET=...` を記載）

## デプロイ

`main` ブランチへのプッシュで Cloudflare Workers Builds が `npm run build && npx wrangler deploy` を自動実行します。
手動デプロイの場合：

```bash
npm run db:migrate:remote
npm run deploy
```