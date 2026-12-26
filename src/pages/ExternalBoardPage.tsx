import { FormEvent, useEffect, useState } from "react";
import {
  createBoardPost,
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
  onNavigate: (path: string) => void;
}

const BOARD_CATEGORIES = [
  "すべて",
  "公式お知らせ・法令対応",
  "製品安全・品質報告",
  "サービス改善要望",
  "取扱商品リクエスト",
  "ご利用相談・情報共有",
];

const POST_CATEGORIES = BOARD_CATEGORIES.filter((c) => c !== "すべて" && c !== "公式お知らせ・法令対応");

export function ExternalBoardPage({ user, savedCheckout, onNavigate }: ExternalBoardPageProps) {
  const [posts, setPosts] = useState<BoardPost[]>([]);
  const [loading, setLoading] = useState(true);
  const [category, setCategory] = useState("すべて");
  const [sortBy, setSortBy] = useState("newest");
  const [query, setQuery] = useState("");

  // Selected thread view
  const [activePostId, setActivePostId] = useState<number | null>(null);
  const [threadPost, setThreadPost] = useState<BoardPost | null>(null);
  const [threadReplies, setThreadReplies] = useState<BoardReply[]>([]);
  const [loadingThread, setLoadingThread] = useState(false);

  // New post modal/form toggle
  const [composeOpen, setComposeOpen] = useState(false);
  const [newCategory, setNewCategory] = useState(POST_CATEGORIES[0]);
  const [newTitle, setNewTitle] = useState("");
  const [newBody, setNewBody] = useState("");
  const [authorName, setAuthorName] = useState("");
  const [authorRole, setAuthorRole] = useState("お客様");
  const [posting, setPosting] = useState(false);
  const [formMsg, setFormMsg] = useState("");

  // Reply form
  const [replyAuthor, setReplyAuthor] = useState("");
  const [replyRole, setReplyRole] = useState("お客様");
  const [replyBody, setReplyBody] = useState("");
  const [replying, setReplying] = useState(false);

  // Upvoted / reported tracking
  const [upvotedIds, setUpvotedIds] = useState<Set<number>>(new Set());
  const [actionNotice, setActionNotice] = useState("");

  useEffect(() => {
    const defaultName = savedCheckout?.customerName || user?.name || "";
    if (defaultName) {
      if (!authorName) setAuthorName(defaultName);
      if (!replyAuthor) setReplyAuthor(defaultName);
    }
  }, [user, savedCheckout]);

  const loadPosts = async (cat = category, q = query, sort = sortBy) => {
    setLoading(true);
    try {
      const list = await fetchBoardPosts({ category: cat, q, sort });
      setPosts(list);
    } catch {
      // ignore
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadPosts(category, query, sortBy);
  }, [category, sortBy]);

  const openThread = async (postId: number) => {
    setActivePostId(postId);
    setLoadingThread(true);
    setActionNotice("");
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

  const handleCreatePost = async (e: FormEvent) => {
    e.preventDefault();
    setPosting(true);
    setFormMsg("");
    try {
      const created = await createBoardPost({
        category: newCategory,
        title: newTitle.trim(),
        body: newBody.trim(),
        authorName: authorName.trim(),
        authorRole,
      });
      setNewTitle("");
      setNewBody("");
      setComposeOpen(false);
      setActionNotice("社外掲示板へ新規スレッドを公開しました。");
      await loadPosts(category, query, sortBy);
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
      setActionNotice(err instanceof Error ? err.message : "返信に失敗しました。");
    } finally {
      setReplying(false);
    }
  };

  const handleUpvote = async (postId: number) => {
    if (upvotedIds.has(postId)) return;
    try {
      const next = await upvoteBoardPost(postId);
      setUpvotedIds((prev) => new Set(prev).add(postId));
      setPosts((prev) => prev.map((p) => (p.id === postId ? { ...p, upvotes: next } : p)));
      if (threadPost && threadPost.id === postId) {
        setThreadPost({ ...threadPost, upvotes: next });
      }
    } catch {
      // ignore
    }
  };

  const handleReport = async (postId: number) => {
    try {
      const res = await reportBoardPost(postId);
      setActionNotice(res.message);
    } catch (err) {
      setActionNotice(err instanceof Error ? err.message : "通報に失敗しました。");
    }
  };

  const statusBadge = (status: BoardPost["status"]) => {
    if (status === "resolved") return { text: "改善反映済", cls: "ok" };
    if (status === "answered") return { text: "公式回答済", cls: "info" };
    return { text: "受付中・議論中", cls: "neutral" };
  };

  return (
    <div className="container" style={{ paddingBottom: "4rem" }}>
      <nav className="breadcrumb" aria-label="パンくずリスト">
        <button type="button" onClick={() => onNavigate("/")}>オンラインストア</button>
        <span aria-hidden="true">/</span>
        <span>コンプライアンス</span>
        <span aria-hidden="true">/</span>
        <span aria-current="page" style={{ color: "var(--ink-primary)", fontWeight: 700 }}>
          社外掲示板（公開情報共有ボード）
        </span>
      </nav>

      <header className="ec-panel" style={{ marginBottom: "1.25rem" }}>
        <div style={{ display: "flex", flexWrap: "wrap", justifyContent: "space-between", alignItems: "flex-start", gap: "1rem" }}>
          <div>
            <div className="eyebrow">COMPLIANCE — PUBLIC EXTERNAL NOTICE BOARD</div>
            <h1 className="section-title" style={{ marginTop: "0.2rem" }}>社外掲示板（公開ご意見・製品安全・改善ボード）</h1>
            <p style={{ maxWidth: "74ch", margin: "0.4rem 0 0", fontSize: "13.5px", color: "var(--ink-secondary)", lineHeight: 1.8 }}>
              お客様・法人取引先・外部ステークホルダーの皆様とMono FIELD担当部門が公開でやり取りできる社外掲示板です。製品安全の確認、サービス改善要望、新商品リクエストなどを自由に投稿・閲覧・賛同投票いただけます。
              <br />
              <span style={{ fontSize: "12px", color: "var(--ink-muted)" }}>
                ※個人情報（ご住所・お電話番号・注文番号・カード番号等）は公開掲示板に書き込まないでください。個別注文のご相談はサポート窓口をご利用ください。
              </span>
            </p>
          </div>
          <div style={{ display: "flex", gap: "0.55rem", flexWrap: "wrap" }}>
            <button type="button" className="btn btn-secondary btn-sm" onClick={() => onNavigate("/compliance/safety")}>
              製品安全への取り組み
            </button>
            <button
              type="button"
              id="board-compose-toggle-btn"
              className="btn btn-primary btn-sm"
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
        <form onSubmit={handleCreatePost} className="ec-panel" style={{ marginBottom: "1.25rem", borderColor: "var(--ec-navy)" }}>
          <h2 style={{ fontSize: "16px", fontWeight: 700, margin: "0 0 0.85rem" }}>社外掲示板へ新規スレッドを投稿する</h2>
          <div className="form-grid">
            <div className="field">
              <label htmlFor="bd-cat">カテゴリー <span className="req-badge">必須</span></label>
              <select id="bd-cat" value={newCategory} onChange={(e) => setNewCategory(e.target.value)}>
                {POST_CATEGORIES.map((c) => <option key={c} value={c}>{c}</option>)}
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
              <label htmlFor="bd-author">表示名（ニックネーム・社名可） <span className="req-badge">必須</span></label>
              <input
                id="bd-author"
                type="text"
                required
                maxLength={40}
                placeholder="例：山田 / 株式会社〇〇 総務部"
                value={authorName}
                onChange={(e) => setAuthorName(e.target.value)}
              />
            </div>
            <div className="field">
              <label htmlFor="bd-title">件名 <span className="req-badge">必須</span></label>
              <input
                id="bd-title"
                type="text"
                required
                maxLength={100}
                placeholder="ご意見・確認事項・リクエストの要点を入力"
                value={newTitle}
                onChange={(e) => setNewTitle(e.target.value)}
              />
            </div>
            <div className="field field-full">
              <label htmlFor="bd-body">本文（公開されます） <span className="req-badge">必須</span></label>
              <textarea
                id="bd-body"
                required
                maxLength={2000}
                placeholder="製品安全の確認点、改善してほしい機能、取り扱ってほしい商品などをご記入ください（個人情報は含めないでください）。"
                value={newBody}
                onChange={(e) => setNewBody(e.target.value)}
              />
            </div>
          </div>
          {formMsg && <div className="alert-box error" style={{ marginTop: "0.75rem" }}>{formMsg}</div>}
          <div style={{ marginTop: "0.9rem", display: "flex", justifyContent: "flex-end", gap: "0.55rem" }}>
            <button type="button" className="btn btn-secondary btn-sm" onClick={() => setComposeOpen(false)}>キャンセル</button>
            <button type="submit" className="btn btn-primary btn-sm" disabled={posting}>
              {posting ? "公開中..." : "掲示板に公開する"}
            </button>
          </div>
        </form>
      )}

      {/* Filter & Search Bar */}
      <div className="ec-panel" style={{ marginBottom: "1.25rem", padding: "0.9rem 1.1rem" }}>
        <div className="catalog-toolbar" style={{ marginBottom: 0 }}>
          <div className="filter-pills" role="group" aria-label="掲示板カテゴリー絞り込み">
            {BOARD_CATEGORIES.map((c) => (
              <button
                key={c}
                type="button"
                className="filter-pill"
                aria-pressed={category === c}
                onClick={() => setCategory(c)}
              >
                {c}
              </button>
            ))}
          </div>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              loadPosts(category, query, sortBy);
            }}
            className="toolbar-controls"
          >
            <label htmlFor="bd-search" className="visually-hidden">掲示板を検索</label>
            <input
              id="bd-search"
              type="search"
              className="toolbar-input"
              placeholder="キーワード検索..."
              value={query}
              onChange={(e) => setQuery(e.target.value)}
            />
            <label htmlFor="bd-sort" className="visually-hidden">並び替え</label>
            <select id="bd-sort" className="toolbar-select" value={sortBy} onChange={(e) => setSortBy(e.target.value)}>
              <option value="newest">新着順</option>
              <option value="upvotes">賛同・参考になった順</option>
            </select>
            <button type="submit" className="btn btn-secondary btn-sm">検索</button>
          </form>
        </div>
      </div>

      {/* Two-Column Split: Thread List + Active Thread Detail/Replies */}
      <div className="board-split-layout">
        <section aria-label="社外掲示板スレッド一覧" style={{ display: "flex", flexDirection: "column", gap: "0.75rem" }}>
          {loading ? (
            <div className="ec-panel" style={{ textAlign: "center", color: "var(--ink-muted)" }}>掲示板を読み込んでいます...</div>
          ) : posts.length === 0 ? (
            <div className="ec-panel" style={{ textAlign: "center", color: "var(--ink-muted)" }}>該当する投稿はありません。</div>
          ) : (
            posts.map((post) => {
              const badge = statusBadge(post.status);
              const selected = activePostId === post.id;
              return (
                <article
                  key={post.id}
                  className={`board-post-card ${selected ? "selected" : ""}`}
                >
                  <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", justifyContent: "space-between", gap: "0.4rem" }}>
                    <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: "0.4rem" }}>
                      {post.isPinned && <span className="ec-badge danger">固定</span>}
                      {post.isOfficial && <span className="ec-badge navy">公式</span>}
                      <span className="ec-badge neutral">{post.category}</span>
                      <span className={`ec-badge ${badge.cls}`}>{badge.text}</span>
                    </div>
                    <time className="mono" style={{ fontSize: "11.5px", color: "var(--ink-muted)" }}>
                      {formatJapaneseDateTime(post.createdAt)}
                    </time>
                  </div>

                  <h3 style={{ margin: "0.45rem 0 0.35rem", fontSize: "15px", fontWeight: 700 }}>
                    <button
                      type="button"
                      className="board-title-btn"
                      onClick={() => openThread(post.id)}
                    >
                      {post.title}
                    </button>
                  </h3>

                  <p style={{ margin: "0 0 0.65rem", fontSize: "13px", color: "var(--ink-secondary)", lineHeight: 1.65 }}>
                    {post.body.length > 130 ? `${post.body.slice(0, 130)}…` : post.body}
                  </p>

                  <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", justifyContent: "space-between", gap: "0.5rem", fontSize: "12px", color: "var(--ink-muted)" }}>
                    <span>
                      投稿者：<strong>{post.authorName}</strong>（{post.authorRole}）
                    </span>
                    <div style={{ display: "flex", alignItems: "center", gap: "0.5rem" }}>
                      <button
                        type="button"
                        className="helpful-btn"
                        disabled={upvotedIds.has(post.id)}
                        onClick={() => handleUpvote(post.id)}
                      >
                        賛同・参考になった ({post.upvotes})
                      </button>
                      <button
                        type="button"
                        className="btn btn-secondary btn-sm"
                        onClick={() => openThread(post.id)}
                      >
                        詳細・返信 ({post.replyCount})
                      </button>
                    </div>
                  </div>
                </article>
              );
            })
          )}
        </section>

        {/* Thread Detail & Live Reply Drawer/Panel */}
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
            <div className="alert-box error">スレッドの取得に失敗しました。</div>
          ) : (
            <div>
              <div style={{ display: "flex", flexWrap: "wrap", gap: "0.4rem", marginBottom: "0.5rem" }}>
                {threadPost.isOfficial && <span className="ec-badge navy">Mono FIELD 公式</span>}
                <span className="ec-badge neutral">{threadPost.category}</span>
                <span className={`ec-badge ${statusBadge(threadPost.status).cls}`}>
                  {statusBadge(threadPost.status).text}
                </span>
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

              <div style={{ display: "flex", gap: "0.55rem", paddingBottom: "1rem", borderBottom: "1px solid var(--border-hairline)", marginBottom: "1rem" }}>
                <button
                  type="button"
                  className="helpful-btn"
                  disabled={upvotedIds.has(threadPost.id)}
                  onClick={() => handleUpvote(threadPost.id)}
                >
                  賛同・参考になった ({threadPost.upvotes})
                </button>
                <button
                  type="button"
                  className="helpful-btn"
                  onClick={() => handleReport(threadPost.id)}
                >
                  不適切な投稿を通報
                </button>
              </div>

              <h3 style={{ fontSize: "14px", fontWeight: 700, margin: "0 0 0.75rem" }}>
                回答・返信一覧（{threadReplies.length} 件）
              </h3>
              {threadReplies.length === 0 ? (
                <p style={{ fontSize: "12.5px", color: "var(--ink-muted)", margin: "0 0 1rem" }}>
                  まだ返信はありません。最初のコメントを投稿できます。
                </p>
              ) : (
                <div style={{ display: "flex", flexDirection: "column", gap: "0.7rem", marginBottom: "1.2rem" }}>
                  {threadReplies.map((r) => (
                    <div key={r.id} className={`board-reply-item ${r.isOfficial ? "official" : ""}`}>
                      <div style={{ display: "flex", justifyContent: "space-between", flexWrap: "wrap", gap: "0.35rem", fontSize: "12px", marginBottom: "0.3rem" }}>
                        <span>
                          {r.isOfficial && <span className="ec-badge navy" style={{ marginRight: "0.4rem" }}>公式回答</span>}
                          <strong>{r.authorName}</strong>（{r.authorRole}）
                        </span>
                        <time className="mono" style={{ color: "var(--ink-muted)" }}>{formatJapaneseDateTime(r.createdAt)}</time>
                      </div>
                      <p style={{ margin: 0, fontSize: "13px", lineHeight: 1.75, whiteSpace: "pre-line" }}>{r.body}</p>
                    </div>
                  ))}
                </div>
              )}

              <form onSubmit={handleReply} style={{ borderTop: "1px solid var(--border-hairline)", paddingTop: "0.95rem" }}>
                <h4 style={{ fontSize: "13.5px", fontWeight: 700, margin: "0 0 0.6rem" }}>このスレッドへ返信する</h4>
                <div className="form-grid" style={{ gap: "0.65rem" }}>
                  <div className="field">
                    <label htmlFor="rep-author">表示名 <span className="req-badge">必須</span></label>
                    <input
                      id="rep-author"
                      type="text"
                      required
                      maxLength={40}
                      placeholder="ニックネーム等"
                      value={replyAuthor}
                      onChange={(e) => setReplyAuthor(e.target.value)}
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
                    <label htmlFor="rep-body">返信内容 <span className="req-badge">必須</span></label>
                    <textarea
                      id="rep-body"
                      required
                      maxLength={1500}
                      placeholder="ご意見・補足・ご質問をご記入ください。"
                      value={replyBody}
                      onChange={(e) => setReplyBody(e.target.value)}
                    />
                  </div>
                </div>
                <div style={{ marginTop: "0.75rem" }}>
                  <button type="submit" className="btn btn-primary btn-sm" disabled={replying}>
                    {replying ? "送信中..." : "返信を投稿する"}
                  </button>
                </div>
              </form>
            </div>
          )}
        </aside>
      </div>
    </div>
  );
}
