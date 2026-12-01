import Link from "next/link";
import { LayoutList, Table2 } from "lucide-react";
import { AppLayoutShell } from "@/components/global";
import { WorkspacePageHeader } from "@/components/global/WorkspaceToolbar";
import { TabelMatriksCabang } from "@/components/katalog/TabelMatriksCabang";
import { requireRolePage } from "@/lib/auth/require-role";
import { getCabangWewenang } from "@/lib/services/kuorum-service";
import { getMatriksHargaPerCabang } from "@/lib/services/master-harga-service";

export default async function MatriksHargaRegionalPage() {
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
        { label: "Master Harga", href: "/regional-manager/katalog-harga" },
        { label: "Matriks Cabang" },
      ]}
    >
      <div className="space-y-4">
        <WorkspacePageHeader
          title="Matriks Perbandingan Harga Regional"
          subtitle="Bandingkan harga resmi antar cabang dalam cakupan wilayah kerja Anda."
        />

        {/* Switcher Tampilan Master Harga */}
        <div className="bg-white border-2 border-slate-300 rounded-xl px-3 sm:px-4 flex items-center gap-1 overflow-x-auto shadow-2xs">
          <Link
            href="/regional-manager/katalog-harga"
            className="inline-flex items-center gap-2 px-3 py-2.5 text-xs font-bold border-b-2 border-transparent text-slate-600 hover:text-slate-900 whitespace-nowrap"
          >
            <LayoutList className="w-4 h-4" />
            <span>Ringkasan per Item</span>
          </Link>
          <span className="inline-flex items-center gap-2 px-3 py-2.5 text-xs font-bold border-b-2 -mb-[2px] border-[#005BAC] text-[#005BAC] whitespace-nowrap">
            <Table2 className="w-4 h-4" />
            <span>Matriks Cabang</span>
          </span>
        </div>

        <TabelMatriksCabang initialData={initialData} readonly={true} />
      </div>
    </AppLayoutShell>
  );
}
