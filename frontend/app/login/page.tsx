'use client';

import { useEffect, Suspense } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { Loader2 } from 'lucide-react';

function LoginRedirect() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const source = searchParams.get('source');

  useEffect(() => {
    router.replace(source === 'console' ? '/admin' : '/');
  }, [router, source]);

  return (
    <div className="min-h-screen flex items-center justify-center bg-[var(--bg-void)]">
      <Loader2 className="animate-spin text-[#2563eb]" size={32} />
    </div>
  );
}

export default function LoginPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen flex items-center justify-center bg-[var(--bg-void)]">
          <Loader2 className="animate-spin text-[#2563eb]" size={32} />
        </div>
      }
    >
      <LoginRedirect />
    </Suspense>
  );
}
