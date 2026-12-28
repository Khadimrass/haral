import type { TrackPoint } from "../lib/api";
import { num } from "../lib/format";
import { km } from "../lib/map";
import { t } from "../lib/langue";

/** Altitude selon la distance parcourue, la partie de l'événement en couleur. */
export function AltitudeChart({ track, start, end, color }: { track: TrackPoint[]; start: number; end: number; color: string }) {
  const W = 760;
  const H = 240;
  const L = 60;
  const B = 34;
  const dist = [0];
  for (let i = 1; i < track.length; i++) dist.push(dist[i - 1] + km(track[i - 1][1], track[i - 1][2], track[i][1], track[i][2]));
  const total = dist[dist.length - 1] || 1;
  const alts = track.map((q) => q[3]).filter((a): a is number => a != null);
  const top = Math.max(1000, Math.ceil(Math.max(...alts, 0) / 1000) * 1000);
  const x = (d: number) => L + (d / total) * (W - L - 12);
  const y = (a: number) => H - B - (a / top) * (H - B - 14);
  const line = (filter: (t: number) => boolean) =>
    track
      .map((q, i) => (q[3] != null && filter(q[0]) ? `${x(dist[i]).toFixed(1)},${y(q[3]).toFixed(1)}` : ""))
      .filter(Boolean)
      .join(" ");
  const ticksY = Array.from({ length: 5 }, (_, i) => Math.round((top / 4) * i));
  const stepX = total > 150 ? 50 : total > 60 ? 20 : 10;
  const ticksX = Array.from({ length: Math.floor(total / stepX) + 1 }, (_, i) => i * stepX);
  return (
    <svg role="img" aria-label={t(`Altitude selon la distance parcourue, de 0 à ${num(top)} mètres sur ${num(total)} kilomètres`, `Altitude against distance flown, from 0 to ${num(top)} metres over ${num(total)} kilometres`)} viewBox={`0 0 ${W} ${H}`} className="block h-auto w-full">
      <g fontFamily="JetBrains Mono, monospace" fontSize="12" fill="#4B526A">
        {ticksY.map((a) => (
          <g key={a}>
            <path d={`M${L} ${y(a)}H${W - 12}`} stroke="#DFE5F2" />
            <text x={L - 8} y={y(a) + 4} textAnchor="end">
              {num(a)}
            </text>
          </g>
        ))}
        {ticksX.map((d) => (
          <text key={d} x={x(d)} y={H - 10} textAnchor="middle">
            {d} km
          </text>
        ))}
      </g>
      <polyline points={line(() => true)} fill="none" stroke="#8A8FAA" strokeWidth="2" strokeLinejoin="round" />
      <polyline points={line((at) => at >= start && at <= end)} fill="none" stroke={color} strokeWidth="3.5" strokeLinejoin="round" />
    </svg>
  );
}
