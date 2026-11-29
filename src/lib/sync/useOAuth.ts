import { useCallback, useEffect, useState } from 'react';
import { api } from '../api';

export type OAuthStatus = Awaited<ReturnType<typeof api.oauthStatus>>;

export function useOAuthStatus() {
  const [status, setStatus] = useState<OAuthStatus | null>(null);
  const reload = useCallback(async () => { setStatus(await api.oauthStatus().catch(() => null)); }, []);
  useEffect(() => { void reload(); }, [reload]);
  return { status, reload };
}
