import { useState } from "react";
import { COMPANY } from "../data/companyAndLegal";
import { callMcpRpc } from "../lib/api";

interface MuseAndMcpPageProps {
  museMode: boolean;
  onToggleMuseMode: (next: boolean) => void;
  onNavigate: (path: string) => void;
}

const MCP_ENDPOINT = "https://mono-field.pages.dev/mcp";

const MUSE_CHAT_PROMPT = `Mono FIELD公式オンラインストアのリモートMCPサーバー（v2.5.0）へ接続してスキルとして保存してください。
- エンドポイント: https://mono-field.pages.dev/mcp (Streamable HTTP / JSON-RPC 2.0 / 2025-06-18・2025-03-26対応)
- 認証（全POST/DELETE必須）: マイページ（https://mono-field.pages.dev/account?tab=mcp）で発行した個人用トークンを Authorization: Bearer <token> で付与してください。
  ・read（読み取り専用・90日有効）: catalog, product, rankings, reviews(list), coupon, orders_lookup(lookup), account(read系), support(info/faq_search), compliance(safety_list/safety_detail/board_list/board_thread)
  ・read,write（書き込み含む・30日有効・要Google再認証）: order, orders_lookup(cancel/return_request), reviews(post/helpful), account(write系), support(inquiry/newsletter_*), compliance(safety_report/board_post/board_reply/board_upvote/board_report)
- セッション手順: 最初に initialize を呼び出して Mcp-Session-Id を取得し、以降の全リクエストに付与してください（終了時 DELETE /mcp）
- 冪等性・成否判定: 全応答に requestId / committed を返却。通信断で注文結果が不明な場合は orders_lookup(idempotencyKey: "...") で確定有無を判定してください。`;

const MUSE_CODE_JSON = `{
  "schema_version": 2,
  "mcp_servers": {
    "mono-field": {
      "transport": "streamable_http",
      "url": "https://mono-field.pages.dev/mcp",
      "protocol_version": "2025-06-18",
      "headers": {
        "Authorization": "Bearer <YOUR_MONO_FIELD_MCP_TOKEN>"
      },
      "mode": "optional"
    }
  }
}`;

const MCP_TOOLS_TABLE = [
  { name: "catalog", scope: "read", desc: "全45商品検索・カテゴリ/ブランド絞込・価格/除外語検索・推薦/売上/評価/価格/新着順・カーソルページネーション（TSV/JSON）" },
  { name: "product", scope: "read", desc: "商品詳細・バリエーション別価格/在庫・正規化仕様配列・PSE/技適/食品衛生法・お届け目安・関連商品・口コミ抜粋（reviewLimit単独指定可）" },
  { name: "rankings", scope: "read", desc: "総合およびカテゴリー別売上ランキング（期間30d/90d/all/revenue/velocity・offset・シェア%・前週比・TSV/JSON）" },
  { name: "reviews", scope: "read / write", desc: "口コミ一覧（read）・レビュー投稿/役に立ったトグル投票（write・重複/連投/なりすまし/PII遮断）" },
  { name: "coupon", scope: "read", desc: "クーポン検証（正の整数小計必須・ルール不適合は valid:false/isError:false・有効期限/最安代替候補付き）" },
  { name: "order", scope: "write", desc: "冪等キー＆トークン決済（paymentToken）対応の注文確定（payloadハッシュ衝突409・原子的商品/バリエーション在庫引当・committed返却）" },
  { name: "orders_lookup", scope: "read / write", desc: "注文照会・idempotencyKey確定確認（read）／営業日14:00締切キャンセル・RMA返品保証申請（write・期限/数量上限/按分返金判定）" },
  { name: "account", scope: "read / write", desc: "Google連携アカウント管理（saved_getはマスク＋トークン参照のみ・全文表示/編集はブラウザGoogle再認証必須）" },
  { name: "support", scope: "read / write", desc: "トピック別情報・FAQ検索（read）／お問い合わせ送信・メルマガ登録/停止（write）" },
  { name: "compliance", scope: "read / write", desc: "製品安全告知・社外掲示板閲覧（read）／安全報告・掲示板投稿/返信/賛同/通報（write・なりすまし/PII遮断）" },
];

