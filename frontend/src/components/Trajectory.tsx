import { Component, type ReactNode, lazy, Suspense, useLayoutEffect, useMemo, useRef, useState } from "react";
import type { EventItem, TrackPoint } from "../lib/api";
import { covered, fillAltitudes, widen } from "../lib/flight3d";
import { KIND, time } from "../lib/format";
import { boundsOf } from "../lib/map";
import { H2 } from "./Layout";
import { MapView } from "./Map";
import { t } from "../lib/langue";

const Flight3D = lazy(() => import("./Flight3D"));

/** Si la partie 3D ne se charge pas, la carte plate prend sa place. */
class Guard extends Component<{ onFail: () => void; children: ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  componentDidCatch() {
    this.props.onFail();
  }
  render() {
    return this.state.failed ? null : this.props.children;
  }
}

export function Trajectory({ e, track, heading = <H2>{t("Trajectoire", "Flight path")}</H2> }: { e: EventItem; track: TrackPoint[]; heading?: ReactNode }) {
  const flat = useMemo(() => !fillAltitudes(track), [track]);
  const [failed, setFailed] = useState(false);
  const [view, setView] = useState<"relief" | "carte">("relief");
  const bounds = useMemo(() => covered(boundsOf(track.map((q) => ({ lat: q[1], lon: q[2] })), 0.05)), [track]);
  const relief = !flat && !failed;
  const label = t(`Trajectoire de ${e.callsign || "l'avion"}`, `Flight path of ${e.callsign || "the aircraft"}`);
  return (
    <section aria-label={t("Trajectoire", "Flight path")} className="overflow-hidden rounded-2xl border border-line">
      <div className="flex items-center justify-between gap-3.25 border-b border-line bg-white py-2 pr-2 pl-3.25 md:pl-5.25">
        {heading}
        {relief && (
          <div role="group" aria-label={t("Vue", "View")} className="flex flex-none rounded-xl border border-line p-0.75">
            {(["relief", "carte"] as const).map((v) => (
              <button key={v} type="button" aria-pressed={view === v} onClick={() => setView(v)} className="act min-h-11 min-w-13 cursor-pointer rounded-[9px] border-0 bg-transparent px-3.25 font-semibold text-slate hover:text-ink aria-pressed:bg-ink aria-pressed:text-white">
                {v === "relief" ? "3D" : t("Carte", "Map")}
              </button>
            ))}
          </div>
        )}
      </div>
      {relief && view === "relief" ? (
        <Guard onFail={() => setFailed(true)}>
          <Suspense fallback={<p role="status" className="m-0 grid h-[377px] md:h-[clamp(377px,62vh,610px)] place-items-center bg-sky text-slate">{t("Chargement de la vue 3D…", "Loading the 3D view…")}</p>}>
            <Flight3D
              track={track}
              bounds={bounds}
              start={Date.parse(e.start) / 1000}
              end={Date.parse(e.end) / 1000}
              color={KIND[e.kind].color}
              event={e}
              label={`${label} ${t("en", "in")} 3D`}
              onFail={() => setFailed(true)}
            />
          </Suspense>
        </Guard>
      ) : (
        <FlatMap e={e} track={track} label={label} />
      )}
      {failed && <p className="m-0 bg-white px-5.25 py-2 text-[14px] text-slate">{t("Ton navigateur ne peut pas afficher la vue 3D : voici la carte.", "Your browser cannot show the 3D view: here is the map.")}</p>}
    </section>
  );
}

/** La carte plate, élargie aux proportions de son cadre. */
function FlatMap({ e, track, label }: { e: EventItem; track: TrackPoint[]; label: string }) {
  const box = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState({ ratio: 1.6, height: 560 });
  useLayoutEffect(() => {
    const el = box.current!;
    const read = () => el.clientHeight && setSize({ ratio: el.clientWidth / el.clientHeight, height: el.clientHeight });
    read();
    if (typeof ResizeObserver === "undefined") return;
    const o = new ResizeObserver(read);
    o.observe(el);
    return () => o.disconnect();
  }, []);
  const bounds = useMemo(() => widen(covered(boundsOf(track.map((q) => ({ lat: q[1], lon: q[2] })))), size.ratio), [track, size.ratio]);
  const first = track[0];
  const last = track[track.length - 1];
  return (
    <div ref={box} className="h-[377px] md:h-[clamp(377px,62vh,610px)] overflow-hidden bg-sea">
      <MapView
        bounds={bounds}
        draw
        height={Math.round(size.height)}
        events={[{ ...e, track }]}
        label={label}
        markers={[
          { lat: first[1], lon: first[2], text: time(first[0]) },
          { lat: last[1], lon: last[2], text: time(last[0]) },
        ]}
      />
    </div>
  );
}
