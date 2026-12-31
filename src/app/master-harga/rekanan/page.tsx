import { Suspense } from "react";
import { TableSectionSkeleton } from "@/components/global";
import { KontenRekananParked } from "@/components/kuorum/KontenRekananParked";
import { ROLE_UNPARK, requireInternal } from "../_lib/require-internal";

export default async function RekananParkedPage() {
  const user = await requireInternal(ROLE_UNPARK);
  return (
    <Suspense fallback={<TableSectionSkeleton />}>
      <KontenRekananParked user={user} />
    </Suspense>
  );
}
