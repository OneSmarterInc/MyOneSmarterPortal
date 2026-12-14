import {Skeleton} from './Skeleton'
import {usePullRefresh} from './Loading'
import RecordTable from './RecordTable';
import { personName } from '../utils/personName';
import AttendanceTimeEditor from './AttendanceTimeEditor';
import React, { useState, useEffect, useSyncExternalStore } from 'react';
import { attendanceAuth } from '../services/attendanceClock';
import API, { getAttendance, getUsers } from '../services/api';
import { formatAttendanceTime } from '../utils/attendanceTime';
import { Person, Status } from './AdminUI';
import { checkoutRequest, enqueueReview, subscribeReviews, getReviews, clearSavedReviews } from '../services/attendanceReviewQueue';

export default function PendingAttendance({ initialFilter = 'all' }) {
  const [selection, select] = useState([]);
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState('');
  const [records,setRecords] = useState([]);
  const [users,setUsers] = useState([]);
  const [filter,setFilter] = useState(initialFilter);
  const [view, setView] = useState('pending');
  const [query,setQuery] = useState('');
  const [date,setDate] = useState('');
  const [busy,setBusy] = useState(true);
  const reviews = useSyncExternalStore(subscribeReviews, getReviews);
  const queuedCount = Object.values(reviews).filter(job => ['queued', 'saving'].includes(job.state)).length;
  const [error,setError] = useState('');

  usePullRefresh(refresh, busy || saving || queuedCount>0)
  async function refresh() {
    select([]);
    setBusy(true); setError('');
    clearSavedReviews();
    try { const [a,u] = await Promise.all([getAttendance(),getUsers()]); setRecords(a.data); setUsers(u.data); }
    catch { setError('Unable to load requests. Please try again.'); }
    finally { setBusy(false); }
  }
  useEffect(()=>{refresh();},[]);
  const person = id => users.find(u=>u.id===id) || {};
  function review(record, status) { enqueueReview(record, status); }
  // Hide decisions immediately; the queue saves them serially in the background.
  // Failed decisions become visible again so the administrator can retry.
  const pendingRecords = records.filter(r => view === 'pending' ? r.status === 'Pending' : r.status !== 'Pending').filter(r => !(['queued', 'saving', 'saved'].includes(reviews[r.id]?.state) && reviews[r.id].checkIn === (r.check_in || null) && reviews[r.id].checkOut === (r.check_out || null)));
  const visible=pendingRecords.filter(r=>(filter==='all'||(filter==='out'?checkoutRequest(r):!checkoutRequest(r)))&&(!date||r.date===date)&&[personName(person(r.user)),person(r.user).designation,person(r.user).email,r.date,r.check_in,r.check_out,r.status].join(' ').toLowerCase().includes(query.trim().toLowerCase()));
  useEffect(() => { select([]); setNotice(''); }, [view, query, date, filter]);
  const selected = visible.filter(r => selection.includes(r.id));
  async function approve(status) {
    if (saving || !selected.length || !window.confirm('Approve ' + selected.length + ' selected attendance requests as ' + status.toLowerCase() + '? This will notify the employees.')) return;
    setSaving(true);
    setNotice('');
    setError('');
    try {
      const records = selected.map(({id,date,check_in,check_out}) => ({id,date,check_in,check_out}));
      const {data} = await API.post('attendance/bulk-approve/', {records, status}, attendanceAuth());
      setNotice('Approved ' + data.approved + ' attendance request(s).');
      await refresh();
    } catch (e) {
      setError(e.response?.data?.error || 'Could not confirm approval. Refresh before retrying.');
    } finally { setSaving(false); }
  }
  function pageActions(rows) {
    const ids = rows.map(row => row.props['data-punch']).filter(Boolean);
    if (!ids.length) return null;
    const combined = [...new Set([...selection, ...ids])];
    return <div className="bulk-toolbar">
      <button className="admin-link" disabled={saving || combined.length > 100 || ids.every(id=>selection.includes(id))} onClick={()=>select(combined)}>Select this page</button>
      {!!selected.length && <>
        <span role="status">{selected.length} selected (max 100)</span>
        <button className="admin-link" disabled={saving} onClick={()=>select([])}>Clear</button>
        <button className="admin-button primary" disabled={saving || queuedCount>0} onClick={()=>approve('Present')}>{saving?'Approving…':'Approve selected'}</button>
        <button className="admin-button" disabled={saving || queuedCount>0} onClick={()=>approve('Late')}>Approve as late</button>
      </>}
    </div>;
  }
  if (busy && !saving) return <Skeleton page="pending-attendance"/>
  return <div className="w-full max-w-7xl space-y-5">
    <header className="admin-page-heading"><div><h1>Attendance</h1><p>Review flagged check-ins and check-outs, or browse team history.</p></div><button className="admin-button" disabled={busy||saving||queuedCount>0} onClick={refresh}>Refresh</button></header>
    {notice&&<p role="status">{notice}</p>}
    {error&&<p className="admin-error" role="alert">{error}</p>}
    <section className="admin-panel stitch-attendance">
      <div className="admin-tabs" aria-label="Attendance view">{[['pending','Pending approvals'],['history','Attendance history']].map(([key,label]) => <button key={key} aria-pressed={view === key} onClick={() => { setView(key); if (key === 'history') refresh(); }}>{label}</button>)}</div>
      <div className="admin-tabs" aria-label="Request type">{[['all','All requests'],['in','Check-ins'],['out','Check-outs']].map(([key,label])=><button key={key} aria-pressed={filter===key} onClick={()=>setFilter(key)}>{label} <span className="admin-badge">{pendingRecords.filter(r=>key==='all'||(key==='out'?checkoutRequest(r):!checkoutRequest(r))).length}</span></button>)}</div>
      <details className="stitch-filters"><summary>Search & filters</summary><div className="admin-toolbar p-4"><input aria-label="Search requests" type="search" placeholder="Search name or designation…" value={query} onChange={e=>setQuery(e.target.value)}/><input aria-label="Filter request date" type="date" value={date} onChange={e=>setDate(e.target.value)}/>{(query||date)&&<button className="admin-link" onClick={()=>{setQuery('');setDate('');}}>Clear filters</button>}<span className="text-xs text-slate-500">{visible.length} records</span></div></details>
      <div className="admin-table-scroll"><RecordTable label={view === 'pending' ? 'Attendance approvals' : 'Attendance history'} searchable={false} pageActions={view==='pending'&&!busy?pageActions:undefined}><table className="admin-table"><thead><tr><th>Team member</th><th>Request</th><th>Check-in</th><th>Check-out</th><th>Status</th><th>Actions</th></tr></thead><tbody>
      {!busy&&visible.map(r=><tr key={r.id} data-punch={r.check_in?r.id:undefined}><td><div className="flex items-center gap-3">
        {view==='pending'&&r.check_in&&<input type="checkbox" className="bulk-pick" aria-label={'Select '+personName(person(r.user))+' '+r.date}
          checked={selection.includes(r.id)} disabled={saving || (selection.length>=100&&!selection.includes(r.id))}
          onChange={e=>select(e.target.checked?[...selection,r.id]:selection.filter(id=>id!==r.id))}/>}
        <Person person={person(r.user)}/></div></td><td><strong>{checkoutRequest(r)?'Check-out':'Check-in'}</strong><small className="block text-slate-500 mt-1">{r.date}</small></td><td data-sort-value={r.check_in || ''}>{formatAttendanceTime(r.check_in)}</td><td data-sort-value={r.check_out || ''}>{formatAttendanceTime(r.check_out)}</td><td><Status value={reviews[r.id]?.state === 'saving' ? 'Processing' : reviews[r.id]?.state === 'queued' ? 'Queued' : r.status}/></td><td><div className="stitch-row-actions"><AttendanceTimeEditor record={r} name={personName(person(r.user))} disabled={saving||selection.includes(r.id)||['queued','saving'].includes(reviews[r.id]?.state)} onSaved={updated => setRecords(previous => previous.map(item => item.id === updated.id ? updated : item))}/>{view === 'pending' && <div className="stitch-review-actions" role="group" aria-label="Attendance decision"><button className="admin-button primary" disabled={saving||selection.includes(r.id)||['queued','saving'].includes(reviews[r.id]?.state)} onClick={()=>review(r,'Present')}>{reviews[r.id]?.state === 'saving' ? 'Processing…' : reviews[r.id]?.state === 'queued' ? 'Queued' :r.check_out?'Approve check-out':'Approve check-in'}</button><button className="admin-button" disabled={saving||selection.includes(r.id)||['queued','saving'].includes(reviews[r.id]?.state)} onClick={()=>review(r,'Late')}>Approve as late</button><button className="admin-button danger" disabled={saving||selection.includes(r.id)||['queued','saving'].includes(reviews[r.id]?.state)} onClick={()=>review(r,'Rejected')}>Reject</button></div>}</div>{reviews[r.id]?.state === 'failed' && <p role="alert" className="mt-2 text-xs text-red-700">Decision could not be confirmed. <button type="button" className="underline font-semibold" onClick={() => review(r, reviews[r.id].status)}>Retry decision</button></p>}</td></tr>)}
      {(busy||!visible.length)&&<tr><td colSpan="6" className="admin-empty">{busy?<Skeleton page="pending-attendance"/>:error?'Requests unavailable.':'No records match these filters.'}</td></tr>}
      </tbody></table></RecordTable></div>
    </section>
  </div>;
}
