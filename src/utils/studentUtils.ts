// src/utils/studentUtils.ts
import { supabase } from '../lib/supabase';

/** Patients a student may carry at once when nothing else is configured. */
export const DEFAULT_PATIENT_LIMIT = 2;

export interface PatientLimits {
  global: number;
  perStudent: Record<string, number>;
}

/** Reads the clinic-wide limit and every per-student override in one go. */
export async function fetchPatientLimits(): Promise<PatientLimits> {
  const [globalRes, perStudentRes] = await Promise.all([
    supabase.from('organization_settings').select('global_patient_limit').limit(1).maybeSingle(),
    supabase.from('student_limits').select('student_id, max_patients'),
  ]);
  const perStudent: Record<string, number> = {};
  (perStudentRes.data || []).forEach((row: { student_id: string; max_patients: number }) => {
    if (row.max_patients > 0) perStudent[row.student_id] = row.max_patients;
  });
  const global = Number(globalRes.data?.global_patient_limit) || DEFAULT_PATIENT_LIMIT;
  return { global, perStudent };
}

export function effectiveLimit(studentId: string, limits: PatientLimits): number {
  return limits.perStudent[studentId] || limits.global;
}

/** A student can take another patient while registered and under their limit. */
export function canTakePatient(
  student: { id: string; registration_status: string; patients_in_progress?: number | null },
  limits: PatientLimits
): boolean {
  return (
    student.registration_status === 'registered' &&
    (student.patients_in_progress || 0) < effectiveLimit(student.id, limits)
  );
}

/**
 * Recounts a student's workload from their patients and stores it.
 *
 * Counters used to be nudged by hand (+1 here, "available" there) from several
 * screens, and deleting, cancelling or reassigning a patient never decremented
 * them, so students stayed "full" for good. The patient rows are the source of
 * truth: every change to a patient calls this for the students it touched.
 */
export async function syncStudentWorkload(
  studentIds: Array<string | null | undefined>,
  limits?: PatientLimits
): Promise<void> {
  const ids = [...new Set(studentIds.filter((id): id is string => !!id))];
  if (ids.length === 0) return;
  const lim = limits || (await fetchPatientLimits());

  await Promise.all(
    ids.map(async (studentId) => {
      const { data, error } = await supabase.from('patients').select('status').eq('student_id', studentId);
      if (error) throw error;
      const inProgress = (data || []).filter((p) => p.status === 'in_progress').length;
      const completed = (data || []).filter((p) => p.status === 'completed').length;
      const { error: updateError } = await supabase
        .from('students')
        .update({
          patients_in_progress: inProgress,
          patients_completed: completed,
          is_available: inProgress < effectiveLimit(studentId, lim),
        })
        .eq('id', studentId);
      if (updateError) throw updateError;
    })
  );
}

/** @deprecated kept for callers outside this module; use syncStudentWorkload. */
export async function updateStudentPatientCounts(studentId: string) {
  await syncStudentWorkload([studentId]);
}

/**
 * Moves a patient to a new status, sets the dates that go with it and
 * re-syncs the workload of the student(s) involved.
 */
export async function handlePatientStatusChange(
  patientId: string,
  newStatus: string,
  currentPatient: {
    id: string;
    student_id: string;
    previousStudentId?: string;
    status: string;
    start_date?: string | null;
    end_date?: string | null;
  },
  onSuccess?: () => void
) {
  const nowIso = new Date().toISOString();
  const updates: { status: string; start_date?: string | null; end_date: string | null } = {
    status: newStatus,
    end_date: newStatus === 'completed' ? nowIso : null,
  };
  if (newStatus === 'in_progress' && !currentPatient.start_date) updates.start_date = nowIso;
  if (newStatus === 'pending') updates.start_date = null;

  const { error } = await supabase.from('patients').update(updates).eq('id', patientId);
  if (error) throw error;

  await syncStudentWorkload([currentPatient.student_id, currentPatient.previousStudentId]);
  if (onSuccess) onSuccess();
  return updates;
}
