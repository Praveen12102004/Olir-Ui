import { Spinner } from '@/shared/components/ui';

export interface LoadingScreenProps {
  message?: string;
}

export function LoadingScreen({ message = 'Loading workspace...' }: LoadingScreenProps) {
  return (
    <main
      aria-busy="true"
      className="flex min-h-screen flex-col items-center justify-center gap-3 px-4"
    >
      <Spinner size="lg" label={message} />
      <p className="text-sm font-medium text-[var(--color-text-secondary)]">{message}</p>
    </main>
  );
}
