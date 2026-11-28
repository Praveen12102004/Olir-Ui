import { Component, type ReactNode } from 'react';
import { Alert, Button } from '@/shared/components/ui';

interface ErrorBoundaryProps {
  children: ReactNode;
}

interface ErrorBoundaryState {
  hasError: boolean;
}

export class ErrorBoundary extends Component<ErrorBoundaryProps, ErrorBoundaryState> {
  override state: ErrorBoundaryState = { hasError: false };

  static getDerivedStateFromError(): ErrorBoundaryState {
    return { hasError: true };
  }

  override componentDidCatch(): void {
    // Error details intentionally withheld from global UI surface; handled safely.
  }

  private handleReload = (): void => {
    window.location.reload();
  };

  override render(): ReactNode {
    if (this.state.hasError) {
      return (
        <main className="mx-auto flex min-h-screen max-w-lg items-center justify-center px-4">
          <Alert
            variant="danger"
            title="Something went wrong"
            action={
              <Button variant="secondary" size="sm" onClick={this.handleReload}>
                Reload page
              </Button>
            }
          >
            An unexpected interface error occurred. Please reload to continue.
          </Alert>
        </main>
      );
    }

    return this.props.children;
  }
}