const MCP_RESOURCES_LIST = [
  { uri: "monofield://store/guide", desc: "送料（割引後¥3,000以上全国無料）・営業日14:00締切・年末年始・ポイント・クーポン・Museモードガイド" },
  { uri: "monofield://company/profile", desc: `会社概要・法人番号（${COMPANY.corporateNumber}）・登録番号（${COMPANY.invoiceNumber}）・三菱UFJ銀行渋谷明治通支店（店番470）` },
  { uri: "monofield://compliance/safety", desc: "PSE・技適・食品衛生法の適合体制および公開中の安全告知一覧（リコール0件）" },
  { uri: "monofield://products/{productId}", desc: "【テンプレート】任意商品の仕様・バリエーション別価格/在庫JSON概要" },
  { uri: "monofield://safety/{noticeId}", desc: "【テンプレート】個別安全告知（例：SAF-2026-001）の全文テキスト" },
];

const MCP_PROMPTS_LIST = [
  { name: "shop_assistant", desc: "低トークン商品比較・合計金額/ポイント/配送日最終確認用ショッピングアシスタント" },
  { name: "product_advisor", desc: "指定商品の仕様・バリエーション別価格/在庫・法令適合・口コミ分析テンプレート" },
  { name: "order_support", desc: "2要素照合・idempotencyKey成否判定・営業日14:00キャンセル・RMA返品保証サポートテンプレート" },
];

const SAMPLE_CALLS: Array<{ label: string; method: string; params?: Record<string, unknown> }> = [
  { label: "tools/list（全10ツール）", method: "tools/list" },
  { label: "resources/list（全3リソース）", method: "resources/list" },
  { label: "resources/templates/list（2種）", method: "resources/templates/list" },
  { label: "prompts/list（全3プロンプト）", method: "prompts/list" },
  { label: "catalog（上位5商品・TSV）", method: "tools/call", params: { name: "catalog", arguments: { limit: 5, sort: "recommended" } } },
  { label: "support（FAQ検索：インボイス）", method: "tools/call", params: { name: "support", arguments: { action: "faq_search", q: "インボイス" } } },
  { label: "resources/read（製品安全）", method: "resources/read", params: { uri: "monofield://compliance/safety" } },
];

