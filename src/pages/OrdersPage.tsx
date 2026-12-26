import { FormEvent, MouseEvent, useState } from "react";
import { ReceiptView } from "../components/ReceiptView";
import { COMPANY } from "../data/companyAndLegal";
import { lookupOrders } from "../lib/api";
import { isValidClientEmail } from "../lib/format";
import type { OrderRecord } from "../types";

interface OrdersPageProps {
  onNavigate: (path: string) => void;
  onOrderUpdated?: (order: OrderRecord) => void;
}

export function OrdersPage({ onNavigate, onOrderUpdated }: OrdersPageProps) {
  const [lookupMode, setLookupMode] = useState<"order" | "rma">("order");
  const [orderNumber, setOrderNumber] = useState("");
  const [rmaNumber, setRmaNumber] = useState("");
  const [email, setEmail] = useState("");
  const [results, setResults] = useState<OrderRecord[]>([]);
  const [hasSearched, setHasSearched] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  const handleLink = (e: MouseEvent<HTMLAnchorElement>, path: string) => {
    if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) return;
    e.preventDefault();
    onNavigate(path);
  };

  const handleLookup = async (e: FormEvent) => {
    e.preventDefault();
    setError("");
    const cleanEmail = email.trim().toLowerCase();
    const cleanOrder = orderNumber.trim().toUpperCase();
    const cleanRma = rmaNumber.trim().toUpperCase();

    if (lookupMode === "order" && (!cleanOrder || !cleanEmail)) {
      setError("個人情報保護のため、ご注文番号とご注文時メールアドレスの両方を入力してください。");
      return;
    }
    if (lookupMode === "rma" && (!cleanRma || !cleanEmail)) {
      setError("個人情報保護のため、返品受付番号（RMA）とご注文時メールアドレスの両方を入力してください。");
      return;
    }
    if (!isValidClientEmail(cleanEmail)) {
      setError("有効なメールアドレス形式で入力してください。");
      return;
    }

    setLoading(true);
    setHasSearched(true);
    try {
      const found = await lookupOrders(
        lookupMode === "rma"
          ? { rmaNumber: cleanRma, email: cleanEmail }
          : { orderNumber: cleanOrder, email: cleanEmail }
      );
      setResults(found);
    } catch (err) {
      setResults([]);
      setError(err instanceof Error ? err.message : "照会に失敗しました。");
    } finally {
      setLoading(false);
    }
  };

  const handleUpdated = (updated: OrderRecord) => {
    setResults((prev) => prev.map((o) => (o.orderNumber === updated.orderNumber ? updated : o)));
    onOrderUpdated?.(updated);
  };

  return (
    <div className="container" style={{ paddingBottom: "4.5rem" }}>
      <nav className="breadcrumb no-print" aria-label="パンくずリスト">
        <a href="/" onClick={(e) => handleLink(e, "/")}>オンラインストア</a>
        <span aria-hidden="true">/</span>
        <span aria-current="page" style={{ color: "var(--ink-primary)", fontWeight: 600 }}>
          ご注文照会・配送追跡・キャンセル・返品申請
        </span>
      </nav>

      <header className="no-print" style={{ marginBottom: "2rem" }}>
        <div className="eyebrow">ORDER &amp; RMA LOOKUP PORTAL</div>
        <h1 className="section-title">ご注文照会・配送追跡・キャンセル・返品/保証申請</h1>
        <p style={{ maxWidth: "68ch", color: "var(--ink-secondary)", fontSize: "14px", lineHeight: 1.8 }}>
          個人情報保護のため、<strong>ご注文番号（またはRMA返品受付番号）とご注文時のメールアドレスの2要素照合</strong>によりご注文内容を表示します。配送追跡、発送前キャンセル（営業日14:00締切）、返品・交換・1年間保証申請、およびお支払い完了後の適格領収書印刷が行えます。Googleログイン済みの方は{" "}
          <a href="/account?tab=orders" className="link-btn" onClick={(e) => handleLink(e, "/account?tab=orders")}>
            マイページ（購入履歴）
          </a>
          からも一覧で確認できます。
        </p>
      </header>

      <form onSubmit={handleLookup} noValidate className="checkout-card no-print" style={{ marginBottom: "2rem", maxWidth: "740px" }}>
        <h2 style={{ fontSize: "15.5px", fontWeight: 700, margin: "0 0 0.85rem" }}>照会方法を選択して検索</h2>
        <div className="filter-pills" role="group" aria-label="照会種別" style={{ marginBottom: "1rem" }}>
          <button
            type="button"
            className="filter-pill"
            aria-pressed={lookupMode === "order"}
            onClick={() => { setLookupMode("order"); setError(""); }}
          >
            ご注文番号で照会
          </button>
          <button
            type="button"
            className="filter-pill"
            aria-pressed={lookupMode === "rma"}
            onClick={() => { setLookupMode("rma"); setError(""); }}
          >
            返品受付番号（RMA）で照会
          </button>
        </div>

        <div className="form-grid">
          {lookupMode === "order" ? (
            <div className="field">
              <label htmlFor="lookup-order-num">ご注文番号 <span className="req-badge">必須</span></label>
              <span id="lookup-order-hint" className="field-hint">例：MF-20261226-A1B2C3</span>
              <input
                id="lookup-order-num"
                type="text"
                required
                placeholder="MF-..."
                aria-describedby="lookup-order-hint"
                value={orderNumber}
                onChange={(e) => setOrderNumber(e.target.value)}
              />
            </div>
          ) : (
            <div className="field">
              <label htmlFor="lookup-rma-num">返品受付番号（RMA） <span className="req-badge">必須</span></label>
              <span id="lookup-rma-hint" className="field-hint">例：RMA-20261226-A1B2C3</span>
              <input
                id="lookup-rma-num"
                type="text"
                required
                placeholder="RMA-..."
                aria-describedby="lookup-rma-hint"
                value={rmaNumber}
                onChange={(e) => setRmaNumber(e.target.value)}
              />
            </div>
          )}

          <div className="field">
            <label htmlFor="lookup-email">ご注文時のメールアドレス <span className="req-badge">必須</span></label>
            <span id="lookup-email-hint" className="field-hint">ご本人確認のため番号と両方ご入力ください</span>
            <input
              id="lookup-email"
              type="email"
              required
              autoComplete="email"
              placeholder="taro@example.jp"
              aria-describedby="lookup-email-hint"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
            />
          </div>
        </div>

        {error && (
          <div className="alert-box error" role="alert" style={{ marginTop: "0.85rem" }}>
            {error}
          </div>
        )}

        <div style={{ marginTop: "1rem", display: "flex", alignItems: "center", justifyContent: "space-between", flexWrap: "wrap", gap: "0.75rem" }}>
          <span style={{ fontSize: "12px", color: "var(--ink-secondary)" }}>
            お電話での照会：<a href={`tel:${COMPANY.contact.supportPhone.replace(/-/g, "")}`} className="mono">{COMPANY.contact.supportPhone}</a>（{COMPANY.contact.supportHours}）
          </span>
          <button type="submit" className="btn btn-primary btn-sm" disabled={loading}>
            {loading ? "照会中..." : "ご注文内容を照会する"}
          </button>
        </div>
      </form>

      {results.length > 0 ? (
        <div style={{ display: "flex", flexDirection: "column", gap: "2rem" }}>
          {results.map((order) => (
            <ReceiptView
              key={order.orderNumber}
              order={order}
              showPrintButton
              onOrderUpdated={handleUpdated}
              onNavigate={onNavigate}
            />
          ))}
        </div>
      ) : (
        <div className="checkout-card no-print" style={{ color: "var(--ink-secondary)", fontSize: "13.5px" }}>
          {hasSearched
            ? "一致するご注文は見つかりませんでした。番号とご注文時メールアドレスをご確認ください。"
            : "セキュリティ保護のため、初期状態では注文情報を表示しておりません。上記フォームにご注文番号（またはRMA番号）とメールアドレスを入力して照会してください。"}
        </div>
      )}
    </div>
  );
}
