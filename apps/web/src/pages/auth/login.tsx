import * as React from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { AuthLink, safeNextPath } from '@/features/auth-views';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { ArrowUpRight, Fingerprint } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { PasswordInput } from '@/components/ui/password-input';
import {
  Form,
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from '@/components/ui/form';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { AuthCard, AuthDivider, AuthHeading } from '@/features/auth/auth-card';
import { useAuth } from '@/features/auth/auth-context';
import {
  hasDevicePasskey,
  isBiometricCancelled,
  useBiometricSupport,
} from '@/features/secure-access/secure-access-api';
import { ApiError } from '@/lib/api-client';
import { AnimatePresence, motion } from '@/components/motion';
import { useT } from '@/features/i18n';

// Deliberately permissive: the server decides whether credentials are valid,
// and the form should not pre-judge a legacy password.
const schema = z.object({
  email: z.string().min(1, 'Enter your email address.').email('Enter a valid email address.'),
  password: z.string().min(1, 'Enter your password.'),
});

type FormValues = z.infer<typeof schema>;

/** Signing in, with a password or this device's fingerprint or face. */
export function LoginPage() {
  const { login, loginWithPasskey } = useAuth();
  const biometrics = useBiometricSupport();
  const [biometricPending, setBiometricPending] = React.useState(false);
  // Only offered once a fingerprint or face has been added on this device.
  const [deviceHasPasskey, setDeviceHasPasskey] = React.useState(hasDevicePasskey);
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const next = safeNextPath(searchParams.get('next'));
  const t = useT();
  const [formError, setFormError] = React.useState<string | null>(null);

  const form = useForm<FormValues>({
    resolver: zodResolver(schema),
    defaultValues: { email: '', password: '' },
  });

  const onSubmit = async (values: FormValues): Promise<void> => {
    setFormError(null);
    try {
      await login(values.email, values.password);
      navigate(next ?? '/', { replace: true });
    } catch (error) {
      const message =
        error instanceof ApiError
          ? error.message
          : 'Unable to sign in right now. Please try again.';
      setFormError(message);
    }
  };

  const submitting = form.formState.isSubmitting;

  const signInWithBiometrics = async (): Promise<void> => {
    setFormError(null);
    setBiometricPending(true);
    try {
      await loginWithPasskey();
      navigate(next ?? '/', { replace: true });
    } catch (error) {
      // Closing the device prompt is a change of mind, not a failure.
      if (isBiometricCancelled(error)) return;
      // Removed from this account since: the button goes, password it is.
      if (!hasDevicePasskey()) setDeviceHasPasskey(false);
      setFormError(
        error instanceof ApiError
          ? error.message
          : t(
              'Fingerprint or face sign-in did not work on this device. Sign in with your password.',
            ),
      );
    } finally {
      setBiometricPending(false);
    }
  };

  return (
    <AuthCard>
      <AuthHeading
        eyebrow={t('Welcome back')}
        title={t('Sign in to Vahak')}
        description={t('Enter your details to reach your fleet.')}
      />

      {/* Animated in and out so a failed attempt is noticed without the
              rest of the card jumping. */}
      <AnimatePresence initial={false}>
        {formError ? (
          <motion.div
            key="form-error"
            initial={{ opacity: 0, height: 0, marginTop: 0 }}
            animate={{ opacity: 1, height: 'auto', marginTop: 20 }}
            exit={{ opacity: 0, height: 0, marginTop: 0 }}
            transition={{ duration: 0.24, ease: [0.16, 1, 0.3, 1] }}
            className="overflow-hidden"
          >
            <Alert variant="destructive">
              <AlertDescription>{formError}</AlertDescription>
            </Alert>
          </motion.div>
        ) : null}
      </AnimatePresence>

      <Form {...form}>
        <form onSubmit={form.handleSubmit(onSubmit)} className="mt-5 space-y-5" noValidate>
          <FormField
            control={form.control}
            name="email"
            render={({ field }) => (
              <FormItem>
                <FormLabel required>{t('Email address')}</FormLabel>
                <FormControl>
                  <Input
                    {...field}
                    type="email"
                    inputMode="email"
                    autoComplete="email"
                    placeholder="you@company.com"
                    autoFocus
                  />
                </FormControl>
                <FormMessage />
              </FormItem>
            )}
          />

          <FormField
            control={form.control}
            name="password"
            render={({ field }) => (
              <FormItem>
                <div className="-mb-1.5 flex min-h-11 items-center justify-between gap-3">
                  <FormLabel required>{t('Password')}</FormLabel>
                  <AuthLink
                    view="forgot-password"
                    replace
                    className="inline-flex min-h-11 items-center text-sm font-semibold text-primary underline-offset-4 hover:underline"
                  >
                    {t('Forgot password?')}
                  </AuthLink>
                </div>
                <FormControl>
                  <PasswordInput
                    {...field}
                    autoComplete="current-password"
                    placeholder={t('Your password')}
                  />
                </FormControl>
                <FormMessage />
              </FormItem>
            )}
          />

          <Button
            type="submit"
            variant="gradient"
            size="xl"
            className="festive-cta group !mt-[26px] w-full"
            loading={submitting}
          >
            {t('Sign in')}
            {submitting ? null : (
              <ArrowUpRight className="!size-5 transition-transform duration-300 group-hover:-translate-y-0.5 group-hover:translate-x-0.5" />
            )}
          </Button>
        </form>
      </Form>

      {/*
            Fingerprint / face sign-in — shown only once a fingerprint or face
            has been added on this device under Secure PIN & fingerprint. If
            the device later cannot do it (the sensor was turned off), it stays
            visible but disabled, with a quiet reason.
          */}
      {deviceHasPasskey ? (
        <div className="mt-3.5 space-y-1.5">
          <Button
            type="button"
            variant="outline"
            size="xl"
            className="w-full"
            disabled={biometrics !== 'available' || submitting}
            loading={biometricPending}
            onClick={() => void signInWithBiometrics()}
          >
            <Fingerprint className="size-4" aria-hidden />
            {t('Sign in with fingerprint or face')}
          </Button>
          {biometrics === 'unavailable' ? (
            <p className="text-center text-xs text-muted-foreground">
              {t(
                'This device has no fingerprint or face sensor your browser can use, so sign in with your password.',
              )}
            </p>
          ) : null}
        </div>
      ) : null}

      <div className="mt-6 space-y-3.5">
        <AuthDivider>{t('New to Vahak?')}</AuthDivider>
        <Button variant="outline" size="xl" className="w-full" asChild>
          <AuthLink view="create-account" replace>
            {t('Create an account')}
          </AuthLink>
        </Button>
        <p className="pt-1 text-sm text-muted-foreground">
          Saarthi Rahi?{' '}
          <Link
            to="/sales/join"
            className="font-semibold text-primary underline underline-offset-[3px]"
          >
            Join with your GODID
          </Link>
        </p>
      </div>
    </AuthCard>
  );
}

export default LoginPage;
