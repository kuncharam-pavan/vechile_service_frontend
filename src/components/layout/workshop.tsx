import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from 'react';
import { useLocation } from 'react-router-dom';
import { api } from '../../lib/api';
import type { Settings } from '../../lib/types';

/** Product name, shown until the workshop's own name has loaded. */
export const APP_NAME = 'Apex Auto Care';

interface WorkshopValue {
  settings: Settings | null;
  name: string;
  tagline: string;
  reload(): void;
}

const WorkshopContext = createContext<WorkshopValue | null>(null);

/** Loads GET /settings once for the signed-in shell; refreshes after the user leaves /settings. */
export function WorkshopProvider({ children }: { children: ReactNode }) {
  const [settings, setSettings] = useState<Settings | null>(null);
  const location = useLocation();
  const previousPath = useRef(location.pathname);

  const reload = useCallback(() => {
    api
      .get<Settings>('/settings')
      .then(setSettings)
      .catch(() => {
        /* keep the previous values; the shell still works without them */
      });
  }, []);

  useEffect(() => {
    reload();
  }, [reload]);

  // Settings may have just been edited on /settings.
  useEffect(() => {
    if (previousPath.current === '/settings' && location.pathname !== '/settings') reload();
    previousPath.current = location.pathname;
  }, [location.pathname, reload]);

  const value: WorkshopValue = {
    settings,
    name: settings?.workshopName?.trim() || APP_NAME,
    tagline: settings?.tagline?.trim() || '',
    reload,
  };
  return <WorkshopContext.Provider value={value}>{children}</WorkshopContext.Provider>;
}

export function useWorkshop(): WorkshopValue {
  const ctx = useContext(WorkshopContext);
  return ctx ?? { settings: null, name: APP_NAME, tagline: '', reload: () => undefined };
}

export interface Branding {
  workshopName: string;
  tagline: string;
}

let brandingCache: Branding | null = null;

/** Public branding for the sign-in screens (GET /settings/branding); falls back to the product name. */
export function useBranding(): Branding {
  const [branding, setBranding] = useState<Branding | null>(brandingCache);
  useEffect(() => {
    if (brandingCache) return;
    let cancelled = false;
    api
      .get<Branding>('/settings/branding')
      .then((b) => {
        brandingCache = b;
        if (!cancelled) setBranding(b);
      })
      .catch(() => {
        /* offline or API down: the product name is used */
      });
    return () => {
      cancelled = true;
    };
  }, []);
  return {
    workshopName: branding?.workshopName?.trim() || APP_NAME,
    tagline: branding?.tagline?.trim() || '',
  };
}

/** Sets document.title to "Page · Workshop". */
export function useDocumentTitle(page: string, workshopName: string) {
  useEffect(() => {
    document.title = page ? `${page} · ${workshopName}` : workshopName;
  }, [page, workshopName]);
}
