/* What the API answers.
   All times are UTC ISO 8601 with Z. Distances km, depths km, coordinates decimal degrees (S and W negative).
   `null` means BMKG has not published it. The API never fills a gap with a guess of its own. */

export type BmgId = string;  // inner id, "bmg2026yrvr"
export type WibId = string;  // alert id, "20261208080640" (WIB clock time). A strong quake can have two.

export interface Quake {
  /** Stable id for links: bmgId when known, else the newest wibId. */
  id: string;
  bmgId: BmgId | null;
  wibIds: WibId[];
  time: string;
  lat: number; lon: number;
  depth: number | null;
  mag: number | null;
  /** As published. English region ("Savu Sea") or BMKG's Indonesian text; `placeLang` says which. */
  place: string; placeLang: 'en' | 'id';
  /** true = BMKG status M (manual), false = A (automatic), null = not in BMKG's quake list. */
  reviewed: boolean | null;
  phases: number | null;
  /** BMKG's felt text, e.g. "III Cianjur, II Cipanas". */
  felt: string | null;
  /** Set while a tsunami message exists for this quake. `ended` is true for the closing message (PD-4). */
  tsunami: { subject: string; headline: string; ended: boolean } | null;
  /** When this service first saw the quake, and last saw it change. */
  firstSeen: string; updatedAt: string;
}

/** GET /v1/quakes?hours=168&minMag=0  newest first. Default 7 days. */
export interface QuakeList {
  seq: number; generatedAt: string;
  /** Every size is included since this moment, at most 31 days ago. Before it only M4.5 and up, or with an alert. */
  allSince: string | null;
  quakes: Quake[]; source: SourceStatus;
}

export interface SourceStatus {
  /** ok: last poll worked. late: no good answer for 30 s. down: none for 2 min. */
  state: 'ok' | 'late' | 'down';
  lastOkAt: string | null;
}

/** GET /v1/live  WebSocket. The server sends JSON text; clients send nothing but "ping" (answered "pong"). */
export type LiveMessage =
  | { type: 'hello'; seq: number; serverTime: string; source: SourceStatus }
  /** `changed` lists the fields that differ, so the page can say what BMKG revised. */
  | { type: 'quake'; seq: number; kind: 'new' | 'update'; quake: Quake; changed: (keyof Quake)[] }
  | { type: 'status'; source: SourceStatus };
/* seq grows by 1 per quake message. On reconnect or a gap, the page refetches /v1/quakes. */

/** GET /v1/quakes/{id}  id is a bmgId or a wibId. 404 with ApiError when unknown. */
export interface QuakeDetail {
  quake: Quake;
  alerts: Alert[];              // BMKG messages, newest first
  revisions: Revision[];        // oldest first, [] when none
  felt: FeltPlace[];            // parsed from the felt text, strongest first
  shaking: StationShaking[];    // BMKG reviewed station list, strongest first, [] when none
  focal: Focal | null;
  tensor: MomentTensor | null;
  images: DetailImage[];        // only files that exist
  narrativeHtml: string | null; // BMKG HTML, sanitised by the API to a small allowlist
  /** Without any stations until the service has read its lists, minutes after its first start. */
  seismographs?: Seismographs;
  /** Only present when some BMKG file could not be fetched: a null or empty part may then be our failure, not a gap
      in what BMKG published. Ask again after a few seconds. */
  incomplete?: true;
}

export interface Alert {
  wibId: WibId; subject: string; headline: string; description: string;
  instructions: string[]; area: string; potential: string | null; felt: string | null; sentAt: string | null;
}

export interface Revision {
  at: string; minutesAfter: number;
  lat: number | null; lon: number | null; depth: number | null;
  phases: number | null; magType: string | null; mag: number | null; magCount: number | null;
  manual: boolean;
}

export interface FeltPlace { lo: number; hi: number; places: string[] } // MMI 1-12

export interface StationShaking {
  code: string; name: string; lat: number; lon: number; km: number | null; mmi: number | null;
  pgaEw: number | null; pgaNs: number | null; pgaUd: number | null; // gal
  site: string | null;
}

export interface NodalPlane { strike: number; dip: number; rake: number }
export interface Focal { np1: NodalPlane; np2: NodalPlane; mw: number | null; depth: number | null }
export interface MomentTensor {
  np1: NodalPlane; np2: NodalPlane; mw: number | null; depth: number | null; stations: number | null;
  exponent: number; // components are in 10^exponent N·m
  mrr: number; mtt: number; mpp: number; mrt: number; mrp: number; mtp: number;
}

export interface DetailImage {
  kind: 'shakemap' | 'shakemap-print' | 'impact' | 'station-map' | 'station-list' | 'report' | 'focal' | 'tensor'
    | 'tsunami-warning' | 'tsunami-arrival' | 'tsunami-height';
  url: string; // straight to BMKG's bucket, never through this API
}

