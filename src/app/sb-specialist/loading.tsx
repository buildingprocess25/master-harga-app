import { AppLayoutShell } from "@/components/global/AppLayoutShell";
import { TablePageSkeleton } from "@/components/global/LoadingSkeletons";

export default function SbSpecialistLoading() {
  return (
    <AppLayoutShell>
      <TablePageSkeleton />
    </AppLayoutShell>
  );
}
