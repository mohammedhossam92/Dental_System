import React, { useState, useEffect, useCallback, useMemo } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Plus, Upload, X, Edit, Trash2, Info, ChevronDown, ArrowUp, ArrowDown, Download, FileText, CalendarX, Calendar, Layers, FileCheck, Share2, ArrowUpDown, Columns3, FileSpreadsheet, GraduationCap, SlidersHorizontal, UserPlus } from 'lucide-react';
import { supabase } from '../lib/supabase';
import type { Student, WorkingDays, ClassYear, StudentWithDetails, Patient, Treatment, ToothClass, StudentRegistrationPeriod, StudentNote, StudentAbsence, StudentAbsenceExcuse } from '../types';
import * as XLSX from 'xlsx';
import { useAuth } from '../context/AuthContext';
import Swal from '../lib/swal';
import { DentalChartPicker } from '../components/DentalChartPicker';
import { useLanguage } from '../context/LanguageContext';
import { formatWhatsAppUrl, cleanPhoneNumber, isValid11DigitPhone } from '../utils/phoneUtils';
import { extractBirthDateFromNationalId, calculateAge } from '../utils/doctorUtils';
import { StudentShareLinkModal } from '../components/students/StudentShareLinkModal';
import { Avatar, Badge, CapacityPill, CountDot, EmptyState, Field, Menu, MenuDivider, MenuLabel, Modal, PageHeader, Pagination, RegistrationBadge, SearchInput, Segmented, TableSkeleton } from '../components/ui';
import { fetchAll } from '../lib/fetchAll';
import { daysUntil, excelCellToISODate, formatDay } from '../lib/dates';

type StudentForm = Omit<Student, 'id' | 'patients_in_progress' | 'patients_completed' | 'created_at' | 'is_available' | 'unregistered_at'> & { unregistered_at?: string | null };

const toDateInputValue = (date: string | null | undefined) => date ? date.split('T')[0] : '';

function WhatsAppIcon({ className = "h-5 w-5" }: { className?: string }) {
  return (
    <svg className={className} fill="currentColor" viewBox="0 0 24 24">
      <path d="M.057 24l1.687-6.163c-1.041-1.804-1.588-3.849-1.587-5.946.003-6.556 5.338-11.891 11.893-11.891 3.181.001 6.167 1.24 8.413 3.488 2.245 2.248 3.481 5.236 3.48 8.414-.003 6.557-5.338 11.892-11.893 11.892-1.99-.001-3.951-.5-5.688-1.448l-6.305 1.654zm6.597-3.807c1.676.995 3.276 1.591 5.392 1.592 5.448 0 9.886-4.434 9.889-9.885.002-5.462-4.415-9.89-9.881-9.892-5.452 0-9.887 4.434-9.889 9.884-.001 2.225.651 3.891 1.746 5.634l-.999 3.648 3.742-.981zm11.387-5.464c-.074-.124-.272-.198-.57-.347-.297-.149-1.758-.868-2.031-.967-.272-.099-.47-.149-.669.149-.198.297-.768.967-.941 1.165-.173.198-.347.223-.644.074-.297-.149-1.255-.462-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.297-.347.446-.521.151-.172.2-.296.3-.495.099-.198.05-.372-.025-.521-.075-.148-.669-1.611-.916-2.206-.242-.579-.487-.501-.669-.51l-.57-.01c-.198 0-.52.074-.792.372s-1.04 1.016-1.04 2.479 1.065 2.876 1.213 3.074c.149.198 2.095 3.2 5.076 4.487.709.306 1.263.489 1.694.626.712.226 1.36.194 1.872.118.571-.085 1.758-.719 2.006-1.413.248-.695.248-1.29.173-1.414z"/>
    </svg>
  );
}

