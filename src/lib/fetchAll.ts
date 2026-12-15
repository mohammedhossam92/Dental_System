import type { PostgrestError } from '@supabase/supabase-js';

type PageResult<T> = PromiseLike<{ data: T[] | null; error: PostgrestError | null }>;

/**
 * Supabase returns at most 1,000 rows per request. Lists and dashboard counts
 * that read whole tables were silently cut off past that point; this reads
 * every page. The query passed in must have a stable order.
 */
export async function fetchAll<T>(
  page: (from: number, to: number) => PageResult<T>,
  pageSize = 1000
): Promise<{ data: T[]; error: PostgrestError | null }> {
  const rows: T[] = [];
  for (let from = 0; ; from += pageSize) {
    const { data, error } = await page(from, from + pageSize - 1);
    if (error) return { data: rows, error };
    rows.push(...(data || []));
    if (!data || data.length < pageSize) break;
  }
  return { data: rows, error: null };
}
