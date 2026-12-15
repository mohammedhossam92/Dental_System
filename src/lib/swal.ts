import Swal, { type SweetAlertOptions, type SweetAlertResult } from 'sweetalert2';
import { translate, currentLanguage } from '../utils/i18n';

/**
 * One place that decides how alerts look and behave across the app:
 *  - brand colours instead of the per-call hard-coded ones,
 *  - destructive confirmations get a red confirm button,
 *  - plain "success" messages become a toast that does not block the screen,
 *  - every title and button label goes through the translation table.
 * Import this instead of 'sweetalert2'.
 */

const BRAND = '#1a6d8f';
const DANGER = '#be123c';
const NEUTRAL = '#64747f';

const tr = (v: unknown) => (typeof v === 'string' ? translate(v) : v);

const toastPosition = () => (document.documentElement.dir === 'rtl' ? 'top-start' : 'top-end');

function fire(options: SweetAlertOptions | string, text?: string, icon?: SweetAlertOptions['icon']) {
  const opts: SweetAlertOptions =
    typeof options === 'string' ? { title: options, text, icon } : { ...options };

  for (const k of ['title', 'text', 'confirmButtonText', 'cancelButtonText', 'denyButtonText', 'inputPlaceholder'] as const) {
    if (k in opts) (opts as Record<string, unknown>)[k] = tr((opts as Record<string, unknown>)[k]);
  }

  // A success notice needs no click: show it as a toast and let work continue.
  if (opts.icon === 'success' && !opts.showCancelButton && !opts.input && !opts.html) {
    const title = (opts.text as string) || (opts.title as string) || translate('Saved');
    Swal.fire({
      toast: true,
      position: toastPosition(),
      icon: 'success',
      title,
      showConfirmButton: false,
      timer: 2400,
      timerProgressBar: true,
    });
    return Promise.resolve({ isConfirmed: true, isDenied: false, isDismissed: false } as SweetAlertResult);
  }

  const destructive =
    (opts.icon === 'warning' && opts.showCancelButton) ||
    ['#d33', '#ef4444', '#dc2626'].includes(String(opts.confirmButtonColor || '').toLowerCase());

  opts.confirmButtonColor = destructive ? DANGER : BRAND;
  if (opts.showCancelButton) {
    opts.cancelButtonColor = NEUTRAL;
    opts.cancelButtonText = opts.cancelButtonText || translate('cancel');
    opts.reverseButtons = true;
  }
  if (!opts.confirmButtonText && !opts.toast) opts.confirmButtonText = currentLanguage() === 'ar' ? 'حسناً' : 'OK';
  if (opts.toast && !opts.position) opts.position = toastPosition();
  return Swal.fire(opts);
}

const AppSwal = new Proxy(Swal, {
  get(target, prop, receiver) {
    if (prop === 'fire') return fire;
    return Reflect.get(target, prop, receiver);
  },
}) as typeof Swal;

export default AppSwal;
