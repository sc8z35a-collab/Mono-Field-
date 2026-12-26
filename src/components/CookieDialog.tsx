import { MouseEvent, useEffect, useRef, useState } from "react";

export interface CookiePrefs {
  essential: true;
  analytics: boolean;
  personalization: boolean;
  savedAt: string;
}

interface CookieDialogProps {
  open: boolean;
  prefs: CookiePrefs;
  onSave: (next: CookiePrefs) => void;
  onClose: () => void;
  onNavigate?: (path: string) => void;
}

const COOKIE_INVENTORY = [
  { name: "mf_session", provider: "Mono FIELD（自社）", category: "必須", purpose: "Googleログインセッション認証・CSRF保護", retention: "最大7日間（ログアウト時即時削除）" },
  { name: "monofield_cart_v2", provider: "Mono FIELD（自社）", category: "必須", purpose: "ショッピングカート内容の維持・タブ間同期", retention: "ブラウザ削除または注文完了まで" },
  { name: "monofield_cookie_prefs_v1", provider: "Mono FIELD（自社）", category: "必須", purpose: "Cookie同意設定の記録", retention: "1年間" },
  { name: "mf_perf_metrics", provider: "Mono FIELD（自社）", category: "計測（任意）", purpose: "表示速度・検索品質の匿名統計集計", retention: "90日間" },
  { name: "mf_recent_views / history", provider: "Mono FIELD（自社）", category: "機能性（任意）", purpose: "最近閲覧した商品・検索履歴・取得クーポン表示", retention: "180日間（マイページから即時消去可）" },
] as const;