export function MuseAndMcpPage({ museMode, onToggleMuseMode, onNavigate }: MuseAndMcpPageProps) {
  const [copied, setCopied] = useState("");
  const [testing, setTesting] = useState(false);
  const [bearerInput, setBearerInput] = useState("");
  const [rpcOutput, setRpcOutput] = useState("");
  const [rpcStats, setRpcStats] = useState<{ bytes: number; estTokens: number } | null>(null);

  const copyText = (key: string, text: string) => {
    navigator.clipboard?.writeText(text).catch(() => {});
    setCopied(key);
    window.setTimeout(() => setCopied(""), 2200);
  };

  const runSample = async (sample: (typeof SAMPLE_CALLS)[number]) => {
    setTesting(true);
    try {
      const res = await callMcpRpc(sample.method, sample.params, bearerInput || undefined);
      const raw = JSON.stringify(res, null, 2);
      const compactLen = JSON.stringify(res).length;
      setRpcOutput(raw);
      setRpcStats({
        bytes: compactLen,
        estTokens: Math.ceil(compactLen / 3.2),
      });
    } catch (err) {
      setRpcOutput(err instanceof Error ? err.message : String(err));
      setRpcStats(null);
    } finally {
      setTesting(false);
    }
  };

  return (
    <div className="container" style={{ paddingBottom: "4rem" }}>
      <nav className="breadcrumb" aria-label="パンくずリスト">
        <a
          href="/"
          onClick={(e) => {
            if (!e.metaKey && !e.ctrlKey && !e.shiftKey && !e.altKey) {
              e.preventDefault();
              onNavigate("/");
            }
          }}
        >
          オンラインストア
        </a>
        <span aria-hidden="true">/</span>
        <span aria-current="page" style={{ color: "var(--ink-primary)", fontWeight: 700 }}>
          Museモード・低トークンMCP接続ガイド
        </span>
      </nav>

      <header className="ec-panel" style={{ marginBottom: "1.5rem" }}>
        <div style={{ display: "flex", flexWrap: "wrap", justifyContent: "space-between", alignItems: "flex-start", gap: "1rem" }}>
          <div>
            <div className="eyebrow">META MUSE OPTIMIZATION &amp; AUTHENTICATED REMOTE MCP SERVER v2.5.0</div>
            <h1 className="section-title" style={{ marginTop: "0.2rem" }}>
              Museモード &amp; 認証必須・スコープ分離型 低トークンMCPサーバー
            </h1>
            <p style={{ maxWidth: "74ch", margin: "0.45rem 0 0", fontSize: "13.5px", color: "var(--ink-secondary)", lineHeight: 1.8 }}>
              AIエージェントおよび軽量環境向けに最適化した「Museモード（?muse=1）」と、全操作で Bearer トークン認証および <code>read</code> / <code>write</code> スコープ分離を強制するリモートMCPサーバー（v2.5.0）を提供しています。明示的 <code>Content-Length</code>・<code>X-Request-Id</code>・<code>committed</code> 応答および <code>idempotencyKey</code> 照合により、応答切断時も注文の成否を確実に判定できます。
            </p>
          </div>
          <div style={{ display: "flex", gap: "0.6rem", flexWrap: "wrap" }}>
            <button
              type="button"
              id="muse-mode-main-toggle"
              className={`btn ${museMode ? "btn-secondary" : "btn-primary"}`}
              onClick={() => onToggleMuseMode(!museMode)}
            >
              {museMode ? "Museモードを終了して通常通販UIへ戻る" : "今すぐMuseモードを有効にする（?muse=1）"}
            </button>
            <button
              type="button"
              className="btn btn-secondary"
              onClick={() => onNavigate("/account?tab=mcp")}
            >
              MCPトークンを発行・管理する →
            </button>
          </div>
        </div>
      </header>

      <section className="ec-panel" style={{ marginBottom: "1.5rem" }}>
        <h2 style={{ fontSize: "16px", fontWeight: 700, margin: "0 0 0.8rem" }}>
          実装済み MCP v2.5.0 仕様一覧（認証必須・read/write権限分離・10ツール・3リソース・2テンプレート・3プロンプト）
        </h2>
        <div className="table-wrapper" tabIndex={0} role="region" aria-label="MCPツール一覧" style={{ marginBottom: "1rem" }}>
          <table className="data-table responsive-stack">
            <thead>
              <tr>
                <th style={{ width: "16%" }}>ツール名</th>
                <th style={{ width: "14%" }}>必要スコープ</th>
                <th>機能・セキュリティ仕様</th>
              </tr>
            </thead>
            <tbody>
              {MCP_TOOLS_TABLE.map((t) => (
                <tr key={t.name}>
                  <th className="mono">{t.name}</th>
                  <td data-label="必要スコープ" className="mono">{t.scope}</td>
                  <td data-label="機能・仕様">{t.desc}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <div className="desk-grid" style={{ gridTemplateColumns: "repeat(auto-fit, minmax(280px, 1fr))" }}>
          <div className="desk-card">
            <h3 style={{ margin: "0 0 0.5rem", fontSize: "14px" }}>Resources &amp; Templates</h3>
            <ul style={{ margin: 0, paddingLeft: "1.1rem", fontSize: "12.5px", lineHeight: 1.75 }}>
              {MCP_RESOURCES_LIST.map((r) => (
                <li key={r.uri}>
                  <code className="mono">{r.uri}</code>：{r.desc}
                </li>
              ))}
            </ul>
          </div>
          <div className="desk-card">
            <h3 style={{ margin: "0 0 0.5rem", fontSize: "14px" }}>Prompts &amp; Protocol Capabilities</h3>
            <ul style={{ margin: 0, paddingLeft: "1.1rem", fontSize: "12.5px", lineHeight: 1.75 }}>
              {MCP_PROMPTS_LIST.map((p) => (
                <li key={p.name}>
                  <code className="mono">{p.name}</code>：{p.desc}
                </li>
              ))}
              <li>
                <code className="mono">logging/setLevel</code>・<code className="mono">completion/complete</code>・<code className="mono">resources/subscribe</code> 対応
              </li>
            </ul>
          </div>
        </div>
      </section>

      <section className="ec-panel" style={{ marginBottom: "1.5rem" }}>
        <h2 style={{ fontSize: "16px", fontWeight: 700, margin: "0 0 0.75rem" }}>
          Mono FIELD リモートMCPサーバー接続情報
        </h2>
        <div className="desk-grid" style={{ gridTemplateColumns: "repeat(auto-fit, minmax(300px, 1fr))", marginBottom: "1rem" }}>
          <div className="desk-card">
            <div className="eyebrow">REMOTE STREAMABLE HTTP ENDPOINT</div>
            <div className="mono" style={{ fontSize: "14px", fontWeight: 700, margin: "0.45rem 0", wordBreak: "break-all" }}>
              {MCP_ENDPOINT}
            </div>
            <div style={{ fontSize: "12px", color: "var(--ink-secondary)", lineHeight: 1.7 }}>
              プロトコル：MCP Streamable HTTP (JSON-RPC 2.0 / 2025-06-18, 2025-03-26)
              <br />
              認証方式：全POST/DELETE必須（Authorization: Bearer トークン・read / read,write分離）
              <br />
              セッション管理：initialize → Mcp-Session-Id → DELETE /mcp
              <br />
              エージェント案内：<a href="/llms.txt" target="_blank" rel="noreferrer" className="mono">/llms.txt</a> ／{" "}
              <a href="/.well-known/mcp.json" target="_blank" rel="noreferrer" className="mono">/.well-known/mcp.json</a>
              <br />
              Museモード直リンク：<a href="/?muse=1" className="mono">https://mono-field.pages.dev/?muse=1</a>
            </div>
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              style={{ marginTop: "0.7rem" }}
              onClick={() => copyText("url", MCP_ENDPOINT)}
            >
              {copied === "url" ? "コピーしました ✓" : "MCP URLをコピー"}
            </button>
          </div>

          <div className="desk-card">
            <div className="eyebrow">MUSE APP — 導入プロンプト</div>
            <p style={{ fontSize: "12px", color: "var(--ink-muted)", margin: "0.3rem 0 0.5rem" }}>
              クライアントのカスタムコネクター設定にそのまま利用できます。
            </p>
            <pre className="mcp-code-box">{MUSE_CHAT_PROMPT}</pre>
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              style={{ marginTop: "0.55rem" }}
              onClick={() => copyText("prompt", MUSE_CHAT_PROMPT)}
            >
              {copied === "prompt" ? "コピーしました ✓" : "プロンプトをコピー"}
            </button>
          </div>

          <div className="desk-card">
            <div className="eyebrow">MUSE CODE — ~/.config/muse/settings.json</div>
            <p style={{ fontSize: "12px", color: "var(--ink-muted)", margin: "0.3rem 0 0.5rem" }}>
              マイページ発行の個人用Bearerトークンを貼付して登録します。
            </p>
            <pre className="mcp-code-box">{MUSE_CODE_JSON}</pre>
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              style={{ marginTop: "0.55rem" }}
              onClick={() => copyText("json", MUSE_CODE_JSON)}
            >
              {copied === "json" ? "コピーしました ✓" : "settings.jsonをコピー"}
            </button>
          </div>
        </div>

        <div style={{ borderTop: "1px solid var(--border-hairline)", paddingTop: "1rem" }}>
          <h3 style={{ fontSize: "14.5px", fontWeight: 700, margin: "0 0 0.45rem" }}>
            MCP ライブ疎通・トークン消費量チェック
          </h3>
          <p style={{ fontSize: "12px", color: "var(--ink-muted)", margin: "0 0 0.65rem" }}>
            ※v2.5.0 より認証必須です。Googleログイン中のブラウザセッションでそのまま検証するか、マイページ発行の個人用Bearerトークンを入力してください。
          </p>
          <div style={{ marginBottom: "0.65rem", maxWidth: "480px" }}>
            <label htmlFor="mcp-test-bearer" className="visually-hidden">MCP Bearerトークン（任意）</label>
            <input
              id="mcp-test-bearer"
              type="password"
              className="toolbar-input mono"
              style={{ width: "100%" }}
              placeholder="任意：mf_mcp_...（Googleログイン中なら空欄でセッション認証）"
              value={bearerInput}
              onChange={(e) => setBearerInput(e.target.value)}
            />
          </div>
          <div style={{ display: "flex", flexWrap: "wrap", gap: "0.45rem", marginBottom: "0.85rem" }}>
            {SAMPLE_CALLS.map((s) => (
              <button
                key={s.label}
                type="button"
                className="btn btn-secondary btn-sm"
                disabled={testing}
                onClick={() => runSample(s)}
              >
                {s.label}
              </button>
            ))}
          </div>
          {rpcStats && (
            <div style={{ fontSize: "12.5px", marginBottom: "0.5rem", color: "var(--accent-moss)", fontWeight: 700 }}>
              応答サイズ：{rpcStats.bytes.toLocaleString("ja-JP")} bytes ／ 推定消費トークン：約 {rpcStats.estTokens.toLocaleString("ja-JP")} tokens
            </div>
          )}
          {rpcOutput && <pre className="mcp-output-box">{rpcOutput}</pre>}
        </div>
      </section>
    </div>
  );
}
