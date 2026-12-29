import type { Metadata } from 'next'
import '../../globals.css'
import { WEB_FONT_CSS } from '@/constants/web-font'

export const metadata: Metadata = {
  metadataBase: new URL('https://feelandnote.com'),
  title: '서비스 운영 안내 | feelandnote',
  description: 'feelandnote 서비스 운영 작업 안내입니다.',
  robots: { index: false, follow: false },
}

export default async function MaintenanceLayout({
  children,
  params,
}: Readonly<{
  children: React.ReactNode
  params: Promise<{ maintenanceLocale: string }>
}>) {
  const { maintenanceLocale } = await params

  return (
    <html lang={maintenanceLocale === 'en' ? 'en' : 'ko'}>
      <head><link rel="stylesheet" href={WEB_FONT_CSS} /></head>
      <body>{children}</body>
    </html>
  )
}
