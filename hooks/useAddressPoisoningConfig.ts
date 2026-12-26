import { useMemo } from 'react';
import { useQuery } from '@tanstack/react-query';

import { AddressPoisoningAppConfig, parseAddressPoisoningConfig } from '@/lib/addressPoisoning';
import { getAddressPoisoningConfig } from '@/lib/api';

export const ADDRESS_POISONING_CONFIG_KEY = ['address-poisoning-config'];

/**
 * The address-poisoning protections as set on the admin dashboard. Never
 * undefined: until the request answers, or when it fails, every field holds
 * the backend's default, so the protections are on from the first render.
 */
export function useAddressPoisoningConfig(): AddressPoisoningAppConfig {
  const { data } = useQuery({
    queryKey: ADDRESS_POISONING_CONFIG_KEY,
    queryFn: getAddressPoisoningConfig,
    // The backend caches the settings for five minutes too.
    staleTime: 5 * 60_000,
  });

  return useMemo(() => parseAddressPoisoningConfig(data), [data]);
}
