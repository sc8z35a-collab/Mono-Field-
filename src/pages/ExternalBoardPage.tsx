import { FormEvent, useEffect, useMemo, useState } from "react";
import {
  createBoardPost,
  deleteBoardPostApi,
  fetchBoardPosts,
  fetchBoardThread,
  replyBoardPost,
  reportBoardPost,
  upvoteBoardPost,
} from "../lib/api";
import { formatJapaneseDateTime } from "../lib/format";
import type { AuthUser, BoardPost, BoardReply, SavedCheckoutProfile } from "../types";

interface ExternalBoardPageProps {
  user: AuthUser | null;
  savedCheckout: SavedCheckoutProfile | null;
  initialPostId?: number;
  onNavigate: (path: string) => void;
}

const POST_CATEGORIES = [
  "製品安全・品質報告",
  "製品安全・仕様確認",
  "配送・お支払い・返品",
  "アカウント・サイト機能",
  "サービス改善要望",
  "取扱商品リクエスト",
  "ご利用相談・情報共有",
  "法人導入・まとめ買い",
] as const;

const BOARD_CATEGORIES = ["すべて", "公式お知らせ・法令対応", ...POST_CATEGORIES] as const;

const STATUS_FILTERS: Array<{ value: string; label: string }> = [
  { value: "すべて", label: "すべてのステータス" },
  { value: "open", label: "受付中・議論中" },
  { value: "answered", label: "公式回答済" },
  { value: "resolved", label: "改善反映済" },
  { value: "notice", label: "公式お知らせ" },
];

const REPORT_REASONS = [
  "個人情報（住所・電話・注文番号等）の記載",
  "誹謗中傷・公序良俗に反する表現",
  "スパム・営利目的の宣伝投稿",
  "事実と異なる情報・誤解を招く内容",
  "その他・掲示板ガイドライン違反",
] as const;

const BOARD_UPVOTES_KEY = "monofield_board_upvotes_v1";
const BOARD_OWN_POSTS_KEY = "monofield_board_own_posts_v1";
const POSTS_PER_PAGE = 10;

function loadNumSet(key: string): Set<number> {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return new Set();
    const arr = JSON.parse(raw);
    return new Set(Array.isArray(arr) ? arr.filter((n): n is number => typeof n === "number") : []);
  } catch {
    return new Set();
  }
}

function saveNumSet(key: string, set: Set<number>): void {
  try {
    localStorage.setItem(key, JSON.stringify(Array.from(set)));
  } catch {
    // ignore
  }
}

function syncBoardUrl(postId: number | null, query: string): void {
  try {
    const cur = new URL(window.location.href);
    const nextPath = postId ? `/compliance/board/${postId}` : "/compliance/board";
    const qs = new URLSearchParams();
    if (cur.searchParams.get("muse") === "1") qs.set("muse", "1");
    if (query.trim()) qs.set("q", query.trim());
    const search = qs.toString() ? `?${qs.toString()}` : "";
    window.history.replaceState({}, "", `${nextPath}${search}`);
  } catch {
    // ignore
  }
}

