import { AppLayoutShell } from "@/components/global/AppLayoutShell";
import { TablePageSkeleton } from "@/components/global/LoadingSkeletons";

export default function GlobalLoading() {
  return (
    <AppLayoutShell>
      <TablePageSkeleton />
    </AppLayoutShell>
  );
}
