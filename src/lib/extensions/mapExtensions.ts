// AstroLina: web-based astrocartography for curious minds.
// Copyright (C) 2026 AstroLina <https://astrolina.org>
// SPDX-License-Identifier: AGPL-3.0-only
// Licensed under the GNU AGPL v3.0 with an additional attribution term under
// AGPL section 7(b). See the LICENSE and NOTICE files; this notice must be kept.

// Map-HUD extension registry — the seam that lets a feature attach a View-menu
// toggle and a floating HUD WITHOUT editing App.tsx or TopNav.tsx. Core features
// keep their own inline wiring; anything registered here is rendered IN ADDITION.
//
// This is the attach point for a downstream build that depends on this open
// core: such a feature is a folder that calls registerMapExtension({...}) at
// startup and ships its own HUD + label, touching no core file. Gating is built
// in: a 'gated' extension renders its HUD only when entitled — the menu hides it
// otherwise (no teaser). The open core ships no gating (every extension resolves to
// entitled).

import type { ReactNode } from 'react';
import type { FeatureCollection } from 'geojson';
import type { StoredChart } from '../chartLibrary';
import type {
  AngleProgression,
  OverlayMode,
  PrimaryRate,
  ProgAngleFrame,
  TransitFrame,
} from '../astro/timeline';
import type {
  PlanetName,
  NodeType,
  HouseSystem,
  CoordSystem,
  LineSystem,
} from '../ephemeris';
import type { ZodiacMode } from '../astro/ayanamsa';
import type { MinorRow } from '../minorBodies/status';
import type { MapInks } from '../lineInks';
import type { Theme } from '../theme';
import type { MapStyle } from '../themePalette';

/** The COMPLETE line set — every planet, line type, and family (natal angular + aspects +
 *  midpoints + parans + star lines + local space, and the active overlay's equivalents) — with the
 *  current visibility filters and Advanced toggles IGNORED. Built on demand by
 *  {@link MapExtensionContext.collectAllLines}. Families are generic FeatureCollections like the
 *  rest of the ctx linework (narrow at the boundary). Overlay families are null when no overlay. */
export interface AllLines {
  lines: FeatureCollection;
  angleLines: FeatureCollection;
  /** The chart's parans: ONE In Mundo set in every line system (Lina's ruling, 16 Nov 2026) —
   *  the bodies' true-sky positions at the celestial mapping (RA − GMST), so every row's
   *  `latitude`, `theta` and `intersectionLng` is the same whatever {@link lineSystem} the set
   *  was built in, and on Celestial · In Mundo it is where the drawn lines cross. EMPTY without
   *  a birth time. Likewise {@link overlayParans}, {@link minorParans} and
   *  {@link overlayMinorParans}. (2026-11-16) */
  parans: FeatureCollection;
  starLines: FeatureCollection;
  localSpace: FeatureCollection;
  overlayLines: FeatureCollection | null;
  overlayParans: FeatureCollection | null;
  overlayLocalSpace: FeatureCollection | null;
  /** The NATAL-frame auxiliary families, kept alongside the active-frame ones
   *  above. While an overlay is active the angleLines/starLines slots carry the
   *  overlay's aspect/midpoint and star lines — the one-frame rule — which is
   *  right for a consumer showing "what the map is on", and wrong for one that
   *  has to read the natal promise regardless of what the map is showing. Both
   *  are available, and neither has to be recomputed. The parans left the rule on
   *  2026-10-06: {@link parans} keeps the chart's beside an overlay, so `natalParans`
   *  now equals it; the slot stays for its readers. {@link overlayParans} is a synastry
   *  partner's or an eclipse's own set — a time overlay has none since that day. */
  natalAngleLines: FeatureCollection;
  natalParans: FeatureCollection;
  natalStarLines: FeatureCollection;
  /** Catalog minor-body angle lines (lib/minorBodies/), every line type, for the bodies
   *  the reader has switched on and that are loaded — "every catalog body" is unbounded,
   *  so this is the complete set of the ones in play. Features are `kind: 'minor'` and
   *  carry NO `planet` key (see lib/astro/minorLines.ts). OPTIONAL, and treated as EMPTY
   *  when absent: a consumer that builds its own AllLines without it (for a spotlight,
   *  say) reveals no catalog lines rather than falling back to the drawn ones. */
  minorLines?: FeatureCollection;
  /** The active overlay's catalog-body lines, every line type, tagged with the overlay's
   *  prefix (`tag`; Cyclo's are 'Tr' — catalog bodies ride its transiting side) and placed
   *  by the overlay's own rule: sampled at its instant, directed by its arc, or a composite
   *  partner's midpoints. Null with no overlay, exactly when {@link overlayLines} is.
   *  OPTIONAL, and treated as EMPTY when absent, for the reason {@link minorLines} is. */
  overlayMinorLines?: FeatureCollection | null;
  /** Catalog minor body × built-in body parans (lib/astro/parans.ts MinorParanProps:
   *  `kind: 'minor'`, the built-in side in `partner`, no `planet`/`planetA`/`planetB`),
   *  for the bodies in {@link minorLines}, paired with every built-in body, as {@link parans}
   *  pairs them. Generated only while the reader's "Parans with the planets" switch is in
   *  effect (MapExtensionContext.minorParansOn) and the chart has a birth time — In Mundo in
   *  every line system, as {@link parans} (2026-11-16). The chart's, beside an overlay too, as
   *  {@link parans} are since 2026-10-06 (a synastry partner's are {@link overlayMinorParans};
   *  a time overlay makes none).
   *  OPTIONAL, and treated as EMPTY when absent, for the reason {@link minorLines} is. */
  minorParans?: FeatureCollection;
  /** {@link minorParans}' overlay twin, tagged with the overlay's prefix, wherever the
   *  overlay's planet parans ({@link overlayParans}) are. OPTIONAL, and treated as EMPTY
   *  when absent. */
  overlayMinorParans?: FeatureCollection | null;
  /** {@link MapExtensionContext.skyHeld} as it was when this set was built: true when it
   *  was built for a geodetic map, so its local-space and fixed-star families are EMPTY and
   *  its angle lines carry no Vx/Avx — because those are held there, not because nothing is
   *  near. A listing reading this set prints the held line rather than its empty state.
   *  Derived from the line system only. NOT the parans since 2026-11-16: {@link parans},
   *  {@link overlayParans} and the catalog parans are the same In Mundo set on a geodetic map
   *  as on a celestial one. OPTIONAL, and read as false when absent: a consumer that builds
   *  its own AllLines (for a spotlight, say) holds nothing it didn't leave out itself.
   *  (2026-10-02) */
  skyHeld?: boolean;
  /** The line system the set was built in: the map's, from {@link MapExtensionContext.collectAllLines};
   *  the one asked for, from {@link MapExtensionContext.collectAllLinesFor}. OPTIONAL, and read as the
   *  map's ({@link MapExtensionContext.lineSystem}) when absent. (2026-10-20) */
  lineSystem?: LineSystem;
}

