'use client';

import { useEffect } from 'react';
import Link from 'next/link';
import { AlertTriangle, RotateCcw, Home } from 'lucide-react';
import { Button } from '@/components/ui/button';

export default function ErrorBoundary({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    // Log unexpected errors for production monitoring (e.g. Sentry/Datadog)
    console.error('Unhandled application error:', error);
  }, [error]);

  return (
    <main className="flex min-h-screen w-full flex-col items-center justify-center bg-dark-2 px-4 text-white">
      <div className="flex w-full max-w-md flex-col items-center rounded-2xl border border-dark-3 bg-dark-1 p-8 text-center shadow-2xl">
        <div className="flex size-16 items-center justify-center rounded-2xl bg-red-500/15 text-red-400 mb-5">
          <AlertTriangle className="size-8" />
        </div>
        <h1 className="text-2xl font-bold tracking-tight text-white mb-2">
          Something went wrong
        </h1>
        <p className="text-sm text-sky-2 mb-6 leading-relaxed">
          An unexpected error occurred. You can retry or head back to the dashboard.
        </p>

        <div className="flex w-full flex-col gap-3 sm:flex-row sm:justify-center">
          <Button
            onClick={() => reset()}
            className="flex items-center justify-center gap-2 bg-blue-1 hover:bg-blue-600 font-semibold"
          >
            <RotateCcw className="size-4" />
            Try Again
          </Button>
          <Button
            asChild
            variant="outline"
            className="flex items-center justify-center gap-2 border-dark-3 bg-dark-3 text-white hover:bg-dark-4 hover:text-white"
          >
            <Link href="/">
              <Home className="size-4" />
              Return Home
            </Link>
          </Button>
        </div>
      </div>
    </main>
  );
}
