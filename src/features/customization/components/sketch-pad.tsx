"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { EraserIcon, PencilIcon, Trash2Icon, Undo2Icon } from "lucide-react";
import { cn } from "@/lib/utils";
import { PLACEMENTS, type MockupView } from "../schemas";
import { isLightColour, TEE_PATHS } from "./tee-mockup";

/**
 * Freehand sketch over the T-shirt outline. The drawing lives on its own canvas so the
 * eraser never removes the shirt; on save both layers are flattened into one PNG.
 */

const SCALE = 2; // canvas pixels per mock-up unit (400×440 → 800×880)
const W = 400 * SCALE;
const H = 440 * SCALE;
const PEN_COLOURS = ["#0a0a0a", "#ffffff", "#d62828", "#1d4ed8", "#f59e0b", "#16a34a"];
const PEN_SIZES = [3, 7, 14];
const MAX_UNDO = 25;

export function SketchPad({ colorHex, initialView, onSave, onCancel }: { colorHex: string; initialView: MockupView; onSave: (file: File, view: MockupView) => void; onCancel: () => void }) {
  const bgRef = useRef<HTMLCanvasElement>(null);
  const drawRef = useRef<HTMLCanvasElement>(null);
  const drawing = useRef(false);
  const last = useRef<{ x: number; y: number } | null>(null);
  const history = useRef<ImageData[]>([]);
  const [view, setView] = useState<MockupView>(initialView);
  const [colour, setColour] = useState(isLightColour(colorHex) ? "#0a0a0a" : "#ffffff");
  const [size, setSize] = useState(PEN_SIZES[1]);
  const [eraser, setEraser] = useState(false);
  const [dirty, setDirty] = useState(false);

  // Shirt and print-area guides.
  useEffect(() => {
    const ctx = bgRef.current?.getContext("2d");
    if (!ctx) return;
    ctx.clearRect(0, 0, W, H);
    ctx.fillStyle = "#fafaf9";
    ctx.fillRect(0, 0, W, H);
    ctx.save();
    ctx.scale(SCALE, SCALE);
    const shirt = new Path2D(TEE_PATHS[view]);
    ctx.fillStyle = colorHex;
    ctx.fill(shirt);
    ctx.strokeStyle = "rgba(0,0,0,0.3)";
    ctx.lineWidth = 1.5;
    ctx.stroke(shirt);
    ctx.setLineDash([5, 4]);
    ctx.lineWidth = 1;
    ctx.strokeStyle = isLightColour(colorHex) ? "rgba(0,0,0,0.25)" : "rgba(255,255,255,0.3)";
    for (const p of PLACEMENTS) {
      if (p.view !== view || !p.area) continue;
      const a = p.area;
      ctx.save();
      if ("rotate" in a && a.rotate) {
        ctx.translate(a.x + a.w / 2, a.y + a.h / 2);
        ctx.rotate((a.rotate * Math.PI) / 180);
        ctx.translate(-(a.x + a.w / 2), -(a.y + a.h / 2));
      }
      ctx.strokeRect(a.x, a.y, a.w, a.h);
      ctx.restore();
    }
    ctx.restore();
    ctx.font = "600 22px system-ui, sans-serif";
    ctx.fillStyle = "#8f8f8f";
    ctx.fillText(view === "front" ? "FRONT" : "BACK", 24, 40);
  }, [colorHex, view]);

  const point = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    return { x: ((e.clientX - rect.left) / rect.width) * W, y: ((e.clientY - rect.top) / rect.height) * H };
  };

  const snapshot = () => {
    const ctx = drawRef.current?.getContext("2d");
    if (!ctx) return;
    history.current.push(ctx.getImageData(0, 0, W, H));
    if (history.current.length > MAX_UNDO) history.current.shift();
  };

  const stroke = (from: { x: number; y: number }, to: { x: number; y: number }) => {
    const ctx = drawRef.current?.getContext("2d");
    if (!ctx) return;
    ctx.globalCompositeOperation = eraser ? "destination-out" : "source-over";
    ctx.strokeStyle = colour;
    ctx.lineWidth = (eraser ? size * 2.5 : size) * SCALE;
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    ctx.beginPath();
    ctx.moveTo(from.x, from.y);
    ctx.lineTo(to.x, to.y);
    ctx.stroke();
  };

  const clear = useCallback(() => {
    drawRef.current?.getContext("2d")?.clearRect(0, 0, W, H);
    history.current = [];
    setDirty(false);
  }, []);

  const switchView = (v: MockupView) => {
    if (v === view) return;
    if (dirty && !window.confirm("Switching sides clears this sketch. Add it to your request first if you want to keep it. Continue?")) return;
    clear();
    setView(v);
  };

  const save = () => {
    const bg = bgRef.current;
    const fg = drawRef.current;
    if (!bg || !fg) return;
    const out = document.createElement("canvas");
    out.width = W;
    out.height = H;
    const ctx = out.getContext("2d");
    if (!ctx) return;
    ctx.drawImage(bg, 0, 0);
    ctx.drawImage(fg, 0, 0);
    out.toBlob((blob) => {
      if (!blob) return;
      onSave(new File([blob], `sketch-${view}-${Date.now()}.png`, { type: "image/png" }), view);
      clear();
    }, "image/png");
  };

  const tool = "flex h-9 items-center gap-1.5 border-[1.5px] px-3 text-[13px] font-semibold";

  return (
    <div className="flex flex-col gap-3 border-[1.5px] border-ink bg-white p-4">
      <div className="flex flex-wrap items-center gap-2">
        <div role="radiogroup" aria-label="Side to sketch" className="flex">
          {(["front", "back"] as const).map((v) => (
            <button key={v} type="button" role="radio" aria-checked={view === v} onClick={() => switchView(v)} className={cn(tool, "capitalize", view === v ? "border-ink bg-ink text-white" : "border-[#d0d0cd]")}>
              {v}
            </button>
          ))}
        </div>
        <span className="mx-1 h-6 w-px bg-[#e3e3e0]" aria-hidden="true" />
        <button type="button" aria-pressed={!eraser} onClick={() => setEraser(false)} className={cn(tool, !eraser ? "border-ink" : "border-[#d0d0cd]")}>
          <PencilIcon className="size-3.5" aria-hidden="true" /> Pen
        </button>
        <button type="button" aria-pressed={eraser} onClick={() => setEraser(true)} className={cn(tool, eraser ? "border-ink" : "border-[#d0d0cd]")}>
          <EraserIcon className="size-3.5" aria-hidden="true" /> Eraser
        </button>
        <button
          type="button"
          disabled={!dirty}
          onClick={() => {
            const prev = history.current.pop();
            const ctx = drawRef.current?.getContext("2d");
            if (!ctx) return;
            if (prev) ctx.putImageData(prev, 0, 0);
            // The oldest snapshot is the blank canvas from before the first stroke.
            if (!history.current.length) setDirty(false);
          }}
          className={cn(tool, "border-[#d0d0cd] disabled:opacity-40")}
        >
          <Undo2Icon className="size-3.5" aria-hidden="true" /> Undo
        </button>
        <button type="button" disabled={!dirty} onClick={clear} className={cn(tool, "border-[#d0d0cd] disabled:opacity-40")}>
          <Trash2Icon className="size-3.5" aria-hidden="true" /> Clear
        </button>
      </div>

      <div className="flex flex-wrap items-center gap-3">
        <div role="radiogroup" aria-label="Pen colour" className="flex gap-2">
          {PEN_COLOURS.map((c) => (
            <button
              key={c}
              type="button"
              role="radio"
              aria-checked={colour === c}
              aria-label={`Pen colour ${c}`}
              onClick={() => {
                setColour(c);
                setEraser(false);
              }}
              style={{ backgroundColor: c }}
              className={cn("size-7 rounded-full border border-black/25", colour === c && !eraser && "shadow-[0_0_0_2px_#fff,0_0_0_3.5px_#0a0a0a]")}
            />
          ))}
        </div>
        <div role="radiogroup" aria-label="Pen size" className="flex gap-1.5">
          {PEN_SIZES.map((s) => (
            <button key={s} type="button" role="radio" aria-checked={size === s} aria-label={`Pen size ${s}`} onClick={() => setSize(s)} className={cn("flex size-9 items-center justify-center border-[1.5px]", size === s ? "border-ink" : "border-[#d0d0cd]")}>
              <span className="rounded-full bg-ink" style={{ width: s + 2, height: s + 2 }} />
            </button>
          ))}
        </div>
      </div>

      <div className="relative w-full" style={{ aspectRatio: "400 / 440" }}>
        <canvas ref={bgRef} width={W} height={H} className="absolute inset-0 size-full" aria-hidden="true" />
        <canvas
          ref={drawRef}
          width={W}
          height={H}
          aria-label={`Sketch pad, ${view} of the T-shirt. Draw with your mouse, finger or stylus.`}
          className="absolute inset-0 size-full cursor-crosshair touch-none"
          onPointerDown={(e) => {
            e.currentTarget.setPointerCapture(e.pointerId);
            snapshot();
            drawing.current = true;
            const p = point(e);
            last.current = p;
            stroke(p, p);
            setDirty(true);
          }}
          onPointerMove={(e) => {
            if (!drawing.current || !last.current) return;
            const p = point(e);
            stroke(last.current, p);
            last.current = p;
          }}
          onPointerUp={() => {
            drawing.current = false;
            last.current = null;
          }}
          onPointerCancel={() => {
            drawing.current = false;
            last.current = null;
          }}
        />
      </div>

      <div className="flex flex-wrap justify-end gap-2">
        <button type="button" onClick={onCancel} className="h-11 border-[1.5px] border-[#d0d0cd] px-4 text-sm font-semibold hover:border-ink">
          Close
        </button>
        <button type="button" disabled={!dirty} onClick={save} className="h-11 border-[1.5px] border-ink bg-ink px-4 text-sm font-semibold text-white disabled:opacity-40">
          Add sketch to request
        </button>
      </div>
    </div>
  );
}
