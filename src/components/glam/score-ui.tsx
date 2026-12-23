import { LEVEL_ACTION, type Level, type Score } from "@/lib/admin/score";

const TONE: Record<Level, string> = { A: "brass", B: "ink", C: "muted", D: "muted" };

export function LevelBadge({ level, score }: { level: Level; score?: number }) {
  return (
    <span className={`pro-badge pro-badge-${TONE[level]}`} title={LEVEL_ACTION[level]}>
      {level}
      {score == null ? "" : ` · ${score}`}
    </span>
  );
}

/** The score of one client with the detail of the points. */
export function ScorePanel({ score }: { score: Score }) {
  return (
    <section className="pro-panel">
      <h2 className="pro-h2">Score client</h2>
      <p>
        <LevelBadge level={score.level} /> <strong>{score.score} sur 100</strong> · {LEVEL_ACTION[score.level]}
      </p>
      <div className="pro-table-wrap">
        <table className="pro-table">
          <tbody>
            {score.parts.map((p) => (
              <tr key={p.label}>
                <td>{p.label}</td>
                <td>{p.why}</td>
                <td className="num">
                  {p.points} / {p.max}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}
