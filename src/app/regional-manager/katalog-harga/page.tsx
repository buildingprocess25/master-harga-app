import { AppLayoutShell } from "@/components/global";
import { WorkspacePageHeader } from "@/components/global/WorkspaceToolbar";
import { TabelMatriksCabang } from "@/components/katalog/TabelMatriksCabang";
import { requireRolePage } from "@/lib/auth/require-role";
import { getCabangWewenang } from "@/lib/services/kuorum-service";
import { getMatriksHargaPerCabang } from "@/lib/services/master-harga-service";

export default async function KatalogRegionalPage() {
  const user = await requireRolePage(["REGIONAL_MANAGER"]);
  const wewenang = await getCabangWewenang(user.id, user.role);
  const allowedCabangIds = wewenang === "SEMUA" ? undefined : wewenang;

  const initialData = await getMatriksHargaPerCabang(
    { allowedCabangIds, includeMargin: false },
    1
  );

  return (
    <AppLayoutShell
      user={user}
      breadcrumbs={[
        { label: "Regional Manager", href: "/regional-manager" },
        { label: "Master Harga" },
      ]}
    >
      <div className="space-y-4">
        <WorkspacePageHeader
          title="Master Harga Satuan"
          subtitle="Daftar harga resmi cabang dan wilayah dalam cakupan regional Anda."
        />
        <TabelMatriksCabang initialData={initialData} readonly={true} />
      </div>
    </AppLayoutShell>
  );
}
