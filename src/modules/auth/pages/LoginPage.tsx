import { zodResolver } from '@hookform/resolvers/zod';
import { useMemo } from 'react';
import { useForm } from 'react-hook-form';
import { useSearchParams } from 'react-router-dom';
import { Alert, Button, Card, Input } from '@/shared/components/ui';
import { sanitizeInternalPath } from '@/shared/utils/format';
import { GoogleSignInButton } from '../components/GoogleSignInButton';
import { useAuth } from '../hooks/authContext';
import { passwordLoginSchema, type PasswordLoginFormValues } from '../schemas/loginSchema';

const AUTH_ERROR_MESSAGES: Record<string, string> = {
  AUTH_GOOGLE_DENIED: 'Google sign-in was cancelled or denied. You can try again below.',
  AUTH_INVALID_OAUTH_STATE: 'Sign-in verification expired or mismatched. Please start again.',
  AUTH_INVALID_OAUTH_TRANSACTION: 'Sign-in session expired before completion. Please try again.',
  AUTH_INVALID_NONCE: 'Identity security check failed. Please try signing in again.',
  AUTH_INVALID_ID_TOKEN: 'Could not verify your Google identity token. Please try again.',
  AUTH_EMAIL_NOT_VERIFIED: 'Your Google email address must be verified before signing in.',
  AUTH_ACCOUNT_LINKING_REQUIRED:
    'An account using this email already exists and requires verified linking.',
  AUTH_ACCOUNT_DISABLED: 'Your account is suspended or disabled. Contact workspace support.',
};

export function LoginPage() {
  const [searchParams] = useSearchParams();
  const {
    loginWithPassword,
    isLoggingInPassword,
    passwordLoginError,
    loginWithGoogle,
    isLoggingIn,
    loginError,
    isSessionExpired,
    clearSessionExpired,
  } = useAuth();

  const authErrorCode = searchParams.get('auth_error');
  const nextPath = sanitizeInternalPath(searchParams.get('next'), '/dashboard');

  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm<PasswordLoginFormValues>({
    resolver: zodResolver(passwordLoginSchema),
    defaultValues: { username: '', password: '' },
  });

  const callbackErrorMessage = useMemo(() => {
    if (!authErrorCode) {
      return null;
    }
    return (
      AUTH_ERROR_MESSAGES[authErrorCode] ?? 'Unable to complete Google sign-in. Please try again.'
    );
  }, [authErrorCode]);

  const handlePasswordSubmit = (values: PasswordLoginFormValues) => {
    clearSessionExpired();
    loginWithPassword({
      username: values.username,
      password: values.password,
      next_path: nextPath,
    });
  };

  const handleGoogleSignIn = () => {
    clearSessionExpired();
    loginWithGoogle(nextPath);
  };

  const activeError = passwordLoginError ?? loginError;

  return (
    <Card className="p-6 sm:p-8">
      <div className="space-y-2 text-center">
        <h1 className="text-xl font-semibold tracking-tight text-[var(--color-text-primary)]">
          Sign in to your workspace
        </h1>
        <p className="text-sm text-[var(--color-text-secondary)]">
          Sign in with your account credentials or verified Google account.
        </p>
      </div>

      <div className="mt-6 space-y-4">
        {isSessionExpired ? (
          <Alert variant="warning" title="Session expired">
            Your session ended or expired. Sign in again to continue securely.
          </Alert>
        ) : null}

        {callbackErrorMessage ? (
          <Alert variant="danger" title="Authentication error">
            {callbackErrorMessage}
          </Alert>
        ) : null}

        {activeError ? (
          <Alert variant="danger" title="Sign-in failed">
            {activeError}
          </Alert>
        ) : null}

        <form
          noValidate
          onSubmit={(event) => {
            void handleSubmit(handlePasswordSubmit)(event);
          }}
          className="space-y-4"
        >
          <Input
            label="Username"
            autoComplete="username"
            placeholder="Enter username"
            error={errors.username?.message}
            {...register('username')}
          />

          <Input
            label="Password"
            type="password"
            autoComplete="current-password"
            placeholder="Enter password"
            error={errors.password?.message}
            {...register('password')}
          />

          <Button
            type="submit"
            size="lg"
            className="w-full"
            isLoading={isLoggingInPassword}
            disabled={isLoggingIn}
          >
            Sign in
          </Button>
        </form>

        <div className="relative py-1">
          <div className="absolute inset-0 flex items-center" aria-hidden="true">
            <div className="w-full border-t border-[var(--color-border-default)]" />
          </div>
          <div className="relative flex justify-center text-xs uppercase">
            <span className="bg-[var(--color-bg-surface)] px-2 text-[var(--color-text-muted)]">
              or
            </span>
          </div>
        </div>

        <GoogleSignInButton
          isLoading={isLoggingIn}
          disabled={isLoggingInPassword}
          onClick={handleGoogleSignIn}
        />
      </div>

      <p className="mt-6 text-center text-xs text-[var(--color-text-muted)]">
        Protected by PBKDF2-HMAC-SHA256, OpenID Connect PKCE, and HttpOnly sessions.
      </p>
    </Card>
  );
}
