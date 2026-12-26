import { FormEvent, MouseEvent, useEffect, useMemo, useRef, useState } from "react";
import { COMPANY } from "../data/companyAndLegal";
import { formatYen, getProductPath } from "../lib/format";
import {
  clearSearchHistory,
  loadSearchHistory,
  saveSearchHistoryTerm,
  scoreProductSearch,
} from "../lib/search";
import type { AuthUser, Product } from "../types";

interface HeaderProps {
  currentPath: string;
  cartCount: number;
  wishlistCount: number;
  user: AuthUser | null;
  museMode: boolean;
  products: Product[];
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
  { path: "/compliance/safety", label: "製品安全" },
  { path: "/compliance/board", label: "社外掲示板" },
  { path: "/support", label: "ヘルプ・サポート" },
  { path: "/orders", label: "ご注文照会" },
  { path: "/company", label: "会社概要" },
  { path: "/legal/tokushoho", label: "特定商取引法" },
  { path: "/muse", label: "Muse / MCP" },
];

export function Header({
  currentPath,
  cartCount,
  wishlistCount,
  user,
  museMode,
  products,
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
  const [suggestOpen, setSuggestOpen] = useState(false);
  const [history, setHistory] = useState<string[]>(() => loadSearchHistory());
  const searchWrapRef = useRef<HTMLFormElement>(null);
  const searchInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    setLocalQuery(searchQuery);
  }, [searchQuery]);

  useEffect(() => {
    setLocalCat(searchCategory);
  }, [searchCategory]);

  useEffect(() => {
    const onDocClick = (e: globalThis.MouseEvent) => {
      if (searchWrapRef.current && !searchWrapRef.current.contains(e.target as Node)) {
        setSuggestOpen(false);
      }
    };
    document.addEventListener("mousedown", onDocClick);
    return () => document.removeEventListener("mousedown", onDocClick);
  }, []);

  const isCurrent = (path: string) => {
    if (path === "/") return currentPath === "/" || currentPath.startsWith("/products/");
    if (path === "/compliance/board") return currentPath === "/compliance/board" || currentPath.startsWith("/compliance/board/");
    return currentPath === path;
  };

  const handleLinkClick = (e: MouseEvent<HTMLAnchorElement>, path: string) => {
    if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) return;
    e.preventDefault();
    setMobileOpen(false);
    setSuggestOpen(false);
    onNavigate(path);
  };

  const handleSearch = (e: FormEvent) => {
    e.preventDefault();
    setSuggestOpen(false);
    const trimmed = localQuery.trim();
    if (trimmed) setHistory(saveSearchHistoryTerm(trimmed));
    onSearchSubmit(localQuery, localCat);
  };

  const handleClearSearch = () => {
    setLocalQuery("");
    setSuggestOpen(false);
    onSearchSubmit("", localCat);
    searchInputRef.current?.focus();
  };

  const suggestions = useMemo(() => {
    const q = localQuery.trim();
    if (!q || products.length === 0) return [];
    return products
      .filter((p) => localCat === "すべて" || p.category === localCat)
      .map((p) => ({ p, score: scoreProductSearch(p, q) }))
      .filter((x) => x.score > 0)
      .sort((a, b) => b.score - a.score || b.p.salesCount - a.p.salesCount)
      .slice(0, 6)
      .map((x) => x.p);
  }, [localQuery, localCat, products]);

  const showDropdown = suggestOpen && (suggestions.length > 0 || (!localQuery.trim() && history.length > 0));

  return (
    <header className="ec-header no-print" role="banner">
      <div className="ec-header-main">
        <div className="container ec-header-main-inner">
          <a href="/" className="ec-brand" onClick={(e) => handleLinkClick(e, "/")}>
            <span className="ec-brand-badge" aria-hidden="true">MF</span>
            <span className="ec-brand-text">
              <strong>Mono FIELD</strong>
              <small>公式オンラインストア</small>
            </span>
          </a>

          <form
            ref={searchWrapRef}
            className="ec-search-form"
            role="search"
            aria-label="商品検索"
            onSubmit={handleSearch}
            style={{ position: "relative" }}
          >
            <label htmlFor="header-search-cat" className="visually-hidden">カテゴリー選択</label>
            <select
              id="header-search-cat"
              className="ec-search-cat"
              value={localCat}
              onChange={(e) => {
                const nextCat = e.target.value;
                setLocalCat(nextCat);
                if (currentPath === "/") onSearchSubmit(localQuery, nextCat);
              }}
            >
              <option value="すべて">すべて</option>
              {categories.filter((c) => c !== "すべて").map((c) => (
                <option key={c} value={c}>{c}</option>
              ))}
            </select>
            <label htmlFor="header-search-input" className="visually-hidden">商品を検索</label>
            <div className="ec-search-input-wrap">
              <input
                ref={searchInputRef}
                id="header-search-input"
                type="search"
                className="ec-search-input"
                placeholder="商品名・ブランド・型番・価格帯（例：5000円以下）で検索"
                value={localQuery}
                autoComplete="off"
                aria-autocomplete="list"
                aria-expanded={showDropdown}
                aria-controls="header-search-suggestions"
                onFocus={() => {
                  setHistory(loadSearchHistory());
                  setSuggestOpen(true);
                }}
                onChange={(e) => {
                  setLocalQuery(e.target.value);
                  setSuggestOpen(true);
                }}
                onKeyDown={(e) => {
                  if (e.key === "Escape") setSuggestOpen(false);
                }}
              />
              {localQuery && (
                <button
                  type="button"
                  className="ec-search-clear-btn"
                  onClick={handleClearSearch}
                  aria-label="検索キーワードをクリア"
                >
                  ×
                </button>
              )}
            </div>
            <button type="submit" className="ec-search-submit" aria-label="検索を実行">
              検索
            </button>

            {showDropdown && (
              <div
                id="header-search-suggestions"
                className="ec-search-dropdown"
                role="listbox"
                aria-label="検索候補・検索履歴"
              >
                {localQuery.trim() ? (
                  <>
                    <div className="ec-search-dd-head">検索候補（{suggestions.length}件）</div>
                    {suggestions.map((p) => (
                      <a
                        key={p.id}
                        href={getProductPath(p)}
                        className="ec-search-dd-item"
                        role="option"
                        onClick={(e) => handleLinkClick(e, getProductPath(p))}
                      >
                        <img src={p.imageUrl} alt="" width={36} height={36} />
                        <span className="ec-search-dd-info">
                          <strong>{p.name}</strong>
                          <small className="mono">{p.sku} ／ {p.brand}</small>
                        </span>
                        <span className="ec-search-dd-price mono">{formatYen(p.price)}</span>
                      </a>
                    ))}
                  </>
                ) : (
                  <>
                    <div className="ec-search-dd-head">
                      <span>最近の検索履歴</span>
                      <button
                        type="button"
                        className="ec-search-dd-clear"
                        onClick={() => {
                          clearSearchHistory();
                          setHistory([]);
                        }}
                      >
                        履歴を消去
                      </button>
                    </div>
                    {history.map((term) => (
                      <button
                        key={term}
                        type="button"
                        className="ec-search-dd-history"
                        onClick={() => {
                          setLocalQuery(term);
                          setSuggestOpen(false);
                          onSearchSubmit(term, localCat);
                        }}
                      >
                        <span>{term}</span>
                      </button>
                    ))}
                  </>
                )}
              </div>
            )}
          </form>

          <div className="ec-header-utils">
            <button
              type="button"
              id="header-muse-toggle-btn"
              className={`ec-muse-chip ${museMode ? "active" : ""}`}
              onClick={() => onToggleMuseMode(!museMode)}
              title="AIエージェント向け・超軽量低トークンUIへ切り替え"
            >
              Museモード{museMode ? " ON" : ""}
            </button>

            {user ? (
              <div className="ec-user-box">
                <a
                  href="/account"
                  id="header-account-btn"
                  className="ec-account-btn"
                  onClick={(e) => handleLinkClick(e, "/account")}
                  title="マイページ（住所・購入履歴・閲覧履歴・欲しいものリスト）"
                >
                  <span className="ec-account-sub">{user.name} 様</span>
                  <strong className="mono">{user.points.toLocaleString("ja-JP")} pt ／ ♥{wishlistCount}</strong>
                </a>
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
                title="Googleログインでポイント・購入履歴・お気に入りを連携（ログインなしでも購入可）"
              >
                <span className="ec-account-sub">ポイント・履歴連携</span>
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
              <span className="ec-cart-num mono" aria-hidden="true">{cartCount}</span>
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

      <div className="ec-subnav">
        <div className="container ec-subnav-inner">
          <nav className="ec-subnav-links" aria-label="メインナビゲーション">
            {SUB_NAV_ITEMS.map((item) => (
              <a
                key={item.path}
                href={item.path}
                className="ec-subnav-link"
                aria-current={isCurrent(item.path) ? "page" : undefined}
                onClick={(e) => handleLinkClick(e, item.path)}
              >
                {item.label}
              </a>
            ))}
          </nav>
          <div className="ec-subnav-meta">
            <span>割引後¥3,000以上送料無料</span>
            <span>50円=1pt</span>
            <a href={`tel:${COMPANY.contact.supportPhone.replace(/-/g, "")}`} className="mono ec-subnav-tel">
              TEL {COMPANY.contact.supportPhone}
            </a>
          </div>
        </div>
      </div>

      {mobileOpen && (
        <nav id="mobile-nav-drawer" className="mobile-nav-drawer" aria-label="モバイルナビゲーション">
          {SUB_NAV_ITEMS.map((item) => (
            <a
              key={item.path}
              href={item.path}
              className="nav-link"
              aria-current={isCurrent(item.path) ? "page" : undefined}
              onClick={(e) => handleLinkClick(e, item.path)}
            >
              {item.label}
            </a>
          ))}
          <a href="/account" className="nav-link" onClick={(e) => handleLinkClick(e, "/account")}>
            {user ? `マイページ（${user.name}・${user.points} pt）` : "マイページ / Googleログイン"}
          </a>
          <button
            type="button"
            className="nav-link"
            onClick={() => {
              setMobileOpen(false);
              onToggleMuseMode(!museMode);
            }}
          >
            Museモード（超軽量UI）を{museMode ? "OFFにする" : "ONにする"}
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
