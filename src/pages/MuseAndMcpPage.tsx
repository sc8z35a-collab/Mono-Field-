import { useState } from "react";
import { callMcpRpc } from "../lib/api";

interface MuseAndMcpPageProps {
  museMode: boolean;
  onToggleMuseMode: (next: boolean) => void;
  onNavigate: (path: string) => void;
}

const MCP_ENDPOINT = "https://mono-field.pages.dev/mcp";

const MUSE_CHAT_PROMPT = `Mono FIELD公式オンラインストアのカスタムコネクターを作成してスキルとして保存してください。
- リモートMCPサーバーURL: https://mono-field.pages.dev/mcp
- トランスポート: Streamable HTTP (JSON-RPC 2.0)
- 認証: 公開操作は不要（認証なし）
公式MCP SDKで接続し、tools/list・catalog・rankings・compliance を疎通確認してから、今後の会話でも低トークンで利用できるよう再利用可能なスキルとして保存してください。`;

const MUSE_CODE_JSON = `{
  "schema_version": 1,
  "mcp_servers": {
    "mono-field": {
      "transport": "streamable_http",
      "url": "https://mono-field.pages.dev/mcp",
      "mode": "optional"
    }
  }
}`;

const SAMPLE_CALLS: Array<{ label: string; method: string; params?: Record<string, unknown> }> = [
  { label: "tools/list（全10ツール定義・軽量確認）", method: "tools/list" },
  { label: "catalog（上位5商品・TSV低トークン）", method: "tools/call", params: { name: "catalog", arguments: { limit: 5, sort: "ranking" } } },
  { label: "rankings（総合売上TOP5）", method: "tools/call", params: { name: "rankings", arguments: { limit: 5 } } },
  { label: "compliance（製品安全・リコール照会）", method: "tools/call", params: { name: "compliance", arguments: { action: "safety_list" } } },
  { label: "compliance（社外掲示板スレッド一覧）", method: "tools/call", params: { name: "compliance", arguments: { action: "board_list", limit: 5 } } },
  { label: "resources/read（ストア規約ダイジェスト）", method: "resources/read", params: { uri: "monofield://store/guide" } },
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
        <button type="button" onClick={() => onNavigate("/")}>オンラインストア</button>
        <span aria-hidden="true">/</span>
        <span aria-current="page" style={{ color: "var(--ink-primary)", fontWeight: 700 }}>
          Museモード・低トークンMCP接続ガイド
        </span>
      </nav>

      <header className="ec-panel" style={{ marginBottom: "1.5rem" }}>
        <div style={{ display: "flex", flexWrap: "wrap", justifyContent: "space-between", alignItems: "flex-start", gap: "1rem" }}>
          <div>
            <div className="eyebrow">META MUSE OPTIMIZATION &amp; REMOTE MCP SERVER</div>
            <h1 className="section-title" style={{ marginTop: "0.2rem" }}>
              Museモード &amp; 全機能対応・低トークンMCPサーバー
            </h1>
            <p style={{ maxWidth: "74ch", margin: "0.45rem 0 0", fontSize: "13.5px", color: "var(--ink-secondary)", lineHeight: 1.8 }}>
              Meta社のパーソナルAIエージェント「Muse」（Muse Secure VM / Sentinel / ブラウザサブエージェント / Muse Code）の動作環境および各種制約（2026年12月時点）に完全最適化した、超軽量ブラウザ操作UI「Museモード」と、全ストア機能を最小トークンで直接操作できるリモートMCPサーバーを提供しています。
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

      {/* Meta Muse Constraints Matrix -> How Mono FIELD Solves Each */}
      <section className="ec-panel" style={{ marginBottom: "1.5rem" }}>
        <h2 style={{ fontSize: "16px", fontWeight: 700, margin: "0 0 0.8rem" }}>
          Meta Muse（2026年12月時点）の動作環境・制約に対する最適化設計
        </h2>
        <div className="table-wrapper" tabIndex={0} role="region" aria-label="Meta Muse制約と最適化対応表">
          <table className="data-table responsive-stack">
            <thead>
              <tr>
                <th style={{ width: "26%" }}>Muse 環境・制約要因</th>
                <th style={{ width: "36%" }}>確認された仕様・ボトルネック</th>
                <th>Mono FIELD 側の最適化実装</th>
              </tr>
            </thead>
            <tbody>
              <tr>
                <th>ブラウザサブエージェント制約</th>
                <td data-label="仕様・ボトルネック">生DOMではなく<strong>アクセシビリティツリーのみ</strong>を参照し、ページ内での任意JavaScript実行が不可。深いネストやモーダル遷移でトークン肥大・DOMデタッチが発生。</td>
                <td data-label="最適化実装"><strong>Museモード</strong>ではネイティブHTML要素（table/form/button/label）のみのフラット構造・10件ページ分割・<strong>1画面完結フラット決済フォーム</strong>を提供し、A11yノード数を約90%削減。</td>
              </tr>
              <tr>
                <th>週次Museトークン枠・視覚コスト</th>
                <td data-label="仕様・ボトルネック">無料枠制限／Power 5億トークン・週。スクリーンショット＋大量商品カードの巡回はAPI呼び出し比で10〜30倍のトークンを消費。</td>
                <td data-label="最適化実装">Museモードは<strong>デフォルト画像非表示・Webフォント無効・アニメーションゼロ</strong>。さらにMCPサーバーは<strong>TSV圧縮出力</strong>（既定limit=10）で従来REST/HTML比80%以上のトークンを削減。</td>
              </tr>
              <tr>
                <th>Sentinel 通信監査・2MiB/時制限</th>
                <td data-label="仕様・ボトルネック">2vCPU/8GBクラウドVM上の<code>hatch-sentinel</code>が全通信を監視。同一ドメイン2MiB/時超過・Base64・高エントロピー文字列で追加審査／承認プロンプトが発生。</td>
                <td data-label="最適化実装">全応答を数KB以下のプレーンテキスト／軽量JSONに抑制。Base64やトラッキング文字列を排除し、GET読取系（<code>/llms.txt</code>・<code>/.well-known/mcp.json</code>）と明確なエラーメッセージを整備。</td>
              </tr>
              <tr>
                <th>クラウドVM実行（localhost不可）</th>
                <td data-label="仕様・ボトルネック">Web/スマホ/Mac/Windows（2026年12月公開）いずれのアプリからでも本体はMetaクラウドVMで動作するためローカルMCPには接続不可。</td>
                <td data-label="最適化実装">公開HTTPS（<code>https://mono-field.pages.dev/mcp</code>）で<strong>Streamable HTTP MCP</strong>を常時稼働。認証不要でカスタムコネクター／Muse Codeから1メッセージで即接続可能。</td>
              </tr>
            </tbody>
          </table>
        </div>
      </section>

      {/* MCP Connection Configs */}
      <section className="ec-panel" style={{ marginBottom: "1.5rem" }}>
        <h2 style={{ fontSize: "16px", fontWeight: 700, margin: "0 0 0.75rem" }}>
          Mono FIELD リモートMCPサーバー接続情報（全10ツール＝全機能操作対応）
        </h2>
        <div className="desk-grid" style={{ gridTemplateColumns: "repeat(auto-fit, minmax(300px, 1fr))", marginBottom: "1rem" }}>
          <div className="desk-card">
            <div className="eyebrow">REMOTE STREAMABLE HTTP ENDPOINT</div>
            <div className="mono" style={{ fontSize: "14px", fontWeight: 700, margin: "0.45rem 0", wordBreak: "break-all" }}>
              {MCP_ENDPOINT}
            </div>
            <div style={{ fontSize: "12px", color: "var(--ink-secondary)", lineHeight: 1.7 }}>
              プロトコル：MCP Streamable HTTP (JSON-RPC 2.0 / 2025-03-26)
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
              {copied === "url" ? "コピーしました" : "MCP URLをコピー"}
            </button>
          </div>

          <div className="desk-card">
            <div className="eyebrow">MUSE APP — 1メッセージ導入プロンプト</div>
            <p style={{ fontSize: "12px", color: "var(--ink-muted)", margin: "0.3rem 0 0.5rem" }}>
              Meta Museのチャット欄にそのまま貼り付けるだけでカスタムコネクター＋スキル化されます。
            </p>
            <pre className="mcp-code-box">{MUSE_CHAT_PROMPT}</pre>
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              style={{ marginTop: "0.55rem" }}
              onClick={() => copyText("prompt", MUSE_CHAT_PROMPT)}
            >
              {copied === "prompt" ? "コピーしました" : "プロンプトをコピー"}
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
              {copied === "json" ? "コピーしました" : "settings.jsonをコピー"}
            </button>
          </div>
        </div>

        {/* Live MCP Tool Tester */}
        <div style={{ borderTop: "1px solid var(--border-hairline)", paddingTop: "1rem" }}>
          <h3 style={{ fontSize: "14.5px", fontWeight: 700, margin: "0 0 0.55rem" }}>
            MCP ライブ疎通・トークン消費量テスト（本番 `/mcp` を直接呼び出し）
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
