import { Suspense } from "react";
import { MetricsAndTableSkeleton } from "@/components/global";
import { KontenKatalog, SearchParams } from "@/components/katalog/KontenKatalog";
import { requireInternal } from "./_lib/require-internal";

export default async function KatalogMasterHargaPage({
  searchParams,
}: {
  searchParams: Promise<SearchParams>;
}) {
  await requireInternal();
  const sp = await searchParams;
  const suspenseKey = JSON.stringify(sp);

  return (
    <Suspense key={suspenseKey} fallback={<MetricsAndTableSkeleton />}>
      <KontenKatalog sp={sp} basePath="/master-harga" />
    </Suspense>
  );
}
