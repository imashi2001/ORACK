"use server";

import { logActivity } from "@/features/admin/activity";
import type { ActionResult } from "@/features/admin/labels";
import { authorizeAction, SETTINGS_ROLES } from "@/features/auth/dal";
import { customizerOptionsSchema } from "@/features/customization/options";
import { refreshStorefront } from "@/features/products/refresh";
import { SETTINGS_TAG } from "@/features/settings/queries";
import { siteConfig } from "@/config/site";
import { getPrisma } from "@/lib/prisma";

/** Saves the T-shirt colours and sizes offered in the Custom studio. */
export async function saveCustomizerOptions(input: unknown): Promise<ActionResult> {
  const auth = await authorizeAction(SETTINGS_ROLES);
  if (!auth.ok) return auth;
  const parsed = customizerOptionsSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0]?.message ?? "Please check the colours and sizes." };
  const customizer = { colours: parsed.data.colours.map((c) => ({ name: c.name, hex: c.hex.toLowerCase() })), sizes: parsed.data.sizes.map((s) => s.toUpperCase()) };
  await getPrisma().businessSetting.upsert({
    where: { id: 1 },
    update: { customizer },
    create: { id: 1, whatsappNumber: siteConfig.whatsappNumber, customizer },
  });
  await logActivity({ userId: auth.user.id, action: "settings.customizer", entityType: "BusinessSetting", entityId: "1" });
  refreshStorefront(SETTINGS_TAG);
  return { ok: true };
}
