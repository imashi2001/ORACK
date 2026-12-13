import "server-only";
import { cacheLife, cacheTag } from "next/cache";
import { SETTINGS_TAG } from "@/features/settings/queries";
import { getPrisma } from "@/lib/prisma";
import { parseCustomizerOptions, type CustomizerOptions } from "./options";

/** Colours and sizes for the Custom studio. Refreshed with the other settings. */
export async function getCustomizerOptions(): Promise<CustomizerOptions> {
  "use cache";
  cacheTag(SETTINGS_TAG);
  cacheLife("hours");
  const row = await getPrisma().businessSetting.findUnique({ where: { id: 1 }, select: { customizer: true } });
  return parseCustomizerOptions(row?.customizer);
}
