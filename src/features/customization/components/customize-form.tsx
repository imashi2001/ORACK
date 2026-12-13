"use client";

import { useState, useTransition } from "react";
import { Controller, useForm, useWatch } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { ArrowRightIcon, CheckIcon, LockIcon, MinusIcon, PencilLineIcon, PlusIcon, UploadIcon, XIcon } from "lucide-react";
import { cta } from "@/components/shop/cta";
import { cn } from "@/lib/utils";
import { finalizeCustomizationRequest, submitCustomizationRequest } from "../actions";
import type { CustomizerOptions } from "../options";
import {
  ALLOWED_IMAGE_TYPES,
  MAX_IMAGE_BYTES,
  MAX_IMAGES,
  PLACEMENTS,
  customizationFormSchema,
  placementLabel,
  type CustomizationFormValues,
  type FinalizeCustomizationResult,
  type MockupView,
  type PlacementValue,
} from "../schemas";
import { SketchPad } from "./sketch-pad";
import { TeeMockup } from "./tee-mockup";

type Success = Extract<FinalizeCustomizationResult, { ok: true }> & { imageStorageAvailable: boolean; requestedImages: number };

/** A file waiting to be sent, with a local preview URL. placement null = general reference. */
interface Artwork {
  id: string;
  file: File;
  url: string;
  placement: PlacementValue | null;
  sketch: boolean;
}

const field =
  "w-full border-[1.5px] border-input bg-white px-3.5 py-3 text-[15px] leading-normal text-ink outline-none transition-colors focus:border-ink aria-invalid:border-destructive";

const viewOf = (value: string): MockupView | null => PLACEMENTS.find((p) => p.value === value)?.view ?? null;

