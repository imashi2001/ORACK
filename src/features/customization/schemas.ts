import { z } from "zod";
import { phoneSchema } from "@/features/orders/schemas";

// Defaults until the business decides final limits.
export const ALLOWED_IMAGE_TYPES = ["image/jpeg", "image/png", "image/webp"] as const;
export const MAX_IMAGE_BYTES = 5 * 1024 * 1024;
export const MAX_IMAGES = 8;

export type MockupView = "front" | "back";

/** Rectangle on the 400×440 T-shirt mock-up, optionally rotated around its centre. */
export interface PrintArea {
  x: number;
  y: number;
  w: number;
  h: number;
  rotate?: number;
}

/** Print areas. Left/right are the wearer's, so the left chest shows on the viewer's right. */
export const PLACEMENTS = [
  { value: "LEFT_CHEST", label: "Left chest logo", note: "Small logo over the heart", view: "front", area: { x: 226, y: 92, w: 48, h: 48 } },
  { value: "FRONT", label: "Front", note: "Centre chest, up to A4", view: "front", area: { x: 140, y: 150, w: 120, h: 180 } },
  { value: "BACK_NECK", label: "Back neck", note: "Small print below the collar", view: "back", area: { x: 176, y: 66, w: 48, h: 26 } },
  { value: "BACK", label: "Back", note: "Large back print, up to A3", view: "back", area: { x: 125, y: 110, w: 150, h: 220 } },
  { value: "RIGHT_SLEEVE", label: "Right sleeve", note: "Small sleeve mark", view: "front", area: { x: 53, y: 123, w: 34, h: 34, rotate: 45 } },
  { value: "LEFT_SLEEVE", label: "Left sleeve", note: "Small sleeve mark", view: "front", area: { x: 313, y: 123, w: 34, h: 34, rotate: -45 } },
  { value: "OTHER", label: "Somewhere else", note: "Explain in your description", view: null, area: null },
] as const satisfies readonly { value: string; label: string; note: string; view: MockupView | null; area: PrintArea | null }[];

export type PlacementValue = (typeof PLACEMENTS)[number]["value"];
export const placementValues = PLACEMENTS.map((p) => p.value) as [PlacementValue, ...PlacementValue[]];

export function placementLabel(value: string): string {
  return PLACEMENTS.find((p) => p.value === value)?.label ?? value;
}

export const customizationFormSchema = z.object({
  colorName: z.string().trim().min(1, "Choose a colour").max(30),
  size: z.string().trim().min(1, "Choose a size").max(8),
  quantity: z.number().int().min(1).max(500),
  placements: z.array(z.enum(placementValues)).min(1, "Choose at least one print area"),
  designDescription: z.string().trim().min(10, "Tell us a bit more about your design (at least 10 characters)").max(1000),
  additionalInstructions: z.string().trim().max(1000).optional(),
  customerName: z.string().trim().min(2, "Please enter your name").max(80),
  customerPhone: phoneSchema,
});

export type CustomizationFormValues = z.infer<typeof customizationFormSchema>;

export const imageMetaSchema = z.object({
  name: z.string().max(200),
  type: z.enum(ALLOWED_IMAGE_TYPES),
  size: z.number().int().positive().max(MAX_IMAGE_BYTES),
  /** Print area the artwork is for; null = general reference. */
  placement: z.enum(placementValues).nullable().optional(),
  /** Drawn in the sketch pad. */
  sketch: z.boolean().optional(),
});

export const submitCustomizationSchema = customizationFormSchema.extend({
  idempotencyKey: z.uuid(),
  images: z.array(imageMetaSchema).max(MAX_IMAGES),
});

export type SubmitCustomizationInput = z.infer<typeof submitCustomizationSchema>;

/** Step 1: request saved. `uploads` are presigned PUT URLs for each image, in the order sent. */
export type SubmitCustomizationResult =
  | { ok: true; requestId: string; reference: string; uploads: { index: number; uploadUrl: string }[]; imageStorageAvailable: boolean }
  | { ok: false; error: string; fieldErrors?: Record<string, string[]> };

export const finalizeCustomizationSchema = z.object({
  requestId: z.string().min(1).max(40),
  idempotencyKey: z.uuid(),
});

/** Step 2: uploads verified, WhatsApp message ready. */
export type FinalizeCustomizationResult =
  | { ok: true; reference: string; message: string; whatsappUrl: string; uploadedCount: number; failedCount: number }
  | { ok: false; error: string };

/** Name stored on every Custom studio request (there is no catalogue product any more). */
export const CUSTOM_GARMENT_NAME = "Custom T-shirt";
