import type { Metadata } from 'next';
import type { ReactNode } from 'react';
import { Providers } from '@/_app/providers';
import '@/_app/styles/globals.css';
export const metadata: Metadata = {
  title: 'ГБО · Реестр инспекционного органа',
  description: 'Реестры оборудования, персонала, помещений и ежемесячный мониторинг',
  icons: { icon: '/icon.svg' },
};
export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="ru">
      <body>
        <Providers>{children}</Providers>
      </body>
    </html>
  );
}