export function CustomizeForm({ options }: { options: CustomizerOptions }) {
  const [artworks, setArtworks] = useState<Artwork[]>([]);
  const [fileError, setFileError] = useState<string | null>(null);
  const [serverError, setServerError] = useState<string | null>(null);
  const [result, setResult] = useState<Success | null>(null);
  const [idempotencyKey, setIdempotencyKey] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const [progress, setProgress] = useState<string | null>(null);
  const [view, setView] = useState<MockupView>("front");
  const [active, setActive] = useState<PlacementValue | null>("FRONT");
  const [sketching, setSketching] = useState(false);

  const form = useForm<CustomizationFormValues>({
    resolver: zodResolver(customizationFormSchema),
    defaultValues: {
      colorName: options.colours[0]?.name ?? "",
      size: options.sizes.includes("M") ? "M" : (options.sizes[0] ?? ""),
      quantity: 1,
      placements: ["FRONT"],
      designDescription: "",
      additionalInstructions: "",
      customerName: "",
      customerPhone: "",
    },
  });
  const { errors } = form.formState;
  const [colorName, size, quantity, placements] = useWatch({ control: form.control, name: ["colorName", "size", "quantity", "placements"] });
  const colour = options.colours.find((c) => c.name === colorName) ?? options.colours[0];

  if (!colour) return <p>Custom orders are paused right now. Please message us on WhatsApp.</p>;

  /** Selecting an area shows its side of the shirt; deselecting moves its artwork to general references. */
  const togglePlacement = (value: PlacementValue) => {
    const current = form.getValues("placements");
    const on = current.includes(value);
    form.setValue("placements", on ? current.filter((v) => v !== value) : [...current, value], { shouldValidate: form.formState.isSubmitted });
    if (on) {
      setArtworks((list) => list.map((a) => (a.placement === value ? { ...a, placement: null } : a)));
      if (active === value) setActive(null);
    } else {
      setActive(value);
      const v = viewOf(value);
      if (v) setView(v);
    }
  };

  const addFiles = (list: FileList | File[] | null, placement: PlacementValue | null, sketch = false) => {
    if (!list) return;
    setFileError(null);
    const next = [...artworks];
    for (const f of Array.from(list)) {
      if (!(ALLOWED_IMAGE_TYPES as readonly string[]).includes(f.type)) {
        setFileError(`${f.name}: only JPG, PNG or WEBP images are allowed.`);
        continue;
      }
      if (f.size > MAX_IMAGE_BYTES) {
        setFileError(`${f.name} is larger than ${MAX_IMAGE_BYTES / 1024 / 1024} MB.`);
        continue;
      }
      if (next.length >= MAX_IMAGES) {
        setFileError(`You can attach up to ${MAX_IMAGES} images and sketches.`);
        break;
      }
      next.push({ id: crypto.randomUUID(), file: f, url: URL.createObjectURL(f), placement, sketch });
    }
    setArtworks(next);
  };

  const removeArtwork = (id: string) => {
    const a = artworks.find((x) => x.id === id);
    if (a) URL.revokeObjectURL(a.url);
    setArtworks(artworks.filter((x) => x.id !== id));
  };

  const onSubmit = form.handleSubmit((values) => {
    const key = idempotencyKey ?? crypto.randomUUID();
    setIdempotencyKey(key);
    setServerError(null);
    const files = artworks;
    startTransition(async () => {
      setProgress("Saving your request…");
      const saved = await submitCustomizationRequest({
        ...values,
        idempotencyKey: key,
        images: files.map((a) => ({ name: a.file.name, type: a.file.type, size: a.file.size, placement: a.placement, sketch: a.sketch })),
      });
      if (!saved.ok) {
        setProgress(null);
        setServerError(saved.error);
        return;
      }

      // Upload straight to private storage. A failed upload doesn't lose the request;
      // the customer can still send images on WhatsApp.
      for (const [n, u] of saved.uploads.entries()) {
        const file = files[u.index]?.file;
        if (!file) continue;
        setProgress(`Uploading image ${n + 1} of ${saved.uploads.length}…`);
        await fetch(u.uploadUrl, { method: "PUT", body: file, headers: { "Content-Type": file.type } }).catch(() => undefined);
      }

      setProgress("Finishing up…");
      const done = await finalizeCustomizationRequest({ requestId: saved.requestId, idempotencyKey: key });
      setProgress(null);
      if (!done.ok) {
        setServerError(done.error);
        return;
      }
      setResult({ ...done, imageStorageAvailable: saved.imageStorageAvailable, requestedImages: files.length });
      window.scrollTo({ top: 0, behavior: "smooth" });
    });
  });

  if (result) {
    return (
      <SuccessView
        result={result}
        onRestart={() => {
          artworks.forEach((a) => URL.revokeObjectURL(a.url));
          setResult(null);
          setArtworks([]);
          setIdempotencyKey(null);
          setView("front");
          setActive("FRONT");
          form.reset();
        }}
      />
    );
  }

  // First artwork per area is shown on the mock-up.
  const preview: Partial<Record<PlacementValue, string>> = {};
  for (const a of artworks) if (a.placement && !a.sketch && !preview[a.placement]) preview[a.placement] = a.url;
  const areaRows = PLACEMENTS.filter((p) => placements.includes(p.value) && p.area);
  const general = artworks.filter((a) => a.placement === null);
  const full = artworks.length >= MAX_IMAGES;

  return (
    <div className="flex flex-wrap items-start gap-[clamp(32px,5vw,64px)]">
      {/* Live preview */}
      <aside aria-label="Live preview" className="flex min-w-0 flex-[1_1_420px] flex-col gap-4 lg:sticky lg:top-26">
        <div className="relative flex aspect-square items-center justify-center bg-[#131313] bg-[linear-gradient(#1f1f1f_1px,transparent_1px),linear-gradient(90deg,#1f1f1f_1px,transparent_1px)] bg-[size:36px_36px] p-[9%]">
          <div aria-hidden="true" className="absolute inset-0 bg-[radial-gradient(circle_at_50%_48%,rgba(140,140,138,0.5),rgba(19,19,19,0)_62%)]" />
          <TeeMockup
            colorHex={colour.hex}
            view={view}
            selected={placements}
            active={active}
            artwork={preview}
            onAreaClick={togglePlacement}
            title={`${colour.name} T-shirt, ${view}. Click an area to add or remove a print.`}
            className="relative w-full drop-shadow-[0_30px_40px_rgba(0,0,0,0.55)]"
          />
          <div role="radiogroup" aria-label="Side of the T-shirt" className="absolute top-3.5 left-3.5 flex">
            {(["front", "back"] as const).map((v) => (
              <button
                key={v}
                type="button"
                role="radio"
                aria-checked={view === v}
                onClick={() => setView(v)}
                className={cn("eyebrow h-9 border px-3.5 text-[11px]", view === v ? "border-white bg-white text-ink" : "border-[#4a4a4a] text-[#c9c9c9] hover:border-white")}
              >
                {v}
              </button>
            ))}
          </div>
          <span className="eyebrow absolute top-5 right-4.5 text-right text-[10px] text-[#a3a3a3]">Tap an area to print there</span>
          <span className="eyebrow absolute bottom-4 left-4.5 text-[10px] text-[#8f8f8f]">Mock-up only · final artwork is confirmed with you</span>
        </div>
        <dl className="grid grid-cols-2 gap-x-5 gap-y-3.5 bg-white p-5">
          <Summary label="T-shirt" value={colour.name} />
          <Summary label="Size × Qty" value={`${size} × ${quantity}`} />
          <Summary label="Print areas" value={placements.map(placementLabel).join(", ") || "None yet"} />
          <Summary label="Artwork" value={String(artworks.length)} />
          <div className="col-span-2 flex justify-between gap-3 border-t border-[#ededea] pt-3.5">
            <dt className="eyebrow text-[10px] text-smoke">Price</dt>
            <dd className="text-sm font-semibold">Quoted on WhatsApp</dd>
          </div>
        </dl>
      </aside>

      {/* Form */}
      <form onSubmit={onSubmit} noValidate className="flex min-w-0 flex-[999_1_520px] flex-col gap-11">
        <Section index="01" title="Your T-shirt">
          <div className="flex flex-wrap gap-x-10 gap-y-7">
            <Controller
              control={form.control}
              name="colorName"
              render={({ field: f }) => (
                <div className="flex flex-col gap-3">
                  <span className="text-sm font-semibold">
                    Colour: <span className="font-normal">{f.value}</span>
                  </span>
                  <div role="radiogroup" aria-label="T-shirt colour" className="flex flex-wrap gap-3.5">
                    {options.colours.map((c) => (
                      <button
                        key={c.name}
                        type="button"
                        role="radio"
                        aria-checked={f.value === c.name}
                        aria-label={`${c.name} colour`}
                        title={c.name}
                        onClick={() => f.onChange(c.name)}
                        style={{ backgroundColor: c.hex }}
                        className={cn("size-9 rounded-full border border-black/25", f.value === c.name && "shadow-[0_0_0_3px_#f3f3f1,0_0_0_4.5px_#0a0a0a]")}
                      />
                    ))}
                  </div>
                  <FieldError message={errors.colorName?.message} />
                </div>
              )}
            />
            <Controller
              control={form.control}
              name="quantity"
              render={({ field: f }) => (
                <div className="flex flex-col gap-3">
                  <span className="text-sm font-semibold">Quantity</span>
                  <div className="inline-flex h-11.5 items-center self-start border-[1.5px] border-ink bg-white">
                    <button type="button" aria-label="Decrease quantity" disabled={f.value <= 1} onClick={() => f.onChange(f.value - 1)} className="flex h-full w-11 items-center justify-center disabled:opacity-40">
                      <MinusIcon className="size-3.5" />
                    </button>
                    <span className="min-w-8 text-center font-bold" aria-live="polite">
                      {f.value}
                    </span>
                    <button type="button" aria-label="Increase quantity" disabled={f.value >= 500} onClick={() => f.onChange(f.value + 1)} className="flex h-full w-11 items-center justify-center disabled:opacity-40">
                      <PlusIcon className="size-3.5" />
                    </button>
                  </div>
                </div>
              )}
            />
          </div>

          <Controller
            control={form.control}
            name="size"
            render={({ field: f }) => (
              <div className="mt-2 flex flex-col gap-3">
                <span className="text-sm font-semibold">Size</span>
                <div role="radiogroup" aria-label="Size" className="flex flex-wrap gap-2">
                  {options.sizes.map((s) => (
                    <button
                      key={s}
                      type="button"
                      role="radio"
                      aria-checked={f.value === s}
                      onClick={() => f.onChange(s)}
                      className={cn("h-11.5 min-w-15 border-[1.5px] px-4.5 text-sm font-semibold", f.value === s ? "border-ink bg-ink text-white" : "border-[#d0d0cd] bg-white hover:border-ink")}
                    >
                      {s}
                    </button>
                  ))}
                </div>
                <FieldError message={errors.size?.message} />
                <span className="text-[13px] text-smoke">Ordering several sizes? Add the breakdown in your instructions below.</span>
              </div>
            )}
          />
        </Section>

        <Section index="02" title="Print areas">
          <p className="-mt-2 text-[15px] text-graphite">Pick where you want prints. You can also tap the areas on the T-shirt preview.</p>
          <div role="group" aria-label="Print areas (choose one or more)" className="grid grid-cols-[repeat(auto-fit,minmax(150px,1fr))] gap-3">
            {PLACEMENTS.map((p) => {
              const on = placements.includes(p.value);
              return (
                <button
                  key={p.value}
                  type="button"
                  aria-pressed={on}
                  onClick={() => togglePlacement(p.value)}
                  className={cn("flex flex-col items-start gap-1.5 border-[1.5px] bg-white p-4 text-left", on ? "border-ink shadow-[inset_0_0_0_1px_#0a0a0a]" : "border-[#d0d0cd] hover:border-ink")}
                >
                  <span className="flex w-full items-center justify-between gap-2 text-base font-bold">
                    {p.label} {on && <CheckIcon className="size-4 shrink-0" aria-hidden="true" />}
                  </span>
                  <span className="text-[13px] text-smoke">{p.note}</span>
                  {p.view && <span className="eyebrow text-[10px] text-smoke">{p.view}</span>}
                </button>
              );
            })}
          </div>
          <FieldError message={errors.placements?.message} />
        </Section>

        <Section index="03" title="Your artwork">
          <p className="-mt-2 text-[15px] text-graphite">Upload your logo or art for each area, draw a quick sketch, or just describe it. Anything helps.</p>

          {areaRows.length > 0 && (
            <ul className="flex flex-col gap-3">
              {areaRows.map((p) => {
                const items = artworks.filter((a) => a.placement === p.value);
                return (
                  <li key={p.value} className={cn("flex flex-col gap-3 border-[1.5px] bg-white p-4", active === p.value ? "border-ink" : "border-[#e3e3e0]")}>
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <button
                        type="button"
                        onClick={() => {
                          setActive(p.value);
                          if (p.view) setView(p.view);
                        }}
                        className="flex flex-col items-start text-left"
                      >
                        <span className="text-[15px] font-bold">{p.label}</span>
                        <span className="text-[13px] text-smoke">{p.note}</span>
                      </button>
                      <FilePicker label={`Upload artwork for ${p.label}`} disabled={full} onFiles={(fl) => addFiles(fl, p.value)} onOpen={() => setActive(p.value)} />
                    </div>
                    {items.length > 0 && <Thumbs items={items} onRemove={removeArtwork} />}
                  </li>
                );
              })}
            </ul>
          )}

          <div className="flex flex-col gap-3 border-[1.5px] border-[#e3e3e0] bg-white p-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-col">
                <span className="text-[15px] font-bold">Other references &amp; sketches</span>
                <span className="text-[13px] text-smoke">Inspiration photos, fonts you like, or a drawing of your idea.</span>
              </div>
              <div className="flex flex-wrap gap-2">
                <button type="button" disabled={full || sketching} onClick={() => setSketching(true)} className="flex h-10 items-center gap-2 border-[1.5px] border-ink px-3.5 text-[13px] font-semibold disabled:opacity-40">
                  <PencilLineIcon className="size-4" aria-hidden="true" /> Draw a sketch
                </button>
                <FilePicker label="Upload reference images" multiple disabled={full} onFiles={(fl) => addFiles(fl, null)} />
              </div>
            </div>
            {sketching && (
              <SketchPad
                colorHex={colour.hex}
                initialView={view}
                onCancel={() => setSketching(false)}
                onSave={(file) => {
                  addFiles([file], null, true);
                  setSketching(false);
                }}
              />
            )}
            {general.length > 0 && <Thumbs items={general} onRemove={removeArtwork} />}
          </div>

          <FieldError message={fileError ?? undefined} />
          <span className="-mt-1 flex items-center gap-2 text-[13px] text-smoke">
            <LockIcon className="size-3.5" aria-hidden="true" /> JPG, PNG or WEBP · up to {MAX_IMAGE_BYTES / 1024 / 1024} MB each · max {MAX_IMAGES} in total. Stored privately; only the ORACK team can see them.
          </span>

          <div className="flex flex-col gap-2">
            <label htmlFor="designDescription" className="text-sm font-semibold">
              Describe your design <span className="text-destructive">*</span>
            </label>
            <textarea
              id="designDescription"
              rows={4}
              placeholder="e.g. Our team name in bold letters across the back, small logo on the left chest, white ink."
              className={cn(field, "resize-y")}
              aria-invalid={!!errors.designDescription}
              {...form.register("designDescription")}
            />
            <FieldError message={errors.designDescription?.message} />
          </div>

          <div className="flex flex-col gap-2">
            <label htmlFor="additionalInstructions" className="text-sm font-semibold">
              Additional instructions <span className="font-normal text-smoke">(optional)</span>
            </label>
            <textarea id="additionalInstructions" rows={3} placeholder="Ink colours, print sizes, size breakdown, deadline, anything else." className={cn(field, "resize-y")} {...form.register("additionalInstructions")} />
          </div>
        </Section>

        <Section index="04" title="Your details">
          <div className="grid grid-cols-[repeat(auto-fit,minmax(220px,1fr))] gap-4">
            <div className="flex flex-col gap-2">
              <label htmlFor="customerName" className="text-sm font-semibold">
                Full name <span className="text-destructive">*</span>
              </label>
              <input id="customerName" autoComplete="name" className={field} aria-invalid={!!errors.customerName} {...form.register("customerName")} />
              <FieldError message={errors.customerName?.message} />
            </div>
            <div className="flex flex-col gap-2">
              <label htmlFor="customerPhone" className="text-sm font-semibold">
                WhatsApp number <span className="text-destructive">*</span>
              </label>
              <input id="customerPhone" type="tel" autoComplete="tel" placeholder="07X XXX XXXX" className={field} aria-invalid={!!errors.customerPhone} {...form.register("customerPhone")} />
              <FieldError message={errors.customerPhone?.message} />
            </div>
          </div>
        </Section>

        <div className="flex flex-col gap-3.5 border-t-2 border-ink pt-7">
          {serverError && (
            <p role="alert" className="text-sm font-semibold text-destructive">
              {serverError}
            </p>
          )}
          <button type="submit" disabled={pending} className={cta({ block: true, className: "min-h-14" })}>
            {pending ? (progress ?? "Sending…") : "Send request"} <ArrowRightIcon className="arrow" />
          </button>
          <p className="text-center text-[13px] leading-normal text-smoke">
            You&apos;ll get a request reference, then we&apos;ll open WhatsApp with your request written out. Our team replies with a quotation.
          </p>
        </div>
      </form>
    </div>
  );
}

