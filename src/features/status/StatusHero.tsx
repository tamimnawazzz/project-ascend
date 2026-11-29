import { formatDuration } from '@/features/focus/domain'
import type { StatusOverview } from './api'

/**
 * The one bold element of the Status screen: a rank crest and the level shown as a climb
 * along a ridge from this level's base to the next summit.
 */
export function StatusHero({ s, streak }: { s: StatusOverview; streak: number }) {
  const span = Math.max(1, s.next_level_xp - s.level_start_xp)
  const into = Math.max(0, s.total_xp - s.level_start_xp)
  const progress = Math.min(1, into / span)
  const toNext = s.next_level_xp - s.total_xp
  const toRank = s.next_rank ? s.next_rank.min_xp - s.total_xp : null

  // Ridge geometry (viewBox 0 0 400 120): the climber sits on the ridge at `progress`.
  const ridge =
    'M0 112 L40 96 L70 102 L110 78 L150 86 L200 58 L240 66 L290 38 L330 46 L372 14 L400 22'
  const points = [
    [0, 112],
    [40, 96],
    [70, 102],
    [110, 78],
    [150, 86],
    [200, 58],
    [240, 66],
    [290, 38],
    [330, 46],
    [372, 14],
  ] as const
  const x = progress * 372
  let y = 112
  for (let i = 1; i < points.length; i++) {
    const [x0, y0] = points[i - 1]!
    const [x1, y1] = points[i]!
    if (x <= x1) {
      y = y0 + ((x - x0) / (x1 - x0)) * (y1 - y0)
      break
    }
  }

  return (
    <section
      aria-labelledby="player-h"
      className="status-night relative overflow-hidden rounded-2xl p-5 text-(--night-ink) md:p-7"
    >
      <h1 id="player-h" className="sr-only">
        Status: level {s.level}, rank {s.rank.rank}
      </h1>
      {/* faint stars */}
      <svg
        aria-hidden
        className="pointer-events-none absolute inset-0 h-full w-full opacity-60"
        preserveAspectRatio="none"
      >
        {[
          [12, 18],
          [28, 8],
          [46, 22],
          [63, 12],
          [81, 26],
          [92, 9],
          [55, 40],
          [20, 48],
          [74, 44],
        ].map(([px, py], i) => (
          <circle
            key={i}
            cx={`${px}%`}
            cy={`${py}%`}
            r={i % 3 === 0 ? 1.4 : 0.9}
            fill="var(--night-ink)"
            opacity={0.5}
          />
        ))}
      </svg>

      <div className="relative grid items-center gap-6 md:grid-cols-[auto_1fr]">
        {/* Rank crest */}
        <div className="flex items-center gap-4 md:flex-col md:items-center md:gap-2">
          <div
            className="status-crest grid size-24 shrink-0 place-items-center md:size-32"
            aria-hidden
          >
            <span className="font-display text-5xl leading-none font-semibold text-(--night-gold) md:text-6xl">
              {s.rank.rank}
            </span>
          </div>
          <div className="md:text-center">
            <p className="font-display text-lg font-medium">{s.rank.title}</p>
            <p className="text-sm text-(--night-muted)">
              {toRank !== null && s.next_rank
                ? `${toRank.toLocaleString()} XP to rank ${s.next_rank.rank}`
                : 'Highest rank reached'}
            </p>
          </div>
        </div>

        {/* Level climb */}
        <div className="min-w-0">
          <div className="flex items-end justify-between gap-4">
            <p className="font-display leading-none">
              <span className="text-sm font-normal text-(--night-muted)">Level </span>
              <span className="text-5xl font-semibold tabular md:text-6xl">{s.level}</span>
            </p>
            <p className="text-right text-sm text-(--night-muted)">
              <span className="font-medium text-(--night-ink) tabular">
                {s.total_xp.toLocaleString()}
              </span>{' '}
              XP total
            </p>
          </div>

          <svg
            viewBox="0 0 400 120"
            className="mt-3 w-full"
            role="img"
            aria-label={`${Math.round(progress * 100)}% of the way to level ${s.level + 1}: ${into} of ${span} XP`}
          >
            <defs>
              <linearGradient id="ridge-fill" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="var(--night-violet)" stopOpacity="0.55" />
                <stop offset="100%" stopColor="var(--night-violet)" stopOpacity="0" />
              </linearGradient>
              <clipPath id="climbed">
                <rect x="0" y="0" width={x} height="120" />
              </clipPath>
            </defs>
            <path d={`${ridge} L400 120 L0 120 Z`} fill="url(#ridge-fill)" />
            <path
              d={ridge}
              fill="none"
              stroke="var(--night-line)"
              strokeWidth="2"
              strokeLinejoin="round"
            />
            <path
              d={ridge}
              fill="none"
              stroke="var(--night-gold)"
              strokeWidth="3"
              strokeLinejoin="round"
              clipPath="url(#climbed)"
            />
            {/* summit flag for the next level */}
            <line x1="372" y1="14" x2="372" y2="0" stroke="var(--night-muted)" strokeWidth="1.5" />
            <path d="M372 0 L386 4 L372 8 Z" fill="var(--night-muted)" />
            {/* climber */}
            <circle
              cx={x}
              cy={y}
              r="7"
              fill="var(--night-bg)"
              stroke="var(--night-gold)"
              strokeWidth="3"
            />
          </svg>

          <div className="mt-1 flex justify-between text-xs text-(--night-muted)">
            <span>Level {s.level}</span>
            <span>
              <span className="font-medium text-(--night-ink) tabular">
                {toNext.toLocaleString()} XP
              </span>{' '}
              to level {s.level + 1}
            </span>
          </div>
        </div>
      </div>

      <dl className="relative mt-6 grid grid-cols-3 gap-3 border-t border-(--night-line) pt-4 text-sm">
        <div>
          <dt className="text-(--night-muted)">Lifetime focus</dt>
          <dd className="mt-0.5 font-display text-lg tabular">
            {formatDuration(s.lifetime_focus_seconds)}
          </dd>
        </div>
        <div>
          <dt className="text-(--night-muted)">Focus streak</dt>
          <dd className="mt-0.5 font-display text-lg tabular">
            {streak} {streak === 1 ? 'day' : 'days'}
          </dd>
        </div>
        <div>
          <dt className="text-(--night-muted)">Achievements</dt>
          <dd className="mt-0.5 font-display text-lg tabular">
            {s.achievements.filter((a) => a.unlocked_at).length} / {s.achievements.length}
          </dd>
        </div>
      </dl>
    </section>
  )
}
