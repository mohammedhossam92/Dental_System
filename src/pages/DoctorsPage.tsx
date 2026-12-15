import React, { useState, useEffect, useMemo, useCallback } from 'react';
import {
  Users,
  UserPlus,
  Filter,
  Download,
  Award,
  Clock,
  CheckCircle2,
  ShieldCheck,
  RefreshCw,
  Phone,
  CreditCard,
  Calendar,
  Trash2,
  Eye,
  Sparkles,
  X,
  LayoutGrid,
  List,
  MapPin,
  Briefcase,
  ArrowLeftRight,
  Globe,
  GraduationCap,
  BarChart3,
  Share2
} from 'lucide-react';
import { supabase } from '../lib/supabase';
import { fetchAll } from '../lib/fetchAll';
import type {
  Doctor, DoctorWithDetails, University, CertificateType,
  DoctorFilterState, DoctorCertificate, DoctorEmploymentHistory
} from '../types';
import { useLanguage } from '../context/LanguageContext';
import { CountDot, PageHeader, SearchInput, TableSkeleton } from '../components/ui';
import { useAuth } from '../context/AuthContext';
import { WhatsAppButton } from '../components/common/WhatsAppButton';
import {
  getCertificateSummary,
  getCurrentEmploymentStatus,
  formatDate,
  getYearFromDate,
  getNormalizedBirthDate,
  getDoctorAge,
  getDoctorBirthDate
} from '../utils/doctorUtils';
import { DEFAULT_CERTIFICATE_TITLES } from '../utils/suggestionUtils';
import { DoctorFormModal } from '../components/doctors/DoctorFormModal';
import { DoctorDetailsModal } from '../components/doctors/DoctorDetailsModal';
import { DoctorExportModal } from '../components/doctors/DoctorExportModal';
import { DoctorExportDropdown } from '../components/doctors/DoctorExportDropdown';
import { DoctorDetailedStatsModal } from '../components/doctors/DoctorDetailedStatsModal';
import { DoctorShareLinkModal } from '../components/doctors/DoctorShareLinkModal';
import * as XLSX from 'xlsx';
import Swal from '../lib/swal';