export function StudentsPage() {
  const { t, tr, language } = useLanguage();
  const [searchParams, setSearchParams] = useSearchParams();
  const editStudentId = searchParams.get('edit');
  const { organizationId, user } = useAuth();
  const [students, setStudents] = useState<Student[]>([]);
  const [workingDays, setWorkingDays] = useState<WorkingDays[]>([]);
  const [classYears, setClassYears] = useState<ClassYear[]>([]);

  // State for student notes
  const [isNotesModalOpen, setIsNotesModalOpen] = useState(false);
  const [notesStudent, setNotesStudent] = useState<Student | null>(null);
  const [studentNotesList, setStudentNotesList] = useState<StudentNote[]>([]);
  const [notesLoading, setNotesLoading] = useState(false);
  const [notesError, setNotesError] = useState('');
  const [newNoteContent, setNewNoteContent] = useState('');
  const [editingNoteId, setEditingNoteId] = useState<string | null>(null);
  const [editingContent, setEditingContent] = useState('');
  const [studentsWithNotes, setStudentsWithNotes] = useState<Set<string>>(new Set());

  // Add new state for class year filter
  const [selectedClassYearFilter, setSelectedClassYearFilter] = useState<string>(() => {
    return localStorage.getItem('studentClassYearFilter') || 'all';
  });

  const openNotesModal = async (student: Student) => {
    setNotesStudent(student);
    setIsNotesModalOpen(true);
    setNotesLoading(true);
    setNotesError('');
    try {
      const { data, error } = await supabase
        .from('student_notes')
        .select('*')
        .eq('student_id', student.id)
        .order('created_at', { ascending: false });
      if (error) throw error;
      setStudentNotesList(data || []);
    } catch {
      setNotesError('Failed to load notes');
    } finally {
      setNotesLoading(false);
    }
  };

  const closeNotesModal = () => {
    setIsNotesModalOpen(false);
    setStudentNotesList([]);
    setNewNoteContent('');
    setNotesStudent(null);
    setNotesError('');
    setEditingNoteId(null);
    setEditingContent('');
  };

  const handleAddNote = async () => {
    if (!newNoteContent.trim() || !notesStudent) return;
    setNotesError('');
    try {
      const { data, error } = await supabase
        .from('student_notes')
        .insert({
          student_id: notesStudent.id,
          content: newNoteContent.trim(),
          created_by: user?.user_metadata?.name || user?.user_metadata?.username || user?.email || 'Unknown',
        })
        .select()
        .single();
      if (error) throw error;
      setStudentNotesList([data, ...studentNotesList]);
      setNewNoteContent('');
      setStudentsWithNotes(prev => new Set(prev).add(notesStudent.id));
    } catch {
      setNotesError('Failed to add note');
    }
  };

  const handleEditNote = (note: StudentNote) => {
    setEditingNoteId(note.id);
    setEditingContent(note.content);
  };

  const handleSaveEditNote = async (noteId: string) => {
    if (!editingContent.trim()) return;
    setNotesError('');
    try {
      const now = new Date().toISOString();
      const { error } = await supabase
        .from('student_notes')
        .update({ content: editingContent.trim(), edited_at: now })
        .eq('id', noteId);
      if (error) throw error;
      setStudentNotesList(studentNotesList.map(n => n.id === noteId ? { ...n, content: editingContent.trim(), edited_at: now } : n));
      setEditingNoteId(null);
      setEditingContent('');
    } catch {
      setNotesError('Failed to update note');
    }
  };

  const handleCancelEditNote = () => {
    setEditingNoteId(null);
    setEditingContent('');
  };

  const handleDeleteNote = async (noteId: string) => {
    setNotesError('');
    try {
      const { error } = await supabase
        .from('student_notes')
        .delete()
        .eq('id', noteId);
      if (error) throw error;
      const updatedNotes = studentNotesList.filter(n => n.id !== noteId);
      setStudentNotesList(updatedNotes);
      if (updatedNotes.length === 0 && notesStudent) {
        const newSet = new Set(studentsWithNotes);
        newSet.delete(notesStudent.id);
        setStudentsWithNotes(newSet);
      }
    } catch {
      setNotesError('Failed to delete note');
    }
  };

  // Student Absences & Excuses State
  const [activeAbsenceTab, setActiveAbsenceTab] = useState<'single' | 'bulk' | 'excuses'>('single');
  const [isAbsenceModalOpen, setIsAbsenceModalOpen] = useState(false);
  const [absenceStudent, setAbsenceStudent] = useState<Student | null>(null);
  const [studentAbsencesList, setStudentAbsencesList] = useState<StudentAbsence[]>([]);
  const [absenceLoading, setAbsenceLoading] = useState(false);
  const [absenceError, setAbsenceError] = useState<string | null>(null);
  const [newAbsenceDate, setNewAbsenceDate] = useState<string>('');
  const [newAbsenceWeight, setNewAbsenceWeight] = useState<number>(1.0);
  const [newAbsenceReason, setNewAbsenceReason] = useState<string>('');
  const [studentAbsenceStats, setStudentAbsenceStats] = useState<{ [studentId: string]: { count: number; totalWeight: number } }>({});

  // Bulk Absences State
  interface BulkAbsenceRow {
    month: string;
    daysCount: number;
    reason: string;
  }
  const [bulkRows, setBulkRows] = useState<BulkAbsenceRow[]>([
    { month: new Date().toISOString().slice(0, 7), daysCount: 1, reason: '' }
  ]);
  const [isSubmittingBulk, setIsSubmittingBulk] = useState(false);

  // Absence Excuses State
  const [studentExcusesList, setStudentExcusesList] = useState<StudentAbsenceExcuse[]>([]);
  const [excuseLoading, setExcuseLoading] = useState(false);
  const [newExcuseAbsenceDate, setNewExcuseAbsenceDate] = useState<string>('');
  const [newExcuseReportedDate, setNewExcuseReportedDate] = useState<string>('');
  const [newExcuseText, setNewExcuseText] = useState<string>('');
  const [newExcuseStatus, setNewExcuseStatus] = useState<'pending' | 'approved' | 'rejected'>('pending');

  const fetchStudentAbsences = useCallback(async (studentId: string) => {
    setAbsenceLoading(true);
    setAbsenceError(null);
    try {
      const { data, error } = await supabase
        .from('student_absences')
        .select('*')
        .eq('student_id', studentId)
        .order('date', { ascending: false });

      if (error) throw error;
      setStudentAbsencesList(data || []);
    } catch (err: any) {
      console.error('Error fetching student absences:', err);
      setAbsenceError(err.message || 'Failed to load absences');
    } finally {
      setAbsenceLoading(false);
    }
  }, []);

  const fetchStudentExcuses = useCallback(async (studentId: string) => {
    setExcuseLoading(true);
    try {
      const { data, error } = await supabase
        .from('student_absence_excuses')
        .select('*')
        .eq('student_id', studentId)
        .order('absence_date', { ascending: false });

      if (error) throw error;
      setStudentExcusesList(data || []);
    } catch (err: any) {
      console.error('Error fetching student excuses:', err);
    } finally {
      setExcuseLoading(false);
    }
  }, []);

  const openAbsenceModal = async (student: Student) => {
    setAbsenceStudent(student);
    const today = new Date().toISOString().split('T')[0];
    const currentMonth = today.slice(0, 7);
    setNewAbsenceDate(today);
    setNewAbsenceWeight(1.0);
    setNewAbsenceReason('');
    setBulkRows([{ month: currentMonth, daysCount: 1, reason: '' }]);
    setNewExcuseAbsenceDate(today);
    setNewExcuseReportedDate(today);
    setNewExcuseText('');
    setNewExcuseStatus('pending');
    setActiveAbsenceTab('single');
    setIsAbsenceModalOpen(true);

    await Promise.all([
      fetchStudentAbsences(student.id),
      fetchStudentExcuses(student.id)
    ]);
  };

  const closeAbsenceModal = () => {
    setIsAbsenceModalOpen(false);
    setAbsenceStudent(null);
    setStudentAbsencesList([]);
    setStudentExcusesList([]);
  };

  const handleAddBulkAbsences = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!absenceStudent) return;

    const validRows = bulkRows.filter(r => r.month && r.daysCount > 0);
    if (validRows.length === 0) {
      Swal.fire({ icon: 'error', title: 'Invalid Input', text: 'Please specify at least one valid month and days count' });
      return;
    }

    setIsSubmittingBulk(true);
    try {
      const recordsToInsert = validRows.map(r => ({
        student_id: absenceStudent.id,
        organization_id: organizationId || null,
        date: `${r.month}-01`,
        weight: Number(r.daysCount),
        reason: r.reason.trim() || null,
      }));

      const { error } = await supabase
        .from('student_absences')
        .insert(recordsToInsert);

      if (error) throw error;

      Swal.fire({
        icon: 'success',
        title: t('bulkAbsenceSuccess'),
        timer: 1500,
        showConfirmButton: false,
      });

      const currentMonth = new Date().toISOString().slice(0, 7);
      setBulkRows([{ month: currentMonth, daysCount: 1, reason: '' }]);
      await fetchStudentAbsences(absenceStudent.id);
      memoizedFetchData();
    } catch (err: any) {
      console.error('Error adding bulk absences:', err);
      Swal.fire({
        icon: 'error',
        title: t('bulkAbsenceError'),
        text: err.message || 'Failed to record bulk absences',
      });
    } finally {
      setIsSubmittingBulk(false);
    }
  };

  const handleAddExcuse = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!absenceStudent) return;
    if (!newExcuseAbsenceDate || !newExcuseReportedDate || !newExcuseText.trim()) {
      Swal.fire({ icon: 'error', title: 'Missing Information', text: 'Please fill in all required excuse fields' });
      return;
    }

    try {
      const { error } = await supabase
        .from('student_absence_excuses')
        .insert({
          student_id: absenceStudent.id,
          organization_id: organizationId || null,
          absence_date: newExcuseAbsenceDate,
          reported_date: newExcuseReportedDate,
          excuse: newExcuseText.trim(),
          status: newExcuseStatus,
        });

      if (error) throw error;

      Swal.fire({
        icon: 'success',
        title: t('excuseAddedSuccess'),
        timer: 1500,
        showConfirmButton: false,
      });

      setNewExcuseText('');
      await fetchStudentExcuses(absenceStudent.id);
    } catch (err: any) {
      console.error('Error recording excuse:', err);
      Swal.fire({
        icon: 'error',
        title: t('excuseAddedError'),
        text: err.message || 'Failed to record excuse',
      });
    }
  };

  const handleDeleteExcuse = async (excuseId: string) => {
    const confirm = await Swal.fire({
      title: t('areYouSure'),
      text: t('excuseDeleteConfirm'),
      icon: 'warning',
      showCancelButton: true,
      confirmButtonColor: '#d33',
      cancelButtonColor: '#3085d6',
      confirmButtonText: t('yesDelete'),
      cancelButtonText: t('cancel'),
    });

    if (confirm.isConfirmed) {
      try {
        const { error } = await supabase
          .from('student_absence_excuses')
          .delete()
          .eq('id', excuseId);

        if (error) throw error;

        Swal.fire({
          icon: 'success',
          title: t('excuseDeletedSuccess'),
          timer: 1500,
          showConfirmButton: false,
        });

        if (absenceStudent) {
          await fetchStudentExcuses(absenceStudent.id);
        }
      } catch (err: any) {
        console.error('Error deleting excuse:', err);
        Swal.fire({ icon: 'error', title: 'Error', text: err.message || 'Failed to delete excuse record' });
      }
    }
  };

  const handleUpdateExcuseStatus = async (excuseId: string, newStatus: 'pending' | 'approved' | 'rejected') => {
    try {
      const { error } = await supabase
        .from('student_absence_excuses')
        .update({ status: newStatus })
        .eq('id', excuseId);

      if (error) throw error;

      if (absenceStudent) {
        await fetchStudentExcuses(absenceStudent.id);
      }
    } catch (err: any) {
      console.error('Error updating excuse status:', err);
      Swal.fire({ icon: 'error', title: 'Error', text: err.message || 'Failed to update excuse status' });
    }
  };

  const handleAddAbsence = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!absenceStudent) return;
    if (!newAbsenceDate) {
      Swal.fire({ icon: 'error', title: 'Missing Date', text: 'Please select an absence date' });
      return;
    }

    try {
      const { error } = await supabase
        .from('student_absences')
        .insert({
          student_id: absenceStudent.id,
          organization_id: organizationId || null,
          date: newAbsenceDate,
          weight: newAbsenceWeight,
          reason: newAbsenceReason.trim() || null,
        });

      if (error) throw error;

      Swal.fire({
        icon: 'success',
        title: t('absenceAddedSuccess'),
        timer: 1500,
        showConfirmButton: false,
      });

      setNewAbsenceReason('');
      await fetchStudentAbsences(absenceStudent.id);
      memoizedFetchData();
    } catch (err: any) {
      console.error('Error adding absence:', err);
      Swal.fire({
        icon: 'error',
        title: t('absenceAddedError'),
        text: err.message || 'Failed to record absence',
      });
    }
  };

  const handleDeleteAbsence = async (absenceId: string) => {
    const confirm = await Swal.fire({
      title: t('areYouSure'),
      text: t('absenceDeleteConfirm'),
      icon: 'warning',
      showCancelButton: true,
      confirmButtonColor: '#d33',
      cancelButtonColor: '#3085d6',
      confirmButtonText: t('yesDelete'),
      cancelButtonText: t('cancel'),
    });

    if (confirm.isConfirmed) {
      try {
        const { error } = await supabase
          .from('student_absences')
          .delete()
          .eq('id', absenceId);

        if (error) throw error;

        Swal.fire({
          icon: 'success',
          title: t('absenceDeletedSuccess'),
          timer: 1500,
          showConfirmButton: false,
        });

        if (absenceStudent) {
          await fetchStudentAbsences(absenceStudent.id);
        }
        memoizedFetchData();
      } catch (err: any) {
        console.error('Error deleting absence:', err);
        Swal.fire({ icon: 'error', title: 'Error', text: err.message || 'Failed to delete absence record' });
      }
    }
  };

  // Group absences by month for the monthly summary report
  const monthlyAbsenceSummary = useMemo(() => {
    const map: { [monthKey: string]: { monthName: string; count: number; totalWeight: number } } = {};

    studentAbsencesList.forEach((record) => {
      if (!record.date) return;
      const parts = record.date.split('-');
      if (parts.length < 2) return;
      const year = parseInt(parts[0]);
      const monthIdx = parseInt(parts[1]) - 1;
      const monthKey = `${year}-${String(monthIdx + 1).padStart(2, '0')}`;

      const d = new Date(year, monthIdx, 1);
      const monthName = d.toLocaleDateString(language === 'ar' ? 'ar-EG' : 'en-US', {
        year: 'numeric',
        month: 'long',
      });

      if (!map[monthKey]) {
        map[monthKey] = { monthName, count: 0, totalWeight: 0 };
      }
      map[monthKey].count += 1;
      map[monthKey].totalWeight += Number(record.weight) || 0;
    });

    return Object.entries(map)
      .sort((a, b) => b[0].localeCompare(a[0]))
      .map(([key, val]) => ({ monthKey: key, ...val }));
  }, [studentAbsencesList, language]);

  const grandTotalAbsenceWeight = useMemo(() => {
    return studentAbsencesList.reduce((sum, r) => sum + (Number(r.weight) || 0), 0);
  }, [studentAbsencesList]);

  // Add the missing state variable for dropdown
  const [isClassYearDropdownOpen, setIsClassYearDropdownOpen] = useState(false);
  const [loading, setLoading] = useState(true);
  const [searchTerm, setSearchTerm] = useState('');
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [isEditMode, setIsEditMode] = useState(false);
  const [selectedStudent, setSelectedStudent] = useState<Student | null>(null);
  const [error, setError] = useState('');
  const [isFilterModalOpen, setIsFilterModalOpen] = useState(false);
  const [selectedColumns, setSelectedColumns] = useState<string[]>([
    'name', 'mobile', 'working_days', 'status', 'absences', 'registration'
  ]);
  const [isInfoModalOpen, setIsInfoModalOpen] = useState(false);

  // New state for sorting and filtering
  const [sortConfig, setSortConfig] = useState<{column: string | null, direction: 'asc' | 'desc' | null}>({
    column: null,
    direction: null
  });
  const [statusFilter, setStatusFilter] = useState<'all' | 'available' | 'busy'>('all');
  const [registrationFilter, setRegistrationFilter] = useState<'all' | 'registered' | 'unregistered' | 'pending' | 'recently_unregistered'>('registered');
  const [columnDropdownOpen, setColumnDropdownOpen] = useState<string | null>(null);
  const [universityFilter, setUniversityFilter] = useState<string>('all');
  const [universitySearchTerm, setUniversitySearchTerm] = useState<string>('');
  const [cityFilter, setCityFilter] = useState<string>('all');
  const [citySearchTerm, setCitySearchTerm] = useState<string>('');
  const [workingDaysFilter, setWorkingDaysFilter] = useState<string>('all');
  const [registrationEndDateFilter, setRegistrationEndDateFilter] = useState<string>('all');
  const [patientsInProgressFilter, setPatientsInProgressFilter] = useState<{
    operator: 'gt' | 'lt' | 'eq' | '';
    value?: number;
  }>({ operator: '', value: undefined });
  // University Type Filter state
  const [universityTypeFilter, setUniversityTypeFilter] = useState<string>('all');
  const uniqueRegistrationEndDates = React.useMemo(() => {
    const dates = students
      .map(s => s.registration_end_date)
      .filter((date): date is string => Boolean(date))
      .map(date => new Date(date).toISOString().split('T')[0]);
    return Array.from(new Set(dates)).sort();
  }, [students]);

  const [isShareModalOpen, setIsShareModalOpen] = useState(false);

  const [newStudent, setNewStudent] = useState<StudentForm>({
    name: '',
    mobile: '',
    city: '',
    university: '',
    university_type: 'حكومي',
    working_days_id: '',
    class_year_id: '',
    organization_id: '',
    registration_status: 'pending',
    registration_start_date: null,
    registration_end_date: null,
    birth_date: null,
    national_id: '',
  });
  const [selectedStudentPeriods, setSelectedStudentPeriods] = useState<StudentRegistrationPeriod[]>([]);
  const [periodForm, setPeriodForm] = useState<{ start_date: string; end_date: string }>({ start_date: '', end_date: '' });
  const [editingPeriodId, setEditingPeriodId] = useState<string | null>(null);

  const availableColumns = [
    { id: 'name', label: 'Name' },
    { id: 'mobile', label: 'Mobile' },
    { id: 'national_id', label: 'National ID' },
    { id: 'birth_date', label: 'Birth Date' },
    { id: 'city', label: 'City' },
    { id: 'university', label: 'University' },
    { id: 'university_type', label: 'University Type' }, // <-- Added
    { id: 'working_days', label: 'Working Days' },
    { id: 'status', label: 'Status' },
    { id: 'absences', label: 'Absences' },
    { id: 'registration', label: 'Registration' },
    { id: 'registration_end_date', label: 'Registration End Date' }, // <-- Added
  ];

  const memoizedFetchData = useCallback(async () => {
    try {
      if (!organizationId) {
        console.error('No organization ID found');
        setError('Organization not found');
        return;
      }

      // Fetch global limit, student-specific limits, notes, and absences
      const [studentsResult, workingDaysResult, classYearsResult, globalLimitResult, studentLimitsResult, notesResult, absencesResult] = await Promise.all([
        // Paged: a plain select stops at 1000 rows.
        fetchAll<StudentWithDetails>((from, to) => supabase
          .from('students')
          .select('*, working_days:working_days_id (name, days)')
          .eq('organization_id', organizationId)
          .order('created_at', { ascending: false })
          .order('id')
          .range(from, to)),
        supabase
          .from('working_days')
          .select('*')
          .eq('organization_id', organizationId)
          .order('name', { ascending: true }),
        supabase
          .from('class_years')
          .select('*')
          .eq('organization_id', organizationId)
          .order('year_range', { ascending: true }),
        supabase
          .from('organization_settings')
          .select('global_patient_limit')
          .limit(1)
          .maybeSingle(),
        supabase
          .from('student_limits')
          .select('student_id, max_patients'),
        fetchAll<{ student_id: string }>((from, to) => supabase
          .from('student_notes')
          .select('student_id')
          .range(from, to)),
        fetchAll<{ student_id: string; weight: number }>((from, to) => supabase
          .from('student_absences')
          .select('student_id, weight')
          .eq('organization_id', organizationId)
          .range(from, to))
      ]);

      if (studentsResult.error) throw studentsResult.error;
      if (workingDaysResult.error) throw workingDaysResult.error;
      if (classYearsResult.error) throw classYearsResult.error;

      // Get global limit (default to 2 if not found)
      const globalLimit = globalLimitResult.data?.global_patient_limit || 2;

      // Create a map of student-specific limits
      const studentLimitsMap: {[key: string]: number} = {};
      if (!studentLimitsResult.error && studentLimitsResult.data) {
        studentLimitsResult.data.forEach(limit => {
          studentLimitsMap[limit.student_id] = limit.max_patients;
        });
      }

      // Apply limits to students (individual limit or global limit)
      const studentsWithLimits = (studentsResult.data || []).map(student => ({
        ...student,
        effective_limit: studentLimitsMap[student.id] || globalLimit
      }));

      if (!notesResult.error && notesResult.data) {
        setStudentsWithNotes(new Set(notesResult.data.map(n => n.student_id)));
      }

      const absenceStatsMap: { [studentId: string]: { count: number; totalWeight: number } } = {};
      if (!absencesResult.error && absencesResult.data) {
        absencesResult.data.forEach((item: { student_id: string; weight: number }) => {
          if (!absenceStatsMap[item.student_id]) {
            absenceStatsMap[item.student_id] = { count: 0, totalWeight: 0 };
          }
          absenceStatsMap[item.student_id].count += 1;
          absenceStatsMap[item.student_id].totalWeight += Number(item.weight) || 0;
        });
      }
      setStudentAbsenceStats(absenceStatsMap);

      setStudents(studentsWithLimits);
      setWorkingDays(workingDaysResult.data || []);
      setClassYears(classYearsResult.data || []);
    } catch (error) {
      console.error('Error fetching data:', error);
      setError('Failed to load data');
    } finally {
      setLoading(false);
    }

  }, [organizationId]);

  const fetchStudentPeriods = useCallback(async (studentId: string) => {
    const { data, error } = await supabase
      .from('student_registration_periods')
      .select('*')
      .eq('student_id', studentId)
      .order('end_date', { ascending: false, nullsFirst: false })
      .order('created_at', { ascending: false });

    if (error) throw error;
    return data || [];
  }, []);

  const refreshSelectedStudentPeriods = useCallback(async (studentId: string) => {
    try {
      const periods = await fetchStudentPeriods(studentId);
      setSelectedStudentPeriods(periods);
      return periods;
    } catch (error) {
      console.error('Error fetching registration periods:', error);
      setSelectedStudentPeriods([]);
      return [];
    }
  }, [fetchStudentPeriods]);

  const archiveRegistrationPeriod = useCallback(async (
    student: Pick<Student, 'id' | 'organization_id' | 'registration_start_date' | 'registration_end_date'>,
    startDate?: string | null,
    endDate?: string | null
  ) => {
    const archivedStartDate = startDate ?? student.registration_start_date;
    const archivedEndDate = endDate ?? student.registration_end_date;

    if (!student.organization_id || (!archivedStartDate && !archivedEndDate)) return;

    const { error } = await supabase
      .from('student_registration_periods')
      .insert({
        student_id: student.id,
        organization_id: student.organization_id,
        start_date: archivedStartDate || null,
        end_date: archivedEndDate || null,
      });

    if (error) throw error;
  }, []);

  const memoizedCheckRegistrationStatus = useCallback(async () => {
    try {
      if (!organizationId) return;

      const today = new Date();
      const { data: expiredStudents, error } = await supabase
        .from('students')
        .select('id, organization_id, registration_start_date, registration_end_date')
        .eq('organization_id', organizationId)
        .eq('registration_status', 'registered')
        .lte('registration_end_date', today.toISOString());

      if (error) throw error;

      if (expiredStudents.length > 0) {
        await Promise.all(expiredStudents.map(student => archiveRegistrationPeriod(student)));

        const { error: updateError } = await supabase
          .from('students')
          .update({ 
            registration_status: 'unregistered', 
            registration_start_date: null, 
            registration_end_date: null,
            unregistered_at: new Date().toISOString()
          })
          .in('id', expiredStudents.map(s => s.id));

        if (updateError) throw updateError;

        memoizedFetchData();
      }
    } catch (error) {
      console.error('Error checking registration status:', error);
    }
  }, [organizationId, memoizedFetchData, archiveRegistrationPeriod]);

  useEffect(() => {
    const checkAndScheduleRegistration = () => {
      memoizedCheckRegistrationStatus();
      const now = new Date();
      const tomorrow = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1);
      const timeUntilMidnight = tomorrow.getTime() - now.getTime();

      setTimeout(() => {
        memoizedCheckRegistrationStatus();
        setInterval(memoizedCheckRegistrationStatus, 24 * 60 * 60 * 1000);
      }, timeUntilMidnight);
    };

    memoizedFetchData();
    checkAndScheduleRegistration();
  }, [memoizedFetchData, memoizedCheckRegistrationStatus]);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError('');

    // Validate name has at least 4 words
    const nameWords = newStudent.name.trim().split(/\s+/);
    if (nameWords.length < 4) {
      await Swal.fire({
        icon: 'error',
        title: language === 'ar' ? 'الاسم غير مكتمل' : 'Invalid Name',
        text: language === 'ar' ? 'يجب أن يتكون الاسم من 4 أسماء على الأقل' : 'Name must contain at least 4 words',
        confirmButtonColor: '#4f46e5',
      });
      return;
    }

    // Validate mobile number is exactly 11 digits (checker for phone number)
    const cleanMobile = cleanPhoneNumber(newStudent.mobile);
    if (!cleanMobile || !isValid11DigitPhone(cleanMobile)) {
      await Swal.fire({
        icon: 'error',
        title: language === 'ar' ? 'رقم الهاتف غير صحيح' : 'Invalid Mobile',
        text: language === 'ar'
          ? `يجب أن يتكون رقم الموبايل من 11 رقماً بالضبط (أدخلت ${cleanMobile.length} رقماً - مثال: 01012345678)`
          : `Mobile number must be exactly 11 digits (entered ${cleanMobile.length})`,
        confirmButtonColor: '#4f46e5',
      });
      return;
    }

    // Validate national ID if provided (optional - 14 digits)
    const cleanNatId = cleanPhoneNumber(newStudent.national_id);
    if (cleanNatId && (cleanNatId.length !== 14 || !/^\d{14}$/.test(cleanNatId))) {
      await Swal.fire({
        icon: 'error',
        title: language === 'ar' ? 'الرقم القومي غير صحيح' : 'Invalid National ID',
        text: language === 'ar'
          ? `الرقم القومي اختياري، ولكن عند إدخاله يجب أن يتكون من 14 رقماً بالضبط (أدخلت ${cleanNatId.length} رقماً)`
          : `National ID must be exactly 14 digits (entered ${cleanNatId.length})`,
        confirmButtonColor: '#4f46e5',
      });
      return;
    }

    // Check if mobile number is unique (for new students)
    if (!isEditMode) {
      const { data: existingMobile } = await supabase
        .from('students')
        .select('id')
        .eq('mobile', cleanMobile)
        .eq('organization_id', organizationId)
        .maybeSingle();

      if (existingMobile) {
        await Swal.fire({
          icon: 'error',
          title: language === 'ar' ? 'رقم الهاتف مسجل مسبقاً' : 'Duplicate Mobile',
          text: language === 'ar' ? 'رقم الموبايل مسجل بالفعل لطالب آخر' : 'This mobile number is already registered',
          confirmButtonColor: '#4f46e5',
        });
        return;
      }
    }

    // Validate required fields (working_days_id can be null and chosen later)
    const requiredFields = [
      { field: 'name', label: 'Name' },
      { field: 'mobile', label: 'Mobile' },
      { field: 'city', label: 'City' },
      { field: 'university', label: 'University' },
    ];

    for (const { field, label } of requiredFields) {
      // @ts-expect-error: Accessing object with string index
      if (!newStudent[field]) {
        await Swal.fire({
          icon: 'error',
          title: 'Missing Field',
          text: `${label} is required`,
          confirmButtonColor: '#4f46e5',
        });
        return;
      }
    }

    // Validate university type
    if (newStudent.university_type !== 'حكومي' && newStudent.university_type !== 'خاص' && newStudent.university_type !== 'اخري') {
      await Swal.fire({
        icon: 'error',
        title: 'Invalid University Type',
        text: 'Please select a valid university type',
        confirmButtonColor: '#4f46e5',
      });
      return;
    }

    // Continue with the rest of the function
    if (!organizationId) {
      await Swal.fire({
        icon: 'error',
        title: 'Error',
        text: 'Organization not found',
        confirmButtonColor: '#4f46e5',
      });
      return;
    }

    const unregisteredAt = newStudent.registration_status === 'unregistered'
      ? (isEditMode && selectedStudent?.registration_status === 'unregistered'
          ? selectedStudent.unregistered_at
          : new Date().toISOString())
      : null;

    const studentData: any = {
      ...newStudent,
      mobile: cleanMobile,
      working_days_id: newStudent.working_days_id || null, // Can be null and chosen later
      class_year_id: newStudent.class_year_id || null,
      birth_date: newStudent.birth_date ? newStudent.birth_date : null,
      national_id: cleanNatId || null,
      organization_id: organizationId,
      registration_start_date: newStudent.registration_status === 'registered' ? newStudent.registration_start_date || null : null,
      registration_end_date: newStudent.registration_status === 'registered' ? newStudent.registration_end_date : null,
      unregistered_at: unregisteredAt,
    };

    try {
      if (isEditMode && selectedStudent) {
        if (selectedStudent.registration_status !== 'unregistered' && newStudent.registration_status === 'unregistered') {
          await archiveRegistrationPeriod(
            selectedStudent,
            newStudent.registration_start_date || selectedStudent.registration_start_date,
            newStudent.registration_end_date || selectedStudent.registration_end_date
          );
        }

        let updateRes = await supabase
          .from('students')
          .update(studentData)
          .eq('id', selectedStudent.id)
          .eq('organization_id', organizationId);

        // Defensive fallback if birth_date or national_id column does not exist yet
        if (updateRes.error && (updateRes.error.code === '42703' || updateRes.error.message?.includes('national_id') || updateRes.error.message?.includes('birth_date'))) {
          const fallbackData = { ...studentData };
          delete fallbackData.birth_date;
          delete fallbackData.national_id;
          updateRes = await supabase
            .from('students')
            .update(fallbackData)
            .eq('id', selectedStudent.id)
            .eq('organization_id', organizationId);
        }

        if (updateRes.error) throw updateRes.error;

        await Swal.fire({
          title: 'Success!',
          text: 'Student updated successfully',
          icon: 'success',
          confirmButtonColor: '#4f46e5',
          timer: 2000
        });
      } else {
        let insertRes = await supabase
          .from('students')
          .insert([studentData]);

        // Defensive fallback if birth_date or national_id column does not exist yet
        if (insertRes.error && (insertRes.error.code === '42703' || insertRes.error.message?.includes('national_id') || insertRes.error.message?.includes('birth_date'))) {
          const fallbackData = { ...studentData };
          delete fallbackData.birth_date;
          delete fallbackData.national_id;
          insertRes = await supabase
            .from('students')
            .insert([fallbackData]);
        }

        if (insertRes.error) throw insertRes.error;

        await Swal.fire({
          title: 'Success!',
          text: 'Student added successfully',
          icon: 'success',
          confirmButtonColor: '#4f46e5',
          timer: 2000
        });
      }

      memoizedFetchData();
      setIsModalOpen(false);
      resetForm();
    } catch (error) {
      console.error('Error saving student:', error);
      await Swal.fire({
        title: 'Error!',
        text: 'Failed to save student',
        icon: 'error',
        confirmButtonColor: '#4f46e5',
      });
    }
  }

  function resetForm() {
    setNewStudent({
      name: '',
      mobile: '',
      city: '',
      university: '',
      university_type: 'حكومي',
      working_days_id: '',
      class_year_id: '',
      organization_id: organizationId || '',
      registration_status: 'pending',
      registration_start_date: null,
      registration_end_date: null,
      birth_date: null,
      national_id: '',
      // Remove is_available
    });
    setIsEditMode(false);
    setSelectedStudent(null);
    setError('');
  }

  // Add function to generate and download Excel template
  const downloadExcelTemplate = async () => {
    try {
      // Fetch working days and class years for dropdown options
      const [workingDaysResult, classYearsResult] = await Promise.all([
        supabase
          .from('working_days')
          .select('id, name')
          .eq('organization_id', organizationId)
          .order('name', { ascending: true }),
        supabase
          .from('class_years')
          .select('id, year_range')
          .eq('organization_id', organizationId)
          .order('year_range', { ascending: true })
      ]);

      if (workingDaysResult.error) throw workingDaysResult.error;
      if (classYearsResult.error) throw classYearsResult.error;

      const workingDaysList = workingDaysResult.data || [];
      const classYearsList = classYearsResult.data || [];

      if (workingDaysList.length === 0) {
        Swal.fire({
          title: 'Error!',
          text: 'No working days found. Please create working days first.',
          icon: 'error',
          confirmButtonColor: '#4f46e5'
        });
        return;
      }

      // Create worksheet with headers
      const headers = [
        "Name",
        "Mobile",
        "City",
        "University",
        "University Type",
        "Working Days",
        "Class Year",
        "Registration Status",
        "Registration Start Date",
        "Registration End Date"
      ];

      // Create example row to guide users
      const exampleRow = [
        "John Doe Smith",
        "01234567890",
        "Cairo",
        "Cairo University",
        "حكومي",
        workingDaysList[0]?.name || "",
        classYearsList[0]?.year_range || "",
        "registered",
        new Date().toISOString().split('T')[0],
        new Date().toISOString().split('T')[0]
      ];

      const wsData = [headers, exampleRow];

      // Create workbook and worksheet
      const wb = XLSX.utils.book_new();
      const ws = XLSX.utils.aoa_to_sheet(wsData);

      // Set column widths
      const columnWidths = [
        { wch: 30 }, // Name
        { wch: 15 }, // Mobile
        { wch: 15 }, // City
        { wch: 25 }, // University
        { wch: 15 }, // University Type
        { wch: 20 }, // Working Days
        { wch: 15 }, // Class Year
        { wch: 15 }  // Registration Status
      ];
      ws['!cols'] = columnWidths;

      // Note: XLSX.js doesn't directly support data validation in the browser
      // The template will be structured but won't have dropdown validation
      // The values will be documented in the example row

      // Add the worksheet to the workbook
      XLSX.utils.book_append_sheet(wb, ws, "Students Template");

      // Generate Excel file
      const excelBuffer = XLSX.write(wb, { bookType: 'xlsx', type: 'array' });

      // Create blob and download
      const blob = new Blob([excelBuffer], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = 'students_template.xlsx';
      link.click();

      // Clean up
      URL.revokeObjectURL(url);

    } catch (error) {
      console.error('Error creating Excel template:', error);
      Swal.fire({
        title: 'Error!',
        text: 'Failed to generate Excel template',
        icon: 'error',
        confirmButtonColor: '#4f46e5'
      });
    }
  };

  // Add state for import dropdown
  const [showImportDropdown, setShowImportDropdown] = useState(false);

  const exportStudentsToExcel = (data: Student[], filenameSuffix: string) => {
    if (!data.length) {
      Swal.fire({
        title: 'No Data',
        text: 'There are no students to export.',
        icon: 'info',
        confirmButtonColor: '#4f46e5'
      });
      return;
    }

    const workingDaysMap = new Map(workingDays.map(wd => [wd.id, wd.name]));
    const classYearsMap = new Map(classYears.map(cy => [cy.id, cy.year_range]));

    const headers = [
      'Name',
      'Mobile',
      'National ID',
      'Birth Date',
      'City',
      'University',
      'University Type',
      'Working Days',
      'Class Year',
      'Registration Status',
      'Registration Start Date',
      'Registration End Date',
      'Patients In Progress',
      'Patients Completed',
      'Created At'
    ];

    const rows = data.map(student => [
      student.name,
      student.mobile,
      student.national_id || '',
      student.birth_date || '',
      student.city || '',
      student.university || '',
      student.university_type || '',
      (student.working_days_id && workingDaysMap.get(student.working_days_id)) || (language === 'ar' ? 'غير محدد' : 'Unassigned'),
      (student.class_year_id && classYearsMap.get(student.class_year_id)) || '',
      student.registration_status,
      student.registration_start_date ? new Date(student.registration_start_date).toISOString().split('T')[0] : '',
      student.registration_end_date ? new Date(student.registration_end_date).toISOString().split('T')[0] : '',
      student.patients_in_progress ?? '',
      student.patients_completed ?? '',
      student.created_at ? new Date(student.created_at).toISOString() : ''
    ]);

    const ws = XLSX.utils.aoa_to_sheet([headers, ...rows]);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'Students');

    const excelBuffer = XLSX.write(wb, { bookType: 'xlsx', type: 'array' });
    const blob = new Blob([excelBuffer], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `students_export${filenameSuffix}.xlsx`;
    link.click();
    URL.revokeObjectURL(url);
  };

  const [showExportDropdown, setShowExportDropdown] = useState(false);

  const selectedClassYearStudents = useMemo(() => {
    if (selectedClassYearFilter === 'all') return students;
    return students.filter(student => student.class_year_id === selectedClassYearFilter);
  }, [students, selectedClassYearFilter]);

  // Modify the file upload handler to have an option for adding without replacing
  async function handleFileUpload(event: React.ChangeEvent<HTMLInputElement>, shouldReplace: boolean = true) {
    const input = event.target;
    const file = input.files?.[0];
    if (!file) return;
    const finish = () => { input.value = ''; };

    const ext = file.name.split('.').pop()?.toLowerCase();
    if (ext !== 'xlsx' && ext !== 'xls') {
      Swal.fire({ icon: 'error', title: t('Error'), text: tr('Please choose an Excel file (.xlsx or .xls).', 'يرجى اختيار ملف Excel بصيغة ‎.xlsx أو ‎.xls') });
      finish();
      return;
    }
    if (!organizationId) {
      Swal.fire({ icon: 'error', title: t('Error'), text: tr('Your account is not linked to a clinic.', 'حسابك غير مرتبط بعيادة.') });
      finish();
      return;
    }

    try {
      // 1. Read and check the file before touching the database.
      const buffer = await file.arrayBuffer();
      const workbook = XLSX.read(new Uint8Array(buffer), { type: 'array' });
      const worksheet = workbook.Sheets[workbook.SheetNames[0]];
      const rows = (worksheet ? XLSX.utils.sheet_to_json(worksheet, { defval: '' }) : []) as Record<string, unknown>[];

      if (rows.length === 0) {
        Swal.fire({ icon: 'error', title: t('Error'), text: tr('The file has no rows.', 'الملف لا يحتوي على أي صفوف.') });
        finish();
        return;
      }
      const requiredColumns = ['Name', 'Mobile', 'City', 'University'];
      const missingColumns = requiredColumns.filter((col) => !(col in rows[0]));
      if (missingColumns.length > 0) {
        Swal.fire({
          icon: 'error',
          title: t('Error'),
          text: tr(`The file is missing these columns: ${missingColumns.join(', ')}. Download the template to see the expected layout.`,
                   `الملف ينقصه الأعمدة: ${missingColumns.join('، ')}. حمّل النموذج لمعرفة الشكل المطلوب.`),
        });
        finish();
        return;
      }

      const [workingDaysResult, classYearsResult] = await Promise.all([
        supabase.from('working_days').select('id, name').eq('organization_id', organizationId),
        supabase.from('class_years').select('id, year_range').eq('organization_id', organizationId),
      ]);
      if (workingDaysResult.error) throw workingDaysResult.error;
      if (classYearsResult.error) throw classYearsResult.error;
      const workingDaysMap = new Map(workingDaysResult.data.map((wd) => [String(wd.name).trim(), wd.id]));
      const classYearsMap = new Map(classYearsResult.data.map((cy) => [String(cy.year_range).trim(), cy.id]));

      const text = (v: unknown) => (v === null || v === undefined ? '' : String(v).trim());
      const statuses = ['registered', 'unregistered', 'pending'] as const;
      const uniTypes = ['حكومي', 'خاص', 'اخري'] as const;

      const parsed = rows.map((row) => {
        const status = text(row['Registration Status']) as typeof statuses[number];
        const registration_status = statuses.includes(status) ? status : 'registered';
        const uniType = text(row['University Type']) as typeof uniTypes[number];
        const cleanNat = cleanPhoneNumber(text(row['National ID'] || row['الرقم القومي']));
        return {
          name: text(row['Name']),
          mobile: cleanPhoneNumber(text(row['Mobile'])),
          city: text(row['City']),
          university: text(row['University']),
          university_type: uniTypes.includes(uniType) ? uniType : 'حكومي',
          // An unknown or empty group stays empty; it can be set later.
          working_days_id: workingDaysMap.get(text(row['Working Days'])) || null,
          class_year_id: classYearsMap.get(text(row['Class Year'])) || null,
          organization_id: organizationId,
          registration_status,
          registration_start_date: excelCellToISODate(row['Registration Start Date']),
          registration_end_date: excelCellToISODate(row['Registration End Date']),
          unregistered_at: registration_status === 'unregistered' ? new Date().toISOString() : null,
          birth_date: excelCellToISODate(row['Birth Date'] || row['تاريخ الميلاد']),
          national_id: cleanNat || null,
        };
      });

      // 2. Keep rows that have the required fields, a valid mobile, and no repeated mobile.
      const seen = new Set<string>();
      const skipped: string[] = [];
      const valid = parsed.filter((s, i) => {
        const rowNo = i + 2; // header is row 1
        if (!s.name || !s.mobile || !s.city || !s.university) { skipped.push(tr(`Row ${rowNo}: missing a required field`, `الصف ${rowNo}: حقل مطلوب فارغ`)); return false; }
        if (s.mobile.length !== 11) { skipped.push(tr(`Row ${rowNo}: mobile must be 11 digits`, `الصف ${rowNo}: رقم الموبايل يجب أن يكون 11 رقماً`)); return false; }
        if (seen.has(s.mobile)) { skipped.push(tr(`Row ${rowNo}: mobile repeated in the file`, `الصف ${rowNo}: رقم الموبايل مكرر في الملف`)); return false; }
        seen.add(s.mobile);
        return true;
      });

      // When adding, skip students whose mobile is already registered.
      const existing = await fetchAll<{ id: string; mobile: string }>((from, to) =>
        supabase.from('students').select('id, mobile').eq('organization_id', organizationId).range(from, to));
      if (existing.error) throw existing.error;
      const existingIds = existing.data.map((s) => s.id);
      let toInsert = valid;
      if (!shouldReplace) {
        const known = new Set(existing.data.map((s) => s.mobile));
        toInsert = valid.filter((s) => {
          if (!known.has(s.mobile)) return true;
          skipped.push(tr(`${s.name}: mobile already registered`, `${s.name}: رقم الموبايل مسجل بالفعل`));
          return false;
        });
      }

      if (toInsert.length === 0) {
        Swal.fire({
          icon: 'warning',
          title: tr('Nothing to import', 'لا يوجد ما يمكن استيراده'),
          html: skippedListHtml(skipped),
        });
        finish();
        return;
      }

      // 3. Confirm, showing what will happen.
      const confirm = await Swal.fire({
        icon: shouldReplace ? 'warning' : 'question',
        title: shouldReplace
          ? tr(`Replace ${existingIds.length} students with ${toInsert.length}?`, `استبدال ${existingIds.length} طالب بـ ${toInsert.length}؟`)
          : tr(`Add ${toInsert.length} students?`, `إضافة ${toInsert.length} طالب؟`),
        html:
          (shouldReplace
            ? `<p>${tr('Current students are removed after the new list is saved. Students who still have patients are kept.', 'يتم حذف الطلاب الحاليين بعد حفظ القائمة الجديدة. الطلاب الذين لديهم مرضى يتم الإبقاء عليهم.')}</p>`
            : '') + skippedListHtml(skipped),
        showCancelButton: true,
        confirmButtonText: shouldReplace ? tr('Replace', 'استبدال') : tr('Import', 'استيراد'),
        cancelButtonText: t('Cancel'),
        ...(shouldReplace ? { confirmButtonColor: '#dc2626' } : {}),
      });
      if (!confirm.isConfirmed) { finish(); return; }

      Swal.fire({ title: tr('Importing…', 'جارٍ الاستيراد…'), allowOutsideClick: false, showConfirmButton: false, didOpen: () => Swal.showLoading() });

      // 4. Insert the new rows first (in chunks), so a failure never leaves the list empty.
      const insertedIds: string[] = [];
      const insertChunk = async (chunk: typeof toInsert) => {
        let res = await supabase.from('students').insert(chunk).select('id');
        if (res.error && (res.error.code === '42703' || /national_id|birth_date/.test(res.error.message || ''))) {
          const fallback = chunk.map(({ birth_date: _b, national_id: _n, ...rest }) => rest);
          res = await supabase.from('students').insert(fallback).select('id');
        }
        if (res.error) throw res.error;
        insertedIds.push(...(res.data || []).map((r: { id: string }) => r.id));
      };
      try {
        for (let i = 0; i < toInsert.length; i += 500) await insertChunk(toInsert.slice(i, i + 500));
      } catch (insertError) {
        // Undo the part that did go in, so the clinic is left as it was.
        if (insertedIds.length) await supabase.from('students').delete().in('id', insertedIds);
        throw insertError;
      }

      // 5. Only now remove the old students (by id, so the new ones are untouched).
      // Students who still have patients are kept: deleting them would fail, or
      // (with a cascading key) take their patient records with them.
      let notRemoved = 0;
      let keptWithPatients = 0;
      if (shouldReplace && existingIds.length) {
        const withPatients = await fetchAll<{ student_id: string }>((from, to) =>
          supabase.from('patients').select('student_id').eq('organization_id', organizationId).not('student_id', 'is', null).range(from, to));
        if (withPatients.error) throw withPatients.error;
        const busy = new Set(withPatients.data.map((p) => p.student_id));
        const removable = existingIds.filter((id) => !busy.has(id));
        keptWithPatients = existingIds.length - removable.length;
        for (let i = 0; i < removable.length; i += 200) {
          const ids = removable.slice(i, i + 200);
          const { error: deleteError } = await supabase.from('students').delete().in('id', ids);
          if (deleteError) {
            console.error('Error removing old students:', deleteError);
            notRemoved += ids.length;
          }
        }
      }

      await memoizedFetchData();
      finish();
      Swal.fire({
        icon: notRemoved || keptWithPatients ? 'warning' : 'success',
        title: shouldReplace ? tr('Students replaced', 'تم استبدال الطلاب') : tr('Students imported', 'تم استيراد الطلاب'),
        html:
          `<p>${tr(`${insertedIds.length} students saved.`, `تم حفظ ${insertedIds.length} طالب.`)}</p>` +
          (keptWithPatients
            ? `<p>${tr(`${keptWithPatients} old students were kept because they have patients. Remove or reassign their patients first if they should go.`, `تم الإبقاء على ${keptWithPatients} من الطلاب القدامى لأن لديهم مرضى. انقل مرضاهم أو احذفهم أولاً إذا أردت إزالتهم.`)}</p>`
            : '') +
          (notRemoved
            ? `<p>${tr(`${notRemoved} old students could not be removed.`, `تعذر حذف ${notRemoved} من الطلاب القدامى.`)}</p>`
            : '') +
          skippedListHtml(skipped),
      });
    } catch (error) {
      console.error('Error importing students:', error);
      finish();
      Swal.fire({
        icon: 'error',
        title: tr('Import failed', 'فشل الاستيراد'),
        text: tr('Nothing was changed. ', 'لم يتم تغيير أي شيء. ') + ((error as { message?: string })?.message || ''),
      });
    }
  }

  /** A short, escaped list of skipped rows for the import dialogs. */
  function skippedListHtml(skipped: string[]) {
    if (!skipped.length) return '';
    const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]!));
    const shown = skipped.slice(0, 8).map((s) => `<li>${esc(s)}</li>`).join('');
    const more = skipped.length > 8 ? `<li>${tr(`…and ${skipped.length - 8} more`, `…و${skipped.length - 8} أخرى`)}</li>` : '';
    return `<p style="margin-top:.75rem;font-weight:600">${tr(`${skipped.length} rows skipped:`, `تم تخطي ${skipped.length} صف:`)}</p><ul style="text-align:start;font-size:.85rem;margin-top:.25rem;list-style:disc;padding-inline-start:1.25rem">${shown}${more}</ul>`;
  }

  function handleSearch(e: React.ChangeEvent<HTMLInputElement>) {
    setSearchTerm(e.target.value);
  }

  // Add effect to persist filter selection
  useEffect(() => {
    localStorage.setItem('studentClassYearFilter', selectedClassYearFilter);
  }, [selectedClassYearFilter]);

  // Function to handle sorting
  const handleSort = (column: string) => {
    let direction: 'asc' | 'desc' | null = 'asc';

    if (sortConfig.column === column) {
      if (sortConfig.direction === 'asc') {
        direction = 'desc';
      } else if (sortConfig.direction === 'desc') {
        direction = null;
      }
    }

    setSortConfig({ column, direction });
  };

  // Function to toggle column dropdown
  const toggleColumnDropdown = (column: string | null) => {
    if (columnDropdownOpen === column) {
      setColumnDropdownOpen(null);
    } else {
      setColumnDropdownOpen(column);
    }
  };

  // Get unique universities, cities and working days for filters
  const uniqueUniversities = useMemo(() => {
    const universities = students.map(student => student.university);
    return [...new Set(universities)].filter(Boolean).sort();
  }, [students]);

  const uniqueCities = useMemo(() => {
    const cities = students.map(student => student.city);
    return [...new Set(cities)].filter(Boolean).sort();
  }, [students]);

  // Filtered universities based on search term
  const filteredUniversities = useMemo(() => {
    if (!universitySearchTerm) return uniqueUniversities;
    return uniqueUniversities.filter(university =>
      university.toLowerCase().includes(universitySearchTerm.toLowerCase())
    );
  }, [uniqueUniversities, universitySearchTerm]);

  // Filtered cities based on search term
  const filteredCities = useMemo(() => {
    if (!citySearchTerm) return uniqueCities;
    return uniqueCities.filter(city =>
      city.toLowerCase().includes(citySearchTerm.toLowerCase())
    );
  }, [uniqueCities, citySearchTerm]);

  // Add state for city and university autocomplete
  const [showCityDropdown, setShowCityDropdown] = useState(false);
  const [showUniversityDropdown, setShowUniversityDropdown] = useState(false);

  // Filtered cities based on input
  const filteredCitiesForInput = useMemo(() => {
    if (!newStudent.city) return uniqueCities;
    return uniqueCities.filter(city =>
      city.toLowerCase().includes(newStudent.city.toLowerCase())
    );
  }, [uniqueCities, newStudent.city]);

  // Filtered universities based on input
  const filteredUniversitiesForInput = useMemo(() => {
    if (!newStudent.university) return uniqueUniversities;
    return uniqueUniversities.filter(university =>
      university.toLowerCase().includes(newStudent.university.toLowerCase())
    );
  }, [uniqueUniversities, newStudent.university]);

  // Filter students based on search term and filters
  const filteredStudents = useMemo(() => {
    return students.filter(student => {
      // Search term filter
      const matchesSearch = searchTerm === '' ||
        student.name.toLowerCase().includes(searchTerm.toLowerCase()) ||
        student.mobile.includes(searchTerm) ||
        student.city?.toLowerCase().includes(searchTerm.toLowerCase()) ||
        student.university?.toLowerCase().includes(searchTerm.toLowerCase());

      // Remove Status filter
      // const matchesStatus = statusFilter === 'all' ||
      //   (statusFilter === 'available' && student.is_available) ||
      //   (statusFilter === 'busy' && !student.is_available);
      const matchesStatus = true; // Status filter removed

      // Registration status filter
      const matchesRegistration = registrationFilter === 'all' ||
        (registrationFilter === 'recently_unregistered'
          ? (student.registration_status === 'unregistered' &&
             student.unregistered_at &&
             (new Date().getTime() - new Date(student.unregistered_at).getTime()) <= 30 * 24 * 60 * 60 * 1000)
          : student.registration_status === registrationFilter);

      // Working days filter
      const matchesWorkingDays = workingDaysFilter === 'all' ||
        student.working_days_id === workingDaysFilter;

      // Class year filter
      const matchesClassYear = selectedClassYearFilter === 'all' ||
        student.class_year_id === selectedClassYearFilter;

      // University type filter
      const matchesUniversityType = universityTypeFilter === 'all' ||
        student.university_type === universityTypeFilter;

      // University filter
      const matchesUniversity = universityFilter === 'all' ||
        (student.university && student.university === universityFilter);

      // City filter
      const matchesCity = cityFilter === 'all' ||
        (student.city && student.city.toLowerCase().includes(cityFilter.toLowerCase()));

      // Patients in progress filter
      const matchesPatientsInProgress = !patientsInProgressFilter.operator ||
        patientsInProgressFilter.value === undefined || // Check for undefined instead of !value for 0
        (
          (patientsInProgressFilter.operator === 'gt' && (student.patients_in_progress || 0) > patientsInProgressFilter.value) ||
          (patientsInProgressFilter.operator === 'lt' && (student.patients_in_progress || 0) < patientsInProgressFilter.value) ||
          (patientsInProgressFilter.operator === 'eq' && (student.patients_in_progress || 0) === patientsInProgressFilter.value)
        );

      // Registration end date filter
      const matchesRegistrationEndDate = () => {
        if (registrationEndDateFilter === 'all') return true;

        if (!student.registration_end_date) return false;

        const today = new Date();
        today.setHours(0, 0, 0, 0);
        const endDate = new Date(student.registration_end_date);
        endDate.setHours(0, 0, 0, 0);

        const timeDiff = endDate.getTime() - today.getTime();
        const daysDiff = Math.ceil(timeDiff / (1000 * 60 * 60 * 24));

        switch (registrationEndDateFilter) {
          case 'expired':
            return daysDiff < 0;
          case 'this_week':
            return daysDiff >= 0 && daysDiff <= 7;
          case 'this_month': {
            // Simplified logic: check if the end date is in the current calendar month
            return endDate.getMonth() === today.getMonth() && endDate.getFullYear() === today.getFullYear();
          }
          case 'next_month': {
            // Simplified logic: check if the end date is in the next calendar month
            const nextMonth = new Date(today.getFullYear(), today.getMonth() + 1, 1);
            return endDate.getMonth() === nextMonth.getMonth() && endDate.getFullYear() === nextMonth.getFullYear();
          }
          case 'future':
            return daysDiff > 0;
          default:
            // If the filter value is a specific date string
            return student.registration_end_date.startsWith(registrationEndDateFilter);
        }
      };

      return (
        matchesSearch &&
        matchesStatus &&
        matchesRegistration &&
        matchesWorkingDays &&
        matchesClassYear &&
        matchesUniversityType &&
        matchesUniversity &&
        matchesCity &&
        matchesPatientsInProgress &&
        matchesRegistrationEndDate()
      );
    });
  }, [
    students,
    searchTerm,
    // Remove statusFilter
    registrationFilter,
    workingDaysFilter,
    selectedClassYearFilter,
    universityTypeFilter,
    universityFilter,
    cityFilter,
    patientsInProgressFilter,
    registrationEndDateFilter
  ]);

  async function openInfoModal(student: Student) {
    setSelectedStudent(student);
    await refreshSelectedStudentPeriods(student.id);
    setPeriodForm({ start_date: '', end_date: '' });
    setEditingPeriodId(null);
    setIsInfoModalOpen(true);
  }

  const handleInfoStatusChange = async (newStatus: Student['registration_status']) => {
    if (!selectedStudent || !organizationId || newStatus === selectedStudent.registration_status) return;

    try {
      if (selectedStudent.registration_status !== 'unregistered' && newStatus === 'unregistered') {
        await archiveRegistrationPeriod(
          selectedStudent,
          selectedStudent.registration_start_date,
          selectedStudent.registration_end_date
        );
      }

      const updates = {
        registration_status: newStatus,
        registration_start_date: newStatus === 'registered' ? selectedStudent.registration_start_date : null,
        registration_end_date: newStatus === 'registered' ? selectedStudent.registration_end_date : null,
        unregistered_at: newStatus === 'unregistered'
          ? (selectedStudent.unregistered_at || new Date().toISOString())
          : null,
      };
      const { error } = await supabase
        .from('students')
        .update(updates)
        .eq('id', selectedStudent.id)
        .eq('organization_id', organizationId);

      if (error) throw error;

      const updatedStudent = { ...selectedStudent, ...updates };
      setSelectedStudent(updatedStudent);
      setStudents(prevStudents => prevStudents.map(student =>
        student.id === updatedStudent.id ? { ...student, ...updates } : student
      ));
      await refreshSelectedStudentPeriods(selectedStudent.id);
    } catch (error) {
      console.error('Error updating student registration status:', error);
      await Swal.fire({
        title: 'Error!',
        text: 'Failed to update student status',
        icon: 'error',
        confirmButtonColor: '#4f46e5',
      });
    }
  };

  // Add state for Add Patient modal and form
  const [isAddPatientModalOpen, setIsAddPatientModalOpen] = useState(false);
  const [addPatientStudent, setAddPatientStudent] = useState<Student | null>(null);
  const [addPatientForm, setAddPatientForm] = useState<Omit<Patient, 'id' | 'created_at' | 'start_date' | 'end_date' | 'student'> & { age?: number }>({
    ticket_number: '',
    name: '',
    mobile: null,
    class_year_id: '',
    working_days_id: '',
    student_id: '',
    status: 'pending',
    age: undefined,
    treatment_id: '',
    tooth_number: '',
    tooth_class_id: '',
    payment: 'unknown' as const,
  });
  const [addPatientTreatments, setAddPatientTreatments] = useState<{
    treatment_id: string;
    tooth_number: string;
    tooth_class_id: string;
  }[]>([{ treatment_id: '', tooth_number: '', tooth_class_id: '' }]);
  const [addPatientError, setAddPatientError] = useState('');
  const [treatments, setTreatments] = useState<Treatment[]>([]);
  const [toothClasses, setToothClasses] = useState<ToothClass[]>([]);
  // Add state for tooth chart picker in Add Patient modal
  const [addPatientToothChartModal, setAddPatientToothChartModal] = useState<{ open: boolean; idx: number | null }>({ open: false, idx: null });

  // Fetch treatments and tooth classes for the modal
  useEffect(() => {
    if (isAddPatientModalOpen) {
      (async () => {
        const [treatmentsResult, toothClassesResult] = await Promise.all([
          supabase.from('treatments').select('*'),
          supabase.from('tooth_classes').select('*'),
        ]);
        if (!treatmentsResult.error) setTreatments(treatmentsResult.data || []);
        if (!toothClassesResult.error) setToothClasses(toothClassesResult.data || []);
      })();
    }
  }, [isAddPatientModalOpen]);

  async function openAddPatientModal(student: Student) {
    setAddPatientStudent(student);
    setAddPatientForm({
      ticket_number: '',
      name: '',
      mobile: '',
      class_year_id: student.class_year_id || '',
      working_days_id: student.working_days_id || '',
      student_id: student.id,
      status: 'in_progress', // Changed from 'pending' to 'in_progress'
      age: undefined,
      treatment_id: '',
      tooth_number: '',
      tooth_class_id: '',
      payment: 'unknown' as const,
    });
    setAddPatientTreatments([{ treatment_id: '', tooth_number: '', tooth_class_id: '' }]);
    setAddPatientError('');
    setIsAddPatientModalOpen(true);
  }

  async function handleAddPatientFromStudent(e: React.FormEvent) {
    e.preventDefault();
    setAddPatientError('');

    // Validate required fields
    if (!addPatientForm.ticket_number) {
      await Swal.fire({
        icon: 'error',
        title: 'Missing Field',
        text: 'Ticket number is required',
        confirmButtonColor: '#4f46e5',
      });
      return;
    }

    if (!addPatientForm.name) {
      await Swal.fire({
        icon: 'error',
        title: 'Missing Field',
        text: 'Patient name is required',
        confirmButtonColor: '#4f46e5',
      });
      return;
    }

    if (!addPatientForm.class_year_id) {
      await Swal.fire({
        icon: 'error',
        title: 'Missing Field',
        text: 'Class year is required',
        confirmButtonColor: '#4f46e5',
      });
      return;
    }

    if (!addPatientForm.student_id) {
      await Swal.fire({
        icon: 'error',
        title: 'Missing Field',
        text: 'Student assignment is required',
        confirmButtonColor: '#4f46e5',
      });
      return;
    }

    if (!addPatientForm.payment) {
      await Swal.fire({
        icon: 'error',
        title: 'Missing Field',
        text: 'Payment type is required',
        confirmButtonColor: '#4f46e5',
      });
      return;
    }

    // Validate tooth treatments
    for (let i = 0; i < addPatientTreatments.length; i++) {
      const tt = addPatientTreatments[i];
      if (!tt.treatment_id) {
        await Swal.fire({
          icon: 'error',
          title: 'Missing Field',
          text: `Treatment is required for tooth #${i + 1}`,
          confirmButtonColor: '#4f46e5',
        });
        return;
      }
      if (!tt.tooth_class_id) {
        await Swal.fire({
          icon: 'error',
          title: 'Missing Field',
          text: `Tooth class is required for tooth #${i + 1}`,
          confirmButtonColor: '#4f46e5',
        });
        return;
      }
      if (tt.tooth_number === '' && tt.tooth_class_id !== 'pediatric') {
        await Swal.fire({
          icon: 'error',
          title: 'Missing Field',
          text: `Tooth number is required for non-pediatric cases (tooth #${i + 1})`,
          confirmButtonColor: '#4f46e5',
        });
        return;
      }
    }

    // Validate mobile number format if provided
    if (addPatientForm.mobile && addPatientForm.mobile.length !== 11) {
      await Swal.fire({
        icon: 'error',
        title: 'Invalid Mobile',
        text: 'Mobile number must be exactly 11 digits',
        confirmButtonColor: '#4f46e5',
      });
      return;
    }

    // Check for duplicate ticket number
    const { data: existingTicket, error: ticketError } = await supabase
      .from('patients')
      .select('id')
      .eq('ticket_number', addPatientForm.ticket_number)
      .maybeSingle();

    if (ticketError) {
      console.error('Error checking ticket number:', ticketError);
      await Swal.fire({
        icon: 'error',
        title: 'Error',
        text: 'Failed to check ticket number',
        confirmButtonColor: '#4f46e5'
      });
      return;
    }

    if (existingTicket) {
      await Swal.fire({
        icon: 'error',
        title: 'Duplicate Ticket',
        text: 'This ticket number is already in use',
        confirmButtonColor: '#4f46e5',
      });
      return;
    }

    try {
      const mainTreatment = addPatientTreatments[0];
      const { data: patientInsertData, error: insertError } = await supabase
        .from('patients')
        .insert([{
          ...addPatientForm,
          age: addPatientForm.age ?? null,
          treatment_id: mainTreatment.treatment_id,
          tooth_number: mainTreatment.tooth_number,
          tooth_class_id: mainTreatment.tooth_class_id
        }])
        .select('id')
        .maybeSingle();
      if (insertError) throw insertError;
      const patientId = patientInsertData?.id;
      for (const tt of addPatientTreatments) {
        const { error: ttError } = await supabase
          .from('patient_tooth_treatments')
          .insert({
            patient_id: patientId,
            treatment_id: tt.treatment_id,
            tooth_number: tt.tooth_number,
            tooth_class_id: tt.tooth_class_id
          });
        if (ttError) throw ttError;
      }
      await supabase
        .from('students')
        // Remove is_available update, increment patients_in_progress
        .update({ patients_in_progress: (addPatientStudent?.patients_in_progress || 0) + 1 })
        .eq('id', addPatientForm.student_id);
      setIsAddPatientModalOpen(false);
      Swal.fire({
        title: 'Success!',
        text: 'Patient added successfully',
        icon: 'success',
        confirmButtonColor: '#4f46e5',
        timer: 2000
      });
      memoizedFetchData();
    } catch {
      setAddPatientError('Failed to add patient');
      Swal.fire({
        title: 'Error!',
        text: 'Failed to add patient',
        icon: 'error',
        confirmButtonColor: '#4f46e5'
      });
    }
  }

  // Filters panel (one panel for every screen size)
  const [isMobileFilterModalOpen, setIsMobileFilterModalOpen] = useState(false);

  // The header arrows used to toggle without reordering anything.
  const sortedStudents = useMemo(() => {
    const { column, direction } = sortConfig;
    if (!column || !direction) return filteredStudents;
    const value = (s: Student): string | number => {
      switch (column) {
        case 'status':
          return s.patients_in_progress || 0;
        case 'registration':
          return s.registration_status || '';
        case 'registration_end_date':
          return s.registration_end_date || '';
        default:
          return String((s as unknown as Record<string, unknown>)[column] ?? '');
      }
    };
    const dir = direction === 'asc' ? 1 : -1;
    return [...filteredStudents].sort((a, b) => {
      const x = value(a), y = value(b);
      if (typeof x === 'number' && typeof y === 'number') return (x - y) * dir;
      return String(x).localeCompare(String(y), language === 'ar' ? 'ar' : 'en', { numeric: true }) * dir;
    });
  }, [filteredStudents, sortConfig, language]);

  // Pagination (shared by the table and the phone card list)
  const [currentPage, setCurrentPage] = useState(1);
  const [rowsPerPage, setRowsPerPage] = useState(20);
  const totalPages = Math.max(1, Math.ceil(sortedStudents.length / rowsPerPage));
  const paginatedStudents = useMemo(() => {
    const start = (currentPage - 1) * rowsPerPage;
    return sortedStudents.slice(start, start + rowsPerPage);
  }, [sortedStudents, currentPage, rowsPerPage]);

  // Back to the first page when the result set changes
  useEffect(() => {
    setCurrentPage(1);
  }, [filteredStudents, rowsPerPage]);

  // Function to handle editing a student
  const handleEdit = async (student: Student) => {
    let latestPeriod: StudentRegistrationPeriod | undefined;
    try {
      const periods = await fetchStudentPeriods(student.id);
      latestPeriod = periods[0];
    } catch (error) {
      console.error('Error fetching latest registration period:', error);
    }

    setNewStudent({
      name: student.name,
      mobile: student.mobile,
      city: student.city,
      university: student.university,
      university_type: student.university_type || 'حكومي',
      working_days_id: student.working_days_id || '',
      class_year_id: student.class_year_id || '',
      organization_id: organizationId || '',
      registration_status: student.registration_status || 'pending',
      registration_start_date: student.registration_start_date || latestPeriod?.start_date || null,
      registration_end_date: student.registration_end_date || latestPeriod?.end_date || null,
      birth_date: student.birth_date || null,
      national_id: student.national_id || '',
      // Remove is_available
    });
    setSelectedStudent(student);
    setIsEditMode(true);
    setIsModalOpen(true);
  };

  useEffect(() => {
    if (editStudentId && students.length > 0) {
      const matched = students.find(s => s.id === editStudentId);
      if (matched) {
        handleEdit(matched);
        setSearchParams({}, { replace: true });
      }
    }
  }, [editStudentId, students, handleEdit, setSearchParams]);

  // Function to handle deleting a student
  const handleDelete = async (id: string) => {
    const result = await Swal.fire({
      title: 'Are you sure?',
      text: "You won't be able to revert this!",
      icon: 'warning',
      showCancelButton: true,
      confirmButtonColor: '#d33',
      cancelButtonColor: '#6b7280',
      confirmButtonText: 'Yes, delete it!',
      cancelButtonText: 'Cancel'
    });

    if (result.isConfirmed) {
      try {
        const { error } = await supabase
          .from('students')
          .delete()
          .eq('id', id);

        if (error) throw error;

        // Remove the student from the local state
        setStudents(prevStudents => prevStudents.filter(student => student.id !== id));

        await Swal.fire({
          title: 'Deleted!',
          text: 'Student has been deleted.',
          icon: 'success',
          confirmButtonColor: '#4f46e5',
          timer: 1500
        });
      } catch (error) {
        console.error('Error deleting student:', error);
        await Swal.fire({
          title: 'Error!',
          text: 'Failed to delete student',
          icon: 'error',
          confirmButtonColor: '#4f46e5'
        });
      }
    }
  };

  const resetPeriodForm = () => {
    setPeriodForm({ start_date: '', end_date: '' });
    setEditingPeriodId(null);
  };

  const handleSavePeriod = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedStudent || !organizationId) return;

    if (!periodForm.start_date && !periodForm.end_date) {
      await Swal.fire({
        icon: 'error',
        title: 'Missing Period',
        text: 'Add a start date, an end date, or both.',
        confirmButtonColor: '#4f46e5',
      });
      return;
    }

    try {
      if (editingPeriodId) {
        const { error } = await supabase
          .from('student_registration_periods')
          .update({
            start_date: periodForm.start_date || null,
            end_date: periodForm.end_date || null,
          })
          .eq('id', editingPeriodId)
          .eq('organization_id', organizationId);

        if (error) throw error;
      } else {
        const { error } = await supabase
          .from('student_registration_periods')
          .insert({
            student_id: selectedStudent.id,
            organization_id: organizationId,
            start_date: periodForm.start_date || null,
            end_date: periodForm.end_date || null,
          });

        if (error) throw error;
      }

      await refreshSelectedStudentPeriods(selectedStudent.id);
      resetPeriodForm();
    } catch (error) {
      console.error('Error saving registration period:', error);
      await Swal.fire({
        title: 'Error!',
        text: 'Failed to save registration period',
        icon: 'error',
        confirmButtonColor: '#4f46e5',
      });
    }
  };

  const handleEditPeriod = (period: StudentRegistrationPeriod) => {
    setEditingPeriodId(period.id);
    setPeriodForm({
      start_date: toDateInputValue(period.start_date),
      end_date: toDateInputValue(period.end_date),
    });
  };

  const handleDeletePeriod = async (periodId: string) => {
    if (!selectedStudent || !organizationId) return;

    const result = await Swal.fire({
      title: 'Delete this period?',
      text: 'This registration period will be removed.',
      icon: 'warning',
      showCancelButton: true,
      confirmButtonColor: '#d33',
      cancelButtonColor: '#6b7280',
      confirmButtonText: 'Delete',
      cancelButtonText: 'Cancel',
    });

    if (!result.isConfirmed) return;

    try {
      const { error } = await supabase
        .from('student_registration_periods')
        .delete()
        .eq('id', periodId)
        .eq('organization_id', organizationId);

      if (error) throw error;
      await refreshSelectedStudentPeriods(selectedStudent.id);
      if (editingPeriodId === periodId) resetPeriodForm();
    } catch (error) {
      console.error('Error deleting registration period:', error);
      await Swal.fire({
        title: 'Error!',
        text: 'Failed to delete registration period',
        icon: 'error',
        confirmButtonColor: '#4f46e5',
      });
    }
  };

  const isAr = language === 'ar';
  const resetAllFilters = () => {
    setRegistrationFilter('all');
    setWorkingDaysFilter('all');
    setUniversityFilter('all');
    setCityFilter('all');
    setUniversityTypeFilter('all');
    setRegistrationEndDateFilter('all');
    setPatientsInProgressFilter({ operator: '', value: undefined } as typeof patientsInProgressFilter);
    setSelectedClassYearFilter('all');
    setSearchTerm('');
  };

  const endDateFilterLabel = (v: string) =>
    ({
      expired: tr('Expired', 'منتهي'),
      this_week: tr('Ends this week', 'ينتهي هذا الأسبوع'),
      this_month: tr('Ends this month', 'ينتهي هذا الشهر'),
      next_month: tr('Ends next month', 'ينتهي الشهر القادم'),
      future: tr('Ends in the future', 'ينتهي لاحقاً'),
    } as Record<string, string>)[v] || v;

  // Every active filter as a removable chip, so nothing filters the list invisibly.
  const activeFilters: Array<{ key: string; label: string; clear: () => void }> = [
    registrationFilter !== 'all' && { key: 'reg', label: `${tr('Registration', 'التسجيل')}: ${t(registrationFilter)}`, clear: () => setRegistrationFilter('all') },
    selectedClassYearFilter !== 'all' && {
      key: 'year',
      label: `${tr('Class year', 'السنة الدراسية')}: ${classYears.find((y) => y.id === selectedClassYearFilter)?.year_range || ''}`,
      clear: () => setSelectedClassYearFilter('all'),
    },
    workingDaysFilter !== 'all' && {
      key: 'days',
      label: `${tr('Working days', 'أيام العمل')}: ${workingDays.find((w) => w.id === workingDaysFilter)?.name || ''}`,
      clear: () => setWorkingDaysFilter('all'),
    },
    cityFilter !== 'all' && { key: 'city', label: `${t('city')}: ${cityFilter}`, clear: () => setCityFilter('all') },
    universityFilter !== 'all' && { key: 'uni', label: `${t('university')}: ${universityFilter}`, clear: () => setUniversityFilter('all') },
    universityTypeFilter !== 'all' && { key: 'utype', label: `${tr('University type', 'نوع الجامعة')}: ${universityTypeFilter}`, clear: () => setUniversityTypeFilter('all') },
    registrationEndDateFilter !== 'all' && {
      key: 'end',
      label: `${tr('End date', 'تاريخ الانتهاء')}: ${endDateFilterLabel(registrationEndDateFilter)}`,
      clear: () => setRegistrationEndDateFilter('all'),
    },
    !!patientsInProgressFilter.operator && patientsInProgressFilter.value !== undefined && {
      key: 'load',
      label: `${tr('Patients in progress', 'المرضى قيد العلاج')} ${{ gt: '>', lt: '<', eq: '=' }[patientsInProgressFilter.operator as 'gt' | 'lt' | 'eq']} ${patientsInProgressFilter.value}`,
      clear: () => setPatientsInProgressFilter({ operator: '', value: undefined } as typeof patientsInProgressFilter),
    },
  ].filter(Boolean) as Array<{ key: string; label: string; clear: () => void }>;

  const columnLabel = (id: string) =>
    ({
      name: t('name'),
      mobile: t('mobile'),
      national_id: tr('National ID', 'الرقم القومي'),
      birth_date: tr('Birth date', 'تاريخ الميلاد'),
      city: t('city'),
      university: t('university'),
      university_type: tr('University type', 'نوع الجامعة'),
      working_days: tr('Working days', 'أيام العمل'),
      status: tr('Patients', 'المرضى'),
      absences: tr('Absences', 'الغياب'),
      registration: tr('Registration', 'التسجيل'),
      registration_end_date: tr('Ends', 'ينتهي'),
    } as Record<string, string>)[id] || id;

  const sortableColumns = ['name', 'mobile', 'city', 'university', 'registration', 'registration_end_date', 'status'];
  const visibleColumns = availableColumns.map((c) => c.id).filter((id) => selectedColumns.includes(id));
  const registeredCount = students.filter((s) => s.registration_status === 'registered').length;

  const renderStudentCell = (student: Student, id: string): React.ReactNode => {
    const s = student as StudentWithDetails;
    switch (id) {
      case 'name':
        return <span className="font-medium text-gray-900 dark:text-white">{student.name}</span>;
      case 'mobile':
        return student.mobile ? (
          <span className="inline-flex items-center gap-1.5">
            <span dir="ltr" className="tabular">{student.mobile}</span>
            <a href={formatWhatsAppUrl(student.mobile)} target="_blank" rel="noopener noreferrer" title={t('contactWhatsApp')} className="rounded p-1 text-emerald-600 hover:bg-emerald-50 dark:hover:bg-emerald-950">
              <WhatsAppIcon className="h-3.5 w-3.5" />
            </a>
          </span>
        ) : '—';
      case 'national_id':
        return student.national_id ? <span dir="ltr" className="tabular font-mono text-xs">{student.national_id}</span> : '—';
      case 'birth_date':
        return student.birth_date ? `${formatDay(student.birth_date, language)} · ${calculateAge(student.birth_date)}` : '—';
      case 'city':
        return student.city || '—';
      case 'university':
        return <span className="block max-w-[14rem] truncate" title={student.university}>{student.university || '—'}</span>;
      case 'university_type':
        return student.university_type || '—';
      case 'working_days':
        return s.working_days?.name || workingDays.find((w) => w.id === student.working_days_id)?.name || '—';
      case 'status':
        return student.registration_status === 'registered' ? <CapacityPill used={student.patients_in_progress || 0} limit={s.effective_limit || 2} /> : <span className="text-gray-400">—</span>;
      case 'registration':
        return <RegistrationBadge status={student.registration_status} />;
      case 'registration_end_date': {
        if (!student.registration_end_date) return '—';
        const left = daysUntil(student.registration_end_date);
        return (
          <span className="inline-flex items-center gap-1.5">
            {formatDay(student.registration_end_date, language)}
            {student.registration_status === 'registered' && left !== null && left >= 0 && left <= 7 && (
              <Badge tone="warning">{left === 0 ? tr('today', 'اليوم') : tr(`${left}d`, `${left} يوم`)}</Badge>
            )}
          </span>
        );
      }
      case 'absences': {
        const w = studentAbsenceStats[student.id]?.totalWeight || 0;
        return (
          <button onClick={() => openAbsenceModal(student)} className={`badge ${w > 0 ? 'badge-danger' : 'badge-neutral'} hover:opacity-80`} title={t('absenceReport')}>
            <CalendarX className="h-3 w-3" />
            {isAr ? `${w} يوم` : `${w} day${w === 1 ? '' : 's'}`}
          </button>
        );
      }
      default:
        return null;
    }
  };

  const StudentRowActions = ({ student }: { student: Student }) => {
    const canAdd = student.registration_status === 'registered' && (student.patients_in_progress || 0) < ((student as StudentWithDetails).effective_limit || 2);
    return (
      <div className="flex items-center justify-end gap-0.5">
        {canAdd && (
          <button onClick={() => openAddPatientModal(student)} className="icon-btn h-8 w-8 text-emerald-700 hover:bg-emerald-50 hover:text-emerald-800 dark:text-emerald-400 dark:hover:bg-emerald-950" title={t('addPatient')} aria-label={t('addPatient')}>
            <UserPlus className="h-4 w-4" />
          </button>
        )}
        <button onClick={() => openNotesModal(student)} className="icon-btn h-8 w-8" title={t('notes')} aria-label={t('notes')}>
          <FileText className="h-4 w-4" />
          {studentsWithNotes.has(student.id) && <CountDot tone="warning" />}
        </button>
        <button onClick={() => openInfoModal(student)} className="icon-btn h-8 w-8" title={t('Details')} aria-label={t('Details')}>
          <Info className="h-4 w-4" />
        </button>
        <button onClick={() => handleEdit(student)} className="icon-btn h-8 w-8" title={t('edit')} aria-label={t('edit')}>
          <Edit className="h-4 w-4" />
        </button>
        <button onClick={() => handleDelete(student.id)} className="icon-btn icon-btn-danger h-8 w-8" title={t('delete')} aria-label={t('delete')}>
          <Trash2 className="h-4 w-4" />
        </button>
      </div>
    );
  };

  const SortIcon = ({ column }: { column: string }) =>
    sortConfig.column === column && sortConfig.direction ? (
      sortConfig.direction === 'asc' ? <ArrowUp className="h-3 w-3 text-brand-600" /> : <ArrowDown className="h-3 w-3 text-brand-600" />
    ) : (
      <ArrowUpDown className="h-3 w-3 opacity-0 group-hover:opacity-60" />
    );

  return (
    <div className="space-y-5">
      <PageHeader
        title={t('students')}
        description={tr(`${students.length} students · ${registeredCount} registered`, `${students.length} طالب · ${registeredCount} مسجل`)}
        actions={
          <>
            <button onClick={() => setIsShareModalOpen(true)} className="btn btn-secondary" title={tr('Share registration link', 'مشاركة رابط التسجيل')}>
              <Share2 className="h-4 w-4" />
              <span className="hidden sm:inline">{tr('Registration link', 'رابط التسجيل')}</span>
            </button>
            <Menu
              trigger={({ toggle, open }) => (
                <button onClick={toggle} aria-expanded={open} className="btn btn-secondary">
                  <FileSpreadsheet className="h-4 w-4" />
                  Excel
                  <ChevronDown className="h-4 w-4 opacity-60" />
                </button>
              )}
            >
              {(close) => (
                <div className="w-64">
                  <MenuLabel>{t('Import')}</MenuLabel>
                  <button className="menu-item" onClick={() => { downloadExcelTemplate(); close(); }}>
                    <Download className="h-4 w-4 text-gray-400" />
                    {tr('Download template', 'تحميل النموذج')}
                  </button>
                  <label className="menu-item">
                    <Upload className="h-4 w-4 text-gray-400" />
                    {tr('Add to existing students', 'إضافة إلى الطلاب الحاليين')}
                    <input type="file" className="hidden" accept=".xlsx,.xls" onChange={(e) => { handleFileUpload(e, false); close(); }} />
                  </label>
                  <label className="menu-item menu-item-danger">
                    <Upload className="h-4 w-4" />
                    {tr('Replace all students…', 'استبدال جميع الطلاب…')}
                    <input type="file" className="hidden" accept=".xlsx,.xls" onChange={(e) => { handleFileUpload(e, true); close(); }} />
                  </label>
                  <MenuDivider />
                  <MenuLabel>{t('Export')}</MenuLabel>
                  <button className="menu-item" onClick={() => { exportStudentsToExcel(students, '_all'); close(); }}>
                    <Download className="h-4 w-4 text-gray-400" />
                    {tr('All students', 'جميع الطلاب')}
                    <span className="ms-auto text-xs tabular text-gray-400">{students.length}</span>
                  </button>
                  <button className="menu-item" onClick={() => { exportStudentsToExcel(selectedClassYearStudents, '_selected_year'); close(); }}>
                    <Download className="h-4 w-4 text-gray-400" />
                    {tr('Selected class year', 'السنة الدراسية المختارة')}
                    <span className="ms-auto text-xs tabular text-gray-400">{selectedClassYearStudents.length}</span>
                  </button>
                  <button className="menu-item" onClick={() => { exportStudentsToExcel(sortedStudents, '_selected_year_filtered'); close(); }}>
                    <Download className="h-4 w-4 text-gray-400" />
                    {tr('Current view (with filters)', 'العرض الحالي (مع الفلاتر)')}
                    <span className="ms-auto text-xs tabular text-gray-400">{sortedStudents.length}</span>
                  </button>
                </div>
              )}
            </Menu>
            <button onClick={() => { resetForm(); setIsModalOpen(true); }} className="btn btn-primary">
              <Plus className="h-4 w-4" />
              {t('addStudent')}
            </button>
          </>
        }
      />

      {/* Toolbar */}
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
        <SearchInput
          className="flex-1"
          value={searchTerm}
          onChange={setSearchTerm}
          placeholder={tr('Search by name, mobile, city or university…', 'ابحث بالاسم أو الجوال أو المدينة أو الجامعة…')}
        />
        <div className="flex gap-2">
          <select
            value={selectedClassYearFilter}
            onChange={(e) => setSelectedClassYearFilter(e.target.value)}
            className="input min-w-0 flex-1 sm:w-44 sm:flex-none"
            aria-label={tr('Class year', 'السنة الدراسية')}
          >
            <option value="all">{tr('All class years', 'جميع السنوات الدراسية')}</option>
            {classYears.map((year) => (
              <option key={year.id} value={year.id}>{year.year_range}</option>
            ))}
          </select>
          <button onClick={() => setIsMobileFilterModalOpen(true)} className="btn btn-secondary">
            <SlidersHorizontal className="h-4 w-4" />
            <span className="hidden sm:inline">{t('Filters')}</span>
            {activeFilters.length > 0 && <span className="badge badge-info px-1.5">{activeFilters.length}</span>}
          </button>
          <button onClick={() => setIsFilterModalOpen(true)} className="btn btn-secondary hidden lg:inline-flex" title={t('Columns')}>
            <Columns3 className="h-4 w-4" />
            <span className="hidden lg:inline">{t('Columns')}</span>
          </button>
        </div>
      </div>

      {/* Active filters */}
      {activeFilters.length > 0 && (
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-sm text-gray-500 dark:text-gray-400">
            <span className="tabular font-semibold text-gray-900 dark:text-white">{sortedStudents.length}</span> {tr('shown', 'معروض')}
          </span>
          {activeFilters.map((f) => (
            <button key={f.key} onClick={f.clear} className="badge badge-info gap-1.5 py-1 hover:opacity-80" title={t('Reset')}>
              {f.label}
              <X className="h-3 w-3" />
            </button>
          ))}
          <button onClick={resetAllFilters} className="text-sm font-medium text-brand-700 hover:underline dark:text-brand-300">
            {t('Clear all')}
          </button>
        </div>
      )}

      {/* Table (laptop and up) */}
      <div className="card hidden overflow-hidden lg:block">
        <div className="overflow-x-auto">
          <table className="data-table">
            <thead>
              <tr>
                {visibleColumns.map((id) => (
                  <th key={id}>
                    {sortableColumns.includes(id) ? (
                      <button onClick={() => handleSort(id)} className="group inline-flex items-center gap-1 hover:text-gray-900 dark:hover:text-white">
                        {columnLabel(id)}
                        {id === 'name' && <span className="tabular font-normal text-gray-400">({sortedStudents.length})</span>}
                        <SortIcon column={id} />
                      </button>
                    ) : (
                      columnLabel(id)
                    )}
                  </th>
                ))}
                <th className="col-sticky text-end">
                  <span className="sr-only">{t('Actions')}</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr>
                  <td colSpan={visibleColumns.length + 1} className="p-0">
                    <TableSkeleton cols={Math.min(visibleColumns.length, 6)} />
                  </td>
                </tr>
              ) : paginatedStudents.length === 0 ? (
                <tr>
                  <td colSpan={visibleColumns.length + 1}>
                    <EmptyState
                      icon={<GraduationCap className="h-5 w-5" />}
                      title={students.length === 0 ? tr('No students yet', 'لا يوجد طلاب بعد') : t('No results')}
                      description={students.length === 0 ? tr('Add a student or share the registration link.', 'أضف طالباً أو شارك رابط التسجيل.') : t('Nothing matches these filters.')}
                      action={activeFilters.length > 0 ? <button className="btn btn-secondary" onClick={resetAllFilters}>{t('Clear filters')}</button> : undefined}
                    />
                  </td>
                </tr>
              ) : (
                paginatedStudents.map((student) => (
                  <tr key={student.id}>
                    {visibleColumns.map((id) => (
                      <td key={id}>{renderStudentCell(student, id)}</td>
                    ))}
                    <td className="col-sticky py-1.5">
                      <StudentRowActions student={student} />
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
        <Pagination
          page={currentPage}
          pageCount={totalPages}
          onPage={setCurrentPage}
          pageSize={rowsPerPage}
          onPageSize={setRowsPerPage}
          total={sortedStudents.length}
        />
      </div>

      {/* Column picker */}
      <Modal
        open={isFilterModalOpen}
        onClose={() => setIsFilterModalOpen(false)}
        title={t('Columns')}
        description={tr('Choose what the table shows.', 'اختر ما يظهر في الجدول.')}
        icon={<Columns3 className="h-[18px] w-[18px]" />}
        size="sm"
        footer={
          <>
            <button className="btn btn-ghost sm:me-auto" onClick={() => setSelectedColumns(availableColumns.map((c) => c.id))}>
              {t('Show all')}
            </button>
            <button className="btn btn-primary" onClick={() => setIsFilterModalOpen(false)}>
              {t('Apply')}
            </button>
          </>
        }
      >
        <div className="grid grid-cols-1 gap-1 sm:grid-cols-2">
          {availableColumns.map((column) => (
            <label key={column.id} className="flex cursor-pointer items-center gap-3 rounded-lg px-2 py-2 text-sm text-gray-700 hover:bg-gray-50 dark:text-gray-200 dark:hover:bg-gray-800">
              <input
                type="checkbox"
                className="h-4 w-4"
                checked={selectedColumns.includes(column.id)}
                disabled={column.id === 'name'}
                onChange={(e) =>
                  setSelectedColumns(e.target.checked ? [...selectedColumns, column.id] : selectedColumns.filter((c) => c !== column.id))
                }
              />
              {columnLabel(column.id)}
            </label>
          ))}
        </div>
      </Modal>

      {/* Add/Edit Student Modal */}
      {isModalOpen && (
        <div className="modal-overlay">
          <div className="bg-white dark:bg-gray-800 rounded-lg p-4 sm:p-6 w-full max-w-2xl mx-auto my-4 sm:my-8">
            <div className="flex justify-between items-center mb-4">
              <h2 className="text-lg sm:text-xl font-bold text-gray-900 dark:text-white">
                {isEditMode ? 'Edit Student' : 'Add New Student'}
              </h2>
              <button
                onClick={() => {
                  setIsModalOpen(false);
                  resetForm();
                }}
                className="text-gray-500 hover:text-gray-700 dark:text-gray-400 dark:hover:text-gray-200"
              >
                <X className="h-5 w-5 sm:h-6 sm:w-6" />
              </button>
            </div>

            {error && (
              <div className="mb-4 p-2 bg-red-100 border border-red-400 text-red-700 rounded text-sm">
                {error}
              </div>
            )}

            <form onSubmit={handleSubmit} className="space-y-4 max-h-[70vh] overflow-y-auto pe-1">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                  <label className="label">
                    Name
                  </label>
                  <input
                    type="text"
                    value={newStudent.name}
                    onChange={(e) => setNewStudent({ ...newStudent, name: e.target.value })}
                    className="input"
                    placeholder="Enter full name (at least 4 names)"
                  />
                  <p className="text-xs text-gray-500 mt-1">Full name should include at least 4 names</p>
                </div>

                <div>
                  <label className="label">
                    Mobile
                  </label>
                  <input
                    type="number"
                    value={newStudent.mobile}
                    onChange={(e) => {
                      // Limit to 11 digits
                      if (e.target.value.length <= 11) {
                        setNewStudent({ ...newStudent, mobile: e.target.value });
                      }
                    }}
                    className="input"
                    placeholder="Enter 11-digit mobile number"
                    maxLength={11}
                    inputMode="numeric"
                  />
                  <p className="text-xs text-gray-500 mt-1">Mobile number must be exactly 11 digits</p>
                </div>

                <div>
                  <label className="label">
                    {language === 'ar' ? 'الرقم القومي' : 'National ID'}
                    <span className="ms-1 text-xs text-gray-400 font-normal">({language === 'ar' ? 'اختياري' : 'optional'})</span>
                  </label>
                  <input
                    type="text"
                    inputMode="numeric"
                    value={newStudent.national_id || ''}
                    onChange={(e) => {
                      const val = e.target.value.replace(/\D/g, '').slice(0, 14);
                      const updated = { ...newStudent, national_id: val };
                      if (val.length === 14) {
                        const bd = extractBirthDateFromNationalId(val);
                        if (bd) updated.birth_date = bd;
                      }
                      setNewStudent(updated);
                    }}
                    className="input font-mono"
                    placeholder={language === 'ar' ? 'أدخل الرقم القومي (14 رقم)' : 'Enter 14-digit national ID'}
                    maxLength={14}
                  />
                  <p className="text-xs text-gray-500 mt-1">
                    {language === 'ar' ? 'يجب أن يكون 14 رقم إذا تم إدخاله' : 'Must be exactly 14 digits if provided'}
                  </p>
                </div>

                <div>
                  <label className="label">
                    {language === 'ar' ? 'تاريخ الميلاد' : 'Date of Birth'}
                    <span className="ms-1 text-xs text-gray-400 font-normal">({language === 'ar' ? 'اختياري' : 'optional'})</span>
                  </label>
                  <input
                    type="date"
                    value={toDateInputValue(newStudent.birth_date)}
                    onChange={(e) => setNewStudent({ ...newStudent, birth_date: e.target.value || null })}
                    className="input"
                  />
                  {newStudent.birth_date && (
                    <p className="text-xs text-indigo-500 mt-1">
                      {language === 'ar' ? 'العمر:' : 'Age:'} {calculateAge(newStudent.birth_date)} {language === 'ar' ? 'سنة' : 'years'}
                    </p>
                  )}
                </div>

                <div className="relative">
                  <label className="label">
                    City
                  </label>
                  <input
                    type="text"
                    value={newStudent.city}
                    onChange={(e) => {
                      setNewStudent({ ...newStudent, city: e.target.value });
                      setShowCityDropdown(true);
                    }}
                    onFocus={() => setShowCityDropdown(true)}
                    onBlur={() => {
                      // Delay hiding dropdown to allow for selection
                      setTimeout(() => setShowCityDropdown(false), 200);
                    }}
                    className="input"
                    placeholder="Enter city"
                  />
                  {showCityDropdown && filteredCitiesForInput.length > 0 && (
                    <ul className="absolute z-10 w-full mt-1 bg-white dark:bg-gray-700 border border-gray-300 dark:border-gray-600 rounded-md shadow-lg max-h-48 sm:max-h-60 overflow-auto">
                      {filteredCitiesForInput.map((city, index) => (
                        <li
                          key={index}
                          className="px-3 py-1.5 sm:px-4 sm:py-2 cursor-pointer hover:bg-gray-100 dark:hover:bg-gray-600 text-gray-900 dark:text-white text-sm sm:text-base"
                          onMouseDown={() => {
                            setNewStudent({ ...newStudent, city });
                            setShowCityDropdown(false);
                          }}
                        >
                          {city}
                        </li>
                      ))}
                    </ul>
                  )}
                </div>

                <div className="relative">
                  <label className="label">
                    University
                  </label>
                  <input
                    type="text"
                    value={newStudent.university}
                    onChange={(e) => {
                      setNewStudent({ ...newStudent, university: e.target.value });
                      setShowUniversityDropdown(true);
                    }}
                    onFocus={() => setShowUniversityDropdown(true)}
                    onBlur={() => {
                      // Delay hiding dropdown to allow for selection
                      setTimeout(() => setShowUniversityDropdown(false), 200);
                    }}
                    className="input"
                    placeholder="Enter university"
                  />
                  {showUniversityDropdown && filteredUniversitiesForInput.length > 0 && (
                    <ul className="absolute z-10 w-full mt-1 bg-white dark:bg-gray-700 border border-gray-300 dark:border-gray-600 rounded-md shadow-lg max-h-48 sm:max-h-60 overflow-auto">
                      {filteredUniversitiesForInput.map((university, index) => (
                        <li
                          key={index}
                          className="px-3 py-1.5 sm:px-4 sm:py-2 cursor-pointer hover:bg-gray-100 dark:hover:bg-gray-600 text-gray-900 dark:text-white text-sm sm:text-base"
                          onMouseDown={() => {
                            setNewStudent({ ...newStudent, university });
                            setShowUniversityDropdown(false);
                          }}
                        >
                          {university}
                        </li>
                      ))}
                    </ul>
                  )}
                </div>

                <div>
                  <label className="label">
                    University Type
                  </label>
                  <select
                    value={newStudent.university_type}
                    onChange={(e) => setNewStudent({ ...newStudent, university_type: e.target.value as 'حكومي' | 'خاص' | 'اخري' })}
                    className="input"
                  >
                    <option value="حكومي">حكومي</option>
                    <option value="خاص">خاص</option>
                    <option value="اخري">اخري</option>
                  </select>
                </div>

                <div>
                  <label className="label">
                    Working Days
                  </label>
                  <select
                    value={newStudent.working_days_id || ''}
                    onChange={(e) => setNewStudent({ ...newStudent, working_days_id: e.target.value })}
                    className="input"
                  >
                    <option value="">Select working days</option>
                    {workingDays.map((group) => (
                      <option key={group.id} value={group.id}>
                        {group.name} ({group.days.join(', ')})
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="label">
                    Class Year
                  </label>
                  <select
                    value={newStudent.class_year_id || ''}
                    onChange={(e) => setNewStudent({ ...newStudent, class_year_id: e.target.value })}
                    className="input"
                  >
                    <option value="">Select class year</option>
                    {classYears.map((year) => (
                      <option key={year.id} value={year.id}>
                        {year.year_range}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="label">
                    Registration Status
                  </label>
                  <select
                    value={newStudent.registration_status}
                    onChange={(e) => {
                      const newStatus = e.target.value as typeof newStudent.registration_status;
                      setNewStudent({
                        ...newStudent,
                        registration_status: newStatus,
                      });
                    }}
                    className="input"
                  >
                    <option value="pending">Pending</option>
                    <option value="registered">Registered</option>
                    <option value="unregistered">Unregistered</option>
                  </select>
                </div>

                <div>
                  <label className="label">
                    Registration Start Date
                  </label>
                  <input
                    type="date"
                    value={toDateInputValue(newStudent.registration_start_date)}
                    onChange={(e) => setNewStudent({ ...newStudent, registration_start_date: e.target.value || null })}
                    className="input"
                  />
                </div>

                <div>
                  <label className="label">
                    Registration End Date
                  </label>
                  <input
                    type="date"
                    value={toDateInputValue(newStudent.registration_end_date)}
                    onChange={(e) => setNewStudent({ ...newStudent, registration_end_date: e.target.value || null })}
                    className="input"
                  />
                </div>

              </div>

              <div className="flex flex-col sm:flex-row justify-end gap-2 sm:gap-3 mt-6 pt-4 border-t dark:border-gray-700">
                <button
                  type="button"
                  onClick={() => {
                    setIsModalOpen(false);
                    resetForm();
                  }}
                  className="btn btn-secondary w-full sm:w-auto"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="btn btn-primary w-full sm:w-auto"
                >
                  {isEditMode ? 'Save Changes' : 'Add Student'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Student Info Modal */}
      {isInfoModalOpen && selectedStudent && (
        <div className="modal-overlay">
          <div className="card p-4 sm:p-6 w-full max-w-lg mx-2 sm:mx-4 transform scale-100 my-4">
            <div className="flex justify-between items-center border-b dark:border-gray-700 pb-3 mb-4">
              <h2 className="text-xl sm:text-2xl font-bold text-gray-900 dark:text-white">Student Profile</h2>
              <button
                onClick={() => setIsInfoModalOpen(false)}
                className="absolute top-2 end-2 text-gray-400 hover:text-gray-700 dark:hover:text-gray-200"
                aria-label="Close"
              >
                <X className="h-5 w-5 sm:h-6 sm:w-6" />
              </button>
            </div>

            {/* On mobile, display a profile summary at the top */}
            <div className="md:hidden mb-4 flex flex-col items-center border-b dark:border-gray-700 pb-4">
              <p className="text-xl font-bold text-gray-900 dark:text-white mb-2">{selectedStudent.name}</p>
              <div className="flex space-x-3 mb-3">
                <span className={`inline-flex text-xs font-semibold rounded-full px-2 py-1 ${
                  selectedStudent.registration_status === 'registered'
                    ? 'bg-green-100 text-green-800 dark:bg-green-900 dark:text-green-200'
                    : selectedStudent.registration_status === 'unregistered'
                    ? 'bg-red-100 text-red-800 dark:bg-red-900 dark:text-red-200'
                    : 'bg-yellow-100 text-yellow-800 dark:bg-yellow-900 dark:text-yellow-200'
                }`}>
                  {selectedStudent.registration_status.split('_').map(w => w.charAt(0).toUpperCase() + w.slice(1)).join(' ')}
                </span>
                 {/* Updated status display */}
                 {selectedStudent.registration_status === 'registered' && (
                   <span className={`inline-flex text-xs font-semibold rounded-full px-2 py-1 ${ (selectedStudent.patients_in_progress || 0) < ((selectedStudent as StudentWithDetails).effective_limit || 2) ? 'bg-green-100 text-green-800 dark:bg-green-900 dark:text-green-200' : 'bg-red-100 text-red-800 dark:bg-red-900 dark:text-red-200'}`}>
                      Patients: {selectedStudent.patients_in_progress || 0} / {(selectedStudent as StudentWithDetails).effective_limit}
                    </span>
                )}
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 sm:gap-6 max-h-[60vh] overflow-y-auto pe-1">
              <div className="space-y-3 sm:space-y-4">
                <div className="hidden md:block">
                  <label className="block text-sm font-medium text-gray-500 dark:text-gray-400 mb-1">Name</label>
                  <p className="text-lg font-semibold text-gray-900 dark:text-white">{selectedStudent.name}</p>
                </div>

                <div>
                  <label className="block text-xs sm:text-sm font-medium text-gray-500 dark:text-gray-400 mb-1">Mobile</label>
                  <div className="flex items-center gap-3">
                    <p className="text-sm sm:text-base text-gray-900 dark:text-white">{selectedStudent.mobile}</p>
                    {selectedStudent.mobile && (
                      <a
                        href={formatWhatsAppUrl(selectedStudent.mobile)}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="btn btn-success btn-sm inline-flex"
                      >
                        <WhatsAppIcon className="h-3.5 w-3.5" />
                        <span>{t('contactWhatsApp')}</span>
                      </a>
                    )}
                  </div>
                </div>


                <div>
                  <label className="block text-xs sm:text-sm font-medium text-gray-500 dark:text-gray-400 mb-1">University</label>
                  <p className="text-sm sm:text-base text-gray-900 dark:text-white">{selectedStudent.university}</p>
                </div>

                <div>
                  <label className="block text-xs sm:text-sm font-medium text-gray-500 dark:text-gray-400 mb-1">City</label>
                  <p className="text-sm sm:text-base text-gray-900 dark:text-white">{selectedStudent.city}</p>
                </div>

                <div>
                  <label className="block text-xs sm:text-sm font-medium text-gray-500 dark:text-gray-400 mb-1">Working Days</label>
                  <p className="text-sm sm:text-base text-gray-900 dark:text-white">
                    {workingDays.find(wd => wd.id === selectedStudent.working_days_id)?.name || 'N/A'}
                  </p>
                </div>

                <div>
                  <label className="block text-xs sm:text-sm font-medium text-gray-500 dark:text-gray-400 mb-1">Class Year</label>
                  <p className="text-sm sm:text-base text-gray-900 dark:text-white">
                    {classYears.find(cy => cy.id === selectedStudent.class_year_id)?.year_range || 'N/A'}
                  </p>
                </div>
              </div>

              <div className="space-y-3 sm:space-y-4">
                <div>
                  <label className="block text-xs sm:text-sm font-medium text-gray-500 dark:text-gray-400 mb-1">Registration Status</label>
                  <select
                    value={selectedStudent.registration_status}
                    onChange={(e) => handleInfoStatusChange(e.target.value as Student['registration_status'])}
                    className="input"
                    aria-label="Registration Status"
                  >
                    <option value="pending">Pending</option>
                    <option value="registered">Registered</option>
                    <option value="unregistered">Unregistered</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs sm:text-sm font-medium text-gray-500 dark:text-gray-400 mb-1">Registration Start Date</label>
                  <p className="text-sm sm:text-base text-gray-900 dark:text-white">
                    {selectedStudent.registration_start_date ? new Date(selectedStudent.registration_start_date).toLocaleDateString('en-GB') : 'N/A'}
                  </p>
                </div>

                <div>
                  <label className="block text-xs sm:text-sm font-medium text-gray-500 dark:text-gray-400 mb-1">Registration End Date</label>
                  <p className="text-sm sm:text-base text-gray-900 dark:text-white">
                    {selectedStudent.registration_end_date ? new Date(selectedStudent.registration_end_date).toLocaleDateString('en-GB') : 'N/A'}
                  </p>
                </div>

                <div className="pt-2">
                  <button
                    onClick={() => {
                      const target = selectedStudent;
                      setIsInfoModalOpen(false);
                      openAbsenceModal(target);
                    }}
                    className="btn btn-danger btn-sm flex"
                  >
                    <CalendarX className="h-4 w-4" />
                    <span>{t('absenceReport')}</span>
                  </button>
                </div>

                 {/* Updated status display */}
                <div className="hidden md:block">
                  <label className="block text-xs sm:text-sm font-medium text-gray-500 dark:text-gray-400 mb-1">Patients Assigned</label>
                   <span className={`inline-flex text-xs leading-5 font-semibold rounded-full px-2 py-1 ${ (selectedStudent.patients_in_progress || 0) < ((selectedStudent as StudentWithDetails).effective_limit || 2) ? 'bg-green-100 text-green-800 dark:bg-green-900 dark:text-green-200' : 'bg-red-100 text-red-800 dark:bg-red-900 dark:text-red-200'}`}>
                      {selectedStudent.patients_in_progress || 0} / {(selectedStudent as StudentWithDetails).effective_limit}
                    </span>
                </div>

                <div>
                  <label className="block text-xs sm:text-sm font-medium text-gray-500 dark:text-gray-400 mb-1">Patients in Progress</label>
                  <div className="flex items-center">
                    <span className="text-lg sm:text-xl font-bold text-indigo-600 dark:text-indigo-400">{selectedStudent.patients_in_progress}</span>
                    <span className="ms-2 text-xs sm:text-sm text-gray-600 dark:text-gray-400">patients</span>
                  </div>
                </div>

                <div>
                  <label className="block text-xs sm:text-sm font-medium text-gray-500 dark:text-gray-400 mb-1">Patients Completed</label>
                  <div className="flex items-center">
                    <span className="text-lg sm:text-xl font-bold text-green-600 dark:text-green-400">{selectedStudent.patients_completed}</span>
                    <span className="ms-2 text-xs sm:text-sm text-gray-600 dark:text-gray-400">patients</span>
                  </div>
                </div>
              </div>
            </div>

            <div className="mt-5 border-t dark:border-gray-700 pt-4">
              <div className="flex items-center justify-between mb-3">
                <h3 className="text-base sm:text-lg font-semibold text-gray-900 dark:text-white">Periods</h3>
                {selectedStudent.registration_start_date || selectedStudent.registration_end_date ? (
                  <span className="text-xs font-medium text-green-700 dark:text-green-300 bg-green-100 dark:bg-green-900 px-2 py-1 rounded-full">
                    Current active dates shown above
                  </span>
                ) : null}
              </div>

              <form onSubmit={handleSavePeriod} className="grid grid-cols-1 sm:grid-cols-[1fr_1fr_auto] gap-2 mb-4">
                <input
                  type="date"
                  value={periodForm.start_date}
                  onChange={(e) => setPeriodForm({ ...periodForm, start_date: e.target.value })}
                  className="input"
                  aria-label="Period start date"
                />
                <input
                  type="date"
                  value={periodForm.end_date}
                  onChange={(e) => setPeriodForm({ ...periodForm, end_date: e.target.value })}
                  className="input"
                  aria-label="Period end date"
                />
                <div className="flex gap-2">
                  <button
                    type="submit"
                    className="btn btn-primary"
                  >
                    {editingPeriodId ? 'Update' : 'Add'}
                  </button>
                  {editingPeriodId && (
                    <button
                      type="button"
                      onClick={resetPeriodForm}
                      className="btn btn-secondary"
                    >
                      Cancel
                    </button>
                  )}
                </div>
              </form>

              <div className="space-y-2 max-h-44 overflow-y-auto pe-1">
                {selectedStudentPeriods.length === 0 ? (
                  <p className="text-sm text-gray-500 dark:text-gray-400">No saved periods yet.</p>
                ) : (
                  selectedStudentPeriods.map((period) => (
                    <div key={period.id} className="flex items-center justify-between gap-3 rounded-md border border-gray-200 dark:border-gray-700 p-3">
                      <div className="text-sm text-gray-900 dark:text-white">
                        <span className="font-medium">{period.start_date ? new Date(period.start_date).toLocaleDateString('en-GB') : 'No start'}</span>
                        <span className="text-gray-500 dark:text-gray-400"> to </span>
                        <span className="font-medium">{period.end_date ? new Date(period.end_date).toLocaleDateString('en-GB') : 'No end'}</span>
                      </div>
                      <div className="flex gap-2">
                        <button
                          type="button"
                          onClick={() => handleEditPeriod(period)}
                          className="text-indigo-600 hover:text-indigo-900 dark:text-indigo-400 dark:hover:text-indigo-300"
                          title="Edit period"
                        >
                          <Edit className="h-4 w-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDeletePeriod(period.id)}
                          className="text-red-600 hover:text-red-900 dark:text-red-400 dark:hover:text-red-300"
                          title="Delete period"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </div>
                    </div>
                  ))
                )}
              </div>
            </div>

            <div className="flex justify-end mt-6 pt-4 border-t dark:border-gray-700">
              <button
                onClick={() => setIsInfoModalOpen(false)}
                className="btn btn-primary flex"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}

      {isAddPatientModalOpen && (
        <div className="modal-overlay">
          <div className="card max-w-4xl w-full max-h-[90vh] overflow-y-auto">
            <div className="p-6">
              <div className="flex justify-between items-center mb-4">
                <h2 className="text-xl font-bold text-gray-900 dark:text-white">Add New Patient</h2>
                <button
                  onClick={() => setIsAddPatientModalOpen(false)}
                  className="text-gray-500 hover:text-gray-700 dark:text-gray-400 dark:hover:text-gray-200 transition-colors duration-200"
                >
                  <X size={24} />
                </button>
              </div>
              {addPatientError && (
                <div className="mb-4 p-3 bg-red-100 dark:bg-red-900 text-red-700 dark:text-red-200 rounded-md">
                  {addPatientError}
                </div>
              )}
              <form onSubmit={handleAddPatientFromStudent} className="space-y-4">
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div>
                    <label className="label">
                      Ticket Number
                    </label>
                    <input
                      type="text"
                      value={addPatientForm.ticket_number}
                      onChange={(e) => setAddPatientForm({ ...addPatientForm, ticket_number: e.target.value })}
                      className="input"
                      placeholder="Enter ticket number"
                    />
                  </div>
                  <div>
                    <label className="label">
                      Patient Name
                    </label>
                    <input
                      type="text"
                      value={addPatientForm.name}
                      onChange={(e) => setAddPatientForm({ ...addPatientForm, name: e.target.value })}
                      className="input"
                      placeholder="Enter patient name"
                    />
                  </div>
                </div>
                <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
                  <div>
                    <label className="label">
                      Mobile Number
                    </label>
                    <input
                      type="text"
                      value={addPatientForm.mobile === null ? '' : addPatientForm.mobile}
                      onChange={(e) => {
                        const value = e.target.value;
                        if (value === '' || /^\d{0,11}$/.test(value)) {
                          setAddPatientForm({ ...addPatientForm, mobile: value || null });
                        }
                      }}
                      className="input"
                      placeholder="Enter mobile number (optional)"
                      maxLength={11}
                    />
                    <p className="text-xs text-gray-500 mt-1">Mobile number must be exactly 11 digits if provided</p>
                  </div>
                  <div>
                    <label className="label">
                      Working Days
                    </label>
                    <select
                      value={addPatientForm.working_days_id || ''}
                      onChange={(e) => setAddPatientForm({ ...addPatientForm, working_days_id: e.target.value })}
                      className="input"
                      disabled
                    >
                      <option value="">Select working days</option>
                      {workingDays.map((wd) => (
                        <option key={wd.id} value={wd.id}>
                          {wd.name} ({wd.days && Array.isArray(wd.days) ? wd.days.join(', ') : ''})
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="label">
                      Class Year
                    </label>
                    <select
                      value={addPatientForm.class_year_id || ''}
                      onChange={(e) => setAddPatientForm({ ...addPatientForm, class_year_id: e.target.value })}
                      className="input"
                      disabled
                    >
                      <option value="">Select class year</option>
                      {classYears.map((classYear) => (
                        <option key={classYear.id} value={classYear.id}>
                          {classYear.year_range}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="label">
                      Age (Optional)
                    </label>
                    <input
                      type="number"
                      value={addPatientForm.age === undefined ? '' : addPatientForm.age}
                      onChange={(e) => {
                        const value = e.target.value ? parseInt(e.target.value) : undefined;
                        setAddPatientForm({ ...addPatientForm, age: value });
                      }}
                      className="input"
                      placeholder="Age"
                      min="0"
                    />
                  </div>
                </div>
                <div>
                  <label className="label">
                    Assigned Student
                  </label>
                  <input
                    type="text"
                    value={addPatientStudent?.name || ''}
                    className="input"
                    disabled
                  />
                </div>
                {/* Tooth Treatments Section */}
                <div className="space-y-4">
                  {addPatientTreatments.map((tt, idx) => (
                    <div key={idx} className="grid grid-cols-1 md:grid-cols-4 gap-4 items-end">
                      <div>
                        <label className="block text-xs font-medium text-gray-700 dark:text-gray-300 mb-1">Treatment</label>
                        <select
                          value={tt.treatment_id}
                          onChange={e => setAddPatientTreatments(tts => tts.map((t, i) => i === idx ? { ...t, treatment_id: e.target.value } : t))}
                          className="input"
                        >
                          <option value="">Select treatment</option>
                          {treatments.map(t => (
                            <option key={t.id} value={t.id}>{t.name}</option>
                          ))}
                        </select>
                      </div>
                      <div>
                        <label className="block text-xs font-medium text-gray-700 dark:text-gray-300 mb-1">Tooth Number</label>
                        <button
                          type="button"
                          className="w-full p-2 border rounded-md dark:bg-gray-700 dark:border-gray-600 dark:text-white bg-white hover:bg-indigo-50 dark:hover:bg-indigo-800 focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500 transition-colors duration-200"
                          onClick={() => setAddPatientToothChartModal({ open: true, idx })}
                        >
                          {tt.tooth_number ? `Tooth: ${tt.tooth_number}` : 'Select tooth number'}
                        </button>
                        {addPatientToothChartModal.open && addPatientToothChartModal.idx === idx && (
                          <DentalChartPicker
                            open={addPatientToothChartModal.open}
                            onClose={() => setAddPatientToothChartModal({ open: false, idx: null })}
                            onSelect={tooth => {
                              setAddPatientTreatments(tts => tts.map((t, i) => i === idx ? { ...t, tooth_number: tooth } : t));
                              setAddPatientToothChartModal({ open: false, idx: null });
                            }}
                          />
                        )}
                      </div>
                      <div>
                        <label className="block text-xs font-medium text-gray-700 dark:text-gray-300 mb-1">Tooth Class</label>
                        <select
                          value={tt.tooth_class_id}
                          onChange={e => setAddPatientTreatments(tts => tts.map((t, i) => i === idx ? { ...t, tooth_class_id: e.target.value } : t))}
                          className="input"
                        >
                          <option value="">Select tooth class</option>
                          {toothClasses.map(tc => (
                            <option key={tc.id} value={tc.id}>{tc.name}</option>
                          ))}
                        </select>
                      </div>
                      <div className="flex items-center">
                        <button
                          type="button"
                          onClick={() => setAddPatientTreatments(tts => tts.filter((_, i) => i !== idx))}
                          className="text-red-600 hover:text-red-900 dark:text-red-400 dark:hover:text-red-300 transition-colors duration-200"
                        >
                          <Trash2 className="h-5 w-5" />
                        </button>
                      </div>
                    </div>
                  ))}
                  <button
                    type="button"
                    onClick={() => setAddPatientTreatments(tts => [...tts, { treatment_id: '', tooth_number: '', tooth_class_id: '' }])}
                    className="btn btn-primary flex justify-center"
                  >
                    <Plus className="h-5 w-5 me-2" />
                    Add Treatment
                  </button>
                </div>
                <div>
                  <label className="label">
                    Payment <span className="text-red-500">*</span>
                  </label>
                  <select
                    value={addPatientForm.payment || ''}
                    onChange={(e) => setAddPatientForm({ ...addPatientForm, payment: e.target.value as 'free' | 'economical' | 'unknown' })}
                    className="input"
                    required
                  >
                    <option value="free">Free</option>
                    <option value="economical">Economical</option>
                    <option value="unknown">Unknown</option>
                  </select>
                </div>
                <div className="flex justify-end">
                  <button
                    type="submit"
                    className="btn btn-primary flex justify-center"
                  >
                    <Plus className="h-4 w-4" />
                    Add Patient
                  </button>
                </div>
              </form>
            </div>
          </div>
        </div>
      )}

      {/* Card list (phones and tablets) */}
      <div className="grid gap-3 sm:grid-cols-2 lg:hidden">
        {loading ? (
          Array.from({ length: 4 }).map((_, i) => (
            <div key={i} className="card space-y-3 p-4">
              <div className="skeleton h-4 w-2/3" />
              <div className="skeleton h-3 w-1/2" />
            </div>
          ))
        ) : paginatedStudents.length === 0 ? (
          <div className="card sm:col-span-2">
            <EmptyState
              icon={<GraduationCap className="h-5 w-5" />}
              title={students.length === 0 ? tr('No students yet', 'لا يوجد طلاب بعد') : t('No results')}
              action={activeFilters.length > 0 ? <button className="btn btn-secondary" onClick={resetAllFilters}>{t('Clear filters')}</button> : undefined}
            />
          </div>
        ) : (
          paginatedStudents.map((student) => {
            const absence = studentAbsenceStats[student.id]?.totalWeight || 0;
            return (
              <div key={student.id} className="card flex flex-col p-4">
                <div className="flex flex-1 items-start gap-3">
                  <Avatar name={student.name} />
                  <div className="min-w-0 flex-1">
                    <p className="truncate font-semibold text-gray-900 dark:text-white">{student.name}</p>
                    <p className="truncate text-xs text-gray-500 dark:text-gray-400">
                      {[student.university, student.city, (student as StudentWithDetails).working_days?.name].filter(Boolean).join(' · ')}
                    </p>
                    {student.mobile && <div className="mt-1 text-sm text-gray-600 dark:text-gray-300">{renderStudentCell(student, 'mobile')}</div>}
                    <div className="mt-2 flex flex-wrap items-center gap-1.5">
                      <RegistrationBadge status={student.registration_status} />
                      {student.registration_status === 'registered' && (
                        <CapacityPill used={student.patients_in_progress || 0} limit={(student as StudentWithDetails).effective_limit || 2} />
                      )}
                      {absence > 0 && (
                        <button onClick={() => openAbsenceModal(student)} className="badge badge-danger">
                          <CalendarX className="h-3 w-3" />
                          {isAr ? `${absence} يوم غياب` : `${absence} absent`}
                        </button>
                      )}
                      {student.registration_end_date && student.registration_status === 'registered' && (
                        <span className="text-xs text-gray-500 dark:text-gray-400">
                          {tr('Ends', 'ينتهي')} {formatDay(student.registration_end_date, language)}
                        </span>
                      )}
                    </div>
                  </div>
                </div>
                <div className="mt-3 flex items-center justify-end border-t border-gray-100 pt-2 dark:border-gray-800">
                  <div className="flex items-center">
                    <button onClick={() => openAbsenceModal(student)} className="icon-btn h-8 w-8" title={t('absenceReport')} aria-label={t('absenceReport')}>
                      <CalendarX className="h-4 w-4" />
                    </button>
                    <StudentRowActions student={student} />
                  </div>
                </div>
              </div>
            );
          })
        )}
        {!loading && sortedStudents.length > 0 && (
          <div className="card sm:col-span-2">
            <Pagination page={currentPage} pageCount={totalPages} onPage={setCurrentPage} pageSize={rowsPerPage} onPageSize={setRowsPerPage} total={sortedStudents.length} />
          </div>
        )}
      </div>

      {/* Filters (all screen sizes) */}
      <Modal
        open={isMobileFilterModalOpen}
        onClose={() => setIsMobileFilterModalOpen(false)}
        title={t('Filters')}
        icon={<SlidersHorizontal className="h-[18px] w-[18px]" />}
        size="lg"
        footer={
          <>
            <button className="btn btn-ghost sm:me-auto" onClick={resetAllFilters}>
              {t('Clear all')}
            </button>
            <button className="btn btn-primary" onClick={() => setIsMobileFilterModalOpen(false)}>
              {isAr ? `عرض ${sortedStudents.length} طالب` : `Show ${sortedStudents.length} students`}
            </button>
          </>
        }
      >
        <div className="space-y-5">
          <Field label={tr('Registration', 'التسجيل')}>
            <Segmented
              className="w-full"
              value={registrationFilter}
              onChange={(v) => setRegistrationFilter(v)}
              options={[
                { value: 'all', label: t('All') },
                { value: 'registered', label: t('registered') },
                { value: 'pending', label: t('pending') },
                { value: 'unregistered', label: t('unregistered') },
                { value: 'recently_unregistered', label: tr('Recently', 'مؤخراً') },
              ]}
            />
          </Field>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label={tr('Class year', 'السنة الدراسية')}>
              <select className="input" value={selectedClassYearFilter} onChange={(e) => setSelectedClassYearFilter(e.target.value)}>
                <option value="all">{t('All')}</option>
                {classYears.map((y) => <option key={y.id} value={y.id}>{y.year_range}</option>)}
              </select>
            </Field>
            <Field label={tr('Working days', 'أيام العمل')}>
              <select className="input" value={workingDaysFilter} onChange={(e) => setWorkingDaysFilter(e.target.value)}>
                <option value="all">{t('All')}</option>
                {workingDays.map((wd) => <option key={wd.id} value={wd.id}>{wd.name}</option>)}
              </select>
            </Field>
            <Field label={t('university')}>
              <select className="input" value={universityFilter} onChange={(e) => setUniversityFilter(e.target.value)}>
                <option value="all">{t('All')}</option>
                {uniqueUniversities.map((u) => <option key={u} value={u}>{u}</option>)}
              </select>
            </Field>
            <Field label={tr('University type', 'نوع الجامعة')}>
              <select className="input" value={universityTypeFilter} onChange={(e) => setUniversityTypeFilter(e.target.value)}>
                <option value="all">{t('All')}</option>
                <option value="حكومي">حكومي</option>
                <option value="خاص">خاص</option>
                <option value="اخري">أخرى</option>
              </select>
            </Field>
            <Field label={t('city')}>
              <select className="input" value={cityFilter} onChange={(e) => setCityFilter(e.target.value)}>
                <option value="all">{t('All')}</option>
                {uniqueCities.map((c) => <option key={c} value={c}>{c}</option>)}
              </select>
            </Field>
            <Field label={tr('Registration end date', 'تاريخ انتهاء التسجيل')}>
              <select className="input" value={registrationEndDateFilter} onChange={(e) => setRegistrationEndDateFilter(e.target.value)}>
                <option value="all">{t('All')}</option>
                {['expired', 'this_week', 'this_month', 'next_month', 'future'].map((v) => <option key={v} value={v}>{endDateFilterLabel(v)}</option>)}
                {uniqueRegistrationEndDates.length > 0 && (
                  <optgroup label={tr('Exact date', 'تاريخ محدد')}>
                    {uniqueRegistrationEndDates.map((d) => <option key={d} value={d}>{d}</option>)}
                  </optgroup>
                )}
              </select>
            </Field>
          </div>
          <Field label={tr('Patients in progress', 'المرضى قيد العلاج')}>
            <div className="flex gap-2">
              <select
                className="input w-28"
                value={patientsInProgressFilter.operator || ''}
                onChange={(e) => setPatientsInProgressFilter({ ...patientsInProgressFilter, operator: e.target.value as 'gt' | 'lt' | 'eq' | '' })}
              >
                <option value="">—</option>
                <option value="gt">{tr('More than', 'أكثر من')}</option>
                <option value="lt">{tr('Less than', 'أقل من')}</option>
                <option value="eq">{tr('Exactly', 'يساوي')}</option>
              </select>
              <input
                type="number"
                min="0"
                className="input flex-1"
                value={patientsInProgressFilter.value ?? ''}
                onChange={(e) => setPatientsInProgressFilter({ ...patientsInProgressFilter, value: e.target.value === '' ? undefined : parseInt(e.target.value) })}
                placeholder="0"
              />
            </div>
          </Field>
        </div>
      </Modal>

      {/* Student Notes Modal */}


      {isNotesModalOpen && notesStudent && (
        <div className="modal-overlay">
          <div className="card max-w-2xl w-full p-6">
            <div className="flex justify-between items-center mb-4 border-b border-gray-200 dark:border-gray-700 pb-3">
              <div className="flex items-center gap-2">
                <FileText className="h-6 w-6 text-amber-500" />
                <h2 className="text-xl font-bold text-gray-900 dark:text-white">
                  {t('studentNotesFor')} <span className="text-indigo-600 dark:text-indigo-400">{notesStudent.name}</span>
                </h2>
              </div>
              <button
                onClick={closeNotesModal}
                className="text-gray-500 hover:text-gray-700 dark:text-gray-400 dark:hover:text-gray-200 transition-colors"
              >
                <X size={24} />
              </button>
            </div>

            {notesError && (
              <div className="mb-4 p-3 bg-red-100 dark:bg-red-900/30 border border-red-400 text-red-700 dark:text-red-300 rounded-md text-sm">
                {notesError}
              </div>
            )}

            {/* Add new note section */}
            <div className="mb-6">
              <label className="label">
                {t('addNote')}
              </label>
              <div className="flex flex-col gap-2">
                <textarea
                  value={newNoteContent}
                  onChange={(e) => setNewNoteContent(e.target.value)}
                  placeholder={t('writeNote')}
                  rows={3}
                  className="input"
                />
                <div className="flex justify-end">
                  <button
                    onClick={handleAddNote}
                    disabled={!newNoteContent.trim()}
                    className="btn btn-primary"
                  >
                    {t('addNote')}
                  </button>
                </div>
              </div>
            </div>

            {/* Notes List */}
            <div className="space-y-3 max-h-72 overflow-y-auto pe-1">
              {notesLoading ? (
                <div className="text-center py-6 text-gray-500 dark:text-gray-400">
                  {t('loadingNotes')}
                </div>
              ) : studentNotesList.length === 0 ? (
                <div className="text-center py-6 text-gray-500 dark:text-gray-400 border border-dashed border-gray-300 dark:border-gray-700 rounded-lg">
                  {t('noNotesForStudent')}
                </div>
              ) : (
                studentNotesList.map((note) => (
                  <div
                    key={note.id}
                    className="p-4 bg-gray-50 dark:bg-gray-700/50 rounded-lg border border-gray-200 dark:border-gray-700 transition-colors"
                  >
                    {editingNoteId === note.id ? (
                      <div className="space-y-2">
                        <textarea
                          value={editingContent}
                          onChange={(e) => setEditingContent(e.target.value)}
                          className="input"
                          rows={3}
                        />
                        <div className="flex justify-end gap-2">
                          <button
                            onClick={() => handleSaveEditNote(note.id)}
                            className="btn btn-success btn-sm"
                          >
                            Save
                          </button>
                          <button
                            onClick={handleCancelEditNote}
                            className="btn btn-secondary btn-sm"
                          >
                            Cancel
                          </button>
                        </div>
                      </div>
                    ) : (
                      <>
                        <div className="flex justify-between items-start mb-2">
                          <div className="text-xs text-gray-500 dark:text-gray-400">
                            <span className="font-semibold text-gray-700 dark:text-gray-300">{note.created_by || 'Unknown'}</span>
                            <span className="mx-1">•</span>
                            <span>{new Date(note.created_at).toLocaleString('en-GB', { dateStyle: 'short', timeStyle: 'short' })}</span>
                            {note.edited_at && (
                              <span className="ms-1 text-amber-600 dark:text-amber-400">(edited)</span>
                            )}
                          </div>
                          <div className="flex items-center gap-1">
                            <button
                              onClick={() => handleEditNote(note)}
                              className="p-1 text-indigo-600 hover:text-indigo-800 dark:text-indigo-400 dark:hover:text-indigo-300"
                              title="Edit note"
                            >
                              <Edit className="h-4 w-4" />
                            </button>
                            <button
                              onClick={() => handleDeleteNote(note.id)}
                              className="p-1 text-red-600 hover:text-red-800 dark:text-red-400 dark:hover:text-red-300"
                              title="Delete note"
                            >
                              <Trash2 className="h-4 w-4" />
                            </button>
                          </div>
                        </div>
                        <p className="text-sm text-gray-800 dark:text-gray-200 whitespace-pre-wrap">
                          {note.content}
                        </p>
                      </>
                    )}
                  </div>
                ))
              )}
            </div>

            <div className="mt-6 pt-3 border-t border-gray-200 dark:border-gray-700 flex justify-end">
              <button
                onClick={closeNotesModal}
                className="btn btn-secondary"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Student Absence Report & Management Modal */}
      {isAbsenceModalOpen && absenceStudent && (
        <div className="modal-overlay">
          <div className="card max-w-2xl w-full p-6 relative">
            {/* Header */}
            <div className="flex justify-between items-center mb-4 border-b border-gray-200 dark:border-gray-700 pb-3">
              <div className="flex items-center gap-2">
                <CalendarX className="h-6 w-6 text-rose-500" />
                <div>
                  <h2 className="text-xl font-bold text-gray-900 dark:text-white">
                    {t('absenceReport')} — <span className="text-indigo-600 dark:text-indigo-400">{absenceStudent.name}</span>
                  </h2>
                  <p className="text-xs text-gray-500 dark:text-gray-400 flex items-center gap-2 mt-0.5">
                    <span>{t('totalAbsenceDays')}: <strong className="text-rose-600 dark:text-rose-400">{grandTotalAbsenceWeight} {t('weightedDays')}</strong> ({studentAbsencesList.length} records)</span>
                    <span className="text-gray-300 dark:text-gray-600">•</span>
                    <span>{t('totalExcuses')}: <strong className="text-amber-600 dark:text-amber-400">{studentExcusesList.length}</strong></span>
                  </p>
                </div>
              </div>
              <button
                onClick={closeAbsenceModal}
                className="text-gray-500 hover:text-gray-700 dark:text-gray-400 dark:hover:text-gray-200 transition-colors"
              >
                <X size={24} />
              </button>
            </div>

            {/* Modal Navigation Tabs */}
            <div className="flex border-b border-gray-200 dark:border-gray-700 mb-5">
              <button
                onClick={() => setActiveAbsenceTab('single')}
                className={`py-2 px-4 text-xs font-semibold border-b-2 flex items-center gap-1.5 transition-colors ${
                  activeAbsenceTab === 'single'
                    ? 'border-rose-600 text-rose-600 dark:border-rose-400 dark:text-rose-400'
                    : 'border-transparent text-gray-500 dark:text-gray-400 hover:text-gray-700 dark:hover:text-gray-300'
                }`}
              >
                <Calendar className="h-4 w-4" />
                {t('singleAbsenceTab')}
              </button>
              <button
                onClick={() => setActiveAbsenceTab('bulk')}
                className={`py-2 px-4 text-xs font-semibold border-b-2 flex items-center gap-1.5 transition-colors ${
                  activeAbsenceTab === 'bulk'
                    ? 'border-rose-600 text-rose-600 dark:border-rose-400 dark:text-rose-400'
                    : 'border-transparent text-gray-500 dark:text-gray-400 hover:text-gray-700 dark:hover:text-gray-300'
                }`}
              >
                <Layers className="h-4 w-4" />
                {t('bulkAbsenceTab')}
              </button>
              <button
                onClick={() => setActiveAbsenceTab('excuses')}
                className={`py-2 px-4 text-xs font-semibold border-b-2 flex items-center gap-1.5 transition-colors ${
                  activeAbsenceTab === 'excuses'
                    ? 'border-amber-600 text-amber-600 dark:border-amber-400 dark:text-amber-400'
                    : 'border-transparent text-gray-500 dark:text-gray-400 hover:text-gray-700 dark:hover:text-gray-300'
                }`}
              >
                <FileCheck className="h-4 w-4" />
                {t('excusesTab')} ({studentExcusesList.length})
              </button>
            </div>

            {absenceError && (
              <div className="mb-4 p-3 bg-red-100 dark:bg-red-900/30 border border-red-400 text-red-700 dark:text-red-300 rounded-lg text-sm">
                {absenceError}
              </div>
            )}

            {/* TAB 1: Single Day Absence Entry */}
            {activeAbsenceTab === 'single' && (
              <>
                <form onSubmit={handleAddAbsence} className="bg-gray-50 dark:bg-gray-700/50 p-4 rounded-xl border border-gray-200 dark:border-gray-700 mb-6 space-y-3">
                  <h3 className="text-sm font-semibold text-gray-800 dark:text-white flex items-center gap-1.5">
                    <Calendar className="h-4 w-4 text-indigo-500" />
                    {t('recordAbsence')}
                  </h3>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-medium text-gray-700 dark:text-gray-300 mb-1">
                        {t('absenceDate')}
                      </label>
                      <input
                        type="date"
                        required
                        value={newAbsenceDate}
                        onChange={(e) => setNewAbsenceDate(e.target.value)}
                        className="input"
                      />
                    </div>

                    <div>
                      <label className="block text-xs font-medium text-gray-700 dark:text-gray-300 mb-1">
                        {t('dayWeight')} ({t('dayWeightHint')})
                      </label>
                      <select
                        value={newAbsenceWeight}
                        onChange={(e) => setNewAbsenceWeight(parseFloat(e.target.value))}
                        className="input"
                      >
                        <option value={1.0}>1 Day (1.0)</option>
                        <option value={1.5}>1.5 Days (1.5)</option>
                        <option value={2.0}>2 Days (2.0)</option>
                        <option value={2.5}>2.5 Days (2.5)</option>
                        <option value={3.0}>3 Days (3.0)</option>
                      </select>
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-gray-700 dark:text-gray-300 mb-1">
                      {t('absenceReason')}
                    </label>
                    <input
                      type="text"
                      placeholder={t('absenceReasonPlaceholder')}
                      value={newAbsenceReason}
                      onChange={(e) => setNewAbsenceReason(e.target.value)}
                      className="input"
                    />
                  </div>

                  <div className="flex justify-end pt-1">
                    <button
                      type="submit"
                      className="btn btn-danger btn-sm"
                    >
                      {t('recordAbsence')}
                    </button>
                  </div>
                </form>
              </>
            )}

            {/* TAB 2: Bulk Monthly Absences Entry */}
            {activeAbsenceTab === 'bulk' && (
              <form onSubmit={handleAddBulkAbsences} className="bg-gray-50 dark:bg-gray-700/50 p-4 rounded-xl border border-gray-200 dark:border-gray-700 mb-6 space-y-4">
                <div className="flex justify-between items-center">
                  <h3 className="text-sm font-semibold text-gray-800 dark:text-white flex items-center gap-1.5">
                    <Layers className="h-4 w-4 text-rose-500" />
                    {t('bulkAbsenceTitle')}
                  </h3>
                  <span className="text-xs text-gray-500 dark:text-gray-400">
                    e.g. 4 days in June, 3 days in July
                  </span>
                </div>

                <div className="space-y-3">
                  {bulkRows.map((row, index) => (
                    <div key={index} className="p-3 bg-white dark:bg-gray-800 rounded-lg border border-gray-200 dark:border-gray-700 grid grid-cols-1 sm:grid-cols-12 gap-2 items-end">
                      <div className="sm:col-span-4">
                        <label className="block text-[11px] font-medium text-gray-600 dark:text-gray-400 mb-1">
                          {t('selectMonth')}
                        </label>
                        <input
                          type="month"
                          required
                          value={row.month}
                          onChange={(e) => {
                            const newRows = [...bulkRows];
                            newRows[index].month = e.target.value;
                            setBulkRows(newRows);
                          }}
                          className="input text-xs h-8"
                        />
                      </div>

                      <div className="sm:col-span-3">
                        <label className="block text-[11px] font-medium text-gray-600 dark:text-gray-400 mb-1">
                          {t('absentDaysCount')}
                        </label>
                        <input
                          type="number"
                          min="0.5"
                          step="0.5"
                          required
                          value={row.daysCount}
                          onChange={(e) => {
                            const newRows = [...bulkRows];
                            newRows[index].daysCount = parseFloat(e.target.value) || 0;
                            setBulkRows(newRows);
                          }}
                          className="input text-xs h-8"
                        />
                      </div>

                      <div className="sm:col-span-4">
                        <label className="block text-[11px] font-medium text-gray-600 dark:text-gray-400 mb-1">
                          {t('absenceReason')}
                        </label>
                        <input
                          type="text"
                          placeholder="Optional reason"
                          value={row.reason}
                          onChange={(e) => {
                            const newRows = [...bulkRows];
                            newRows[index].reason = e.target.value;
                            setBulkRows(newRows);
                          }}
                          className="input text-xs h-8"
                        />
                      </div>

                      <div className="sm:col-span-1 flex justify-end">
                        {bulkRows.length > 1 && (
                          <button
                            type="button"
                            onClick={() => setBulkRows(bulkRows.filter((_, i) => i !== index))}
                            className="p-2 text-red-500 hover:text-red-700 dark:hover:text-red-300"
                            title={t('removeRow')}
                          >
                            <Trash2 className="h-4 w-4" />
                          </button>
                        )}
                      </div>
                    </div>
                  ))}
                </div>

                <div className="flex justify-between items-center pt-2">
                  <button
                    type="button"
                    onClick={() => {
                      const currentMonth = new Date().toISOString().slice(0, 7);
                      setBulkRows([...bulkRows, { month: currentMonth, daysCount: 1, reason: '' }]);
                    }}
                    className="px-3 py-1.5 text-xs font-semibold text-indigo-600 dark:text-indigo-400 bg-indigo-50 dark:bg-indigo-950/40 border border-indigo-200 dark:border-indigo-800 rounded-lg hover:bg-indigo-100 transition-colors"
                  >
                    {t('addMonthRow')}
                  </button>

                  <button
                    type="submit"
                    disabled={isSubmittingBulk}
                    className="btn btn-danger btn-sm"
                  >
                    {isSubmittingBulk ? t('loading') : t('recordBulkAbsences')}
                  </button>
                </div>
              </form>
            )}

            {/* TAB 3: Absence Excuses */}
            {activeAbsenceTab === 'excuses' && (
              <div className="space-y-6 mb-6">
                {/* Submit New Excuse Form */}
                <form onSubmit={handleAddExcuse} className="bg-amber-50/60 dark:bg-amber-950/20 p-4 rounded-xl border border-amber-200 dark:border-amber-900/50 space-y-3">
                  <h3 className="text-sm font-semibold text-gray-800 dark:text-white flex items-center gap-1.5">
                    <FileCheck className="h-4 w-4 text-amber-500" />
                    {t('recordExcuse')}
                  </h3>

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    <div>
                      <label className="block text-xs font-medium text-gray-700 dark:text-gray-300 mb-1">
                        {t('absenceDateForExcuse')} *
                      </label>
                      <input
                        type="date"
                        required
                        value={newExcuseAbsenceDate}
                        onChange={(e) => setNewExcuseAbsenceDate(e.target.value)}
                        className="input"
                      />
                    </div>

                    <div>
                      <label className="block text-xs font-medium text-gray-700 dark:text-gray-300 mb-1">
                        {t('reportedDateForExcuse')} *
                      </label>
                      <input
                        type="date"
                        required
                        value={newExcuseReportedDate}
                        onChange={(e) => setNewExcuseReportedDate(e.target.value)}
                        className="input"
                      />
                    </div>

                    <div>
                      <label className="block text-xs font-medium text-gray-700 dark:text-gray-300 mb-1">
                        {t('excuseStatus')}
                      </label>
                      <select
                        value={newExcuseStatus}
                        onChange={(e) => setNewExcuseStatus(e.target.value as any)}
                        className="input"
                      >
                        <option value="pending">{t('excusePending')}</option>
                        <option value="approved">{t('excuseApproved')}</option>
                        <option value="rejected">{t('excuseRejected')}</option>
                      </select>
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-gray-700 dark:text-gray-300 mb-1">
                      {t('excuseDetails')} *
                    </label>
                    <textarea
                      required
                      rows={2}
                      placeholder={t('excuseDetailsPlaceholder')}
                      value={newExcuseText}
                      onChange={(e) => setNewExcuseText(e.target.value)}
                      className="input"
                    />
                  </div>

                  <div className="flex justify-end pt-1">
                    <button
                      type="submit"
                      className="px-4 py-2 bg-amber-600 hover:bg-amber-700 text-white text-xs font-semibold rounded-lg shadow transition-colors"
                    >
                      {t('recordExcuse')}
                    </button>
                  </div>
                </form>

                {/* Excuses Log List */}
                <div>
                  <h3 className="text-xs font-bold text-gray-500 dark:text-gray-400 uppercase tracking-wider mb-2">
                    {t('excusesTitle')}
                  </h3>

                  <div className="space-y-2 max-h-56 overflow-y-auto pe-1">
                    {excuseLoading ? (
                      <div className="text-center py-6 text-gray-500 dark:text-gray-400 text-sm">
                        {t('loading')}
                      </div>
                    ) : studentExcusesList.length === 0 ? (
                      <div className="text-center py-6 text-gray-500 dark:text-gray-400 border border-dashed border-gray-300 dark:border-gray-700 rounded-xl text-sm">
                        {t('noExcusesRecorded')}
                      </div>
                    ) : (
                      studentExcusesList.map((excuse) => (
                        <div
                          key={excuse.id}
                          className="p-3 bg-gray-50 dark:bg-gray-700/50 rounded-xl border border-gray-200 dark:border-gray-700 space-y-2"
                        >
                          <div className="flex justify-between items-start">
                            <div className="space-y-1">
                              <div className="flex items-center gap-2 flex-wrap">
                                <span className="text-xs font-semibold text-gray-800 dark:text-white">
                                  Absent: <strong>{new Date(excuse.absence_date).toLocaleDateString(language === 'ar' ? 'ar-EG' : 'en-GB')}</strong>
                                </span>
                                <span className="text-xs text-gray-400">•</span>
                                <span className="text-xs text-gray-500 dark:text-gray-400">
                                  Reported: {new Date(excuse.reported_date).toLocaleDateString(language === 'ar' ? 'ar-EG' : 'en-GB')}
                                </span>
                              </div>
                            </div>

                            <div className="flex items-center gap-2">
                              {/* Status badge / selector */}
                              <select
                                value={excuse.status}
                                onChange={(e) => handleUpdateExcuseStatus(excuse.id, e.target.value as any)}
                                className={`text-xs font-bold px-2 py-0.5 rounded-full border cursor-pointer ${
                                  excuse.status === 'approved'
                                    ? 'bg-emerald-100 text-emerald-800 border-emerald-300 dark:bg-emerald-950/60 dark:text-emerald-300 dark:border-emerald-800'
                                    : excuse.status === 'rejected'
                                    ? 'bg-rose-100 text-rose-800 border-rose-300 dark:bg-rose-950/60 dark:text-rose-300 dark:border-rose-800'
                                    : 'bg-amber-100 text-amber-800 border-amber-300 dark:bg-amber-950/60 dark:text-amber-300 dark:border-amber-800'
                                }`}
                              >
                                <option value="pending">{t('excusePending')}</option>
                                <option value="approved">{t('excuseApproved')}</option>
                                <option value="rejected">{t('excuseRejected')}</option>
                              </select>

                              <button
                                onClick={() => handleDeleteExcuse(excuse.id)}
                                className="p-1 text-red-500 hover:text-red-700 dark:hover:text-red-300 rounded transition-colors"
                                title={t('delete')}
                              >
                                <Trash2 className="h-4 w-4" />
                              </button>
                            </div>
                          </div>

                          <p className="text-xs text-gray-800 dark:text-gray-200 bg-white dark:bg-gray-800 p-2.5 rounded-lg border border-gray-100 dark:border-gray-700/60 whitespace-pre-wrap">
                            {excuse.excuse}
                          </p>
                        </div>
                      ))
                    )}
                  </div>
                </div>
              </div>
            )}

            {/* Monthly Summary Section (visible on single and bulk tabs) */}
            {activeAbsenceTab !== 'excuses' && monthlyAbsenceSummary.length > 0 && (
              <div className="mb-6">
                <h3 className="text-xs font-bold text-gray-500 dark:text-gray-400 uppercase tracking-wider mb-2">
                  {t('monthlySummary')}
                </h3>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {monthlyAbsenceSummary.map((m) => (
                    <div
                      key={m.monthKey}
                      className="flex justify-between items-center p-3 bg-rose-50/70 dark:bg-rose-950/30 border border-rose-200 dark:border-rose-900/50 rounded-xl"
                    >
                      <span className="text-sm font-medium text-gray-800 dark:text-gray-200">{m.monthName}</span>
                      <span className="text-xs font-bold text-rose-700 dark:text-rose-400 bg-rose-100 dark:bg-rose-900/60 px-2.5 py-1 rounded-full">
                        {m.totalWeight} {t('weightedDays')} ({m.count} records)
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Absence Records Log List (visible on single and bulk tabs) */}
            {activeAbsenceTab !== 'excuses' && (
              <div>
                <h3 className="text-xs font-bold text-gray-500 dark:text-gray-400 uppercase tracking-wider mb-2">
                  Absence Log
                </h3>

                <div className="space-y-2 max-h-60 overflow-y-auto pe-1">
                  {absenceLoading ? (
                    <div className="text-center py-6 text-gray-500 dark:text-gray-400 text-sm">
                      {t('loading')}
                    </div>
                  ) : studentAbsencesList.length === 0 ? (
                    <div className="text-center py-6 text-gray-500 dark:text-gray-400 border border-dashed border-gray-300 dark:border-gray-700 rounded-xl text-sm">
                      {t('noAbsencesRecorded')}
                    </div>
                  ) : (
                    studentAbsencesList.map((record) => (
                      <div
                        key={record.id}
                        className="flex justify-between items-center p-3 bg-gray-50 dark:bg-gray-700/50 rounded-xl border border-gray-200 dark:border-gray-700"
                      >
                        <div className="space-y-0.5">
                          <div className="flex items-center gap-2">
                            <span className="text-sm font-semibold text-gray-800 dark:text-white">
                              {new Date(record.date).toLocaleDateString(language === 'ar' ? 'ar-EG' : 'en-GB')}
                            </span>
                            <span className="text-xs font-bold px-2 py-0.5 bg-rose-100 dark:bg-rose-900/60 text-rose-700 dark:text-rose-300 rounded-full">
                              {record.weight} Day{record.weight > 1 ? 's' : ''}
                            </span>
                          </div>
                          {record.reason && (
                            <p className="text-xs text-gray-600 dark:text-gray-300">
                              <strong>Reason:</strong> {record.reason}
                            </p>
                          )}
                        </div>

                        <button
                          onClick={() => handleDeleteAbsence(record.id)}
                          className="p-1.5 text-red-500 hover:text-red-700 dark:hover:text-red-300 hover:bg-red-50 dark:hover:bg-red-900/30 rounded-lg transition-colors"
                          title={t('delete')}
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </div>
                    ))
                  )}
                </div>
              </div>
            )}

            <div className="mt-6 pt-3 border-t border-gray-200 dark:border-gray-700 flex justify-end">
              <button
                onClick={closeAbsenceModal}
                className="btn btn-secondary"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}

      <StudentShareLinkModal
        isOpen={isShareModalOpen}
        onClose={() => setIsShareModalOpen(false)}
        classYears={classYears}
        initialClassYearId={selectedClassYearFilter === 'all' ? null : selectedClassYearFilter}
      />
    </div>
  );
}
