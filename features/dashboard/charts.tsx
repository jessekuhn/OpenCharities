import type { DayFlow } from "./figures";

/** Horizontal bars, one hue, each with its value written next to it (so the list is its own data table). */
export function BarList({ rows, testId }: { rows: { key: string; label: string; detail?: string; cents: number; value: string }[]; testId: string }) {
  const max = Math.max(1, ...rows.map((r) => r.cents));
  return (
    <ul className="m-0 grid list-none gap-3 p-0" data-testid={testId}>
      {rows.map((r) => (
        <li key={r.key} className="grid gap-1" title={`${r.label}: ${r.value}`}>
          <span className="flex flex-wrap items-baseline justify-between gap-x-4 text-sm">
            <span>
              {r.label}
              {r.detail ? <span className="oc-muted"> · {r.detail}</span> : null}
            </span>
            <strong className="tabular-nums">{r.value}</strong>
          </span>
          <span className="oc-bar" aria-hidden="true">
            <span style={{ width: `${r.cents > 0 ? Math.max(1, (r.cents / max) * 100) : 0}%` }} />
          </span>
        </li>
      ))}
    </ul>
  );
}

const W = 440;
const H = 200;
const LEFT = 8;
const LABELS = 22;

/** Money in (up) and out (down) per day around one zero line, on one scale. */
export function FlowChart({ flow, labels }: { flow: readonly DayFlow[]; labels: { title: string; axis: { day: string; text: string }[]; tip: (f: DayFlow) => string } }) {
  const maxIn = Math.max(0, ...flow.map((f) => f.inCents));
  const maxOut = Math.max(0, ...flow.map((f) => f.outCents));
  const plot = H - LABELS - 16;
  const scale = plot / Math.max(1, maxIn + maxOut);
  const zero = 14 + maxIn * scale;
  const slot = (W - LEFT * 2) / flow.length;
  const bar = Math.min(20, slot - 8);
  return (
    <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={labels.title} className="oc-flow h-auto w-full" data-testid="flow-chart">
      {flow.map((f, i) => {
        const x = LEFT + i * slot + (slot - bar) / 2;
        const up = f.inCents > 0 ? Math.max(2, f.inCents * scale) : 0;
        const down = f.outCents > 0 ? Math.max(2, f.outCents * scale) : 0;
        return (
          <g key={f.day} className="oc-flow-day">
            <title>{labels.tip(f)}</title>
            <rect x={LEFT + i * slot} y={0} width={slot} height={H - LABELS} className="oc-flow-hit" />
            {up ? <path d={column(x, zero - 1, bar, -up)} className="oc-flow-in" /> : null}
            {down ? <path d={column(x, zero + 1, bar, down)} className="oc-flow-out" /> : null}
          </g>
        );
      })}
      <line x1={LEFT} x2={W - LEFT} y1={zero} y2={zero} className="oc-flow-zero" />
      {flow.map((f, i) => {
        const text = labels.axis.find((a) => a.day === f.day)?.text;
        return text ? (
          <text key={f.day} x={LEFT + (i + 0.5) * slot} y={H - 6} textAnchor="middle" className="oc-flow-label">
            {text}
          </text>
        ) : null;
      })}
    </svg>
  );
}

/** A column from the zero line with its far end rounded; negative heights go up. */
function column(x: number, y: number, w: number, h: number): string {
  const r = Math.min(4, Math.abs(h), w / 2) * Math.sign(h);
  const a = Math.abs(r);
  const sweep = h < 0 ? 1 : 0;
  return `M${x},${y} V${y + h - r} A${a},${a} 0 0 ${sweep} ${x + a},${y + h} H${x + w - a} A${a},${a} 0 0 ${sweep} ${x + w},${y + h - r} V${y} Z`;
}
