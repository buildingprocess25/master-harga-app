"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { AppLayoutShell } from "@/components/global/AppLayoutShell";
import { TablePageSkeleton } from "@/components/global/LoadingSkeletons";

export default function BuildingCoordinatorRevisiRedirect() {
  const router = useRouter();

  useEffect(() => {
    router.replace("/building-coordinator");
  }, [router]);

  return (
    <AppLayoutShell>
      <TablePageSkeleton />
    </AppLayoutShell>
  );
}
