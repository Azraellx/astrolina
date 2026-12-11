// AstroLina: web-based astrocartography for curious minds.
// Copyright (C) 2026 AstroLina <https://astrolina.org>
// SPDX-License-Identifier: AGPL-3.0-only
// Licensed under the GNU AGPL v3.0 with an additional attribution term under
// AGPL section 7(b). See the LICENSE and NOTICE files; this notice must be kept.

// Tools-menu extension registry — the seam that lets a feature attach a Tools-menu
// item and a floating HUD WITHOUT editing App.tsx or TopNav.tsx. The core tools
// (Measure, Slide) keep their own inline wiring; anything registered here is rendered
// IN ADDITION, beneath the built-ins in the Tools dropdown.
//
// This is the Tools-menu twin of the View-menu seam in ./mapExtensions, and works the
// same way: a downstream build registers a tool by calling registerToolExtension({...})
// at startup and ships its own HUD + label, touching no core file. A tool extension is
// modelled as a toggled HUD (open/closed, optionally persisted) — the same shape as a
// View extension, just surfaced in the Tools dropdown. The core's armed-tool icon and
// the secondary readout bar stay core-owned; an extension renders its own HUD/readout.
//
// Gating: a 'gated' tool renders its HUD only when entitled — the menu hides it
// otherwise (no teaser). Entitlement is shared with the Overlay seam via ./entitlement
// — installing ONE resolver gates both. The open core ships no tool extensions (the
// registry is empty, so every menu and render path is a no-op here).

import type { ReactNode } from 'react';
import type { MapExtensionContext } from './mapExtensions';
import type { GatedExtension } from './entitlement';

// The same read-only app snapshot + actions handed to View extensions is reused here,
// so a tool HUD reads the chart/map state and drives the app the same way.
export type { MapExtensionContext } from './mapExtensions';
// Entitlement is the SHARED policy (see ./entitlement) — re-exported so a consumer can
// register tools and install the (Tools + Overlay) entitlement resolver from one import.
export {
  setEntitlementResolver,
  isEntitled,
  type Entitlement,
  type GatedExtension,
} from './entitlement';

