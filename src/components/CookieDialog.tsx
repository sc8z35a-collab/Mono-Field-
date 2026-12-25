import { useEffect, useRef, useState } from "react";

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
}

export function CookieDialog({ open, prefs, onSave, onClose }: CookieDialogProps) {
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

  const handleSave = () => {
    onSave({
      essential: true,
      analytics,
      personalization,
      savedAt: new Date().toISOString(),
    });
    onClose();
  };

  return (
    <dialog
      ref={dialogRef}
      id="cookie-settings-dialog"
      className="modal-dialog modal-sm"
      aria-labelledby="cookie-dialog-title"
      onClose={onClose}
      {...({ closedby: "any" } as Record<string, string>)}
    >
      <div className="dialog-header">
        <h1 id="cookie-dialog-title" className="dialog-title">Cookieおよび利用データの設定</h1>
        <button type="button" className="dialog-close-btn" onClick={onClose} aria-label="閉じる">
          ×
        </button>
      </div>
      <div className="dialog-body" style={{ display: "flex", flexDirection: "column", gap: "1rem" }}>
        <p style={{ margin: 0, fontSize: "13px", color: "var(--ink-secondary)" }}>
          株式会社Mono FIELDのオンラインストアでは、ショッピングカート保持、不正アクセス防止、およびサイト品質向上のためにCookieを使用しています。
        </p>

        <div style={{ border: "1px solid var(--border-hairline)", background: "var(--bg-surface)", padding: "0.95rem 1rem" }}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
            <strong style={{ fontSize: "13.5px" }}>必須Cookie（カート・セキュリティ）</strong>
            <span style={{ fontSize: "11.5px", color: "var(--accent-moss)", fontWeight: 600 }}>常時有効</span>
          </div>
          <p style={{ margin: "0.35rem 0 0", fontSize: "12px", color: "var(--ink-muted)" }}>
            カート内容の維持、決済処理、セッション保護に不可欠なため無効化できません。
          </p>
        </div>

        <label style={{ border: "1px solid var(--border-hairline)", background: "var(--bg-surface)", padding: "0.95rem 1rem", cursor: "pointer" }}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
            <strong style={{ fontSize: "13.5px" }}>パフォーマンス・計測Cookie</strong>
            <input
              type="checkbox"
              checked={analytics}
              onChange={(e) => setAnalytics(e.target.checked)}
              style={{ width: "auto" }}
            />
          </div>
          <p style={{ margin: "0.35rem 0 0", fontSize: "12px", color: "var(--ink-muted)" }}>
            ページ表示速度や閲覧傾向を匿名で集計し、ストア改善に役立てます。
          </p>
        </label>

        <label style={{ border: "1px solid var(--border-hairline)", background: "var(--bg-surface)", padding: "0.95rem 1rem", cursor: "pointer" }}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
            <strong style={{ fontSize: "13.5px" }}>機能性・表示設定Cookie</strong>
            <input
              type="checkbox"
              checked={personalization}
              onChange={(e) => setPersonalization(e.target.checked)}
              style={{ width: "auto" }}
            />
          </div>
          <p style={{ margin: "0.35rem 0 0", fontSize: "12px", color: "var(--ink-muted)" }}>
            取得済みクーポンの保持や最近閲覧した製品の表示状態を保存します。
          </p>
        </label>
      </div>
      <div className="dialog-footer" style={{ display: "flex", justifyContent: "flex-end", gap: "0.65rem" }}>
        <button
          type="button"
          className="btn btn-secondary btn-sm"
          onClick={() => {
            onSave({ essential: true, analytics: false, personalization: false, savedAt: new Date().toISOString() });
            onClose();
          }}
        >
          必須のみ許可
        </button>
        <button type="button" className="btn btn-primary btn-sm" onClick={handleSave}>
          設定を保存
        </button>
      </div>
    </dialog>
  );
}
