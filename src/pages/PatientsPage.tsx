import React, { useState, useEffect, useMemo, useContext } from 'react';
import { DentalChartPicker } from '../components/DentalChartPicker';
import { AuthContext } from '../context/AuthContext';
import PatientTreatmentsList from '../components/PatientTreatmentsList';
import EditPatientTreatments from '../components/EditPatientTreatments';
import { Plus, Search, X, Edit, Trash2, RotateCcw, Info, ArrowUp, ArrowDown, ArrowUpDown, CheckCircle2, Columns3, FileText, Play, SlidersHorizontal, Undo2, UserRound } from 'lucide-react';
import { useSearchParams } from 'react-router-dom';
import { supabase } from '../lib/supabase';
import type { Patient, Student, Treatment, ToothClass, ClassYear, WorkingDays } from '../types';
import Swal from '../lib/swal';

import { handlePatientStatusChange, syncStudentWorkload, fetchPatientLimits, canTakePatient, type PatientLimits } from '../utils/studentUtils';
import { fetchAll } from '../lib/fetchAll';
import { formatDay, monthRange, storedToLocalDate, toLocalISOMonth } from '../lib/dates';
import { Avatar, CountDot, EmptyState, Field, Modal, PageHeader, Pagination, PatientStatusBadge, SearchInput, Segmented, TableSkeleton } from '../components/ui';
import { useLanguage } from '../context/LanguageContext';

// If you have a type for patient notes, use it here. Otherwise, fallback to any.
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type PatientNote = any;

