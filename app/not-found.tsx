import Link from 'next/link';
import { FileQuestion, Home } from 'lucide-react';
import { Button } from '@/components/ui/button';

export default function NotFound() {
  return (
    <main className="flex min-h-screen w-full flex-col items-center justify-center bg-dark-2 px-4 text-white">
      <div className="flex w-full max-w-md flex-col items-center rounded-2xl border border-dark-3 bg-dark-1 p-8 text-center shadow-2xl">
        <div className="flex size-16 items-center justify-center rounded-2xl bg-blue-1/15 text-blue-1 mb-5">
          <FileQuestion className="size-8" />
        </div>
        <h1 className="text-3xl font-extrabold tracking-tight text-white mb-2">
          404 - Not Found
        </h1>
        <p className="text-sm text-sky-2 mb-6 leading-relaxed">
          The page or meeting you are looking for does not exist or may have expired.
        </p>

        <Button
          asChild
          className="flex w-full items-center justify-center gap-2 bg-blue-1 hover:bg-blue-600 font-semibold"
        >
          <Link href="/">
            <Home className="size-4" />
            Back to Dashboard
          </Link>
        </Button>
      </div>
    </main>
  );
}
