import { useEffect, useRef, useState } from "react";
import type { EventItem, TrackPoint } from "../lib/api";
import { num, time } from "../lib/format";
import type { Bounds } from "../lib/map";
import { FlightScene, type Label } from "../lib/scene3d";
import { TitleCard } from "./TitleCard";
import { langue, t } from "../lib/langue";

type Props = {
  track: TrackPoint[];
  bounds: Bounds;
  start: number;
  end: number;
  color: string;
  event: EventItem;
  label: string;
  /** Appelé quand le navigateur ne sait pas afficher la 3D */
  onFail: () => void;
};

const ICON = { play: "M8 5.5v13l10.5-6.5Z", pause: "M7.5 5.5h3v13h-3zM13.5 5.5h3v13h-3z" };

/** Le vol en relief : l'avion refait sa trace, qu'on peut tourner, arrêter et remonter. */
export default function Flight3D({ track, bounds, start, end, color, event, label, onFail }: Props) {
  const l = langue();
  const box = useRef<HTMLDivElement>(null);
  const scene = useRef<FlightScene>(null);
  const slider = useRef<HTMLInputElement>(null);
  const clock = useRef<HTMLSpanElement>(null);
  const height = useRef<HTMLSpanElement>(null);
  const tags = useRef(new Map<string, HTMLSpanElement>());
  const fail = useRef(onFail);
  const [labels, setLabels] = useState<Label[]>([]);
  const [lift, setLift] = useState(0);
  const [state, setState] = useState<"playing" | "paused" | "done">("paused");
  const [follow, setFollow] = useState(false);
  const [card, setCard] = useState(0); // un numéro par passage : le carton se rejoue à chaque fois
  const [shown, setShown] = useState(false);

  useEffect(() => {
    const el = box.current!;
    const still = matchMedia("(prefers-reduced-motion: reduce)").matches;
    let s: FlightScene;
    let before = Infinity;
    try {
      s = new FlightScene({
        box: el,
        track,
        bounds,
        start,
        end,
        color,
        still,
        onMoment: (m) => {
          if (m.playing && before < start && m.t >= start) {
            setCard((n) => n + 1);
            setShown(true);
          }
          before = m.t;
          clock.current!.textContent = time(m.t);
          height.current!.textContent = `${num(m.alt)} m`;
          slider.current!.value = String(Math.round(m.progress * 1000));
          slider.current!.setAttribute("aria-valuetext", `${time(m.t)}, ${num(m.alt)} ${t("mètres", "metres")}`);
          setState(m.playing ? "playing" : m.progress >= 1 ? "done" : "paused");
          setFollow(m.following);
        },
        onLabels: (at) => {
          for (const [key, tag] of tags.current) {
            const p = at.get(key);
            tag.style.visibility = p ? "visible" : "hidden";
            // Trop près du bord gauche, le chiffre passe à droite de l'échelle
            if (p) tag.classList.toggle("is-flipped", p[0] * el.clientWidth < 72);
            if (p) tag.style.translate = `${(p[0] * el.clientWidth).toFixed(1)}px ${(p[1] * el.clientHeight).toFixed(1)}px`;
          }
        },
      });
    } catch {
      fail.current();
      return;
    }
    scene.current = s;
    setLabels(s.labels);
    setLift(s.lift);
    const size = new ResizeObserver(() => s.resize());
    size.observe(el);
    let begun = still;
    const seen = new IntersectionObserver(
      ([entry]) => {
        s.show(entry.isIntersecting);
        if (!begun && entry.intersectionRatio >= 0.4) {
          begun = true;
          s.play();
        }
      },
      { threshold: [0, 0.4] },
    );
    seen.observe(el);
    return () => {
      size.disconnect();
      seen.disconnect();
      s.dispose();
      scene.current = null;
    };
  }, [track, bounds, start, end, color, l]); // les hauteurs écrites dans la scène suivent la langue

  // Les repères sont posés après leur création : on redemande une image
  useEffect(() => scene.current?.resize(), [labels]);

  useEffect(() => {
    if (!shown) return;
    const id = setTimeout(() => setShown(false), 2600);
    return () => clearTimeout(id);
  }, [shown, card]);

  const drag = useRef<[number, number] | null>(null);
  const t0 = track[0][0];
  const span = track[track.length - 1][0] - t0;
  const pc = (t: number) => `${Math.min(100, Math.max(0, ((t - t0) / span) * 100)).toFixed(1)}%`;
  const verb = state === "playing" ? "Pause" : state === "done" ? t("Revoir le vol", "Replay the flight") : t("Lancer le vol", "Play the flight");

  return (
    <div className="flex flex-col">
      <div
        ref={box}
        role="img"
        aria-label={`${label}. ${t("Les flèches du clavier font tourner la vue.", "Arrow keys rotate the view.")}`}
        tabIndex={0}
        className="flight3d relative h-[377px] md:h-[clamp(377px,62vh,610px)] cursor-grab overflow-hidden bg-sky active:cursor-grabbing"
        onPointerDown={(ev) => {
          drag.current = [ev.clientX, ev.clientY];
          ev.currentTarget.setPointerCapture(ev.pointerId);
        }}
        onPointerMove={(ev) => {
          if (!drag.current) return;
          scene.current?.turn((ev.clientX - drag.current[0]) * 0.008, ev.pointerType === "touch" ? 0 : (ev.clientY - drag.current[1]) * 0.006);
          drag.current = [ev.clientX, ev.clientY];
        }}
        onPointerUp={() => (drag.current = null)}
        onPointerCancel={() => (drag.current = null)}
        onKeyDown={(ev) => {
          const by = { ArrowLeft: [-0.12, 0], ArrowRight: [0.12, 0], ArrowUp: [0, 0.08], ArrowDown: [0, -0.08] }[ev.key];
          if (!by) return;
          ev.preventDefault();
          scene.current?.turn(by[0], by[1]);
        }}
      >
        {labels.map((l) => (
          <span
            key={l.key}
            aria-hidden="true"
            ref={(el) => {
              if (el) tags.current.set(l.key, el);
              else tags.current.delete(l.key);
            }}
            className="pointer-events-none outlined invisible absolute top-0 left-0 whitespace-nowrap select-none"
          >
            <span className={l.kind === "airport" ? "absolute top-3.25 left-2 font-display text-[16px] font-bold" : "height3d absolute right-2 -translate-y-1/2 font-mono text-[13px] font-semibold"}>{l.text}</span>
          </span>
        ))}
        {shown && <TitleCard key={card} e={event} color={color} />}
      </div>
      <div className="flex flex-wrap items-center gap-x-3.25 gap-y-2 border-t border-line bg-white px-3.25 py-3.25 md:px-5.25">
        <button type="button" aria-label={verb} onClick={() => scene.current?.toggle()} className="act grid size-12 flex-none cursor-pointer place-items-center rounded-full border-0 bg-night text-white hover:bg-ink">
          <svg aria-hidden="true" width="24" height="24" viewBox="0 0 24 24" fill={state === "done" ? "none" : "currentColor"} stroke="currentColor" strokeWidth={state === "done" ? 2.2 : 0} strokeLinecap="round" strokeLinejoin="round">
            <path d={state === "playing" ? ICON.pause : state === "done" ? "M4.5 12a7.5 7.5 0 1 0 2.4-5.5M4.5 4.5v4h4" : ICON.play} />
          </svg>
        </button>
        <input
          ref={slider}
          type="range"
          min={0}
          max={1000}
          defaultValue={0}
          aria-label={t("Moment du vol", "Moment in the flight")}
          onChange={(ev) => scene.current?.seek(+ev.target.value / 1000)}
          className="seek min-w-0 flex-[1_1_144px]"
          style={{ "--event": color, "--from": pc(start), "--to": pc(end) } as React.CSSProperties}
        />
        <span className="font-mono text-[16px] font-semibold whitespace-nowrap tabular-nums">
          <span ref={clock} />
          <span ref={height} className="ml-3.25 inline-block min-w-[72px] text-right" />
        </span>
        <button
          type="button"
          aria-pressed={follow}
          onClick={() => scene.current?.follow(!follow)}
          className="act ml-auto min-h-12 cursor-pointer rounded-xl border-[1.5px] border-line bg-white px-3.25 font-semibold hover:border-ink aria-pressed:border-ink aria-pressed:bg-ink aria-pressed:text-white"
        >
          {t("Suivre l'avion", "Follow the plane")}
        </button>
      </div>
      <p className="m-0 bg-white px-3.25 pb-3.25 text-[14px] text-slate md:px-5.25">
        {t(`Fais glisser pour tourner autour du vol. Chaque montant vertical est une position reçue de l'avion. Altitude multipliée par ${lift || "…"}, avion agrandi. Le ciel suit l'heure du vol.`, `Drag to move around the flight. Each vertical post is a position received from the aircraft. Altitude multiplied by ${lift || "…"}, aircraft enlarged. The sky follows the time of the flight.`)}
      </p>
    </div>
  );
}
