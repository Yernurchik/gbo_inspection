'use client';
import type { ReactNode } from 'react';
import { RegistryProvider } from '@/features/load-registry';
export function Providers({ children }: { children: ReactNode }) {
  return <RegistryProvider>{children}</RegistryProvider>;
}