export function PatientsPage() {
  const { t, tr, language } = useLanguage();
  const [patients, setPatients] = useState<Patient[]>([]);
  const { user, organizationId } = useContext(AuthContext)!;
  const [searchParams, setSearchParams] = useSearchParams();
  const [limits, setLimits] = useState<PatientLimits>({ global: 2, perStudent: {} });
  const [isNotesModalOpen, setIsNotesModalOpen] = useState(false);
  const [notes, setNotes] = useState<PatientNote[]>([]);
  const [notesLoading, setNotesLoading] = useState(false);
  const [notesError, setNotesError] = useState<string>('');
  const [newNote, setNewNote] = useState('');
  const [notesPatient, setNotesPatient] = useState<Patient | null>(null);
  const [editingNoteId, setEditingNoteId] = useState<string | null>(null);
  const [editingContent, setEditingContent] = useState('');
  // Track patients with notes
  const [patientsWithNotes, setPatientsWithNotes] = useState<Set<string>>(new Set());

  const handleEditNote = (note: PatientNote) => {
    setEditingNoteId(note.id);
    setEditingContent(note.content);
  };

  const handleSaveEditNote = async (noteId: string) => {
    setNotesError('');
    try {
      const now = new Date().toISOString();
      const { error } = await supabase
        .from('patient_notes')
        .update({ content: editingContent, edited_at: now })
        .eq('id', noteId);
      if (error) throw error;
      setNotes(notes.map(n => n.id === noteId ? { ...n, content: editingContent, edited_at: now } : n));
      setEditingNoteId(null);
      setEditingContent('');
    } catch {
      setNotesError('Failed to update note');
    }
  };


  const handleCancelEdit = () => {
    setEditingNoteId(null);
    setEditingContent('');
  };

  // Fetch notes for a patient
  const openNotesModal = async (patient: Patient) => {
    setNotesPatient(patient);
    setIsNotesModalOpen(true);
    setNotesLoading(true);
    setNotesError('');
    try {
      const { data, error } = await supabase
        .from('patient_notes')
        .select('*')
        .eq('patient_id', patient.id)
        .order('created_at', { ascending: false });
      if (error) throw error;
      setNotes(data || []);
    } catch {
      setNotesError('Failed to load notes');
    } finally {
      setNotesLoading(false);
    }
  }

  const closeNotesModal = () => {
    setIsNotesModalOpen(false);
    setNotes([]);
    setNewNote('');
    setNotesPatient(null);
    setNotesError('');
  };

  const handleAddNote = async () => {
    if (!newNote.trim() || !notesPatient) return;
    setNotesError('');
    try {
      const { error, data } = await supabase
        .from('patient_notes')
        .insert({
          patient_id: notesPatient.id,
          content: newNote,
          created_by: user?.user_metadata?.name || user?.user_metadata?.username || user?.email || 'Unknown',
        })
        .select()
        .single();
      if (error) throw error;
      setNotes([data, ...notes]);
      setNewNote('');

      // Update patientsWithNotes
      setPatientsWithNotes(prev => new Set(prev).add(notesPatient.id));
    } catch {
      setNotesError('Failed to add note');
    }
  };

  const handleDeleteNote = async (noteId: string) => {
    setNotesError('');
    try {
      const { error } = await supabase
        .from('patient_notes')
        .delete()
        .eq('id', noteId);
      if (error) throw error;

      const updatedNotes = notes.filter(n => n.id !== noteId);
      setNotes(updatedNotes);

      // If this was the last note for this patient, update patientsWithNotes
      if (updatedNotes.length === 0 && notesPatient) {
        const newSet = new Set(patientsWithNotes);
        newSet.delete(notesPatient.id);
        setPatientsWithNotes(newSet);
      }
    } catch {
      setNotesError('Failed to delete note');
    }
  };

  const [students, setStudents] = useState<Student[]>([]);
  const [treatments, setTreatments] = useState<Treatment[]>([]);
  const [toothClasses, setToothClasses] = useState<ToothClass[]>([]);
  const [classYears, setClassYears] = useState<ClassYear[]>([]);
  const [workingDays, setWorkingDays] = useState<WorkingDays[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchTerm, setSearchTerm] = useState('');
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [error, setError] = useState('');
  const [editPatient, setEditPatient] = useState<Patient | null>(null);
  const [isInfoModalOpen, setIsInfoModalOpen] = useState(false);
  const [selectedPatient, setSelectedPatient] = useState<Patient | null>(null);
  const [isFilterModalOpen, setIsFilterModalOpen] = useState(false);
  const [studentSearchTerm, setStudentSearchTerm] = useState('');
  const [isStudentDropdownOpen, setIsStudentDropdownOpen] = useState(false);
  const [isDeliberateSubmit, setIsDeliberateSubmit] = useState(false);
  const [dateRange, setDateRange] = useState<{ start: string; end: string }>({ start: '', end: '' });

  // Column visibility state
  const [selectedColumns, setSelectedColumns] = useState<string[]>([
    'name', 'doctor', 'treatment', 'tooth_number', 'start_date', 'end_date', 'status'
  ]);

  const availableColumns = [
    { id: 'ticket', label: 'Ticket' },
    { id: 'name', label: 'Name' },
    { id: 'mobile', label: 'Mobile' },
    { id: 'doctor', label: 'Doctor' },
    { id: 'class_year', label: 'Class Year' },
    { id: 'treatment', label: 'Treatment' },
    { id: 'tooth_number', label: 'Tooth Number' },
    { id: 'tooth_class', label: 'Tooth Class' },
    { id: 'start_date', label: 'Start Date' },
    { id: 'end_date', label: 'End Date' },
    { id: 'status', label: 'Status' },
    { id: 'age', label: 'Age' }
  ];

  // Initialize state for new patient
  const getDefaultClassYearId = () => {
    // Try to get the class year filter from localStorage that was set in StudentsPage
    const storedClassYearFilter = localStorage.getItem('studentClassYearFilter');

    // If it exists and is not 'all', use it
    if (storedClassYearFilter && storedClassYearFilter !== 'all') {
      return storedClassYearFilter;
    }

    // Otherwise, fall back to the previous logic for default class year
    const now = new Date();
    const currentYear = now.getFullYear();
    const nextYear = currentYear + 1;
    const range = `${currentYear}-${nextYear}`;
    const match = classYears.find(cy => cy.year_range === range);
    return match ? match.id : '';
  };

  const [newPatient, setNewPatient] = useState<Omit<Patient, 'id' | 'created_at' | 'start_date' | 'end_date' | 'student' | 'payment'> & { age?: number, working_days_id?: string, payment?: 'free' | 'economical' | 'unknown' | null }>({
    ticket_number: '',
    name: '',
    mobile: null,
    class_year_id: getDefaultClassYearId(),
    working_days_id: '',
    student_id: '',
    status: 'in_progress',
    age: undefined,
    treatment_id: '',
    tooth_number: '',
    tooth_class_id: '',
    payment: undefined
  });

  const [toothTreatments, setToothTreatments] = useState<{
    treatment_id: string;
    tooth_number: string;
    tooth_class_id: string;
  }[]>([{ treatment_id: '', tooth_number: '', tooth_class_id: '' }]);

  // Modal state for dental chart picker per treatment row
  const [toothChartModal, setToothChartModal] = useState<{ open: boolean; idx: number | null }>({ open: false, idx: null });

  const addToothTreatment = () => {
    setToothTreatments([...toothTreatments, { treatment_id: '', tooth_number: '', tooth_class_id: '' }]);
  };

  const removeToothTreatment = (idx: number) => {
    if (toothTreatments.length > 1) {
      setToothTreatments(tts => tts.filter((_, i) => i !== idx));
    } else {
      Swal.fire({ icon: 'info', text: tr('A patient needs at least one treatment.', 'يجب أن يكون للمريض علاج واحد على الأقل.') });
    }
  };

  const updateToothTreatment = (idx: number, field: string, value: string) => {
    setToothTreatments(tts => tts.map((tt, i) => i === idx ? { ...tt, [field]: value } : tt));
  };

  useEffect(() => {
    fetchData();
    fetchWorkingDays();
    fetchPatientsWithNotes();
  }, []);

  // Fetch patients with notes
  async function fetchPatientsWithNotes() {
    try {
      const { data, error } = await supabase
        .from('patient_notes')
        .select('patient_id')
        .order('created_at', { ascending: false });

      if (error) throw error;

      // Create a Set of patient IDs that have notes
      const patientIdsWithNotes = new Set(data.map(note => note.patient_id));
      setPatientsWithNotes(patientIdsWithNotes);
    } catch {
      // error already logged
    }
  }

  async function fetchData() {
    try {
      const [
        patientsResult,
        studentsResult,
        treatmentsResult,
        toothClassesResult,
        classYearsResult,
        lim,
      ] = await Promise.all([
        // Read every row: Supabase stops at 1,000 per request.
        fetchAll<Patient>((from, to) => {
          // patients has no organization_id column in the live database, so it is not filtered by clinic here.
          const q = supabase.from('patients').select('*, student:student_id(id, name)');
          return q.order('created_at', { ascending: false }).order('id').range(from, to);
        }),
        fetchAll<Student>((from, to) => {
          let q = supabase.from('students').select('*');
          if (organizationId) q = q.eq('organization_id', organizationId);
          return q.order('name').order('id').range(from, to);
        }),
        supabase.from('treatments').select('*').order('name'),
        supabase.from('tooth_classes').select('*').order('name'),
        supabase.from('class_years').select('*').order('year_range'),
        fetchPatientLimits(),
      ]);

      if (patientsResult.error) throw patientsResult.error;
      if (studentsResult.error) throw studentsResult.error;
      if (treatmentsResult.error) throw treatmentsResult.error;
      if (toothClassesResult.error) throw toothClassesResult.error;
      if (classYearsResult.error) throw classYearsResult.error;

      setLimits(lim);
      setPatients(patientsResult.data || []);
      setStudents(studentsResult.data || []);
      setTreatments(treatmentsResult.data || []);
      setToothClasses(toothClassesResult.data || []);
      setClassYears(classYearsResult.data || []);
    } catch {
      // error already logged
    } finally {
      setLoading(false);
    }
  }

  async function fetchWorkingDays() {
    try {
      const { data, error } = await supabase.from('working_days').select('*');
      if (error) throw error;
      setWorkingDays(data || []);
    } catch {
      // error already logged
    }
  }

  async function handleAddPatient(e: React.FormEvent) {
    e.preventDefault();
    setError('');

    // Validate required fields
    if (!newPatient.ticket_number) {
      await Swal.fire({
        icon: 'error',
        title: 'Missing Field',
        text: 'Ticket number is required',
        confirmButtonColor: '#4f46e5',
      });
      return;
    }

    if (!newPatient.name) {
      await Swal.fire({
        icon: 'error',
        title: 'Missing Field',
        text: 'Patient name is required',
        confirmButtonColor: '#4f46e5',
      });
      return;
    }

    if (!newPatient.class_year_id) {
      await Swal.fire({
        icon: 'error',
        title: 'Missing Field',
        text: 'Class year is required',
        confirmButtonColor: '#4f46e5',
      });
      return;
    }

    if (!newPatient.student_id) {
      await Swal.fire({
        icon: 'error',
        title: 'Missing Field',
        text: 'Please assign a student',
        confirmButtonColor: '#4f46e5',
      });
      return;
    }

    // Validate tooth treatments
    for (let i = 0; i < toothTreatments.length; i++) {
      const tt = toothTreatments[i];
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
    if (newPatient.mobile && newPatient.mobile.length !== 11) {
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
      .eq('ticket_number', newPatient.ticket_number)
      .maybeSingle();

    if (ticketError) {
      console.error('Error checking ticket number:', ticketError);
      await Swal.fire({
        icon: 'error',
        title: 'Error',
        text: 'Failed to check ticket number',
        confirmButtonColor: '#4f46e5',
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
      // Insert the new patient
      // Use the first tooth treatment for the main patient fields
      const mainTreatment = toothTreatments[0];
      const { data: patientInsertData, error: insertError } = await supabase
        .from('patients')
        .insert([{
          ...newPatient,
          working_days_id: newPatient.working_days_id || null,
          // A patient starting treatment today needs a start date, or the
          // date filters and reports never find them.
          start_date: newPatient.status === 'in_progress' ? new Date().toISOString() : null,
          age: newPatient.age ?? null,
          treatment_id: mainTreatment.treatment_id,
          tooth_number: mainTreatment.tooth_number,
          tooth_class_id: mainTreatment.tooth_class_id
        }])
        .select('id')
        .maybeSingle();
      if (insertError) throw insertError;
      const patientId = patientInsertData?.id;
      // Insert tooth treatments
      for (const tt of toothTreatments) {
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
      // Recount the student's workload from their patients.
      await syncStudentWorkload([newPatient.student_id], limits);
      fetchData();
      setIsModalOpen(false);
      setNewPatient({
        ticket_number: '',
        name: '',
        mobile: null,
        class_year_id: getDefaultClassYearId(),
        working_days_id: '',
        student_id: '',
        status: 'in_progress',
        age: undefined,
        treatment_id: '',
        tooth_number: '',
        tooth_class_id: '',
        payment: undefined
      });
      setToothTreatments([{ treatment_id: '', tooth_number: '', tooth_class_id: '' }]);
      setStudentSearchTerm('');

      // Show success message
      Swal.fire({
        title: 'Success!',
        text: 'Patient added successfully',
        icon: 'success',
        confirmButtonColor: '#4f46e5',
        timer: 2000
      });
    } catch {
      setError('Failed to add patient');

      // Show error message
      Swal.fire({
        title: 'Error!',
        text: 'Failed to add patient',
        icon: 'error',
        confirmButtonColor: '#4f46e5'
      });
    }
  }

  const handleStatusChange = async (patientId: string, newStatus: string) => {
    try {
      const patient = patients.find(p => p.id === patientId);
      if (!patient) return;

      await handlePatientStatusChange(patientId, newStatus, patient);
      // Student counters changed on the server; refresh them in the background.
      fetchData();

      // Update the local state
      setPatients(prevPatients =>
        prevPatients.map(p => {
          if (p.id === patientId) {
            let updates: any = { status: newStatus };
            if (newStatus === 'in_progress') {
              updates.start_date = p.start_date || new Date().toISOString();
              updates.end_date = null; // <-- always clear end_date when in_progress
            } else if (newStatus === 'pending') {
              updates.start_date = null;
            }
            if (newStatus === 'completed') {
              updates.end_date = new Date().toISOString();
            }
            return { ...p, ...updates };
          }
          return p;
        })
      );

      // Show success message
      Swal.fire({
        title: 'Success!',
        text: `${tr('Status changed to', 'تم تغيير الحالة إلى')} ${t(newStatus)}`,
        icon: 'success',
        confirmButtonColor: '#4f46e5',
        timer: 2000
      });
    } catch (error) {
      console.error('Error updating patient status:', error);
      Swal.fire({
        title: 'Error!',
        text: 'Failed to update patient status',
        icon: 'error',
        confirmButtonColor: '#4f46e5'
      });
    }
  };

  const openEditModal = (patient: Patient) => {
    setEditPatient(patient);
  };

  async function handleEditPatient(e: React.FormEvent) {
    e.preventDefault();

    // Only process the form if it was deliberately submitted
    if (!isDeliberateSubmit) {
      return;
    }

    // Reset the flag
    setIsDeliberateSubmit(false);

    if (!editPatient) return;

    try {
      // Find the original patient data to compare changes
      const originalPatient = patients.find(p => p.id === editPatient.id);
      if (!originalPatient) throw new Error('Patient not found');

      const previousStatus = originalPatient.status;
      const previousStudentId = originalPatient.student_id;

      // First update the patient
                const { error } = await supabase
                  .from('patients')
                  .update({
                    ticket_number: editPatient.ticket_number,
                    name: editPatient.name,
                    mobile: editPatient.mobile,
                    class_year_id: editPatient.class_year_id,
                    student_id: editPatient.student_id,
                    start_date: editPatient.status === 'in_progress' && !editPatient.start_date ? new Date().toISOString() : editPatient.start_date,
                    end_date: editPatient.status === 'completed' ? (editPatient.end_date || new Date().toISOString()) : editPatient.status === 'in_progress' || editPatient.status === 'pending' ? null : editPatient.end_date,
                    status: editPatient.status,
                    age: editPatient.age,
                    payment: editPatient.payment
                  })
                  .eq('id', editPatient.id);

      if (error) throw error;

      // Recount both the old and the new student; the counters were never
      // decremented before, so students stayed "full" after edits.
      await syncStudentWorkload([previousStudentId, editPatient.student_id], limits);

      fetchData(); // Refresh the data

      // Show success message and close the form after success
      Swal.fire({
        title: 'Success!',
        text: 'Patient updated successfully',
        icon: 'success',
        confirmButtonColor: '#4f46e5',
        timer: 2000
      }).then(() => {
        // Close the edit form
        setEditPatient(null);
      });
    } catch {
      setError('Failed to update patient');

      // Show error message
      Swal.fire({
        title: 'Error!',
        text: 'Failed to update patient',
        icon: 'error',
        confirmButtonColor: '#4f46e5'
      });
    }
  }

  async function handleDeletePatient(patientId: string) {
    // Use SweetAlert for confirmation instead of window.confirm
    const result = await Swal.fire({
      title: 'Are you sure?',
      text: "You won't be able to revert this!",
      icon: 'warning',
      showCancelButton: true,
      confirmButtonColor: '#3085d6',
      cancelButtonColor: '#d33',
      confirmButtonText: 'Yes, delete it!'
    });

    if (!result.isConfirmed) return;

    try {
      // 1. Fetch the patient to get the student_id
      const { data: patient, error: fetchError } = await supabase
        .from('patients')
        .select('student_id')
        .eq('id', patientId)
        .single();
      if (fetchError) throw fetchError;

      // 2. Delete the patient
      const { error: deleteError } = await supabase
        .from('patients')
        .delete()
        .eq('id', patientId);
      if (deleteError) throw deleteError;

      // 3. Recount the student's workload
      await syncStudentWorkload([patient?.student_id], limits);

      fetchData();

      // Show success message
      Swal.fire({
        title: 'Deleted!',
        text: 'Patient has been deleted successfully.',
        icon: 'success',
        confirmButtonColor: '#4f46e5',
        timer: 2000
      });
    } catch {
      setError('Failed to delete patient');

      // Show error message
      Swal.fire({
        title: 'Error!',
        text: 'Failed to delete patient',
        icon: 'error',
        confirmButtonColor: '#4f46e5'
      });
    }
  }

  // Add filter states
  // Empty array = every status.
  const [statusFilter, setStatusFilter] = useState<string[]>(() => {
    // ?status=pending|in_progress|completed (comma-separated allowed); "all" or nothing valid → all.
    const fromUrl = searchParams.get('status');
    if (!fromUrl) return ['pending', 'in_progress'];
    const known = fromUrl.split(',').filter((v) => ['pending', 'in_progress', 'completed'].includes(v));
    return known;
  });
  const [classYearFilter, setClassYearFilter] = useState('all');
  const [workingDaysFilter, setWorkingDaysFilter] = useState('all');
  const [treatmentFilter, setTreatmentFilter] = useState('all');

  // Update filteredPatients to apply filters
  const filteredPatients = useMemo(() => {
    return patients.filter(patient => {
      // Date range filter (already present)
      // Compare calendar days in local time, both ends inclusive. Comparing the
      // raw timestamp string dropped every patient on the last day.
      if (dateRange.start || dateRange.end) {
        const day = storedToLocalDate(patient.start_date);
        if (!day) return false;
        if (dateRange.start && day < dateRange.start) return false;
        if (dateRange.end && day > dateRange.end) return false;
      }
      // Status filter
      if (statusFilter.length > 0 && !statusFilter.includes(patient.status)) return false;
      // Class year filter
      if (classYearFilter !== 'all' && patient.class_year_id !== classYearFilter) return false;
      // Working days filter
      if (workingDaysFilter !== 'all') {
        const student = students.find(s => s.id === patient.student_id);
        if (!student || student.working_days_id !== workingDaysFilter) return false;
      }
      // Treatment filter
      if (treatmentFilter !== 'all' && patient.treatment_id !== treatmentFilter) return false;
      // Search filter
      const searchTermLower = searchTerm.toLowerCase();
      return (
        patient.name.toLowerCase().includes(searchTermLower) ||
        String(patient.ticket_number || '').includes(searchTerm) ||
        (patient.mobile && patient.mobile.includes(searchTerm)) ||
        (patient.student?.name && patient.student.name.toLowerCase().includes(searchTermLower))
      );
    });
  }, [patients, searchTerm, dateRange, statusFilter, classYearFilter, workingDaysFilter, treatmentFilter, students]);

  // Filter students based on class year and search term
  const filteredStudents = useMemo(() => {
    let filtered = students;
    // Registered and under their own patient limit (not just "is_available",
    // which ignored limits above one).
    filtered = filtered.filter(student => canTakePatient(student, limits));
    if (newPatient.class_year_id) {
      filtered = filtered.filter(student => student.class_year_id === newPatient.class_year_id);
    }
    if (newPatient.working_days_id) {
      filtered = filtered.filter(student => student.working_days_id === newPatient.working_days_id);
    }
    if (studentSearchTerm) {
      const searchTermLower = studentSearchTerm.toLowerCase();
      filtered = filtered.filter(student =>
        student.name.toLowerCase().includes(searchTermLower) ||
        (student.mobile && student.mobile.toLowerCase().includes(searchTermLower))
      );
    }
    return filtered;
  }, [students, newPatient.class_year_id, newPatient.working_days_id, studentSearchTerm, limits]);

  const openInfoModal = (patient: Patient) => {
    setSelectedPatient(patient);
    setIsInfoModalOpen(true);
  };

  const [isFiltersModalOpen, setIsFiltersModalOpen] = useState(false);

  // Add state for sorting
  const [sortConfig, setSortConfig] = useState<{column: string | null, direction: 'asc' | 'desc' | null}>({
    column: null,
    direction: null
  });

  // Pagination state for desktop
  const [currentPage, setCurrentPage] = useState(1);
  const [rowsPerPage, setRowsPerPage] = useState(10); // desktop default 10
  const totalPages = Math.max(1, Math.ceil(filteredPatients.length / rowsPerPage));

  const sortedPatients = useMemo(() => {
    const { column, direction } = sortConfig;
    if (!column || !direction) return filteredPatients;
    const dir = direction === 'asc' ? 1 : -1;
    const value = (p: Patient): string | number => {
      switch (column) {
        case 'doctor': return p.student?.name || '';
        case 'treatment': return treatments.find(x => x.id === p.treatment_id)?.name || '';
        case 'age': return p.age ?? -1;
        default: return String((p as unknown as Record<string, unknown>)[column] ?? '');
      }
    };
    return [...filteredPatients].sort((a, b) => {
      const x = value(a), y = value(b);
      // Empty dates always sink to the bottom.
      if (x === '' && y !== '') return 1;
      if (y === '' && x !== '') return -1;
      if (typeof x === 'number' && typeof y === 'number') return (x - y) * dir;
      return String(x).localeCompare(String(y), language === 'ar' ? 'ar' : 'en', { numeric: true }) * dir;
    });
  }, [filteredPatients, sortConfig, treatments, language]);

  const handleSort = (column: string) =>
    setSortConfig((c) => ({
      column,
      direction: c.column !== column ? 'asc' : c.direction === 'asc' ? 'desc' : c.direction === 'desc' ? null : 'asc',
    }));

  // Use sortedPatients instead of filteredPatients for rendering
  const paginatedPatients = useMemo(() => {
    const start = (currentPage - 1) * rowsPerPage;
    return sortedPatients.slice(start, start + rowsPerPage);
  }, [sortedPatients, currentPage, rowsPerPage]);
  useEffect(() => { setCurrentPage(1); }, [filteredPatients, rowsPerPage]);

  // State for month filter
  const [monthFilter, setMonthFilter] = useState('');

  // A picked month fills the date range (any year, not just the current one).
  useEffect(() => {
    if (monthFilter) setDateRange(monthRange(monthFilter));
  }, [monthFilter]);

  // Deep links from the dashboard: ?new=1 opens the form.
  useEffect(() => {
    if (searchParams.get('new') === '1') {
      setIsModalOpen(true);
      setSearchParams({}, { replace: true });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const statusPresets: Array<{ value: string; label: string; statuses: string[] }> = [
    { value: 'active', label: tr('Active', 'النشطة'), statuses: ['pending', 'in_progress'] },
    { value: 'pending', label: t('pending'), statuses: ['pending'] },
    { value: 'in_progress', label: t('in_progress'), statuses: ['in_progress'] },
    { value: 'completed', label: t('completed'), statuses: ['completed'] },
    { value: 'all', label: t('All'), statuses: [] },
  ];
  const statusKey = [...statusFilter].sort().join(',');
  const currentPreset = statusPresets.find((p) => [...p.statuses].sort().join(',') === statusKey)?.value || 'custom';
  const countFor = (statuses: string[]) => (statuses.length === 0 ? patients.length : patients.filter((p) => statuses.includes(p.status)).length);

  // The last 18 months, newest first.
  const monthOptions = Array.from({ length: 18 }, (_, i) => {
    const d = new Date();
    d.setDate(1);
    d.setMonth(d.getMonth() - i);
    return {
      value: toLocalISOMonth(d),
      label: d.toLocaleDateString(language === 'ar' ? 'ar-EG' : 'en-GB', { month: 'long', year: 'numeric' }),
    };
  });

  const resetPatientFilters = () => {
    setStatusFilter(['pending', 'in_progress']);
    setClassYearFilter('all');
    setWorkingDaysFilter('all');
    setTreatmentFilter('all');
    setDateRange({ start: '', end: '' });
    setMonthFilter('');
    setSearchTerm('');
  };

  const patientFilterChips: Array<{ key: string; label: string; clear: () => void }> = [
    currentPreset === 'custom' && { key: 'status', label: `${t('status')}: ${statusFilter.map((s) => t(s)).join('، ')}`, clear: () => setStatusFilter(['pending', 'in_progress']) },
    (dateRange.start || dateRange.end) && {
      key: 'dates',
      label: `${tr('Started', 'تاريخ البدء')}: ${dateRange.start ? formatDay(dateRange.start, language) : '…'} – ${dateRange.end ? formatDay(dateRange.end, language) : '…'}`,
      clear: () => { setDateRange({ start: '', end: '' }); setMonthFilter(''); },
    },
    classYearFilter !== 'all' && { key: 'year', label: `${tr('Class year', 'السنة الدراسية')}: ${classYears.find((c) => c.id === classYearFilter)?.year_range || ''}`, clear: () => setClassYearFilter('all') },
    workingDaysFilter !== 'all' && { key: 'days', label: `${tr('Working days', 'أيام العمل')}: ${workingDays.find((w) => w.id === workingDaysFilter)?.name || ''}`, clear: () => setWorkingDaysFilter('all') },
    treatmentFilter !== 'all' && { key: 'treat', label: `${tr('Treatment', 'العلاج')}: ${treatments.find((x) => x.id === treatmentFilter)?.name || ''}`, clear: () => setTreatmentFilter('all') },
  ].filter(Boolean) as Array<{ key: string; label: string; clear: () => void }>;
  const panelFilterCount = patientFilterChips.filter((c) => c.key !== 'status').length;

  const patientColumnLabel = (id: string) =>
    ({
      ticket: tr('Ticket', 'التذكرة'),
      name: tr('Patient', 'المريض'),
      mobile: t('mobile'),
      doctor: tr('Student', 'الطالب'),
      class_year: tr('Class year', 'السنة الدراسية'),
      treatment: tr('Treatment', 'العلاج'),
      tooth_number: tr('Tooth', 'السن'),
      tooth_class: tr('Tooth class', 'تصنيف السن'),
      start_date: tr('Started', 'البدء'),
      end_date: tr('Finished', 'الانتهاء'),
      status: t('status'),
      age: tr('Age', 'العمر'),
    } as Record<string, string>)[id] || id;
  const patientSortable = ['ticket_number', 'name', 'doctor', 'treatment', 'start_date', 'end_date', 'status', 'age'];
  const sortKeyFor = (id: string) => (id === 'ticket' ? 'ticket_number' : id);
  const visiblePatientColumns = availableColumns.map((c) => c.id).filter((id) => selectedColumns.includes(id));

  const renderPatientCell = (patient: Patient, id: string): React.ReactNode => {
    switch (id) {
      case 'ticket':
        return <span className="tabular font-medium text-gray-900 dark:text-white">#{patient.ticket_number}</span>;
      case 'name':
        return <span className="font-medium text-gray-900 dark:text-white">{patient.name}</span>;
      case 'mobile':
        return patient.mobile ? <span dir="ltr" className="tabular">{patient.mobile}</span> : '—';
      case 'doctor':
        return patient.student?.name || <span className="text-gray-400">{t('unassigned')}</span>;
      case 'class_year':
        return classYears.find((cy) => cy.id === patient.class_year_id)?.year_range || '—';
      case 'treatment':
        return treatments.find((x) => x.id === patient.treatment_id)?.name || '—';
      case 'tooth_number':
        return patient.tooth_number ? <span className="tabular">{patient.tooth_number}</span> : '—';
      case 'tooth_class':
        return toothClasses.find((tc) => tc.id === patient.tooth_class_id)?.name || '—';
      case 'start_date':
        return formatDay(patient.start_date, language);
      case 'end_date':
        return formatDay(patient.end_date, language);
      case 'status':
        return <PatientStatusBadge status={patient.status} />;
      case 'age':
        return patient.age ?? '—';
      default:
        return null;
    }
  };

  const PatientActions = ({ patient }: { patient: Patient }) => (
    <div className="flex items-center justify-end gap-0.5">
      {patient.status === 'pending' && (
        <button onClick={() => handleStatusChange(patient.id, 'in_progress')} className="btn btn-sm btn-secondary me-1" title={tr('Start treatment', 'بدء العلاج')}>
          <Play className="h-3.5 w-3.5" />
          {tr('Start', 'بدء')}
        </button>
      )}
      {patient.status === 'in_progress' && (
        <>
          <button onClick={() => handleStatusChange(patient.id, 'completed')} className="btn btn-sm btn-secondary me-1 text-emerald-700 dark:text-emerald-400" title={tr('Mark as completed', 'تعليم كمكتمل')}>
            <CheckCircle2 className="h-3.5 w-3.5" />
            {tr('Complete', 'إكمال')}
          </button>
          <button onClick={() => handleStatusChange(patient.id, 'pending')} className="icon-btn h-8 w-8" title={tr('Back to pending', 'إرجاع إلى معلق')} aria-label={tr('Back to pending', 'إرجاع إلى معلق')}>
            <Undo2 className="h-4 w-4" />
          </button>
        </>
      )}
      {patient.status === 'completed' && (
        <button onClick={() => handleStatusChange(patient.id, 'in_progress')} className="icon-btn h-8 w-8" title={tr('Reopen treatment', 'إعادة فتح العلاج')} aria-label={tr('Reopen treatment', 'إعادة فتح العلاج')}>
          <RotateCcw className="h-4 w-4" />
        </button>
      )}
      <button onClick={() => openNotesModal(patient)} className="icon-btn h-8 w-8" title={t('notes')} aria-label={t('notes')}>
        <FileText className="h-4 w-4" />
        {patientsWithNotes.has(patient.id) && <CountDot tone="warning" />}
      </button>
      <button onClick={() => openInfoModal(patient)} className="icon-btn h-8 w-8" title={t('Details')} aria-label={t('Details')}>
        <Info className="h-4 w-4" />
      </button>
      <button onClick={() => openEditModal(patient)} className="icon-btn h-8 w-8" title={t('edit')} aria-label={t('edit')}>
        <Edit className="h-4 w-4" />
      </button>
      <button onClick={() => handleDeletePatient(patient.id)} className="icon-btn icon-btn-danger h-8 w-8" title={t('delete')} aria-label={t('delete')}>
        <Trash2 className="h-4 w-4" />
      </button>
    </div>
  );

  return (
    <div className="space-y-5">
      <PageHeader
        title={t('patients')}
        description={tr(
          `${countFor(['in_progress'])} in treatment · ${countFor(['pending'])} pending · ${countFor(['completed'])} completed`,
          `${countFor(['in_progress'])} قيد العلاج · ${countFor(['pending'])} معلق · ${countFor(['completed'])} مكتمل`
        )}
        actions={
          <button onClick={() => setIsModalOpen(true)} className="btn btn-primary">
            <Plus className="h-4 w-4" />
            {t('addPatient')}
          </button>
        }
      />

      <Segmented
        className="w-full sm:w-auto"
        value={currentPreset}
        onChange={(v) => setStatusFilter(statusPresets.find((p) => p.value === v)?.statuses || [])}
        options={statusPresets.map((p) => ({ value: p.value, label: p.label, count: countFor(p.statuses) }))}
      />

      <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
        <SearchInput
          className="flex-1"
          value={searchTerm}
          onChange={setSearchTerm}
          placeholder={tr('Search by name, ticket, mobile or student…', 'ابحث بالاسم أو رقم التذكرة أو الجوال أو الطالب…')}
        />
        <div className="flex gap-2">
          <select
            value={monthFilter}
            onChange={(e) => {
              setMonthFilter(e.target.value);
              if (!e.target.value) setDateRange({ start: '', end: '' });
            }}
            className="input min-w-0 flex-1 sm:w-48 sm:flex-none"
            aria-label={tr('Month started', 'شهر البدء')}
          >
            <option value="">{tr('Any month', 'كل الشهور')}</option>
            {monthOptions.map((m) => (
              <option key={m.value} value={m.value}>{m.label}</option>
            ))}
          </select>
          <button onClick={() => setIsFiltersModalOpen(true)} className="btn btn-secondary">
            <SlidersHorizontal className="h-4 w-4" />
            <span className="hidden sm:inline">{t('Filters')}</span>
            {panelFilterCount > 0 && <span className="badge badge-info px-1.5">{panelFilterCount}</span>}
          </button>
          <button onClick={() => setIsFilterModalOpen(true)} className="btn btn-secondary hidden lg:inline-flex" title={t('Columns')}>
            <Columns3 className="h-4 w-4" />
            <span className="hidden xl:inline">{t('Columns')}</span>
          </button>
        </div>
      </div>

      {patientFilterChips.length > 0 && (
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-sm text-gray-500 dark:text-gray-400">
            <span className="tabular font-semibold text-gray-900 dark:text-white">{sortedPatients.length}</span> {tr('shown', 'معروض')}
          </span>
          {patientFilterChips.map((f) => (
            <button key={f.key} onClick={f.clear} className="badge badge-info gap-1.5 py-1 hover:opacity-80">
              {f.label}
              <X className="h-3 w-3" />
            </button>
          ))}
          <button onClick={resetPatientFilters} className="text-sm font-medium text-brand-700 hover:underline dark:text-brand-300">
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
                {visiblePatientColumns.map((id) => (
                  <th key={id}>
                    {patientSortable.includes(sortKeyFor(id)) ? (
                      <button onClick={() => handleSort(sortKeyFor(id))} className="group inline-flex items-center gap-1 hover:text-gray-900 dark:hover:text-white">
                        {patientColumnLabel(id)}
                        {id === 'name' && <span className="tabular font-normal text-gray-400">({sortedPatients.length})</span>}
                        {sortConfig.column === sortKeyFor(id) && sortConfig.direction ? (
                          sortConfig.direction === 'asc' ? <ArrowUp className="h-3 w-3 text-brand-600" /> : <ArrowDown className="h-3 w-3 text-brand-600" />
                        ) : (
                          <ArrowUpDown className="h-3 w-3 opacity-0 group-hover:opacity-60" />
                        )}
                      </button>
                    ) : (
                      patientColumnLabel(id)
                    )}
                  </th>
                ))}
                <th className="col-sticky text-end"><span className="sr-only">{t('Actions')}</span></th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr><td colSpan={visiblePatientColumns.length + 1} className="p-0"><TableSkeleton cols={Math.min(visiblePatientColumns.length, 6)} /></td></tr>
              ) : paginatedPatients.length === 0 ? (
                <tr>
                  <td colSpan={visiblePatientColumns.length + 1}>
                    <EmptyState
                      icon={<UserRound className="h-5 w-5" />}
                      title={patients.length === 0 ? tr('No patients yet', 'لا يوجد مرضى بعد') : t('No results')}
                      description={patients.length === 0 ? undefined : t('Nothing matches these filters.')}
                      action={patients.length === 0 ? <button className="btn btn-primary" onClick={() => setIsModalOpen(true)}><Plus className="h-4 w-4" />{t('addPatient')}</button> : <button className="btn btn-secondary" onClick={resetPatientFilters}>{t('Clear filters')}</button>}
                    />
                  </td>
                </tr>
              ) : (
                paginatedPatients.map((patient) => (
                  <tr key={patient.id}>
                    {visiblePatientColumns.map((id) => <td key={id}>{renderPatientCell(patient, id)}</td>)}
                    <td className="col-sticky py-1.5"><PatientActions patient={patient} /></td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
        <Pagination page={currentPage} pageCount={totalPages} onPage={setCurrentPage} pageSize={rowsPerPage} onPageSize={setRowsPerPage} total={sortedPatients.length} />
      </div>

      {/* Cards (phones and tablets) */}
      <div className="grid gap-3 sm:grid-cols-2 lg:hidden">
        {loading ? (
          Array.from({ length: 4 }).map((_, i) => (
            <div key={i} className="card space-y-3 p-4"><div className="skeleton h-4 w-2/3" /><div className="skeleton h-3 w-1/2" /></div>
          ))
        ) : paginatedPatients.length === 0 ? (
          <div className="card sm:col-span-2">
            <EmptyState icon={<UserRound className="h-5 w-5" />} title={patients.length === 0 ? tr('No patients yet', 'لا يوجد مرضى بعد') : t('No results')} action={patientFilterChips.length > 0 ? <button className="btn btn-secondary" onClick={resetPatientFilters}>{t('Clear filters')}</button> : undefined} />
          </div>
        ) : (
          paginatedPatients.map((patient) => (
            <div key={patient.id} className="card flex flex-col p-4">
              <div className="flex flex-1 items-start gap-3">
                <Avatar name={patient.name} />
                <div className="min-w-0 flex-1">
                  <div className="flex items-start justify-between gap-2">
                    <p className="truncate font-semibold text-gray-900 dark:text-white">{patient.name}</p>
                    <PatientStatusBadge status={patient.status} />
                  </div>
                  <p className="truncate text-xs text-gray-500 dark:text-gray-400">
                    <span className="tabular">#{patient.ticket_number}</span>
                    {' · '}
                    {treatments.find((x) => x.id === patient.treatment_id)?.name || '—'}
                    {patient.tooth_number ? ` · ${tr('Tooth', 'سن')} ${patient.tooth_number}` : ''}
                  </p>
                  <p className="mt-1 truncate text-sm text-gray-600 dark:text-gray-300">{patient.student?.name || t('unassigned')}</p>
                  <p className="mt-1 text-xs text-gray-500 dark:text-gray-400">
                    {tr('Started', 'البدء')} {formatDay(patient.start_date, language)}
                    {patient.end_date && <> · {tr('Finished', 'الانتهاء')} {formatDay(patient.end_date, language)}</>}
                  </p>
                </div>
              </div>
              <div className="mt-3 border-t border-gray-100 pt-2 dark:border-gray-800">
                <PatientActions patient={patient} />
              </div>
            </div>
          ))
        )}
        {!loading && sortedPatients.length > 0 && (
          <div className="card sm:col-span-2">
            <Pagination page={currentPage} pageCount={totalPages} onPage={setCurrentPage} pageSize={rowsPerPage} onPageSize={setRowsPerPage} total={sortedPatients.length} />
          </div>
        )}
      </div>

      {/* Add Patient Modal */}
      {isModalOpen && (
        <div className="modal-overlay">
          <div className="card max-w-4xl w-full max-h-[90vh] overflow-y-auto">
            <div className="p-6">
              <div className="flex justify-between items-center mb-4">
                <h2 className="text-xl font-bold text-gray-900 dark:text-white">Add New Patient</h2>
                <button
                  onClick={() => setIsModalOpen(false)}
                  className="text-gray-500 hover:text-gray-700 dark:text-gray-400 dark:hover:text-gray-200 transition-colors duration-200"
                >
                  <X size={24} />
                </button>
              </div>

              {error && (
                <div className="mb-4 p-3 bg-red-100 dark:bg-red-900 text-red-700 dark:text-red-200 rounded-md">
                  {error}
                </div>
              )}

              <form onSubmit={handleAddPatient} className="space-y-4">
                <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                  <div>
                    <label className="label">
                      Ticket Number
                    </label>
                    <input
                      type="text"
                      value={newPatient.ticket_number}
                      onChange={(e) => setNewPatient({ ...newPatient, ticket_number: e.target.value })}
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
                      value={newPatient.name}
                      onChange={(e) => setNewPatient({ ...newPatient, name: e.target.value })}
                      className="input"
                      placeholder="Enter patient name"
                    />
                  </div>
                  <div>
                    <label className="label">
                      Age (Optional)
                    </label>
                    <input
                      type="number"
                      value={newPatient.age === undefined ? '' : newPatient.age}
                      onChange={(e) => {
                        const value = e.target.value ? parseInt(e.target.value) : undefined;
                        setNewPatient({ ...newPatient, age: value });
                      }}
                      className="input"
                      placeholder="Age"
                      min="0"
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
                      value={newPatient.mobile === null ? '' : newPatient.mobile}
                      onChange={(e) => {
                        const value = e.target.value;
                        if (value === '' || /^\d{0,11}$/.test(value)) {
                          setNewPatient({ ...newPatient, mobile: value || null });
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
                      Payment <span className="text-red-500">*</span>
                    </label>
                    <select
                      value={newPatient.payment || ''}
                      onChange={(e) => {
                        setNewPatient({ ...newPatient, payment: e.target.value as 'free' | 'economical' | 'unknown' | null });
                      }}
                      className="input"
                      required
                    >
                      <option value="">Select payment type</option>
                      <option value="free">Free</option>
                      <option value="economical">Economical</option>
                      <option value="unknown">Unknown</option>
                    </select>
                  </div>
                  <div>
                    <label className="label">
                      Class Year
                    </label>
                    <select
                      value={newPatient.class_year_id || ''}
                      onChange={e => setNewPatient({ ...newPatient, class_year_id: e.target.value, student_id: '' })}
                      className="input"
                      required
                    >
                      <option value="">Select class year</option>
                      {classYears.map(cy => (
                        <option key={cy.id} value={cy.id}>{cy.year_range}</option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="label">
                      Working Days
                    </label>
                    <select
                      value={newPatient.working_days_id || ''}
                      onChange={(e) => {
                        setNewPatient({ ...newPatient, working_days_id: e.target.value, student_id: '' });
                      }}
                      className="input"
                    >
                      <option value="">Select working days</option>
                      {workingDays.map((wd) => (
                        <option key={wd.id} value={wd.id}>
                          {wd.name} ({wd.days && Array.isArray(wd.days) ? wd.days.join(', ') : ''})
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                <div>
                  <label className="label">
                    Assigned Student
                  </label>
                  <div className="relative">
                    <div className="flex">
                      <input
                        type="text"
                        placeholder="Search students..."
                        value={studentSearchTerm}
                        onChange={(e) => {
                          setStudentSearchTerm(e.target.value);
                          if (!isStudentDropdownOpen) {
                            setIsStudentDropdownOpen(true);
                          }
                        }}
                        onClick={() => setIsStudentDropdownOpen(true)}
                        className="input ps-8"
                      />
                      <div className="absolute inset-y-0 start-0 flex items-center ps-2 pointer-events-none">
                        <Search size={16} className="text-gray-400" />
                      </div>
                      <button
                        type="button"
                        onClick={() => setIsStudentDropdownOpen(!isStudentDropdownOpen)}
                        className="p-2 border border-s-0 rounded-e-md dark:bg-gray-700 dark:border-gray-600 dark:text-white focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500 transition-colors duration-200"
                      >
                        {isStudentDropdownOpen ? <X size={16} /> : <Search size={16} />}
                      </button>
                    </div>

                    {isStudentDropdownOpen && (
                      <div className="absolute z-10 w-full mt-1 bg-white dark:bg-gray-700 border border-gray-300 dark:border-gray-600 rounded-md shadow-lg max-h-60 overflow-y-auto">
                        {filteredStudents.length > 0 ? (
                          filteredStudents.map((student) => (
                            <div
                              key={student.id}
                              className="p-2 hover:bg-gray-100 dark:hover:bg-gray-600 cursor-pointer text-white"
                              onClick={() => {
                                setNewPatient({ ...newPatient, student_id: student.id });
                                setStudentSearchTerm(student.name);
                                setIsStudentDropdownOpen(false);
                              }}
                            >
                              {student.name}
                            </div>
                          ))
                        ) : (
                          <div className="p-2 text-gray-500 dark:text-gray-400">
                            No students found. Students must be registered, available, and match the selected class year.
                          </div>
                        )}
                      </div>
                    )}
                    <input type="hidden" value={newPatient.student_id || ''} />
                  </div>
                </div>

                {/* Tooth Treatments Section */}
                <div className="space-y-4">
                  {toothTreatments.map((tt, idx) => (
                    <div key={idx} className="grid grid-cols-1 md:grid-cols-4 gap-4 items-end">
                      <div>
                        <label className="block text-xs font-medium text-gray-700 dark:text-gray-300 mb-1">Treatment</label>
                        <select
                          value={tt.treatment_id}
                          onChange={e => updateToothTreatment(idx, 'treatment_id', e.target.value)}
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
                          onClick={() => setToothChartModal({ open: true, idx })}
                        >
                                                   {tt.tooth_number ? `Tooth: ${tt.tooth_number}` : 'Select tooth number'}
                        </button>
                        {toothChartModal.open && toothChartModal.idx === idx && (
                          <DentalChartPicker
                            open={toothChartModal.open}
                            onClose={() => setToothChartModal({ open: false, idx: null })}
                            onSelect={tooth => {
                              updateToothTreatment(idx, 'tooth_number', tooth);
                              setToothChartModal({ open: false, idx: null });
                            }}
                          />
                        )}
                      </div>
                      <div>
                        <label className="block text-xs font-medium text-gray-700 dark:text-gray-300 mb-1">Tooth Class</label>
                        <select
                          value={tt.tooth_class_id}
                          onChange={e => updateToothTreatment(idx, 'tooth_class_id', e.target.value)}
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
                          onClick={() => removeToothTreatment(idx)}
                          className="text-red-600 hover:text-red-900 dark:text-red-400 dark:hover:text-red-300 transition-colors duration-200"
                        >
                          <Trash2 className="h-5 w-5" />
                        </button>
                      </div>
                    </div>
                  ))}
                  <button
                    type="button"
                    onClick={addToothTreatment}
                    className="btn btn-primary flex justify-center"
                  >
                    <Plus className="h-4 w-4" />
                    Add Treatment
                  </button>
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

      {/* Edit Patient Modal */}
      {editPatient && (
        <div className="modal-overlay">
          <div className="card max-w-4xl w-full max-h-[90vh] overflow-y-auto">
            <div className="p-6">
              <div className="flex justify-between items-center mb-4">
                <h2 className="text-xl font-bold text-gray-900 dark:text-white">Edit Patient</h2>
                <button
                  onClick={() => setEditPatient(null)}
                  className="text-gray-500 hover:text-gray-700 dark:text-gray-400 dark:hover:text-gray-200 transition-colors duration-200"
                >
                  <X size={24} />
                </button>
              </div>

              {error && (
                <div className="mb-4 p-3 bg-red-100 dark:bg-red-900 text-red-700 dark:text-red-200 rounded-md">
                  {error}
                </div>
              )}

              <form
                onSubmit={handleEditPatient}
                className="space-y-4"
              >
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div>
                    <label className="label">
                      Ticket Number
                    </label>
                    <input
                      type="text"
                      value={editPatient.ticket_number}
                      onChange={(e) => setEditPatient({ ...editPatient, ticket_number: e.target.value })}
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
                      value={editPatient.name}
                      onChange={(e) => setEditPatient({ ...editPatient, name: e.target.value })}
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
                      value={editPatient.mobile === null ? '' : editPatient.mobile}
                      onChange={(e) => {
                        // Validate for exactly 11 digits if not empty
                        const value = e.target.value;
                        if (value === '' || /^\d{0,11}$/.test(value)) {
                          setEditPatient({ ...editPatient, mobile: value || null });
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
                      Age (Optional)
                    </label>
                    <input
                      type="number"
                      value={editPatient.age === undefined || editPatient.age === null ? '' : editPatient.age}
                      onChange={(e) => {
                        const value = e.target.value ? parseInt(e.target.value) : undefined;
                        setEditPatient({ ...editPatient, age: value });
                      }}
                      className="input"
                      placeholder="Age"
                      min="0"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div>
                    <label className="label">
                      Currently assigned to
                    </label>
                    <input
                      type="text"
                      value={editPatient.student?.name || 'No doctor assigned'}
                      readOnly
                      className="input"
                    />
                  </div>

                  <div>
                    <label className="label">
                      Assigned Student
                    </label>
                    <div className="relative">
                      <div className="flex">
                        <input
                          type="text"
                          placeholder="Search students..."
                          value={studentSearchTerm}
                          onChange={(e) => {
                            setStudentSearchTerm(e.target.value);
                            if (!isStudentDropdownOpen) {
                              setIsStudentDropdownOpen(true);
                            }
                          }}
                          onClick={() => setIsStudentDropdownOpen(true)}
                          className="input ps-8"
                        />
                        <div className="absolute inset-y-0 start-0 flex items-center ps-2 pointer-events-none">
                          <Search size={16} className="text-gray-400" />
                        </div>
                        <button
                          type="button"
                          onClick={() => setIsStudentDropdownOpen(!isStudentDropdownOpen)}
                          className="p-2 border border-s-0 rounded-e-md dark:bg-gray-700 dark:border-gray-600 dark:text-white focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500 transition-colors duration-200"
                        >
                          {isStudentDropdownOpen ? <X size={16} /> : <Search size={16} />}
                        </button>
                      </div>

                      {isStudentDropdownOpen && (
                        <div className="absolute z-10 w-full mt-1 bg-white dark:bg-gray-700 border border-gray-300 dark:border-gray-600 rounded-md shadow-lg max-h-60 overflow-y-auto">
                          {filteredStudents.length > 0 ? (
                            filteredStudents.map((student) => (
                              <div
                                key={student.id}
                                className="p-2 hover:bg-gray-100 dark:hover:bg-gray-600 cursor-pointer text-white"
                                onClick={() => {
                                  setEditPatient({ ...editPatient, student_id: student.id });
                                  setStudentSearchTerm(student.name);
                                  setIsStudentDropdownOpen(false);
                                }}
                              >
                                {student.name}
                              </div>
                            ))
                          ) : (
                            <div className="p-2 text-gray-500 dark:text-gray-400">
                              No students found. Students must be registered, available, and match the selected class year.
                            </div>
                          )}
                        </div>
                      )}
                      <input type="hidden" value={editPatient.student_id || ''} />
                    </div>
                  </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div>
                    <label className="label">
                      Status
                    </label>
                    <select
                      value={editPatient.status}
                      onChange={(e) => setEditPatient({ ...editPatient, status: e.target.value as Patient['status'] })}
                      className="input"
                    >
                      <option value="pending">Pending</option>
                      <option value="in_progress">In Progress</option>
                      <option value="completed">Completed</option>
                      <option value="cancelled">Cancelled</option>
                    </select>
                  </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div>
                    <label className="label">
                      Start Date
                    </label>
                    <input
                      type="date"
                      value={editPatient.start_date || ''}
                      onChange={(e) => setEditPatient({ ...editPatient, start_date: e.target.value || null })}
                      className="input"
                    />
                  </div>

                  <div>
                    <label className="label">
                      End Date
                    </label>
                    <input
                      type="date"
                      value={editPatient.end_date || ''}
                      onChange={(e) => setEditPatient({ ...editPatient, end_date: e.target.value || null })}
                      className="input"
                    />
                  </div>
                </div>

                <div className="my-6">
                  <label className="block text-xs sm:text-sm font-medium text-gray-500 dark:text-gray-400 mb-2">Edit Treatments &amp; Teeth</label>
                  {editPatient?.id && (
                    <EditPatientTreatments
                      patientId={editPatient.id}
                      treatments={treatments}
                      toothClasses={toothClasses}
                      onChange={fetchData}
                      onUpdatePatient={(updates) => {
                        // Update the local editPatient state to reflect the changes
                        setEditPatient(prev => prev ? { ...prev, ...updates } : null);
                      }}
                    />
                  )}
                </div>
                <div className="flex justify-end space-x-3 mt-6">
                  <button
                    type="button"
                    onClick={() => setEditPatient(null)}
                    className="px-4 py-2 border border-gray-300 dark:border-gray-600 rounded-md text-gray-700 dark:text-gray-300 hover:bg-gray-100 dark:hover:bg-gray-700 transition-colors duration-200"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    onClick={() => setIsDeliberateSubmit(true)}
                    className="btn btn-primary"
                  >
                    Update Patient
                  </button>
                </div>
              </form>
            </div>
          </div>
        </div>
      )}

      {/* Patient Info Modal */}
      {isInfoModalOpen && selectedPatient && (
        <div className="modal-overlay">
          <div className="card p-4 sm:p-6 w-full max-w-lg mx-2 sm:mx-4 transform scale-100 my-4">
            <div className="flex justify-between items-center border-b dark:border-gray-700 pb-3 mb-4">
              <h2 className="text-xl sm:text-2xl font-bold text-gray-900 dark:text-white">Patient Details</h2>
              <button
                onClick={() => setIsInfoModalOpen(false)}
                className="text-gray-500 hover:text-gray-700 dark:text-gray-400 dark:hover:text-gray-200 transition-colors duration-200 rounded-full hover:bg-gray-100 dark:hover:bg-gray-700 p-1 sm:p-2"
                aria-label="Close"
              >
                <X className="h-5 w-5 sm:h-6 sm:w-6" />
              </button>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 sm:gap-6 max-h-[60vh] overflow-y-auto pe-1">
              <div className="space-y-3 sm:space-y-4">
                <div>
                  <label className="block text-xs sm:text-sm font-medium text-gray-500 dark:text-gray-400 mb-1">Ticket Number</label>
                  <p className="text-sm sm:text-base text-gray-900 dark:text-white">{selectedPatient.ticket_number}</p>
                </div>

                <div>
                  <label className="block text-xs sm:text-sm font-medium text-gray-500 dark:text-gray-400 mb-1">Name</label>
                  <p className="text-sm sm:text-base text-gray-900 dark:text-white">{selectedPatient.name}</p>
                </div>

                <div>
                  <label className="block text-xs sm:text-sm font-medium text-gray-500 dark:text-gray-400 mb-1">Mobile</label>
                  <p className="text-sm sm:text-base text-gray-900 dark:text-white">{selectedPatient.mobile || 'N/A'}</p>
                </div>

                <div>
                  <label className="block text-xs sm:text-sm font-medium text-gray-500 dark:text-gray-400 mb-1">Class Year</label>
                  <p className="text-sm sm:text-base text-gray-900 dark:text-white">
                    {classYears.find(cy => cy.id === selectedPatient.class_year_id)?.year_range}
                  </p>
                </div>

                <div>
                  <label className="block text-xs sm:text-sm font-medium text-gray-500 dark:text-gray-400 mb-1">Doctor</label>
                  <p className="text-sm sm:text-base text-gray-900 dark:text-white">
                    {selectedPatient.student?.name || 'Unassigned'}
                  </p>
                </div>

                <div>
                  <label className="block text-xs sm:text-sm font-medium text-gray-500 dark:text-gray-400 mb-1">Working Days Group</label>
                  <p className="text-sm sm:text-base text-gray-900 dark:text-white">
                    {(() => {
                      const student = students.find(s => s.id === selectedPatient.student?.id);
                      if (!student) return 'N/A';
                      const wd = workingDays.find(wd => wd.id === student.working_days_id);
                      return wd ? wd.name : 'N/A';
                    })()}
                  </p>
                </div>

                <div>
                  <label className="block text-xs sm:text-sm font-medium text-gray-500 dark:text-gray-400 mb-1">Age</label>
                  <p className="text-sm sm:text-base text-gray-900 dark:text-white">
                    {selectedPatient.age ? selectedPatient.age.toString() : 'N/A'}
                  </p>
                </div>
              </div>

              <div className="space-y-3 sm:space-y-4">
                <div>
                  <label className="block text-xs sm:text-sm font-medium text-gray-500 dark:text-gray-400 mb-1">Treatment</label>
                  <p className="text-sm sm:text-base text-gray-900 dark:text-white">
                    {treatments.find(t => t.id === selectedPatient.treatment_id)?.name || 'N/A'}
                  </p>
                </div>

                <div>
                  <label className="block text-xs sm:text-sm font-medium text-gray-500 dark:text-gray-400 mb-1">Tooth Number</label>
                  <p className="text-sm sm:text-base text-gray-900 dark:text-white">{selectedPatient.tooth_number}</p>
                </div>

                <div>
                  <label className="block text-xs sm:text-sm font-medium text-gray-500 dark:text-gray-400 mb-1">Tooth Class</label>
                  <p className="text-sm sm:text-base text-gray-900 dark:text-white">
                    {toothClasses.find(tc => tc.id === selectedPatient.tooth_class_id)?.name || 'N/A'}
                  </p>
                </div>

                <div>
                  <label className="block text-xs sm:text-sm font-medium text-gray-500 dark:text-gray-400 mb-1">Start Date</label>
                  <p className="text-sm sm:text-base text-gray-900 dark:text-white">
                    {selectedPatient.start_date ? new Date(selectedPatient.start_date).toLocaleDateString('en-GB') : 'N/A'}
                  </p>
                </div>

                <div>
                  <label className="block text-xs sm:text-sm font-medium text-gray-500 dark:text-gray-400 mb-1">End Date</label>
                  <p className="text-sm sm:text-base text-gray-900 dark:text-white">
                    {selectedPatient.end_date ? new Date(selectedPatient.end_date).toLocaleDateString('en-GB') : 'N/A'}
                  </p>
                </div>

                <div>
                  <label className="block text-xs sm:text-sm font-medium text-gray-500 dark:text-gray-400 mb-1">Status</label>
                  <span className={`inline-flex text-xs font-semibold rounded-full px-2 py-1 ${
                    selectedPatient.status === 'completed'
                      ? 'bg-green-100 text-green-800 dark:bg-green-900 dark:text-green-200'
                      : selectedPatient.status === 'in_progress'
                      ? 'bg-yellow-100 text-yellow-800 dark:bg-yellow-900 dark:text-yellow-200'
                      : 'bg-gray-100 text-gray-800 dark:bg-gray-700 dark:text-gray-200'
                  }`}>
                    {selectedPatient.status.charAt(0).toUpperCase() + selectedPatient.status.slice(1).replace('_', ' ')}
                  </span>
                </div>
              </div>
            </div>

            <div className="mt-6">
              <label className="block text-xs sm:text-sm font-medium text-gray-500 dark:text-gray-400 mb-2">All Treatments &amp; Teeth</label>
              <PatientTreatmentsList patientId={selectedPatient.id} treatments={treatments} toothClasses={toothClasses} />
            </div>

            <div className="flex justify-end mt-6 pt-4 border-t dark:border-gray-700">
              <button
                onClick={() => setIsInfoModalOpen(false)}
                className="btn btn-primary"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}
      {/* Notes Modal */}
      {isNotesModalOpen && (
        <div className="modal-overlay">
          <div className="card p-6 w-full max-w-md relative text-white">
            <button
              className="absolute top-2 end-2 text-gray-300 hover:text-gray-100"
              onClick={closeNotesModal}
            >
              <span aria-hidden="true">&times;</span>
            </button>
            <h2 className="text-lg font-bold mb-4">
              Notes for <span className="text-blue-400">{notesPatient?.name}</span>
            </h2>
            {notesLoading ? (
              <div>Loading...</div>
            ) : notesError ? (
              <div className="text-red-400">{notesError}</div>
            ) : (
              <ul className="mb-4 max-h-40 overflow-y-auto">
                {notes.length === 0 && <li className="text-gray-300">No notes yet.</li>}
                {notes.map(note => (
                  <div key={note.id} className="flex items-center justify-between py-2 border-b border-gray-700">
                    <div className="flex-1 min-w-0">
                      {editingNoteId === note.id ? (
                        <>
                          <textarea
                            className="text-sm text-black rounded p-1 w-full"
                            value={editingContent}
                            onChange={e => setEditingContent(e.target.value)}
                          />
                          <div className="flex gap-2 mt-1">
                            <button className="text-green-400 hover:text-green-600 text-xs" onClick={() => handleSaveEditNote(note.id)}>Save</button>
                            <button className="text-gray-400 hover:text-gray-600 text-xs" onClick={handleCancelEdit}>Cancel</button>
                          </div>
                        </>
                      ) : (
                        <>
                          <div className="text-sm text-white">{note.content}</div>
                          <div className="text-xs text-gray-400 mt-1">
                            Added by: {note.created_by || 'Unknown'} |
                            {note.edited_at
                              ? ` Edited at: ${new Date(note.edited_at).toLocaleString('en-GB')}`
                              : ` Created at: ${new Date(note.created_at).toLocaleString('en-GB')}`}
                          </div>
                        </>
                      )}
                    </div>
                    <div className="flex gap-2 ms-2">
                      {editingNoteId !== note.id && (
                        <button
                          className="text-indigo-400 hover:text-indigo-600 transition-colors text-xs"
                          onClick={() => handleEditNote(note)}
                          title="Edit Note"
                        >Edit</button>
                      )}
                      <button
                        className="text-red-400 hover:text-red-600 transition-colors text-xs"
                        onClick={() => handleDeleteNote(note.id)}
                        title="Delete Note"
                      >Delete</button>
                    </div>
                  </div>
                ))}
              </ul>
            )}
            <div className="flex gap-2">
              <input
                type="text"
                className="input flex-1"
                placeholder="Add a note..."
                value={newNote}
                onChange={e => setNewNote(e.target.value)}
                onKeyDown={e => { if (e.key === 'Enter') handleAddNote(); }}
              />
              <button
                className="btn btn-primary btn-sm"
                onClick={handleAddNote}
              >
                Add
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Column picker */}
      <Modal
        open={isFilterModalOpen}
        onClose={() => setIsFilterModalOpen(false)}
        title={t('Columns')}
        icon={<Columns3 className="h-[18px] w-[18px]" />}
        size="sm"
        footer={
          <>
            <button className="btn btn-ghost sm:me-auto" onClick={() => setSelectedColumns(availableColumns.map((c) => c.id))}>{t('Show all')}</button>
            <button className="btn btn-primary" onClick={() => setIsFilterModalOpen(false)}>{t('Apply')}</button>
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
                onChange={(e) => setSelectedColumns(e.target.checked ? [...selectedColumns, column.id] : selectedColumns.filter((c) => c !== column.id))}
              />
              {patientColumnLabel(column.id)}
            </label>
          ))}
        </div>
      </Modal>

      {/* Filters */}
      <Modal
        open={isFiltersModalOpen}
        onClose={() => setIsFiltersModalOpen(false)}
        title={t('Filters')}
        icon={<SlidersHorizontal className="h-[18px] w-[18px]" />}
        size="lg"
        footer={
          <>
            <button className="btn btn-ghost sm:me-auto" onClick={resetPatientFilters}>{t('Clear all')}</button>
            <button className="btn btn-primary" onClick={() => setIsFiltersModalOpen(false)}>
              {language === 'ar' ? `عرض ${sortedPatients.length} مريض` : `Show ${sortedPatients.length} patients`}
            </button>
          </>
        }
      >
        <div className="space-y-5">
          <Field label={t('status')}>
            <div className="flex flex-wrap gap-2">
              {['pending', 'in_progress', 'completed', 'cancelled'].map((status) => {
                const on = statusFilter.includes(status);
                return (
                  <button
                    key={status}
                    type="button"
                    aria-pressed={on}
                    onClick={() => setStatusFilter(on ? statusFilter.filter((s) => s !== status) : [...statusFilter, status])}
                    className={`badge cursor-pointer gap-1.5 px-3 py-1.5 text-sm ${on ? 'badge-info ring-1 ring-brand-400' : 'badge-neutral'}`}
                  >
                    {on && <CheckCircle2 className="h-3.5 w-3.5" />}
                    {t(status)}
                  </button>
                );
              })}
            </div>
            <p className="hint">{tr('None selected shows every status.', 'عدم اختيار أي حالة يعرض كل الحالات.')}</p>
          </Field>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label={tr('Started from', 'بدأ من')}>
              <input type="date" className="input" value={dateRange.start} max={dateRange.end || undefined} onChange={(e) => { setDateRange((r) => ({ ...r, start: e.target.value })); setMonthFilter(''); }} />
            </Field>
            <Field label={tr('Started until', 'بدأ حتى')}>
              <input type="date" className="input" value={dateRange.end} min={dateRange.start || undefined} onChange={(e) => { setDateRange((r) => ({ ...r, end: e.target.value })); setMonthFilter(''); }} />
            </Field>
            <Field label={tr('Class year', 'السنة الدراسية')}>
              <select value={classYearFilter} onChange={(e) => setClassYearFilter(e.target.value)} className="input">
                <option value="all">{t('All')}</option>
                {classYears.map((cy) => <option key={cy.id} value={cy.id}>{cy.year_range}</option>)}
              </select>
            </Field>
            <Field label={tr('Working days', 'أيام العمل')}>
              <select value={workingDaysFilter} onChange={(e) => setWorkingDaysFilter(e.target.value)} className="input">
                <option value="all">{t('All')}</option>
                {workingDays.map((wd) => <option key={wd.id} value={wd.id}>{wd.name}</option>)}
              </select>
            </Field>
            <Field label={tr('Treatment', 'العلاج')} className="sm:col-span-2">
              <select value={treatmentFilter} onChange={(e) => setTreatmentFilter(e.target.value)} className="input">
                <option value="all">{t('All')}</option>
                {treatments.map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}
              </select>
            </Field>
          </div>
        </div>
      </Modal>
    </div>
  );
}
