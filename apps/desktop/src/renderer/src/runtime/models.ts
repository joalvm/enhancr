import type { ModelInfo } from '@contracts';
import { useEffect, useState } from 'react';
import { call } from './bridge';
import { useConnection } from './connection';

/**
 * Live model catalog from the backend — curated entries plus every ONNX the
 * user dropped in the models directory. Null until the first successful
 * fetch, so views can render their static fallback meanwhile.
 */
export function useModels(): ModelInfo[] | null {
  const connected = useConnection((store) => store.connected);
  const [models, setModels] = useState<ModelInfo[] | null>(null);

  useEffect(() => {
    if (!connected) return;
    let cancelled = false;
    void call<ModelInfo[]>({ type: 'models:list' })
      .then((catalog) => {
        if (!cancelled && Array.isArray(catalog)) setModels(catalog);
      })
      .catch(() => undefined); // offline/dead backend — keep the fallback
    return () => {
      cancelled = true;
    };
  }, [connected]);

  return models;
}
