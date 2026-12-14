import {Skeleton} from '/src/components/Skeleton'
import {usePullRefresh} from '/src/components/Loading'
import RecordTable from '/src/components/RecordTable';
import { personName } from '/src/utils/personName';
import AttendanceTimeEditor from '/src/components/AttendanceTimeEditor';
import React, { useState, useEffect, useSyncExternalStore } from 'react';
import {attendanceAuth} from '/src/services/attendanceClock'
import API, { getAttendance, getUsers } from '/src/services/api';
import { formatAttendanceTime } from '/src/utils/attendanceTime';
import { Avatar, Status, Icon } from '/src/components/AdminUI';
import { checkoutRequest, enqueueReview, subscribeReviews, getReviews, clearSavedReviews } from '/src/services/attendanceReviewQueue';

export default function PendingAttendance({ initialFilter = 'all', corrections }) {
  const [selected,select]=useState([])
  const [decision,confirm]=useState('')
  const [saving,setSaving]=useState(false)
  const [notice,setNotice]=useState('')
  const [records,setRecords] = useState([]);
  const [users,setUsers] = useState([]);
  const [filter,setFilter] = useState(initialFilter);
  const [view, setView] = useState('pending');
  const [query,setQuery] = useState('');
  const [date,setDate] = useState('');
  const [busy,setBusy] = useState(true);
  const reviews = useSyncExternalStore(subscribeReviews, getReviews);
  const queuedCount = Object.values(reviews).filter(job => ['queued', 'saving'].includes(job.state)).length;
  const hadQueue=React.useRef(false)
  useEffect(()=>{
    if (hadQueue.current && !queuedCount) window.dispatchEvent(new Event('attendanceReviewed'))
    hadQueue.current=queuedCount>0
  },[queuedCount])
  const [error,setError] = useState('');

  usePullRefresh(refresh, busy || saving || queuedCount>0)
  async function refresh() {
    select([]);setBusy(true); setError('');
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

  const [limit,more]=useState(20)
  useEffect(()=>{select([]);setNotice('')},[view,filter,query])
  const page=visible.slice(0,limit)
  const eligible=page.filter(r=>r.check_in)
  const chosen=eligible.filter(r=>selected.includes(r.id))
  async function approve(){
    if(saving||!chosen.length)return
    setSaving(true);setError('');setNotice('')
    try {
      const records=chosen.map(({id,date,check_in,check_out})=>({id,date,check_in,check_out}))
      const {data}=await API.post('attendance/bulk-approve/',{records,status:decision},attendanceAuth())
      window.dispatchEvent(new Event("attendanceReviewed"))
      setNotice(data.approved+' attendance requests approved.')
      await refresh()
    }catch(e){setError(e.response?.data?.error||'Unable to confirm approvals. Refresh before retrying.')}
    finally{confirm('');setSaving(false)}
  }
  if (busy && !saving) return <Skeleton page="pending-attendance"/>
  return <div className="pile">
    <button className="panel red" onClick={corrections}>Review attendance corrections →</button>
    {decision&&<dialog className="sheet" ref={el=>{if(el&&!el.open)el.showModal()}} onCancel={e=>{e.preventDefault();if(!saving)confirm('')}}>
      <div className="pile"><h2>Approve {chosen.length} as {decision.toLowerCase()}?</h2><p>This will notify the selected team members.</p>
      <button className="cta" disabled={saving} onClick={approve}>{saving?'Saving…':'Confirm approval'}</button>
      <button className="act" disabled={saving} onClick={()=>confirm('')}>Cancel</button></div></dialog>}
    <div className="seg">{['pending','history'].map(v=><button key={v} aria-pressed={view===v} onClick={()=>{setView(v);more(20);if(!queuedCount)refresh()}}>{v==='pending'?'Pending ('+records.filter(r=>r.status==='Pending'&&!['queued','saving','saved'].includes(reviews[r.id]?.state)).length+')':'History'}</button>)}</div>
    <div className="line"><input className="find" placeholder="Search by name or date" aria-label="Search attendance" type="search" value={query} onChange={e=>setQuery(e.target.value)}/><button className="tap" aria-label="Refresh" disabled={busy||queuedCount>0} onClick={refresh}>↻</button></div>
    <div className="chips">{[['all','All requests'],['in','Check-ins'],['out','Check-outs']].map(([id,t])=><button key={id} aria-pressed={filter===id} onClick={()=>setFilter(id)}>{t}</button>)}</div>
    {view==='pending'&&!busy&&!!eligible.length&&<div className="pile">
      <div className="line"><button className="red" onClick={()=>select(chosen.length?[]:eligible.slice(0,100).map(r=>r.id))}>{chosen.length?'Clear selection':eligible.length>100?'Select first 100':'Select all shown'}</button><small>{chosen.length} selected</small></div>
      {!!chosen.length&&<div className="duo"><button className="act Present" disabled={saving||!!queuedCount} onClick={()=>confirm('Present')}>Approve selected</button><button className="act Late" disabled={saving||!!queuedCount} onClick={()=>confirm('Late')}>Approve as late</button></div>}
    </div>}
    {notice&&<p role="status">{notice}</p>}
    {error&&<p role="alert" className="admin-error">{error}</p>}
    {busy?<Skeleton page="pending-attendance"/>:!visible.length?<p className="panel">No matching requests.</p>:page.map(r=>{
      const state=reviews[r.id]?.state,disabled=saving||selected.includes(r.id)||['queued','saving'].includes(state)
      return <article className="panel pile" key={r.id}>
        {view==='pending'&&r.check_in&&<label className="selectPunch"><input type="checkbox" disabled={saving||(!selected.includes(r.id)&&chosen.length>=100)} checked={selected.includes(r.id)} onChange={e=>select(e.target.checked?[...selected,r.id]:selected.filter(id=>id!==r.id))}/> Select for bulk approval</label>}
        <div className="line"><div className="identity"><Avatar person={person(r.user)}/><div><b>{personName(person(r.user))}</b><small>{person(r.user).role} · {checkoutRequest(r)?'Check-out':'Check-in'}</small></div></div><Status value={r.status}/></div>
        <div className="trio inset">{[['Date',new Date(r.date+'T12:00:00').toLocaleDateString('en-GB',{day:'numeric',month:'short',...(view==='history'?{year:'2-digit'}:{})})],['Check in',formatAttendanceTime(r.check_in)],['Check out',formatAttendanceTime(r.check_out)]].map(([k,v])=><div key={k}><small>{k}</small><b>{v}</b></div>)}</div>
        <div className="duo decisions">
          {view==='pending'&&[['Present','Approve','check'],['Late','Approve as late','clock'],['Rejected','Reject','trash']].map(([status,label,icon])=><button key={status} disabled={disabled} className={'act '+status} onClick={()=>review(r,status)}><Icon name={icon}/>{label}</button>)}
          <AttendanceTimeEditor record={r} name={personName(person(r.user))} disabled={disabled} onSaved={updated=>setRecords(list=>list.map(item=>item.id===updated.id?updated:item))}/>
        </div>
        {state==='failed'&&<p role="alert">Could not confirm decision. <button className="red" onClick={()=>review(r,reviews[r.id].status)}>Retry</button></p>}
      </article>
    })}
    {limit<visible.length&&<button className="panel" onClick={()=>more(limit+20)}>Show more</button>}
  </div>
}
