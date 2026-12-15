/**
 * Interface copy that components pass to t() as plain English
 * (t('Clear search')). Short ids live in translations.ts; this table is keyed
 * by the English text, so English needs an entry only when the key itself is
 * not display text (status codes such as 'cancelled').
 */
export const uiStringsEn: Record<string, string> = {
  cancelled: 'Cancelled',
  recently_unregistered: 'Recently unregistered',
  answered: 'Answered',
  no_answer: 'No answer',
  free: 'Free',
  economical: 'Economical',
  unknown: 'Unknown',
};

export const uiStringsAr: Record<string, string> = {
  // Status codes
  cancelled: 'ملغي',
  recently_unregistered: 'أُلغي تسجيله مؤخراً',
  answered: 'تم الرد',
  no_answer: 'لم يرد',
  free: 'مجاني',
  economical: 'اقتصادي',
  unknown: 'غير محدد',

  // Shell and shared components
  Clinic: 'العيادة',
  People: 'الأشخاص',
  Insights: 'التحليلات',
  Close: 'إغلاق',
  'Clear search': 'مسح البحث',
  of: 'من',
  Rows: 'صفوف',
  'Previous page': 'الصفحة السابقة',
  'Next page': 'الصفحة التالية',
  Saved: 'تم الحفظ',
  Success: 'تم بنجاح',
  Error: 'خطأ',
  Warning: 'تنبيه',
  'Are you sure?': 'هل أنت متأكد؟',
  'Yes, delete it!': 'نعم، احذف',
  'Yes, delete': 'نعم، احذف',
  Delete: 'حذف',
  Cancel: 'إلغاء',
  Save: 'حفظ',
  'Save changes': 'حفظ التغييرات',
  Edit: 'تعديل',
  Add: 'إضافة',
  Info: 'التفاصيل',
  Details: 'التفاصيل',
  Notes: 'الملاحظات',
  Filters: 'الفلاتر',
  Columns: 'الأعمدة',
  'Clear filters': 'مسح الفلاتر',
  'Clear all': 'مسح الكل',
  Apply: 'تطبيق',
  Reset: 'إعادة تعيين',
  'Show all': 'عرض الكل',
  More: 'المزيد',
  'More actions': 'إجراءات أخرى',
  Actions: 'الإجراءات',
  All: 'الكل',
  Import: 'استيراد',
  Export: 'تصدير',
  'Something went wrong': 'حدث خطأ ما',
  'Please try again.': 'يرجى المحاولة مرة أخرى.',
  'Try again': 'إعادة المحاولة',
  'No results': 'لا توجد نتائج',
  'Nothing matches these filters.': 'لا توجد نتائج مطابقة لهذه الفلاتر.',
};