function FilePicker({ label, multiple, disabled, onFiles, onOpen }: { label: string; multiple?: boolean; disabled?: boolean; onFiles: (files: FileList | null) => void; onOpen?: () => void }) {
  return (
    <label className={cn("relative flex h-10 items-center gap-2 border-[1.5px] border-dashed border-[#9a9a97] bg-[#fafaf9] px-3.5 text-[13px] font-semibold transition-colors", disabled ? "opacity-40" : "cursor-pointer hover:border-ink hover:bg-white")}>
      <input
        type="file"
        multiple={multiple}
        disabled={disabled}
        accept={ALLOWED_IMAGE_TYPES.join(",")}
        className="absolute inset-0 cursor-pointer opacity-0 disabled:cursor-not-allowed"
        aria-label={label}
        onClick={onOpen}
        onChange={(e) => {
          onFiles(e.target.files);
          e.target.value = "";
        }}
      />
      <UploadIcon className="size-4" aria-hidden="true" /> Upload
    </label>
  );
}

function Thumbs({ items, onRemove }: { items: Artwork[]; onRemove: (id: string) => void }) {
  return (
    <ul className="flex flex-wrap gap-2.5">
      {items.map((a) => (
        <li key={a.id} className="relative flex w-24 flex-col gap-1">
          <span className="block aspect-square overflow-hidden border border-[#e3e3e0] bg-[#fafaf9]">
            {/* Local blob preview: next/image can't optimise it. */}
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={a.url} alt={a.sketch ? "Your sketch" : `Preview of ${a.file.name}`} className="size-full object-contain" />
          </span>
          <span className="truncate text-[11px] text-smoke" title={a.file.name}>
            {a.sketch ? "Sketch" : a.file.name}
          </span>
          <button type="button" aria-label={`Remove ${a.sketch ? "sketch" : a.file.name}`} onClick={() => onRemove(a.id)} className="absolute top-1 right-1 flex size-6 items-center justify-center rounded-full bg-ink text-white">
            <XIcon className="size-3" />
          </button>
        </li>
      ))}
    </ul>
  );
}

