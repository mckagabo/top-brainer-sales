import './globals.css';
import { themeScript } from '@/components/theme-script';
export const metadata = { title: 'TopBrainer Sales' };
export default function Root({ children }: { children: React.ReactNode }) {
  return <html lang="en" suppressHydrationWarning>
    <head><script dangerouslySetInnerHTML={{ __html: themeScript }} /></head>
    <body>{children}</body></html>;
}
