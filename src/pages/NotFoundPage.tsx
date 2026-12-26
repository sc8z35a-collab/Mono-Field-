interface NotFoundPageProps {
  path: string;
  onNavigate: (path: string) => void;
}

export function NotFoundPage({ path, onNavigate }: NotFoundPageProps) {
  return (
    <div className="container notfound-page">
      <div className="notfound-card">
        <p className="notfound-code">404 NOT FOUND</p>
        <h1 className="notfound-title">お探しのページが見つかりませんでした</h1>
        <p className="notfound-desc">
          ご指定のURL（<code>{path}</code>）は削除されたか、移動したか、URLに誤りがある可能性があります。
        </p>
        <div className="notfound-actions">
          <a
            href="/"
            className="btn-primary"
            onClick={(e) => {
              e.preventDefault();
              onNavigate("/");
            }}
          >
            トップページへ戻る
          </a>
          <a
            href="/ranking"
            className="btn-outline"
            onClick={(e) => {
              e.preventDefault();
              onNavigate("/ranking");
            }}
          >
            売れ筋ランキングを見る
          </a>
          <a
            href="/support"
            className="btn-outline"
            onClick={(e) => {
              e.preventDefault();
              onNavigate("/support");
            }}
          >
            ヘルプ・お問い合わせ
          </a>
        </div>
      </div>
    </div>
  );
}
