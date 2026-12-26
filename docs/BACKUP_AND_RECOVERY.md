# Mono FIELD — データベースバックアップ・復旧手順書（Cloudflare D1 / DR Runbook）

最終改定日: 2026年12月26日  
責任部門: 株式会社Mono FIELD ECシステム・デザイン部 / 取締役COO（佐伯 健一）  
対象データベース: Cloudflare D1 `mono-field-db`（Database ID: `5cfc2039-4b6d-4932-bce0-b0486806c4da`）

---

## 1. 目標復旧水準（RPO / RTO）

| 指標 | 目標値 | 実現手段 |
| --- | --- | --- |
| **RPO（目標復旧時点）** | **5分以内** | Cloudflare D1 Time Travel（30日間ポイントインタイム連続ブックマーク） |
| **RTO（目標復旧時間）** | **1時間以内** | D1 Time Travel 復元 + 論理ダンプ検証 + Cloudflare Pages ロールバック |
| **論理バックアップ保持** | 90日間 | `scripts/d1-backup-restore.mjs` / `wrangler d1 export` による日次暗号化アーカイブ |
| **復旧訓練（DR Drill）** | 月次および重大スキーマ変更時 | 自動整合性検証スクリプト（全テーブル件数・SHA-256チェックサム完全一致確認） |

---

## 2. バックアップ方式（二層保護）

### 2.1 Cloudflare D1 Time Travel（自動・連続保護）
Cloudflare D1 は過去 30 日間のすべての書き込みトランザクションに対してポイントインタイム復旧（Time Travel）ブックマークを自動維持します。

現在のブックマーク確認コマンド:
```bash
npx wrangler d1 time-travel info mono-field-db
```

### 2.2 論理バックアップ（オフサイト保管・改ざん検証）
障害や誤削除に備え、リモート D1 またはローカル SQLite スナップショットから整合性チェックサム付き論理バックアップを作成します。

1. **Cloudflare D1 論理エクスポート（本番）**:
   ```bash
   mkdir -p backups
   npx wrangler d1 export mono-field-db --remote --output "backups/mono-field-$(date -u +%Y%m%dT%H%M%SZ).sql"
   ```
2. **管理者 API スナップショット整合性チェック（`super_admin` 専用）**:
   - 運営管理コンソール（`/admin`）→「7. 監査ログ・DR・テスト分離」→「D1スナップショット整合性を検証」
   - エンドポイント: `GET /api/admin/backup/snapshot`
   - 返却値: 全主要テーブルの件数一覧と、確定状態に基づく SHA-256 ダイジェスト値。
3. **検証付きバックアップ・リストア訓練スクリプト**:
   ```bash
   node scripts/d1-backup-restore.mjs backup --db <sqlite_path> --out backups/snapshot.sql
   node scripts/d1-backup-restore.mjs verify-restore --db <sqlite_path>
   ```

---

## 3. 障害発生時の復旧手順（Restore Runbook）

### 3.1 誤操作・論理データ破損からのポイントインタイム復旧（推奨・最短）
1. **書き込み遮断（必要に応じてメンテナンスモードまたは問題デプロイのロールバック）**
   - Cloudflare Pages の前バージョンデプロイへ即時ロールバック。
2. **復元対象時刻の確認（JST / UTC 変換に注意）**
   ```bash
   npx wrangler d1 time-travel info mono-field-db --timestamp="2026-12-26T00:00:00Z"
   ```
3. **Time Travel 復元の実行**
   ```bash
   npx wrangler d1 time-travel restore mono-field-db --timestamp="2026-12-26T00:00:00Z"
   ```
   ※復元操作自体も新しいブックマークを作成するため、必要であれば復元直前の状態へ戻すことも可能です。

### 3.2 論理 SQL ダンプからの新規 D1 再構築（完全喪失時）
1. 暗号化アーカイブを復号し、チェックサム（`.sha256`）を照合する。
2. 新規または初期化済みの D1 データベースへ SQL を流し込む:
   ```bash
   npx wrangler d1 execute mono-field-db --remote --file backups/mono-field-YYYYMMDDTHHMMSSZ.sql
   ```
3. `wrangler.toml` / Pages バインディングが復元先 DB を参照していることを確認する。

---

## 4. 復旧後の整合性確認チェックリスト

復旧完了後、サービス再開前に必ず以下を確認し、記録を `audit_logs` およびインシデント記録へ残します。

- [ ] `products` が全 45 件存在し、価格・在庫・`variants_json`・JAN-13・PSE 表記に欠損がないこと
- [ ] `orders` / `order_items` / `payment_transactions` / `inventory_movements` の外部キー・残高整合性が一致すること
- [ ] `user_saved_checkout` に生カード番号（`card_number`）および CVV（`card_csc`）が残存していないこと
- [ ] `GET /api/admin/backup/snapshot` のテーブル件数・SHA-256 が復元前スナップショットと一致すること
- [ ] `GET /api/products`・`GET /api/rankings`・`POST /mcp`（認証検証）が正常応答すること
- [ ] すべての管理セッションおよび影響範囲のユーザーセッションを必要に応じ再発行したこと

---

## 5. 復旧検証済み記録（Verified Restore Drill Log）

本リポジトリ同梱の [`scripts/d1-backup-restore.mjs`](../scripts/d1-backup-restore.mjs) により、実際の D1 SQLite データベースから論理 SQL ダンプを作成し、新規クリーンデータベースへ復元したうえで全テーブルの行数・全レコードの決定論的 SHA-256 ダイジェスト完全一致を検証済みです。
