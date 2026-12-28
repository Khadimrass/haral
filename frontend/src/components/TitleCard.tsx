import type { EventItem, Kind } from "../lib/api";
import { KIND } from "../lib/format";
import kanji from "../lib/kanji.json";
import { t } from "../lib/langue";

// Les termes de l'aviation japonaise : attente en vol, virage complet, remise des gaz.
// Tracés tirés de Dela Gothic One (licence SIL OFL), réduits aux dix caractères utiles.
const TITLE: Record<Kind, string> = { attente: "空中待機", tour: "旋回", remise_des_gaz: "着陸復行" };
const EM = 1000;

// Lignes de vitesse : des éclats d'encre qui partent du bord vers le centre
const RAYS = Array.from({ length: 56 }, (_, i) => {
  const a = (i / 56) * Math.PI * 2 + Math.sin(i * 12.9) * 0.05;
  const near = 40 + Math.abs(Math.sin(i * 7.3)) * 26;
  const w = 0.008 + Math.abs(Math.sin(i * 3.7)) * 0.018;
  const at = (r: number, b: number) => `${(100 + Math.cos(b) * r * 1.35).toFixed(1)} ${(50 + Math.sin(b) * r * 0.75).toFixed(1)}`;
  return `M${at(near, a)}L${at(120, a - w)}L${at(120, a + w)}Z`;
}).join("");

/** Décor : tout ce qu'il dit est déjà écrit dans la page. */
export function TitleCard({ e, color }: { e: EventItem; color: string }) {
  const text = [...TITLE[e.kind]];
  return (
    <div className="carton" aria-hidden="true" style={{ "--event": color } as React.CSSProperties}>
      <svg className="carton__lines" viewBox="0 0 200 100" preserveAspectRatio="none">
        <path d={RAYS} fill="#fff" />
      </svg>
      <div className="carton__band">
        <svg viewBox={`0 0 ${text.length * EM} ${EM}`} fill="currentColor">
          {text.map((c, i) => (
            <path key={c} transform={`translate(${i * EM} ${EM * 0.88}) scale(1 -1)`} d={kanji[c as keyof typeof kanji]} />
          ))}
        </svg>
        <span className="flex flex-col font-display leading-tight font-semibold">
          <span className="text-[16px] md:text-[21px]">{KIND[e.kind].label}</span>
          {e.loops > 0 && <span className="text-[14px] text-[#C9D2F2] md:text-[16px]">{e.loops === 1 ? t("1 tour complet", "1 full loop") : t(`${e.loops} tours complets`, `${e.loops} full loops`)}</span>}
        </span>
      </div>
    </div>
  );
}
