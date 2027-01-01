import { useMemo } from "react";
import type { Aircraft, EventItem } from "../lib/api";
import { KIND, num, time } from "../lib/format";
import { AIRPORTS, type Bounds, landPath, projector, runwayPath } from "../lib/map";
import { t } from "../lib/langue";

type Props = {
  bounds: Bounds;
  height: number;
  events?: EventItem[];
  aircraft?: Aircraft[];
  label: string;
  /** L'événement à mettre en avant : les autres traces et les avions s'effacent */
  highlight?: number;
  /** Dessine la trace dans le sens du vol, une fois */
  draw?: boolean;
  markers?: { lat: number; lon: number; text: string }[];
};

/** Carte SVG : mer, terres, pistes, traces des événements et avions en vol. */
export function MapView({ bounds, height, events = [], aircraft = [], label, highlight, draw = false, markers = [] }: Props) {
  const { p, width, kmPx } = useMemo(() => projector(bounds, height), [bounds, height]);
  const landD = useMemo(() => landPath(p), [p]);
  const rwD = useMemo(() => runwayPath(p), [p]);
  const scaleKm = width > 600 ? 20 : 10;
  return (
    <svg role="img" aria-label={label} viewBox={`0 0 ${width} ${height}`} className="block h-auto w-full bg-sea">
      <path d={landD} fill="#F5EBDD" stroke="#D9C3A3" strokeWidth="1" />
      <path d={rwD} stroke="#262B3D" strokeWidth="4" strokeLinecap="round" />
      {events.map((e) =>
        e.track && e.track.length > 1 ? (
          <polyline
            key={e.id}
            points={e.track.map((q) => p(q[1], q[2]).join(",")).join(" ")}
            fill="none"
            stroke={KIND[e.kind].color}
            strokeWidth={highlight === e.id ? 4 : e.kind === "attente" ? 3 : 2.2}
            strokeDasharray={e.kind === "tour" ? "7 4" : undefined}
            strokeLinejoin="round"
            pathLength={draw && e.kind !== "tour" ? 1 : undefined}
            className={draw && e.kind !== "tour" ? "flown" : "trace"}
            opacity={highlight === undefined || highlight === e.id ? 1 : 0.13}
          >
            <title>{`${e.callsign || t("Vol", "Flight")}${t(" : ", ": ")}${KIND[e.kind].label.toLowerCase()} ${t("à", "at")} ${time(e.start)}`}</title>
          </polyline>
        ) : null,
      )}
      {Object.entries(AIRPORTS).map(([code, a]) => {
        const [x, y] = p(a.label.lat, a.label.lon);
        return x > 0 && x < width && y > 0 && y < height ? (
          <text key={code} x={x + 10} y={y + 6} fontFamily="Sora, sans-serif" fontWeight="700" fontSize="16" fill="#262B3D" stroke="#F5EBDD" strokeWidth="4" paintOrder="stroke">
            {code}
          </text>
        ) : null;
      })}
      <g className="planes" opacity={highlight === undefined ? 1 : 0.21}>
        {aircraft.map((a) => {
          const [x, y] = p(a.lat, a.lon);
          if (x < 0 || y < 0 || x > width || y > height) return null;
          return (
            <g key={a.icao24} transform={`translate(${x} ${y}) rotate(${a.heading ?? 0})`}>
              <path d="M0 -7 L5 6 L0 3 L-5 6 Z" fill="#262B3D" />
              <title>{`${a.callsign || a.icao24}${a.alt != null ? `, ${num(a.alt)} m` : ""}`}</title>
            </g>
          );
        })}
      </g>
      {markers.map((m) => {
        const [x, y] = p(m.lat, m.lon);
        return (
          <g key={m.text}>
            <circle cx={x} cy={y} r="6" fill="#FFFFFF" stroke="#262B3D" strokeWidth="2.5" />
            <text x={x + 10} y={y - 8} fontFamily="JetBrains Mono, monospace" fontSize="13" fontWeight="600" fill="#262B3D">
              {m.text}
            </text>
          </g>
        );
      })}
      <g transform={`translate(20 ${height - 22})`}>
        <path d={`M0 0H${(scaleKm * kmPx).toFixed(0)}M0 -5V5M${(scaleKm * kmPx).toFixed(0)} -5V5`} stroke="#262B3D" strokeWidth="2" />
        <text x={scaleKm * kmPx + 8} y="5" fontFamily="JetBrains Mono, monospace" fontSize="12" fill="#262B3D">
          {scaleKm} km
        </text>
      </g>
    </svg>
  );
}

export function Legend({ live = true }: { live?: boolean }) {
  return (
    <ul className="m-0 flex list-none flex-wrap gap-x-3.25 gap-y-2 p-0 text-[14px]">
      <li className="flex items-center gap-2">
        <span className="h-1 w-6 bg-hold" />
        {KIND.attente.label}
      </li>
      <li className="flex items-center gap-2">
        <span className="w-6 border-t-[3px] border-dashed border-turn" />
        {KIND.tour.label}
      </li>
      <li className="flex items-center gap-2">
        <span className="h-[3px] w-6 bg-goaround" />
        {KIND.remise_des_gaz.label}
      </li>
      {live && (
        <li className="flex items-center gap-2">
          <svg width="12" height="14" viewBox="-6 -8 12 15" aria-hidden="true">
            <path d="M0 -7 L5 6 L0 3 L-5 6 Z" fill="#262B3D" />
          </svg>
          {t("Avion en vol maintenant", "Aircraft in the air now")}
        </li>
      )}
    </ul>
  );
}
