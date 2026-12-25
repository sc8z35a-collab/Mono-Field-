interface StarsProps {
  rating: number;
  size?: number;
}

export function Stars({ rating, size = 13 }: StarsProps) {
  const rounded = Math.round(rating * 2) / 2;
  const full = Math.floor(rounded);
  const half = rounded - full >= 0.5 ? 1 : 0;
  const empty = Math.max(0, 5 - full - half);

  return (
    <span
      className="stars"
      style={{ fontSize: `${size}px` }}
      aria-label={`5段階評価中 ${rating.toFixed(1)}`}
    >
      {"★".repeat(full)}
      {half ? "★" : ""}
      <span style={{ color: "#D4D0C5" }}>{"★".repeat(empty)}</span>
    </span>
  );
}
