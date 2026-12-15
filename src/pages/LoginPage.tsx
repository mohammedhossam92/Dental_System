import React, { useState } from 'react';
import { useNavigate, Link, useLocation, Navigate } from 'react-router-dom';
import { Loader2 } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useLanguage } from '../context/LanguageContext';
import { AuthLayout, FormError, PasswordInput } from '../components/layout/AuthLayout';

export function LoginPage() {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const navigate = useNavigate();
  const location = useLocation();
  const { signIn, user } = useAuth();
  const { t, tr } = useLanguage();

  // Go back to the page that sent us here, if any.
  const from = (location.state as { from?: string } | null)?.from;
  const target = from && from !== '/login' ? from : '/';

  if (user) return <Navigate to={target} replace />;

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError('');
    setLoading(true);

    try {
      await signIn({ email: email.trim(), password });
      navigate(target, { replace: true });
    } catch (error) {
      setError(t('loginError'));
      console.error('Login error:', error);
    } finally {
      setLoading(false);
    }
  }

  return (
    <AuthLayout
      title={t('signInToAccount')}
      subtitle={tr('Welcome back. Sign in to manage the clinic.', 'مرحباً بعودتك. سجّل الدخول لإدارة العيادة.')}
      footer={
        <>
          {t('dontHaveAccount')}{' '}
          <Link to="/signup" className="font-medium text-brand-700 hover:underline dark:text-brand-300">{t('signUp')}</Link>
        </>
      }
    >
      <form className="space-y-4" onSubmit={handleSubmit} noValidate={false}>
        <FormError>{error}</FormError>
        <div>
          <label htmlFor="email" className="label">{t('emailAddress')}</label>
          <input
            id="email"
            name="email"
            type="email"
            autoComplete="email"
            inputMode="email"
            dir="ltr"
            required
            autoFocus
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            className="input"
            placeholder="name@example.com"
          />
        </div>
        <div>
          <label htmlFor="password" className="label">{t('password')}</label>
          <PasswordInput
            id="password"
            name="password"
            autoComplete="current-password"
            required
            value={password}
            onChange={(e) => setPassword(e.target.value)}
          />
        </div>
        <button type="submit" disabled={loading} className="btn btn-primary w-full">
          {loading && <Loader2 className="h-4 w-4 animate-spin" />}
          {loading ? t('signingIn') : t('signIn')}
        </button>
      </form>
    </AuthLayout>
  );
}
