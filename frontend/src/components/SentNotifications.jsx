import {Skeleton} from './Skeleton'
import { useEffect, useState } from 'react';
import { sentNotifications, recallNotification } from '../services/api';

const dateLabel = value => new Date(value).toLocaleString();

export default function SentNotifications() {
  const [page, setPage] = useState(1);
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [waiting, setWaiting] = useState(false);
  const [reload, setReload] = useState(0);

  useEffect(() => {
    let active = true;
    setData(null);
    setError('');
    setWaiting(false);
    let timer;
    let attempts = 0;
    async function load() {
      try {
        const response = await sentNotifications(page);
        if (active) setData(response.data);
      } catch (err) {
        if (!active) return;
        const status = err.response?.status;
        if (status === 404 && page > 1) {
          setPage(1);
          return;
        }
        if ([404, 502, 503, 504].includes(status) && attempts < 24) {
          attempts += 1;
          setWaiting(true);
          timer = window.setTimeout(load, 10000);
          return;
        }
        setError(status === 403 ? 'Manager access is required to view sent notifications.'
          : 'Could not load sent notifications.');
      }
    }
    load();
    return () => {
      active = false;
      window.clearTimeout(timer);
    };
  }, [page, reload]);

  async function recall(item) {
    if (busy || !window.confirm(`Remove this notification from all ${item.recipients.length} recipient inboxes? Only managers will retain a copy.\n\n${item.message}`)) return;
    setBusy(true);
    setError('');
    try {
      const response = await recallNotification(item.id);
      setData(previous => ({ ...previous, results: previous.results.map(row =>
        row.id === item.id ? { ...row, ...response.data } : row) }));
    } catch {
      setError('Could not confirm recall. Refresh the history to check its status.');
    } finally {
      setBusy(false);
    }
  }

  return <section className="admin-panel" aria-label="Sent notifications">
    {error && <div className="admin-error" role="alert">{error} <button className="admin-link" onClick={() => setReload(n => n + 1)}>Refresh</button></div>}
    {!data && !error && !waiting && <Skeleton page="history"/>}
    {!data && !error && waiting && <p role="status" className="p-5">Sent history is temporarily unavailable. Retrying automatically…</p>}
    {data?.count === 0 && <p className="p-5">No notifications sent yet.</p>}
    <div className="divide-y divide-slate-200">
      {data?.results.map(item => <article key={item.id} className="p-5 sm:p-6 space-y-3 [overflow-wrap:anywhere]">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h2 className="text-sm font-semibold">{item.title}</h2>
          <time className="text-xs text-slate-500" dateTime={item.sent_at}>{dateLabel(item.sent_at)}</time>
        </div>
        <p className="text-sm whitespace-pre-wrap">{item.message}</p>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <details className="text-sm text-slate-600 min-w-0">
            <summary className="cursor-pointer">{item.recipients.length} {item.recipients.length === 1 ? 'recipient' : 'recipients'}</summary>
            <p className="mt-2">{item.recipients.join(', ')}</p>
          </details>
          {item.recalled_at
            ? <span role="status" className="text-sm text-slate-600">Recalled by {item.recalled_by} · {dateLabel(item.recalled_at)}</span>
            : <button disabled={busy} className="admin-button danger" onClick={() => recall(item)}>Recall for everyone</button>}
        </div>
      </article>)}
    </div>
    {data && (data.previous || data.next) && <footer className="admin-form-footer">
      <button className="admin-button" disabled={busy || !data.previous} onClick={() => setPage(page - 1)}>Newer</button>
      <button className="admin-button" disabled={busy || !data.next} onClick={() => setPage(page + 1)}>Older</button>
    </footer>}
  </section>;
}
