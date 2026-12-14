import {Skeleton} from './Skeleton'
import { useEffect, useState } from 'react';
import { notificationRecipients, sendNotification } from '../services/api';

import API from '../services/api'
import {attendanceAuth} from '../services/attendanceClock'
import ScheduledList from './ScheduledList'
import SentNotifications from './SentNotifications';

const presets = [
  'Please come to the lab as soon as possible.',
  'Please join the team meeting now.',
  'Please submit your daily work update.',
  'Please remember to check out before leaving.',
];

export default function ManagerNotifications() {
  const [tab, setTab] = useState('compose');
  const [later, schedule] = useState(false);
  const [when, setWhen] = useState('');
  const [frequency, repeat] = useState('once');
  const [editing, edit] = useState(null);
  function reset(){
    edit(null); setMessage(''); setSelected([]); setSearch(''); setGroup('selected');
    schedule(false); setWhen(''); repeat('once'); setError('');
  }
  function change(row){
    setTab('compose'); setReceipt(''); setError(''); setSearch('');
    edit(row); setMessage(row.message); setSelected(row.recipients); setGroup(row.audience);
    schedule(true); repeat(row.frequency);
    setWhen(new Date(Date.parse(row.next_send)+330*60000).toISOString().slice(0,16));
  }
  const [people, setPeople] = useState(null);
  const [group, setGroup] = useState('selected');
  const [selected, setSelected] = useState([]);
  const [search, setSearch] = useState('');
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [receipt, setReceipt] = useState('');

  useEffect(() => {
    let active = true;
    notificationRecipients().then(({ data }) => {
      if (active) setPeople(data);
    }).catch(() => {
      if (active) setError('Could not load recipients. Refresh the page to try again.');
    });
    return () => { active = false; };
  }, []);

  const ids = group === 'selected' ? selected :
    (people || []).filter(p => group === 'all' || p.role === group).map(p => p.id);
  const matches = (people || []).filter(p =>
    [p.name, p.code, p.role].join(' ').toLowerCase().includes(search.trim().toLowerCase()));

  async function submit(event) {
    event.preventDefault();
    if (busy || !ids.length || !message.trim()) return;
    setBusy(true);
    setError('');
    setReceipt('');
    try {
      if(later){
        const payload = {message:message.trim(), audience:group, recipients:group==='selected'?ids:[],
          next_send:when+':00+05:30', frequency, revision:editing?.revision};
        const url='notifications/scheduled/';
        if(editing) await API.put(url+editing.id+'/',payload,attendanceAuth());
        else await API.post(url,payload,attendanceAuth());
        reset(); setTab('scheduled'); return;
      }
      const { data } = await sendNotification(ids, message.trim());
      setReceipt(`Notification sent to ${data.sent} ${data.sent === 1 ? 'person' : 'people'}.`);
      setMessage('');
      setSelected([]);
      setSearch('');
      setGroup('selected');
    } catch (err) {
      setError(err.response?.data?.detail || 'Could not confirm delivery. Check your connection before retrying.');
    } finally {
      setBusy(false);
    }
  }

  return <div className="w-full max-w-4xl space-y-5">
    <header className="admin-page-heading"><div><h1>Notifications</h1>
      <p>Send a message to the notification bell in the employee portal.</p>
    </div></header>
    <div className="admin-tabs">
      {['compose','scheduled','history'].map((t,i)=><button key={t} disabled={busy} aria-pressed={tab===t}
        onClick={()=>{if(editing)reset(); setTab(t)}}>{['Compose','Scheduled','Sent history'][i]}</button>)}
    </div>
    {tab==='scheduled' ? <ScheduledList people={people} change={change}/> : tab==='history' ? <SentNotifications /> : <>
    {receipt && <p role="status" className="admin-notice">{receipt}</p>}
    {!people ? (error ? <p role="alert">{error}</p> : <Skeleton page="notifications"/>) :
      <form className="admin-panel" onSubmit={submit} onChange={() => setReceipt('')}>
        <fieldset disabled={busy} className="min-w-0 space-y-6 p-5 sm:p-7">
          <div className="admin-field">
            <label htmlFor="audience">Send to</label>
            <select id="audience" value={group} onChange={e => setGroup(e.target.value)}>
              <option value="selected">Select people</option>
              <option value="employee">All employees</option>
              <option value="intern">All interns</option>
              <option value="all">Everyone (employees and interns)</option>
            </select>
            {group === 'selected' && <>
              <input className="my-2" type="search" aria-label="Search recipients" placeholder="Search by name, ID or role" value={search} onChange={e => setSearch(e.target.value)} />
              <div className="max-h-52 overflow-y-auto rounded-lg border border-slate-200 divide-y divide-slate-100">
                {matches.map(p => <label style={{display:'flex',margin:0}} key={p.id} className="flex items-center gap-3 px-3 py-3 cursor-pointer hover:bg-slate-50">
                  <input type="checkbox" className="accent-red-700" style={{width:18,height:18,minHeight:18,flexShrink:0}} checked={selected.includes(p.id)}
                    onChange={e => setSelected(e.target.checked ? [...selected,p.id] : selected.filter(id => id !== p.id))} />
                  <span className="break-words">{p.name} <span className="text-xs text-slate-500"> · {p.code} · {p.role}</span></span>
                </label>)}
                {!matches.length && <p className="p-3 text-sm">No recipients found.</p>}
              </div>
            </>}
          </div>
          <div className="admin-field">
            <label htmlFor="preset">Message template</label>
            <select id="preset" value={presets.includes(message) ? message : ''} onChange={e => setMessage(e.target.value)}>
              <option value="">Custom message</option>
              {presets.map(text => <option key={text}>{text}</option>)}
            </select>
          </div>
          <div className="admin-field">
            <label htmlFor="notice">Message</label>
            <textarea className="w-full rounded-lg border border-slate-300 p-3" id="notice" rows={4} maxLength={1000} required value={message} placeholder="Type a message or edit a template…" onChange={e => setMessage(e.target.value)} />
            <span className="text-right text-xs text-slate-500">{message.length} / 1,000</span>
          </div>
          <div className="admin-field">
            <label htmlFor="delivery">Delivery</label>
            <select id="delivery" disabled={!!editing} value={later?'later':'now'} onChange={e=>schedule(e.target.value==='later')}>
              <option value="now">Send now</option><option value="later">Schedule for later</option>
            </select>
          </div>
          {later && <div className="grid gap-4 sm:grid-cols-2">
            <label className="admin-field min-w-0">Date and time (IST)
              <input type="datetime-local" required value={when} onChange={e=>setWhen(e.target.value)}/>
            </label>
            <label className="admin-field">Repeat
              <select value={frequency} onChange={e=>repeat(e.target.value)}>
                <option value="once">Once</option><option value="daily">Daily</option>
                <option value="weekly">Weekly</option><option value="monthly">Monthly</option>
              </select>
            </label>
            {group!=='selected' && <small>Group membership is checked when the message is sent.</small>}
          </div>}
          {error && <p role="alert" className="admin-error">{error}</p>}
          <div className="flex flex-wrap items-center justify-between gap-3">
            <span aria-live="polite" className="text-sm">{ids.length} {ids.length === 1 ? 'recipient' : 'recipients'}</span>
            {editing && <button type="button" className="admin-button" onClick={()=>{reset();setTab('scheduled')}}>Cancel edit</button>}
            <button type="submit" className="admin-button primary" disabled={busy || !ids.length || !message.trim()}>{busy ? 'Please wait…' : editing ? 'Save changes' : later ? 'Schedule notification' : 'Send notification'}</button>
          </div>
        </fieldset>
      </form>}</> }
  </div>;
}
