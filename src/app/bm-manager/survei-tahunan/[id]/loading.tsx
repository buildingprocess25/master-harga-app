import { AppLayoutShell } from "@/components/global/AppLayoutShell";
import { DetailPengajuanSkeleton } from "@/components/global/LoadingSkeletons";

export default function DetailSurveiTahunanLoading() {
  return (
    <AppLayoutShell>
      <DetailPengajuanSkeleton />
    </AppLayoutShell>
  );
}