/** A point-and-radius "spotlight" on the linework — a neutral view treatment, not tied to any
 *  one feature: it dims the basemap and shows only the line features within `radiusKm` of
 *  `center`. A null `center` means "aiming" — dim + hide ALL lines; passing the whole object as
 *  null clears the spotlight (the normal map). Applied via {@link MapExtensionContext.setLineSpotlight}. */
export interface LineSpotlight {
  center: { lat: number; lng: number } | null;
  radiusKm: number;
  /** The full line set to reveal within the radius (from {@link MapExtensionContext.collectAllLines}),
   *  so the reveal shows EVERY line near the point regardless of the user's filters. When absent, the
   *  reveal falls back to the effective (currently-drawn) linework. Null/absent while aiming. */
  lines?: AllLines | null;
}

/**
 * A read-only snapshot of map/chart state plus action callbacks, handed to each
 * open HUD extension on render. Read state from here; change the app only through
 * the actions. The shape is intentionally generous and may grow as extensions
 * need more — treat additions as backward-compatible.
 */
export interface MapExtensionContext {
  /** The active chart AS DRAWN. While a birth time is being tried on
   *  ({@link timeHypothesis}) this carries that minute instead of the stored one,
   *  so a consumer reading it agrees with the map by default. Read
   *  {@link timeHypothesis} when the difference matters — a saved record and a
   *  guess are not the same kind of object, however alike they look once cast. */
  current: StoredChart | null;
  /** The active synastry partner chart, if a relationship overlay is in play; else null. */
  partner: StoredChart | null;
  /** The birth time currently being TRIED ON (minutes past local midnight), or null
   *  when the chart is drawn from its own record. Session-only and never persisted:
   *  the stored chart keeps whatever it said, including "unknown".
   *
   *  This exists for features that reason about a birth time nobody knows yet — the
   *  map can answer for a candidate minute without anything being written. It is
   *  cleared when the active chart changes and on reload. */
  timeHypothesis: number | null;
  /** Try a birth time on, or drop it with null — the write half of
   *  {@link timeHypothesis}.
   *
   *  Whatever calls this owns saying so. The header announces a provisional time
   *  on its own, but only while the coordinates readout is on screen, so a caller
   *  that can be used with it hidden must carry the disclosure too. It writes
   *  NOTHING to the chart: adopting a time is a separate, explicit act through the
   *  usual chart-writing channel. */
  setTimeHypothesis: (minutes: number | null) => void;
  jd: number;
  /** The current timeline instant (epoch ms) the overlay is set to (the value behind
   *  `setTargetDate`), so a HUD/overlay can capture or display "the moment on screen". */
  targetDate: number;
  pinned: { lat: number; lng: number } | null;
  pinnedLabel: string | null;
  /** Whether {@link pinnedLabel} names the pin where it stands now. False for a moment after the
   *  pin moves, while the sticky label still names the point before it: a consumer that STORES
   *  the name (a home set from the pin) waits for it or uses the coordinates. Absent reads as
   *  true. (2026-10-23) */
  pinnedLabelCurrent?: boolean;
  /** Set (or, with null, clear) the placed pin — the write half of {@link pinned}.
   *  Drives exactly the state the map's own place/remove gestures drive; the label
   *  ({@link pinnedLabel}) re-resolves the same way it does for a hand-placed pin — unless
   *  `label` is given: a pin placed FROM a named place (a saved pin) carries that name while
   *  it stands there (2026-10-22). */
  placePin: (point: { lat: number; lng: number } | null, label?: string) => void;
  visiblePlanets: ReadonlySet<PlanetName>;
  nodeType: NodeType;
  houseSystem: HouseSystem;
  /** Effective zodiac mode (Advanced ▸ Zodiac; 'tropical' unless Advanced is on),
   *  so a dated HUD can read its list in the chart's active zodiac. */
  zodiacMode: ZodiacMode;
  /** The two framing choices behind every line on the map: which mapping places an
   *  angle ({@link lineSystem}) and which position each body is placed by
   *  ({@link coordSystem}). `coordSystem` is EFFECTIVE — the geodetic mapping is
   *  zodiacal by construction, so it reads 'zodiaco' there whatever the stored
   *  preference says, exactly as the line generators see it.
   *
   *  A consumer that answers a question ABOUT a line — where it falls, when a body
   *  arrives on it — has to resolve it in the same frame the line was drawn in, or
   *  it describes a line the map isn't showing. In mundo a body's position carries
   *  its ecliptic latitude, so it reaches its degree and its meridian at different
   *  instants; in zodiaco the two coincide by construction. */
  coordSystem: CoordSystem;
  /** EFFECTIVE too: the geodetic mapping is the tropical zodiac laid on Earth's
   *  longitudes and has no sidereal variant, so a sidereal zodiac reports 'celestial'
   *  here whatever the stored preference says — exactly as the line generators see it.
   *  The preference itself is only masked, never rewritten. */
  lineSystem: LineSystem;
  /** Whether the map HOLDS what reads the sky's turning (lib/skyHold): true exactly when
   *  {@link lineSystem} is 'geodetic', derived from it alone and never stored —
   *  `skyHeldFor(ctx.lineSystem)` is the same value. A geodetic map lays the zodiac on
   *  Earth's longitudes and doesn't turn, so while this is true the held families are
   *  ABSENT from {@link lines}, {@link angleLines} and {@link minorLines} (no Vx/Avx),
   *  {@link localSpace}, {@link overlayLocalSpace}, {@link starParans}, {@link starLines}
   *  and {@link collectAllLines} — absent BECAUSE held, not because nothing is near.
   *
   *  So a surface that lists those families says so instead of printing its empty state:
   *  the core's SkyHeldNote (components/SkyHeldNote) carries the one sentence,
   *  settings.inert.skyHeld, with `openSettings('calc')` as its fix. Optional: read absent
   *  as false. (2026-10-02)
   *
   *  NOT the parans, since 2026-11-16 (Lina's ruling): {@link parans} and
   *  {@link overlayParans} are the chart's (and a kept overlay's) In Mundo set in every line
   *  system, drawn on a geodetic map exactly as on a celestial one, so a paran listing needs
   *  no held state. Nor the Sky Times band, which shows the same times in every line system. */
  skyHeld?: boolean;
  /** Which sidereal time a DATED overlay's lines are framed by: the natal chart's
   *  ('relative-to-natal') or the overlay moment's own ('transit-moment'). EFFECTIVE
   *  — a chart with no birth time has no natal frame to hold, and a return BORROWS the
   *  moment's own frame for as long as the map is on it, so either can report
   *  'transit-moment' whatever the stored preference says. On a geodetic map
   *  ({@link skyHeld}) it reads 'relative-to-natal' outright: that mapping keys off
   *  zodiacal longitude, a place's angles there come from its coordinates, and the
   *  control is held at Natal angles (2026-10-02).
   *
   *  This is the companion to {@link coordSystem} for anything that answers a
   *  question about an overlay line's TIMING. A consumer that resolves instants
   *  against the natal frame — "when does this body reach this place's relocated
   *  angle?" — is answering a different question from the map whenever this reads
   *  'transit-moment', and the two can be most of the globe apart. Read it and say
   *  so rather than let them disagree in silence. */
  transitFrame: TransitFrame;
  /** Set the overlay frame — the write half of {@link transitFrame}. Drives exactly
   *  the state the timeline bar's own control drives, so a consumer that has just
   *  disclosed a mismatch can offer to resolve it.
   *
   *  Calling it also CANCELS a returns borrow rather than being outranked by it: once a
   *  frame has been chosen deliberately, the app stops holding one on the reader's
   *  behalf. Without that, the offered fix would be refused by a hold the reader has no
   *  idea is there. */
  setTransitFrame: (frame: TransitFrame) => void;
  /** The PROGRESSED overlays' answer to the same question {@link transitFrame} asks of
   *  Transits: are the lines drawn against the birth chart's angles ('natal') or against
   *  angles advanced by the arc ('progressed')? The bar calls it `Angles`.
   *
   *  Under 'progressed' the map's whole frame is advanced off the natal RAMC — ~85° at
   *  age 85 — so a consumer resolving instants against the natal frame is answering a
   *  different question from the map, exactly as under 'transit-moment'. The difference
   *  worth knowing: this offset is FIXED, where the transit one sweeps ~15° an hour.
   *
   *  EFFECTIVE since 2026-10-02, on one condition: on a geodetic map ({@link skyHeld}) it
   *  reads 'natal', the control held at Natal angles as {@link transitFrame}'s is, while
   *  the stored preference waits for Celestial. The two other conditions that mask
   *  {@link transitFrame} cannot arise here, because a chart with no birth time has
   *  `overlayMode` masked away from the progressed techniques altogether (App.tsx's
   *  `overlayBlockedFor`) and there is no borrow on this control. A guard should still
   *  read the EFFECTIVE {@link overlayMode} beside it rather than a stored technique. */
  progAngleFrame: ProgAngleFrame;
  /** Set the progressed angle frame — the write half of {@link progAngleFrame}, and the
   *  counterpart to {@link setTransitFrame}. Note the two vocabularies differ and are
   *  not interchangeable: this takes 'natal', that one takes 'relative-to-natal'. */
  setProgAngleFrame: (frame: ProgAngleFrame) => void;
  /** How far the active overlay's drawn frame stands off the natal RAMC, in DEGREES —
   *  0 when it holds the natal frame. Derived from the layer the map is actually
   *  drawing, so a consumer disclosing a frame mismatch can tell the reader how far off
   *  they are instead of only that they are off. A number is more use than a warning.
   *
   *  Only meaningful where the frame itself moves: the progressed overlays under
   *  'progressed', and Transits under 'transit-moment'. Solar Arc holds the natal RAMC and
   *  moves the BODIES instead, so this reads 0 there. Primary Directions turn the frame by
   *  the arc, but that turn is the technique itself, which a dated list computes too, so
   *  it reads 0 there by name — and neither list ever parts company with the map. */
  frameOffsetDeg: number;
  /** Whether the night-side shading layer is on (Appearance ▸ Night Shade), so an
   *  extension drawing its own day/night treatment can follow the same switch. EFFECTIVE:
   *  false on a geodetic map ({@link skyHeld}), where the shade is held — the reader's
   *  switch is untouched underneath (2026-10-02). */
  nightShadeOn: boolean;
  overlayMode: OverlayMode;
  /** The Progressions/Directions settings the directed overlays advance by
   *  (angle/arc method, Primary-Directions rate + user rate), so an extension
   *  reading a directed overlay can reproduce its arc exactly.
   *
   *  RESOLVED, not raw: the bar splits this across two controls now — Solar Arc's `Arc`
   *  and the progressed overlays' `Angles` (whose "Natal angles" segment is what
   *  'mean-quotidian' means here) — and this is the single value the overlay builder
   *  reads, joined back together for the active mode. */
  angleProgression: AngleProgression;
  primaryRate: PrimaryRate;
  userPrimaryRate: number;
  /** Effective linework the map is actually drawing (promotion / eclipse-toggle
   *  resolved), so a report can never reference a line that isn't on screen.
   *  The built-in bodies only: catalog minor bodies' lines are in {@link minorLines},
   *  never here — a consumer that reads only this set must say so while
   *  {@link minorBodies} has any shown (CLAUDE.md rule 5). */
  lines: FeatureCollection;
  /** Effective drawn catalog minor-body lines (`kind: 'minor'`, keyed by `number`, no
   *  `planet` key) — drawn exactly when the natal planet lines are. While an overlay is
   *  promoted these are ITS catalog lines, tagged (`tag`), as {@link lines} then carries
   *  its planet lines. Absent in builds that predate catalog bodies; treat absent as
   *  empty. */
  minorLines?: FeatureCollection;
  /** Effective drawn catalog minor-body lines of an overlay drawn BESIDE the chart —
   *  {@link overlayLines}' catalog twin: the same `kind: 'minor'` features, tagged with the
   *  overlay's prefix (`tag`; Cyclo's are 'Tr'), placed by the overlay's own rule in its
   *  own frame. Null exactly when {@link overlayLines} is (no overlay on the map, or one
   *  promoted — its catalog lines are then {@link minorLines}); empty while it places none.
   *  Absent in builds that predate it; treat absent as null. */
  overlayMinorLines?: FeatureCollection | null;
  /** The reader's catalog minor bodies and what each is doing right now (shown, held,
   *  loading, outside its file's dates, …) — derived, never stored. At the same level
   *  as {@link minorLines}: a body whose lines that set doesn't carry (no chart, no birth
   *  time, an Angles filter showing none of the four angles, the eclipse clean-up) reads
   *  'undrawn', never 'shown'; the draw-only Natal Lines hide leaves it 'shown', as it
   *  leaves {@link lines} populated. While an overlay is promoted, `status` describes ITS
   *  catalog lines, which stand in for the chart's.
   *
   *  A row's `overlay` side ({@link MinorRow.overlay}) describes {@link overlayMinorLines}:
   *  present only while an overlay's catalog lines are drawn beside the chart's ('shown'
   *  where it placed the body, 'noData' where the body's file doesn't reach its instant),
   *  absent otherwise — never a statement about lines that aren't drawn either way. A body
   *  has lines on the map when either side reads 'shown' (minorRowHasLines in
   *  lib/minorBodies/status). A surface that doesn't include catalog bodies checks that
   *  and, if any has, says it isn't counting them. */
  minorBodies?: readonly MinorRow[];
  /** Whether the reader's "Parans with the planets" switch (the Minor bodies window) is in
   *  effect: switched on, and not held — it is held while the map's parans are (Parans off,
   *  or a time overlay standing in for the chart; not the sky hold since 2026-11-16, the
   *  parans being In Mundo in every line system). DERIVED,
   *  never the stored switch. A surface that builds a frame of its own (not from
   *  {@link collectAllLines}, whose AllLines.minorParans already follows it) reads this to
   *  pair the reader's catalog bodies with that frame's planets. Absent in builds that predate it; treat absent as false. */
  minorParansOn?: boolean;
  /** The palette's LINE colours (lib/lineInks MapInks) — the ones {@link collectAllLines}
   *  inks its set in, and that {@link linesStamp} keys on: COMMITTED, so while a Custom
   *  theme's editor is open they move once a gesture has settled, never per input. A surface
   *  colouring something of its own as a line is drawn reads it here rather than from the
   *  lib/theme tables, which describe the built-in themes only: a catalog body is
   *  `inks.minorOf(n)`, a body's map line `inks.planet[p]`, the fixed stars `inks.star`. For
   *  a built-in theme every value is the table's own. (2026-10-06) */
  inks: MapInks;
  /** The basemap as the map draws it, so a second map an extension runs can show the same
   *  ground: `styleUrl` the served vector style it loads (lib/theme BASEMAP_STYLE_URLS, for
   *  the map the palette chose), null for the Outline map, which loads none — a coastline
   *  sheet has no streets or buildings to show; `theme` the base theme; `paint` the palette's
   *  paint over the served style, for components/Map/basemapStyle applyBasemapPaint; and
   *  `detail` the reader's Roads, Rivers and Labels switches, for its applyDetailToggles (that
   *  function's DetailToggles less the whole-basemap blank, which is a capture treatment of
   *  this map alone, and typed here so this module stays free of component types).
   *
   *  On the map's own channel: while a Custom theme's editor is open it follows commits at
   *  the map's pace, never the editor's input-rate preview. The URL is the ONLINE answer —
   *  with no connection the map draws its offline outline instead, and a second map learns
   *  that by trying. Read only: the switches are the Details section's to change. Optional:
   *  read absent as unknown. (2026-10-11) */
  basemap?: {
    styleUrl: string | null;
    theme: Theme;
    paint: MapStyle['basemapPaint'];
    detail: { showRoads: boolean; showRivers: boolean; showLabels: boolean };
  };
  angleLines: FeatureCollection;
  /** The drawn parans, filtered as drawn: the chart's ONE In Mundo set in every line system
   *  and projection (AllLines.parans says how; 2026-11-16). */
  parans: FeatureCollection;
  /** Fixed-star × planet parans (the Brady-school list). Computed but never drawn
   *  as map lines — provided for HUDs/readers that present the per-location list.
   *  Empty unless the Fixed Stars layer is on (so empty on a geodetic map, where the fixed
   *  stars are held); In Mundo, as {@link parans}, on either projection. */
  starParans: FeatureCollection;
  overlayLines: FeatureCollection | null;
  overlayParans: FeatureCollection | null;
  /** Effective drawn local-space lines (great circles from the chart's origin), with any active
   *  line spotlight already applied. Empty unless the Local Space view is on. */
  localSpace: FeatureCollection;
  /** The point the chart's local-space lines radiate from, RESOLVED: the origin the reader
   *  chose — the placed pin, the chart's home, or a registered anchor
   *  (lib/extensions/localSpaceAnchors) — or the birthplace whenever that choice has nothing
   *  to give (no pin placed, no home set, an anchor unset). `kind` names the one that
   *  ANSWERED — 'pin', 'home', 'birthplace' or the anchor's id — so a pin chosen with none
   *  placed reads 'birthplace'. Derived, never stored; null only with no chart.
   *
   *  Always the origin of {@link collectAllLines}' `localSpace`, and of {@link localSpace}
   *  whenever that is the chart's own set — but not while an overlay is promoted to stand in
   *  for the chart: {@link localSpace} then carries the overlay's own, cast from the overlay's
   *  origin (the chart's birthplace, or a synastry partner's). A consumer pairing this point
   *  with a set of lines takes the complete set's while one is promoted.
   *
   *  Named rather than read off a line's first coordinate, which exists only while there are
   *  lines and can't say which origin it is. Present whether or not the Local Space view is
   *  on, and on a timeless chart or a geodetic map ({@link skyHeld}), where there are no lines
   *  to go with it — so ask the lines, not this, whether anything is drawn. Optional: read
   *  absent as unknown. (2026-10-11) */
  localSpaceOrigin?: { lat: number; lng: number; kind: string } | null;
  /** Effective drawn fixed-star lines (star MC/IC/ASC/DSC) — distinct from the report-only
   *  `starParans` above, which never draw as map lines. Empty unless the Fixed Stars layer is on. */
  starLines: FeatureCollection;
  /** The active overlay's local-space lines, if any (null when no overlay, or none drawn). */
  overlayLocalSpace: FeatureCollection | null;
  /** Fly the map camera to a point. */
  flyTo: (lat: number, lng: number, zoom?: number) => void;
  /** Mark where a camera jump was aimed, so arriving somewhere is attributable.
   *  Pair it with {@link flyTo} when the destination is a PRECISE point: the
   *  basemap draws and names a settlement on its own, but a street address or a
   *  bare coordinate arrives on tiles that name nothing, and the camera does not
   *  even centre exactly on the target. `label` names the spot on a chip that
   *  fades once read; the mark itself stays until the next jump, until the view
   *  is sent back, or until this is called with null.
   *
   *  Don't use it for an area (a region or country centroid): a dot in a field
   *  captioned with the country's name asserts a precision that isn't there. */
  markArrival: (point: { lat: number; lng: number } | null, label?: string) => void;
  /** Set the timeline to an instant (epoch milliseconds).
   *
   *  This is the reader MOVING, so it also ends a returns borrow: while the map is on a
   *  return its frame is held on that return's own moment, and carrying that frame off to
   *  an unrelated instant would draw a map framed on a moment the reader has left. Jumping
   *  to a row, a marker or a date all go through here and all behave the same way. */
  setTargetDate: (epochMs: number) => void;
  /** Switch the active time-overlay mode (e.g. start a transits overlay). */
  setOverlayMode: (mode: OverlayMode) => void;
  /** The Local Space window's three display switches, as the reader set them — `inbound`
   *  (the reciprocal half of each line), `compass` (the compass at the origin) and `degrees`
   *  (each line's bearing on its label) — so a surface drawing local space its own way can
   *  follow the same choices rather than keep copies of them. Read-only: the switches stay
   *  the window's own controls (CLAUDE.md rule 1). OPTIONAL; absent reads as all shown.
   *  (2026-10-12) */
  localSpaceDisplay?: { inbound: boolean; compass: boolean; degrees: boolean };
  /** Set the Local Space origin choice — the write half of the Local Space window's origin
   *  buttons (from the pin, the birthplace or Home), for a surface whose own gesture asks for
   *  it: one that places the pin and stands at the origin, where a pin placed while the origin
   *  is elsewhere would change nothing on its screen. Returns whether the choice moved, so the
   *  caller says so when it did and only then — a setting moved from outside its own control
   *  is announced by whoever moved it (CLAUDE.md rules 1 and 3). OPTIONAL; absent on a core
   *  that predates it. (2026-10-12) */
  setLocalSpaceOrigin?: (origin: 'pin' | 'birthplace' | 'home') => boolean;
  /** The ids of the HUD extensions currently OPEN — the read half of {@link openExtension},
   *  so a map overlay can draw only while its companion window is open (a feature whose
   *  on-map layer follows its View-menu window's open/closed state). */
  openExtensionIds: ReadonlySet<string>;
  /** Open a registered map-HUD extension by id (no-op if unknown / already open). Lets a
   *  map overlay surface its companion HUD — e.g. clicking a marker opens its window. */
  openExtension: (id: string) => void;
  /** Force-open a registered Tools-menu extension by id (single-select — closes any other open
   *  tool and disarms any built-in; no-op if it's already the only open tool). The Tools twin of
   *  {@link openExtension}: lets one HUD launch a companion tool — e.g. a HUD opening a map tool
   *  already positioned at a chosen point. A tool that declares `needsSiderealTime` is REFUSED
   *  while {@link skyHeld}, and one that declares `needsChart` while no chart is in force
   *  (2026-12-11), exactly as its greyed menu row is: the call does nothing and writes
   *  nothing — the same rule (toolExtensions' toolHoldFor) the row greys by. Closing
   *  ({@link closeTool}) is never refused. (Until 2026-10-02 the call switched the line system
   *  to Celestial instead; nothing switches it on the reader's behalf now.) */
  openTool: (id: string) => void;
  /** Arm the built-in frame-capture tool (the same action as its Tools-menu entry / hotkey);
   *  idempotent while already armed. Lets a HUD offer "grab the current map view" — pair with a
   *  registered capture destination (lib/extensions/captureSink) to receive the frame. */
  openCapture: () => void;
  /** Arm one of the other built-in map tools by id (the same action as its Tools-menu entry /
   *  hotkey); idempotent while already armed. Capture keeps its dedicated opener above — it
   *  predates this and pairs with the capture-sink seam. For Slide that includes its gates:
   *  a no-op while the natal lines aren't drawn, and while {@link skyHeld} — Slide turns the
   *  sky by its sidereal time, which a geodetic map doesn't have. It no longer switches the
   *  line system to arm (2026-10-02). */
  openBuiltinTool: (tool: 'measure' | 'slide') => void;
  /** Focus the linework to a radius around a point: dims the basemap and reveals only the lines
   *  passing within `radiusKm` of the spotlight's `center` (a null center dims + hides all lines;
   *  passing null clears it). Everything else on the map is untouched — purely a view treatment. */
  setLineSpotlight: (spotlight: LineSpotlight | null) => void;
  /** Generate the COMPLETE line set (all planets, line types, and families — aspects, midpoints,
   *  parans, star lines, local space, and the active overlay's equivalents), IGNORING the current
   *  visibility filters and Advanced toggles. Expensive (midpoints are quadratic) — call on demand
   *  (e.g. once per point query), never per frame. Pair with `setLineSpotlight({ ..., lines })` to
   *  reveal the full set on the map, and read it for a "which lines are near here" list. */
  collectAllLines: () => AllLines;
  /** A compact identity of the STABLE inputs behind the line set (chart, framing systems,
   *  star catalog, line inks — {@link inks}' key, which is the theme's name for a built-in
   *  theme — overlay kind + rate settings) — it changes exactly when regenerated
   *  lines would, EXCLUDING the overlay's moving instant, so it stays put while a timeline
   *  plays. Key caches / recompute effects on this (instead of on object identities) and read
   *  `targetDate` alongside it when the frame instant matters. */
  linesStamp: string;
  /** The chart's complete line set in a line system the CALLER names — for a document that
   *  records the line system it was made in and has to draw its lines in that one, whatever
   *  the map is on now (Lina's ruling for Reports, 20 Oct 2026, §23; seam L119).
   *
   *  `ls` is the line system EFFECTIVE for the caller: derive it from the stored one first
   *  (lib/lineSystem effectiveLineSystem — the review hold and a sidereal zodiac mask
   *  Geodetic). A 'geodetic' asked for while the review hold is up is answered in Celestial
   *  all the same, as the map would draw it, so a held device never builds a geodetic set;
   *  the set's own {@link AllLines.lineSystem} says which it is.
   *
   *  When `ls` is the map's own ({@link lineSystem}) this IS {@link collectAllLines}() —
   *  the same object, overlay families and all. Otherwise it is the chart's NATAL families
   *  alone (every overlay slot null: an overlay is the live map's, not the document's),
   *  built by the map's own rules for that system (lib/astro/allLines buildNatalLineSet) from
   *  the chart's own sample — never a Slide's — and inked in {@link inks}, built lazily once
   *  per input state and shared: treat it as immutable. Expensive as collectAllLines is; call
   *  it on demand, keyed on {@link linesStampFor}. Optional: absent on a core that predates it.
   *  (2026-10-20) */
  collectAllLinesFor?: (ls: LineSystem) => AllLines;
  /** {@link linesStamp} for the set {@link collectAllLinesFor} gives for `ls`: the map's own
   *  stamp when `ls` is the map's system, otherwise a stamp of the stable inputs of that
   *  natal-only set (it carries no overlay, so nothing about one). It changes exactly when that
   *  set would. Optional, as collectAllLinesFor is. (2026-10-20) */
  linesStampFor?: (ls: LineSystem) => string;
  /** Whether Advanced reading mode is on (the free rung that reveals the advanced
   *  views/overlays). Read it before opening an advanced-gated view, so the menus
   *  stay in step with what's on screen. */
  advancedMode: boolean;
  /** Switch Advanced reading mode — the same setter the built-in toggles use, so
   *  turning it OFF also closes any advanced-only feature that's active. */
  setAdvancedMode: (on: boolean) => void;
  /** Force a BUILT-IN view window open by id — the built-ins' twin of
   *  {@link openExtension} ('charts' is the chart browser). Idempotent. 'skyTimes' and
   *  'localSpace' open regardless of the Advanced switch — flip {@link setAdvancedMode}
   *  first so the menus agree — and 'localSpace' is REFUSED while {@link skyHeld}: the call
   *  does nothing and writes nothing, as its greyed View-menu row does. One already open
   *  stays open and shows the reason in place; closing is never refused (2026-10-02).
   *  'skyTimes' opens on a geodetic map too since 2026-11-16 (the band is the same in every
   *  line system, with a note there).
   *  'minorBodies' REQUIRES Advanced: its window renders only with Advanced on, so call
   *  {@link setAdvancedMode}(true) first (earlier in the same handler is enough); with
   *  Advanced off the call does nothing and writes nothing. A view lock doesn't block
   *  the state flip: the window appears once the lock clears. */
  openView: (
    id:
      | 'coordinates'
      | 'minimap'
      | 'teleport'
      | 'skyTimes'
      | 'localSpace'
      | 'charts'
      | 'minorBodies',
  ) => void;
  /** Open the settings sidebar, optionally at an accordion section (a
   *  SidebarSection id, e.g. 'filters' — typed as plain string so this module
   *  stays free of component types). */
  openSettings: (section?: string) => void;
  /** Open the credits / licenses dialog — the disclosures behind the map's
   *  attribution button (data sources, libraries, and their licences). */
  openCredits: () => void;
  /** Open state of the built-in reference surfaces (the guides card + info chip) —
   *  the read half of {@link setViewFlag}. */
  viewFlags: { guides: boolean; info: boolean };
  /** Show/hide a built-in reference surface — for an extension that HOSTS those
   *  toggles after claiming their menu rows (see lib/extensions/viewRowClaims). */
  setViewFlag: (id: 'guides' | 'info', open: boolean) => void;
  /** The ids of the tool extensions currently OPEN — the read half of
   *  {@link openTool}, mirroring {@link openExtensionIds}. */
  openToolIds: ReadonlySet<string>;
  /** The BUILT-IN map tool currently armed, or 'off'. The read half of
   *  {@link openCapture} and the built-in twin of {@link openToolIds}, which
   *  only carries registered tool extensions.
   *
   *  A docked surface that shares the viewport can use it to stand down while a
   *  tool owns the map — most of these tools are about composing or measuring
   *  the map itself, and on a small screen a wide dock leaves too little of it
   *  to work with. Standing down is a matter of hiding, not unmounting: a
   *  surface that unmounts also withdraws whatever it registered (a capture
   *  destination, an overlay), which is the opposite of what yielding means. */
  mapTool: 'off' | 'measure' | 'slide' | 'capture';
  /** Close a tool extension by id (no-op unless open) — the inverse of
   *  {@link openTool}, e.g. releasing a viewport-owning tool before opening a
   *  map window it parks. */
  closeTool: (id: string) => void;
}

