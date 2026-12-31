import { DetailPengajuanSkeleton } from "@/components/global/LoadingSkeletons";

export default function KontraktorDetailLoading() {
  return (
    <div className="max-w-6xl mx-auto py-4">
      <DetailPengajuanSkeleton />
    </div>
  );
}
