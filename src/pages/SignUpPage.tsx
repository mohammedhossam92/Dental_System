import React, { useState } from 'react';
import { useNavigate, Link, Navigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { useLanguage } from '../context/LanguageContext';
import { Loader2 } from 'lucide-react';
import { AuthLayout, FormError, PasswordInput } from '../components/layout/AuthLayout';

export function SignUpPage() {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [name, setName] = useState('');
  const [inviteCode, setInviteCode] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const navigate = useNavigate();
  const { signUp, user } = useAuth();
  const { t, tr } = useLanguage();

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError('');

    if (!email.trim() || !password || !name.trim() || !inviteCode.trim()) {
      setError(t('fillAllFields'));
      return;
    }
    if (password.length < 6) {
      setError(tr('The password must be at least 6 characters.', 'يجب ألا تقل كلمة المرور عن 6 أحرف.'));
      return;
    }

    setLoading(true);

    try {
      await signUp({ email: email.trim(), password, name: name.trim(), inviteCode: inviteCode.trim() });
      navigate('/');
    } catch (error: any) {
      setError(error.message || t('signUpError'));
      console.error('Signup error:', error);
    } finally {
      setLoading(false);
    }
  }

  if (user) return <Navigate to="/" replace />;

  return (
    <AuthLayout
      title={t('createAccount')}
      subtitle={tr('You need an invite code from your clinic administrator.', 'تحتاج إلى رمز دعوة من مسؤول العيادة.')}
      footer={
        <>
          {t('alreadyHaveAccount')}{' '}
          <Link to="/login" className="font-medium text-brand-700 hover:underline dark:text-brand-300">{t('signIn')}</Link>
        </>
      }
    >
      <form className="space-y-4" onSubmit={handleSubmit}>
        <FormError>{error}</FormError>
        <div>
          <label htmlFor="name" className="label">{t('fullName')}</label>
          <input id="name" name="name" type="text" autoComplete="name" required autoFocus value={name} onChange={(e) => setName(e.target.value)} className="input" />
        </div>
        <div>
          <label htmlFor="email" className="label">{t('emailAddress')}</label>
          <input id="email" name="email" type="email" autoComplete="email" inputMode="email" dir="ltr" required value={email} onChange={(e) => setEmail(e.target.value)} className="input" placeholder="name@example.com" />
        </div>
        <div>
          <label htmlFor="password" className="label">{t('password')}</label>
          <PasswordInput id="password" name="password" autoComplete="new-password" required minLength={6} value={password} onChange={(e) => setPassword(e.target.value)} />
          <p className="hint mt-1">{tr('At least 6 characters.', '6 أحرف على الأقل.')}</p>
        </div>
        <div>
          <label htmlFor="invite-code" className="label">{t('inviteCode')}</label>
          <input id="invite-code" name="invite-code" type="text" autoComplete="off" dir="ltr" required value={inviteCode} onChange={(e) => setInviteCode(e.target.value)} className="input font-mono tracking-wide" />
        </div>
        <button type="submit" disabled={loading} className="btn btn-primary w-full">
          {loading && <Loader2 className="h-4 w-4 animate-spin" />}
          {loading ? t('creatingAccount') : t('signUp')}
        </button>
      </form>
    </AuthLayout>
  );
}