/** 'core' is always available; 'gated' is subject to the entitlement resolver.
 *
 *  'adv' (2026-10-08) is an ACCOUNT rung below 'gated' — the theme option's row
 *  (./themeOptions), which a downstream build opens to every signed-in reader while its
 *  editor stays 'gated'. It is resolved by the SHARED policy only (./entitlement
 *  isEntitled, which sends it to the resolver as it does 'gated'), and reads as the ADV
 *  rung on the plan ladder (lib/plan tierOfEntitlement). This seam's own isEntitled below,
 *  and the sky-band track's (./skyBandTrack), still test `tier !== 'gated'`, so an 'adv'
 *  extension there would fall OPEN: teach them the rung before a View-menu or band
 *  extension declares it. It is not the Advanced reading toggle — a reader who switches
 *  Advanced off keeps what their account entitles them to. */
export type Entitlement = 'core' | 'adv' | 'gated';

export interface MapExtension {
  /** Stable unique id; also the open/closed-state key. */
  id: string;
  /** View-menu label, already localized (extensions own their own strings). */
  label: string;
  /** Where the extension's TOGGLE lives (default 'view' = a View-menu row).
   *  'timeline-drawer' puts it in the time-overlay bar's display drawer instead
   *  (beside the Natal/Zenith toggles): available only while a timeline overlay
   *  is active (leaving those overlays closes it). Follows the same nudge policy
   *  as the View menu — a nudged un-entitled user sees it as a locked teaser,
   *  everyone else un-nudged sees nothing. Like the View row, a click on the teaser
   *  opens the upgrade flow (seam L115, 2026-10-14; it explained in its tip under
   *  seam L73 before). */
  surface?: 'view' | 'timeline-drawer';
  /** Where the extension's HUD sits (default 'map': a floating window over the
   *  map, parked while a registered surface owns the viewport — see
   *  lib/extensions/viewLock). 'modal' marks a full-screen takeover with its own
   *  opaque backdrop (like the chart browser): it layers ABOVE the app, so both
   *  its render and its hotkey stay live under a view lock. */
  layer?: 'map' | 'modal';
  /** localStorage key to persist open/closed; omit for a non-persisted HUD. */
  storageKey?: string;
  /** Single-key shortcut (optional). For a 'view' surface it's global and shown
   *  in the View menu; for a 'timeline-drawer' surface it's live ONLY while the
   *  time-overlay bar is up (the host shadows the letter's base action there)
   *  and shown in the drawer toggle's hover tip. */
  hotkey?: string;
  /** An additional key that triggers the same entry WITHOUT being advertised
   *  in the menus — keeps a legacy/conventional key alive after a remap (a
   *  surface that lists shortcuts may still choose to mention it). Matched by
   *  the core dispatch for 'view'-surface entries only. */
  hotkeyAlias?: string;
  /** A short description of the feature for the toggle's hover tip, already
   *  localized (optional; shown where the surface renders tips — currently the
   *  timeline-drawer rows). */
  hint?: string;
  /** Whether it starts open the first time (before any persisted state). */
  defaultOpen?: boolean;
  /** Defaults to 'core'. A 'gated' extension is subject to the entitlement resolver. */
  tier?: Entitlement;
  /** Registered but NOT YET USABLE — the surface ships while the thinking behind
   *  the feature is still being settled. Set it to the reason, shown to the reader;
   *  clear it and everything below reverses with no other edit.
   *
   *  While set: the toggle stays where it is, marked unavailable (dimmed, no
   *  shortcut pill, click does nothing) with this string as its tip's explanation;
   *  the hotkey is dead; the HUD never renders; `openExtension` no-ops. Persisted
   *  open/closed state is left untouched rather than cleared, so the feature
   *  returns exactly as each reader last left it.
   *
   *  This is NOT entitlement. A gated extension is finished and merely unpaid for,
   *  and its teaser exists to sell it; an unavailable one is unfinished, which no
   *  plan changes — so it never nudges and never appears to a user who could only
   *  be shown a teaser. Word the reason so a reader knows to come back, not just
   *  that a control is dead. */
  unavailable?: string;
  /** The extension docks a panel that RESERVES the left column (shrinks the map out
   *  from under it — see lib/leftDock `reserve`). The host treats it as mutually
   *  exclusive with the built-in expanded chart panel, since both own the left edge:
   *  opening either closes the other. */
  reservesLeftColumn?: boolean;
  /** The HUD, rendered when the extension is open AND entitled. */
  render: (ctx: MapExtensionContext, onClose: () => void) => ReactNode;
}