export interface ToolExtension extends GatedExtension {
  /** Stable unique id; also the open/closed-state key. */
  id: string;
  /** Tools-menu label, already localized (extensions own their own strings). */
  label: string;
  /** Optional glyph shown beside the label (and in the hover tip), like the built-in tools.
   *  A ReactNode — typically an inline `<svg>`; omit to show just the label. */
  icon?: ReactNode;
  /** localStorage key to persist open/closed; omit for a non-persisted HUD. */
  storageKey?: string;
  /** Single-key shortcut shown as the menu badge. Display-only — like the View
   *  menu's extension hotkeys, it is NOT wired to a global key handler. */
  hotkey?: string;
  /** Hover-tip body shown on the menu item (explains what the tool does, and — if the
   *  extension wishes — why it might be unavailable). */
  hint?: string;
  /** Optional content shown in the secondary readout bar (below the top nav) while this tool is
   *  open — the extension's equivalent of the built-in tools' readout. A plain string works for a
   *  static usage hint; pass a small component (that subscribes to the tool's own state) for a live
   *  one. Omit to leave the bar to the usual place-name readout. */
  readout?: ReactNode;
  /** Whether it starts open the first time (before any persisted state). */
  defaultOpen?: boolean;
  /** Defaults to 'core' (inherited). A 'gated' tool is subject to the entitlement
   *  resolver in ./entitlement. */
  tier?: GatedExtension['tier'];
  /** The tool draws or reads the REAL sky at the chart's moment — bodies over the Earth
   *  at the chart's sidereal time — so it has no meaning on a geodetic map, which lays
   *  the zodiac on Earth's longitudes and doesn't turn. Declaring it is the tool's HOLD
   *  declaration (lib/skyHold): while the map is geodetic (`ctx.skyHeld`), the host holds
   *  it as it holds its own Local Space window —
   *
   *  - its Tools-menu row is greyed with the reason, and opening it is REFUSED from every
   *    route (the row, its hotkey, `ctx.openTool`) — the call does nothing and writes
   *    nothing. Closing is never refused;
   *  - one already open STAYS open, its stored flag untouched, and the host draws a small
   *    held card in its place (components/SkyHeldNote/HeldHud): the tool's `label`, the
   *    reason and its fix, and a close that really closes the tool. Its `render` is NEVER
   *    CALLED while held, so it takes no view lock and parks nothing, and its `readout`
   *    is not shown;
   *  - Celestial puts the tool itself back where the card was.
   *
   *  The tool never has to check `ctx.lineSystem` for this itself: whenever its `render`
   *  runs, the map is Celestial. Nothing changes the line system on the reader's behalf.
   *  (2026-10-02; from 17 September it switched the line system to Celestial instead —
   *  opening one rewrote it, and Geodetic arriving closed the tool.) */
  needsSiderealTime?: boolean;
  /** The tool reads the CHART in force — its moment, its place, its bodies — so it has
   *  nothing to show while there is none: "No chart" picked in the chart menu, or an empty
   *  library (App's `skyAlone`). Declaring it is the tool's hold declaration for that state,
   *  and the host holds it there exactly as {@link needsSiderealTime} is held on a geodetic
   *  map —
   *
   *  - its Tools-menu row is greyed with the needs-a-chart reason (settings.inert.needsChart,
   *    the sentence the Local Space row and Slide give there), and opening it is REFUSED from
   *    every route (the row, its hotkey, `ctx.openTool`): the call does nothing and writes
   *    nothing. Closing is never refused;
   *  - one already open STAYS open, its stored flag untouched, and the host draws the held
   *    card in its place with that reason (HeldHud). Its `render` is NEVER CALLED meanwhile,
   *    so it takes no view lock, and its `readout` is not shown;
   *  - picking a chart puts the tool itself back where the card was.
   *
   *  No chart is a standing state, so the tool is held rather than closed: nothing is written
   *  and nothing picks a chart on the reader's behalf. Where both holds apply, the geodetic
   *  one's reason is the one shown, as on the Local Space row and Slide. (2026-12-11) */
  needsChart?: boolean;
  /** The HUD, rendered when the tool is open AND entitled — and not held
   *  ({@link needsSiderealTime} on a geodetic map, 2026-10-02; {@link needsChart} with no
   *  chart in force, 2026-12-11). */
  render: (ctx: MapExtensionContext, onClose: () => void) => ReactNode;
}

/** Which hold the host puts a tool under: the sky hold ({@link ToolExtension.needsSiderealTime}
 *  on a geodetic map) or the no-chart hold ({@link ToolExtension.needsChart}). */
export type ToolHold = 'sky' | 'chart';

/** Why the host holds this tool now, or null when it doesn't: 'sky' while it declares
 *  `needsSiderealTime` and the map is geodetic (`skyHeld`), else 'chart' while it declares
 *  `needsChart` and no chart is in force (`skyAlone`) — the sky's reason first, as on the
 *  Local Space row and Slide. The one rule the openers refuse by and the Tools menu greys by,
 *  so a refusal can never disagree with its greyed row; the host's render spells out the same
 *  two branches in the same order. Pass the EFFECTIVE states. (2026-12-11) */
export function toolHoldFor(
  ext: Pick<ToolExtension, 'needsSiderealTime' | 'needsChart'> | null | undefined,
  state: { skyHeld: boolean; skyAlone: boolean },
): ToolHold | null {
  if (!ext) return null;
  if (ext.needsSiderealTime && state.skyHeld) return 'sky';
  if (ext.needsChart && state.skyAlone) return 'chart';
  return null;
}

const registry = new Map<string, ToolExtension>();

/** Register a Tools-menu extension. Call once at startup; idempotent per id. */
export function registerToolExtension(ext: ToolExtension): void {
  registry.set(ext.id, ext);
}

/** All registered tool extensions, in registration order. */
export function getToolExtensions(): ToolExtension[] {
  return [...registry.values()];
}
