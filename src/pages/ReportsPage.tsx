import React, { useState, useEffect, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import { supabase } from '../lib/supabase';
import type { Patient, Treatment, Student, DoctorWithDetails } from '../types';
import { Calendar, Users, Activity, Loader2, AlertCircle, Download, CheckCircle, Clock, UserPlus, BarChart2, Edit, UserCheck, X, Stethoscope, Sparkles, Briefcase, BarChart3, GraduationCap } from 'lucide-react';
import * as XLSX from 'xlsx';
import Swal from '../lib/swal';
import { useLanguage } from '../context/LanguageContext';
import { useAuth } from '../context/AuthContext';
import { fetchAll } from '../lib/fetchAll';
import { endOfLocalDayISO, startOfLocalDayISO, toLocalISODate } from '../lib/dates';
import { WhatsAppButton } from '../components/common/WhatsAppButton';
import { getCertificateSummary, getCurrentEmploymentStatus } from '../utils/doctorUtils';
import { DoctorDetailedStatsModal } from '../components/doctors/DoctorDetailedStatsModal';
import { Field, PageHeader, Segmented, StatCard } from '../components/ui';

type DatePreset = 'today' | 'week' | 'month' | 'lastMonth' | 'custom';

export function ReportsPage() {
  const navigate = useNavigate();
  const [dateRange, setDateRange] = useState({ start: '', end: '' });
  const [datePreset, setDatePreset] = useState<DatePreset>('month');
  const [treatments, setTreatments] = useState<Treatment[]>([]);
  const [students, setStudents] = useState<Student[]>([]);
  const [unregisteredStudents, setUnregisteredStudents] = useState<Student[]>([]);
  const [doctorsList, setDoctorsList] = useState<DoctorWithDetails[]>([]);
  const [treatmentStats, setTreatmentStats] = useState<{ [key: string]: number }>({});
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<'treatments' | 'students' | 'unregistered' | 'doctors'>('treatments');
  const [isDetailedStatsOpen, setIsDetailedStatsOpen] = useState(false);
  const { t, tr, language } = useLanguage();
  const { organizationId } = useAuth();


  const [selectedStudentForReRegister, setSelectedStudentForReRegister] = useState<Student | null>(null);
  const [reRegisterStartDate, setReRegisterStartDate] = useState<string>('');
  const [reRegisterEndDate, setReRegisterEndDate] = useState<string>('');
  const [isReRegistering, setIsReRegistering] = useState<boolean>(false);

  const formatDate = (dateString: string | null) => {
    if (!dateString) return 'N/A';
    return new Date(dateString).toLocaleDateString(language === 'ar' ? 'ar-EG' : 'en-GB', {
      year: 'numeric',
      month: 'long',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
  };

  // Set date range based on preset. All dates are local calendar days, so
  // "today" is today in the clinic, not in UTC.
  useEffect(() => {
    const now = new Date();
    const today = toLocalISODate(now);
    switch (datePreset) {
      case 'today':
        setDateRange({ start: today, end: today });
        break;
      case 'week': {
        const start = new Date(now.getFullYear(), now.getMonth(), now.getDate() - now.getDay());
        setDateRange({ start: toLocalISODate(start), end: today });
        break;
      }
      case 'month':
        setDateRange({ start: toLocalISODate(new Date(now.getFullYear(), now.getMonth(), 1)), end: today });
        break;
      case 'lastMonth':
        // Build the dates from year/month directly so the 29th-31st don't spill into the wrong month.
        setDateRange({
          start: toLocalISODate(new Date(now.getFullYear(), now.getMonth() - 1, 1)),
          end: toLocalISODate(new Date(now.getFullYear(), now.getMonth(), 0)),
        });
        break;
      default:
        break;
    }
  }, [datePreset]);

  // Calculate summary statistics
  const totalPatients = Object.values(treatmentStats).reduce((sum, count) => sum + count, 0);
  const activeStudents = students.filter(s => s.patients_in_progress > 0).length;
  const totalTreatments = treatments.length;
  const totalCompleted = students.reduce((sum, s) => sum + (s.patients_completed || 0), 0);
  const totalCases = students.reduce((sum, s) => sum + (s.patients_completed || 0) + (s.patients_in_progress || 0), 0);
  const completionRate = totalCases > 0 ? ((totalCompleted / totalCases) * 100).toFixed(1) : '0';

  const fetchData = useCallback(async () => {
    setIsLoading(true);
    setError(null);
    
    try {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const scoped = (q: any) => (organizationId ? q.eq('organization_id', organizationId) : q);

      const unregisteredPage = (from: number, to: number) => {
        let q = scoped(supabase.from('students').select('*').eq('registration_status', 'unregistered'));
        if (dateRange.start) q = q.gte('unregistered_at', startOfLocalDayISO(dateRange.start));
        if (dateRange.end) q = q.lte('unregistered_at', endOfLocalDayISO(dateRange.end));
        return q.order('unregistered_at', { ascending: false }).range(from, to);
      };

      const [
        treatmentsRes,
        studentsRes,
        unregisteredRes,
        doctorsRes,
        historyRes,
        certsRes,
        promotionsRes
      ] = await Promise.all([
        supabase.from('treatments').select('*').order('name'),
        fetchAll<Student>((from, to) => scoped(supabase.from('students').select('*').eq('registration_status', 'registered')).order('name').range(from, to)),
        fetchAll<Student>(unregisteredPage),
        fetchAll<any>((from, to) => scoped(supabase.from('doctors').select('*')).range(from, to)),
        fetchAll<any>((from, to) => supabase.from('doctor_employment_history').select('*').range(from, to)),
        fetchAll<any>((from, to) => supabase.from('doctor_certificates').select('*').range(from, to)),
        fetchAll<any>((from, to) => supabase.from('doctor_promotions').select('*').range(from, to)),
      ]);

      for (const r of [treatmentsRes, studentsRes, unregisteredRes, doctorsRes, historyRes, certsRes, promotionsRes]) {
        if (r.error) throw r.error;
      }

      setTreatments(treatmentsRes.data || []);
      setStudents(studentsRes.data);
      setUnregisteredStudents(unregisteredRes.data);

      const rawDocs = doctorsRes.data;
      const rawHist = historyRes.data;
      const rawCerts = certsRes.data;
      const rawProms = promotionsRes.data;

      const mergedDocs: DoctorWithDetails[] = rawDocs.map(d => ({
        ...d,
        employment_history: rawHist.filter(h => h.doctor_id === d.id),
        certificates: rawCerts.filter(c => c.doctor_id === d.id),
        promotions: rawProms.filter(p => p.doctor_id === d.id),
        current_status: getCurrentEmploymentStatus(rawHist.filter(h => h.doctor_id === d.id))
      }));
      setDoctorsList(mergedDocs);


      const { data: patientsData, error: patientsError } = await fetchAll<{ treatment_id: string | null }>((from, to) => {
        // patients has no organization_id column in the live database, so it is not filtered by clinic.
        let q = supabase.from('patients').select('treatment_id');
        if (dateRange.start) q = q.gte('created_at', startOfLocalDayISO(dateRange.start));
        if (dateRange.end) q = q.lte('created_at', endOfLocalDayISO(dateRange.end));
        return q.order('created_at').range(from, to);
      });
      if (patientsError) throw patientsError;

      const stats: { [key: string]: number } = {};
      patientsData?.forEach(p => {
        if (p.treatment_id) {
          stats[p.treatment_id] = (stats[p.treatment_id] || 0) + 1;
        }
      });
      setTreatmentStats(stats);
    } catch (err: any) {
      console.error('Error fetching report data:', err);
      setError(err.message || 'Failed to load report data');
    } finally {
      setIsLoading(false);
    }
  }, [dateRange, organizationId]);

  useEffect(() => {
    if (dateRange.start || datePreset !== 'custom') {
      fetchData();
    }
  }, [dateRange, datePreset, fetchData]);

  const openReRegisterModal = (student: Student) => {
    const today = toLocalISODate();
    setSelectedStudentForReRegister(student);
    setReRegisterStartDate(today);
    setReRegisterEndDate('');
  };

  const handleReRegisterSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedStudentForReRegister) return;
    setIsReRegistering(true);

    try {
      // Store plain calendar dates, the same format the Students page uses.
      const startDateVal = reRegisterStartDate || toLocalISODate();
      const endDateVal = reRegisterEndDate || null;
      if (endDateVal && endDateVal < startDateVal) {
        Swal.fire({ icon: 'error', title: t('error'), text: language === 'ar' ? 'تاريخ النهاية قبل تاريخ البداية' : 'The end date is before the start date' });
        setIsReRegistering(false);
        return;
      }

      // 1. Update student record
      const { error: updateError } = await supabase
        .from('students')
        .update({
          registration_status: 'registered',
          registration_start_date: startDateVal,
          registration_end_date: endDateVal,
          unregistered_at: null,
        })
        .eq('id', selectedStudentForReRegister.id);

      if (updateError) throw updateError;

      // 2. Record period history in student_registration_periods if organization_id exists
      if (selectedStudentForReRegister.organization_id) {
        const { error: periodError } = await supabase
          .from('student_registration_periods')
          .insert({
            student_id: selectedStudentForReRegister.id,
            organization_id: selectedStudentForReRegister.organization_id,
            start_date: startDateVal,
            end_date: endDateVal,
          });
        // The student is re-registered either way; only warn about the history row.
        if (periodError) console.error('Could not record registration period:', periodError);
      }

      Swal.fire({
        icon: 'success',
        title: t('reRegisterSuccess'),
        timer: 2000,
        showConfirmButton: false,
      });

      setSelectedStudentForReRegister(null);
      fetchData();
    } catch (err: any) {
      console.error('Error re-registering student:', err);
      Swal.fire({
        icon: 'error',
        title: t('reRegisterError'),
        text: err.message || 'Failed to re-register student',
      });
    } finally {
      setIsReRegistering(false);
    }
  };

  const exportToExcel = () => {
    const data = [
      ['Dental Clinic Management Summary Report'],
      ['Date Range', `${dateRange.start || 'All'} to ${dateRange.end || 'All'}`],
      [],
      ['Summary Metrics'],
      ['Total Patients Treated', totalPatients],
      ['Active Students', activeStudents],
      ['Total Treatment Types', totalTreatments],
      ['Completion Rate', `${completionRate}%`],
      [],
      ['Treatment Statistics'],
      ['Treatment', 'Patient Count'],
      ...treatments.map(t => [t.name, treatmentStats[t.id] || 0]),
      [],
      ['Student', 'Completed', 'In Progress', 'Total Cases'],
      ...students.map(s => [s.name, s.patients_completed, s.patients_in_progress, s.patients_completed + s.patients_in_progress])
    ];

    const ws = XLSX.utils.aoa_to_sheet(data);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'Summary Report');

    // Add Recently Unregistered Students sheet
    const unregisteredData = [
      ['Recently Unregistered Students Report'],
      ['Date Range', `${dateRange.start || 'All'} to ${dateRange.end || 'All'}`],
      [],
      ['Student Name', 'Mobile', 'City', 'University', 'University Type', 'Unregistration Date', 'Completed Cases', 'In Progress Cases'],
      ...unregisteredStudents.map(s => [
        s.name,
        s.mobile,
        s.city,
        s.university,
        s.university_type,
        s.unregistered_at ? new Date(s.unregistered_at).toLocaleString() : 'N/A',
        s.patients_completed,
        s.patients_in_progress
      ])
    ];
    const wsUnregistered = XLSX.utils.aoa_to_sheet(unregisteredData);
    XLSX.utils.book_append_sheet(wb, wsUnregistered, 'Unregistered Students');

    XLSX.writeFile(wb, `dental_report_${toLocalISODate()}.xlsx`);
  };

  const renderSummaryCards = () => (
    <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
      <StatCard label={t('totalPatientsReport')} value={totalPatients} icon={<Users className="h-5 w-5" />} tone="brand" />
      <StatCard label={t('activeStudentsReport')} value={activeStudents} icon={<UserPlus className="h-5 w-5" />} tone="success" />
      <StatCard label={t('totalTreatmentsReport')} value={totalTreatments} icon={<Activity className="h-5 w-5" />} tone="neutral" />
      <StatCard label={t('completionRateReport')} value={`${completionRate}%`} icon={<BarChart2 className="h-5 w-5" />} tone="warning" />
    </div>
  );

  const renderLoadingState = () => (
    <div className="flex flex-col items-center justify-center py-12">
      <Loader2 className="h-12 w-12 text-indigo-600 dark:text-indigo-400 animate-spin mb-4" />
      <p className="text-gray-600 dark:text-gray-400">{t('loading')}</p>
    </div>
  );

  const renderErrorState = () => (
    <div className="bg-red-50 dark:bg-red-900/20 border border-red-200 dark:border-red-800 rounded-xl p-6 text-center">
      <AlertCircle className="h-12 w-12 text-red-500 dark:text-red-400 mx-auto mb-4" />
      <h3 className="text-lg font-medium text-red-800 dark:text-red-200 mb-2">Error Loading Data</h3>
      <p className="text-red-600 dark:text-red-400 mb-4">{error}</p>
      <button
        onClick={() => window.location.reload()}
        className="btn btn-danger"
      >
        Retry
      </button>
    </div>
  );

  const renderNoDataState = () => (
    <div className="text-center py-12">
      <BarChart2 className="h-12 w-12 text-gray-400 dark:text-gray-500 mx-auto mb-4" />
      <h3 className="text-lg font-medium text-gray-700 dark:text-gray-300 mb-1">No Data Available</h3>
      <p className="text-gray-500 dark:text-gray-400">
        {datePreset === 'custom' && dateRange.start && dateRange.end
          ? `No data found for the selected date range (${dateRange.start} to ${dateRange.end})`
          : 'No data available for the selected time period.'}
      </p>
    </div>
  );

  const tabs = [
    { id: 'treatments', label: tr('Treatments', 'العلاجات'), icon: <Activity className="h-4 w-4" /> },
    { id: 'students', label: tr('Student performance', 'أداء الطلاب'), icon: <Users className="h-4 w-4" /> },
    { id: 'unregistered', label: tr('Recently unregistered', 'المُلغى تسجيلهم مؤخراً'), icon: <Clock className="h-4 w-4" />, count: unregisteredStudents.length },
    { id: 'doctors', label: tr('Doctors & qualifications', 'الأطباء والمؤهلات'), icon: <Stethoscope className="h-4 w-4" /> },
  ] as const;

  return (
    <div className="space-y-5">
      <PageHeader
        title={t('reportsTitle')}
        description={tr('Treatment activity, student performance and staff qualifications', 'نشاط العلاج وأداء الطلاب ومؤهلات الأطباء')}
        actions={
          <button onClick={exportToExcel} className="btn btn-secondary">
            <Download className="h-4 w-4" />
            {t('exportData')}
          </button>
        }
      />

      {/* Period */}
      <div className="card flex flex-col gap-3 p-4 lg:flex-row lg:items-end">
        <div className="min-w-0 flex-1">
          <p className="label flex items-center gap-1.5"><Calendar className="h-4 w-4 text-gray-400" />{t('datePreset')}</p>
          <div className="-mx-1 overflow-x-auto px-1 pb-0.5">
            <Segmented
              value={datePreset}
              onChange={(v) => setDatePreset(v as DatePreset)}
              options={[
                { value: 'today', label: t('todayPreset') },
                { value: 'week', label: t('weekPreset') },
                { value: 'month', label: t('monthPreset') },
                { value: 'lastMonth', label: t('lastMonthPreset') },
                { value: 'custom', label: t('customPreset') },
              ]}
            />
          </div>
        </div>
        <div className="grid grid-cols-2 gap-3 lg:w-[22rem]">
          <Field label={t('startDate')}>
            <input
              type="date"
              className="input"
              value={dateRange.start}
              max={dateRange.end || undefined}
              onChange={(e) => {
                setDatePreset('custom');
                setDateRange(prev => ({ ...prev, start: e.target.value }));
              }}
            />
          </Field>
          <Field label={t('endDate')}>
            <input
              type="date"
              className="input"
              value={dateRange.end}
              min={dateRange.start || undefined}
              onChange={(e) => {
                setDatePreset('custom');
                setDateRange(prev => ({ ...prev, end: e.target.value }));
              }}
            />
          </Field>
        </div>
      </div>

      {renderSummaryCards()}

      {/* Tabs */}
      <div className="-mx-4 overflow-x-auto px-4 sm:mx-0 sm:px-0">
        <nav className="flex min-w-max gap-1 border-b border-gray-200 dark:border-gray-800" role="tablist">
          {tabs.map((tab) => (
            <button
              key={tab.id}
              role="tab"
              aria-selected={activeTab === tab.id}
              onClick={() => setActiveTab(tab.id)}
              className={`-mb-px flex items-center gap-1.5 whitespace-nowrap border-b-2 px-3 py-2.5 text-sm font-medium transition ${
                activeTab === tab.id
                  ? 'border-brand-600 text-brand-700 dark:border-brand-400 dark:text-brand-300'
                  : 'border-transparent text-gray-500 hover:border-gray-300 hover:text-gray-800 dark:text-gray-400 dark:hover:text-gray-200'
              }`}
            >
              {tab.icon}
              {tab.label}
              {'count' in tab && tab.count > 0 && <span className="rounded-full bg-gray-100 px-1.5 text-xs text-gray-600 dark:bg-gray-800 dark:text-gray-300">{tab.count}</span>}
            </button>
          ))}
        </nav>
      </div>

      {isLoading ? (
        renderLoadingState()
      ) : error ? (
        renderErrorState()
      ) : (
        <div className="grid grid-cols-1 gap-5">
          {activeTab === 'treatments' ? (
            <div className="card p-6">
              <div className="flex items-center justify-between mb-6">
                <div className="flex items-center">
                  <Activity className="h-5 w-5 text-indigo-600 dark:text-indigo-400 me-2" />
                  <h2 className="text-lg font-semibold text-gray-800 dark:text-white">Treatment Statistics</h2>
                </div>
                <span className="text-sm text-gray-500 dark:text-gray-400">
                  {treatments.length} treatments
                </span>
              </div>
              
              {treatments.length === 0 ? (
                renderNoDataState()
              ) : (
                <div className="space-y-4">
                  {treatments.map((treatment) => {
                    const count = treatmentStats[treatment.id] || 0;
                    const percentage = totalPatients > 0 ? (count / totalPatients) * 100 : 0;
                    
                    return (
                      <div
                        key={treatment.id}
                        className="p-4 bg-gray-50 dark:bg-gray-700 rounded-xl hover:bg-gray-100 dark:hover:bg-gray-600 transition-all duration-200 transform hover:scale-[1.02]"
                      >
                        <div className="flex justify-between items-center">
                          <span className="text-gray-800 dark:text-gray-200 font-medium">{treatment.name}</span>
                          <div className="flex items-center">
                            <span className="text-2xl font-bold text-indigo-600 dark:text-indigo-400">
                              {count}
                            </span>
                            <span className="ms-2 text-sm text-gray-500 dark:text-gray-400">
                              {count === 1 ? 'patient' : 'patients'}
                            </span>
                          </div>
                        </div>
                        <div className="mt-3 flex items-center gap-3">
                          <div className="flex-1 h-2 bg-gray-200 dark:bg-gray-600 rounded-full overflow-hidden">
                            <div
                              className="h-full bg-indigo-600 dark:bg-indigo-400 rounded-full transition-all duration-500"
                              style={{ width: `${percentage}%` }}
                            />
                          </div>
                          <span className="text-xs text-gray-500 dark:text-gray-400 w-12 text-end">
                            {percentage.toFixed(1)}%
                          </span>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          ) : activeTab === 'students' ? (
            <div className="card p-6">
              <div className="flex items-center justify-between mb-6">
                <div className="flex items-center">
                  <Users className="h-5 w-5 text-indigo-600 dark:text-indigo-400 me-2" />
                  <h2 className="text-lg font-semibold text-gray-800 dark:text-white">Student Performance</h2>
                </div>
                <span className="text-sm text-gray-500 dark:text-gray-400">
                  {students.length} students
                </span>
              </div>
              
              {students.length === 0 ? (
                renderNoDataState()
              ) : (
                <div className="space-y-4">
                  {students.map((student) => {
                    const totalCases = student.patients_completed + student.patients_in_progress;
                    const completionRate = totalCases > 0 
                      ? (student.patients_completed / totalCases) * 100 
                      : 0;
                    
                    return (
                      <div
                        key={student.id}
                        className="p-4 bg-gray-50 dark:bg-gray-700 rounded-xl hover:bg-gray-100 dark:hover:bg-gray-600 transition-all duration-200 transform hover:scale-[1.02]"
                      >
                        <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-3">
                          <div>
                            <span className="text-gray-800 dark:text-white font-medium block">{student.name}</span>
                            <div className="flex items-center text-sm text-gray-500 dark:text-gray-400 mt-1">
                              <span className="flex items-center me-4">
                                <CheckCircle className="h-3.5 w-3.5 me-1 text-green-500" />
                                {student.patients_completed} completed
                              </span>
                              <span className="flex items-center">
                                <Clock className="h-3.5 w-3.5 me-1 text-yellow-500" />
                                {student.patients_in_progress} in progress
                              </span>
                            </div>
                          </div>
                          <div className="flex items-center space-x-6">
                            <div className="text-center">
                              <span className="block text-2xl font-bold text-indigo-600 dark:text-indigo-400">
                                {totalCases}
                              </span>
                              <span className="text-xs text-gray-500 dark:text-gray-400">Total Cases</span>
                            </div>
                            <div className="text-center">
                              <span className="block text-2xl font-bold text-green-600 dark:text-green-400">
                                {completionRate.toFixed(1)}%
                              </span>
                              <span className="text-xs text-gray-500 dark:text-gray-400">Completion</span>
                            </div>
                          </div>
                        </div>
                        <div className="mt-3 flex items-center gap-3">
                          <div className="flex-1 h-2 bg-gray-200 dark:bg-gray-600 rounded-full overflow-hidden">
                            <div
                              className="h-full bg-green-500 dark:bg-green-400 rounded-full transition-all duration-500"
                              style={{ width: `${completionRate}%` }}
                            />
                          </div>
                          <span className="text-xs text-gray-500 dark:text-gray-400 w-12 text-end">
                            {completionRate.toFixed(1)}%
                          </span>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          ) : activeTab === 'unregistered' ? (
            <div className="card p-6">
              <div className="flex items-center justify-between mb-6">
                <div className="flex items-center">
                  <Users className="h-5 w-5 text-red-600 dark:text-red-400 me-2" />
                  <h2 className="text-lg font-semibold text-gray-800 dark:text-white">Recently Unregistered Students</h2>
                </div>
                <span className="text-sm text-gray-500 dark:text-gray-400">
                  {unregisteredStudents.length} unregistered
                </span>
              </div>
              
              {unregisteredStudents.length === 0 ? (
                renderNoDataState()
              ) : (
                <div className="space-y-4">
                  {unregisteredStudents.map((student) => {
                    const totalCases = student.patients_completed + student.patients_in_progress;
                    return (
                      <div
                        key={student.id}
                        className="p-4 bg-gray-50 dark:bg-gray-700 rounded-xl hover:bg-gray-100 dark:hover:bg-gray-600 transition-all duration-200 transform hover:scale-[1.02]"
                      >
                        <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-3">
                          <div>
                            <span className="text-gray-800 dark:text-white font-medium block">{student.name}</span>
                            <div className="flex flex-wrap items-center gap-y-1 gap-x-4 text-xs sm:text-sm text-gray-500 dark:text-gray-400 mt-1">
                              <span>
                                <strong>Mobile:</strong> {student.mobile}
                              </span>
                              <span>
                                <strong>University:</strong> {student.university} ({student.university_type})
                              </span>
                              <span className="text-red-600 dark:text-red-400 font-medium">
                                <strong>Unregistered:</strong> {formatDate(student.unregistered_at)}
                              </span>
                            </div>
                          </div>
                          <div className="flex items-center space-x-6 rtl:space-x-reverse">
                            <div className="text-center">
                              <span className="block text-xl font-bold text-gray-700 dark:text-gray-300">
                                {student.patients_completed}
                              </span>
                              <span className="text-xs text-gray-500 dark:text-gray-400">Completed</span>
                            </div>
                            <div className="text-center">
                              <span className="block text-xl font-bold text-yellow-600 dark:text-yellow-400">
                                {student.patients_in_progress}
                              </span>
                              <span className="text-xs text-gray-500 dark:text-gray-400">In Progress</span>
                            </div>
                            <div className="flex items-center gap-2">
                              <button
                                onClick={() => openReRegisterModal(student)}
                                className="btn btn-success btn-sm flex"
                                title={t('reRegisterStudent')}
                              >
                                <UserCheck className="h-4 w-4" />
                                <span>{t('reRegister')}</span>
                              </button>
                              <button
                                onClick={() => navigate(`/students?edit=${student.id}`)}
                                className="p-2 hover:bg-gray-200 dark:hover:bg-gray-600 text-indigo-600 dark:text-indigo-400 rounded-lg transition-colors"
                                title="Edit Student"
                              >
                                <Edit className="h-4 w-4" />
                              </button>
                            </div>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          ) : (
            <div className="space-y-6">
              {/* Doctor Stats Header Bar */}
              <div className="bg-gradient-to-r from-indigo-900 to-purple-900 text-white rounded-2xl p-5 sm:p-6 shadow-lg flex flex-col md:flex-row md:items-center justify-between gap-4">
                <div>
                  <h2 className="text-lg sm:text-xl font-bold flex items-center gap-2">
                    <GraduationCap className="w-6 h-6 text-indigo-300" />
                    <span>{language === 'ar' ? 'التقرير والإحصائيات الشاملة لهيئة الأطباء والدرجات العلمية' : 'Comprehensive Doctors & Academic Degrees Report'}</span>
                  </h2>
                  <p className="text-xs sm:text-sm text-indigo-200 mt-1">
                    {language === 'ar'
                      ? 'إحصاء الدرجات العلمية (ماجستير، دكتوراه، زمالة...) وتوزيع التخصصات والمجالات الدقيقة والرتب الفنية'
                      : 'Breakdown of academic degrees, subspecialties, and technical promotions'}
                  </p>
                </div>
                <button
                  onClick={() => setIsDetailedStatsOpen(true)}
                  className="px-4 py-2.5 bg-white text-indigo-900 hover:bg-indigo-50 rounded-xl text-xs sm:text-sm font-bold flex items-center justify-center gap-2 shadow-md transition-all active:scale-95 shrink-0"
                >
                  <BarChart3 className="w-4 h-4 text-indigo-600" />
                  <span>{language === 'ar' ? 'عرض التقرير الإحصائي والتفصيلي الكامل' : 'Open Full Detailed Report'}</span>
                </button>
              </div>

              {/* Analytics Summary Cards */}
              <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3 sm:gap-4">
                <div className="p-4 bg-purple-50 dark:bg-purple-950/40 rounded-2xl border border-purple-200 dark:border-purple-800">
                  <span className="text-xs font-semibold text-purple-700 dark:text-purple-300">
                    {language === 'ar' ? 'حملة الدكتوراه' : 'PhD Holders'}
                  </span>
                  <p className="text-2xl font-bold text-purple-900 dark:text-purple-100 mt-1">
                    {doctorsList.filter(d => d.certificates?.some(c => c.status === 'obtained' && c.certificate_type.includes('دكتوراه'))).length}
                  </p>
                </div>

                <div className="p-4 bg-indigo-50 dark:bg-indigo-950/40 rounded-2xl border border-indigo-200 dark:border-indigo-800">
                  <span className="text-xs font-semibold text-indigo-700 dark:text-indigo-300">
                    {language === 'ar' ? 'حملة الماجستير' : 'Master Holders'}
                  </span>
                  <p className="text-2xl font-bold text-indigo-900 dark:text-indigo-100 mt-1">
                    {doctorsList.filter(d => d.certificates?.some(c => c.status === 'obtained' && c.certificate_type.includes('ماجستير'))).length}
                  </p>
                </div>

                <div className="p-4 bg-emerald-50 dark:bg-emerald-950/40 rounded-2xl border border-emerald-200 dark:border-emerald-800">
                  <span className="text-xs font-semibold text-emerald-700 dark:text-emerald-300">
                    {language === 'ar' ? 'حملة الدبلوم والزمالة' : 'Diploma & Fellowship'}
                  </span>
                  <p className="text-2xl font-bold text-emerald-900 dark:text-emerald-100 mt-1">
                    {doctorsList.filter(d => d.certificates?.some(c => c.status === 'obtained' && (c.certificate_type.includes('دبلوم') || c.certificate_type.includes('زمالة')))).length}
                  </p>
                </div>

                <div className="p-4 bg-blue-50 dark:bg-blue-950/40 rounded-2xl border border-blue-200 dark:border-blue-800">
                  <span className="text-xs font-semibold text-blue-700 dark:text-blue-300">
                    {language === 'ar' ? 'قيد الدراسة حالياً' : 'In Active Studies'}
                  </span>
                  <p className="text-2xl font-bold text-blue-900 dark:text-blue-100 mt-1">
                    {doctorsList.filter(d => d.certificates?.some(c => c.status === 'in_progress')).length}
                  </p>
                </div>

                <div className="p-4 bg-fuchsia-50 dark:bg-fuchsia-950/40 rounded-2xl border border-fuchsia-200 dark:border-fuchsia-800">
                  <span className="text-xs font-semibold text-fuchsia-700 dark:text-fuchsia-300">
                    {language === 'ar' ? 'عمل إداري داخل القسم' : 'Admin (Inside Dept)'}
                  </span>
                  <p className="text-2xl font-bold text-fuchsia-900 dark:text-fuchsia-100 mt-1">
                    {doctorsList.filter(d => d.current_status?.has_administrative_duty && d.current_status?.administrative_scope === 'داخل القسم').length}
                  </p>
                </div>

                <div className="p-4 bg-amber-50 dark:bg-amber-950/40 rounded-2xl border border-amber-200 dark:border-amber-800">
                  <span className="text-xs font-semibold text-amber-700 dark:text-amber-300">
                    {language === 'ar' ? 'عمل إداري خارج القسم' : 'Admin (Outside Dept)'}
                  </span>
                  <p className="text-2xl font-bold text-amber-900 dark:text-amber-100 mt-1">
                    {doctorsList.filter(d => d.current_status?.has_administrative_duty && d.current_status?.administrative_scope === 'خارج القسم').length}
                  </p>
                </div>
              </div>

              {/* Administrative Roles Table */}
              <div className="card overflow-hidden">
                <div className="p-5 border-b border-gray-200 dark:border-gray-700 flex items-center justify-between">
                  <div className="flex items-center space-x-2 rtl:space-x-reverse">
                    <Briefcase className="w-5 h-5 text-purple-600" />
                    <h3 className="text-base font-bold text-gray-900 dark:text-white">
                      {language === 'ar' ? 'قائمة الأطباء المكلفين بأعمال ومناصب إدارية' : 'Doctors with Administrative Positions'}
                    </h3>
                  </div>
                  <span className="text-xs text-gray-500 font-semibold">
                    {doctorsList.filter(d => d.current_status?.has_administrative_duty).length} {language === 'ar' ? 'طبيب مكلف' : 'assigned'}
                  </span>
                </div>

                <div className="overflow-x-auto">
                  <table className="data-table">
                    <thead className="bg-slate-50 dark:bg-gray-900 border-b border-gray-200 dark:border-gray-700 text-xs font-bold text-slate-700 dark:text-slate-200 uppercase">
                      <tr>
                        <th className="px-4 py-3">{t('doctorName')}</th>
                        <th className="px-4 py-3">{t('administrativeRole')}</th>
                        <th className="px-4 py-3">{t('administrativeScope')}</th>
                        <th className="px-4 py-3">{t('administrativeFacility')}</th>
                        <th className="px-4 py-3">{t('currentStatus')}</th>
                        <th className="px-4 py-3">{t('phone')}</th>
                      </tr>
                    </thead>
                    <tbody>
                      {doctorsList.filter(d => d.current_status?.has_administrative_duty).length === 0 ? (
                        <tr>
                          <td colSpan={6} className="text-center py-6 text-xs text-gray-400">
                            {language === 'ar' ? 'لا يوجد أطباء مكلفون بأعمال إدارية حالياً' : 'No doctors with active administrative roles'}
                          </td>
                        </tr>
                      ) : (
                        doctorsList
                          .filter(d => d.current_status?.has_administrative_duty)
                          .map((doc) => (
                            <tr key={doc.id}>
                              <td className="text-gray-900 dark:text-white">{doc.name}</td>
                              <td>
                                <Briefcase className="w-3.5 h-3.5" />
                                <span>{doc.current_status?.administrative_role || t('administrativeDuty')}</span>
                              </td>
                              <td>
                                <span className={`px-2 py-0.5 rounded-md text-xs font-semibold ${
                                  doc.current_status?.administrative_scope === 'خارج القسم'
                                    ? 'bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300'
                                    : 'bg-purple-100 text-purple-800 dark:bg-purple-950/60 dark:text-purple-300'
                                }`}>
                                  {doc.current_status?.administrative_scope || t('insideDepartment')}
                                </span>
                              </td>
                              <td>
                                {doc.current_status?.administrative_facility || (language === 'ar' ? 'غير محدد' : 'undefined')}
                              </td>
                              <td className="font-semibold">
                                {doc.current_status?.status_type || (language === 'ar' ? 'قوة أساسية' : 'Core Staff')}
                              </td>
                              <td>
                                {doc.phone && doc.phone !== 'null' && doc.phone !== 'undefined' ? (
                                  <div className="flex items-center gap-1.5">
                                    <span>{doc.phone}</span>
                                    <WhatsAppButton phone={doc.phone} size="xs" />
                                  </div>
                                ) : (
                                  (language === 'ar' ? 'غير محدد' : 'undefined')
                                )}
                              </td>
                            </tr>
                          ))
                      )}
                    </tbody>
                  </table>
                </div>
              </div>

              {/* In Progress Studies Table */}
              <div className="card overflow-hidden">
                <div className="p-5 border-b border-gray-200 dark:border-gray-700 flex items-center justify-between">
                  <div className="flex items-center space-x-2 rtl:space-x-reverse">
                    <Sparkles className="w-5 h-5 text-indigo-600" />
                    <h3 className="text-base font-bold text-gray-900 dark:text-white">
                      {language === 'ar' ? 'الأطباء المسجلون بدراسات عليا (قيد الدراسة)' : 'Doctors in Active Studies'}
                    </h3>
                  </div>
                  <button
                    onClick={() => navigate('/doctors')}
                    className="text-xs font-semibold text-indigo-600 hover:text-indigo-700 dark:text-indigo-400"
                  >
                    {language === 'ar' ? 'الانتقال لسجل الأطباء &rarr;' : 'Go to Doctors &rarr;'}
                  </button>
                </div>

                <div className="overflow-x-auto">
                  <table className="data-table">
                    <thead className="bg-slate-50 dark:bg-gray-900 border-b border-gray-200 dark:border-gray-700 text-xs font-bold text-slate-700 dark:text-slate-200 uppercase">
                      <tr>
                        <th className="px-4 py-3">{t('doctorName')}</th>
                        <th className="px-4 py-3">{t('certificateType')}</th>
                        <th className="px-4 py-3">{t('certificateTitle')}</th>
                        <th className="px-4 py-3">{t('university')}</th>
                        <th className="px-4 py-3">{t('studyStartDate')}</th>
                        <th className="px-4 py-3">{t('expectedDate')}</th>
                        <th className="px-4 py-3">{t('generatedSummary')}</th>
                      </tr>
                    </thead>
                    <tbody>
                      {doctorsList
                        .flatMap(d => (d.certificates || []).filter(c => c.status === 'in_progress').map(c => ({ doc: d, cert: c })))
                        .map(({ doc, cert }) => (
                          <tr key={cert.id}>
                            <td className="text-gray-900 dark:text-white">{doc.name}</td>
                            <td className="font-semibold">{cert.certificate_type}</td>
                            <td>{cert.certificate_title}</td>
                            <td>{cert.university_name || (language === 'ar' ? 'غير محدد' : 'undefined')}</td>
                            <td>{cert.study_start_date ? formatDate(cert.study_start_date) : (language === 'ar' ? 'غير محدد' : 'undefined')}</td>
                            <td className="font-semibold">{cert.expected_date ? formatDate(cert.expected_date) : (language === 'ar' ? 'غير محدد' : 'undefined')}</td>
                            <td className="max-w-xs">{getCertificateSummary(cert, language)}</td>
                          </tr>
                        ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}
        </div>
      )}

      {/* Re-Register Student Modal */}
      {selectedStudentForReRegister && (
        <div className="modal-overlay">
          <div className="card max-w-md w-full p-6 relative animate-in fade-in zoom-in">
            <div className="flex justify-between items-center mb-4 border-b border-gray-200 dark:border-gray-700 pb-3">
              <div className="flex items-center gap-2">
                <UserCheck className="h-6 w-6 text-green-600 dark:text-green-400" />
                <h2 className="text-xl font-bold text-gray-800 dark:text-white">
                  {t('reRegisterStudent')}
                </h2>
              </div>
              <button
                onClick={() => setSelectedStudentForReRegister(null)}
                className="text-gray-400 hover:text-gray-600 dark:hover:text-gray-200 transition-colors"
              >
                <X size={20} />
              </button>
            </div>

            <p className="text-sm text-gray-600 dark:text-gray-300 mb-4">
              {t('studentName')}: <strong className="text-indigo-600 dark:text-indigo-400">{selectedStudentForReRegister.name}</strong>
            </p>

            <form onSubmit={handleReRegisterSubmit} className="space-y-4">
              <div>
                <label className="label">
                  {t('startDate')}
                </label>
                <input
                  type="date"
                  required
                  value={reRegisterStartDate}
                  onChange={(e) => setReRegisterStartDate(e.target.value)}
                  className="input"
                />
              </div>

              <div>
                <label className="label">
                  {t('endDate')} ({t('customPreset')})
                </label>
                <input
                  type="date"
                  value={reRegisterEndDate}
                  onChange={(e) => setReRegisterEndDate(e.target.value)}
                  min={reRegisterStartDate}
                  className="input"
                />
              </div>

              <div className="flex justify-end gap-3 pt-4 border-t border-gray-200 dark:border-gray-700">
                <button
                  type="button"
                  onClick={() => setSelectedStudentForReRegister(null)}
                  className="btn btn-secondary"
                >
                  {t('cancel')}
                </button>
                <button
                  type="submit"
                  disabled={isReRegistering}
                  className="btn btn-success flex"
                >
                  {isReRegistering && <Loader2 className="h-4 w-4 animate-spin" />}
                  {t('reRegister')}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Comprehensive Detailed Doctors Statistics Modal */}
      {isDetailedStatsOpen && (
        <DoctorDetailedStatsModal
          isOpen={isDetailedStatsOpen}
          onClose={() => setIsDetailedStatsOpen(false)}
          doctors={doctorsList}
          onSelectDoctor={(docId) => {
            setIsDetailedStatsOpen(false);
            navigate(`/doctors`);
          }}
        />
      )}
    </div>
  );
}
