export interface ScoreBadgeProps {
  score: number;
  showLabel?: boolean;
}

export function getScoreTone(score: number): "success" | "warning" | "critical" {
  if (score >= 80) return "success";
  if (score >= 50) return "warning";
  return "critical";
}

export function ScoreBadge({ score, showLabel = false }: ScoreBadgeProps) {
  const tone = getScoreTone(score);
  const label = score >= 80 ? "Healthy" : score >= 50 ? "Fair" : "Needs work";

  return (
    <s-badge tone={tone}>
      {showLabel ? `${score}/100 · ${label}` : `${score} / 100`}
    </s-badge>
  );
}
