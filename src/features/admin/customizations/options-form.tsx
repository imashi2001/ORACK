"use client";

import { useState, useTransition } from "react";
import { PlusIcon, Trash2Icon, XIcon } from "lucide-react";
import { adminButton, adminInput, adminLabel, Card, FormError } from "@/features/admin/components/ui";
import { MAX_CUSTOMIZER_COLOURS, MAX_CUSTOMIZER_SIZES, type CustomizerOptions } from "@/features/customization/options";
import { TeeMockup } from "@/features/customization/components/tee-mockup";
import { saveCustomizerOptions } from "./options-actions";

const QUICK_SIZES = ["XS", "S", "M", "L", "XL", "XXL", "3XL", "4XL"];

export function CustomizerOptionsForm({ initial }: { initial: CustomizerOptions }) {
  const [colours, setColours] = useState(initial.colours);
  const [sizes, setSizes] = useState(initial.sizes);
  const [newSize, setNewSize] = useState("");
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);

  const touch = () => setSaved(false);
  const addSize = (s: string) => {
    const v = s.trim().toUpperCase();
    if (!v || sizes.includes(v) || sizes.length >= MAX_CUSTOMIZER_SIZES) return;
    touch();
    setSizes([...sizes, v]);
    setNewSize("");
  };

  const save = () =>
    startTransition(async () => {
      setError(null);
      const res = await saveCustomizerOptions({ colours, sizes });
      if (!res.ok) return setError(res.error);
      setSaved(true);
    });

  return (
    <div className="flex flex-col gap-6">
      <Card title="T-shirt colours" description="Colours customers can pick in the Custom studio. The preview shirt uses the exact colour.">
        <div className="flex flex-col gap-3">
          {colours.map((c, i) => (
            <div key={i} className="flex flex-wrap items-center gap-3">
              <TeeMockup colorHex={/^#[0-9a-f]{6}$/i.test(c.hex) ? c.hex : "#cccccc"} view="front" selected={[]} showGuides={false} className="size-12 shrink-0" title={`${c.name || "New"} T-shirt`} />
              <input
                type="color"
                aria-label={`Colour for ${c.name || "row " + (i + 1)}`}
                value={/^#[0-9a-f]{6}$/i.test(c.hex) ? c.hex : "#000000"}
                onChange={(e) => {
                  touch();
                  setColours(colours.map((x, j) => (j === i ? { ...x, hex: e.target.value } : x)));
                }}
                className="h-10 w-12 cursor-pointer border border-line bg-white p-1"
              />
              <input
                aria-label={`Hex code for ${c.name || "row " + (i + 1)}`}
                value={c.hex}
                maxLength={7}
                onChange={(e) => {
                  touch();
                  setColours(colours.map((x, j) => (j === i ? { ...x, hex: e.target.value } : x)));
                }}
                className={`${adminInput} w-28 font-mono`}
              />
              <input
                aria-label={`Name of colour ${i + 1}`}
                value={c.name}
                placeholder="e.g. Navy"
                maxLength={30}
                onChange={(e) => {
                  touch();
                  setColours(colours.map((x, j) => (j === i ? { ...x, name: e.target.value } : x)));
                }}
                className={`${adminInput} min-w-40 flex-1`}
              />
              <button
                type="button"
                aria-label={`Remove ${c.name || "colour"}`}
                disabled={colours.length <= 1}
                onClick={() => {
                  touch();
                  setColours(colours.filter((_, j) => j !== i));
                }}
                className={adminButton({ variant: "secondary", size: "sm" })}
              >
                <Trash2Icon />
              </button>
            </div>
          ))}
          {colours.length < MAX_CUSTOMIZER_COLOURS && (
            <button
              type="button"
              onClick={() => {
                touch();
                setColours([...colours, { name: "", hex: "#1f2a44" }]);
              }}
              className={adminButton({ variant: "secondary", size: "sm", className: "self-start" })}
            >
              <PlusIcon /> Add colour
            </button>
          )}
        </div>
      </Card>

      <Card title="T-shirt sizes" description="Sizes customers can choose, in the order shown.">
        <div className="flex flex-col gap-4">
          <ul className="flex flex-wrap gap-2">
            {sizes.map((s) => (
              <li key={s} className="flex h-9 items-center gap-1 border border-ink bg-white pr-1 pl-3 text-sm font-semibold">
                {s}
                <button
                  type="button"
                  aria-label={`Remove size ${s}`}
                  disabled={sizes.length <= 1}
                  onClick={() => {
                    touch();
                    setSizes(sizes.filter((x) => x !== s));
                  }}
                  className="flex size-7 items-center justify-center disabled:opacity-30"
                >
                  <XIcon className="size-3.5" />
                </button>
              </li>
            ))}
          </ul>
          <div className="flex flex-wrap items-end gap-2">
            <label className="flex flex-col gap-1.5">
              <span className={adminLabel}>Add a size</span>
              <input
                value={newSize}
                maxLength={8}
                placeholder="e.g. 5XL"
                onChange={(e) => setNewSize(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter") {
                    e.preventDefault();
                    addSize(newSize);
                  }
                }}
                className={`${adminInput} w-32`}
              />
            </label>
            <button type="button" onClick={() => addSize(newSize)} className={adminButton({ variant: "secondary", size: "md" })}>
              <PlusIcon /> Add
            </button>
          </div>
          <div className="flex flex-wrap gap-1.5">
            {QUICK_SIZES.filter((s) => !sizes.includes(s)).map((s) => (
              <button key={s} type="button" onClick={() => addSize(s)} className="h-8 border border-dashed border-line px-2.5 text-xs font-semibold text-smoke hover:border-ink hover:text-ink">
                + {s}
              </button>
            ))}
          </div>
        </div>
      </Card>

      <div className="flex flex-col gap-3">
        <div className="flex items-center gap-4">
          <button type="button" disabled={pending} onClick={save} className={adminButton({ size: "md" })}>
            {pending ? "Saving…" : "Save T-shirt options"}
          </button>
          {saved && <span className="text-sm text-[#166534]">Saved. The Custom studio is updated.</span>}
        </div>
        <FormError message={error} />
      </div>
    </div>
  );
}
