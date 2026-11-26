'use client';

import Link from 'next/link';

export default function NotFound() {
  return (
    <div className="min-h-screen bg-void flex items-center justify-center">
      <div className="text-center space-y-6">
        <div className="text-6xl">△</div>
        <h1 className="text-2xl font-bold gradient-text">404 — Not Found</h1>
        <p className="text-white/40">This page does not exist in the recursion tree.</p>
        <Link
          href="/"
          className="inline-flex items-center gap-2 px-6 py-3 rounded-xl bg-cyan-500/10 border border-cyan-500/20 text-cyan-400 hover:bg-cyan-500/20 transition-colors"
        >
          Return to Root
        </Link>
      </div>
    </div>
  );
}