/** The 16 nearest with public recordings and the 3 nearest without, 25 km or more apart and at most 5,560 km away. */
export interface Seismographs {
  stations: Seismograph[]; // nearest first
  networks: Record<string, { name: string; doi?: string }>; // of those with public recordings, by the "II" of "II.KAPI"
}
/** How high a station stands, in metres, as its network publishes it. */
export interface Elevated { elevation?: number }
export interface Seismograph extends Elevated {
  code: string; // "II.KAPI", or "RNFM" for one of BMKG's
  name: string; lat: number; lon: number;
  /** Whether EarthScope hands out its recordings, and from which `location` ("" when it has none), channel BHZ. */
  publicData: boolean; location?: string;
}

/** GET /v1/quakes/{id}/arrivals  Separate because GFZ can take several seconds. */
export interface Arrivals {
  /** found: picks below. none: GFZ has nothing (yet). skipped: too small for GFZ. error: GFZ did not answer. */
  state: 'found' | 'none' | 'skipped' | 'error';
  gfzId: string | null;
  picks: { code: string; p: string | null; s: string | null; manual: boolean }[]; // BMKG/GEOFON stations only
}

/** GET /v1/stations  BMKG's stations, each where the newest of its sources puts it. `doubtful`: probably not there, as
    the town in its name is far away. Distances and times from there are wrong, so it is never the first or a nearest one. */
export interface Station extends Elevated { code: string; name: string; lat: number; lon: number; doubtful?: true }
export interface StationList { stations: Station[] }

/** GET /v1/station-history  How strongly each station has shaken before, for every station in one answer.
    From BMKG's reviewed station lists, which exist only for some quakes: a missing quake says nothing. */
export interface StationHistory {
  generatedAt: string;
  quakes: HistoryQuake[]; // one entry per real quake, newest first, however many alert ids it had
  /** Keyed by station code. Includes stations that are not in /v1/stations. */
  stations: Record<string, Omit<Station, 'code'> & { readings: HistoryReading[] }>;
}
export interface HistoryQuake {
  id: string; time: string; mag: number | null; depth: number | null; place: string; placeLang: 'en' | 'id';
  /** Whether /v1/quakes/{id} can open it. */
  open: boolean;
}
/** `quake` is the index in `quakes`. Newest first. pga is the largest of the three directions, in gal. */
export interface HistoryReading { quake: number; mmi: number | null; pga: number | null; km: number | null }

/** GET /v1/tsunamis  Every tsunami event in BMKG's warning messages, newest first, complete in one answer.
    One entry per real event: BMKG revises the origin time by a second or two and the place by some km between
    messages. Stored, so an event stays after it leaves BMKG's list. Refetch when a quake's `tsunami` changes. */
export interface TsunamiList { generatedAt: string; events: TsunamiEvent[] }
export interface TsunamiEvent {
  /** wibId of the oldest message we hold for it. Never changes. Any message's wibId also finds it. */
  id: WibId;
  /** What /v1/quakes/{id} can open, or null. */
  quakeId: string | null;
  /** active: the newest message is not a closing one and is under 24 h old. ended: the newest is BMKG's closing PD-4.
      unknown: not closed, and older than that. A new warning after a PD-4 makes it active again. */
  state: 'active' | 'ended' | 'unknown';
  /** From the newest message. */
  time: string; lat: number; lon: number; depth: number | null; mag: number | null;
  place: string; placeLang: 'en' | 'id';
  messages: TsunamiMessage[]; // newest first
  /** Those within 3 km of a gauge in the messages, and the one nearest to the earthquake, which comes first.
      None until the service has read its list. */
  openGauges?: OpenGauge[];
}
/** A tide gauge whose readings IOC hands out under this `code`. `sensors`: the best kind first. */
export interface OpenGauge { code: string; name: string; lat: number; lon: number; sensors: string[] }
export interface TsunamiMessage {
  wibId: WibId;
  /** "PD-1" first warning, "PD-2" update, "PD-3.x" seen at gauges, "PD-4" ended. As published. */
  stage: string;
  sentAt: string | null; headline: string; mag: number | null;
  /** This message's own epicentre, the red star on its maps. */
  lat: number; lon: number;
  /** Straight to BMKG's bucket (CORS *), null when the message names no file. */
  maps: { warning: string | null; arrival: string | null; height: string | null };
  zones: TsunamiZone[];
  gauges: TsunamiGauge[]; // highest first
}
/** awas: over 3 m, siaga: 0.5 to 3 m, waspada: under 0.5 m. `arrivalAt` is BMKG's forecast. */
export interface TsunamiZone { province: string; district: string; level: 'awas' | 'siaga' | 'waspada'; arrivalAt: string | null }
/** Measured at a tide gauge, metres. */
export interface TsunamiGauge { name: string; lat: number; lon: number; height: number; at: string | null }

/** GET /v1/health */
export interface Health {
  ok: boolean; source: SourceStatus;
  /** When each list of stations was last read, or found unchanged. null: not yet. */
  lists: Record<'stations' | 'registry' | 'seismographs' | 'streams' | 'gauges', string | null>;
  clients: number; seq: number;
}

/** Every non-2xx answer. */
export interface ApiError { error: { code: string; message: string } }
