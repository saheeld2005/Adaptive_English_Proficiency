// Small hand-drawn charts. Plain SVG and divs, no charting library needed.

// Vertical bars, one per item, e.g. learners active on each day. Every `labelEvery`-th
// label is printed underneath so 28 days still fit on a phone.
export function ColumnChart({ items, labelEvery = 1 }) {
  if (items.length === 0) {
    return <p className="py-10 text-center text-sm text-slate-500">No activity yet.</p>;
  }

  const height = 160;
  const max = Math.max(1, ...items.map((item) => item.value));

  return (
    <div>
      <div className="flex items-end gap-1" style={{ height }}>
        {items.map((item) => (
          <div
            key={item.label}
            title={`${item.label}: ${item.value}`}
            className="flex-1 rounded-t bg-brand-500"
            style={{ height: `${(item.value / max) * 100}%`, minHeight: item.value > 0 ? 2 : 0 }}
          />
        ))}
      </div>
      <div className="mt-1 flex gap-1 text-xs text-slate-500">
        {items.map((item, i) => (
          <span key={item.label} className="flex-1 whitespace-nowrap">
            {i % labelEvery === 0 ? item.label : ''}
          </span>
        ))}
      </div>
    </div>
  );
}

export function LineChart({ points }) {
  if (points.length === 0) {
    return <p className="py-10 text-center text-sm text-slate-500">No scores yet.</p>;
  }

  const width = 600;
  const height = 200;

  // Spread the points evenly across the width, and map score 0-100 to the height.
  const coords = points.map((point, i) => ({
    ...point,
    x: points.length === 1 ? width / 2 : (i / (points.length - 1)) * (width - 40) + 20,
    y: height - 20 - (point.score / 100) * (height - 40),
  }));

  const path = coords.map((p, i) => `${i === 0 ? 'M' : 'L'} ${p.x} ${p.y}`).join(' ');

  return (
    <div>
      <svg viewBox={`0 0 ${width} ${height}`} className="w-full">
        <path d={path} fill="none" stroke="#3b6fe0" strokeWidth="3" />
        {coords.map((p) => (
          <circle key={p.label} cx={p.x} cy={p.y} r="4" fill="#7c5cf0" />
        ))}
      </svg>
      <div className="flex justify-between text-center text-xs text-slate-500">
        {points.map((p) => (
          <span key={p.label}>
            {p.label}
            <span className="block font-semibold text-slate-700 dark:text-slate-200">{p.score}%</span>
          </span>
        ))}
      </div>
    </div>
  );
}

export function BarList({ items }) {
  if (items.length === 0) {
    return <p className="py-10 text-center text-sm text-slate-500">No skill data yet.</p>;
  }

  return (
    <div className="space-y-4">
      {items.map(({ skill, score }) => (
        <div key={skill}>
          <div className="mb-1 flex justify-between text-sm">
            <span className="font-medium">{skill}</span>
            <span className="text-slate-500">{score}%</span>
          </div>
          <div className="h-2 rounded-full bg-slate-200 dark:bg-slate-700">
            <div className="h-full rounded-full bg-brand-500" style={{ width: `${score}%` }} />
          </div>
        </div>
      ))}
    </div>
  );
}
