import { t } from "./langue";

const PANNES: Record<number, string> = {
  404: "Unknown event",
  429: "OpenSky quota reached, try again in a moment",
  502: "OpenSky is not answering",
  503: "The database is not answering",
};

export class ApiError extends Error {
  status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

async function get<T>(url: string): Promise<T> {
  const r = await fetch(url);
  if (!r.ok) {
    let msg = t(`Erreur ${r.status}`, PANNES[r.status] ?? `Error ${r.status}`);
    try {
      const body = await r.json();
      if (typeof body.detail === "string" && t(true, false)) msg = body.detail;
    } catch {
      /* pas de JSON */
    }
    throw new ApiError(r.status, msg);
  }
  return (await r.json()) as T;
}

export type Kind = "attente" | "tour" | "remise_des_gaz";
export type TrackPoint = [number, number, number, number | null]; // temps Unix, lat, lon, altitude (m)

export type EventItem = {
  id: number;
  flight_id: number;
  kind: Kind;
  airport: "IST" | "SAW";
  callsign: string;
  start: string;
  end: string;
  minutes: number;
  loops: number;
  direction: "gauche" | "droite" | null;
  alt_min: number | null;
  alt_max: number | null;
  lat: number | null;
  lon: number | null;
  runway?: string | null;
  landed_at?: string;
  track?: TrackPoint[] | null;
};

export type Metar = {
  wind_dir: number | null;
  wind_kt: number | null;
  gust_kt: number | null;
  visibility_m: number | null;
  crosswind_kt: number | null;
  thunder: boolean;
  raw: string;
  obs_time: string;
};

export type EventPage = EventItem & { icao24: string; other_events: EventItem[]; metar: Metar | null };

export type Aircraft = { icao24: string; callsign: string; lat: number; lon: number; alt: number | null; heading: number | null; speed: number | null };
export type Live = { time: string; aircraft: Aircraft[] };

export type Correlation = { key: string; label: string; hours_with: number; rate_with: number | null; rate_without: number | null };
export type Stats = {
  days: number;
  since: string;
  arrivals: number;
  events_by_kind: Record<Kind, number>;
  by_hour: Record<"IST" | "SAW", number[]>;
  peak: { hour: number; total: number; airport: "IST" | "SAW"; count: number; days: { date: string; count: number }[] } | null;
  days_list: { date: string; lost_minutes: Record<"IST" | "SAW", number>; arrivals: Record<"IST" | "SAW", number> }[];
  correlations: Correlation[];
  hours_observed: number;
  longest: EventItem[];
  today: { date: string; events: Record<"IST" | "SAW", number>; go_arounds: number; lost_minutes: number; busiest_hour: number | null };
};

export type Health = {
  ok: boolean;
  opensky: string;
  database: boolean;
  database_error?: string;
  collector?: { saved_at: string; polls: number; flights: number; events: number; aircraft?: number; last_error: string | null; final?: boolean };
};

export const api = {
  live: () => get<Live>("/api/live"),
  events: (hours: number, tracks = true) => get<EventItem[]>(`/api/events?hours=${hours}&with_tracks=${tracks}`),
  event: (id: string) => get<EventPage>(`/api/events/${encodeURIComponent(id)}`),
  stats: (days: number) => get<Stats>(`/api/stats?days=${days}`),
  health: () => get<Health>("/api/health"),
};
