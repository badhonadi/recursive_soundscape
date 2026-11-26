import type { Metadata, Viewport } from 'next';
import './globals.css';

export const metadata: Metadata = {
  title: 'Recursive Soundscapes — Mathematics → Music',
  description: 'Turn recursive algorithms into immersive musical experiences. Configure recursion, visualize the process, and hear mathematics transformed into relaxing compositions.',
  keywords: ['recursive', 'music', 'generative', 'fractal', 'soundscape', 'algorithmic', 'creative coding'],
  icons: {
    icon: '/favicon.svg',
  },
};

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  themeColor: '#020408',
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en">
      <body className="font-sans antialiased bg-void text-white overflow-x-hidden min-h-screen">
        {children}
      </body>
    </html>
  );
}
