import { toneFromHex } from "@/features/products/tones";
import { PLACEMENTS, type MockupView, type PlacementValue, type PrintArea } from "../schemas";

/**
 * Flat T-shirt mock-up in any colour, with the print areas drawn on it.
 * No hooks, so it renders in Server Components too (the admin request page);
 * pass `onAreaClick` from a Client Component to make the areas selectable.
 */

/** Outline of the tee on a 400×440 canvas. The back has a higher collar. */
export const TEE_PATHS: Record<MockupView, string> = {
  front: "M150 46 Q200 80 250 46 L304 62 L368 150 L326 192 L292 168 L296 418 Q200 426 104 418 L108 168 L74 192 L32 150 L96 62 Z",
  back: "M150 46 Q200 60 250 46 L304 62 L368 150 L326 192 L292 168 L296 418 Q200 426 104 418 L108 168 L74 192 L32 150 L96 62 Z",
};
const COLLAR: Record<MockupView, string> = { front: "M150 46 Q200 80 250 46", back: "M150 46 Q200 60 250 46" };

export function isLightColour(hex: string): boolean {
  const tone = toneFromHex(hex);
  return tone === "white" || tone === "ash";
}

interface TeeMockupProps {
  colorHex: string;
  view: MockupView;
  /** Areas the customer picked. */
  selected: readonly string[];
  /** Highlighted area, e.g. the one artwork is being added to. */
  active?: string | null;
  /** Image URL to show inside each area. */
  artwork?: Partial<Record<PlacementValue, string>>;
  /** Show unselected areas as dashed guides. */
  showGuides?: boolean;
  onAreaClick?: (value: PlacementValue) => void;
  className?: string;
  title?: string;
}

export function TeeMockup({ colorHex, view, selected, active, artwork = {}, showGuides = true, onAreaClick, className, title }: TeeMockupProps) {
  const light = isLightColour(colorHex);
  const ink = light ? "#0a0a0a" : "#ffffff";
  const fold = light ? "rgba(0,0,0,0.10)" : "rgba(0,0,0,0.40)";
  const id = `tee-${view}-${colorHex.replace("#", "")}`;
  const areas = PLACEMENTS.flatMap((p) => (p.view === view && p.area ? [{ value: p.value as PlacementValue, label: p.label, area: p.area as PrintArea }] : []));

  return (
    <svg viewBox="0 0 400 440" className={className} role="img" aria-label={title ?? `T-shirt ${view} view`}>
      <defs>
        <linearGradient id={`${id}-shade`} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#fff" stopOpacity={light ? 0.35 : 0.12} />
          <stop offset="0.55" stopColor="#fff" stopOpacity="0" />
          <stop offset="1" stopColor="#000" stopOpacity={light ? 0.12 : 0.3} />
        </linearGradient>
      </defs>

      <path d={TEE_PATHS[view]} fill={colorHex} stroke={light ? "rgba(0,0,0,0.25)" : "rgba(255,255,255,0.12)"} strokeWidth="1.5" />
      <path d={TEE_PATHS[view]} fill={`url(#${id}-shade)`} />
      <path d={COLLAR[view]} fill="none" stroke={light ? "rgba(0,0,0,0.18)" : "rgba(0,0,0,0.45)"} strokeWidth="9" strokeLinecap="round" />
      <path d="M96 62 Q124 118 108 168" fill="none" stroke={fold} strokeWidth="3" />
      <path d="M304 62 Q276 118 292 168" fill="none" stroke={fold} strokeWidth="3" />
      <path d="M107 405 Q200 413 293 405" fill="none" stroke={fold} strokeWidth="1.5" strokeDasharray="4 4" />
      <path d="M42 141 L82 181" fill="none" stroke={fold} strokeWidth="1.5" strokeDasharray="4 4" />
      <path d="M358 141 L318 181" fill="none" stroke={fold} strokeWidth="1.5" strokeDasharray="4 4" />

      {areas.map((p) => {
        const on = selected.includes(p.value);
        if (!on && !showGuides) return null;
        const a = p.area;
        const art = on ? artwork[p.value] : undefined;
        const isActive = active === p.value;
        const cx = a.x + a.w / 2;
        const cy = a.y + a.h / 2;
        const big = a.w >= 100;
        const interactive = !!onAreaClick;
        return (
          <g
            key={p.value}
            transform={a.rotate ? `rotate(${a.rotate} ${cx} ${cy})` : undefined}
            {...(interactive
              ? {
                  role: "button",
                  tabIndex: 0,
                  "aria-pressed": on,
                  "aria-label": `${p.label} print area`,
                  onClick: () => onAreaClick(p.value),
                  onKeyDown: (e: React.KeyboardEvent) => {
                    if (e.key === "Enter" || e.key === " ") {
                      e.preventDefault();
                      onAreaClick(p.value);
                    }
                  },
                  className: "cursor-pointer outline-none [&:focus-visible>rect]:stroke-[3]",
                }
              : {})}
          >
            <rect
              x={a.x}
              y={a.y}
              width={a.w}
              height={a.h}
              fill={on ? (light ? "rgba(0,0,0,0.06)" : "rgba(255,255,255,0.08)") : "transparent"}
              stroke={ink}
              strokeOpacity={on ? 0.9 : 0.35}
              strokeWidth={isActive ? 2.5 : 1.25}
              strokeDasharray={on ? undefined : "5 4"}
            />
            {art && <image href={art} x={a.x + 2} y={a.y + 2} width={a.w - 4} height={a.h - 4} preserveAspectRatio="xMidYMid meet" />}
            {!art && big && (
              <text x={cx} y={cy} textAnchor="middle" dominantBaseline="middle" fill={ink} fillOpacity={on ? 0.75 : 0.4} fontSize="11" fontWeight="600" letterSpacing="1.5" style={{ textTransform: "uppercase" }}>
                {on ? "Your art" : `+ ${p.label}`}
              </text>
            )}
            {!art && !big && on && (
              <text x={cx} y={cy} textAnchor="middle" dominantBaseline="middle" fill={ink} fillOpacity="0.7" fontSize="9" fontWeight="700">
                ✓
              </text>
            )}
          </g>
        );
      })}
    </svg>
  );
}
