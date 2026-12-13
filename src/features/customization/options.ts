import { z } from "zod";

/** T-shirt colours and sizes customers can pick in the Custom studio. Set in Admin → Custom requests → T-shirt options. */
export interface CustomizerColour {
  name: string;
  hex: string;
}
export interface CustomizerOptions {
  colours: CustomizerColour[];
  sizes: string[];
}

export const MAX_CUSTOMIZER_COLOURS = 20;
export const MAX_CUSTOMIZER_SIZES = 12;

const colourSchema = z.object({
  name: z.string().trim().min(1, "Every colour needs a name").max(30),
  hex: z.string().trim().regex(/^#[0-9a-f]{6}$/i, "Use a colour like #1a1a1a"),
});

export const customizerOptionsSchema = z
  .object({
    colours: z.array(colourSchema).min(1, "Add at least one colour").max(MAX_CUSTOMIZER_COLOURS),
    sizes: z.array(z.string().trim().min(1).max(8)).min(1, "Add at least one size").max(MAX_CUSTOMIZER_SIZES),
  })
  .refine((o) => new Set(o.colours.map((c) => c.name.toLowerCase())).size === o.colours.length, "Two colours have the same name")
  .refine((o) => new Set(o.sizes.map((s) => s.toUpperCase())).size === o.sizes.length, "A size is listed twice");

export const DEFAULT_CUSTOMIZER_OPTIONS: CustomizerOptions = {
  colours: [
    { name: "Black", hex: "#111111" },
    { name: "White", hex: "#f4f4f2" },
    { name: "Ash", hex: "#a6a6a3" },
  ],
  sizes: ["S", "M", "L", "XL", "XXL"],
};

/** Reads whatever is stored (or nothing) into usable options. */
export function parseCustomizerOptions(value: unknown): CustomizerOptions {
  const parsed = customizerOptionsSchema.safeParse(value);
  return parsed.success ? parsed.data : DEFAULT_CUSTOMIZER_OPTIONS;
}