const registry = new Map<string, MapExtension>();

/** Register a map-HUD extension. Call once at startup; idempotent per id. */
export function registerMapExtension(ext: MapExtension): void {
  registry.set(ext.id, ext);
}

/** All registered extensions, in registration order. */
export function getMapExtensions(): MapExtension[] {
  return [...registry.values()];
}

// Entitlement resolver. The open core ships no gating (everything resolves to
// available). A downstream build installs its own — e.g. checking a license/session —
// via setEntitlementResolver, so 'gated' extensions show their CTA when not entitled.
let resolveEntitled: (ext: MapExtension) => boolean = () => true;

/** Install the entitlement policy (downstream builds only). */
export function setEntitlementResolver(fn: (ext: MapExtension) => boolean): void {
  resolveEntitled = fn;
}

/** Whether `ext`'s real HUD (vs. its CTA) should render for the current user. */
export function isEntitled(ext: MapExtension): boolean {
  return ext.tier !== 'gated' || resolveEntitled(ext);
}

/** Whether `ext` can be opened at all — false while it declares itself
 *  {@link MapExtension.unavailable}. Every open path (hotkey, toggle, `openExtension`,
 *  the HUD's own render) checks this; entitlement is the separate question above, and
 *  the two are deliberately not folded together: one is about who may use a finished
 *  feature, this one about whether the feature is finished. */
export function isAvailable(ext: MapExtension): boolean {
  return !ext.unavailable;
}
