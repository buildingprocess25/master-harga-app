"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import Image from "next/image";
import { usePathname } from "next/navigation";
import {
  ClipboardList,
  AlertCircle,
  CalendarClock,
  Store,
  LayoutDashboard,
  PlusCircle,
  CheckSquare,
  Tag,
  FileSpreadsheet,
  Sliders,
  Vote,
  Ban,
  BookOpen,
  Box,
  ShieldCheck,
  Users,
  Clock,
  History,
  Building2,
  FileText,
  Loader2,
  Sparkles,
  Table2,
} from "lucide-react";
import { UserSessionProfile, RoleUser } from "@/types";
import { getLokasiUnitLabel, getRoleDisplayName } from "@/lib/utils";

interface NavItem {
  label: string;
  href: string;
  icon: React.ComponentType<{ className?: string }>;
  badgeCount?: number;
  badgeVariant?: "red" | "blue" | "amber";
}

interface NavSection {
  title: string;
  items: NavItem[];
}

interface AppSidebarProps {
  user?: UserSessionProfile | null;
  isCollapsed: boolean;
  isOpenMobile: boolean;
  onCloseMobile: () => void;
}

export function AppSidebar({
  user,
  isCollapsed,
  isOpenMobile,
  onCloseMobile,
}: AppSidebarProps) {
  const pathname = usePathname();
  const [pendingHref, setPendingHref] = useState<string | null>(null);

  useEffect(() => {
    setPendingHref(null);
  }, [pathname]);

  const getNavSections = (role?: RoleUser): NavSection[] => {
    switch (role) {
      case "BUILDING_COORDINATOR":
        return [
          {
            title: "Operasional Survei",
            items: [
              {
                label: "Siap Survei Pasar",
                href: "/building-coordinator",
                icon: ClipboardList,
              },
              {
                label: "Survei Perbaikan",
                href: "/building-coordinator/revisi",
                icon: AlertCircle,
              },
            ],
          },
          {
            title: "Data Master Toko",
            items: [
              {
                label: "Master Toko",
                href: "/building-coordinator/master-toko",
                icon: Store,
              },
            ],
          },
        ];

      case "BM_MANAGER":
      case "PP_MANAGER":
        return [
          {
            title: "Pengajuan Cabang",
            items: [
              {
                label: "Dashboard Pengajuan",
                href: "/bm-manager",
                icon: LayoutDashboard,
              },
              // {
              //   label: "Review Survei Toko",
              //   href: "/bm-manager/review-survei",
              //   icon: CheckSquare,
              //   badgeCount: 1,
              //   badgeVariant: "amber",
              // },
            ],
          },
          {
            title: "Katalog Cabang",
            items: [
              {
                label: "Katalog Harga Rilis",
                href: "/bm-manager/katalog-harga",
                icon: Tag,
              },
              {
                label: "Survei Tahunan",
                href: "/bm-manager/survei-tahunan",
                icon: CalendarClock,
              },
            ],
          },
        ];

      case "SB_SPECIALIST":
        return [
          {
            title: "Pengajuan & AHSP",
            items: [
              {
                label: "Dashboard Pengajuan",
                href: "/sb-specialist",
                icon: Sliders,
              },
            ],
          },
          {
            title: "Master Data & Standar HO",
            items: [
              {
                label: "Master Harga",
                href: "/sb-specialist/master-harga",
                icon: Tag,
              },
              {
                label: "Master Koefisien",
                href: "/sb-specialist/master-koefisien",
                icon: BookOpen,
              },
              {
                label: "Master Survei",
                href: "/sb-specialist/master-survei",
                icon: Store,
              },
              {
                label: "Rekanan Nonaktif",
                href: "/sb-specialist/rekanan-parked",
                icon: Ban,
              },
            ],
          },
        ];

      case "REGIONAL_MANAGER":
        return [
          {
            title: "Persetujuan Regional",
            items: [
              {
                label: "Approval",
                href: "/regional-manager",
                icon: ShieldCheck,
              },
              {
                label: "Rekanan Nonaktif",
                href: "/master-harga/rekanan",
                icon: Ban,
              },
              {
                label: "Master Harga",
                href: "/regional-manager/katalog-harga",
                icon: Tag,
              },
            ],
          },
        ];

      case "KONTRAKTOR":
        return [
          {
            title: "Kuorum Penawaran",
            items: [
              {
                label: "Penawaran Aktif",
                href: "/kontraktor",
                icon: Clock,
              },
              {
                label: "Riwayat Voting",
                href: "/kontraktor/riwayat",
                icon: History,
              },
            ],
          },
        ];

      case "ADMIN":
        return [
          {
            title: "Master Data & Whitelist",
            items: [
              {
                label: "Katalog Master Harga",
                href: "/master-harga",
                icon: Tag,
              },
              {
                label: "Whitelist Pengguna",
                href: "/admin/users",
                icon: Users,
              },
              {
                label: "Divisi & Cabang",
                href: "/admin/organisasi",
                icon: Building2,
              },
              {
                label: "Audit Logs",
                href: "/admin/audit-logs",
                icon: FileText,
              },
            ],
          },
        ];

      default:
        return [
          {
            title: "Navigasi",
            items: [
              {
                label: "Katalog Master Harga",
                href: "/master-harga",
                icon: Tag,
              },
            ],
          },
        ];
    }
  };

  const inferredRole: RoleUser | undefined =
    user?.role ||
    (pathname.startsWith("/building-coordinator")
      ? "BUILDING_COORDINATOR"
      : pathname.startsWith("/bm-manager")
      ? "BM_MANAGER"
      : pathname.startsWith("/sb-specialist")
      ? "SB_SPECIALIST"
      : pathname.startsWith("/regional-manager")
      ? "REGIONAL_MANAGER"
      : pathname.startsWith("/kontraktor")
      ? "KONTRAKTOR"
      : undefined);

  const navSections = getNavSections(inferredRole);

  const renderSidebarContent = (collapsed: boolean) => (
    <div className="flex flex-col h-full bg-white text-slate-800 select-none">
      {/* Brand Header */}
      <div className="h-[60px] px-4 border-b-2 border-slate-200 flex items-center shrink-0 overflow-hidden">
        <Link
          href="/"
          className="flex items-center overflow-hidden min-w-0"
          title={collapsed ? "SPARTA Pricing" : undefined}
        >
          {/* Compact Solid Brand Badge saat Collapsed */}
          <span
            className={`h-9 rounded-xl bg-[#005BAC] text-white flex items-center justify-center shrink-0 overflow-hidden transition-[width,opacity] duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] ${
              collapsed ? "w-9 opacity-100" : "w-0 opacity-0"
            }`}
            aria-hidden={!collapsed}
          >
            <ShieldCheck className="w-5 h-5 shrink-0" />
          </span>

          {/* Full Brand Logo & Label saat Expanded */}
          <div
            className={`flex items-center gap-2.5 overflow-hidden whitespace-nowrap transition-[max-width,opacity] duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] ${
              collapsed
                ? "max-w-0 opacity-0 pointer-events-none"
                : "max-w-[220px] opacity-100"
            }`}
            aria-hidden={collapsed}
          >
            <Image
              src="/alfamart-logo.png"
              alt="Logo Alfamart"
              width={120}
              height={38}
              className="h-8 w-auto object-contain shrink-0"
              priority
            />
            <div className="leading-tight">
              <span className="text-[10px] font-black uppercase tracking-wider px-1.5 py-0.5 rounded bg-[#005BAC] text-white inline-block">
                PRICING
              </span>
              <span className="block text-[11px] font-bold text-slate-900 mt-0.5">
                SPARTA MODULE
              </span>
            </div>
          </div>
        </Link>
      </div>

      {/* Role Indicator (Ringkas Nama Jabatan) */}
      {(user?.role || inferredRole) && (
        <div
          className={`overflow-hidden bg-slate-50 text-xs transition-[max-height,opacity,padding,border-color] duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] ${
            collapsed
              ? "max-h-0 opacity-0 px-4 py-0 border-b-0 border-transparent"
              : "max-h-12 opacity-100 px-4 py-2.5 border-b-2 border-slate-200"
          }`}
          aria-hidden={collapsed}
        >
          <div className="font-extrabold text-[#005BAC] flex items-center gap-1.5 truncate whitespace-nowrap">
            <Sparkles className="w-3.5 h-3.5 text-[#E0A800] shrink-0" />
            <span className="truncate">
              {getRoleDisplayName(user?.role ?? inferredRole)}
            </span>
          </div>
        </div>
      )}

      {/* Navigasi Menu List */}
      <nav className="flex-1 overflow-y-auto overflow-x-hidden p-3 space-y-5">
        {navSections.map((section, sIdx) => (
          <div key={sIdx}>
            <h3
              className={`overflow-hidden whitespace-nowrap px-2 text-[10px] font-black uppercase tracking-wider text-slate-400 transition-[max-height,opacity,margin] duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] ${
                collapsed ? "max-h-0 opacity-0 mb-0" : "max-h-6 opacity-100 mb-1.5"
              }`}
              aria-hidden={collapsed}
            >
              {section.title}
            </h3>
            <ul className="space-y-1">
              {section.items.map((item, iIdx) => {
                const isActive =
                  pathname === item.href ||
                  (item.href !== "/" &&
                    item.href !== "/bm-manager" &&
                    item.href !== "/building-coordinator" &&
                    item.href !== "/sb-specialist" &&
                    item.href !== "/sb-specialist/master-harga" &&
                    item.href !== "/regional-manager" &&
                    item.href !== "/regional-manager/katalog-harga" &&
                    item.href !== "/kontraktor" &&
                    pathname.startsWith(item.href));

                const Icon = item.icon;
                const isPending = pendingHref === item.href && !isActive;

                return (
                  <li key={iIdx}>
                    <Link
                      href={item.href}
                      onClick={() => {
                        if (item.href !== pathname) {
                          setPendingHref(item.href);
                        }
                        onCloseMobile();
                      }}
                      className={`flex items-center px-[15px] py-2 rounded-lg text-xs font-bold transition-colors duration-200 cursor-pointer overflow-hidden ${
                        isActive
                          ? "bg-[#005BAC] text-white shadow-sm"
                          : isPending
                          ? "bg-slate-200 text-[#005BAC]"
                          : "text-slate-700 hover:bg-slate-100 hover:text-slate-900"
                      }`}
                      title={collapsed ? item.label : undefined}
                    >
                      <Icon className="w-4 h-4 shrink-0" />
                      <span
                        className={`whitespace-nowrap overflow-hidden transition-[max-width,opacity,margin] duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] ${
                          collapsed
                            ? "max-w-0 opacity-0 ml-0"
                            : "max-w-[180px] opacity-100 ml-3 flex-1 truncate"
                        }`}
                      >
                        {item.label}
                      </span>
                      {!collapsed && isPending && (
                        <Loader2 className="w-3.5 h-3.5 animate-spin text-[#005BAC] shrink-0 ml-2" />
                      )}

                      {/* Badge Counter */}
                      {item.badgeCount && item.badgeCount > 0 && (
                        <span
                          className={`font-black text-[10px] py-0.2 rounded-full shrink-0 overflow-hidden transition-[max-width,opacity,padding,margin] duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] ${
                            collapsed
                              ? "max-w-0 opacity-0 px-0 ml-0"
                              : "max-w-[40px] opacity-100 px-1.5 ml-2"
                          } ${
                            item.badgeVariant === "red"
                              ? "bg-[#ED1C24] text-white"
                              : item.badgeVariant === "amber"
                              ? "bg-[#FFD100] text-slate-900 font-extrabold"
                              : "bg-white text-[#005BAC]"
                          }`}
                        >
                          {item.badgeCount}
                        </span>
                      )}
                    </Link>
                  </li>
                );
              })}
            </ul>
          </div>
        ))}
      </nav>

      {/* Footer Organisasi & Cabang */}
      <div
        className={`overflow-hidden bg-slate-50 text-[11px] text-slate-600 shrink-0 transition-[max-height,opacity,padding,border-color] duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] ${
          collapsed
            ? "max-h-0 opacity-0 px-3 py-0 border-t-0 border-transparent"
            : "max-h-16 opacity-100 p-3 border-t-2 border-slate-200"
        }`}
        aria-hidden={collapsed}
      >
        <div className="font-bold text-slate-900 truncate whitespace-nowrap">
          {getLokasiUnitLabel(user, inferredRole)}
        </div>
        <div className="text-[10px] text-slate-500 mt-0.5 whitespace-nowrap">
          PT Sumber Alfaria Trijaya Tbk
        </div>
      </div>
    </div>
  );

  return (
    <>
      {/* Mobile Backdrop Scrim */}
      <div
        className={`fixed inset-0 z-50 bg-black/60 md:hidden transition-opacity duration-300 ease-out ${
          isOpenMobile
            ? "opacity-100 pointer-events-auto"
            : "opacity-0 pointer-events-none"
        }`}
        aria-hidden={!isOpenMobile}
        onClick={onCloseMobile}
      />

      {/* Mobile Drawer */}
      <aside
        className={`fixed inset-y-0 left-0 z-50 w-72 bg-white border-r-2 border-slate-300 transform transition-transform duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] will-change-transform md:hidden ${
          isOpenMobile ? "translate-x-0" : "-translate-x-full"
        }`}
      >
        {renderSidebarContent(false)}
      </aside>

      {/* Desktop Sticky Sidebar */}
      <aside
        className={`hidden md:block shrink-0 bg-white border-r-2 border-slate-200 overflow-hidden transition-[width] duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] will-change-[width] sticky top-0 h-screen ${
          isCollapsed ? "w-[72px]" : "w-64"
        }`}
      >
        {renderSidebarContent(isCollapsed)}
      </aside>
    </>
  );
}