export function DoctorsPage() {
  const { t, tr, language } = useLanguage();
  const { organizationId } = useAuth();

  const [doctors, setDoctors] = useState<DoctorWithDetails[]>([]);
  const [universities, setUniversities] = useState<University[]>([]);
  const [certificateTypes, setCertificateTypes] = useState<CertificateType[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  // View state - DEFAULT IS CARDS (GRID) FOR BOTH DESKTOP AND MOBILE
  const [viewMode, setViewMode] = useState<'table' | 'cards'>('cards');
  const [showAdvancedFilters, setShowAdvancedFilters] = useState(false);

  // Modals state
  const [isAddDoctorOpen, setIsAddDoctorOpen] = useState(false);
  const [selectedDoctorId, setSelectedDoctorId] = useState<string | null>(null);
  const [isDetailsOpen, setIsDetailsOpen] = useState(false);
  const [selectedDoctorForExport, setSelectedDoctorForExport] = useState<DoctorWithDetails | null>(null);
  const [isExportModalOpen, setIsExportModalOpen] = useState(false);
  const [isDetailedStatsOpen, setIsDetailedStatsOpen] = useState(false);
  const [isShareLinkOpen, setIsShareLinkOpen] = useState(false);

  // Filter State
  const [filters, setFilters] = useState<DoctorFilterState>({
    search: '',
    sortBy: 'recently_added',
    confirmationStatus: 'all',
    dutyStatus: 'all',
    employmentStatus: 'all',
    administrativeDuty: 'all',
    certificateType: 'all',
    certificateTitle: '',
    certificateStatus: 'all',
    university: 'all',
    obtainedYear: 'all',
    promotionType: 'all',
    financialGrade: 'all',
  });

  const fetchData = useCallback(async () => {
    try {
      setLoading(true);

      // Fetch doctors, certificates, employment history, promotions, grades, universities, and cert types in parallel
      const [
        docsRes,
        historyRes,
        certsRes,
        promsRes,
        gradesRes,
        univsRes,
        typesRes
      ] = await Promise.all([
        // Only this clinic's doctors (plus older rows saved without a clinic).
        fetchAll<Doctor>((from, to) => {
          let q = supabase.from('doctors').select('*');
          if (organizationId) q = q.or(`organization_id.eq.${organizationId},organization_id.is.null`);
          return q.order('created_at', { ascending: false }).order('id').range(from, to);
        }),
        fetchAll<DoctorEmploymentHistory>((from, to) => supabase.from('doctor_employment_history').select('*').order('created_at', { ascending: false }).order('id').range(from, to)),
        fetchAll<DoctorCertificate>((from, to) => supabase.from('doctor_certificates').select('*').order('created_at', { ascending: false }).order('id').range(from, to)),
        fetchAll<any>((from, to) => supabase.from('doctor_promotions').select('*').order('created_at', { ascending: false }).order('id').range(from, to)),
        fetchAll<any>((from, to) => supabase.from('doctor_financial_grades').select('*').order('created_at', { ascending: false }).order('id').range(from, to)),
        supabase.from('universities').select('*').order('name'),
        supabase.from('certificate_types').select('*').order('name')
      ]);

      if (docsRes.error) throw docsRes.error;

      const rawDoctors = docsRes.data || [];
      // Group the related rows by doctor once, instead of scanning every list per doctor.
      const byDoctor = <T extends { doctor_id: string }>(rows: T[]) => {
        const map = new Map<string, T[]>();
        rows.forEach((r) => {
          const list = map.get(r.doctor_id);
          if (list) list.push(r); else map.set(r.doctor_id, [r]);
        });
        return map;
      };
      const historyBy = byDoctor(historyRes.data || []);
      const certsBy = byDoctor(certsRes.data || []);
      const promsBy = byDoctor(promsRes.data || []);
      const gradesBy = byDoctor(gradesRes.data || []);

      // Combine relational data for fast searching and structured filtering
      const doctorsWithDetails: DoctorWithDetails[] = rawDoctors.map((doc) => {
        const docHistory = historyBy.get(doc.id) || [];
        const docCerts = certsBy.get(doc.id) || [];
        const docProms = promsBy.get(doc.id) || [];
        const docGrades = gradesBy.get(doc.id) || [];
        const current_status = getCurrentEmploymentStatus(docHistory);
        const current_financial_grade = docGrades.find(g => !g.end_date) || docGrades[0] || null;

        return {
          ...doc,
          employment_history: docHistory,
          certificates: docCerts,
          promotions: docProms,
          financial_grades: docGrades,
          current_status,
          current_financial_grade,
        };
      });

      setDoctors(doctorsWithDetails);
      setUniversities(univsRes.data || []);
      setCertificateTypes(typesRes.data || []);
    } catch (err: any) {
      console.error('Error loading doctors data:', err);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [organizationId]);

  useEffect(() => {
    fetchData();
  }, [fetchData]);

  // Unique list of years from all certificates for year filtering
  const availableYears = useMemo(() => {
    const years = new Set<string>();
    doctors.forEach((d) => {
      d.certificates?.forEach((c) => {
        if (c.obtained_date) {
          const yr = getYearFromDate(c.obtained_date);
          if (yr) years.add(yr);
        }
      });
    });
    return Array.from(years).sort((a, b) => b.localeCompare(a));
  }, [doctors]);

  // Dynamic list of entered certificate titles / specialties grouped by selected certificate type
  const specialtiesData = useMemo(() => {
    const selectedType = filters.certificateType || 'all';
    const enteredTitles = new Set<string>();

    doctors.forEach((d) => {
      d.certificates?.forEach((c) => {
        if (!c.certificate_title || !c.certificate_title.trim()) return;
        const title = c.certificate_title.trim();
        if (selectedType === 'all') {
          enteredTitles.add(title);
        } else if (c.certificate_type === selectedType) {
          enteredTitles.add(title);
        }
      });
    });

    const enteredList = Array.from(enteredTitles).sort((a, b) => a.localeCompare(b, 'ar'));
    const remainingDefaults = DEFAULT_CERTIFICATE_TITLES.filter(
      (dt) => !enteredTitles.has(dt)
    );

    return {
      enteredCount: enteredList.length,
      enteredList,
      defaultList: remainingDefaults,
      allCombined: [...enteredList, ...remainingDefaults]
    };
  }, [doctors, filters.certificateType]);

  // Filtered Doctors Logic
  const filteredDoctors = useMemo(() => {
    const filtered = doctors.filter((doc) => {
      // 0. Filter by Confirmation Status
      if (filters.confirmationStatus && filters.confirmationStatus !== 'all') {
        if (filters.confirmationStatus === 'confirmed' && !doc.is_confirmed) return false;
        if (filters.confirmationStatus === 'unconfirmed' && doc.is_confirmed) return false;
      }

      // 1. Universal Search (Name, National ID, Phone, University, Certificate Title, Address)
      if (filters.search.trim()) {
        const query = filters.search.toLowerCase().trim();
        const matchesName = doc.name?.toLowerCase().includes(query);
        const matchesNationalId = doc.national_id?.toLowerCase().includes(query);
        const matchesPhone = doc.phone?.toLowerCase().includes(query);
        const matchesAddress = doc.address?.toLowerCase().includes(query);
        const matchesCertTitle = doc.certificates?.some((c) =>
          c.certificate_title?.toLowerCase().includes(query)
        );
        const matchesUniv = doc.certificates?.some((c) =>
          c.university_name?.toLowerCase().includes(query)
        );

        if (!matchesName && !matchesNationalId && !matchesPhone && !matchesAddress && !matchesCertTitle && !matchesUniv) {
          return false;
        }
      }

      // 2. Filter by Workforce / Duty Status (على رأس العمل vs في إجازة)
      const currentStatusType = doc.current_status?.status_type || 'قوة أساسية';
      if (filters.dutyStatus && filters.dutyStatus !== 'all') {
        if (filters.dutyStatus === 'active_duty') {
          // On active duty = not on leave and not terminated
          if (currentStatusType === 'إجازة' || currentStatusType === 'إنهاء خدمة') return false;
        } else if (filters.dutyStatus === 'on_leave') {
          // On leave only
          if (currentStatusType !== 'إجازة') return false;
        }
      }

      // 3. Filter by Detailed Employment Status
      if (filters.employmentStatus !== 'all') {
        const currentDeputationDir = doc.current_status?.deputation_direction;
        if (filters.employmentStatus === 'انتداب_إلى_المستشفى') {
          if (currentStatusType !== 'انتداب' && currentStatusType !== 'ندب') return false;
          if (currentDeputationDir !== 'منتدب إلى المستشفى') return false;
        } else if (filters.employmentStatus === 'انتداب_خارج_المستشفى') {
          if (currentStatusType !== 'انتداب' && currentStatusType !== 'ندب') return false;
          if (currentDeputationDir !== 'منتدب من المستشفى إلى الخارج') return false;
        } else if (filters.employmentStatus === 'انتداب') {
          if (currentStatusType !== 'انتداب' && currentStatusType !== 'ندب') return false;
        } else if (currentStatusType !== filters.employmentStatus) {
          return false;
        }
      }

      // 4. Filter by Administrative Duty
      if (filters.administrativeDuty !== 'all') {
        const hasAdmin = doc.current_status?.has_administrative_duty;
        const scope = doc.current_status?.administrative_scope;
        const role = doc.current_status?.administrative_role;

        if (filters.administrativeDuty === 'has_admin') {
          if (!hasAdmin) return false;
        } else if (filters.administrativeDuty === 'inside_dept') {
          if (!hasAdmin || scope !== 'داخل القسم') return false;
        } else if (filters.administrativeDuty === 'outside_dept') {
          if (!hasAdmin || scope !== 'خارج القسم') return false;
        } else if (filters.administrativeDuty === 'head_of_dept') {
          // Head of department, written any of the usual ways, but not the deputy.
          const r = (role || '').replace(/\s+/g, ' ').trim();
          const isHead = /رئيس (مجلس )?(ال)?قسم/.test(r) && !/نائب|وكيل/.test(r);
          if (!hasAdmin || !isHead) return false;
        } else if (filters.administrativeDuty === 'no_admin') {
          if (hasAdmin) return false;
        }
      }

      // 5. Filter by Academic Qualifications (Degree Type, Specialty / Title, Status, University, Year)
      const hasCertType = filters.certificateType && filters.certificateType !== 'all';
      const hasCertTitle = !!filters.certificateTitle?.trim();
      const hasCertStatus = filters.certificateStatus && filters.certificateStatus !== 'all';
      const hasCertUniv = filters.university && filters.university !== 'all';
      const hasCertYear = filters.obtainedYear && filters.obtainedYear !== 'all';

      if (hasCertType || hasCertTitle || hasCertStatus || hasCertUniv || hasCertYear) {
        const titleQuery = filters.certificateTitle?.toLowerCase().trim() || '';
        const matchesCertificate = doc.certificates?.some((c) => {
          if (hasCertType && c.certificate_type !== filters.certificateType) return false;
          if (hasCertTitle && !c.certificate_title?.toLowerCase().includes(titleQuery)) return false;
          if (hasCertStatus && c.status !== filters.certificateStatus) return false;
          if (hasCertUniv && c.university_name !== filters.university) return false;
          if (hasCertYear) {
            if (!c.obtained_date) return false;
            if (getYearFromDate(c.obtained_date) !== filters.obtainedYear) return false;
          }
          return true;
        });

        if (!matchesCertificate) return false;
      }

      // 6. Filter by Promotion / Professional Rank
      if (filters.promotionType && filters.promotionType !== 'all') {
        const hasPromotion = doc.promotions?.some((p) =>
          p.promotion_type.toLowerCase().includes(filters.promotionType!.toLowerCase())
        );
        if (!hasPromotion) return false;
      }

      // 7. Filter by Financial Grade
      if (filters.financialGrade && filters.financialGrade !== 'all') {
        const hasGrade = doc.financial_grades?.some((g) =>
          g.financial_grade.toLowerCase().includes(filters.financialGrade!.toLowerCase())
        );
        if (!hasGrade) return false;
      }

      return true;
    });

    // Apply Sorting
    const sortBy = filters.sortBy || 'recently_added';

    return [...filtered].sort((a, b) => {
      if (sortBy === 'recently_added') {
        const timeB = b.created_at ? new Date(b.created_at).getTime() : 0;
        const timeA = a.created_at ? new Date(a.created_at).getTime() : 0;
        return timeB - timeA;
      }
      if (sortBy === 'oldest') {
        const timeB = b.created_at ? new Date(b.created_at).getTime() : 0;
        const timeA = a.created_at ? new Date(a.created_at).getTime() : 0;
        return timeA - timeB;
      }
      if (sortBy === 'name_asc') {
        return (a.name || '').localeCompare(b.name || '', 'ar');
      }
      if (sortBy === 'name_desc') {
        return (b.name || '').localeCompare(a.name || '', 'ar');
      }
      if (sortBy === 'age_desc') {
        const bDateA = getNormalizedBirthDate(a);
        const bDateB = getNormalizedBirthDate(b);
        if (!bDateA && !bDateB) return 0;
        if (!bDateA) return 1;
        if (!bDateB) return -1;
        return bDateA.localeCompare(bDateB); // earlier birth date = older doctor first
      }
      if (sortBy === 'age_asc') {
        const bDateA = getNormalizedBirthDate(a);
        const bDateB = getNormalizedBirthDate(b);
        if (!bDateA && !bDateB) return 0;
        if (!bDateA) return 1;
        if (!bDateB) return -1;
        return bDateB.localeCompare(bDateA); // later birth date = younger doctor first
      }
      if (sortBy === 'hire_date_desc') {
        if (!a.hire_date && !b.hire_date) return 0;
        if (!a.hire_date) return 1;
        if (!b.hire_date) return -1;
        return (b.hire_date || '').localeCompare(a.hire_date || '');
      }
      if (sortBy === 'hire_date_asc') {
        if (!a.hire_date && !b.hire_date) return 0;
        if (!a.hire_date) return 1;
        if (!b.hire_date) return -1;
        return (a.hire_date || '').localeCompare(b.hire_date || '');
      }
      if (sortBy === 'grad_date_desc') {
        if (!a.graduation_date && !b.graduation_date) return 0;
        if (!a.graduation_date) return 1;
        if (!b.graduation_date) return -1;
        return (b.graduation_date || '').localeCompare(a.graduation_date || '');
      }
      if (sortBy === 'grad_date_asc') {
        if (!a.graduation_date && !b.graduation_date) return 0;
        if (!a.graduation_date) return 1;
        if (!b.graduation_date) return -1;
        return (a.graduation_date || '').localeCompare(b.graduation_date || '');
      }
      return 0;
    });
  }, [doctors, filters]);

  // Statistics calculation
  const stats = useMemo(() => {
    const total = doctors.length;
    const confirmed = doctors.filter((d) => d.is_confirmed).length;
    const unconfirmed = doctors.filter((d) => !d.is_confirmed).length;
    const onLeave = doctors.filter((d) => {
      const st = d.current_status?.status_type;
      return st === 'إجازة';
    }).length;
    const activeDuty = doctors.filter((d) => {
      const st = d.current_status?.status_type || 'قوة أساسية';
      return st !== 'إجازة' && st !== 'إنهاء خدمة';
    }).length;
    const coreStaff = doctors.filter(
      (d) => (d.current_status?.status_type || 'قوة أساسية') === 'قوة أساسية'
    ).length;
    const deputed = doctors.filter((d) => {
      const st = d.current_status?.status_type;
      return st === 'انتداب' || st === 'ندب';
    }).length;
    const loaned = doctors.filter((d) => {
      const st = d.current_status?.status_type;
      return st === 'إعارة';
    }).length;
    const higherDegrees = doctors.filter((d) =>
      d.certificates?.some(
        (c) => c.status === 'obtained' && (c.certificate_type.includes('ماجستير') || c.certificate_type.includes('دكتوراه') || c.certificate_type.includes('زمالة'))
      )
    ).length;
    const inStudy = doctors.filter((d) =>
      d.certificates?.some((c) => c.status === 'in_progress')
    ).length;
    const adminStaff = doctors.filter(
      (d) => d.current_status?.has_administrative_duty
    ).length;

    return { total, confirmed, unconfirmed, activeDuty, onLeave, coreStaff, deputed, loaned, higherDegrees, inStudy, adminStaff };
  }, [doctors]);

  // Export to Excel
  const handleExportExcel = () => {
    try {
      const dataToExport = filteredDoctors.map((doc) => {
        const certsSummary = doc.certificates?.map((c) => getCertificateSummary(c, 'ar')).join(' | ') || '';
        const currentStatus = doc.current_status?.status_type || 'قوة أساسية';

        return {
          'اسم الطبيب': doc.name,
          'حالة تدقيق وتأكيد البيانات': doc.is_confirmed ? 'مؤكدة ومدققة' : 'غير مؤكدة (قيد المراجعة)',
          'الرقم القومي': doc.national_id || '',
          'رقم الهاتف': doc.phone || '',
          'الحالة الوظيفية الحالية': currentStatus,
          'جهة / اتجاه الانتداب': doc.current_status?.deputation_direction || '',
          'الجهة المنتدب منها / إليها': doc.current_status?.deputation_facility || '',
          'العمل الإداري': doc.current_status?.has_administrative_duty ? (doc.current_status?.administrative_role || 'نعم') : 'لا',
          'نطاق العمل الإداري': doc.current_status?.has_administrative_duty ? (doc.current_status?.administrative_scope || '') : '',
          'المسمى / المنصب الإداري': doc.current_status?.has_administrative_duty ? (doc.current_status?.administrative_role || '') : '',
          'جهة العمل الإداري الخارجي': (doc.current_status?.has_administrative_duty && doc.current_status?.administrative_scope === 'خارج القسم') ? (doc.current_status?.administrative_facility || '') : '',
          'تاريخ استلام العمل': doc.hire_date || '',
          'تاريخ التخرج': doc.graduation_date || '',
          'تاريخ الميلاد': doc.birth_date || '',
          'العنوان': doc.address || '',
          'الشهادات والدرجات العلمية': certsSummary,
          'ملاحظات': doc.notes || '',
        };
      });

      const worksheet = XLSX.utils.json_to_sheet(dataToExport);
      const workbook = XLSX.utils.book_new();
      XLSX.utils.book_append_sheet(workbook, worksheet, 'سجل الأطباء والشهادات');
      XLSX.writeFile(workbook, `doctors_registry_${new Date().toISOString().split('T')[0]}.xlsx`);
    } catch (err: any) {
      console.error('Export error:', err);
      Swal.fire({ icon: 'error', title: t('error'), text: 'فشل تصدير ملف Excel' });
    }
  };

  const handleToggleConfirmation = async (e: React.MouseEvent, doctorId: string, currentStatus?: boolean | null) => {
    e.stopPropagation();
    const newStatus = !currentStatus;

    // Optimistic update
    setDoctors((prev) =>
      prev.map((d) => (d.id === doctorId ? { ...d, is_confirmed: newStatus } : d))
    );

    try {
      const { error } = await supabase
        .from('doctors')
        .update({ is_confirmed: newStatus, updated_at: new Date().toISOString() })
        .eq('id', doctorId);

      if (error) throw error;

      const toast = Swal.mixin({
        toast: true,
        position: language === 'ar' ? 'top-start' : 'top-end',
        showConfirmButton: false,
        timer: 1500,
      });
      toast.fire({
        icon: newStatus ? 'success' : 'info',
        title: newStatus ? t('doctorConfirmedSuccess') : t('doctorUnconfirmedSuccess')
      });
    } catch (err: any) {
      // Rollback on error
      setDoctors((prev) =>
        prev.map((d) => (d.id === doctorId ? { ...d, is_confirmed: currentStatus } : d))
      );
      Swal.fire({
        icon: 'error',
        title: t('error'),
        text: err.message || t('errorSaving'),
        confirmButtonColor: '#4f46e5'
      });
    }
  };

  const handleDeleteDoctor = async (id: string, name: string) => {
    const result = await Swal.fire({
      title: t('areYouSure'),
      text: `${t('deleteDoctorConfirm')} (${name})`,
      icon: 'warning',
      showCancelButton: true,
      confirmButtonColor: '#ef4444',
      cancelButtonColor: '#6b7280',
      confirmButtonText: t('yesDelete'),
      cancelButtonText: t('cancel'),
    });

    if (result.isConfirmed) {
      try {
        const { error } = await supabase.from('doctors').delete().eq('id', id);
        if (error) throw error;

        Swal.fire({
          icon: 'success',
          title: t('deleted'),
          text: t('doctorDeletedSuccess'),
          timer: 1300,
          showConfirmButton: false,
        });
        fetchData();
      } catch (err: any) {
        Swal.fire({
          icon: 'error',
          title: t('error'),
          text: err.message || t('errorSaving'),
        });
      }
    }
  };

  const getStatusBadgeColor = (status?: string) => {
    switch (status) {
      case 'قوة أساسية':
        return 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800';
      case 'انتداب':
      case 'ندب':
        return 'bg-sky-50 text-sky-700 dark:bg-sky-950/50 dark:text-sky-300 border-sky-200 dark:border-sky-800';
      case 'إعارة':
        return 'bg-purple-50 text-purple-700 dark:bg-purple-950/50 dark:text-purple-300 border-purple-200 dark:border-purple-800';
      case 'إجازة':
        return 'bg-amber-50 text-amber-700 dark:bg-amber-950/50 dark:text-amber-300 border-amber-200 dark:border-amber-800';
      case 'إنهاء خدمة':
        return 'bg-rose-50 text-rose-700 dark:bg-rose-950/50 dark:text-rose-300 border-rose-200 dark:border-rose-800';
      default:
        return 'bg-slate-50 text-slate-700 dark:bg-slate-800/80 dark:text-slate-300 border-slate-200 dark:border-slate-700';
    }
  };

  const activeFiltersCount = [
    filters.confirmationStatus && filters.confirmationStatus !== 'all',
    filters.dutyStatus && filters.dutyStatus !== 'all',
    filters.employmentStatus !== 'all',
    filters.administrativeDuty !== 'all',
    filters.certificateType !== 'all',
    !!filters.certificateTitle?.trim(),
    filters.certificateStatus !== 'all',
    filters.university !== 'all',
    filters.obtainedYear !== 'all',
    filters.promotionType && filters.promotionType !== 'all',
    filters.financialGrade && filters.financialGrade !== 'all',
  ].filter(Boolean).length;

  const clearAllFilters = () => {
    setFilters({
      search: '',
      sortBy: 'recently_added',
      confirmationStatus: 'all',
      dutyStatus: 'all',
      employmentStatus: 'all',
      administrativeDuty: 'all',
      certificateType: 'all',
      certificateTitle: '',
      certificateStatus: 'all',
      university: 'all',
      obtainedYear: 'all',
      promotionType: 'all',
      financialGrade: 'all',
    });
  };

  const tiles: { key: string; label: string; value: number; icon: React.ReactNode; active: boolean; onClick: () => void }[] = [
    { key: 'total', label: t('totalDoctors'), value: stats.total, icon: <Users className="h-4 w-4" />, active: activeFiltersCount === 0 && !filters.search, onClick: clearAllFilters },
    { key: 'duty', label: t('activeWorkforce'), value: stats.activeDuty, icon: <ShieldCheck className="h-4 w-4" />, active: filters.dutyStatus === 'active_duty',
      onClick: () => setFilters((prev) => ({ ...prev, dutyStatus: prev.dutyStatus === 'active_duty' ? 'all' : 'active_duty', employmentStatus: prev.employmentStatus === 'إجازة' ? 'all' : prev.employmentStatus })) },
    { key: 'leave', label: t('onLeave'), value: stats.onLeave, icon: <Clock className="h-4 w-4" />, active: filters.dutyStatus === 'on_leave' || filters.employmentStatus === 'إجازة',
      onClick: () => setFilters((prev) => ({ ...prev, dutyStatus: prev.dutyStatus === 'on_leave' ? 'all' : 'on_leave', employmentStatus: 'all' })) },
    { key: 'core', label: t('coreStaff'), value: stats.coreStaff, icon: <Users className="h-4 w-4" />, active: filters.employmentStatus === 'قوة أساسية',
      onClick: () => setFilters((prev) => ({ ...prev, employmentStatus: prev.employmentStatus === 'قوة أساسية' ? 'all' : 'قوة أساسية' })) },
    { key: 'deputed', label: t('deputation'), value: stats.deputed, icon: <ArrowLeftRight className="h-4 w-4" />,
      active: ['انتداب', 'انتداب_إلى_المستشفى', 'انتداب_خارج_المستشفى', 'ندب'].includes(filters.employmentStatus),
      onClick: () => setFilters((prev) => ({ ...prev, employmentStatus: prev.employmentStatus === 'انتداب' ? 'all' : 'انتداب' })) },
    { key: 'loaned', label: t('loaned'), value: stats.loaned, icon: <Globe className="h-4 w-4" />, active: filters.employmentStatus === 'إعارة',
      onClick: () => setFilters((prev) => ({ ...prev, employmentStatus: prev.employmentStatus === 'إعارة' ? 'all' : 'إعارة' })) },
    { key: 'degrees', label: t('higherDegrees'), value: stats.higherDegrees, icon: <Award className="h-4 w-4" />, active: filters.certificateStatus === 'obtained',
      onClick: () => setFilters((prev) => ({ ...prev, certificateStatus: prev.certificateStatus === 'obtained' ? 'all' : 'obtained' })) },
    { key: 'study', label: t('inStudy'), value: stats.inStudy, icon: <Sparkles className="h-4 w-4" />, active: filters.certificateStatus === 'in_progress',
      onClick: () => setFilters((prev) => ({ ...prev, certificateStatus: prev.certificateStatus === 'in_progress' ? 'all' : 'in_progress' })) },
    { key: 'confirmed', label: t('confirmedDoctorsCount'), value: stats.confirmed, icon: <CheckCircle2 className="h-4 w-4" />, active: filters.confirmationStatus === 'confirmed',
      onClick: () => setFilters((prev) => ({ ...prev, confirmationStatus: prev.confirmationStatus === 'confirmed' ? 'all' : 'confirmed' })) },
    { key: 'admin', label: t('administrativeStaff'), value: stats.adminStaff, icon: <Briefcase className="h-4 w-4" />, active: filters.administrativeDuty !== 'all' && filters.administrativeDuty !== 'no_admin',
      onClick: () => setFilters((prev) => ({ ...prev, administrativeDuty: prev.administrativeDuty === 'has_admin' ? 'all' : 'has_admin' })) },
  ];

  return (
    <div className="space-y-5">
      <PageHeader
        title={t('doctors')}
        description={tr('Doctor profiles, employment history, certificates and promotions', 'بيانات الأطباء والسجل الوظيفي والشهادات والترقيات')}
        actions={
          <>
            <button
              onClick={() => { setRefreshing(true); fetchData(); }}
              className="icon-btn h-10 w-10 border border-gray-200 dark:border-gray-700"
              title={tr('Refresh', 'تحديث')}
              aria-label={tr('Refresh', 'تحديث')}
            >
              <RefreshCw className={`h-4 w-4 ${refreshing ? 'animate-spin' : ''}`} />
            </button>
            <button onClick={() => setIsShareLinkOpen(true)} className="btn btn-secondary" title={tr('Registration link', 'رابط التسجيل')}>
              <Share2 className="h-4 w-4" />
              <span className="hidden xl:inline">{tr('Registration link', 'رابط التسجيل')}</span>
            </button>
            <button onClick={() => setIsDetailedStatsOpen(true)} className="btn btn-secondary" title={tr('Report', 'التقرير')}>
              <BarChart3 className="h-4 w-4" />
              <span className="hidden xl:inline">{tr('Report', 'التقرير')}</span>
            </button>
            <button onClick={handleExportExcel} className="btn btn-secondary" title={t('Export')}>
              <Download className="h-4 w-4" />
              <span className="hidden xl:inline">{t('Export')}</span>
            </button>
            <button onClick={() => setIsAddDoctorOpen(true)} className="btn btn-primary">
              <UserPlus className="h-4 w-4" />
              {t('addDoctor')}
            </button>
          </>
        }
      />

      {/* Quick filters: each tile toggles a filter */}
      <div className="-mx-4 flex snap-x gap-2 overflow-x-auto px-4 pb-1 sm:mx-0 sm:grid sm:grid-cols-5 sm:overflow-visible sm:px-0 sm:pb-0">
        {tiles.map((tile) => (
          <button
            key={tile.key}
            type="button"
            onClick={tile.onClick}
            aria-pressed={tile.active}
            className={`card flex w-40 shrink-0 snap-start items-center gap-3 px-3 py-2.5 sm:items-start text-start transition sm:w-auto hover:border-brand-300 dark:hover:border-brand-700 ${
              tile.active ? 'border-brand-400 bg-brand-50/60 ring-1 ring-brand-400 dark:border-brand-600 dark:bg-brand-950/40' : ''
            }`}
          >
            <span className={`grid h-8 w-8 shrink-0 place-items-center rounded-lg sm:hidden xl:grid ${tile.active ? 'bg-brand-600 text-white' : 'bg-gray-100 text-gray-500 dark:bg-gray-800 dark:text-gray-400'}`}>
              {tile.icon}
            </span>
            <span className="min-w-0">
              <span className="block text-lg font-semibold leading-tight text-gray-900 dark:text-white tabular">{tile.value}</span>
              <span className="line-clamp-2 block text-xs leading-snug text-gray-500 dark:text-gray-400">{tile.label}</span>
            </span>
          </button>
        ))}
      </div>

      {/* Search, sort, filters */}
      <div className="space-y-3">
        <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
          <SearchInput
            className="flex-1"
            value={filters.search}
            onChange={(v) => setFilters({ ...filters, search: v })}
            placeholder={tr('Search name, national ID, mobile, specialty, university…', 'ابحث بالاسم أو الرقم القومي أو الهاتف أو التخصص أو الجامعة…')}
          />
          <div className="flex items-center gap-2">
            <select
              value={filters.sortBy || 'recently_added'}
              onChange={(e) => setFilters({ ...filters, sortBy: e.target.value as any })}
              className="input min-w-0 flex-1 sm:w-48 sm:flex-none"
              aria-label={tr('Sort', 'ترتيب')}
            >
              <option value="recently_added">{tr('Recently added', 'الأحدث إضافة')}</option>
              <option value="oldest">{tr('Oldest first', 'الأقدم إضافة')}</option>
              <option value="name_asc">{tr('Name (A–Z)', 'الاسم (أ - ي)')}</option>
              <option value="name_desc">{tr('Name (Z–A)', 'الاسم (ي - أ)')}</option>
              <option value="age_desc">{tr('Age (oldest first)', 'السن (الأكبر أولاً)')}</option>
              <option value="age_asc">{tr('Age (youngest first)', 'السن (الأصغر أولاً)')}</option>
              <option value="hire_date_desc">{tr('Newest hire date', 'أحدث استلام عمل')}</option>
              <option value="hire_date_asc">{tr('Oldest hire date', 'أقدم استلام عمل')}</option>
              <option value="grad_date_desc">{tr('Newest graduation', 'أحدث تخرج')}</option>
              <option value="grad_date_asc">{tr('Oldest graduation', 'أقدم تخرج')}</option>
            </select>
            <button
              onClick={() => setShowAdvancedFilters(!showAdvancedFilters)}
              className={`btn btn-secondary ${showAdvancedFilters ? 'border-brand-400 text-brand-700 dark:text-brand-300' : ''}`}
              aria-expanded={showAdvancedFilters}
            >
              <Filter className="h-4 w-4" />
              {t('Filters')}
              {activeFiltersCount > 0 && <CountDot value={activeFiltersCount} />}
            </button>
            <div className="hidden items-center rounded-lg bg-gray-100 p-1 dark:bg-gray-800 lg:flex">
              <button
                onClick={() => setViewMode('table')}
                className={`rounded-md p-1.5 ${viewMode === 'table' ? 'bg-white text-brand-700 shadow-sm dark:bg-gray-700 dark:text-brand-300' : 'text-gray-500'}`}
                title={tr('Table view', 'عرض جدول')}
                aria-pressed={viewMode === 'table'}
              >
                <List className="h-4 w-4" />
              </button>
              <button
                onClick={() => setViewMode('cards')}
                className={`rounded-md p-1.5 ${viewMode === 'cards' ? 'bg-white text-brand-700 shadow-sm dark:bg-gray-700 dark:text-brand-300' : 'text-gray-500'}`}
                title={tr('Card view', 'عرض بطاقات')}
                aria-pressed={viewMode === 'cards'}
              >
                <LayoutGrid className="h-4 w-4" />
              </button>
            </div>
          </div>
        </div>

        {/* Advanced filters */}
        {showAdvancedFilters && (
          <div className="card space-y-4 p-4 animate-fade-in">
            
            {/* Section 1: Employment & Workforce Status */}
            <div>
              <div className="text-xs font-bold text-gray-700 dark:text-gray-300 mb-2 flex items-center gap-1.5">
                <Briefcase className="w-3.5 h-3.5 text-indigo-600 dark:text-indigo-400" />
                <span>{language === 'ar' ? 'الحالة الوظيفية والتواجد بالعمل' : 'Employment & Duty Status'}</span>
              </div>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-6">
                
                {/* Filter by Workforce / Duty Status */}
                <div>
                  <label className="label">
                    {t('dutyStatus')}
                  </label>
                  <select
                    value={filters.dutyStatus || 'all'}
                    onChange={(e) => setFilters({ ...filters, dutyStatus: e.target.value as any })}
                    className="input"
                  >
                    <option value="all">{t('allDutyStatuses')}</option>
                    <option value="active_duty">🟢 {t('activeDutyOnly')}</option>
                    <option value="on_leave">🟡 {t('onLeaveOnly')}</option>
                  </select>
                </div>

                {/* Filter by Employment Status */}
                <div>
                  <label className="label">
                    {t('filterByStatus')}
                  </label>
                  <select
                    value={filters.employmentStatus}
                    onChange={(e) => setFilters({ ...filters, employmentStatus: e.target.value })}
                    className="input"
                  >
                    <option value="all">{t('allStatuses')}</option>
                    <option value="قوة أساسية">قوة أساسية</option>
                    <option value="انتداب">انتداب (الكل)</option>
                    <option value="انتداب_إلى_المستشفى">👉 منتدب إلى المستشفى</option>
                    <option value="انتداب_خارج_المستشفى">👈 منتدب لخارج المستشفى</option>
                    <option value="إعارة">إعارة</option>
                    <option value="إجازة">إجازة</option>
                    <option value="ندب">ندب</option>
                    <option value="إنهاء خدمة">إنهاء خدمة</option>
                    <option value="أخرى">أخرى</option>
                  </select>
                </div>

                {/* Filter by Administrative Role */}
                <div>
                  <label className="label">
                    {t('filterByAdministrative')}
                  </label>
                  <select
                    value={filters.administrativeDuty}
                    onChange={(e) => setFilters({ ...filters, administrativeDuty: e.target.value })}
                    className="input"
                  >
                    <option value="all">{t('allAdministrative')}</option>
                    <option value="has_admin">{t('hasAdminWorkAll')}</option>
                    <option value="inside_dept">🏢 {t('adminInsideDept')}</option>
                    <option value="outside_dept">🌐 {t('adminOutsideDept')}</option>
                    <option value="head_of_dept">👑 {t('headOfDeptOnly')}</option>
                    <option value="no_admin">{t('noAdminWork')}</option>
                  </select>
                </div>

                {/* Filter by Promotion / Professional Rank */}
                <div>
                  <label className="label">
                    {language === 'ar' ? 'الدرجة المهنية' : 'Professional Rank'}
                  </label>
                  <select
                    value={filters.promotionType || 'all'}
                    onChange={(e) => setFilters({ ...filters, promotionType: e.target.value })}
                    className="input"
                  >
                    <option value="all">{language === 'ar' ? 'كافة الدرجات المهنية' : 'All Ranks'}</option>
                    <option value="طبيب مقيم">طبيب مقيم</option>
                    <option value="مساعد أخصائي">مساعد أخصائي</option>
                    <option value="أخصائي">أخصائي</option>
                    <option value="استشاري مساعد">استشاري مساعد</option>
                    <option value="استشاري">استشاري</option>
                    <option value="رئيس قسم">رئيس قسم</option>
                  </select>
                </div>

                {/* Filter by Financial Grade */}
                <div>
                  <label className="label">
                    {language === 'ar' ? 'الدرجة المالية' : 'Financial Grade'}
                  </label>
                  <select
                    value={filters.financialGrade || 'all'}
                    onChange={(e) => setFilters({ ...filters, financialGrade: e.target.value })}
                    className="input"
                  >
                    <option value="all">{language === 'ar' ? 'كافة الدرجات المالية' : 'All Financial Grades'}</option>
                    <option value="الدرجة الثالثة">الدرجة الثالثة</option>
                    <option value="الدرجة الثانية">الدرجة الثانية</option>
                    <option value="الدرجة الأولى">الدرجة الأولى</option>
                    <option value="مدير عام">مدير عام</option>
                    <option value="الدرجة العالية">الدرجة العالية</option>
                    <option value="الدرجة الممتازة">الدرجة الممتازة</option>
                  </select>
                </div>

                {/* Filter by Confirmation Status */}
                <div>
                  <label className="label">
                    {t('filterByConfirmation')}
                  </label>
                  <select
                    value={filters.confirmationStatus || 'all'}
                    onChange={(e) => setFilters({ ...filters, confirmationStatus: e.target.value as any })}
                    className="input"
                  >
                    <option value="all">{t('allConfirmationStatuses')}</option>
                    <option value="confirmed">✅ {t('onlyConfirmed')}</option>
                    <option value="unconfirmed">⏳ {t('onlyUnconfirmed')}</option>
                  </select>
                </div>

              </div>
            </div>

            {/* Section 2: Advanced Academic Degrees & Specialty Search */}
            <div className="bg-indigo-50/40 dark:bg-indigo-950/20 rounded-2xl p-3 sm:p-4 border border-indigo-100 dark:border-indigo-900/50">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-1.5 mb-3">
                <div className="flex items-center gap-2">
                  <div className="p-1.5 rounded-lg bg-indigo-600 text-white shadow-sm">
                    <GraduationCap className="w-4 h-4" />
                  </div>
                  <div>
                    <h4 className="text-xs sm:text-sm font-bold text-gray-900 dark:text-white">
                      {language === 'ar' ? 'البحث المتقدم في الدرجات العلمية والتخصصات' : 'Academic Degrees & Specialties Advanced Filter'}
                    </h4>
                    <p className="text-[11px] text-gray-500 dark:text-gray-400">
                      {language === 'ar'
                        ? 'تصفية الأطباء الحاصلين على ماجستير أو دكتوراه أو زمالة في تخصص دقيق محدد'
                        : 'Filter doctors holding Masters, PhDs, or Fellowships in specific dental specialties'}
                    </p>
                  </div>
                </div>

                {filters.certificateType !== 'all' && (
                  <span className="text-[11px] font-semibold text-indigo-700 dark:text-indigo-300 bg-indigo-100/70 dark:bg-indigo-900/50 px-2.5 py-1 rounded-full self-start sm:self-auto border border-indigo-200 dark:border-indigo-800">
                    🎓 {filters.certificateType}: {specialtiesData.enteredCount} {t('registeredSpecialties')}
                  </span>
                )}
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-5">
                
                {/* 1. Certificate / Degree Type */}
                <div>
                  <label className="label">
                    {t('filterByType')}
                  </label>
                  <select
                    value={filters.certificateType}
                    onChange={(e) => setFilters({ ...filters, certificateType: e.target.value })}
                    className="input"
                  >
                    <option value="all">{t('allTypes')}</option>
                    <option value="ماجستير">🎓 ماجستير (Master's)</option>
                    <option value="دكتوراه">🎖️ دكتوراه (PhD / Doctorate)</option>
                    <option value="زمالة">🏛️ زمالة (Fellowship)</option>
                    <option value="دبلوم">📜 دبلوم / دبلومة (Diploma)</option>
                    <option value="بكالوريوس">🩺 بكالوريوس (Bachelor's)</option>
                    <option value="شهادة مهنية">💼 شهادة مهنية</option>
                    <option value="دورة تدريبية">🎯 دورة تدريبية</option>
                    {certificateTypes
                      .filter(t => !['ماجستير', 'دكتوراه', 'زمالة', 'دبلوم', 'دبلومة', 'بكالوريوس', 'شهادة مهنية', 'دورة تدريبية'].includes(t.name))
                      .map((t) => (
                        <option key={t.id} value={t.name}>{t.name}</option>
                      ))}
                  </select>
                </div>

                {/* 2. Certificate Specialty / Title (Preloaded & Searchable with Datalist) */}
                <div className="relative">
                  <div className="flex items-center justify-between mb-1">
                    <label className="label mb-0">
                      {t('filterBySpecialty')}
                    </label>
                    {specialtiesData.enteredCount > 0 && (
                      <span className="text-[10px] text-indigo-600 dark:text-indigo-400 font-bold">
                        ({specialtiesData.enteredCount} مسجل)
                      </span>
                    )}
                  </div>

                  <div className="relative">
                    <input
                      type="text"
                      list="specialty-suggestions-list"
                      value={filters.certificateTitle || ''}
                      onChange={(e) => setFilters({ ...filters, certificateTitle: e.target.value })}
                      placeholder={filters.certificateType !== 'all' 
                        ? (language === 'ar' ? `اختر تخصص ${filters.certificateType}...` : `Select ${filters.certificateType} specialty...`)
                        : t('selectOrTypeSpecialty')}
                      className="input"
                    />
                    {filters.certificateTitle && (
                      <button
                        type="button"
                        onClick={() => setFilters({ ...filters, certificateTitle: '' })}
                        className="absolute start-2.5 top-2.5 text-gray-400 hover:text-gray-600"
                        title={language === 'ar' ? 'مسح التخصص' : 'Clear specialty'}
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>

                  {/* Datalist populated dynamically with entered specialties for the selected degree type + presets */}
                  <datalist id="specialty-suggestions-list">
                    {specialtiesData.enteredList.map((spec) => (
                      <option key={`entered-${spec}`} value={spec}>
                        {language === 'ar' ? `(مسجل بالنظام) ${spec}` : `(Entered) ${spec}`}
                      </option>
                    ))}
                    {specialtiesData.defaultList.map((spec) => (
                      <option key={`def-${spec}`} value={spec}>
                        {spec}
                      </option>
                    ))}
                  </datalist>
                </div>

                {/* 3. Certificate Status (Obtained / In Progress) */}
                <div>
                  <label className="label">
                    {t('filterByCertStatus')}
                  </label>
                  <select
                    value={filters.certificateStatus}
                    onChange={(e) => setFilters({ ...filters, certificateStatus: e.target.value })}
                    className="input"
                  >
                    <option value="all">{language === 'ar' ? 'كافة حالات الشهادات' : 'All Degree Statuses'}</option>
                    <option value="obtained">✅ {t('obtained')}</option>
                    <option value="in_progress">⏳ {t('inProgress')}</option>
                  </select>
                </div>

                {/* 4. University */}
                <div>
                  <label className="label">
                    {t('filterByUniversity')}
                  </label>
                  <select
                    value={filters.university}
                    onChange={(e) => setFilters({ ...filters, university: e.target.value })}
                    className="input"
                  >
                    <option value="all">{t('allUniversities')}</option>
                    {universities.map((u) => (
                      <option key={u.id} value={u.name}>{u.name}</option>
                    ))}
                  </select>
                </div>

                {/* 5. Obtained Year & Reset Actions */}
                <div>
                  <label className="label">
                    {t('filterByYear')}
                  </label>
                  <div className="flex items-center gap-2">
                    <select
                      value={filters.obtainedYear}
                      onChange={(e) => setFilters({ ...filters, obtainedYear: e.target.value })}
                      className="input flex-1"
                    >
                      <option value="all">{t('allYears')}</option>
                      {availableYears.map((yr) => (
                        <option key={yr} value={yr}>{yr}</option>
                      ))}
                    </select>
                    
                    {activeFiltersCount > 0 && (
                      <button
                        onClick={clearAllFilters}
                        className="px-3 py-2 bg-red-50 hover:bg-red-100 text-red-600 dark:bg-red-950/40 dark:hover:bg-red-900/50 rounded-xl text-xs font-bold whitespace-nowrap border border-red-200 dark:border-red-800 transition-colors"
                        title={t('clearFilters')}
                      >
                        {language === 'ar' ? 'إعادة ضبط' : 'Reset'}
                      </button>
                    )}
                  </div>
                </div>

              </div>
            </div>

          </div>
        )}
      </div>

      {/* Doctor Count Indicator */}
      <div className="flex items-center justify-between text-xs text-gray-500 dark:text-gray-400 px-1">
        <span>
          {language === 'ar'
            ? `عرض ${filteredDoctors.length} من إجمالي ${doctors.length} طبيب`
            : `Showing ${filteredDoctors.length} of ${doctors.length} doctors`}
        </span>
      </div>

      {/* Main Content: Table or Cards */}
      {loading ? (
        <div className="card"><TableSkeleton /></div>
      ) : filteredDoctors.length === 0 ? (
        <div className="card space-y-3 p-12 text-center">
          <Users className="w-12 h-12 text-gray-400 mx-auto" />
          <h3 className="text-lg font-bold text-gray-900 dark:text-white">
            {language === 'ar' ? 'لم يتم العثور على أطباء' : 'No doctors found'}
          </h3>
          <p className="text-xs text-gray-500 dark:text-gray-400 max-w-sm mx-auto">
            {language === 'ar'
              ? 'جرب تعديل شروط البحث أو الفلاتر، أو قم بإضافة طبيب جديد'
              : 'Try adjusting your search criteria or add a new doctor.'}
          </p>
          <button
            onClick={() => setIsAddDoctorOpen(true)}
            className="btn btn-primary btn-sm inline-flex"
          >
            <UserPlus className="w-4 h-4" />
            <span>{t('addDoctor')}</span>
          </button>
        </div>
      ) : (
        <>
        {viewMode === 'table' && (
        <div className="card hidden overflow-hidden lg:block">
          <div className="overflow-x-auto">
            <table className="data-table">
              <thead className="bg-slate-50 dark:bg-gray-900 border-b border-gray-200 dark:border-gray-700 text-xs font-bold text-slate-700 dark:text-slate-200 uppercase tracking-wider">
                <tr>
                  <th className="px-3 py-4 text-center w-12" title={t('confirmedStatus')}>
                    <CheckCircle2 className="w-4 h-4 mx-auto text-emerald-600 dark:text-emerald-400" />
                  </th>
                  <th className="px-6 py-4">{t('doctorName')}</th>
                  <th className="px-6 py-4">{t('nationalId')} / {t('phone')}</th>
                  <th className="px-6 py-4">{t('currentStatus')}</th>
                  <th className="px-6 py-4">{t('certificates')}</th>
                  <th className="px-6 py-4">{t('hireDate')}</th>
                  <th className="px-6 py-4 text-center">{t('actions')}</th>
                </tr>
              </thead>
              <tbody>
                {filteredDoctors.map((doc) => {
                  const currentStatus = doc.current_status?.status_type || 'قوة أساسية';
                  return (
                    <tr
                      key={doc.id}
                      className="hover:bg-gray-50 dark:hover:bg-gray-750/70 transition-colors group cursor-pointer"
                      onClick={() => {
                        setSelectedDoctorId(doc.id);
                        setIsDetailsOpen(true);
                      }}
                    >
                      {/* Confirmation Checkbox Column */}
                      <td
                        className="text-center"
                        onClick={(e) => e.stopPropagation()}
                      >
                        <button
                          type="button"
                          onClick={(e) => handleToggleConfirmation(e, doc.id, doc.is_confirmed)}
                          className={`p-1.5 rounded-xl border transition-all inline-flex items-center justify-center ${
                            doc.is_confirmed
                              ? 'bg-emerald-50 text-emerald-600 border-emerald-300 dark:bg-emerald-950/60 dark:text-emerald-300 dark:border-emerald-700 hover:bg-emerald-100 hover:scale-110 shadow-sm ring-2 ring-emerald-500/20'
                              : 'bg-white dark:bg-gray-700 text-gray-300 dark:text-gray-500 border-gray-300 dark:border-gray-600 hover:border-emerald-400 hover:text-emerald-500 hover:scale-105'
                          }`}
                          title={doc.is_confirmed ? t('unconfirmData') : t('confirmData')}
                        >
                          <CheckCircle2 className={`w-4 h-4 sm:w-5 sm:h-5 ${doc.is_confirmed ? 'text-emerald-600 dark:text-emerald-400' : 'text-gray-300 dark:text-gray-500'}`} />
                        </button>
                      </td>

                      {/* Name & Initial Avatar */}
                      <td>
                        <div className="flex items-center space-x-3 rtl:space-x-reverse">
                          <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-indigo-500 to-blue-600 flex items-center justify-center text-white font-bold text-base shadow-sm shrink-0">
                            {doc.name.charAt(0)}
                          </div>
                          <div>
                            <div className="flex items-center gap-1.5 flex-wrap">
                              <div className="font-bold text-gray-900 dark:text-white group-hover:text-indigo-600 dark:group-hover:text-indigo-400 transition-colors">
                                {doc.name}
                              </div>
                              {doc.is_confirmed && (
                                <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded text-[10px] font-bold bg-emerald-50 text-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800 shrink-0">
                                  <CheckCircle2 className="w-2.5 h-2.5" />
                                  <span>{t('dataConfirmed')}</span>
                                </span>
                              )}
                              {(() => {
                                const age = getDoctorAge(doc);
                                if (age !== null) {
                                  return (
                                    <span className="inline-flex items-center px-1.5 py-0.5 rounded text-[10px] font-bold bg-indigo-50 text-indigo-700 dark:bg-indigo-950/50 dark:text-indigo-300 border border-indigo-200 dark:border-indigo-800 shrink-0">
                                      {language === 'ar' ? `${age} سنة` : `${age} yrs`}
                                    </span>
                                  );
                                }
                                return null;
                              })()}
                            </div>
                            {doc.address && (
                              <div className="text-xs text-gray-400 flex items-center gap-1 mt-0.5">
                                <MapPin className="w-3 h-3" />
                                <span>{doc.address}</span>
                              </div>
                            )}
                          </div>
                        </div>
                      </td>

                      {/* National ID & Phone */}
                      <td>
                        <div className="font-mono text-xs font-bold text-gray-800 dark:text-gray-200">
                          {doc.national_id && doc.national_id !== 'null' && doc.national_id !== 'undefined' ? (
                            doc.national_id
                          ) : (
                            <span className="text-gray-400 font-normal">{language === 'ar' ? 'غير محدد' : 'undefined'}</span>
                          )}
                        </div>
                        {doc.phone && doc.phone !== 'null' && doc.phone !== 'undefined' ? (
                          <div className="flex items-center gap-1.5 mt-1 font-mono text-xs text-gray-700 dark:text-gray-300">
                            <span>{doc.phone}</span>
                            <WhatsAppButton phone={doc.phone} size="xs" />
                          </div>
                        ) : (
                          <div className="font-mono text-xs text-gray-400 mt-0.5">{language === 'ar' ? 'غير محدد' : 'undefined'}</div>
                        )}
                      </td>

                      {/* Current Employment Status & Admin Duty */}
                      <td>
                        <div className="flex flex-col gap-1 items-start">
                          <span className={`inline-flex items-center px-3 py-1 rounded-full text-xs font-bold border ${getStatusBadgeColor(currentStatus)}`}>
                            {currentStatus}
                          </span>
                          {doc.current_status?.has_administrative_duty && (
                            <span className="text-[11px] font-semibold text-purple-700 dark:text-purple-300 bg-purple-50 dark:bg-purple-950/60 px-2 py-0.5 rounded border border-purple-200 dark:border-purple-800 flex items-center gap-1">
                              <Briefcase className="w-3 h-3" />
                              <span>{doc.current_status.administrative_role || t('administrativeDuty')}</span>
                              <span className="text-[10px] opacity-75">
                                ({doc.current_status.administrative_scope === 'خارج القسم' ? t('outsideDepartment') : t('insideDepartment')})
                              </span>
                            </span>
                          )}
                          {doc.current_status?.deputation_direction && (
                            <span className="text-[11px] font-semibold text-blue-600 dark:text-blue-400 bg-blue-50 dark:bg-blue-950/60 px-2 py-0.5 rounded border border-blue-200 dark:border-blue-800">
                              {doc.current_status.deputation_direction}
                              {doc.current_status.deputation_facility ? ` (${doc.current_status.deputation_facility})` : ''}
                            </span>
                          )}
                        </div>
                      </td>

                      {/* Certificates Badges */}
                      <td className="max-w-xs">
                        {doc.certificates && doc.certificates.length > 0 ? (
                          <div className="flex flex-wrap gap-1.5">
                            {doc.certificates.slice(0, 2).map((c) => {
                              const isObtained = c.status === 'obtained';
                              return (
                                <span
                                  key={c.id}
                                  className={`inline-flex items-center px-2 py-0.5 rounded-lg text-xs font-semibold ${
                                    isObtained
                                      ? 'bg-emerald-50 text-emerald-800 dark:bg-emerald-950/50 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800'
                                      : 'bg-blue-50 text-blue-800 dark:bg-blue-950/50 dark:text-blue-300 border border-blue-200 dark:border-blue-800'
                                  }`}
                                  title={getCertificateSummary(c, language)}
                                >
                                  <Award className="w-3 h-3 me-1" />
                                  <span>{c.certificate_type} - {c.certificate_title}</span>
                                </span>
                              );
                            })}
                            {doc.certificates.length > 2 && (
                              <span className="text-[11px] font-bold text-gray-500 dark:text-gray-400 self-center">
                                +{doc.certificates.length - 2}
                              </span>
                            )}
                          </div>
                        ) : (
                          <span className="text-xs text-gray-400">
                            {language === 'ar' ? 'لا توجد شهادات مسجلة' : 'No certificates'}
                          </span>
                        )}
                      </td>

                      {/* Hire Date */}
                      <td className="font-medium">
                        {formatDate(doc.hire_date, language)}
                      </td>

                      {/* Actions */}
                      <td
                        className="text-center font-medium"
                        onClick={(e) => e.stopPropagation()}
                      >
                        <div className="flex items-center justify-center space-x-1.5 rtl:space-x-reverse">
                          <DoctorExportDropdown
                            doctor={doc}
                            onOpenPreviewModal={() => {
                              setSelectedDoctorForExport(doc);
                              setIsExportModalOpen(true);
                            }}
                            variant="icon"
                            size="md"
                          />
                          <button
                            onClick={() => {
                              setSelectedDoctorId(doc.id);
                              setIsDetailsOpen(true);
                            }}
                            className="p-2 text-indigo-600 hover:bg-indigo-50 dark:text-indigo-400 dark:hover:bg-indigo-950/50 rounded-xl transition-colors"
                            title={t('doctorDetails')}
                          >
                            <Eye className="w-4 h-4" />
                          </button>
                          <button
                            onClick={() => handleDeleteDoctor(doc.id, doc.name)}
                            className="p-2 text-gray-400 hover:text-red-600 hover:bg-red-50 dark:hover:bg-red-950/50 rounded-xl transition-colors"
                            title={t('delete')}
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
        )}
        {/* Cards (always below lg; at lg and up only in card view) */}
        <div className={`grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-3 ${viewMode === 'table' ? 'lg:hidden' : ''}`}>
          {filteredDoctors.map((doc) => {
            const currentStatus = doc.current_status?.status_type || 'قوة أساسية';
            return (
              <div
                key={doc.id}
                onClick={() => {
                  setSelectedDoctorId(doc.id);
                  setIsDetailsOpen(true);
                }}
                className="card p-5 cursor-pointer flex flex-col justify-between space-y-4"
              >
                <div>
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-center space-x-3 rtl:space-x-reverse min-w-0">
                      <div className="w-12 h-12 rounded-2xl bg-gradient-to-br from-indigo-500 to-blue-600 flex items-center justify-center text-white font-bold text-lg shadow-sm shrink-0">
                        {doc.name.charAt(0)}
                      </div>
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <h3 className="font-bold text-gray-900 dark:text-white text-base truncate">{doc.name}</h3>
                        </div>
                        <div className="flex flex-wrap gap-1 mt-1">
                          <span className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-bold border ${getStatusBadgeColor(currentStatus)}`}>
                            {currentStatus}
                          </span>
                          {doc.current_status?.has_administrative_duty && (
                            <span className="text-[10px] font-semibold text-purple-700 dark:text-purple-300 bg-purple-50 dark:bg-purple-950/60 px-1.5 py-0.5 rounded border border-purple-200 dark:border-purple-800 flex items-center gap-1">
                              <Briefcase className="w-2.5 h-2.5" />
                              <span>{doc.current_status.administrative_role || t('administrativeDuty')}</span>
                            </span>
                          )}
                          {doc.current_status?.deputation_direction && (
                            <span className="text-[10px] font-semibold text-blue-600 dark:text-blue-400 bg-blue-50 dark:bg-blue-950/60 px-1.5 py-0.5 rounded border border-blue-200 dark:border-blue-800">
                              {doc.current_status.deputation_direction}
                              {doc.current_status.deputation_facility ? ` (${doc.current_status.deputation_facility})` : ''}
                            </span>
                          )}
                        </div>
                      </div>
                    </div>

                    {/* Confirmation Checkbox Button */}
                    <div onClick={(e) => e.stopPropagation()} className="shrink-0">
                      <button
                        type="button"
                        onClick={(e) => handleToggleConfirmation(e, doc.id, doc.is_confirmed)}
                        className={`px-2 py-1 rounded-xl text-[11px] font-bold border flex items-center gap-1 transition-all ${
                          doc.is_confirmed
                            ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300 border-emerald-300 dark:border-emerald-700 hover:bg-emerald-100 shadow-sm ring-1 ring-emerald-400/30'
                            : 'bg-gray-50 text-gray-400 dark:bg-gray-750 dark:text-gray-400 border-gray-200 dark:border-gray-600 hover:border-emerald-400 hover:text-emerald-600'
                        }`}
                        title={doc.is_confirmed ? t('unconfirmData') : t('confirmData')}
                      >
                        <CheckCircle2 className={`w-3.5 h-3.5 ${doc.is_confirmed ? 'text-emerald-600 dark:text-emerald-400' : 'text-gray-400'}`} />
                        <span className="hidden xs:inline">{doc.is_confirmed ? t('dataConfirmed') : t('confirmData')}</span>
                      </button>
                    </div>
                  </div>

                  <div className="mt-4 space-y-2 text-xs text-gray-600 dark:text-gray-300">
                    {(() => {
                      const docAge = getDoctorAge(doc);
                      const birthDate = getDoctorBirthDate(doc);
                      if (docAge !== null || birthDate) {
                        return (
                          <div className="flex items-center gap-2">
                            <Calendar className="w-3.5 h-3.5 text-indigo-500 shrink-0" />
                            <div className="flex items-center gap-1.5 flex-wrap">
                              {docAge !== null && (
                                <span className="font-bold text-indigo-700 dark:text-indigo-300">
                                  {language === 'ar' ? `السن: ${docAge} سنة` : `Age: ${docAge} yrs`}
                                </span>
                              )}
                              {birthDate && (
                                <span className="text-gray-400 text-[11px]">
                                  ({formatDate(birthDate, language)})
                                </span>
                              )}
                            </div>
                          </div>
                        );
                      }
                      return null;
                    })()}
                    {doc.national_id && (
                      <div className="flex items-center gap-2">
                        <CreditCard className="w-3.5 h-3.5 text-gray-400" />
                        <span className="font-mono">{doc.national_id}</span>
                      </div>
                    )}
                    {doc.phone && (
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2">
                          <Phone className="w-3.5 h-3.5 text-gray-400" />
                          <span className="font-mono">{doc.phone}</span>
                        </div>
                        <WhatsAppButton phone={doc.phone} size="xs" />
                      </div>
                    )}
                    {doc.address && (
                      <div className="flex items-center gap-2">
                        <MapPin className="w-3.5 h-3.5 text-gray-400" />
                        <span>{doc.address}</span>
                      </div>
                    )}
                  </div>

                  {/* Certificates in card */}
                  {doc.certificates && doc.certificates.length > 0 && (
                    <div className="mt-4 pt-3 border-t border-gray-100 dark:border-gray-700 space-y-2">
                      <span className="text-[11px] font-bold text-gray-500 dark:text-gray-400 block">{t('certificates')}:</span>
                      {doc.certificates.slice(0, 2).map((c) => (
                        <div
                          key={c.id}
                          className="text-xs p-2.5 rounded-xl bg-slate-50 dark:bg-gray-700/80 border border-slate-200 dark:border-gray-600"
                        >
                          <div className="font-bold text-gray-900 dark:text-white flex items-center justify-between">
                            <span>{c.certificate_type} {c.certificate_title}</span>
                            <span className={`text-[10px] px-2 py-0.5 rounded-full font-bold ${
                              c.status === 'obtained' ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/80 dark:text-emerald-300' : 'bg-blue-100 text-blue-800 dark:bg-blue-950/80 dark:text-blue-300'
                            }`}>
                              {c.status === 'obtained' ? t('obtained') : t('inProgress')}
                            </span>
                          </div>
                          <div className="text-[11px] text-gray-600 dark:text-gray-300 mt-1 font-medium">
                            {c.university_name}
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                <div
                  className="pt-3 border-t border-gray-100 dark:border-gray-700 flex items-center justify-between text-xs"
                  onClick={(e) => e.stopPropagation()}
                >
                  <button
                    onClick={() => {
                      setSelectedDoctorId(doc.id);
                      setIsDetailsOpen(true);
                    }}
                    className="flex items-center gap-1 text-indigo-600 dark:text-indigo-400 font-bold hover:underline"
                  >
                    <span>{t('doctorDetails')}</span>
                    <Eye className="w-4 h-4" />
                  </button>

                  <div className="flex items-center space-x-1 rtl:space-x-reverse">
                    <DoctorExportDropdown
                      doctor={doc}
                      onOpenPreviewModal={() => {
                        setSelectedDoctorForExport(doc);
                        setIsExportModalOpen(true);
                      }}
                      size="sm"
                    />
                    <button
                      onClick={() => handleDeleteDoctor(doc.id, doc.name)}
                      className="p-1.5 text-gray-400 hover:text-red-600 hover:bg-red-50 dark:hover:bg-red-950/50 rounded-xl transition-colors"
                      title={t('delete')}
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
        </>
      )}

      {/* Add New Doctor Modal */}
      {isAddDoctorOpen && (
        <DoctorFormModal
          isOpen={isAddDoctorOpen}
          onClose={() => setIsAddDoctorOpen(false)}
          onSuccess={() => {
            fetchData();
          }}
        />
      )}

      {/* Comprehensive Doctor Details Modal */}
      {isDetailsOpen && selectedDoctorId && (
        <DoctorDetailsModal
          isOpen={isDetailsOpen}
          onClose={() => {
            setIsDetailsOpen(false);
            setSelectedDoctorId(null);
          }}
          doctorId={selectedDoctorId}
          onDoctorUpdated={fetchData}
          universities={universities}
          certificateTypes={certificateTypes}
          onUniversityAdded={(newU) => setUniversities((prev) => [...prev, newU])}
        />
      )}

      {/* Standalone Doctor Export Modal */}
      {isExportModalOpen && selectedDoctorForExport && (
        <DoctorExportModal
          isOpen={isExportModalOpen}
          onClose={() => {
            setIsExportModalOpen(false);
            setSelectedDoctorForExport(null);
          }}
          doctor={selectedDoctorForExport}
        />
      )}

      {/* Comprehensive Detailed Degrees, Specialties & Promotions Statistics Modal */}
      {isDetailedStatsOpen && (
        <DoctorDetailedStatsModal
          isOpen={isDetailedStatsOpen}
          onClose={() => setIsDetailedStatsOpen(false)}
          doctors={doctors}
          onSelectDoctor={(docId) => {
            setIsDetailedStatsOpen(false);
            setSelectedDoctorId(docId);
            setIsDetailsOpen(true);
          }}
        />
      )}

      {/* Doctor Registration Share Link Modal */}
      {isShareLinkOpen && (
        <DoctorShareLinkModal
          isOpen={isShareLinkOpen}
          onClose={() => setIsShareLinkOpen(false)}
        />
      )}
    </div>
  );
}
