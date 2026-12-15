import React, { useState, useEffect } from 'react';
import { supabase } from '../lib/supabase';
import type { WorkingDays, ToothClass, Treatment, ClassYear, Student, University, CertificateType } from '../types';
import { Trash2, Plus, X, Users, Settings, Edit3, RotateCcw, Building, Award } from 'lucide-react';
import { useLanguage } from '../context/LanguageContext';
import { useAuth } from '../context/AuthContext';
import { PageHeader } from '../components/ui';
import Swal from '../lib/swal';
import { fetchAll } from '../lib/fetchAll';
import { DEFAULT_PATIENT_LIMIT, syncStudentWorkload } from '../utils/studentUtils';

export function SettingsPage() {
  const { t, tr, language } = useLanguage();
  const { organizationId } = useAuth();
  const [workingDays, setWorkingDays] = useState<WorkingDays[]>([]);
  const [toothClasses, setToothClasses] = useState<ToothClass[]>([]);
  const [treatments, setTreatments] = useState<Treatment[]>([]);
  const [classYears, setClassYears] = useState<ClassYear[]>([]);
  const [universities, setUniversities] = useState<University[]>([]);
  const [certificateTypes, setCertificateTypes] = useState<CertificateType[]>([]);
  const [students, setStudents] = useState<Student[]>([]);
  const [globalLimit, setGlobalLimit] = useState<number>(DEFAULT_PATIENT_LIMIT);
  const [studentLimits, setStudentLimits] = useState<{[key: string]: number}>({});
  const [error, setError] = useState('');


  // Modal states
  const [isWorkingDaysModalOpen, setIsWorkingDaysModalOpen] = useState(false);
  const [isToothClassModalOpen, setIsToothClassModalOpen] = useState(false);
  const [isTreatmentModalOpen, setIsTreatmentModalOpen] = useState(false);
  const [isClassYearModalOpen, setIsClassYearModalOpen] = useState(false);
  const [isUniversityModalOpen, setIsUniversityModalOpen] = useState(false);
  const [isCertTypeModalOpen, setIsCertTypeModalOpen] = useState(false);
  const [isGlobalLimitModalOpen, setIsGlobalLimitModalOpen] = useState(false);
  const [isStudentLimitModalOpen, setIsStudentLimitModalOpen] = useState(false);
  const [selectedStudent, setSelectedStudent] = useState<Student | null>(null);

  // Form states
  const [newWorkingDays, setNewWorkingDays] = useState({ name: '', days: [] as string[] });
  const [newToothClass, setNewToothClass] = useState('');
  const [newTreatment, setNewTreatment] = useState('');
  const [newClassYear, setNewClassYear] = useState({ startYear: '', endYear: '' });
  const [newUniversity, setNewUniversity] = useState({ name: '', country: 'مصر' });
  const [newCertType, setNewCertType] = useState('');
  const [newGlobalLimit, setNewGlobalLimit] = useState<number>(DEFAULT_PATIENT_LIMIT);
  const [newStudentLimit, setNewStudentLimit] = useState<number>(1);

  // Add these new states near the top of the component with other state declarations
  const [editingItem, setEditingItem] = useState<{
    type: 'workingDays' | 'toothClass' | 'treatment' | 'classYear' | 'university' | 'certificateType' | null,
    id?: string,
    data: any
  }>({ type: null, data: null });
  const [selectedClassYear, setSelectedClassYear] = useState<string>('');
  const [expandedSections, setExpandedSections] = useState({
    workingDays: false,
    toothClasses: false,
    treatments: false,
    classYears: false,
    universities: false,
    certificateTypes: false,
    studentLimits: false
  });


  useEffect(() => {
    fetchSettings();
    fetchStudents();
    fetchLimits();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [organizationId]);

  async function fetchSettings() {
    try {
      const [
        workingDaysResult,
        toothClassesResult,
        treatmentsResult,
        classYearsResult,
        universitiesResult,
        certTypesResult
      ] = await Promise.all([
        supabase.from('working_days').select('*').order('name'),
        supabase.from('tooth_classes').select('*').order('name'),
        supabase.from('treatments').select('*').order('name'),
        organizationId
          ? supabase.from('class_years').select('*').eq('organization_id', organizationId).order('year_range', { ascending: false })
          : supabase.from('class_years').select('*').order('year_range', { ascending: false }),
        supabase.from('universities').select('*').order('name'),
        supabase.from('certificate_types').select('*').order('name')
      ]);

      if (workingDaysResult.error) throw workingDaysResult.error;
      if (toothClassesResult.error) throw toothClassesResult.error;
      if (treatmentsResult.error) throw treatmentsResult.error;
      if (classYearsResult.error) throw classYearsResult.error;

      setWorkingDays(workingDaysResult.data || []);
      setToothClasses(toothClassesResult.data || []);
      setTreatments(treatmentsResult.data || []);
      setClassYears(classYearsResult.data || []);
      setUniversities(universitiesResult.data || []);
      setCertificateTypes(certTypesResult.data || []);
    } catch (error) {
      console.error('Error fetching settings:', error);
      setError('Failed to load settings');
    }
  }


  async function fetchStudents() {
    try {
      const { data, error } = await fetchAll<Student>((from, to) => {
        let q = supabase.from('students').select('*');
        if (organizationId) q = q.eq('organization_id', organizationId);
        return q.order('name').range(from, to);
      });

      if (error) throw error;
      setStudents(data);
    } catch (error) {
      console.error('Error fetching students:', error);
    }
  }

  async function fetchLimits() {
    try {
      // There should be one settings row; read the first one rather than failing when there are several.
      const { data: globalData, error: globalError } = await supabase
        .from('organization_settings')
        .select('global_patient_limit')
        .limit(1)
        .maybeSingle();
      if (globalError) throw globalError;

      let limit = Number(globalData?.global_patient_limit) || DEFAULT_PATIENT_LIMIT;
      if (!globalData) {
        const { data: newData, error: insertError } = await supabase
          .from('organization_settings')
          .insert([{ global_patient_limit: DEFAULT_PATIENT_LIMIT }])
          .select('global_patient_limit')
          .single();
        if (insertError) throw insertError;
        limit = Number(newData?.global_patient_limit) || DEFAULT_PATIENT_LIMIT;
      }
      setGlobalLimit(limit);
      setNewGlobalLimit(limit);

      const { data: limitsData, error: limitsError } = await supabase
        .from('student_limits')
        .select('student_id, max_patients');

      if (!limitsError && limitsData) {
        const limits: {[key: string]: number} = {};
        limitsData.forEach(row => {
          limits[row.student_id] = row.max_patients;
        });
        setStudentLimits(limits);
      }
    } catch (error) {
      console.error('Error fetching limits:', error);
      setError('Failed to load patient limits');
    }
  }

  /** Recount every registered student's availability after a limit changes. */
  async function resyncAvailability() {
    const ids = students.filter((s) => s.registration_status === 'registered').map((s) => s.id);
    if (ids.length) await syncStudentWorkload(ids);
  }

  async function handleUpdateGlobalLimit(e: React.FormEvent) {
    e.preventDefault();
    setError('');
    if (!Number.isFinite(newGlobalLimit) || newGlobalLimit < 1) {
      setError(tr('The limit must be at least 1', 'يجب أن يكون الحد 1 على الأقل'));
      return;
    }

    try {
      const { data: existing, error: fetchError } = await supabase
        .from('organization_settings')
        .select('id')
        .limit(1)
        .maybeSingle();
      if (fetchError) throw fetchError;

      const values = { global_patient_limit: newGlobalLimit, updated_at: new Date().toISOString() };
      const { data: updatedSettings, error } = existing?.id
        ? await supabase.from('organization_settings').update(values).eq('id', existing.id).select('global_patient_limit').single()
        : await supabase.from('organization_settings').insert([values]).select('global_patient_limit').single();
      if (error) throw error;

      if (updatedSettings) {
        setGlobalLimit(updatedSettings.global_patient_limit);
        setNewGlobalLimit(updatedSettings.global_patient_limit);
      }
      setIsGlobalLimitModalOpen(false);
      await resyncAvailability();
      Swal.fire({ icon: 'success', title: tr('Saved', 'تم الحفظ') });
    } catch (error) {
      console.error('Error updating global limit:', error);
      setError('Failed to update global limit');
    }
  }

  async function handleUpdateStudentLimit(e: React.FormEvent) {
    e.preventDefault();
    setError('');

    if (!selectedStudent) return;
    if (!Number.isFinite(newStudentLimit) || newStudentLimit < 1) {
      setError(tr('The limit must be at least 1', 'يجب أن يكون الحد 1 على الأقل'));
      return;
    }

    try {
      // Update the student's row if there is one, otherwise add it. This does not
      // depend on a unique key on student_id, which upsert would need.
      const { data: existing, error: findError } = await supabase
        .from('student_limits')
        .select('student_id')
        .eq('student_id', selectedStudent.id)
        .limit(1);
      if (findError) throw findError;

      const { error } = existing && existing.length
        ? await supabase.from('student_limits').update({ max_patients: newStudentLimit }).eq('student_id', selectedStudent.id)
        : await supabase.from('student_limits').insert({ student_id: selectedStudent.id, max_patients: newStudentLimit });
      if (error) throw error;

      setStudentLimits(prev => ({
        ...prev,
        [selectedStudent.id]: newStudentLimit
      }));
      setIsStudentLimitModalOpen(false);
      await syncStudentWorkload([selectedStudent.id]);
      setSelectedStudent(null);
    } catch (error) {
      console.error('Error updating student limit:', error);
      setError('Failed to update student limit');
    }
  }

  async function handleRemoveStudentLimit(studentId: string) {
    try {
      const { error } = await supabase
        .from('student_limits')
        .delete()
        .eq('student_id', studentId);

      if (error) throw error;

      setStudentLimits(prev => {
        const updated = { ...prev };
        delete updated[studentId];
        return updated;
      });
      await syncStudentWorkload([studentId]);
    } catch (error) {
      console.error('Error removing student limit:', error);
      setError('Failed to remove student limit');
    }
  }

  // Update the openStudentLimitModal function to handle class year
  function openStudentLimitModal(student: Student) {
    setSelectedStudent(student);
    setNewStudentLimit(studentLimits[student.id] || globalLimit);
    setIsStudentLimitModalOpen(true);
  }

  // Add these new functions for handling edit operations
  function handleEditItem(type: 'workingDays' | 'toothClass' | 'treatment' | 'classYear', item: any) {
    setEditingItem({ type, id: item.id, data: { ...item } });

    // Open the appropriate modal based on the type
    switch (type) {
      case 'workingDays':
        setNewWorkingDays({ ...item });
        setIsWorkingDaysModalOpen(true);
        break;
      case 'toothClass':
        setNewToothClass(item.name);
        setIsToothClassModalOpen(true);
        break;
      case 'treatment':
        setNewTreatment(item.name);
        setIsTreatmentModalOpen(true);
        break;
      case 'classYear':
        setNewClassYear({
          startYear: item.start_year || parseInt(item.year_range?.split('-')[0]) || new Date().getFullYear(),
          endYear: item.end_year || parseInt(item.year_range?.split('-')[1]) || new Date().getFullYear()
        });
        setIsClassYearModalOpen(true);
        break;
    }
  }

  // Update the add/update handlers to handle both create and update operations
  async function handleAddWorkingDays(e: React.FormEvent) {
    e.preventDefault();
    setError('');

    if (!newWorkingDays.name || newWorkingDays.days.length === 0) {
      setError('Please enter a name and select at least one day');
      return;
    }

    try {
      if (editingItem.type === 'workingDays' && editingItem.id) {
        const { error } = await supabase
          .from('working_days')
          .update(newWorkingDays)
          .eq('id', editingItem.id);
        if (error) throw error;
      } else {
        const { error } = await supabase
          .from('working_days')
          .insert([newWorkingDays]);
        if (error) throw error;
      }

      fetchSettings();
      setIsWorkingDaysModalOpen(false);
      setNewWorkingDays({ name: '', days: [] });
      setEditingItem({ type: null, data: null });
    } catch (error) {
      console.error('Error saving working days:', error);
      setError('Failed to save working days');
    }
  }

  async function handleAddToothClass(e: React.FormEvent) {
    e.preventDefault();
    setError('');

    if (!newToothClass.trim()) {
      setError('Please enter a tooth class name');
      return;
    }

    try {
      if (editingItem.type === 'toothClass' && editingItem.id) {
        const { error } = await supabase
          .from('tooth_classes')
          .update({ name: newToothClass })
          .eq('id', editingItem.id);
        if (error) throw error;
      } else {
        const { error } = await supabase
          .from('tooth_classes')
          .insert([{ name: newToothClass }]);
        if (error) throw error;
      }

      fetchSettings();
      setIsToothClassModalOpen(false);
      setNewToothClass('');
      setEditingItem({ type: null, data: null });
    } catch (error) {
      console.error('Error adding tooth class:', error);
      setError('Failed to add tooth class');
    }
  }

  async function handleAddTreatment(e: React.FormEvent) {
    e.preventDefault();
    setError('');

    if (!newTreatment.trim()) {
      setError('Please enter a treatment name');
      return;
    }

    try {
      if (editingItem.type === 'treatment' && editingItem.id) {
        const { error } = await supabase
          .from('treatments')
          .update({ name: newTreatment })
          .eq('id', editingItem.id);
        if (error) throw error;
      } else {
        const { error } = await supabase
          .from('treatments')
          .insert([{ name: newTreatment }]);
        if (error) throw error;
      }

      fetchSettings();
      setIsTreatmentModalOpen(false);
      setNewTreatment('');
      setEditingItem({ type: null, data: null });
    } catch (error) {
      console.error('Error adding treatment:', error);
      setError('Failed to add treatment');
    }
  }

  async function handleAddClassYear(e: React.FormEvent) {
    e.preventDefault();
    setError('');

    if (!newClassYear.startYear || !newClassYear.endYear) {
      setError('Please select both years');
      return;
    }

    const yearRange = `${newClassYear.startYear}-${newClassYear.endYear}`;

    try {
      if (editingItem.type === 'classYear' && editingItem.id) {
        const { error } = await supabase
          .from('class_years')
          .update({ year_range: yearRange })
          .eq('id', editingItem.id);
        if (error) throw error;
      } else {
        const { error } = await supabase
          .from('class_years')
          .insert([{ year_range: yearRange, organization_id: organizationId }]);
        if (error) throw error;
      }

      fetchSettings();
      setIsClassYearModalOpen(false);
      setNewClassYear({ startYear: '', endYear: '' });
      setEditingItem({ type: null, data: null });
    } catch (error) {
      console.error('Error adding class year:', error);
      setError('Failed to add class year');
    }
  }

  /** Ask first, then delete. Explains the failure when the item is still in use. */
  async function confirmDelete(table: string, id: string, name: string, onDone: () => void | Promise<void>) {
    const result = await Swal.fire({
      icon: 'warning',
      title: tr(`Delete "${name}"?`, `حذف "${name}"؟`),
      text: tr('This cannot be undone.', 'لا يمكن التراجع عن هذا الإجراء.'),
      showCancelButton: true,
      confirmButtonText: tr('Delete', 'حذف'),
      cancelButtonText: tr('Cancel', 'إلغاء'),
    });
    if (!result.isConfirmed) return;
    setError('');
    const { error } = await supabase.from(table).delete().eq('id', id);
    if (error) {
      console.error(`Error deleting from ${table}:`, error);
      const inUse = error.code === '23503';
      Swal.fire({
        icon: 'error',
        title: tr('Could not delete', 'تعذر الحذف'),
        text: inUse
          ? tr(`"${name}" is still used by patients, students or doctors. Change those records first.`, `"${name}" مستخدم في سجلات مرضى أو طلاب أو أطباء. عدّل هذه السجلات أولاً.`)
          : error.message,
      });
      return;
    }
    await onDone();
  }

  const findName = (list: { id: string; name?: string; year_range?: string }[], id: string) => {
    const item = list.find((x) => x.id === id);
    return item?.name || item?.year_range || '';
  };

  async function handleDeleteTreatment(id: string) {
    await confirmDelete('treatments', id, findName(treatments, id), fetchSettings);
  }

  async function handleDeleteToothClass(id: string) {
    await confirmDelete('tooth_classes', id, findName(toothClasses, id), fetchSettings);
  }

  async function handleDeleteWorkingDays(id: string) {
    await confirmDelete('working_days', id, findName(workingDays, id), fetchSettings);
  }

  async function handleDeleteClassYear(id: string) {
    await confirmDelete('class_years', id, findName(classYears as any, id), fetchSettings);
  }

  const handleResetAllCustomLimits = async () => {
    const confirm = await Swal.fire({
      icon: 'warning',
      title: tr('Reset all custom limits?', 'إعادة ضبط كل الحدود المخصصة؟'),
      text: tr('Every student will use the global limit again.', 'سيعود جميع الطلاب لاستخدام الحد العام.'),
      showCancelButton: true,
      confirmButtonText: tr('Reset', 'إعادة ضبط'),
      cancelButtonText: tr('Cancel', 'إلغاء'),
      confirmButtonColor: '#dc2626',
    });
    if (!confirm.isConfirmed) return;

    try {
      setError('');

      // Delete all student limits (this will make them use the global limit)
      const { error } = await supabase
        .from('student_limits')
        .delete()
        .not('student_id', 'is', null);

      if (error) throw error;

      await fetchLimits();
      await resyncAvailability();
      Swal.fire({ icon: 'success', title: tr('Custom limits reset', 'تمت إعادة ضبط الحدود') });
    } catch (error) {
      console.error('Error resetting student limits:', error);
      setError('Failed to reset student limits');
    }
  };

  const toggleSection = (section: keyof typeof expandedSections) => {
    setExpandedSections(prev => ({
      ...prev,
      [section]: !prev[section]
    }));
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title={t('settings')}
        description={tr('Patient limits and the lists used across the clinic', 'حدود المرضى والقوائم المستخدمة في النظام')}
      />

      {error && (
        <div className="flex items-start justify-between gap-3 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700 dark:border-red-900 dark:bg-red-950/40 dark:text-red-300" role="alert">
          <span>{error}</span>
          <button onClick={() => setError('')} className="shrink-0 opacity-70 hover:opacity-100" aria-label={t('Close')}><X className="h-4 w-4" /></button>
        </div>
      )}

      {/* Patient Limits Section */}
      <div className="card p-4 sm:p-6">
        <div className="mb-5 flex items-center gap-3">
          <div className="grid h-9 w-9 place-items-center rounded-lg bg-brand-50 text-brand-700 dark:bg-brand-950 dark:text-brand-300">
            <Users className="h-5 w-5" />
          </div>
          <div>
            <h2 className="text-lg font-semibold text-gray-900 dark:text-white">{tr('Patient limits', 'حدود المرضى')}</h2>
            <p className="text-sm text-gray-500 dark:text-gray-400">{tr('How many patients a student can treat at the same time', 'عدد المرضى الذين يمكن للطالب علاجهم في نفس الوقت')}</p>
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          {/* Global Limit Card */}
          <div className="rounded-xl border border-gray-200 p-4 dark:border-gray-700 sm:p-5">
            <div className="flex items-center justify-between mb-4">
              <div className="flex items-center gap-3">
                <Settings className="h-5 w-5 text-blue-600" />
                <h3 className="text-lg font-semibold text-gray-900 dark:text-white">Global Limit</h3>
              </div>
              <button
                onClick={() => {
                  setNewGlobalLimit(globalLimit);
                  setIsGlobalLimitModalOpen(true);
                }}
                className="btn btn-primary flex"
              >
                <Edit3 className="h-4 w-4" />
                Edit
              </button>
            </div>
            <div className="text-center">
              <div className="text-3xl font-bold text-blue-600 dark:text-blue-400 mb-2">
                {globalLimit}
              </div>
              <p className="text-sm text-gray-600 dark:text-gray-400">
                {tr('Patients in treatment per student (default)', 'مرضى قيد العلاج لكل طالب (افتراضي)')}
              </p>
            </div>
          </div>

          {/* Individual Limits Card */}
          <div className="rounded-xl border border-gray-200 p-4 dark:border-gray-700 sm:p-5">
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-lg font-semibold text-gray-900 dark:text-white">Individual Limits</h3>
              <span className="px-3 py-1 bg-green-100 text-green-800 dark:bg-green-900 dark:text-green-200 rounded-full text-sm font-medium">
                {Object.keys(studentLimits).length} Custom
              </span>
            </div>
            <div className="space-y-3 max-h-48 overflow-y-auto">
              {students.filter(student => studentLimits[student.id]).map(student => (
                <div key={student.id} className="flex items-center justify-between p-3 bg-gray-50 dark:bg-gray-700 rounded-lg">
                  <div>
                    <p className="font-medium text-gray-900 dark:text-white">{student.name}</p>
                    <p className="text-sm text-gray-600 dark:text-gray-400">Limit: {studentLimits[student.id]} patients</p>
                  </div>
                  <div className="flex gap-2">
                    <button
                      onClick={() => openStudentLimitModal(student)}
                      className="p-2 text-blue-600 hover:bg-blue-100 dark:hover:bg-blue-900 rounded-full transition-colors duration-200"
                    >
                      <Edit3 className="h-4 w-4" />
                    </button>
                    <button
                      onClick={() => handleRemoveStudentLimit(student.id)}
                      className="p-2 text-red-600 hover:bg-red-100 dark:hover:bg-red-900 rounded-full transition-colors duration-200"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                </div>
              ))}
              {Object.keys(studentLimits).length === 0 && (
                <p className="text-center text-gray-500 dark:text-gray-400 py-4">
                  No individual limits set
                </p>
              )}
            </div>
          </div>
        </div>

        {/* Students without custom limits */}
        <div className="mt-6">
          <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 mb-4">
            <h4 className="text-lg font-semibold text-gray-900 dark:text-white">Set Individual Limits</h4>
            <div className="relative w-full sm:w-64">
              <select
                className="input"
                value={selectedClassYear}
                onChange={(e) => setSelectedClassYear(e.target.value)}
              >
                <option value="">Select a class year</option>
                {classYears.map(year => (
                  <option key={year.id} value={year.id}>
                    {year.year_range || year.name}
                  </option>
                ))}
              </select>
            </div>
            <div className="relative w-full sm:w-64">
              <select
                className="input"
                value=""
                onChange={(e) => {
                  const student = students.find(s => s.id === e.target.value);
                  if (student) openStudentLimitModal(student);
                }}
              >
                <option value="">Select a student to set limit</option>
                {students
                  .filter(student => !studentLimits[student.id] && (selectedClassYear ? student.class_year_id === selectedClassYear : true))
                  .map(student => (
                    <option key={student.id} value={student.id}>
                      {student.name}
                    </option>
                  ))}
              </select>
            </div>
          </div>
          {students.filter(student => !studentLimits[student.id] && (selectedClassYear ? student.class_year_id === selectedClassYear : true)).length === 0 && (
            <p className="text-sm text-gray-500 dark:text-gray-400">
              All students have custom limits set.
            </p>
          )}
        </div>

        {Object.keys(studentLimits).length > 0 && (
          <div className="mt-4">
            <button
              onClick={handleResetAllCustomLimits}
              className="w-full sm:w-auto flex items-center justify-center px-4 py-2 text-sm text-red-600 hover:text-white border border-red-600 hover:bg-red-600 rounded-md transition-colors duration-200"
            >
              <RotateCcw className="h-4 w-4 me-2" />
              Reset All Custom Limits to Global
            </button>
          </div>
        )}
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-6">
        {/* Working Days Groups Card */}
        <div className="card border-gray-100 overflow-hidden dark:hover:border-gray-600">
          <div className="p-5">
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-lg font-semibold text-gray-900 dark:text-white">Working Days</h3>
              <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium bg-blue-100 text-blue-800 dark:bg-blue-900 dark:text-blue-200">
                {workingDays.length} Groups
              </span>
            </div>

            <div className="space-y-3 max-h-48 overflow-y-auto pe-2 -me-2">
              {(expandedSections.workingDays ? workingDays : workingDays.slice(0, 3)).map((group) => (
                <div key={group.id} className="flex items-center justify-between p-2 rounded-lg hover:bg-gray-50 dark:hover:bg-gray-700/50">
                  <div className="min-w-0">
                    <p className="text-sm font-medium text-gray-900 dark:text-white truncate">{group.name}</p>
                    <p className="text-xs text-gray-500 dark:text-gray-400 truncate">{group.days.join(', ')}</p>
                  </div>
                  <div className="flex gap-2">
                    <button
                      onClick={() => handleEditItem('workingDays', group)}
                      className="ms-2 p-1 text-gray-400 hover:text-blue-500 dark:text-gray-500 dark:hover:text-blue-400 rounded-full hover:bg-gray-100 dark:hover:bg-gray-700 transition-colors"
                    >
                      <Edit3 className="h-4 w-4" />
                    </button>
                    <button
                      onClick={(e) => {
                        e.stopPropagation();
                        handleDeleteWorkingDays(group.id);
                      }}
                      className="ms-2 p-1 text-gray-400 hover:text-red-500 dark:text-gray-500 dark:hover:text-red-400 rounded-full hover:bg-gray-100 dark:hover:bg-gray-700 transition-colors"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                </div>
              ))}
              {workingDays.length === 0 && (
                <p className="text-sm text-gray-500 dark:text-gray-400 py-2 text-center">No working day groups</p>
              )}
            </div>
          </div>

          <div className="bg-gray-50 dark:bg-gray-800/50 px-4 py-3 sm:px-6 flex justify-between border-t border-gray-100 dark:border-gray-700">
            <button
              onClick={() => toggleSection('workingDays')}
              className="text-xs font-medium text-indigo-600 hover:text-indigo-500 dark:text-indigo-400 dark:hover:text-indigo-300"
            >
              {expandedSections.workingDays ? 'Show Less' : `View All ${workingDays.length} Groups`}
            </button>
            <button
              onClick={() => setIsWorkingDaysModalOpen(true)}
              className="btn btn-secondary btn-sm inline-flex"
            >
              <Plus className="h-3.5 w-3.5 me-1.5" />
              Add
            </button>
          </div>
        </div>

        {/* Tooth Classes Card */}
        <div className="card border-gray-100 overflow-hidden dark:hover:border-gray-600">
          <div className="p-5">
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-lg font-semibold text-gray-900 dark:text-white">Tooth Classes</h3>
              <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium bg-green-100 text-green-800 dark:bg-green-900 dark:text-green-200">
                {toothClasses.length} Classes
              </span>
            </div>

            <div className="space-y-2 max-h-48 overflow-y-auto">
              {(expandedSections.toothClasses ? toothClasses : toothClasses.slice(0, 5)).map((item) => (
                <div key={item.id} className="flex items-center justify-between p-2 rounded-lg hover:bg-gray-50 dark:hover:bg-gray-700/50">
                  <span className="text-sm font-medium text-gray-900 dark:text-white">{item.name}</span>
                  <div className="flex gap-2">
                    <button
                      onClick={() => handleEditItem('toothClass', item)}
                      className="ms-2 p-1 text-gray-400 hover:text-blue-500 dark:text-gray-500 dark:hover:text-blue-400 rounded-full hover:bg-gray-100 dark:hover:bg-gray-700 transition-colors"
                    >
                      <Edit3 className="h-4 w-4" />
                    </button>
                    <button
                      onClick={(e) => {
                        e.stopPropagation();
                        handleDeleteToothClass(item.id);
                      }}
                      className="ms-2 p-1 text-gray-400 hover:text-red-500 dark:text-gray-500 dark:hover:text-red-400 rounded-full hover:bg-gray-100 dark:hover:bg-gray-700 transition-colors"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                </div>
              ))}
              {toothClasses.length === 0 && (
                <p className="text-sm text-gray-500 dark:text-gray-400 py-2 text-center">No tooth classes</p>
              )}
            </div>
          </div>

          <div className="bg-gray-50 dark:bg-gray-800/50 px-4 py-3 sm:px-6 flex justify-between border-t border-gray-100 dark:border-gray-700">
            <button
              onClick={() => toggleSection('toothClasses')}
              className="text-xs font-medium text-indigo-600 hover:text-indigo-500 dark:text-indigo-400 dark:hover:text-indigo-300"
            >
              {expandedSections.toothClasses ? 'Show Less' : `View All ${toothClasses.length} Classes`}
            </button>
            <button
              onClick={() => setIsToothClassModalOpen(true)}
              className="btn btn-secondary btn-sm inline-flex"
            >
              <Plus className="h-3.5 w-3.5 me-1.5" />
              Add
            </button>
          </div>
        </div>

        {/* Treatments Card */}
        <div className="card border-gray-100 overflow-hidden dark:hover:border-gray-600">
          <div className="p-5">
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-lg font-semibold text-gray-900 dark:text-white">Treatments</h3>
              <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium bg-purple-100 text-purple-800 dark:bg-purple-900 dark:text-purple-200">
                {treatments.length} Treatments
              </span>
            </div>

            <div className="space-y-2 max-h-48 overflow-y-auto">
              {(expandedSections.treatments ? treatments : treatments.slice(0, 5)).map((item) => (
                <div key={item.id} className="flex items-center justify-between p-2 rounded-lg hover:bg-gray-50 dark:hover:bg-gray-700/50">
                  <span className="text-sm font-medium text-gray-900 dark:text-white">{item.name}</span>
                  <div className="flex gap-2">
                    <button
                      onClick={() => handleEditItem('treatment', item)}
                      className="ms-2 p-1 text-gray-400 hover:text-blue-500 dark:text-gray-500 dark:hover:text-blue-400 rounded-full hover:bg-gray-100 dark:hover:bg-gray-700 transition-colors"
                    >
                      <Edit3 className="h-4 w-4" />
                    </button>
                    <button
                      onClick={(e) => {
                        e.stopPropagation();
                        handleDeleteTreatment(item.id);
                      }}
                      className="ms-2 p-1 text-gray-400 hover:text-red-500 dark:text-gray-500 dark:hover:text-red-400 rounded-full hover:bg-gray-100 dark:hover:bg-gray-700 transition-colors"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                </div>
              ))}
              {treatments.length === 0 && (
                <p className="text-sm text-gray-500 dark:text-gray-400 py-2 text-center">No treatments</p>
              )}
            </div>
          </div>

          <div className="bg-gray-50 dark:bg-gray-800/50 px-4 py-3 sm:px-6 flex justify-between border-t border-gray-100 dark:border-gray-700">
            <button
              onClick={() => toggleSection('treatments')}
              className="text-xs font-medium text-indigo-600 hover:text-indigo-500 dark:text-indigo-400 dark:hover:text-indigo-300"
            >
              {expandedSections.treatments ? 'Show Less' : `View All ${treatments.length} Treatments`}
            </button>
            <button
              onClick={() => setIsTreatmentModalOpen(true)}
              className="btn btn-secondary btn-sm inline-flex"
            >
              <Plus className="h-3.5 w-3.5 me-1.5" />
              Add
            </button>
          </div>
        </div>

        {/* Class Years Card */}
        <div className="card border-gray-100 overflow-hidden dark:hover:border-gray-600">
          <div className="p-5">
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-lg font-semibold text-gray-900 dark:text-white">Class Years</h3>
              <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium bg-yellow-100 text-yellow-800 dark:bg-yellow-900 dark:text-yellow-200">
                {classYears.length} Years
              </span>
            </div>

            <div className="space-y-2 max-h-48 overflow-y-auto">
              {(expandedSections.classYears ? classYears : classYears.slice(0, 5)).map((item) => (
                <div key={item.id} className="flex items-center justify-between p-2 rounded-lg hover:bg-gray-50 dark:hover:bg-gray-700/50">
                  <span className="text-sm font-medium text-gray-900 dark:text-white">{item.year_range || item.name}</span>
                  <div className="flex gap-2">
                    <button
                      onClick={() => handleEditItem('classYear', item)}
                      className="ms-2 p-1 text-gray-400 hover:text-blue-500 dark:text-gray-500 dark:hover:text-blue-400 rounded-full hover:bg-gray-100 dark:hover:bg-gray-700 transition-colors"
                    >
                      <Edit3 className="h-4 w-4" />
                    </button>
                    <button
                      onClick={(e) => {
                        e.stopPropagation();
                        handleDeleteClassYear(item.id);
                      }}
                      className="ms-2 p-1 text-gray-400 hover:text-red-500 dark:text-gray-500 dark:hover:text-red-400 rounded-full hover:bg-gray-100 dark:hover:bg-gray-700 transition-colors"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                </div>
              ))}
              {classYears.length === 0 && (
                <p className="text-sm text-gray-500 dark:text-gray-400 py-2 text-center">No class years</p>
              )}
            </div>
          </div>

          <div className="bg-gray-50 dark:bg-gray-800/50 px-4 py-3 sm:px-6 flex justify-between border-t border-gray-100 dark:border-gray-700">
            <button
              onClick={() => toggleSection('classYears')}
              className="text-xs font-medium text-indigo-600 hover:text-indigo-500 dark:text-indigo-400 dark:hover:text-indigo-300"
            >
              {expandedSections.classYears ? 'Show Less' : `View All ${classYears.length} Years`}
            </button>
            <button
              onClick={() => setIsClassYearModalOpen(true)}
              className="btn btn-secondary btn-sm inline-flex"
            >
              <Plus className="h-3.5 w-3.5 me-1.5" />
              Add
            </button>
          </div>
        </div>

        {/* Universities Card */}
        <div className="card border-gray-100 overflow-hidden dark:hover:border-gray-600">
          <div className="p-5">
            <div className="flex items-center justify-between mb-4">
              <div className="flex items-center gap-2">
                <Building className="h-5 w-5 text-emerald-600 dark:text-emerald-400" />
                <h3 className="text-lg font-semibold text-gray-900 dark:text-white">
                  {language === 'ar' ? 'الجامعات والجهات المانحة' : 'Universities'}
                </h3>
              </div>
              <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium bg-emerald-100 text-emerald-800 dark:bg-emerald-900 dark:text-emerald-200">
                {universities.length} {language === 'ar' ? 'جامعة' : 'Univs'}
              </span>
            </div>

            <div className="space-y-2 max-h-48 overflow-y-auto">
              {(expandedSections.universities ? universities : universities.slice(0, 5)).map((item) => (
                <div key={item.id} className="flex items-center justify-between p-2 rounded-lg hover:bg-gray-50 dark:hover:bg-gray-700/50">
                  <div>
                    <span className="text-sm font-medium text-gray-900 dark:text-white">{item.name}</span>
                    {item.country && (
                      <span className="text-xs text-gray-400 ms-2">({item.country})</span>
                    )}
                  </div>
                  <button
                    onClick={async (e) => {
                      e.stopPropagation();
                      await confirmDelete('universities', item.id, item.name, fetchSettings);
                    }}
                    className="ms-2 p-1 text-gray-400 hover:text-red-500 dark:text-gray-500 dark:hover:text-red-400 rounded-full hover:bg-gray-100 dark:hover:bg-gray-700 transition-colors"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              ))}
              {universities.length === 0 && (
                <p className="text-sm text-gray-500 dark:text-gray-400 py-2 text-center">No universities</p>
              )}
            </div>
          </div>

          <div className="bg-gray-50 dark:bg-gray-800/50 px-4 py-3 sm:px-6 flex justify-between border-t border-gray-100 dark:border-gray-700">
            <button
              onClick={() => toggleSection('universities')}
              className="text-xs font-medium text-indigo-600 hover:text-indigo-500 dark:text-indigo-400"
            >
              {expandedSections.universities ? 'Show Less' : `View All ${universities.length}`}
            </button>
            <button
              onClick={() => setIsUniversityModalOpen(true)}
              className="btn btn-secondary btn-sm inline-flex"
            >
              <Plus className="h-3.5 w-3.5 me-1.5" />
              Add
            </button>
          </div>
        </div>

        {/* Certificate Types Card */}
        <div className="card border-gray-100 overflow-hidden dark:hover:border-gray-600">
          <div className="p-5">
            <div className="flex items-center justify-between mb-4">
              <div className="flex items-center gap-2">
                <Award className="h-5 w-5 text-purple-600 dark:text-purple-400" />
                <h3 className="text-lg font-semibold text-gray-900 dark:text-white">
                  {language === 'ar' ? 'أنواع الشهادات العلمية' : 'Certificate Types'}
                </h3>
              </div>
              <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium bg-purple-100 text-purple-800 dark:bg-purple-900 dark:text-purple-200">
                {certificateTypes.length} {language === 'ar' ? 'نوع' : 'Types'}
              </span>
            </div>

            <div className="space-y-2 max-h-48 overflow-y-auto">
              {(expandedSections.certificateTypes ? certificateTypes : certificateTypes.slice(0, 5)).map((item) => (
                <div key={item.id} className="flex items-center justify-between p-2 rounded-lg hover:bg-gray-50 dark:hover:bg-gray-700/50">
                  <span className="text-sm font-medium text-gray-900 dark:text-white">{item.name}</span>
                  <button
                    onClick={async (e) => {
                      e.stopPropagation();
                      await confirmDelete('certificate_types', item.id, item.name, fetchSettings);
                    }}
                    className="ms-2 p-1 text-gray-400 hover:text-red-500 dark:text-gray-500 dark:hover:text-red-400 rounded-full hover:bg-gray-100 dark:hover:bg-gray-700 transition-colors"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              ))}
              {certificateTypes.length === 0 && (
                <p className="text-sm text-gray-500 dark:text-gray-400 py-2 text-center">No types</p>
              )}
            </div>
          </div>

          <div className="bg-gray-50 dark:bg-gray-800/50 px-4 py-3 sm:px-6 flex justify-between border-t border-gray-100 dark:border-gray-700">
            <button
              onClick={() => toggleSection('certificateTypes')}
              className="text-xs font-medium text-indigo-600 hover:text-indigo-500 dark:text-indigo-400"
            >
              {expandedSections.certificateTypes ? 'Show Less' : `View All ${certificateTypes.length}`}
            </button>
            <button
              onClick={() => setIsCertTypeModalOpen(true)}
              className="btn btn-secondary btn-sm inline-flex"
            >
              <Plus className="h-3.5 w-3.5 me-1.5" />
              Add
            </button>
          </div>
        </div>
      </div>


      {/* Global Limit Modal */}
      {isGlobalLimitModalOpen && (
        <div className="modal-overlay">
          <div className="bg-white dark:bg-gray-800 rounded-lg p-6 w-full max-w-md mx-4">
            <div className="flex justify-between items-center mb-6">
              <h2 className="text-xl font-semibold text-gray-900 dark:text-white">Update Global Patient Limit</h2>
              <button
                onClick={() => setIsGlobalLimitModalOpen(false)}
                className="text-gray-500 hover:text-gray-700 dark:text-gray-400 dark:hover:text-gray-200 p-2 rounded-full hover:bg-gray-100 dark:hover:bg-gray-700 transition-colors duration-200"
              >
                <X className="h-6 w-6" />
              </button>
            </div>

            <form onSubmit={handleUpdateGlobalLimit} className="space-y-6">
              <div>
                <label className="label">
                  Maximum Patients per Doctor
                </label>
                <input
                  type="number"
                  min="1"
                  value={newGlobalLimit}
                  onChange={(e) => setNewGlobalLimit(parseInt(e.target.value) || 1)}
                  className="input"
                  placeholder="Enter maximum patients"
                />
              </div>

              <div className="flex flex-col sm:flex-row justify-end gap-3 mt-8">
                <button
                  type="button"
                  onClick={() => setIsGlobalLimitModalOpen(false)}
                  className="btn btn-secondary w-full sm:w-auto"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="btn btn-primary w-full sm:w-auto"
                >
                  Update Limit
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Student Limit Modal */}
      {isStudentLimitModalOpen && selectedStudent && (
        <div className="modal-overlay">
          <div className="bg-white dark:bg-gray-800 rounded-lg p-6 w-full max-w-md mx-4">
            <div className="flex justify-between items-center mb-6">
              <h2 className="text-xl font-semibold text-gray-900 dark:text-white">
                Set Patient Limit for {selectedStudent.name}
              </h2>
              <button
                onClick={() => {
                  setIsStudentLimitModalOpen(false);
                  setSelectedStudent(null);
                }}
                className="text-gray-500 hover:text-gray-700 dark:text-gray-400 dark:hover:text-gray-200 p-2 rounded-full hover:bg-gray-100 dark:hover:bg-gray-700 transition-colors duration-200"
              >
                <X className="h-6 w-6" />
              </button>
            </div>

            <form onSubmit={handleUpdateStudentLimit} className="space-y-6">
              <div>
                <label className="label">
                  Maximum Patients
                </label>
                <div className="flex items-center gap-2">
                  <input
                    type="number"
                    min="1"
                    value={newStudentLimit}
                    onChange={(e) => setNewStudentLimit(parseInt(e.target.value) || 1)}
                    className="input"
                    placeholder="Enter maximum patients"
                  />
                </div>
                <p className="mt-2 text-sm text-gray-500 dark:text-gray-400">
                  Current global limit: {globalLimit} patients
                </p>
              </div>

              <div className="flex flex-col sm:flex-row justify-end gap-3 mt-8">
                <button
                  type="button"
                  onClick={() => {
                    setIsStudentLimitModalOpen(false);
                    setSelectedStudent(null);
                  }}
                  className="btn btn-secondary w-full sm:w-auto"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="btn btn-primary w-full sm:w-auto"
                >
                  Update Limit
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Working Days Modal */}
      {isWorkingDaysModalOpen && (
        <div className="modal-overlay">
          <div className="bg-white dark:bg-gray-800 rounded-lg p-6 w-full max-w-lg mx-4">
            <div className="flex justify-between items-center mb-6">
              <h2 className="text-xl font-semibold text-gray-900 dark:text-white">Add Working Days Group</h2>
              <button
                onClick={() => setIsWorkingDaysModalOpen(false)}
                className="text-gray-500 hover:text-gray-700 dark:text-gray-400 dark:hover:text-gray-200 p-2 rounded-full hover:bg-gray-100 dark:hover:bg-gray-700 transition-colors duration-200"
              >
                <X className="h-6 w-6" />
              </button>
            </div>

            <form onSubmit={handleAddWorkingDays} className="space-y-6">
              <div>
                <label className="label">
                  Group Name
                </label>
                <input
                  type="text"
                  value={newWorkingDays.name}
                  onChange={(e) => setNewWorkingDays({ ...newWorkingDays, name: e.target.value })}
                  className="input"
                  placeholder="Enter group name"
                />
              </div>

              <div>
                <label className="label">
                  Working Days
                </label>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                  {['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'].map((day) => (
                    <label key={day} className="flex items-center space-x-3 p-2 border rounded-md dark:border-gray-600 hover:bg-gray-50 dark:hover:bg-gray-700 transition-colors duration-200">
                      <input
                        type="checkbox"
                        checked={newWorkingDays.days.includes(day)}
                        onChange={(e) => {
                          const days = e.target.checked
                            ? [...newWorkingDays.days, day]
                            : newWorkingDays.days.filter(d => d !== day);
                          setNewWorkingDays({ ...newWorkingDays, days });
                        }}
                        className="rounded border-gray-300 text-indigo-600 focus:ring-2 focus:ring-indigo-500 h-4 w-4"
                      />
                      <span className="text-sm text-gray-700 dark:text-gray-300">{day}</span>
                    </label>
                  ))}
                </div>
              </div>

              <div className="flex flex-col sm:flex-row justify-end gap-3 mt-8">
                <button
                  type="button"
                  onClick={() => setIsWorkingDaysModalOpen(false)}
                  className="btn btn-secondary w-full sm:w-auto"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="btn btn-primary w-full sm:w-auto"
                >
                  Add Group
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Tooth Class Modal */}
      {isToothClassModalOpen && (
        <div className="modal-overlay">
          <div className="bg-white dark:bg-gray-800 rounded-lg p-6 w-full max-w-lg mx-4">
            <div className="flex justify-between items-center mb-6">
              <h2 className="text-xl font-semibold text-gray-900 dark:text-white">Add Tooth Class</h2>
              <button
                onClick={() => setIsToothClassModalOpen(false)}
                className="text-gray-500 hover:text-gray-700 dark:text-gray-400 dark:hover:text-gray-200 p-2 rounded-full hover:bg-gray-100 dark:hover:bg-gray-700 transition-colors duration-200"
              >
                <X className="h-6 w-6" />
              </button>
            </div>

            <form onSubmit={handleAddToothClass} className="space-y-6">
              <div>
                <label className="label">
                  Class Name
                </label>
                <input
                  type="text"
                  value={newToothClass}
                  onChange={(e) => setNewToothClass(e.target.value)}
                  className="input"
                  placeholder="Enter tooth class name"
                />
              </div>

              <div className="flex flex-col sm:flex-row justify-end gap-3 mt-8">
                <button
                  type="button"
                  onClick={() => setIsToothClassModalOpen(false)}
                  className="btn btn-secondary w-full sm:w-auto"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="btn btn-primary w-full sm:w-auto"
                >
                  Add Class
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Treatment Modal */}
      {isTreatmentModalOpen && (
        <div className="modal-overlay">
          <div className="bg-white dark:bg-gray-800 rounded-lg p-6 w-full max-w-lg mx-4">
            <div className="flex justify-between items-center mb-6">
              <h2 className="text-xl font-semibold text-gray-900 dark:text-white">Add Treatment</h2>
              <button
                onClick={() => setIsTreatmentModalOpen(false)}
                className="text-gray-500 hover:text-gray-700 dark:text-gray-400 dark:hover:text-gray-200 p-2 rounded-full hover:bg-gray-100 dark:hover:bg-gray-700 transition-colors duration-200"
              >
                <X className="h-6 w-6" />
              </button>
            </div>

            <form onSubmit={handleAddTreatment} className="space-y-6">
              <div>
                <label className="label">
                  Treatment Name
                </label>
                <input
                  type="text"
                  value={newTreatment}
                  onChange={(e) => setNewTreatment(e.target.value)}
                  className="input"
                  placeholder="Enter treatment name"
                />
              </div>

              <div className="flex flex-col sm:flex-row justify-end gap-3 mt-8">
                <button
                  type="button"
                  onClick={() => setIsTreatmentModalOpen(false)}
                  className="btn btn-secondary w-full sm:w-auto"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="btn btn-primary w-full sm:w-auto"
                >
                  Add Treatment
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Class Year Modal */}
      {isClassYearModalOpen && (
        <div className="modal-overlay">
          <div className="bg-white dark:bg-gray-800 rounded-lg p-6 w-full max-w-lg mx-4">
            <div className="flex justify-between items-center mb-6">
              <h2 className="text-xl font-semibold text-gray-900 dark:text-white">Add Class Year</h2>
              <button
                onClick={() => setIsClassYearModalOpen(false)}
                className="text-gray-500 hover:text-gray-700 dark:text-gray-400 dark:hover:text-gray-200 p-2 rounded-full hover:bg-gray-100 dark:hover:bg-gray-700 transition-colors duration-200"
              >
                <X className="h-6 w-6" />
              </button>
            </div>

            <form onSubmit={handleAddClassYear} className="space-y-6">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="label">
                    Start Year
                  </label>
                  <input
                    type="number"
                    min="2000"
                    max="2100"
                    value={newClassYear.startYear}
                    onChange={(e) => setNewClassYear({ ...newClassYear, startYear: e.target.value })}
                    className="input"
                    placeholder="2024"
                  />
                </div>
                <div>
                  <label className="label">
                    End Year
                  </label>
                  <input
                    type="number"
                    min="2000"
                    max="2100"
                    value={newClassYear.endYear}
                    onChange={(e) => setNewClassYear({ ...newClassYear, endYear: e.target.value })}
                    className="input"
                    placeholder="2025"
                  />
                </div>
              </div>

              <div className="flex flex-col sm:flex-row justify-end gap-3 mt-8">
                <button
                  type="button"
                  onClick={() => setIsClassYearModalOpen(false)}
                  className="btn btn-secondary w-full sm:w-auto"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="btn btn-primary w-full sm:w-auto"
                >
                  Add Class Year
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
      {/* University Modal */}
      {isUniversityModalOpen && (
        <div className="modal-overlay">
          <div className="bg-white dark:bg-gray-800 rounded-lg p-6 w-full max-w-lg mx-4">
            <div className="flex justify-between items-center mb-6">
              <h2 className="text-xl font-semibold text-gray-900 dark:text-white">
                {language === 'ar' ? 'إضافة جامعة / جهة مانحة' : 'Add University'}
              </h2>
              <button
                onClick={() => setIsUniversityModalOpen(false)}
                className="text-gray-500 hover:text-gray-700 dark:text-gray-400 p-2 rounded-full"
              >
                <X className="h-6 w-6" />
              </button>
            </div>

            <form
              onSubmit={async (e) => {
                e.preventDefault();
                if (!newUniversity.name.trim()) return;
                try {
                  const { error } = await supabase.from('universities').insert([{
                    name: newUniversity.name.trim(),
                    country: newUniversity.country.trim() || 'مصر'
                  }]);
                  if (error) throw error;
                  setNewUniversity({ name: '', country: 'مصر' });
                  setIsUniversityModalOpen(false);
                  fetchSettings();
                } catch (err: any) {
                  setError(err.message || 'Failed to add university');
                }
              }}
              className="space-y-4"
            >
              <div>
                <label className="label">
                  {language === 'ar' ? 'اسم الجامعة' : 'University Name'}
                </label>
                <input
                  type="text"
                  required
                  value={newUniversity.name}
                  onChange={(e) => setNewUniversity({ ...newUniversity, name: e.target.value })}
                  placeholder={language === 'ar' ? 'جامعة المنصورة' : 'Mansoura University'}
                  className="input"
                />
              </div>

              <div>
                <label className="label">
                  {language === 'ar' ? 'الدولة' : 'Country'}
                </label>
                <input
                  type="text"
                  value={newUniversity.country}
                  onChange={(e) => setNewUniversity({ ...newUniversity, country: e.target.value })}
                  placeholder={language === 'ar' ? 'مصر' : 'Egypt'}
                  className="input"
                />
              </div>

              <div className="flex justify-end gap-3 pt-4">
                <button
                  type="button"
                  onClick={() => setIsUniversityModalOpen(false)}
                  className="px-4 py-2 bg-gray-100 dark:bg-gray-700 rounded-lg text-sm"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="btn btn-success"
                >
                  Save
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Certificate Type Modal */}
      {isCertTypeModalOpen && (
        <div className="modal-overlay">
          <div className="bg-white dark:bg-gray-800 rounded-lg p-6 w-full max-w-md mx-4">
            <div className="flex justify-between items-center mb-6">
              <h2 className="text-xl font-semibold text-gray-900 dark:text-white">
                {language === 'ar' ? 'إضافة نوع شهادة' : 'Add Certificate Type'}
              </h2>
              <button
                onClick={() => setIsCertTypeModalOpen(false)}
                className="text-gray-500 hover:text-gray-700 dark:text-gray-400 p-2 rounded-full"
              >
                <X className="h-6 w-6" />
              </button>
            </div>

            <form
              onSubmit={async (e) => {
                e.preventDefault();
                if (!newCertType.trim()) return;
                try {
                  const { error } = await supabase.from('certificate_types').insert([{
                    name: newCertType.trim()
                  }]);
                  if (error) throw error;
                  setNewCertType('');
                  setIsCertTypeModalOpen(false);
                  fetchSettings();
                } catch (err: any) {
                  setError(err.message || 'Failed to add certificate type');
                }
              }}
              className="space-y-4"
            >
              <div>
                <label className="label">
                  {language === 'ar' ? 'نوع الشهادة' : 'Certificate Type Name'}
                </label>
                <input
                  type="text"
                  required
                  value={newCertType}
                  onChange={(e) => setNewCertType(e.target.value)}
                  placeholder={language === 'ar' ? 'دكتوراه فخرية / زمالة' : 'Fellowship'}
                  className="input"
                />
              </div>

              <div className="flex justify-end gap-3 pt-4">
                <button
                  type="button"
                  onClick={() => setIsCertTypeModalOpen(false)}
                  className="px-4 py-2 bg-gray-100 dark:bg-gray-700 rounded-lg text-sm"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="btn btn-primary"
                >
                  Save
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}

