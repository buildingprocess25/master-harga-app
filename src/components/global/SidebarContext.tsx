"use client";

import React, {
  createContext,
  useCallback,
  useContext,
  useMemo,
  useState,
} from "react";

export const SIDEBAR_COOKIE_NAME = "sparta_sidebar_collapsed";

interface SidebarContextValue {
  isCollapsed: boolean;
  toggleCollapse: () => void;
}

const SidebarContext = createContext<SidebarContextValue | null>(null);

interface SidebarProviderProps {
  initialCollapsed?: boolean;
  children: React.ReactNode;
}

export function SidebarProvider({
  initialCollapsed = false,
  children,
}: SidebarProviderProps) {
  const [isCollapsed, setIsCollapsed] = useState(initialCollapsed);

  const toggleCollapse = useCallback(() => {
    setIsCollapsed((prev) => {
      const next = !prev;
      try {
        document.cookie = `${SIDEBAR_COOKIE_NAME}=${String(next)}; path=/; max-age=31536000; SameSite=Lax`;
      } catch {
        // Abaikan jika cookie tidak tersedia
      }
      return next;
    });
  }, []);

  const value = useMemo(
    () => ({ isCollapsed, toggleCollapse }),
    [isCollapsed, toggleCollapse]
  );

  return (
    <SidebarContext.Provider value={value}>{children}</SidebarContext.Provider>
  );
}

export function useSidebarState(): SidebarContextValue {
  const ctx = useContext(SidebarContext);
  const [fallbackCollapsed, setFallbackCollapsed] = useState(false);

  const fallbackToggle = useCallback(() => {
    setFallbackCollapsed((prev) => !prev);
  }, []);

  if (ctx) {
    return ctx;
  }

  return {
    isCollapsed: fallbackCollapsed,
    toggleCollapse: fallbackToggle,
  };
}
