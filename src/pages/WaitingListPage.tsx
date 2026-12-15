import React, { useState, useEffect, useMemo } from 'react';
import { Plus, Trash2, Clock, X, PhoneCall, UserCheck, Edit3 } from 'lucide-react';
import { formatDay } from '../lib/dates';
import { Badge, EmptyState, Modal, PageHeader, SearchInput, Segmented, TableSkeleton } from '../components/ui';
import { syncStudentWorkload, fetchPatientLimits, canTakePatient, effectiveLimit, type PatientLimits } from '../utils/studentUtils';
import { supabase } from '../lib/supabase';
import type { WaitingListEntry, Student, Treatment, ToothClass } from '../types';
import { useLanguage } from '../context/LanguageContext';
import { useAuth } from '../context/AuthContext';
import { WhatsAppButton } from '../components/common/WhatsAppButton';
import Swal from '../lib/swal';
import { fetchAll } from '../lib/fetchAll';

const DIAGNOSES = ['rct', 'operative', 'scaling', 'pulpotomy', 'pulpectomy', 'impaction'] as const;

export function WaitingListPage() {
  const { t, tr, language } = useLanguage();
  const { organizationId } = useAuth();
  
  // Lists data
  const [entries, setEntries] = useState<WaitingListEntry[]>([]);
  const [students, setStudents] = useState<Student[]>([]);
  const [treatments, setTreatments] = useState<Treatment[]>([]);
  const [toothClasses, setToothClasses] = useState<ToothClass[]>([]);
  
  // Loading states
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [assigning, setAssigning] = useState(false);

  // Search filter
  const [searchTerm, setSearchTerm] = useState('');
  const [statusTab, setStatusTab] = useState<'all' | 'pending' | 'answered' | 'no_answer'>('all');
  const [limits, setLimits] = useState<PatientLimits>({ global: 2, perStudent: {} });

  // Add Patient form states
  const [isAddModalOpen, setIsAddModalOpen] = useState(false);
  const [editingEntry, setEditingEntry] = useState<WaitingListEntry | null>(null);
  const [patientName, setPatientName] = useState('');
  const [patientPhone, setPatientPhone] = useState('');
  const [city, setCity] = useState('');
  const [diagnosis, setDiagnosis] = useState<typeof DIAGNOSES[number]>('rct');

  // Edit Call details state
  const [isCallModalOpen, setIsCallModalOpen] = useState(false);
  const [selectedEntryForCall, setSelectedEntryForCall] = useState<WaitingListEntry | null>(null);
  const [callStatus, setCallStatus] = useState<'pending' | 'answered' | 'no_answer'>('pending');
  const [appointmentInfo, setAppointmentInfo] = useState('');
  const [notes, setNotes] = useState('');

  // Assign to Student state
  const [isAssignModalOpen, setIsAssignModalOpen] = useState(false);
  const [selectedEntryForAssign, setSelectedEntryForAssign] = useState<WaitingListEntry | null>(null);
  const [ticketNumber, setTicketNumber] = useState('');
  const [age, setAge] = useState<number | ''>('');
  const [selectedStudentId, setSelectedStudentId] = useState('');
  const [selectedTreatmentId, setSelectedTreatmentId] = useState('');
  const [toothNumber, setToothNumber] = useState('');
  const [selectedToothClassId, setSelectedToothClassId] = useState('');
  const [payment, setPayment] = useState<'free' | 'economical' | 'unknown'>('unknown');

  useEffect(() => {
    if (organizationId) {
      fetchWaitingList();
      fetchMetadata();
    }
  }, [organizationId]);

  async function fetchWaitingList() {
    try {
      setLoading(true);
      const { data, error } = await fetchAll<WaitingListEntry>((from, to) => supabase
        .from('waiting_list')
        .select('*')
        .eq('organization_id', organizationId)
        .order('created_at', { ascending: false })
        .order('id')
        .range(from, to));

      if (error) throw error;
      setEntries(data);
    } catch (error) {
      console.error('Error fetching waiting list:', error);
    } finally {
      setLoading(false);
    }
  }

  async function fetchMetadata() {
    try {
      const [studentsRes, treatmentsRes, toothClassesRes, lim] = await Promise.all([
        fetchAll<Student>((from, to) => supabase
          .from('students')
          .select('*')
          .eq('registration_status', 'registered')
          .eq('organization_id', organizationId)
          .order('name')
          .order('id')
          .range(from, to)),
        supabase.from('treatments').select('*').order('name'),
        supabase.from('tooth_classes').select('*').order('name'),
        fetchPatientLimits(),
      ]);

      if (studentsRes.error) throw studentsRes.error;
      if (treatmentsRes.error) throw treatmentsRes.error;
      if (toothClassesRes.error) throw toothClassesRes.error;

      setLimits(lim);
      // Offer students who are under their own limit (limits above one used
      // to be ignored because only "is_available" was checked).
      setStudents((studentsRes.data || []).filter((s: Student) => canTakePatient(s, lim)));
      setTreatments(treatmentsRes.data || []);
      setToothClasses(toothClassesRes.data || []);
    } catch (error) {
      console.error('Error fetching metadata:', error);
    }
  }

  function openEditModal(entry: WaitingListEntry) {
    setEditingEntry(entry);
    setPatientName(entry.patient_name);
    setPatientPhone(entry.patient_phone);
    setCity(entry.city);
    setDiagnosis(entry.diagnosis);
    setIsAddModalOpen(true);
  }

  async function handleAddEntry(e: React.FormEvent) {
    e.preventDefault();
    if (!organizationId) return;

    if (!patientName.trim() || !patientPhone.trim() || !city.trim()) {
      Swal.fire({
        icon: 'error',
        title: t('error'),
        text: language === 'ar' ? 'يرجى ملء جميع الحقول المطلوبة' : 'Please fill in all required fields',
        confirmButtonColor: '#4f46e5'
      });
      return;
    }

    try {
      setSubmitting(true);
      if (editingEntry) {
        const { error } = await supabase
          .from('waiting_list')
          .update({
            patient_name: patientName,
            patient_phone: patientPhone,
            city,
            diagnosis
          })
          .eq('id', editingEntry.id);

        if (error) throw error;

        Swal.fire({
          icon: 'success',
          title: t('success'),
          text: language === 'ar' ? 'تم تحديث بيانات المريض بنجاح' : 'Patient updated successfully',
          confirmButtonColor: '#4f46e5',
          timer: 1500
        });

        setEntries(prev => prev.map(entry =>
          entry.id === editingEntry.id
            ? { ...entry, patient_name: patientName, patient_phone: patientPhone, city, diagnosis }
            : entry
        ));
      } else {
        const { error } = await supabase
          .from('waiting_list')
          .insert({
            patient_name: patientName,
            patient_phone: patientPhone,
            city,
            diagnosis,
            organization_id: organizationId
          });

        if (error) throw error;

        Swal.fire({
          icon: 'success',
          title: t('success'),
          text: t('patientAddedWaitingSuccess'),
          confirmButtonColor: '#4f46e5',
          timer: 2000
        });

        fetchWaitingList();
      }

      setPatientName('');
      setPatientPhone('');
      setCity('');
      setDiagnosis('rct');
      setIsAddModalOpen(false);
      setEditingEntry(null);
    } catch (error) {
      console.error('Error saving entry:', error);
      Swal.fire({
        icon: 'error',
        title: t('error'),
        text: editingEntry
          ? (language === 'ar' ? 'فشل تحديث بيانات المريض' : 'Failed to update patient')
          : t('patientAddedWaitingError'),
        confirmButtonColor: '#4f46e5'
      });
    } finally {
      setSubmitting(false);
    }
  }

  function openCallModal(entry: WaitingListEntry) {
    setSelectedEntryForCall(entry);
    setCallStatus(entry.status);
    setAppointmentInfo(entry.appointment_info || '');
    setNotes(entry.notes || '');
    setIsCallModalOpen(true);
  }

  async function handleUpdateCallDetails(e: React.FormEvent) {
    e.preventDefault();
    if (!selectedEntryForCall) return;

    try {
      setSubmitting(true);
      const { error } = await supabase
        .from('waiting_list')
        .update({
          status: callStatus,
          appointment_info: appointmentInfo || null,
          notes: notes || null
        })
        .eq('id', selectedEntryForCall.id);

      if (error) throw error;

      Swal.fire({
        icon: 'success',
        title: t('success'),
        text: t('successSaved'),
        confirmButtonColor: '#4f46e5',
        timer: 1500
      });

      // Update state locally
      setEntries(prev => prev.map(entry => 
        entry.id === selectedEntryForCall.id 
          ? { ...entry, status: callStatus, appointment_info: appointmentInfo || null, notes: notes || null }
          : entry
      ));

      setIsCallModalOpen(false);
      setSelectedEntryForCall(null);
    } catch (error) {
      console.error('Error updating call details:', error);
      Swal.fire({
        icon: 'error',
        title: t('error'),
        text: t('errorSaving'),
        confirmButtonColor: '#4f46e5'
      });
    } finally {
      setSubmitting(false);
    }
  }

  function openAssignModal(entry: WaitingListEntry) {
    setSelectedEntryForAssign(entry);
    setTicketNumber('');
    setAge('');
    setSelectedStudentId('');
    setSelectedTreatmentId('');
    setToothNumber('');
    setSelectedToothClassId('');
    setPayment('unknown');
    
    // Attempt to auto-match treatment from diagnosis
    const diagnosisToTreatment = treatments.find(t => 
      t.name.toLowerCase().includes(entry.diagnosis) || 
      (entry.diagnosis === 'rct' && t.name.toLowerCase().includes('root canal'))
    );
    if (diagnosisToTreatment) {
      setSelectedTreatmentId(diagnosisToTreatment.id);
    }

    setIsAssignModalOpen(true);
    fetchMetadata(); // Refresh available students list
  }

  async function handleAssignPatient(e: React.FormEvent) {
    e.preventDefault();
    if (!selectedEntryForAssign || !organizationId) return;

    if (!ticketNumber.trim() || !selectedStudentId || !selectedTreatmentId || !selectedToothClassId) {
      Swal.fire({
        icon: 'error',
        title: t('error'),
        text: language === 'ar' ? 'يرجى إدخال جميع الحقول المطلوبة للتعيين' : 'Please fill all required fields to assign',
        confirmButtonColor: '#4f46e5'
      });
      return;
    }

    // Validate tooth number for non-pediatric
    if (toothNumber.trim() === '' && selectedToothClassId !== 'pediatric' && selectedToothClassId !== 'a6b61882-9014-41d5-bc4e-862d64a055a4') {
      // Note: 'a6b61882-9014-41d5-bc4e-862d64a055a4' check is a fallback pediatric ID if string check is pediatric
      const selectedClass = toothClasses.find(tc => tc.id === selectedToothClassId);
      if (selectedClass && !selectedClass.name.toLowerCase().includes('pediatric')) {
        Swal.fire({
          icon: 'error',
          title: t('error'),
          text: language === 'ar' ? 'رقم السن مطلوب للحالات غير الأطفال' : 'Tooth number is required for non-pediatric cases',
          confirmButtonColor: '#4f46e5'
        });
        return;
      }
    }

    try {
      setAssigning(true);

      // Check for duplicate ticket number
      const { data: existingTicket, error: ticketError } = await supabase
        .from('patients')
        .select('id')
        .eq('ticket_number', ticketNumber)
        .maybeSingle();

      if (ticketError) throw ticketError;
      if (existingTicket) {
        Swal.fire({
          icon: 'error',
          title: t('error'),
          text: language === 'ar' ? 'رقم التذكرة هذا مستخدم بالفعل' : 'This ticket number is already in use',
          confirmButtonColor: '#4f46e5'
        });
        return;
      }

      // Fetch student details to get their class_year_id and working_days_id
      const assignedStudent = students.find(s => s.id === selectedStudentId);
      if (!assignedStudent) throw new Error('Selected student not found');

      // 1. Insert patient
      const { data: insertedPatient, error: insertError } = await supabase
        .from('patients')
        .insert({
          ticket_number: ticketNumber,
          name: selectedEntryForAssign.patient_name,
          mobile: selectedEntryForAssign.patient_phone,
          age: age ? Number(age) : null,
          student_id: selectedStudentId,
          class_year_id: assignedStudent.class_year_id || null,
          working_days_id: assignedStudent.working_days_id || null,
          treatment_id: selectedTreatmentId,
          tooth_number: toothNumber || '',
          tooth_class_id: selectedToothClassId,
          status: 'in_progress',
          start_date: new Date().toISOString(),
          payment: payment
        })
        .select('id')
        .single();

      if (insertError) throw insertError;

      // 2. Insert patient tooth treatment row
      const { error: treatmentRowError } = await supabase
        .from('patient_tooth_treatments')
        .insert({
          patient_id: insertedPatient.id,
          treatment_id: selectedTreatmentId,
          tooth_number: toothNumber || '',
          tooth_class_id: selectedToothClassId
        });

      if (treatmentRowError) throw treatmentRowError;

      // 3. Recount the student's workload
      await syncStudentWorkload([selectedStudentId], limits);

      // 4. Delete entry from waiting list
      const { error: deleteError } = await supabase
        .from('waiting_list')
        .delete()
        .eq('id', selectedEntryForAssign.id);

      if (deleteError) throw deleteError;

      // Finish successfully
      Swal.fire({
        icon: 'success',
        title: t('success'),
        text: t('waitingPatientConverted'),
        confirmButtonColor: '#4f46e5',
        timer: 2000
      });

      setIsAssignModalOpen(false);
      setSelectedEntryForAssign(null);
      
      // Refresh Waiting List and available students
      fetchWaitingList();
      fetchMetadata();
    } catch (error) {
      console.error('Error converting patient:', error);
      Swal.fire({
        icon: 'error',
        title: t('error'),
        text: language === 'ar' ? 'فشل تعيين المريض. يرجى المحاولة مرة أخرى.' : 'Failed to assign patient. Please try again.',
        confirmButtonColor: '#4f46e5'
      });
    } finally {
      setAssigning(false);
    }
  }

  async function handleDeleteEntry(id: string) {
    const result = await Swal.fire({
      title: t('areYouSure'),
      text: t('deleteWaitingConfirm'),
      icon: 'warning',
      showCancelButton: true,
      confirmButtonColor: '#d33',
      cancelButtonColor: '#6b7280',
      confirmButtonText: t('yesDelete'),
      cancelButtonText: t('cancel')
    });

    if (result.isConfirmed) {
      try {
        const { error } = await supabase
          .from('waiting_list')
          .delete()
          .eq('id', id);

        if (error) throw error;

        Swal.fire({
          title: t('deleted'),
          icon: 'success',
          confirmButtonColor: '#4f46e5',
          timer: 1500
        });

        setEntries(prev => prev.filter(entry => entry.id !== id));
      } catch (error) {
        console.error('Error deleting waiting list entry:', error);
        Swal.fire({
          icon: 'error',
          title: t('error'),
          text: t('errorSaving'),
          confirmButtonColor: '#4f46e5'
        });
      }
    }
  }

  const filteredEntries = useMemo(() => {
    const term = searchTerm.toLowerCase().trim();
    if (!term) return entries;
    return entries.filter(entry =>
      entry.patient_name.toLowerCase().includes(term) ||
      entry.patient_phone.includes(term) ||
      entry.city.toLowerCase().includes(term) ||
      (entry.appointment_info && entry.appointment_info.toLowerCase().includes(term)) ||
      (entry.notes && entry.notes.toLowerCase().includes(term))
    );
  }, [entries, searchTerm]);

  const getDiagnosisLabel = (diag: typeof DIAGNOSES[number]) => {
    const key = `diag${diag.charAt(0).toUpperCase()}${diag.slice(1)}`;
    return t(key);
  };

  const formatAppointmentDate = (dateStr: string | null) => {
    if (!dateStr) return '';
    if (/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) {
      const [year, month, day] = dateStr.split('-');
      return `${day}/${month}/${year}`;
    }
    const d = new Date(dateStr);
    if (!isNaN(d.getTime())) {
      const day = String(d.getDate()).padStart(2, '0');
      const month = String(d.getMonth() + 1).padStart(2, '0');
      const year = d.getFullYear();
      return `${day}/${month}/${year}`;
    }
    return dateStr;
  };

  const getStatusBadge = (status: 'pending' | 'answered' | 'no_answer') => {
    switch (status) {
      case 'answered':
        return (
          <span className="px-3 py-1 inline-flex text-xs leading-5 font-semibold rounded-full bg-green-100 dark:bg-green-900 text-green-800 dark:text-green-200">
            {t('waitingStatusAnswered')}
          </span>
        );
      case 'no_answer':
        return (
          <span className="px-3 py-1 inline-flex text-xs leading-5 font-semibold rounded-full bg-red-100 dark:bg-red-900 text-red-800 dark:text-red-200">
            {t('waitingStatusNoAnswer')}
          </span>
        );
      default:
        return (
          <span className="px-3 py-1 inline-flex text-xs leading-5 font-semibold rounded-full bg-gray-100 dark:bg-gray-700 text-gray-800 dark:text-gray-200">
            {t('waitingStatusPending')}
          </span>
        );
    }
  };

  const formatAddedDate = (dateStr: string) => {
    const d = new Date(dateStr);
    if (language === 'ar') {
      return d.toLocaleString('ar-EG');
    }
    const day = String(d.getDate()).padStart(2, '0');
    const month = String(d.getMonth() + 1).padStart(2, '0');
    const year = d.getFullYear();
    
    let hours = d.getHours();
    const minutes = String(d.getMinutes()).padStart(2, '0');
    const ampm = hours >= 12 ? 'PM' : 'AM';
    hours = hours % 12;
    hours = hours ? hours : 12;
    const hoursStr = String(hours).padStart(2, '0');
    
    return `${day}/${month}/${year} ${hoursStr}:${minutes} ${ampm}`;
  };

  const statusTone = { pending: 'neutral', answered: 'success', no_answer: 'danger' } as const;
  const statusLabel = (s: 'pending' | 'answered' | 'no_answer') =>
    s === 'answered' ? t('waitingStatusAnswered') : s === 'no_answer' ? t('waitingStatusNoAnswer') : t('waitingStatusPending');
  const countStatus = (s: string) => (s === 'all' ? entries.length : entries.filter((e) => e.status === s).length);
  const visibleEntries = statusTab === 'all' ? filteredEntries : filteredEntries.filter((e) => e.status === statusTab);

  const openAddModal = () => {
    setEditingEntry(null);
    setPatientName('');
    setPatientPhone('');
    setCity('');
    setDiagnosis('rct');
    setIsAddModalOpen(true);
  };

  const EntryActions = ({ entry }: { entry: WaitingListEntry }) => (
    <div className="flex items-center justify-end gap-0.5">
      <button onClick={() => openAssignModal(entry)} className="btn btn-sm btn-secondary me-1 text-emerald-700 dark:text-emerald-400" title={t('assignToStudent')}>
        <UserCheck className="h-3.5 w-3.5" />
        {tr('Assign', 'تعيين')}
      </button>
      <button onClick={() => openCallModal(entry)} className="icon-btn h-8 w-8" title={t('updateCallDetails')} aria-label={t('updateCallDetails')}>
        <PhoneCall className="h-4 w-4" />
      </button>
      <button onClick={() => openEditModal(entry)} className="icon-btn h-8 w-8" title={t('edit')} aria-label={t('edit')}>
        <Edit3 className="h-4 w-4" />
      </button>
      <button onClick={() => handleDeleteEntry(entry.id)} className="icon-btn icon-btn-danger h-8 w-8" title={t('delete')} aria-label={t('delete')}>
        <Trash2 className="h-4 w-4" />
      </button>
    </div>
  );

  return (
    <div className="space-y-5">
      <PageHeader
        title={t('waitingListTitle')}
        description={tr(`${entries.length} people waiting · ${countStatus('pending')} not called yet`, `${entries.length} في الانتظار · ${countStatus('pending')} لم يتم الاتصال بهم`)}
        actions={
          <button onClick={openAddModal} className="btn btn-primary">
            <Plus className="h-4 w-4" />
            {t('addPatientToWaitingList')}
          </button>
        }
      />

      <div className="flex flex-col gap-3 lg:flex-row lg:items-center">
        <Segmented
          value={statusTab}
          onChange={setStatusTab}
          options={[
            { value: 'all', label: t('All'), count: countStatus('all') },
            { value: 'pending', label: t('waitingStatusPending'), count: countStatus('pending') },
            { value: 'answered', label: t('waitingStatusAnswered'), count: countStatus('answered') },
            { value: 'no_answer', label: t('waitingStatusNoAnswer'), count: countStatus('no_answer') },
          ]}
        />
        <SearchInput className="flex-1" value={searchTerm} onChange={setSearchTerm} placeholder={t('searchWaitingList')} />
      </div>

      {loading ? (
        <div className="card"><TableSkeleton /></div>
      ) : visibleEntries.length === 0 ? (
        <div className="card">
          <EmptyState
            icon={<Clock className="h-5 w-5" />}
            title={entries.length === 0 ? t('noWaitingPatients') : t('No results')}
            action={entries.length === 0 ? <button onClick={openAddModal} className="btn btn-primary"><Plus className="h-4 w-4" />{t('addPatientToWaitingList')}</button> : undefined}
          />
        </div>
      ) : (
        <>
          {/* Table (laptop and up) */}
          <div className="card hidden overflow-hidden lg:block">
            <div className="overflow-x-auto">
              <table className="data-table">
                <thead>
                  <tr>
                    <th>{t('patientName')}</th>
                    <th>{t('patientPhone')}</th>
                    <th>{t('diagnosis')}</th>
                    <th>{t('callStatus')}</th>
                    <th>{t('appointmentInfo')}</th>
                    <th>{t('notes')}</th>
                    <th>{t('addedDate')}</th>
                    <th className="col-sticky"><span className="sr-only">{t('actions')}</span></th>
                  </tr>
                </thead>
                <tbody>
                  {visibleEntries.map((entry) => (
                    <tr key={entry.id}>
                      <td>
                        <p className="font-medium text-gray-900 dark:text-white">{entry.patient_name}</p>
                        <p className="text-xs text-gray-500 dark:text-gray-400">{entry.city}</p>
                      </td>
                      <td>
                        <div className="flex items-center gap-1.5">
                          <a href={`tel:${entry.patient_phone}`} dir="ltr" className="tabular hover:text-brand-700 hover:underline">{entry.patient_phone}</a>
                          <WhatsAppButton phone={entry.patient_phone} size="xs" />
                        </div>
                      </td>
                      <td><Badge tone="info">{getDiagnosisLabel(entry.diagnosis)}</Badge></td>
                      <td>
                        <button onClick={() => openCallModal(entry)} className="hover:opacity-80" title={t('updateCallDetails')}>
                          <Badge tone={statusTone[entry.status]} dot>{statusLabel(entry.status)}</Badge>
                        </button>
                      </td>
                      <td>{entry.appointment_info ? formatAppointmentDate(entry.appointment_info) : <span className="text-gray-400">—</span>}</td>
                      <td className="max-w-[12rem] truncate" title={entry.notes || ''}>{entry.notes || <span className="text-gray-400">—</span>}</td>
                      <td title={formatAddedDate(entry.created_at)}>{formatDay(entry.created_at, language)}</td>
                      <td className="col-sticky py-1.5"><EntryActions entry={entry} /></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          {/* Cards (phones and tablets) */}
          <div className="grid gap-3 sm:grid-cols-2 lg:hidden">
            {visibleEntries.map((entry) => (
              <div key={entry.id} className="card flex flex-col p-4">
                <div className="flex-1">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="truncate font-semibold text-gray-900 dark:text-white">{entry.patient_name}</p>
                      <p className="text-xs text-gray-500 dark:text-gray-400">{entry.city} · {formatDay(entry.created_at, language)}</p>
                    </div>
                    <Badge tone="info">{getDiagnosisLabel(entry.diagnosis)}</Badge>
                  </div>
                  <div className="mt-3 flex flex-wrap items-center gap-2 text-sm">
                    <a href={`tel:${entry.patient_phone}`} dir="ltr" className="tabular font-medium text-brand-700 dark:text-brand-300">{entry.patient_phone}</a>
                    <WhatsAppButton phone={entry.patient_phone} size="xs" />
                    <Badge tone={statusTone[entry.status]} dot>{statusLabel(entry.status)}</Badge>
                  </div>
                  {(entry.appointment_info || entry.notes) && (
                    <div className="mt-2 space-y-1 text-xs text-gray-600 dark:text-gray-300">
                      {entry.appointment_info && <p><span className="text-gray-400">{t('appointmentInfo')}:</span> {formatAppointmentDate(entry.appointment_info)}</p>}
                      {entry.notes && <p className="line-clamp-2"><span className="text-gray-400">{t('notes')}:</span> {entry.notes}</p>}
                    </div>
                  )}
                </div>
                <div className="mt-3 border-t border-gray-100 pt-2 dark:border-gray-800">
                  <EntryActions entry={entry} />
                </div>
              </div>
            ))}
          </div>
        </>
      )}

      {/* Modal - Add Patient to Waiting List */}
      {isAddModalOpen && (
      <Modal onClose={() => { setIsAddModalOpen(false); setEditingEntry(null); }} title={editingEntry ? (language === 'ar' ? 'تعديل بيانات المريض' : 'Edit Patient Information') : t('addPatientToWaitingList')} size="md">
        <form onSubmit={handleAddEntry} className="space-y-4">
          <div>
            <label className="label">
              {t('patientName')} *
            </label>
            <input
              type="text"
              required
              value={patientName}
              onChange={(e) => setPatientName(e.target.value)}
              className="input"
            />
          </div>

          <div>
            <label className="label">
              {t('patientPhone')} *
            </label>
            <input
              type="tel"
              required
              value={patientPhone}
              onChange={(e) => setPatientPhone(e.target.value)}
              className="input"
            />
          </div>

          <div>
            <label className="label">
              {t('city')} *
            </label>
            <input
              type="text"
              required
              value={city}
              onChange={(e) => setCity(e.target.value)}
              className="input"
            />
          </div>

          <div>
            <label className="label">
              {t('diagnosis')} *
            </label>
            <select
              value={diagnosis}
              onChange={(e) => setDiagnosis(e.target.value as typeof DIAGNOSES[number])}
              className="input"
            >
              {DIAGNOSES.map((diag) => (
                <option key={diag} value={diag}>
                  {getDiagnosisLabel(diag)}
                </option>
              ))}
            </select>
          </div>

          <div className="flex flex-col-reverse gap-2 border-t border-gray-100 pt-4 dark:border-gray-800 sm:flex-row sm:justify-end">
            <button
              type="button"
              onClick={() => setIsAddModalOpen(false)}
              className="btn btn-secondary"
              disabled={submitting}
            >
              {t('cancel')}
            </button>
            <button
              type="submit"
              className="btn btn-primary"
              disabled={submitting}
            >
              {submitting ? t('loading') : t('save')}
            </button>
          </div>
        </form>
      </Modal>
      )}

      {/* Modal - Update Call details & Notes */}
      {isCallModalOpen && selectedEntryForCall && (
      <Modal onClose={() => { setIsCallModalOpen(false); setSelectedEntryForCall(null); }} title={t('updateCallDetails')} size="md">
        <form onSubmit={handleUpdateCallDetails} className="space-y-4">
          <div>
            <label className="label">
              {t('callStatus')} *
            </label>
            <select
              value={callStatus}
              onChange={(e) => setCallStatus(e.target.value as 'pending' | 'answered' | 'no_answer')}
              className="input"
            >
              <option value="pending">{t('waitingStatusPending')}</option>
              <option value="answered">{t('waitingStatusAnswered')}</option>
              <option value="no_answer">{t('waitingStatusNoAnswer')}</option>
            </select>
          </div>

          <div>
            <label className="label">
              {t('appointmentInfo')}
            </label>
            <input
              type="date"
              value={appointmentInfo}
              onChange={(e) => setAppointmentInfo(e.target.value)}
              className="input"
            />
          </div>

          <div>
            <label className="label">
              {t('notes')}
            </label>
            <textarea
              rows={4}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder={language === 'ar' ? 'ملاحظات أخرى...' : 'Any other notes...'}
              className="input"
            />
          </div>

          <div className="flex flex-col-reverse gap-2 border-t border-gray-100 pt-4 dark:border-gray-800 sm:flex-row sm:justify-end">
            <button
              type="button"
              onClick={() => { setIsCallModalOpen(false); setSelectedEntryForCall(null); }}
              className="btn btn-secondary"
              disabled={submitting}
            >
              {t('cancel')}
            </button>
            <button
              type="submit"
              className="btn btn-primary"
              disabled={submitting}
            >
              {submitting ? t('loading') : t('save')}
            </button>
          </div>
        </form>
      </Modal>
      )}

      {/* Modal - Assign Waiting List Patient to Student */}
      {isAssignModalOpen && selectedEntryForAssign && (
      <Modal onClose={() => { setIsAssignModalOpen(false); setSelectedEntryForAssign(null); }} title={t('assignToStudent')} icon={<UserCheck className="h-5 w-5" />} size="lg">
        <form onSubmit={handleAssignPatient} className="space-y-4">
          <div className="bg-indigo-50 dark:bg-indigo-950/20 p-3 rounded-lg text-sm text-indigo-900 dark:text-indigo-200">
            <p><strong>{t('patientName')}:</strong> {selectedEntryForAssign.patient_name}</p>
            <p><strong>{t('patientPhone')}:</strong> {selectedEntryForAssign.patient_phone}</p>
            <p><strong>{t('city')}:</strong> {selectedEntryForAssign.city}</p>
            <p><strong>{t('diagnosis')} {language === 'ar' ? 'المطلوب' : 'Requested'}:</strong> {getDiagnosisLabel(selectedEntryForAssign.diagnosis)}</p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="label">
                {t('ticketNumber')} *
              </label>
              <input
                type="text"
                required
                value={ticketNumber}
                onChange={(e) => setTicketNumber(e.target.value)}
                className="input"
              />
            </div>

            <div>
              <label className="label">
                {language === 'ar' ? 'العمر' : 'Age'}
              </label>
              <input
                type="number"
                value={age}
                onChange={(e) => setAge(e.target.value ? Number(e.target.value) : '')}
                className="input"
              />
            </div>
          </div>

          <div>
            <label className="label">
              {t('assignedStudent')} *
            </label>
            <select
              required
              value={selectedStudentId}
              onChange={(e) => setSelectedStudentId(e.target.value)}
              className="input"
            >
              <option value="">{language === 'ar' ? 'اختر الطالب...' : 'Select student...'}</option>
              {students.map(s => (
                <option key={s.id} value={s.id}>
                  {s.name} · {s.patients_in_progress || 0}/{effectiveLimit(s.id, limits)}{s.city ? ` · ${s.city}` : ''}
                </option>
              ))}
            </select>
            {students.length === 0 && (
              <p className="text-xs text-red-500 mt-1">
                {language === 'ar' ? 'لا يوجد طلاب متاحين حالياً.' : 'No available registered students found.'}
              </p>
            )}
          </div>

          <div className="border-t dark:border-gray-700 my-4 pt-3">
            <h4 className="text-md font-semibold text-gray-800 dark:text-gray-200 mb-3">
              {language === 'ar' ? 'تفاصيل السن والعلاج' : 'Tooth & Treatment Details'}
            </h4>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="label">
                  {t('treatmentName')} *
                </label>
                <select
                  required
                  value={selectedTreatmentId}
                  onChange={(e) => setSelectedTreatmentId(e.target.value)}
                  className="input"
                >
                  <option value="">{language === 'ar' ? 'اختر العلاج...' : 'Select treatment...'}</option>
                  {treatments.map(t => (
                    <option key={t.id} value={t.id}>{t.name}</option>
                  ))}
                </select>
              </div>

              <div>
                <label className="label">
                  {t('toothClass')} *
                </label>
                <select
                  required
                  value={selectedToothClassId}
                  onChange={(e) => setSelectedToothClassId(e.target.value)}
                  className="input"
                >
                  <option value="">{language === 'ar' ? 'اختر التصنيف...' : 'Select class...'}</option>
                  {toothClasses.map(tc => (
                    <option key={tc.id} value={tc.id}>
                      {tc.name === 'pediatric' ? (language === 'ar' ? 'أطفال' : 'pediatric') : tc.name}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 mt-3">
              <div>
                <label className="label">
                  {language === 'ar' ? 'رقم السن' : 'Tooth Number'} (أدخل رقم السن أو اتركه فارغاً للأطفال)
                </label>
                <input
                  type="text"
                  value={toothNumber}
                  onChange={(e) => setToothNumber(e.target.value)}
                  className="input"
                />
              </div>

              <div>
                <label className="label">
                  {language === 'ar' ? 'طريقة الدفع' : 'Payment Type'}
                </label>
                <select
                  value={payment}
                  onChange={(e) => setPayment(e.target.value as 'free' | 'economical' | 'unknown')}
                  className="input"
                >
                  <option value="unknown">{language === 'ar' ? 'غير معروف' : 'Unknown'}</option>
                  <option value="free">{language === 'ar' ? 'مجاني' : 'Free'}</option>
                  <option value="economical">{language === 'ar' ? 'اقتصادي' : 'Economical'}</option>
                </select>
              </div>
            </div>
          </div>

          <div className="flex flex-col-reverse gap-2 border-t border-gray-100 pt-4 dark:border-gray-800 sm:flex-row sm:justify-end">
            <button
              type="button"
              onClick={() => { setIsAssignModalOpen(false); setSelectedEntryForAssign(null); }}
              className="btn btn-secondary"
              disabled={assigning}
            >
              {t('cancel')}
            </button>
            <button
              type="submit"
              className="btn btn-success"
              disabled={assigning}
            >
              {assigning ? t('loading') : t('assignToStudent')}
            </button>
          </div>
        </form>
      </Modal>
      )}
    </div>
  );
}
