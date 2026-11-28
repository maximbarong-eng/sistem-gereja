import { SkeletonCards, SkeletonTable } from '@/components/ui';

export default function Loading() {
  return (
    <div className="space-y-6">
      <div className="space-y-2">
        <div className="app-skeleton h-7 w-52" />
        <div className="app-skeleton h-3 w-80 max-w-full" />
      </div>
      <SkeletonCards />
      <SkeletonTable />
    </div>
  );
}
