import { useState } from "react";
import { COMPANY } from "../data/companyAndLegal";
import { callMcpRpc } from "../lib/api";

interface MuseAndMcpPageProps {
  museMode: boolean;
  onToggleMuseMode: (next: boolean) => void;
  onNavigate: (path: string) => void;
}

const MCP_ENDPOINT = "https://mono-field.pages.dev/mcp";

const MUSE_CHAT_PROMPT = `Mono FIELD公式オンラインストアのリモートMCPサーバー（v2.4.0）へ接続してスキルとして保存してください。
- エンドポイント: https://mono-field.pages.dev/mcp (Streamable HTTP / JSON-RPC 2.0 / 2025-06-18・2025-03-26対応)
- セッション手順: 最初に initialize を呼び出して Mcp-Session-Id を取得し、以降の全リクエストに付与してください（終了時 DELETE /mcp）
- ツール（全10種・annotations/outputSchema/structuredContent対応）: catalog, product, rankings, reviews, coupon, order, orders_lookup, account, support, compliance
- リソース（全3種）＋テンプレート（全2種）: monofield://store/guide, monofield://company/profile, monofield://compliance/safety, monofield://products/{productId}, monofield://safety/{noticeId}
- プロンプト（全3種）: shop_assistant, product_advisor, order_support
- 追加機能: logging/setLevel, completion/complete, resources/subscribe
※orders_lookup（未認証時）は注文番号＋メール両方必須、account はマイページ（/account）発行の Authorization: Bearer <token> 必須です（X-User-Email単独不可）。`;

const MUSE_CODE_JSON = `{
  "schema_version": 2,
  "mcp_servers": {
    "mono-field": {
      "transport": "streamable_http",
      "url": "https://mono-field.pages.dev/mcp",
      "protocol_version": "2025-06-18",
      "mode": "optional"
    }
  }
}`;

const MCP_TOOLS_TABLE = [
  { name: "catalog", desc: "全45商品検索・カテゴリ/ブランド絞込・価格/除外語検索・推薦/売上/評価/価格/新着順・カーソルページネーション（TSV/JSON）" },
  { name: "product", desc: "商品詳細・バリエーション別価格/在庫・正規化仕様配列・PSE/技適/食品衛生法・お届け目安・関連商品・口コミ抜粋（reviewLimit単独指定可）" },
  { name: "rankings", desc: "総合およびカテゴリー別売上ランキング（期間30d/90d/all/revenue/velocity・offset・シェア%・前週比・TSV/JSON）" },
  { name: "reviews", desc: "口コミ一覧（星別・並び替え・購入確認/仕様/属性付きTSV）・レビュー投稿（URL/PII検知）・役に立ったトグル投票" },
  { name: "coupon", desc: "クーポン検証（正の整数小計必須・ルール不適合は valid:false/isError:false・有効期限/最安代替候補付き）" },
  { name: "order", desc: "冪等キー対応の注文確定（Luhn+AMEX15桁/Diners14桁検証・離島郵便番号送料・ポイント利用・オプトイン保存・1商品上限5個合算検証）" },
  { name: "orders_lookup", desc: "注文照会（注文番号またはRMA番号＋メール2要素照合／Bearer認証・構造化items配列）・出荷前キャンセル（営業日14:00締切）・RMA申請（requestType必須・軽量応答）" },
  { name: "account", desc: "Google連携アカウント管理（overview/wishlist/history/saved/preferences・Authorization: Bearer トークンまたはログインセッション必須）" },
  { name: "support", desc: "トピック別情報（company/tokushoho/shipping/returns/warranty/points/payment/hours/privacy/security/accessibility/faq）・FAQ検索（faq_search）・問い合わせ・メルマガ登録/停止" },
  { name: "compliance", desc: "製品安全告知一覧/詳細（safety_list/safety_detail）・安全報告（safety_report）・社外掲示板（board_*・ピン留め/公式/通報理由対応）" },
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
  { name: "order_support", desc: "2要素照合を前提とした配送追跡・営業日14:00キャンセル・RMA返品保証サポートテンプレート" },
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
      const res = await callMcpRpc(sample.method, sample.params);
      const raw = JSON.stringify(res, null, 2);
      const compactLen = JSON.stringify(res).length;
      setRpcOutput(raw);
      setRpcStats({
        bytes: compactLen,
        estTokens: Math.ceil(compactLen / 3.2),
      });
    } catch (err) {
      setRpcOutput(String(err));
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
            <div className="eyebrow">META MUSE OPTIMIZATION &amp; REMOTE MCP SERVER v2.4.0</div>
            <h1 className="section-title" style={{ marginTop: "0.2rem" }}>
              Museモード &amp; 全機能対応・低トークンMCPサーバー
            </h1>
            <p style={{ maxWidth: "74ch", margin: "0.45rem 0 0", fontSize: "13.5px", color: "var(--ink-secondary)", lineHeight: 1.8 }}>
              AIエージェントおよび軽量環境向けに最適化した「Museモード（?muse=1）」と、MCP Streamable HTTP（JSON-RPC 2.0 / 2025-06-18・2025-03-26準拠）リモートMCPサーバーを提供しています。全10ツール・3リソース・2テンプレート・3プロンプト・logging/completion仕様は実サーバーと完全一致しています。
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
          </div>
        </div>
      </header>

      <section className="ec-panel" style={{ marginBottom: "1.5rem" }}>
        <h2 style={{ fontSize: "16px", fontWeight: 700, margin: "0 0 0.8rem" }}>
          実装済み MCP v2.4.0 仕様一覧（10ツール・3リソース・2テンプレート・3プロンプト）
        </h2>
        <div className="table-wrapper" tabIndex={0} role="region" aria-label="MCPツール一覧" style={{ marginBottom: "1rem" }}>
          <table className="data-table responsive-stack">
            <thead>
              <tr>
                <th style={{ width: "22%" }}>ツール名</th>
                <th>機能・セキュリティ仕様</th>
              </tr>
            </thead>
            <tbody>
              {MCP_TOOLS_TABLE.map((t) => (
                <tr key={t.name}>
                  <th className="mono">{t.name}</th>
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
              ターミナル版 Muse Code や対応MCPクライアントへ直接登録できます。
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
          <h3 style={{ fontSize: "14.5px", fontWeight: 700, margin: "0 0 0.55rem" }}>
            MCP ライブ疎通・トークン消費量チェック
          </h3>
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