function Section({ index, title, children }: { index: string; title: string; children: React.ReactNode }) {
  return (
    <fieldset className="flex flex-col gap-4">
      <legend className="mb-4 flex items-baseline gap-3.5">
        <span className="eyebrow text-xs text-smoke">{index}</span>
        <span className="display text-[40px]">{title}</span>
      </legend>
      {children}
    </fieldset>
  );
}

function Summary({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <dt className="eyebrow text-[10px] text-smoke">{label}</dt>
      <dd className="mt-1 font-semibold">{value}</dd>
    </div>
  );
}

function FieldError({ message }: { message?: string }) {
  return message ? <p className="text-[13px] font-medium text-destructive">{message}</p> : null;
}

const NEXT_STEPS = [
  { title: "New request", body: "Saved with your reference. You are here." },
  { title: "Under review", body: "We check your design and references." },
  { title: "Quotation", body: "Pricing and timing sent on WhatsApp." },
  { title: "Your approval", body: "Accept the quote and it becomes an order." },
  { title: "Print & deliver", body: "Made for you and shipped islandwide." },
];

function SuccessView({ result, onRestart }: { result: Success; onRestart: () => void }) {
  return (
    <div className="flex flex-wrap items-start gap-[clamp(32px,5vw,64px)]">
      <div className="flex min-w-0 flex-[999_1_520px] flex-col gap-7">
        <span className="flex size-16 items-center justify-center rounded-full bg-ink text-white">
          <CheckIcon className="size-7.5" aria-hidden="true" />
        </span>
        <h2 className="display text-[clamp(52px,6vw,88px)]">Request received.</h2>
        <p className="max-w-[560px] text-[17px] leading-relaxed text-graphite">
          Send it to us on WhatsApp so we can start reviewing. You&apos;ll receive a quotation there. This request is not an order, and you won&apos;t be charged unless you accept the quote.
        </p>
        <div className="flex max-w-[560px] items-center justify-between gap-4 border-[1.5px] border-ink bg-white px-5 py-4.5">
          <span className="eyebrow text-smoke">Request reference</span>
          <span className="font-mono text-lg">{result.reference}</span>
        </div>
        <div className="flex flex-wrap gap-3">
          <a href={result.whatsappUrl} target="_blank" rel="noopener noreferrer" className={cta({ className: "min-h-14" })}>
            Send on WhatsApp <ArrowRightIcon className="arrow" />
          </a>
          <button type="button" onClick={onRestart} className={cta({ tone: "outline-dark", className: "min-h-14" })}>
            New request
          </button>
        </div>
        <div className="flex max-w-[560px] flex-col gap-2.5">
          <span className="eyebrow text-smoke">Message preview</span>
          <pre className="border border-[#e3e3e0] bg-white p-4.5 font-mono text-[13px] leading-relaxed whitespace-pre-wrap text-[#1a1a1a]">{result.message}</pre>
        </div>
        {result.requestedImages > 0 && (result.failedCount > 0 || !result.imageStorageAvailable) && (
          <p role="status" className="max-w-[560px] border border-[#f3d9a4] bg-[#fff7e6] p-3.5 text-sm text-[#8a5300]">
            {result.uploadedCount > 0
              ? `${result.uploadedCount} of ${result.requestedImages} images uploaded. Please send the rest to us on WhatsApp.`
              : "We couldn't upload your images. Please attach them in the WhatsApp chat instead."}
          </p>
        )}
        {result.uploadedCount > 0 && result.failedCount === 0 && (
          <p className="max-w-[560px] text-sm text-smoke">
            {result.uploadedCount === 1 ? "1 image" : `${result.uploadedCount} images`} received privately.
          </p>
        )}
      </div>
      <aside aria-label="What happens next" className="min-w-0 flex-[1_1_360px] bg-ink p-8 text-white">
        <h3 className="display mb-6 text-4xl">What happens next</h3>
        <ol className="flex flex-col">
          {NEXT_STEPS.map((s, i) => (
            <li key={s.title} className="flex gap-4 border-t border-[#262626] py-3.5 last:border-b">
              <span className={cn("mt-1 size-3 shrink-0 rounded-full", i === 0 ? "bg-white" : "border-[1.5px] border-[#8f8f8f]")} aria-hidden="true" />
              <div>
                <div className="font-semibold">{s.title}</div>
                <div className="mt-0.5 text-sm text-[#a3a3a3]">{s.body}</div>
              </div>
            </li>
          ))}
        </ol>
      </aside>
    </div>
  );
}