export function CookieDialog({ open, prefs, onSave, onClose, onNavigate }: CookieDialogProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const [analytics, setAnalytics] = useState(prefs.analytics);
  const [personalization, setPersonalization] = useState(prefs.personalization);

  useEffect(() => {
    setAnalytics(prefs.analytics);
    setPersonalization(prefs.personalization);
  }, [prefs, open]);

  useEffect(() => {
    const dlg = dialogRef.current;
    if (!dlg) return;
    if (open && !dlg.open) dlg.showModal();
    else if (!open && dlg.open) dlg.close();
  }, [open]);

  const isDirty = analytics !== prefs.analytics || personalization !== prefs.personalization;

  const handleRequestClose = () => {
    if (isDirty && prefs.savedAt) {
      const ok = window.confirm("Cookie設定の変更が保存されていません。変更を破棄して閉じますか？");
      if (!ok) return;
    }
    onClose();
  };

  const handleSave = () => {
    onSave({
      essential: true,
      analytics,
      personalization,
      savedAt: new Date().toISOString(),
    });
    onClose();
  };

  const handlePrivacyLink = (e: MouseEvent<HTMLAnchorElement>) => {
    if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) return;
    if (onNavigate) {
      e.preventDefault();
      onClose();
      onNavigate("/legal/privacy");
    }
  };

  return (
    <dialog
      ref={dialogRef}
      id="cookie-settings-dialog"
      className="modal-dialog modal-sm"
      aria-labelledby="cookie-dialog-title"
      onCancel={(e) => {
        e.preventDefault();
        handleRequestClose();
      }}
    >
      <div className="dialog-header">
        <h2 id="cookie-dialog-title" className="dialog-title">Cookieおよび利用データの設定</h2>
        <button type="button" className="dialog-close-btn" onClick={handleRequestClose} aria-label="Cookie設定を閉じる">
          ×
        </button>
      </div>
      <div className="dialog-body" style={{ display: "flex", flexDirection: "column", gap: "0.95rem" }}>
        <p style={{ margin: 0, fontSize: "13px", color: "var(--ink-secondary)", lineHeight: 1.7 }}>
          株式会社Mono FIELDでは、カート維持・不正アクセス防止のための必須Cookieのほか、お客様の任意同意に基づき計測・機能性データを使用します。任意項目は初期設定でオフとなっており、いつでも変更できます。詳細は{" "}
          <a href="/legal/privacy" onClick={handlePrivacyLink} style={{ color: "var(--ec-link)", textDecoration: "underline" }}>
            プライバシーポリシー
          </a>{" "}
          をご確認ください。
        </p>

        <div style={{ border: "1px solid var(--border-hairline)", background: "var(--bg-surface)", padding: "0.9rem 1rem" }}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
            <strong style={{ fontSize: "13.5px" }}>必須Cookie・ストレージ（カート・認証・セキュリティ）</strong>
            <span style={{ fontSize: "11.5px", color: "var(--accent-moss)", fontWeight: 700 }}>常時有効</span>
          </div>
          <p style={{ margin: "0.35rem 0 0", fontSize: "12px", color: "var(--ink-muted)" }}>
            ショッピングカート維持、決済処理、ログイン認証、CSRF防御に不可欠なため無効化できません。
          </p>
        </div>

        <label style={{ border: "1px solid var(--border-hairline)", background: "var(--bg-surface)", padding: "0.9rem 1rem", cursor: "pointer" }}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: "0.75rem" }}>
            <strong style={{ fontSize: "13.5px" }}>パフォーマンス・計測Cookie（任意）</strong>
            <input
              type="checkbox"
              checked={analytics}
              onChange={(e) => setAnalytics(e.target.checked)}
              style={{ width: "auto" }}
            />
          </div>
          <p style={{ margin: "0.35rem 0 0", fontSize: "12px", color: "var(--ink-muted)" }}>
            ページ表示速度や検索ヒット率を匿名統計として集計し、サイト品質改善に利用します。
          </p>
        </label>

        <label style={{ border: "1px solid var(--border-hairline)", background: "var(--bg-surface)", padding: "0.9rem 1rem", cursor: "pointer" }}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: "0.75rem" }}>
            <strong style={{ fontSize: "13.5px" }}>機能性・閲覧履歴・表示設定（任意）</strong>
            <input
              type="checkbox"
              checked={personalization}
              onChange={(e) => setPersonalization(e.target.checked)}
              style={{ width: "auto" }}
            />
          </div>
          <p style={{ margin: "0.35rem 0 0", fontSize: "12px", color: "var(--ink-muted)" }}>
            最近閲覧した商品履歴の自動記録や、検索履歴・取得済みクーポン候補の表示に利用します。
          </p>
        </label>

        <details>
          <summary style={{ fontSize: "12.5px", fontWeight: 600, cursor: "pointer", color: "var(--ink-primary)" }}>
            利用するCookie・ローカルストレージ一覧（提供元・目的・保持期間）
          </summary>
          <div className="table-wrapper" style={{ marginTop: "0.55rem" }}>
            <table className="cookie-table">
              <thead>
                <tr>
                  <th>名称</th>
                  <th>区分</th>
                  <th>提供元</th>
                  <th>利用目的</th>
                  <th>保持期間</th>
                </tr>
              </thead>
              <tbody>
                {COOKIE_INVENTORY.map((row) => (
                  <tr key={row.name}>
                    <td className="mono">{row.name}</td>
                    <td>{row.category}</td>
                    <td>{row.provider}</td>
                    <td>{row.purpose}</td>
                    <td>{row.retention}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </details>
      </div>
      <div className="dialog-footer" style={{ display: "flex", flexWrap: "wrap", justifyContent: "flex-end", gap: "0.55rem" }}>
        <button
          type="button"
          className="btn btn-secondary btn-sm"
          onClick={() => {
            onSave({ essential: true, analytics: false, personalization: false, savedAt: new Date().toISOString() });
            onClose();
          }}
        >
          すべて拒否（必須のみ）
        </button>
        <button
          type="button"
          className="btn btn-secondary btn-sm"
          onClick={() => {
            onSave({ essential: true, analytics: true, personalization: true, savedAt: new Date().toISOString() });
            onClose();
          }}
        >
          すべて許可
        </button>
        <button type="button" className="btn btn-primary btn-sm" onClick={handleSave}>
          選択を保存
        </button>
      </div>
    </dialog>
  );
}
