'use client';

import { useState } from 'react';
import { Button } from '@/components/ui/Button';
import { endpoints } from '@/services/api';

export function ExportButton({ projectId, type, format, children }) {
  const [pending, setPending] = useState(false);
  const [message, setMessage] = useState('');

  async function download() {
    setPending(true);
    setMessage('');
    try {
      const response = await endpoints.export(projectId, type, format);
      const url = URL.createObjectURL(response.data);
      const link = document.createElement('a');
      link.href = url;
      link.download = type + '.' + format;
      link.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
      if (response.headers['x-export-truncated'] === 'true') setMessage('Download limited to the most recent records that fit the export limits.');
    } catch {
      setMessage('Download failed. Check your dashboard access and try again.');
    } finally {
      setPending(false);
    }
  }

  return <div>
    <Button variant="outline" onClick={download} disabled={pending}>{children}</Button>
    {message && <p role="status" className="mt-1 text-xs text-muted">{message}</p>}
  </div>;
}
