import * as React from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { toast } from 'sonner';
import { passwordSchema } from '@saarthi/shared';
import { Button } from '@/components/ui/button';
import { PasswordInput } from '@/components/ui/password-input';
import {
  Form,
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from '@/components/ui/form';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { AuthCard, AuthHeading } from '@/features/auth/auth-card';
import { AuthLink, AUTH_VIEW_PATH } from '@/features/auth-views';
import { PasswordStrength } from '@/components/common/password-strength';
import { api, errorMessage } from '@/lib/api-client';
import { AnimatePresence, motion } from '@/components/motion';
import { useT } from '@/features/i18n';

const schema = z
  .object({
    password: passwordSchema,
    confirmPassword: z.string(),
  })
  .refine((value) => value.password === value.confirmPassword, {
    message: 'The two passwords do not match.',
    path: ['confirmPassword'],
  });

/**
 * Choosing a password from an emailed link.
 *
 * Also the last step of a Saarthi Rahi's self-signup: their link carries
 * `setup=salesman`, and the same form is worded as finishing an account
 * rather than resetting one. The API call is identical either way.
 */
export function ResetPasswordPage() {
  const t = useT();
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const token = searchParams.get('token');
  const isSalesmanSetup = searchParams.get('setup') === 'salesman';
  const [error, setError] = React.useState<string | null>(null);

  const form = useForm<z.infer<typeof schema>>({
    resolver: zodResolver(schema),
    defaultValues: { password: '', confirmPassword: '' },
  });

  if (!token) {
    return (
      <AuthCard>
        <div className="space-y-5">
          <Alert variant="destructive">
            <AlertTitle>{t('This link is not valid')}</AlertTitle>
            <AlertDescription>
              {t('The reset link is missing its token. Request a new one and try again.')}
            </AlertDescription>
          </Alert>
          <Button variant="outline" size="xl" className="w-full" asChild>
            <AuthLink view="forgot-password" replace>
              {t('Request a new link')}
            </AuthLink>
          </Button>
        </div>
      </AuthCard>
    );
  }

  const onSubmit = async (values: z.infer<typeof schema>): Promise<void> => {
    setError(null);
    try {
      await api.post('/auth/reset-password', { token, password: values.password });
      if (isSalesmanSetup) {
        toast.success('Your account is ready', {
          description: 'Sign in with your GODWeb email and the password you just chose.',
        });
      } else {
        toast.success(t('Password updated'), { description: t('Sign in with your new password.') });
      }
      navigate(AUTH_VIEW_PATH['sign-in'], { replace: true });
    } catch (caught) {
      setError(errorMessage(caught));
    }
  };

  return (
    <AuthCard>
      {isSalesmanSetup ? (
        <AuthHeading
          eyebrow="Vahak Sales"
          title="Choose your password"
          description="Your GODID is verified. Set a password to finish setting up your Saarthi Rahi account."
        />
      ) : (
        <AuthHeading
          eyebrow={t('Security')}
          title={t('Choose a new password')}
          description={t('Setting a new password signs you out of every other device.')}
        />
      )}

      <AnimatePresence initial={false}>
        {error ? (
          <motion.div
            key="form-error"
            initial={{ opacity: 0, height: 0, marginTop: 0 }}
            animate={{ opacity: 1, height: 'auto', marginTop: 20 }}
            exit={{ opacity: 0, height: 0, marginTop: 0 }}
            transition={{ duration: 0.24, ease: [0.16, 1, 0.3, 1] }}
            className="overflow-hidden"
          >
            <Alert variant="destructive">
              <AlertDescription>{error}</AlertDescription>
            </Alert>
          </motion.div>
        ) : null}
      </AnimatePresence>

      <Form {...form}>
        <form onSubmit={form.handleSubmit(onSubmit)} className="mt-5 space-y-5" noValidate>
          <FormField
            control={form.control}
            name="password"
            render={({ field }) => (
              <FormItem>
                <FormLabel required>{t('New password')}</FormLabel>
                <FormControl>
                  <PasswordInput {...field} autoComplete="new-password" autoFocus />
                </FormControl>
                <PasswordStrength value={field.value ?? ''} className="pt-1" />
                <FormMessage />
              </FormItem>
            )}
          />
          <FormField
            control={form.control}
            name="confirmPassword"
            render={({ field }) => (
              <FormItem>
                <FormLabel required>{t('Confirm new password')}</FormLabel>
                <FormControl>
                  <PasswordInput {...field} autoComplete="new-password" />
                </FormControl>
                <FormMessage />
              </FormItem>
            )}
          />
          <Button
            type="submit"
            variant="gradient"
            size="xl"
            className="festive-cta w-full"
            loading={form.formState.isSubmitting}
          >
            {isSalesmanSetup ? 'Set password' : t('Update password')}
          </Button>
        </form>
      </Form>
    </AuthCard>
  );
}

export default ResetPasswordPage;
