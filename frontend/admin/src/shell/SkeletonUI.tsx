import React from 'react';

export interface ShimmerBlockProps {
  className?: string;
}

export function ShimmerBlock({ className = '' }: ShimmerBlockProps) {
  return <div aria-hidden="true" className={`bt-skel-block wm-skeleton ${className}`.trim()} />;
}

export function SettingsSplitSkeleton() {
  return (
    <div
      role="status"
      aria-live="polite"
      aria-busy="true"
      className="flex flex-col lg:flex-row items-start grow gap-5 lg:gap-7.5 min-w-0"
    >
      <span className="sr-only">Đang tải dữ liệu cấu hình hệ thống…</span>
      <div className="w-full lg:w-[270px] shrink-0 kt-card p-3.5 grid gap-2.5" aria-hidden="true">
        <ShimmerBlock className="h-9 w-full rounded-lg mb-1" />
        {[0, 1, 2, 3, 4, 5, 6].map((idx) => (
          <div key={idx} className="flex items-center justify-between gap-2 px-2 py-2 rounded-lg">
            <div className="flex items-center gap-2.5 min-w-0 flex-1">
              <ShimmerBlock className="size-7 rounded-md shrink-0" />
              <ShimmerBlock className={`h-3.5 rounded ${idx % 2 === 0 ? 'w-32' : 'w-24'}`} />
            </div>
            <ShimmerBlock className="h-5 w-14 rounded-full shrink-0" />
          </div>
        ))}
      </div>

      <div className="kt-card grow min-w-0 w-full" aria-hidden="true">
        <div className="kt-card-header py-4 flex-wrap gap-3">
          <div className="flex items-center gap-3">
            <ShimmerBlock className="size-10 rounded-lg shrink-0" />
            <div className="grid gap-2">
              <ShimmerBlock className="h-4 w-56 rounded" />
              <ShimmerBlock className="h-3 w-80 max-w-full rounded" />
            </div>
          </div>
          <div className="flex items-center gap-2">
            <ShimmerBlock className="h-7 w-24 rounded-md" />
            <ShimmerBlock className="h-7 w-32 rounded-md" />
          </div>
        </div>

        <div className="px-5 py-3 border-b border-border flex items-center gap-5">
          <ShimmerBlock className="h-4 w-20 rounded" />
          <ShimmerBlock className="h-4 w-16 rounded" />
          <ShimmerBlock className="h-4 w-20 rounded" />
          <ShimmerBlock className="h-4 w-16 rounded" />
        </div>

        <div className="kt-card-content grid grid-cols-1 md:grid-cols-2 gap-5">
          {[0, 1, 2, 3].map((i) => (
            <div key={i} className="grid gap-2">
              <ShimmerBlock className="h-3.5 w-36 rounded" />
              <ShimmerBlock className="h-3 w-52 rounded" />
              <ShimmerBlock className="h-9 w-full rounded-lg" />
            </div>
          ))}
          <div className="md:col-span-2 rounded-xl border border-border bg-muted/30 p-4 grid gap-3">
            <div className="flex items-center justify-between gap-2">
              <ShimmerBlock className="h-4 w-48 rounded" />
              <ShimmerBlock className="h-5 w-24 rounded-full" />
            </div>
            <ShimmerBlock className="h-9 w-full rounded-lg" />
          </div>
        </div>

        <div className="kt-card-footer justify-end gap-2.5">
          <ShimmerBlock className="h-9 w-28 rounded-lg" />
          <ShimmerBlock className="h-9 w-28 rounded-lg" />
          <ShimmerBlock className="h-9 w-32 rounded-lg" />
        </div>
      </div>
    </div>
  );
}

export function CrawlVaultSkeleton() {
  return (
    <div role="status" aria-live="polite" aria-busy="true" className="grid grid-cols-1 lg:grid-cols-2 gap-5">
      <span className="sr-only">Đang tải cấu hình cổng thu thập và kho phiên…</span>
      {[0, 1, 2, 3].map((i) => (
        <div key={i} className="kt-card" aria-hidden="true">
          <div className="kt-card-header py-3.5 flex items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <ShimmerBlock className="size-10 rounded-xl shrink-0" />
              <div className="grid gap-1.5">
                <ShimmerBlock className="h-4 w-40 rounded" />
                <ShimmerBlock className="h-3 w-28 rounded" />
              </div>
            </div>
            <ShimmerBlock className="h-6 w-20 rounded-full" />
          </div>
          <div className="kt-card-content grid gap-3">
            <ShimmerBlock className="h-3 w-full rounded" />
            <ShimmerBlock className="h-2.5 w-full rounded-full" />
            <div className="grid grid-cols-2 gap-3 pt-1">
              <ShimmerBlock className="h-9 w-full rounded-lg" />
              <ShimmerBlock className="h-9 w-full rounded-lg" />
            </div>
          </div>
        </div>
      ))}
    </div>
  );
}

export function RecoveryBodySkeleton() {
  return (
    <div aria-hidden="true" data-testid="recovery-loading-skeleton" className="grid gap-5">
      <div className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-6 gap-3.5">
        {[0, 1, 2, 3, 4, 5].map((i) => (
          <div key={i} className="rounded-xl border border-border bg-muted/20 p-3.5 grid gap-2">
            <ShimmerBlock className="h-3 w-24 rounded" />
            <ShimmerBlock className="h-6 w-14 rounded" />
            <ShimmerBlock className="h-2.5 w-32 rounded" />
          </div>
        ))}
      </div>
      <div className="rounded-xl border border-border p-4 grid gap-3">
        {[0, 1, 2, 3].map((r) => (
          <div key={r} className="flex items-center justify-between gap-3 py-1.5">
            <ShimmerBlock className="h-3.5 w-32 rounded" />
            <ShimmerBlock className="h-3.5 w-16 rounded" />
            <ShimmerBlock className="h-3.5 w-16 rounded" />
            <ShimmerBlock className="h-3.5 w-16 rounded" />
          </div>
        ))}
      </div>
    </div>
  );
}
