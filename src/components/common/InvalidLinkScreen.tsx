import { Link2Off } from 'lucide-react';

/** Shown on the public registration pages when the link carries no organization. */
export function InvalidLinkScreen() {
  return (
    <div className="flex min-h-screen items-center justify-center bg-gray-50 p-4 dark:bg-gray-950" dir="rtl">
      <div className="card w-full max-w-md space-y-4 p-8 text-center">
        <div className="mx-auto grid h-14 w-14 place-items-center rounded-full bg-amber-100 text-amber-700 dark:bg-amber-950 dark:text-amber-300">
          <Link2Off className="h-7 w-7" />
        </div>
        <h1 className="text-xl font-bold text-gray-900 dark:text-white">رابط التسجيل غير صالح</h1>
        <p className="text-sm leading-relaxed text-gray-600 dark:text-gray-300">
          هذا الرابط غير مكتمل أو تم نسخه بشكل خاطئ. يرجى طلب رابط تسجيل جديد من الإدارة وفتحه كما هو.
        </p>
      </div>
    </div>
  );
}
