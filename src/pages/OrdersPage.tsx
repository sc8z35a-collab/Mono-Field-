import { FormEvent, useState } from "react";
import { COMPANY } from "../data/companyAndLegal";
import { lookupOrders } from "../lib/api";
import type { OrderRecord } from "../types";
import { ReceiptView } from "../components/ReceiptView";

interface OrdersPageProps {
  recentOrders: OrderRecord[];
  onNavigate: (path: string) => void;
}

export function OrdersPage({ recentOrders, onNavigate }: OrdersPageProps) {
  const [orderNumber, setOrderNumber] = useState("");
  const [email, setEmail] = useState("");
  const [results, setResults] = useState<OrderRecord[]>(recentOrders);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  const handleLookup = async (e: FormEvent) => {
    e.preventDefault();
    setError("");
    if (!orderNumber.trim() && !email.trim()) {
      setError("ご注文番号またはメールアドレスのいずれかを入力してください。");
      return;
    }
    setLoading(true);
    try {
      const found = await lookupOrders({
        orderNumber: orderNumber.trim() || undefined,
        email: email.trim() || undefined,
      });
      setResults(found);
    } catch (err) {
      setResults([]);
      setError(err instanceof Error ? err.message : "照会に失敗しました。");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="container" style={{ paddingBottom: "4.5rem" }}>
      <nav className="breadcrumb no-print" aria-label="パンくずリスト">
        <button type="button" onClick={() => onNavigate("/")}>
          オンラインストア
        </button>
        <span aria-hidden="true">/</span>
        <span aria-current="page" style={{ color: "var(--ink-primary)", fontWeight: 500 }}>
          ご注文照会・適格領収書発行
        </span>
      </nav>

      <header className="no-print" style={{ marginBottom: "2rem" }}>
        <div className="eyebrow">ORDER LOOKUP &amp; QUALIFIED INVOICE</div>
        <h1 className="section-title">ご注文状況の照会・領収書発行</h1>
        <p style={{ maxWidth: "64ch", color: "var(--ink-secondary)", fontSize: "14px" }}>
          ご注文番号またはご注文時のメールアドレスを入力いただくと、お支払いステータス・振込先口座・コンビニ払込番号の確認、およびインボイス制度対応の適格簡易請求書（領収書）の印刷が可能です。
        </p>
      </header>

      <form onSubmit={handleLookup} className="checkout-card no-print" style={{ marginBottom: "2rem", maxWidth: "740px" }}>
        <div className="form-grid">
          <div className="field">
            <label htmlFor="lookup-order-num">ご注文番号</label>
            <span id="lookup-order-hint" className="field-hint">例：MF-20261225-1234</span>
            <input
              id="lookup-order-num"
              type="text"
              placeholder="MF-20261225-XXXX"
              aria-describedby="lookup-order-hint"
              value={orderNumber}
              onChange={(e) => setOrderNumber(e.target.value)}
            />
          </div>
          <div className="field">
            <label htmlFor="lookup-email">ご注文時のメールアドレス</label>
            <span id="lookup-email-hint" className="field-hint">メールアドレスのみでも履歴照会が可能です</span>
            <input
              id="lookup-email"
              type="email"
              autoComplete="email"
              placeholder="taro@example.jp"
              aria-describedby="lookup-email-hint"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
            />
          </div>
        </div>

        {error && (
          <div className="alert-box error" style={{ marginTop: "0.85rem" }}>
            {error}
          </div>
        )}

        <div style={{ marginTop: "1rem", display: "flex", alignItems: "center", justifyContent: "space-between", flexWrap: "wrap", gap: "0.75rem" }}>
          <span style={{ fontSize: "12px", color: "var(--ink-muted)" }}>
            お電話での照会：<span className="mono">{COMPANY.contact.supportPhone}</span>（平日10〜18時）
          </span>
          <button type="submit" className="btn btn-primary btn-sm" disabled={loading}>
            {loading ? "照会中..." : "ご注文内容を照会する"}
          </button>
        </div>
      </form>

      {results.length > 0 ? (
        <div style={{ display: "flex", flexDirection: "column", gap: "2rem" }}>
          {results.map((order) => (
            <ReceiptView key={order.orderNumber} order={order} showPrintButton />
          ))}
        </div>
      ) : (
        <div className="checkout-card no-print" style={{ color: "var(--ink-muted)", fontSize: "13.5px" }}>
          表示中のご注文履歴はありません。上記フォームにご注文番号またはメールアドレスを入力して照会してください。
        </div>
      )}
    </div>
  );
}
