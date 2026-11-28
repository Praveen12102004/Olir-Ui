import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { Alert, Button, Input } from '@/shared/components/ui';

describe('Shared UI primitives', () => {
  it('renders accessible Button with loading state', () => {
    render(<Button isLoading>Saving</Button>);
    const button = screen.getByRole('button', { name: /saving/i });
    expect(button).toBeDisabled();
    expect(button).toHaveAttribute('aria-busy', 'true');
  });

  it('renders Input with linked error message', () => {
    render(<Input label="Display name" error="Display name is required" />);
    const input = screen.getByLabelText('Display name');
    expect(input).toHaveAttribute('aria-invalid', 'true');
    expect(screen.getByRole('alert')).toHaveTextContent('Display name is required');
  });

  it('renders Alert with appropriate status/alert semantics', () => {
    render(
      <Alert variant="danger" title="Authentication error">
        Unable to verify session.
      </Alert>,
    );
    expect(screen.getByRole('alert')).toHaveTextContent('Authentication error');
  });
});
