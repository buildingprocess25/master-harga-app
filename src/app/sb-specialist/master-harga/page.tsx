import { Suspense } from "react";
import { AppLayoutShell, TableSectionSkeleton } from "@/components/global";
import { WorkspacePageHeader } from "@/components/global/WorkspaceToolbar";
import { TabelMatriksCabang } from "@/components/katalog/TabelMatriksCabang";
import { requireRolePage } from "@/lib/auth/require-role";
import { getMatriksHargaPerCabang } from "@/lib/services/master-harga-service";

async function MasterHargaSnbContent() {
  const initialData = await getMatriksHargaPerCabang({ includeMargin: true }, 1);
  return <TabelMatriksCabang initialData={initialData} readonly={false} />;
}

export default async function MasterHargaSnbPage() {
  const user = await requireRolePage(["SB_SPECIALIST"]);

  return (
    <AppLayoutShell
      user={user}
      breadcrumbs={[
        { label: "S&B Specialist", href: "/sb-specialist" },
        { label: "Master Harga" },
      ]}
    >
      <div className="space-y-4">
        <WorkspacePageHeader
          title="Master Harga Satuan"
          subtitle="Daftar harga resmi per cabang dan wilayah dalam satu tabel perbandingan."
        />
        <Suspense fallback={<TableSectionSkeleton />}>
          <MasterHargaSnbContent />
        </Suspense>
      </div>
    </AppLayoutShell>
  );
}
