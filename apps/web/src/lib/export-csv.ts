import { apiClient } from './api-client';

export async function downloadCsv(url: string, filename: string, params?: Record<string, unknown>) {
  const res = await apiClient.get(url, { params, responseType: 'blob' });
  const blob = new Blob([res.data], { type: 'text/csv;charset=utf-8' });
  const href = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = href;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(href);
}
