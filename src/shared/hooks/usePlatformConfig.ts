import { useEffect, useState } from 'react';
import {
  fetchPublicPlatformConfig,
  type PublicPlatformConfigDto,
} from '@/shared/services/publicApiService';

type Listener = () => void;
const listeners = new Set<Listener>();
let cachedConfig: PublicPlatformConfigDto | null = null;

export function invalidatePlatformConfig(): void {
  cachedConfig = null;
  listeners.forEach((cb) => {
    cb();
  });
}

export function usePlatformConfig() {
  const [data, setData] = useState<PublicPlatformConfigDto | null>(cachedConfig);
  const [refreshTick, setRefreshTick] = useState(0);

  useEffect(() => {
    const onInvalidate = () => {
      setRefreshTick((t) => t + 1);
    };
    listeners.add(onInvalidate);
    return () => {
      listeners.delete(onInvalidate);
    };
  }, []);

  useEffect(() => {
    let cancelled = false;
    void fetchPublicPlatformConfig()
      .then((res) => {
        cachedConfig = res;
        if (!cancelled) {
          setData(res);
        }
      })
      .catch(() => {
        if (!cancelled && cachedConfig === null) {
          setData(null);
        }
      });
    return () => {
      cancelled = true;
    };
  }, [refreshTick]);

  return { data };
}
