import {Skeleton} from './Skeleton'
import React, {useState,useEffect} from 'react'
import API, {getAttendance} from '../services/api'
import {attendanceAuth,istCalendarDate} from '../services/attendanceClock'
import {localDate, Status} from './AdminUI'

const path='attendance/corrections/'
const range=(start,end)=>(start?.slice(0,5)||'—')+' → '+(end?.slice(0,5)||'—')
export default function AttendanceCorrections({admin,user}) {
  const today=localDate(istCalendarDate(new Date()))
  const [day,setDay]=useState(today)
  const [history,setHistory]=useState([])
  const [requests,setRequests]=useState([])
  const [busy,setBusy]=useState(true)
  const [error,setError]=useState('')
  const [notice,setNotice]=useState('')
  const [pending,filter]=useState(true)
  const record=history.find(r=>r.date===day)
  async function load(){
    setBusy(true)
    setError('')
    try {
      const {data}=await API.get(path,attendanceAuth())
      setRequests(data)
      if(!admin){
        const attendance=await getAttendance()
        setHistory(attendance.data.filter(r=>String(r.user)===String(user.user_id)).sort((a,b)=>b.id-a.id))
      }
    }catch{setError('Could not load attendance requests. Please refresh.')}
    finally{setBusy(false)}
  }
  useEffect(()=>{load()},[])
  async function save(url,body,form){
    setBusy(true)
    setError('')
    setNotice('')
    try{
      await API.post(url,body,attendanceAuth())
      if(form) form.elements.reason.value=''
      setNotice(form?'Correction sent for review.':'Decision saved.')
      await load()
    }catch(e){
      const data=e.response?.data
      setError(data?.error||data?.non_field_errors?.[0]||data?.detail||'Unable to save. Check the date, times and reason.')
    }finally{setBusy(false)}
  }
  function submit(e){
    e.preventDefault()
    const values=Object.fromEntries(new FormData(e.currentTarget))
    for(const key of ['check_in','check_out']){
      if(record?.[key] && values[key]===record[key].slice(0,5)) values[key]=record[key]
    }
    save(path,{date:day,...values,check_out:values.check_out||null},e.currentTarget)
  }
  if (busy && !requests.length) return <Skeleton page={admin?'review-corrections':'corrections'}/>
  const shown=admin?requests.filter(r=>(r.status==='Pending')===pending):requests
  const duplicate=requests.some(r=>r.date===day&&r.status==='Pending')
  return <div className="space-y-5">
    <header className="admin-page-heading">
      <div><h1>Attendance corrections</h1>
      <p>{admin?'Review changes to recorded hours before approving them.':'Request a missing check-in, check-out or time correction.'} All times are in IST.</p></div>
      <button className="admin-button" disabled={busy} onClick={load}>Refresh</button>
    </header>
    {error&&<p className="admin-error" role="alert">{error}</p>}
    {notice&&<p role="status">{notice}</p>}
    <div className={admin?'':'correction-columns'}>
      {!admin&&<form className="admin-panel correction-form" onSubmit={submit}>
        <h2>New request</h2>
        <label>Attendance date<input type="date" value={day} required max={today} onChange={e=>setDay(e.target.value)}/></label>
        <p>Recorded hours · {record?range(record.check_in,record.check_out):'No record'}</p>
        <div className="correction-times" key={day+'-'+record?.id}>
          <label>Check-in<input type="time" max="20:59" name="check_in" required defaultValue={record?.check_in?.slice(0,5)||''}/></label>
          <label>Check-out<input type="time" max="21:00" name="check_out" required={day<today||!!record?.check_out} defaultValue={record?.check_out?.slice(0,5)||''}/></label>
        </div>
        <p>Leave check-out blank only if your shift is still in progress.</p>
        <label>Reason<textarea rows="3" name="reason" maxLength="500" required placeholder="What needs correcting?"/></label>
        {duplicate&&<p>You already have a pending request for this date.</p>}
        <button className="admin-button primary" disabled={busy||duplicate}>Request correction</button>
      </form>}
      <section className="admin-panel">
        {admin?<div className="admin-tabs">{[true,false].map(p=><button key={String(p)} aria-pressed={pending===p} onClick={()=>filter(p)}>{p?'Pending requests':'History'}</button>)}</div>:
          <div className="admin-panel-title"><h2>My requests</h2></div>}
        {busy?<p className="admin-empty">Loading requests…</p>:!shown.length?<p className="admin-empty">No requests here yet.</p>:shown.map(r=>
          <article key={r.id} className="correction-row">
            <div className="flex items-center flex-wrap gap-3"><strong>{admin?r.name+' · ':''}{r.date}</strong><Status value={r.status}/></div>
            <div className="correction-times">
              <div><p>Recorded</p>{range(r.original_in,r.original_out)}</div>
              <div><p>Requested</p>{range(r.check_in,r.check_out)}</div>
            </div>
            <p>{r.reason}</p>
            {admin&&pending&&<div className="flex flex-wrap gap-2">
              {[['Present','Approve','primary'],['Late','Approve as late',''],['Rejected','Reject','danger']].map(([decision,label,style])=>
                <button key={decision} className={'admin-button '+style} onClick={()=>save(path+r.id+'/',{decision})}>{label}</button>)}
            </div>}
          </article>)}
      </section>
    </div>
  </div>
}
