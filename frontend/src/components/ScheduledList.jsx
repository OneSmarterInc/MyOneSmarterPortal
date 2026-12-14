import {Skeleton} from './Skeleton'
import React, {useEffect,useState} from 'react'
import API from '../services/api'
import {attendanceAuth} from '../services/attendanceClock'

const path='notifications/scheduled/'
const time=new Intl.DateTimeFormat('en-IN',{timeZone:'Asia/Kolkata',dateStyle:'medium',timeStyle:'short'})
const audience={employee:'All employees',intern:'All interns',all:'Everyone'}

export default function ScheduledList({people,change}){
  const [rows,set]=useState(null)
  const [error,fail]=useState('')
  const [busy,wait]=useState(false)
  const [confirm,ask]=useState(null)
  const [revision,reload]=useState(0)
  useEffect(()=>{
    let active=true
    fail('')
    API.get(path,attendanceAuth()).then(({data})=>{if(active)set(data)})
      .catch(()=>{if(active)fail('Unable to load your schedules.')})
    return ()=>{active=false}
  },[revision])
  async function cancel(row){
    wait(true)
    try {
      await API.delete(path+row.id+'/',{...attendanceAuth(),data:{revision:row.revision}})
      set(rows.filter(r=>r.id!==row.id));ask(null);fail('')
    } catch {fail('Could not cancel. Refresh to check the current schedule.')}
    finally {wait(false)}
  }
  return <section className="space-y-3">
    <div className="flex items-center justify-between"><h2>My schedules</h2>
      <button disabled={busy} className="admin-link" onClick={()=>reload(revision+1)}>Refresh</button></div>
    {error && <p role="alert">{error}</p>}
    {!rows && !error && <Skeleton page="scheduled"/>}
    {rows?.length===0 && <p>No upcoming announcements.</p>}
    {rows?.map(row=><article key={row.id} className="panel admin-panel p-5 space-y-3">
      <b>{time.format(new Date(row.next_send))} IST · {row.frequency}</b>
      <p className="break-words">{audience[row.audience] || row.recipients.map(id=>people?.find(p=>p.id===id)?.name || 'ID '+id).join(', ')}</p>
      <p className="whitespace-pre-wrap break-words">{row.message}</p>
      {confirm===row.id && <p>Cancel this schedule and all its future sends?</p>}
      <div className="flex flex-wrap gap-2">
        <button disabled={busy || !people} className="admin-button" onClick={()=>confirm===row.id ? ask(null) : change(row)}>{confirm===row.id?'Keep schedule':'Edit'}</button>
        <button disabled={busy} className="admin-button" onClick={()=>confirm===row.id ? cancel(row) : ask(row.id)}>{confirm===row.id?'Yes, cancel':'Cancel schedule'}</button>
      </div>
    </article>)}
  </section>
}
