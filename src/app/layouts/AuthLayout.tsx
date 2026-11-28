import type { ReactNode } from 'react';
import { BrandLogo } from '@/shared/components/common';

export interface AuthLayoutProps {
  children: ReactNode;
}

export function AuthLayout({ children }: AuthLayoutProps) {
  return (
    <div className="relative flex min-h-screen flex-col items-center justify-center overflow-hidden bg-[var(--color-bg-canvas)] px-4 py-12">
      <div
        aria-hidden="true"
        className="pointer-events-none absolute top-[-12rem] h-[28rem] w-[28rem] rounded-full bg-[radial-gradient(circle,rgba(139,92,246,0.22)_0%,rgba(0,0,0,0)_70%)] blur-2xl"
      />
      <div className="relative mb-8 flex justify-center">
        <BrandLogo size="lg" showTagline />
      </div>
      <main className="relative w-full max-w-md">{children}</main>
    </div>
  );
}