export function ExternalBoardPage({ user, savedCheckout, initialPostId, onNavigate }: ExternalBoardPageProps) {
  const [allPosts, setAllPosts] = useState<BoardPost[]>([]);
  const [posts, setPosts] = useState<BoardPost[]>([]);
  const [loading, setLoading] = useState(true);
  const [category, setCategory] = useState("すべて");
  const [statusFilter, setStatusFilter] = useState("すべて");
  const [sortBy, setSortBy] = useState("newest");
  const [query, setQuery] = useState(() => {
    try {
      return new URLSearchParams(window.location.search).get("q") || "";
    } catch {
      return "";
    }
  });
  const [page, setPage] = useState(1);

  // Selected thread view
  const [activePostId, setActivePostId] = useState<number | null>(initialPostId ?? null);
  const [threadPost, setThreadPost] = useState<BoardPost | null>(null);
  const [threadReplies, setThreadReplies] = useState<BoardReply[]>([]);
  const [loadingThread, setLoadingThread] = useState(false);

  // New post form state
  const [composeOpen, setComposeOpen] = useState(false);
  const [previewOpen, setPreviewOpen] = useState(false);
  const [newCategory, setNewCategory] = useState("");
  const [newTitle, setNewTitle] = useState("");
  const [newBody, setNewBody] = useState("");
  const [authorName, setAuthorName] = useState("");
  const [authorRole, setAuthorRole] = useState("お客様");
  const [deleteKey, setDeleteKey] = useState("");
  const [posting, setPosting] = useState(false);
  const [formMsg, setFormMsg] = useState("");

  // Reply form state
  const [replyAuthor, setReplyAuthor] = useState("");
  const [replyRole, setReplyRole] = useState("お客様");
  const [replyBody, setReplyBody] = useState("");
  const [replying, setReplying] = useState(false);
  const [replyError, setReplyError] = useState("");

  // Report & Delete UI state
  const [reportOpenForId, setReportOpenForId] = useState<number | null>(null);
  const [reportReason, setReportReason] = useState<string>(REPORT_REASONS[0]);
  const [reporting, setReporting] = useState(false);

  const [deleteConfirmId, setDeleteConfirmId] = useState<number | null>(null);
  const [deleteKeyInput, setDeleteKeyInput] = useState("");
  const [deleting, setDeleting] = useState(false);

  // Persistent upvoted & own-post tracking
  const [upvotedIds, setUpvotedIds] = useState<Set<number>>(() => loadNumSet(BOARD_UPVOTES_KEY));
  const [ownPostIds, setOwnPostIds] = useState<Set<number>>(() => loadNumSet(BOARD_OWN_POSTS_KEY));
  const [actionNotice, setActionNotice] = useState("");
  const [copiedPermalink, setCopiedPermalink] = useState(false);

  useEffect(() => {
    if (!user) {
      setAuthorName("");
      setReplyAuthor("");
      return;
    }
    const defaultName = (savedCheckout && !savedCheckout.locked ? savedCheckout.customerName : "") || user.name || "";
    if (defaultName) {
      if (!authorName) setAuthorName(defaultName);
      if (!replyAuthor) setReplyAuthor(defaultName);
    }
  }, [user, savedCheckout]);

  // Fetch unfiltered baseline once for category counts
  useEffect(() => {
    fetchBoardPosts({ sort: "newest" })
      .then((list) => setAllPosts(list))
      .catch(() => {});
  }, []);

  const loadPosts = async (cat = category, st = statusFilter, q = query, sort = sortBy) => {
    setLoading(true);
    try {
      const list = await fetchBoardPosts({ category: cat, status: st, q, sort });
      setPosts(list);
      setPage(1);
      if (list.length === 0) {
        setActivePostId(null);
        setThreadPost(null);
        setThreadReplies([]);
        syncBoardUrl(null, q);
      }
    } catch {
      // ignore
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadPosts(category, statusFilter, query, sortBy);
  }, [category, statusFilter, sortBy]);

  const openThread = async (postId: number, syncUrl = true) => {
    setActivePostId(postId);
    setLoadingThread(true);
    setActionNotice("");
    setReplyError("");
    setReportOpenForId(null);
    setDeleteConfirmId(null);
    if (syncUrl) syncBoardUrl(postId, query);
    try {
      const data = await fetchBoardThread(postId);
      setThreadPost(data.post);
      setThreadReplies(data.replies);
    } catch {
      setThreadPost(null);
      setThreadReplies([]);
    } finally {
      setLoadingThread(false);
    }
  };

  useEffect(() => {
    if (initialPostId && Number.isFinite(initialPostId)) {
      openThread(initialPostId, false);
    }
  }, [initialPostId]);

  const categoryCounts = useMemo(() => {
    const map: Record<string, number> = { すべて: allPosts.length };
    for (const p of allPosts) {
      map[p.category] = (map[p.category] || 0) + 1;
    }
    return map;
  }, [allPosts]);

  const totalPages = Math.max(1, Math.ceil(posts.length / POSTS_PER_PAGE));
  const pagedPosts = useMemo(() => {
    const start = (page - 1) * POSTS_PER_PAGE;
    return posts.slice(start, start + POSTS_PER_PAGE);
  }, [posts, page]);

  // Pin official replies first, preserving chronological order within each group
  const orderedReplies = useMemo(() => {
    const official = threadReplies.filter((r) => r.isOfficial);
    const community = threadReplies.filter((r) => !r.isOfficial);
    return [...official, ...community];
  }, [threadReplies]);

  const handleCreatePost = async (e: FormEvent) => {
    e.preventDefault();
    setFormMsg("");
    if (!newCategory) {
      setFormMsg("カテゴリーを選択してください。");
      document.getElementById("bd-cat")?.focus();
      return;
    }
    if (!authorName.trim()) {
      setFormMsg("表示名を入力してください。");
      document.getElementById("bd-author")?.focus();
      return;
    }
    if (!newTitle.trim() || newTitle.trim().length < 4) {
      setFormMsg("件名は4文字以上で入力してください。");
      document.getElementById("bd-title")?.focus();
      return;
    }
    if (!newBody.trim() || newBody.trim().length < 10) {
      setFormMsg("本文は10文字以上で入力してください。");
      document.getElementById("bd-body")?.focus();
      return;
    }
    if (deleteKey.trim() && (deleteKey.trim().length < 4 || deleteKey.trim().length > 20)) {
      setFormMsg("削除キーを設定する場合は4〜20文字の半角英数字で入力してください。");
      document.getElementById("bd-delkey")?.focus();
      return;
    }

    setPosting(true);
    try {
      const created = await createBoardPost({
        category: newCategory,
        title: newTitle.trim(),
        body: newBody.trim(),
        authorName: authorName.trim(),
        authorRole,
        deleteKey: deleteKey.trim() || undefined,
      });
      setOwnPostIds((prev) => {
        const next = new Set(prev).add(created.id);
        saveNumSet(BOARD_OWN_POSTS_KEY, next);
        return next;
      });
      setNewCategory("");
      setNewTitle("");
      setNewBody("");
      setDeleteKey("");
      setPreviewOpen(false);
      setComposeOpen(false);
      setActionNotice("社外掲示板へ新規スレッドを公開しました。");
      const freshAll = await fetchBoardPosts({ sort: "newest" });
      setAllPosts(freshAll);
      await loadPosts(category, statusFilter, query, sortBy);
      openThread(created.id);
    } catch (err) {
      setFormMsg(err instanceof Error ? err.message : "投稿に失敗しました。");
    } finally {
      setPosting(false);
    }
  };

  const handleReply = async (e: FormEvent) => {
    e.preventDefault();
    if (!activePostId) return;
    setReplyError("");
    if (!replyAuthor.trim()) {
      setReplyError("表示名を入力してください。");
      document.getElementById("rep-author")?.focus();
      return;
    }
    if (!replyBody.trim() || replyBody.trim().length < 2) {
      setReplyError("返信内容を入力してください。");
      document.getElementById("rep-body")?.focus();
      return;
    }
    setReplying(true);
    try {
      const reply = await replyBoardPost(activePostId, {
        authorName: replyAuthor.trim(),
        authorRole: replyRole,
        body: replyBody.trim(),
      });
      setThreadReplies((prev) => [...prev, reply]);
      setReplyBody("");
      setPosts((prev) =>
        prev.map((p) => (p.id === activePostId ? { ...p, replyCount: p.replyCount + 1 } : p))
      );
      setActionNotice("返信を投稿しました。");
    } catch (err) {
      setReplyError(err instanceof Error ? err.message : "返信に失敗しました。");
    } finally {
      setReplying(false);
    }
  };

  const handleQuoteReply = (author: string, text: string) => {
    const excerpt = text.trim().split("\n").slice(0, 2).join(" ").slice(0, 80);
    const quote = `> ${author} さんの投稿：\n> ${excerpt}${text.length > 80 ? "…" : ""}\n\n`;
    setReplyBody((prev) => (prev ? `${prev}\n${quote}` : quote));
    document.getElementById("rep-body")?.focus();
  };

  const handleUpvote = async (postId: number) => {
    if (upvotedIds.has(postId)) return;
    try {
      const next = await upvoteBoardPost(postId);
      setUpvotedIds((prev) => {
        const updated = new Set(prev).add(postId);
        saveNumSet(BOARD_UPVOTES_KEY, updated);
        return updated;
      });
      setPosts((prev) => prev.map((p) => (p.id === postId ? { ...p, upvotes: next } : p)));
      if (threadPost && threadPost.id === postId) {
        setThreadPost({ ...threadPost, upvotes: next });
      }
    } catch {
      setUpvotedIds((prev) => {
        const updated = new Set(prev).add(postId);
        saveNumSet(BOARD_UPVOTES_KEY, updated);
        return updated;
      });
    }
  };

  const handleSubmitReport = async (postId: number) => {
    if (ownPostIds.has(postId)) {
      setActionNotice("ご自身の投稿を通報することはできません。");
      setReportOpenForId(null);
      return;
    }
    setReporting(true);
    try {
      const res = await reportBoardPost(postId, reportReason);
      setActionNotice(res.message);
      setReportOpenForId(null);
    } catch (err) {
      setActionNotice(err instanceof Error ? err.message : "通報に失敗しました。");
    } finally {
      setReporting(false);
    }
  };

  const handleDeletePost = async (postId: number) => {
    setDeleting(true);
    try {
      await deleteBoardPostApi(postId, deleteKeyInput.trim() || undefined);
      setActionNotice("スレッドを削除しました。");
      setDeleteConfirmId(null);
      setDeleteKeyInput("");
      setActivePostId(null);
      setThreadPost(null);
      setThreadReplies([]);
      syncBoardUrl(null, query);
      const freshAll = await fetchBoardPosts({ sort: "newest" });
      setAllPosts(freshAll);
      await loadPosts(category, statusFilter, query, sortBy);
    } catch (err) {
      setActionNotice(err instanceof Error ? err.message : "投稿の削除に失敗しました。削除キーをご確認ください。");
    } finally {
      setDeleting(false);
    }
  };

  const handleCopyPermalink = (postId: number) => {
    const url = `${window.location.origin}/compliance/board/${postId}`;
    navigator.clipboard?.writeText(url).then(() => {
      setCopiedPermalink(true);
      window.setTimeout(() => setCopiedPermalink(false), 2000);
    });
  };

  const statusBadge = (status: BoardPost["status"]) => {
    if (status === "notice") return { text: "公式お知らせ", cls: "navy" };
    if (status === "resolved") return { text: "改善反映済", cls: "ok" };
    if (status === "answered") return { text: "公式回答済", cls: "info" };
    return { text: "受付中・議論中", cls: "neutral" };
  };

  const isThreadLocked = Boolean(threadPost && (threadPost.status === "notice" || threadPost.isLocked));

  return (
    <div className="container" style={{ paddingBottom: "4rem" }}>
      <nav className="breadcrumb" aria-label="パンくずリスト">
        <a
          href="/"
          onClick={(e) => {
            if (e.metaKey || e.ctrlKey || e.shiftKey || e.button !== 0) return;
            e.preventDefault();
            onNavigate("/");
          }}
        >
          オンラインストア
        </a>
        <span aria-hidden="true">/</span>
        <a
          href="/compliance/safety"
          onClick={(e) => {
            if (e.metaKey || e.ctrlKey || e.shiftKey || e.button !== 0) return;
            e.preventDefault();
            onNavigate("/compliance/safety");
          }}
        >
          コンプライアンス
        </a>
        <span aria-hidden="true">/</span>
        <span aria-current="page" style={{ color: "var(--ink-primary)", fontWeight: 700 }}>
          社外掲示板（公開情報共有ボード）
        </span>
      </nav>

      <header className="ec-panel" style={{ marginBottom: "1.25rem" }}>
        <div style={{ display: "flex", flexWrap: "wrap", justifyContent: "space-between", alignItems: "flex-start", gap: "1rem" }}>
          <div>
            <div className="eyebrow">COMPLIANCE — PUBLIC EXTERNAL NOTICE BOARD</div>
            <h1 className="section-title" style={{ marginTop: "0.2rem" }}>
              社外掲示板（公開ご意見・製品安全・改善ボード）
            </h1>
            <p style={{ maxWidth: "74ch", margin: "0.4rem 0 0", fontSize: "13.5px", color: "var(--ink-secondary)", lineHeight: 1.8 }}>
              お客様・法人取引先・外部ステークホルダーの皆様とMono FIELD担当部門が公開でやり取りできる社外掲示板です。製品安全の確認、サービス改善要望、新商品リクエストなどを投稿・閲覧・賛同投票いただけます。
              <br />
              <span style={{ fontSize: "12px", color: "var(--ink-muted)" }}>
                ※個人情報（ご住所・電話番号・メールアドレス・注文番号・カード番号等）は公開掲示板に書き込まないでください。個別注文のご相談は{" "}
                <a
                  href="/support"
                  onClick={(e) => {
                    if (e.metaKey || e.ctrlKey || e.shiftKey || e.button !== 0) return;
                    e.preventDefault();
                    onNavigate("/support");
                  }}
                  style={{ color: "var(--ec-link)", textDecoration: "underline" }}
                >
                  サポート窓口
                </a>{" "}
                をご利用ください。
              </span>
            </p>
          </div>
          <div style={{ display: "flex", gap: "0.55rem", flexWrap: "wrap" }}>
            <a
              href="/compliance/safety"
              className="btn btn-secondary btn-sm"
              onClick={(e) => {
                if (e.metaKey || e.ctrlKey || e.shiftKey || e.button !== 0) return;
                e.preventDefault();
                onNavigate("/compliance/safety");
              }}
            >
              製品安全への取り組み
            </a>
            <button
              type="button"
              id="board-compose-toggle-btn"
              className="btn btn-primary btn-sm"
              aria-expanded={composeOpen}
              onClick={() => setComposeOpen((prev) => !prev)}
            >
              {composeOpen ? "投稿フォームを閉じる" : "＋ 新規スレッドを投稿する"}
            </button>
          </div>
        </div>
      </header>

      {actionNotice && (
        <div className="alert-box success" role="status" style={{ marginBottom: "1rem" }}>
          {actionNotice}
        </div>
      )}

      {/* New Post Composer */}
      {composeOpen && (
        <form onSubmit={handleCreatePost} noValidate className="ec-panel" style={{ marginBottom: "1.25rem", borderColor: "var(--ec-navy)" }}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: "0.5rem", marginBottom: "0.85rem" }}>
            <h2 style={{ fontSize: "16px", fontWeight: 700, margin: 0 }}>社外掲示板へ新規スレッドを投稿する</h2>
            <button
              type="button"
              className="btn btn-ghost btn-sm"
              aria-pressed={previewOpen}
              onClick={() => setPreviewOpen((p) => !p)}
            >
              {previewOpen ? "編集画面へ戻る" : "公開プレビューを確認"}
            </button>
          </div>

          <div
            style={{
              marginBottom: "0.9rem",
              padding: "0.6rem 0.8rem",
              background: "var(--accent-amber-soft)",
              border: "1px solid #f0d59c",
              fontSize: "12px",
              color: "var(--ink-primary)",
            }}
          >
            <strong>公開投稿のご注意：</strong>
            投稿内容はインターネット上で公開されます。氏名フルネーム・住所・電話番号・注文番号・メールアドレス等の個人情報は記載しないでください。
          </div>

          {previewOpen ? (
            <div className="board-post-card" style={{ marginBottom: "1rem", background: "var(--bg-paper)" }}>
              <div style={{ display: "flex", gap: "0.4rem", marginBottom: "0.45rem" }}>
                <span className="ec-badge neutral">{newCategory || "カテゴリー未選択"}</span>
                <span className="ec-badge neutral">プレビュー</span>
              </div>
              <h3 style={{ margin: "0 0 0.35rem", fontSize: "16px" }}>{newTitle.trim() || "（件名未入力）"}</h3>
              <div style={{ fontSize: "12px", color: "var(--ink-muted)", marginBottom: "0.65rem" }}>
                投稿者：{authorName.trim() || "（未入力）"}（{authorRole}）
              </div>
              <p style={{ margin: 0, whiteSpace: "pre-line", fontSize: "13.5px", lineHeight: 1.75 }}>
                {newBody.trim() || "（本文未入力）"}
              </p>
            </div>
          ) : (
            <div className="form-grid">
              <div className="field">
                <label htmlFor="bd-cat">
                  カテゴリー <span className="req-badge">必須</span>
                </label>
                <select id="bd-cat" required value={newCategory} onChange={(e) => setNewCategory(e.target.value)}>
                  <option value="">カテゴリーを選択してください</option>
                  {POST_CATEGORIES.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
              </div>
              <div className="field">
                <label htmlFor="bd-role">投稿者区分</label>
                <select id="bd-role" value={authorRole} onChange={(e) => setAuthorRole(e.target.value)}>
                  <option value="お客様">お客様</option>
                  <option value="法人・取引先">法人・取引先</option>
                  <option value="外部ステークホルダー">外部ステークホルダー</option>
                </select>
              </div>
              <div className="field">
                <label htmlFor="bd-author">
                  表示名（ニックネーム・社名可） <span className="req-badge">必須</span>
                </label>
                <input
                  id="bd-author"
                  type="text"
                  required
                  maxLength={40}
                  placeholder="例：都内エンジニア / 株式会社〇〇 総務部"
                  value={authorName}
                  onChange={(e) => setAuthorName(e.target.value)}
                />
              </div>
              <div className="field">
                <label htmlFor="bd-delkey">削除キー（任意・4〜20文字）</label>
                <span className="field-hint">後からご自身で投稿を削除する際に使用できます</span>
                <input
                  id="bd-delkey"
                  type="password"
                  maxLength={20}
                  placeholder="未入力でも投稿可"
                  value={deleteKey}
                  onChange={(e) => setDeleteKey(e.target.value)}
                />
              </div>
              <div className="field field-full">
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline" }}>
                  <label htmlFor="bd-title">
                    件名 <span className="req-badge">必須</span>
                  </label>
                  <span className="mono" style={{ fontSize: "11.5px", color: "var(--ink-muted)" }}>
                    {newTitle.length} / 100文字
                  </span>
                </div>
                <input
                  id="bd-title"
                  type="text"
                  required
                  maxLength={100}
                  placeholder="ご意見・確認事項・リクエストの要点を入力（4〜100文字）"
                  value={newTitle}
                  onChange={(e) => setNewTitle(e.target.value)}
                />
              </div>
              <div className="field field-full">
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline" }}>
                  <label htmlFor="bd-body">
                    本文（公開されます） <span className="req-badge">必須</span>
                  </label>
                  <span className="mono" style={{ fontSize: "11.5px", color: "var(--ink-muted)" }}>
                    {newBody.length.toLocaleString("ja-JP")} / 2,000文字
                  </span>
                </div>
                <textarea
                  id="bd-body"
                  required
                  maxLength={2000}
                  rows={5}
                  placeholder="製品安全の確認点、改善してほしい機能、取り扱ってほしい商品などをご記入ください（10〜2,000文字・個人情報は含めないでください）。"
                  value={newBody}
                  onChange={(e) => setNewBody(e.target.value)}
                />
              </div>
            </div>
          )}

          {formMsg && (
            <div className="alert-box error" role="alert" style={{ marginTop: "0.75rem" }}>
              {formMsg}
            </div>
          )}
          <div style={{ marginTop: "0.9rem", display: "flex", justifyContent: "flex-end", gap: "0.55rem" }}>
            <button type="button" className="btn btn-secondary btn-sm" onClick={() => setComposeOpen(false)}>
              キャンセル
            </button>
            <button type="submit" className="btn btn-primary btn-sm" disabled={posting}>
              {posting ? "公開中..." : "掲示板に公開する"}
            </button>
          </div>
        </form>
      )}

      {/* Filter & Search Bar */}
      <div className="ec-panel" style={{ marginBottom: "1.25rem", padding: "0.95rem 1.1rem" }}>
        <div className="filter-pills" role="group" aria-label="掲示板カテゴリー絞り込み" style={{ marginBottom: "0.75rem" }}>
          {BOARD_CATEGORIES.map((c) => {
            const count = categoryCounts[c] ?? 0;
            return (
              <button
                key={c}
                type="button"
                className="filter-pill"
                aria-pressed={category === c}
                onClick={() => setCategory(c)}
              >
                {c}（{count}）
              </button>
            );
          })}
        </div>

        <div className="catalog-toolbar" style={{ marginBottom: 0, paddingTop: "0.75rem", paddingBottom: 0 }}>
          <div className="filter-pills" role="group" aria-label="ステータス絞り込み">
            {STATUS_FILTERS.map((sf) => (
              <button
                key={sf.value}
                type="button"
                className="filter-pill"
                aria-pressed={statusFilter === sf.value}
                onClick={() => setStatusFilter(sf.value)}
              >
                {sf.label}
              </button>
            ))}
          </div>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              syncBoardUrl(activePostId, query);
              loadPosts(category, statusFilter, query, sortBy);
            }}
            className="toolbar-controls"
          >
            <label htmlFor="bd-search" className="visually-hidden">
              掲示板を検索
            </label>
            <input
              id="bd-search"
              type="search"
              className="toolbar-input"
              placeholder="キーワード検索..."
              value={query}
              onChange={(e) => setQuery(e.target.value)}
            />
            <label htmlFor="bd-sort" className="visually-hidden">
              並び替え
            </label>
            <select id="bd-sort" className="toolbar-select" value={sortBy} onChange={(e) => setSortBy(e.target.value)}>
              <option value="newest">新着順</option>
              <option value="upvotes">賛同・参考になった順</option>
            </select>
            <button type="submit" className="btn btn-secondary btn-sm">
              検索
            </button>
            {(category !== "すべて" || statusFilter !== "すべて" || query.trim()) && (
              <button
                type="button"
                className="btn btn-ghost btn-sm"
                onClick={() => {
                  setCategory("すべて");
                  setStatusFilter("すべて");
                  setQuery("");
                  syncBoardUrl(null, "");
                  loadPosts("すべて", "すべて", "", sortBy);
                }}
              >
                リセット
              </button>
            )}
          </form>
        </div>
      </div>

      {/* Two-Column Split: Thread List + Active Thread Detail/Replies */}
      <div className="board-split-layout">
        <section aria-labelledby="board-list-heading" style={{ display: "flex", flexDirection: "column", gap: "0.75rem" }}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
            <h2 id="board-list-heading" style={{ margin: 0, fontSize: "14px", fontWeight: 700, color: "var(--ink-secondary)" }}>
              スレッド一覧（{posts.length} 件）
            </h2>
            {posts.length > POSTS_PER_PAGE && (
              <span className="mono" style={{ fontSize: "12px", color: "var(--ink-muted)" }}>
                ページ {page} / {totalPages}
              </span>
            )}
          </div>

          {loading ? (
            <div className="ec-panel" style={{ textAlign: "center", color: "var(--ink-muted)" }}>
              掲示板を読み込んでいます...
            </div>
          ) : posts.length === 0 ? (
            <div className="ec-panel" style={{ textAlign: "center", color: "var(--ink-secondary)" }}>
              <p style={{ margin: "0 0 0.75rem" }}>現在の絞り込み条件に一致する投稿はありません。</p>
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={() => {
                  setCategory("すべて");
                  setStatusFilter("すべて");
                  setQuery("");
                  loadPosts("すべて", "すべて", "", sortBy);
                }}
              >
                すべての投稿を表示する
              </button>
            </div>
          ) : (
            <>
              {pagedPosts.map((post) => {
                const badge = statusBadge(post.status);
                const selected = activePostId === post.id;
                const voted = upvotedIds.has(post.id);
                return (
                  <article key={post.id} className={`board-post-card ${selected ? "selected" : ""}`}>
                    <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", justifyContent: "space-between", gap: "0.4rem" }}>
                      <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: "0.4rem" }}>
                        {post.isPinned && <span className="ec-badge danger">固定</span>}
                        {post.isOfficial && <span className="ec-badge navy">Mono FIELD 公式</span>}
                        <span className="ec-badge neutral">{post.category}</span>
                        <span className={`ec-badge ${badge.cls}`}>{badge.text}</span>
                      </div>
                      <time className="mono" style={{ fontSize: "11.5px", color: "var(--ink-muted)" }}>
                        {formatJapaneseDateTime(post.createdAt)}
                      </time>
                    </div>

                    <h3 style={{ margin: "0.45rem 0 0.35rem", fontSize: "15px", fontWeight: 700 }}>
                      <a
                        href={`/compliance/board/${post.id}`}
                        className="board-title-btn"
                        style={{ display: "inline", textDecoration: selected ? "underline" : "none" }}
                        onClick={(e) => {
                          if (e.metaKey || e.ctrlKey || e.shiftKey || e.button !== 0) return;
                          e.preventDefault();
                          openThread(post.id);
                        }}
                      >
                        {post.title}
                      </a>
                    </h3>

                    <p style={{ margin: "0 0 0.65rem", fontSize: "13px", color: "var(--ink-secondary)", lineHeight: 1.65 }}>
                      {post.body.length > 130 ? `${post.body.slice(0, 130)}…` : post.body}
                    </p>

                    <div
                      style={{
                        display: "flex",
                        flexWrap: "wrap",
                        alignItems: "center",
                        justifyContent: "space-between",
                        gap: "0.5rem",
                        fontSize: "12px",
                        color: "var(--ink-muted)",
                      }}
                    >
                      <span>
                        投稿者：<strong>{post.authorName}</strong>（{post.authorRole}）
                      </span>
                      <div style={{ display: "flex", alignItems: "center", gap: "0.5rem" }}>
                        <button
                          type="button"
                          className={`helpful-btn ${voted ? "voted" : ""}`}
                          aria-pressed={voted}
                          aria-disabled={voted}
                          aria-label={`「${post.title}」に賛同する（現在${post.upvotes}件）`}
                          onClick={() => handleUpvote(post.id)}
                        >
                          {voted ? "賛同済" : "賛同・参考になった"} ({post.upvotes})
                        </button>
                        <button
                          type="button"
                          className="btn btn-secondary btn-sm"
                          aria-label={`「${post.title}」の詳細と返信（${post.replyCount}件）を開く`}
                          onClick={() => openThread(post.id)}
                        >
                          詳細・返信 ({post.replyCount})
                        </button>
                      </div>
                    </div>
                  </article>
                );
              })}

              {totalPages > 1 && (
                <div className="pagination-bar" style={{ marginTop: "0.5rem" }}>
                  <button
                    type="button"
                    className="btn btn-secondary btn-sm"
                    disabled={page <= 1}
                    onClick={() => setPage((p) => Math.max(1, p - 1))}
                  >
                    ← 前のページ
                  </button>
                  <div className="page-numbers">
                    {Array.from({ length: totalPages }, (_, i) => i + 1).map((pNum) => (
                      <button
                        key={pNum}
                        type="button"
                        className="page-btn"
                        aria-current={pNum === page ? "page" : undefined}
                        onClick={() => setPage(pNum)}
                      >
                        {pNum}
                      </button>
                    ))}
                  </div>
                  <button
                    type="button"
                    className="btn btn-secondary btn-sm"
                    disabled={page >= totalPages}
                    onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                  >
                    次のページ →
                  </button>
                </div>
              )}
            </>
          )}
        </section>

        {/* Thread Detail & Live Reply Panel */}
        <aside className="ec-panel board-thread-panel" aria-label="選択中のスレッド詳細">
          {!activePostId ? (
            <div style={{ padding: "2rem 0.5rem", textAlign: "center", color: "var(--ink-muted)", fontSize: "13.5px" }}>
              左側のスレッドをクリックすると、本文全文・Mono FIELD公式回答・返信一覧を表示し、その場で返信を投稿できます。
            </div>
          ) : loadingThread ? (
            <div style={{ padding: "2rem 0.5rem", textAlign: "center", color: "var(--ink-muted)" }}>
              スレッドを読み込んでいます...
            </div>
          ) : !threadPost ? (
            <div className="alert-box error">スレッドの取得に失敗しました（削除済みまたは存在しないスレッドです）。</div>
          ) : (
            <div>
              <div style={{ display: "flex", flexWrap: "wrap", justifyContent: "space-between", alignItems: "center", gap: "0.4rem", marginBottom: "0.5rem" }}>
                <div style={{ display: "flex", flexWrap: "wrap", gap: "0.4rem" }}>
                  {threadPost.isPinned && <span className="ec-badge danger">固定</span>}
                  {threadPost.isOfficial && <span className="ec-badge navy">Mono FIELD 公式</span>}
                  <span className="ec-badge neutral">{threadPost.category}</span>
                  <span className={`ec-badge ${statusBadge(threadPost.status).cls}`}>
                    {statusBadge(threadPost.status).text}
                  </span>
                </div>
                <button
                  type="button"
                  className="btn btn-ghost btn-sm"
                  onClick={() => handleCopyPermalink(threadPost.id)}
                >
                  {copiedPermalink ? "リンクをコピー済" : "URLをコピー"}
                </button>
              </div>

              <h2 style={{ fontSize: "17px", fontWeight: 700, margin: "0 0 0.45rem", lineHeight: 1.45 }}>
                {threadPost.title}
              </h2>
              <div style={{ fontSize: "12px", color: "var(--ink-muted)", marginBottom: "0.85rem" }}>
                {threadPost.authorName}（{threadPost.authorRole}） ／{" "}
                <span className="mono">{formatJapaneseDateTime(threadPost.createdAt)}</span>
              </div>
              <p style={{ margin: "0 0 1rem", fontSize: "13.5px", lineHeight: 1.8, whiteSpace: "pre-line", color: "var(--ink-primary)" }}>
                {threadPost.body}
              </p>

              <div
                style={{
                  display: "flex",
                  flexWrap: "wrap",
                  gap: "0.55rem",
                  paddingBottom: "1rem",
                  borderBottom: "1px solid var(--border-hairline)",
                  marginBottom: "1rem",
                }}
              >
                <button
                  type="button"
                  className={`helpful-btn ${upvotedIds.has(threadPost.id) ? "voted" : ""}`}
                  aria-pressed={upvotedIds.has(threadPost.id)}
                  aria-disabled={upvotedIds.has(threadPost.id)}
                  onClick={() => handleUpvote(threadPost.id)}
                >
                  {upvotedIds.has(threadPost.id) ? "賛同済" : "賛同・参考になった"} ({threadPost.upvotes})
                </button>

                {!threadPost.isOfficial && !ownPostIds.has(threadPost.id) && (
                  <button
                    type="button"
                    className="helpful-btn"
                    onClick={() => setReportOpenForId((cur) => (cur === threadPost.id ? null : threadPost.id))}
                  >
                    不適切な投稿を通報
                  </button>
                )}

                {!threadPost.isOfficial && (
                  <button
                    type="button"
                    className="helpful-btn"
                    onClick={() => setDeleteConfirmId((cur) => (cur === threadPost.id ? null : threadPost.id))}
                  >
                    投稿を削除
                  </button>
                )}
              </div>

              {/* Inline Report Confirmation Panel */}
              {reportOpenForId === threadPost.id && (
                <div className="checkout-card" style={{ marginBottom: "1rem", background: "var(--bg-paper)" }}>
                  <div style={{ fontWeight: 700, fontSize: "13px", marginBottom: "0.5rem" }}>
                    事務局への通報理由を選択してください
                  </div>
                  <div className="field" style={{ marginBottom: "0.65rem" }}>
                    <label htmlFor="bd-report-reason" className="visually-hidden">
                      通報理由
                    </label>
                    <select
                      id="bd-report-reason"
                      value={reportReason}
                      onChange={(e) => setReportReason(e.target.value)}
                    >
                      {REPORT_REASONS.map((r) => (
                        <option key={r} value={r}>
                          {r}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div style={{ display: "flex", gap: "0.5rem" }}>
                    <button
                      type="button"
                      className="btn btn-primary btn-sm"
                      disabled={reporting}
                      onClick={() => handleSubmitReport(threadPost.id)}
                    >
                      {reporting ? "送信中..." : "通報を送信する"}
                    </button>
                    <button
                      type="button"
                      className="btn btn-secondary btn-sm"
                      onClick={() => setReportOpenForId(null)}
                    >
                      キャンセル
                    </button>
                  </div>
                </div>
              )}

              {/* Inline Delete Confirmation Panel */}
              {deleteConfirmId === threadPost.id && (
                <div className="checkout-card" style={{ marginBottom: "1rem", background: "var(--accent-clay-soft)" }}>
                  <div style={{ fontWeight: 700, fontSize: "13px", marginBottom: "0.45rem", color: "var(--ec-red)" }}>
                    このスレッドを削除しますか？（削除後は復元できません）
                  </div>
                  <div className="field" style={{ marginBottom: "0.6rem" }}>
                    <label htmlFor="bd-del-confirm-key">投稿時に設定した削除キー</label>
                    <input
                      id="bd-del-confirm-key"
                      type="password"
                      placeholder="削除キーを入力（ログイン本人の場合は空欄可）"
                      value={deleteKeyInput}
                      onChange={(e) => setDeleteKeyInput(e.target.value)}
                    />
                  </div>
                  <div style={{ display: "flex", gap: "0.5rem" }}>
                    <button
                      type="button"
                      className="btn btn-primary btn-sm"
                      disabled={deleting}
                      onClick={() => handleDeletePost(threadPost.id)}
                    >
                      {deleting ? "削除中..." : "削除を確定する"}
                    </button>
                    <button
                      type="button"
                      className="btn btn-secondary btn-sm"
                      onClick={() => {
                        setDeleteConfirmId(null);
                        setDeleteKeyInput("");
                      }}
                    >
                      キャンセル
                    </button>
                  </div>
                </div>
              )}

              <h3 style={{ fontSize: "14px", fontWeight: 700, margin: "0 0 0.75rem" }}>
                回答・返信一覧（{orderedReplies.length} 件）
              </h3>
              {orderedReplies.length === 0 ? (
                <p style={{ fontSize: "12.5px", color: "var(--ink-muted)", margin: "0 0 1rem" }}>
                  まだ返信はありません。{!isThreadLocked && "最初のコメントを投稿できます。"}
                </p>
              ) : (
                <div style={{ display: "flex", flexDirection: "column", gap: "0.7rem", marginBottom: "1.2rem" }}>
                  {orderedReplies.map((r) => (
                    <div key={r.id} className={`board-reply-item ${r.isOfficial ? "official" : ""}`}>
                      <div
                        style={{
                          display: "flex",
                          justifyContent: "space-between",
                          flexWrap: "wrap",
                          gap: "0.35rem",
                          fontSize: "12px",
                          marginBottom: "0.3rem",
                        }}
                      >
                        <span>
                          {r.isOfficial && (
                            <span className="ec-badge navy" style={{ marginRight: "0.4rem" }}>
                              公式回答（上部固定）
                            </span>
                          )}
                          <strong>{r.authorName}</strong>（{r.authorRole}）
                        </span>
                        <time className="mono" style={{ color: "var(--ink-muted)" }}>
                          {formatJapaneseDateTime(r.createdAt)}
                        </time>
                      </div>
                      <p style={{ margin: "0 0 0.45rem", fontSize: "13px", lineHeight: 1.75, whiteSpace: "pre-line" }}>
                        {r.body}
                      </p>
                      {!isThreadLocked && (
                        <button
                          type="button"
                          className="btn btn-ghost btn-sm"
                          style={{ padding: "0.2rem 0.55rem", fontSize: "11.5px" }}
                          aria-label={`${r.authorName} さんの返信を引用して返信欄へ挿入`}
                          onClick={() => handleQuoteReply(r.authorName, r.body)}
                        >
                          引用返信
                        </button>
                      )}
                    </div>
                  ))}
                </div>
              )}

              {isThreadLocked ? (
                <div className="alert-box" style={{ fontSize: "12.5px", color: "var(--ink-secondary)" }}>
                  この公式お知らせスレッドは閲覧専用のため、新規返信は受け付けておりません。ご不明点やご質問は{" "}
                  <a
                    href="/support"
                    onClick={(e) => {
                      if (e.metaKey || e.ctrlKey || e.shiftKey || e.button !== 0) return;
                      e.preventDefault();
                      onNavigate("/support");
                    }}
                    style={{ color: "var(--ec-link)", textDecoration: "underline", fontWeight: 600 }}
                  >
                    お客様サポート窓口
                  </a>{" "}
                  または「＋ 新規スレッドを投稿する」をご利用ください。
                </div>
              ) : (
                <form onSubmit={handleReply} noValidate style={{ borderTop: "1px solid var(--border-hairline)", paddingTop: "0.95rem" }}>
                  <h4 style={{ fontSize: "13.5px", fontWeight: 700, margin: "0 0 0.6rem" }}>このスレッドへ返信する</h4>
                  {replyError && (
                    <div className="alert-box error" role="alert" style={{ marginBottom: "0.65rem" }}>
                      {replyError}
                    </div>
                  )}
                  <div className="form-grid" style={{ gap: "0.65rem" }}>
                    <div className="field">
                      <label htmlFor="rep-author">
                        表示名 <span className="req-badge">必須</span>
                      </label>
                      <input
                        id="rep-author"
                        type="text"
                        required
                        maxLength={40}
                        placeholder="ニックネーム等"
                        value={replyAuthor}
                        onChange={(e) => {
                          setReplyAuthor(e.target.value);
                          if (replyError) setReplyError("");
                        }}
                      />
                    </div>
                    <div className="field">
                      <label htmlFor="rep-role">区分</label>
                      <select id="rep-role" value={replyRole} onChange={(e) => setReplyRole(e.target.value)}>
                        <option value="お客様">お客様</option>
                        <option value="法人・取引先">法人・取引先</option>
                        <option value="外部ステークホルダー">外部ステークホルダー</option>
                      </select>
                    </div>
                    <div className="field field-full">
                      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline" }}>
                        <label htmlFor="rep-body">
                          返信内容 <span className="req-badge">必須</span>
                        </label>
                        <span className="mono" style={{ fontSize: "11px", color: "var(--ink-muted)" }}>
                          {replyBody.length.toLocaleString("ja-JP")} / 1,500文字
                        </span>
                      </div>
                      <textarea
                        id="rep-body"
                        required
                        maxLength={1500}
                        placeholder="ご意見・補足・ご質問をご記入ください（個人情報は記載しないでください）。"
                        value={replyBody}
                        onChange={(e) => {
                          setReplyBody(e.target.value);
                          if (replyError) setReplyError("");
                        }}
                      />
                    </div>
                  </div>
                  <div style={{ marginTop: "0.75rem" }}>
                    <button type="submit" className="btn btn-primary btn-sm" disabled={replying}>
                      {replying ? "送信中..." : "返信を投稿する"}
                    </button>
                  </div>
                </form>
              )}
            </div>
          )}
        </aside>
      </div>
    </div>
  );
}
