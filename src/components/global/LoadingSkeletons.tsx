"use client";

import React from "react";
import { cn } from "@/lib/utils";

/** Batang placeholder solid untuk skeleton loading (tanpa transparansi/blur). */
export function SkeletonBar({ className }: { className?: string }) {
  return (
    <div
      aria-hidden="true"
      className={cn("bg-slate-200 animate-pulse rounded-md", className)}
    />
  );
}

/**
 * Skeleton 1 kolom penuh untuk halaman detail pengajuan
 * (B&M Manager, BC, S&B Specialist, Regional Manager).
 */
export function DetailPengajuanSkeleton() {
  return (
    <div
      role="status"
      aria-busy="true"
      aria-label="Memuat rincian pengajuan"
      className="space-y-4"
    >
      {/* Header kartu tiket */}
      <div className="bg-white border-2 border-slate-200 rounded-2xl p-5 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0 flex-1">
            <SkeletonBar className="w-11 h-11 rounded-xl shrink-0" />
            <div className="space-y-2 flex-1 max-w-md">
              <SkeletonBar className="h-4 w-3/4" />
              <SkeletonBar className="h-3 w-1/2" />
            </div>
          </div>
          <div className="flex items-center gap-2">
            <SkeletonBar className="h-7 w-24 rounded-lg" />
            <SkeletonBar className="h-7 w-28 rounded-lg" />
          </div>
        </div>
      </div>

      {/* Stepper timeline */}
      <div className="bg-white border-2 border-slate-200 rounded-2xl p-4">
        <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
          {Array.from({ length: 5 }).map((_, i) => (
            <div key={i} className="flex items-center gap-2">
              <SkeletonBar className="w-7 h-7 rounded-full shrink-0" />
              <div className="space-y-1.5 flex-1">
                <SkeletonBar className="h-2.5 w-3/4" />
                <SkeletonBar className="h-2 w-1/2" />
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Detail spesifikasi */}
      <div className="bg-white border-2 border-slate-200 rounded-2xl p-5 space-y-4">
        <SkeletonBar className="h-4 w-52" />
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          {Array.from({ length: 6 }).map((_, i) => (
            <div key={i} className="space-y-1.5">
              <SkeletonBar className="h-2.5 w-24" />
              <SkeletonBar className="h-4 w-3/4" />
            </div>
          ))}
        </div>
      </div>

      {/* Kartu survei 3 toko */}
      <div className="bg-white border-2 border-slate-200 rounded-2xl overflow-hidden">
        <div className="bg-slate-200 animate-pulse h-11 w-full" />
        <div className="p-4 bg-slate-50 grid grid-cols-1 md:grid-cols-3 gap-3">
          {Array.from({ length: 3 }).map((_, i) => (
            <div
              key={i}
              className="bg-white border-2 border-slate-200 rounded-xl p-4 space-y-3"
            >
              <div className="flex items-center justify-between gap-2">
                <SkeletonBar className="h-4 w-2/3" />
                <SkeletonBar className="h-5 w-14 rounded-full" />
              </div>
              <SkeletonBar className="h-6 w-1/2" />
              <SkeletonBar className="h-3 w-3/4" />
            </div>
          ))}
        </div>
      </div>

      {/* Tabel rincian koefisien AHSP */}
      <div className="bg-white border-2 border-slate-200 rounded-2xl overflow-hidden">
        <div className="bg-slate-200 animate-pulse h-11 w-full" />
        <div className="p-4 space-y-2.5">
          {Array.from({ length: 4 }).map((_, i) => (
            <div key={i} className="flex items-center justify-between gap-4 py-1.5">
              <SkeletonBar className="h-3.5 w-2/5" />
              <SkeletonBar className="h-3.5 w-16" />
              <SkeletonBar className="h-3.5 w-20" />
              <SkeletonBar className="h-3.5 w-24" />
            </div>
          ))}
        </div>
      </div>

      {/* Panel aksi bawah */}
      <div className="bg-white border-2 border-slate-200 rounded-2xl p-4 flex flex-wrap items-center justify-between gap-3">
        <SkeletonBar className="h-9 w-28 rounded-xl" />
        <div className="flex items-center gap-2.5">
          <SkeletonBar className="h-9 w-28 rounded-xl" />
          <SkeletonBar className="h-9 w-36 rounded-xl" />
        </div>
      </div>
    </div>
  );
}

/** Skeleton daftar baris/kartu untuk isi modal yang sedang fetch data. */
export function ModalContentSkeleton({ rows = 4 }: { rows?: number }) {
  return (
    <div
      role="status"
      aria-busy="true"
      aria-label="Memuat data"
      className="space-y-3 py-2"
    >
      {/* Strip ringkasan atas */}
      <div className="bg-slate-50 border-2 border-slate-200 rounded-xl p-3.5 flex flex-wrap items-center justify-between gap-3">
        <div className="space-y-1.5 flex-1 min-w-40">
          <SkeletonBar className="h-3 w-32" />
          <SkeletonBar className="h-5 w-48" />
        </div>
        <SkeletonBar className="h-8 w-28 rounded-lg" />
      </div>

      {/* Baris kartu */}
      {Array.from({ length: rows }).map((_, i) => (
        <div
          key={i}
          className="bg-white border-2 border-slate-200 rounded-xl p-3.5 flex flex-wrap items-center justify-between gap-3"
        >
          <div className="space-y-1.5 flex-1 min-w-44">
            <SkeletonBar className="h-3.5 w-2/3" />
            <SkeletonBar className="h-2.5 w-1/3" />
          </div>
          <div className="flex items-center gap-3">
            <SkeletonBar className="h-6 w-20 rounded-lg" />
            <SkeletonBar className="h-6 w-24 rounded-lg" />
          </div>
        </div>
      ))}
    </div>
  );
}

/** Skeleton grid kartu 3 kolom (mis. direktori Master Toko). */
export function CardGridSkeleton({ count = 6 }: { count?: number }) {
  return (
    <div
      role="status"
      aria-busy="true"
      aria-label="Memuat daftar"
      className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4"
    >
      {Array.from({ length: count }).map((_, i) => (
        <div
          key={i}
          className="bg-white border-2 border-slate-200 rounded-2xl p-4 space-y-3"
        >
          <div className="flex items-start justify-between gap-2">
            <div className="space-y-1.5 flex-1">
              <SkeletonBar className="h-4 w-3/4" />
              <SkeletonBar className="h-3 w-1/2" />
            </div>
            <SkeletonBar className="h-5 w-14 rounded-full shrink-0" />
          </div>
          <SkeletonBar className="h-3 w-full" />
          <div className="pt-2 border-t border-slate-200 flex items-center justify-between">
            <SkeletonBar className="h-3 w-24" />
            <SkeletonBar className="h-7 w-16 rounded-lg" />
          </div>
        </div>
      ))}
    </div>
  );
}

/** Skeleton halaman tabel standar untuk transisi rute Next.js (`loading.tsx`). */
export function TablePageSkeleton() {
  return (
    <div
      role="status"
      aria-busy="true"
      aria-label="Memuat halaman"
      className="space-y-5"
    >
      {/* Header halaman */}
      <div className="bg-white border-2 border-slate-200 rounded-2xl p-5 flex items-center gap-3">
        <SkeletonBar className="w-11 h-11 rounded-xl shrink-0" />
        <div className="space-y-2 flex-1 max-w-lg">
          <SkeletonBar className="h-5 w-2/3" />
          <SkeletonBar className="h-3 w-full" />
        </div>
      </div>

      {/* 3 Kartu KPI */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        {Array.from({ length: 3 }).map((_, i) => (
          <div
            key={i}
            className="bg-white border-2 border-slate-200 rounded-2xl p-4 space-y-2"
          >
            <SkeletonBar className="h-3 w-28" />
            <SkeletonBar className="h-7 w-20" />
          </div>
        ))}
      </div>

      {/* Container tabel + filter */}
      <div className="bg-white border-2 border-slate-200 rounded-2xl overflow-hidden">
        <div className="px-4 py-3 bg-slate-50 border-b-2 border-slate-200 flex flex-wrap items-center gap-2">
          <SkeletonBar className="h-9 w-56 rounded-lg" />
          <SkeletonBar className="h-9 w-36 rounded-lg" />
          <SkeletonBar className="h-9 w-36 rounded-lg" />
        </div>
        <div className="divide-y divide-slate-200">
          {Array.from({ length: 8 }).map((_, i) => (
            <div
              key={i}
              className="px-4 py-3.5 flex flex-wrap items-center justify-between gap-4"
            >
              <SkeletonBar className="h-4 w-1/3" />
              <SkeletonBar className="h-4 w-24" />
              <SkeletonBar className="h-4 w-28" />
              <SkeletonBar className="h-6 w-20 rounded-lg" />
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

/** Skeleton area tabel + toolbar filter (dipakai di dalam `<Suspense>` saat header sudah tampil). */
export function TableSectionSkeleton({ rows = 6 }: { rows?: number }) {
  return (
    <div
      role="status"
      aria-busy="true"
      aria-label="Memuat data tabel"
      className="bg-white border-2 border-slate-300 rounded-2xl overflow-hidden"
    >
      <div className="px-4 py-3 bg-slate-50 border-b-2 border-slate-200 flex flex-wrap items-center gap-2">
        <SkeletonBar className="h-9 w-56 rounded-lg" />
        <SkeletonBar className="h-9 w-36 rounded-lg" />
        <SkeletonBar className="h-9 w-36 rounded-lg" />
      </div>
      <div className="divide-y divide-slate-200">
        {Array.from({ length: rows }).map((_, i) => (
          <div
            key={i}
            className="px-4 py-3.5 flex flex-wrap items-center justify-between gap-4"
          >
            <SkeletonBar className="h-4 w-1/3" />
            <SkeletonBar className="h-4 w-24" />
            <SkeletonBar className="h-4 w-28" />
            <SkeletonBar className="h-6 w-20 rounded-lg" />
          </div>
        ))}
      </div>
    </div>
  );
}

/** Skeleton 3 kartu metrik + area tabel (dipakai di dalam `<Suspense>` saat header sudah tampil). */
export function MetricsAndTableSkeleton({ rows = 6 }: { rows?: number }) {
  return (
    <div
      role="status"
      aria-busy="true"
      aria-label="Memuat ringkasan dan tabel"
      className="space-y-4"
    >
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        {Array.from({ length: 3 }).map((_, i) => (
          <div
            key={i}
            className="bg-white border-2 border-slate-300 rounded-2xl p-4 space-y-2"
          >
            <SkeletonBar className="h-3 w-28" />
            <SkeletonBar className="h-7 w-20" />
          </div>
        ))}
      </div>
      <TableSectionSkeleton rows={rows} />
    </div>
  );
}
