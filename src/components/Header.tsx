import { useState } from "react";
import { COMPANY } from "../data/companyAndLegal";
import type { AuthUser } from "../types";

interface HeaderProps {
  currentPath: string;
  cartCount: number;
  wishlistCount: number;
  user: AuthUser | null;
  onNavigate: (path: string) => void;
  onOpenCart: () => void;
  onGoogleLogin: () => void;
  onLogout: () => void;
}

const NAV_ITEMS = [
  { path: "/", label: "オンラインストア" },
  { path: "/ranking", label: "売上ランキング" },
  { path: "/company", label: "会社概要" },
  { path: "/support", label: "ヘルプ・サポート" },
  { path: "/orders", label: "ご注文照会" },
  { path: "/legal/tokushoho", label: "特定商取引法" },
];

export function Header({
  currentPath,
  cartCount,
  wishlistCount,
  user,
  onNavigate,
  onOpenCart,
  onGoogleLogin,
  onLogout,
}: HeaderProps) {
  const [mobileOpen, setMobileOpen] = useState(false);

  const isCurrent = (path: string) => {
    if (path === "/") return currentPath === "/" || currentPath.startsWith("/products/");
    if (path === "/legal/tokushoho") return currentPath.startsWith("/legal/");
    return currentPath === path;
  };

  const handleNav = (path: string) => {
    setMobileOpen(false);
    onNavigate(path);
  };

  return (
    <>
      <div className="announcement-bar no-print">
        <div className="container announcement-bar-inner">
          <span>税込 ¥3,000 以上のご注文で国内送料無料</span>
          <span className="announcement-sep" aria-hidden="true">|</span>
          <span>50円につき1ポイント付与</span>
          <span className="announcement-sep" aria-hidden="true">|</span>
          <span>初回ご注文限定 150円OFFクーポン対応</span>
          <span className="announcement-sep" aria-hidden="true">|</span>
          <span>平日14時迄の決済完了で当日出荷</span>
        </div>
      </div>

      <header className="site-header no-print">
        <div className="container header-inner">
          <a
            href="/"
            className="brand-mark"
            onClick={(e) => {
              e.preventDefault();
              handleNav("/");
            }}
          >
            <span className="brand-mark-glyph" aria-hidden="true">
              <span />
              <span />
              <span />
            </span>
            <span>Mono FIELD</span>
          </a>

          <nav className="main-nav" aria-label="メインナビゲーション">
            {NAV_ITEMS.map((item) => (
              <button
                key={item.path}
                type="button"
                className="nav-link"
                aria-current={isCurrent(item.path) ? "page" : undefined}
                onClick={() => handleNav(item.path)}
              >
                {item.label}
              </button>
            ))}
          </nav>

          <div className="header-actions">
            <div className="header-tel" aria-label="カスタマーサポート電話番号">
              <span className="header-tel-num">TEL {COMPANY.contact.supportPhone}</span>
              <span className="header-tel-sub">平日 10:00〜18:00</span>
            </div>

            {user ? (
              <div className="header-user-group">
                <button
                  type="button"
                  id="header-account-btn"
                  className="account-pill"
                  onClick={() => handleNav("/account")}
                  title="マイページ（閲覧履歴・購入履歴・欲しいものリスト・ポイント）"
                >
                  {user.picture ? (
                    <img src={user.picture} alt="" className="account-avatar" referrerPolicy="no-referrer" />
                  ) : (
                    <span className="account-avatar-fallback">{user.name.slice(0, 1).toUpperCase()}</span>
                  )}
                  <span className="account-pill-text">
                    <strong>{user.name}</strong>
                    <small className="mono">{user.points.toLocaleString("ja-JP")} pt ／ ♥ {wishlistCount}</small>
                  </span>
                </button>
                <button
                  type="button"
                  id="header-logout-btn"
                  className="btn btn-ghost btn-sm"
                  onClick={onLogout}
                  style={{ padding: "0.42rem 0.7rem", fontSize: "12px" }}
                >
                  ログアウト
                </button>
              </div>
            ) : (
              <button
                type="button"
                id="header-google-login-btn"
                className="google-login-chip"
                onClick={onGoogleLogin}
                title="Googleアカウントでログイン（ログインなしでも購入可能です）"
              >
                <svg width="15" height="15" viewBox="0 0 24 24" aria-hidden="true">
                  <path fill="#4285F4" d="M23.49 12.27c0-.79-.07-1.54-.2-2.27H12v4.51h6.47c-.29 1.48-1.14 2.73-2.4 3.58v3h3.86c2.26-2.09 3.56-5.17 3.56-8.82z" />
                  <path fill="#34A853" d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.86-3c-1.08.72-2.45 1.16-4.07 1.16-3.13 0-5.78-2.11-6.73-4.96H1.29v3.09C3.26 21.3 7.31 24 12 24z" />
                  <path fill="#FBBC05" d="M5.27 14.29A7.2 7.2 0 0 1 4.89 12c0-.79.14-1.56.38-2.29V6.62H1.29A11.96 11.96 0 0 0 0 12c0 1.94.46 3.77 1.29 5.38l3.98-3.09z" />
                  <path fill="#EA4335" d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.98 3.09c.95-2.85 3.6-4.96 6.73-4.96z" />
                </svg>
                <span>Googleログイン</span>
              </button>
            )}

            <button
              type="button"
              id="header-cart-button"
              className="cart-trigger"
              onClick={onOpenCart}
              aria-label={`ショッピングカートを開く（現在 ${cartCount} 点）`}
            >
              <span>カート</span>
              <span className="cart-count-badge">{cartCount}</span>
            </button>

            <button
              type="button"
              className="mobile-menu-btn"
              aria-expanded={mobileOpen}
              aria-controls="mobile-nav-drawer"
              onClick={() => setMobileOpen((prev) => !prev)}
            >
              {mobileOpen ? "閉じる" : "メニュー"}
            </button>
          </div>
        </div>

        {mobileOpen && (
          <nav id="mobile-nav-drawer" className="mobile-nav-drawer" aria-label="モバイルナビゲーション">
            {NAV_ITEMS.map((item) => (
              <button
                key={item.path}
                type="button"
                className="nav-link"
                aria-current={isCurrent(item.path) ? "page" : undefined}
                onClick={() => handleNav(item.path)}
              >
                {item.label}
              </button>
            ))}
            <button
              type="button"
              className="nav-link"
              onClick={() => handleNav("/account")}
            >
              {user ? `マイページ（${user.name}・${user.points} pt）` : "マイページ / Googleログイン"}
            </button>
            {user && (
              <button
                type="button"
                className="nav-link"
                onClick={() => {
                  setMobileOpen(false);
                  onLogout();
                }}
              >
                ログアウト
              </button>
            )}
            <div style={{ paddingTop: "0.75rem", fontSize: "12px", color: "var(--ink-muted)" }}>
              サポート直通：<span className="mono">{COMPANY.contact.supportPhone}</span>（{COMPANY.contact.supportHours}）
            </div>
          </nav>
        )}
      </header>
    </>
  );
}
