import { FormEvent, useEffect, useState } from "react";
import { COMPANY } from "../data/companyAndLegal";
import type { AuthUser } from "../types";

interface HeaderProps {
  currentPath: string;
  cartCount: number;
  wishlistCount: number;
  user: AuthUser | null;
  museMode: boolean;
  searchQuery: string;
  searchCategory: string;
  categories: string[];
  onSearchSubmit: (query: string, category: string) => void;
  onToggleMuseMode: (next: boolean) => void;
  onNavigate: (path: string) => void;
  onOpenCart: () => void;
  onGoogleLogin: () => void;
  onLogout: () => void;
}

const SUB_NAV_ITEMS = [
  { path: "/", label: "トップ・商品一覧" },
  { path: "/ranking", label: "売上ランキング" },
  { path: "/compliance/safety", label: "製品安全への取り組み" },
  { path: "/compliance/board", label: "社外掲示板" },
  { path: "/support", label: "ヘルプ・サポート" },
  { path: "/orders", label: "ご注文照会・領収書" },
  { path: "/company", label: "会社概要" },
  { path: "/legal/tokushoho", label: "特定商取引法" },
  { path: "/muse", label: "Museモード / MCP" },
];

export function Header({
  currentPath,
  cartCount,
  wishlistCount,
  user,
  museMode,
  searchQuery,
  searchCategory,
  categories,
  onSearchSubmit,
  onToggleMuseMode,
  onNavigate,
  onOpenCart,
  onGoogleLogin,
  onLogout,
}: HeaderProps) {
  const [mobileOpen, setMobileOpen] = useState(false);
  const [localQuery, setLocalQuery] = useState(searchQuery);
  const [localCat, setLocalCat] = useState(searchCategory);

  useEffect(() => {
    setLocalQuery(searchQuery);
  }, [searchQuery]);

  useEffect(() => {
    setLocalCat(searchCategory);
  }, [searchCategory]);

  const isCurrent = (path: string) => {
    if (path === "/") return currentPath === "/" || currentPath.startsWith("/products/");
    if (path === "/legal/tokushoho") return currentPath.startsWith("/legal/");
    return currentPath === path;
  };

  const handleNav = (path: string) => {
    setMobileOpen(false);
    onNavigate(path);
  };

  const handleSearch = (e: FormEvent) => {
    e.preventDefault();
    onSearchSubmit(localQuery, localCat);
  };

  return (
    <header className="ec-header no-print">
      {/* Main Utility Bar (Real Japanese EC Style) */}
      <div className="ec-header-main">
        <div className="container ec-header-main-inner">
          <a
            href="/"
            className="ec-brand"
            onClick={(e) => {
              e.preventDefault();
              handleNav("/");
            }}
          >
            <span className="ec-brand-badge" aria-hidden="true">MF</span>
            <span className="ec-brand-text">
              <strong>Mono FIELD</strong>
              <small>公式オンラインストア</small>
            </span>
          </a>

          {/* Prominent Center Search Bar */}
          <form className="ec-search-form" role="search" onSubmit={handleSearch}>
            <label htmlFor="header-search-cat" className="visually-hidden">カテゴリー選択</label>
            <select
              id="header-search-cat"
              className="ec-search-cat"
              value={localCat}
              onChange={(e) => setLocalCat(e.target.value)}
            >
              <option value="すべて">すべて</option>
              {categories.filter((c) => c !== "すべて").map((c) => (
                <option key={c} value={c}>{c}</option>
              ))}
            </select>
            <label htmlFor="header-search-input" className="visually-hidden">商品を検索</label>
            <input
              id="header-search-input"
              type="search"
              className="ec-search-input"
              placeholder="Mono FIELD内を検索（商品名・ブランド・型番）"
              value={localQuery}
              onChange={(e) => setLocalQuery(e.target.value)}
            />
            <button type="submit" className="ec-search-submit" aria-label="検索する">
              検索
            </button>
          </form>

          {/* Right Utility Actions */}
          <div className="ec-header-utils">
            <button
              type="button"
              id="header-muse-toggle-btn"
              className={`ec-muse-chip ${museMode ? "active" : ""}`}
              onClick={() => onToggleMuseMode(!museMode)}
              title="Meta Muse等のAIエージェント向け・超軽量低トークンUIへ切り替え"
            >
              Museモード{museMode ? " ON" : ""}
            </button>

            {user ? (
              <div className="ec-user-box">
                <button
                  type="button"
                  id="header-account-btn"
                  className="ec-account-btn"
                  onClick={() => handleNav("/account")}
                  title="マイページ（保存済み個人情報/カード・購入履歴・閲覧履歴・欲しいものリスト）"
                >
                  <span className="ec-account-sub">{user.name} 様</span>
                  <strong className="mono">{user.points.toLocaleString("ja-JP")} pt ／ ♥{wishlistCount}</strong>
                </button>
                <button
                  type="button"
                  id="header-logout-btn"
                  className="ec-logout-btn"
                  onClick={onLogout}
                >
                  ログアウト
                </button>
              </div>
            ) : (
              <button
                type="button"
                id="header-google-login-btn"
                className="ec-login-btn"
                onClick={onGoogleLogin}
                title="Googleログインで住所・決済情報を自動入力（ログインなしでも購入可）"
              >
                <span className="ec-account-sub">自動入力・履歴連携</span>
                <strong>Googleログイン</strong>
              </button>
            )}

            <button
              type="button"
              id="header-cart-button"
              className="ec-cart-btn"
              onClick={onOpenCart}
              aria-label={`ショッピングカートを開く（現在 ${cartCount} 点）`}
            >
              <span className="ec-cart-num mono">{cartCount}</span>
              <span className="ec-cart-label">カート</span>
            </button>

            <button
              type="button"
              className="ec-mobile-btn"
              aria-expanded={mobileOpen}
              aria-controls="mobile-nav-drawer"
              onClick={() => setMobileOpen((prev) => !prev)}
            >
              {mobileOpen ? "閉じる" : "メニュー"}
            </button>
          </div>
        </div>
      </div>

      {/* Sub-Navigation Bar */}
      <div className="ec-subnav">
        <div className="container ec-subnav-inner">
          <nav className="ec-subnav-links" aria-label="メインナビゲーション">
            {SUB_NAV_ITEMS.map((item) => (
              <button
                key={item.path}
                type="button"
                className="ec-subnav-link"
                aria-current={isCurrent(item.path) ? "page" : undefined}
                onClick={() => handleNav(item.path)}
              >
                {item.label}
              </button>
            ))}
          </nav>
          <div className="ec-subnav-meta">
            <span>税込¥3,000以上送料無料</span>
            <span>50円=1pt</span>
            <span className="mono">TEL {COMPANY.contact.supportPhone}</span>
          </div>
        </div>
      </div>

      {mobileOpen && (
        <nav id="mobile-nav-drawer" className="mobile-nav-drawer" aria-label="モバイルナビゲーション">
          {SUB_NAV_ITEMS.map((item) => (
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
          <button type="button" className="nav-link" onClick={() => handleNav("/account")}>
            {user ? `マイページ（${user.name}・${user.points} pt）` : "マイページ / Googleログイン"}
          </button>
          <button
            type="button"
            className="nav-link"
            onClick={() => {
              setMobileOpen(false);
              onToggleMuseMode(!museMode);
            }}
          >
            Museモード（超軽量AI操作UI）を{museMode ? "OFFにする" : "ONにする"}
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
        </nav>
      )}
    </header>
  );
}
