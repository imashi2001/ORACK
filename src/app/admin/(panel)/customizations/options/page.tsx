import type { Metadata } from "next";
import { Suspense } from "react";
import { PageHeader, PanelSkeleton } from "@/features/admin/components/ui";
import { CustomizerOptionsForm } from "@/features/admin/customizations/options-form";
import { requireAdmin, SETTINGS_ROLES } from "@/features/auth/dal";
import { parseCustomizerOptions } from "@/features/customization/options";
import { getPrisma } from "@/lib/prisma";

export const metadata: Metadata = { title: "T-shirt options" };

export default function CustomizerOptionsPage() {
  return (
    <>
      <PageHeader
        title="T-shirt options"
        back={{ href: "/admin/customizations", label: "Custom requests" }}
        description="Choose the T-shirt colours and sizes customers can design on in the Custom studio."
      />
      <Suspense fallback={<PanelSkeleton />}>
        <Options />
      </Suspense>
    </>
  );
}

async function Options() {
  await requireAdmin(SETTINGS_ROLES);
  const row = await getPrisma().businessSetting.findUnique({ where: { id: 1 }, select: { customizer: true } });
  return <CustomizerOptionsForm initial={parseCustomizerOptions(row?.customizer)} />;
}
