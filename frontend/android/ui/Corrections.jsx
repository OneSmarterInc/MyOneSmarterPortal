import {Skeleton} from '/src/components/Skeleton'
import React, {useState,useEffect} from 'react'
import API, {getAttendance} from '/src/services/api'
import {attendanceAuth,istCalendarDate} from '/src/services/attendanceClock'
import {localDate} from '/src/components/AdminUI'

const path='attendance/corrections/'
const range=(start,end)=>(start?.slice(0,5)||'—')+' → '+(end?.slice(0,5)||'—')
export default function Corrections({admin,user,selectedDay}) {
  const today=localDate(istCalendarDate(new Date()))
  const [day,setDay]=useState(selectedDay||today)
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
      form?.reset()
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
  return <div className="pile">
    <div className="line"><h2>Attendance regularization</h2><button className="red" disabled={busy} onClick={load}>Refresh</button></div>
    {admin?<div className="seg">{[true,false].map(p=><button key={String(p)} aria-pressed={pending===p} onClick={()=>filter(p)}>{p?'Pending':'History'}</button>)}</div>:
    <form className="panel pile correction" onSubmit={submit}>
      <label>Attendance date<input className="find" type="date" value={day} required max={today} onChange={e=>setDay(e.target.value)}/></label>
      <small>Recorded · {range(record?.check_in,record?.check_out)} IST</small>
      <div className="duo" key={day+'-'+record?.id}>
        <label>Check-in (IST)<input type="time" className="find" max="20:59" name="check_in" required defaultValue={record?.check_in?.slice(0,5)||''}/></label>
        <label>Check-out (IST)<input type="time" className="find" max="21:00" name="check_out" required={day<today||!!record?.check_out} defaultValue={record?.check_out?.slice(0,5)||''}/></label>
      </div>
      <small>Enter both times for a completed day. Leave check-out empty for an ongoing shift.</small>
      <label>Reason<textarea className="find" placeholder="What needs correcting?" rows="3" name="reason" maxLength="500" required/></label>
      <button className="cta" disabled={busy||requests.some(r=>r.date===day&&r.status==='Pending')}>Request correction</button>
    </form>}
    {error&&<p role="alert" className="red">{error}</p>}
    {notice&&<p role="status">{notice}</p>}
    {!admin&&<h2>My requests</h2>}
    {busy?<p>Loading…</p>:!shown.length?<p className="panel">No requests here yet.</p>:shown.map(r=>
      <article key={r.id} className="panel pile">
        <div className="line"><div>{admin&&<b>{r.name}</b>}{r.date}</div><span className="pill">{r.status}</span></div>
        <div><small>Recorded · {range(r.original_in,r.original_out)} IST</small><b>Requested · {range(r.check_in,r.check_out)} IST</b></div>
        <p>{r.reason}</p>
        {admin&&pending&&<div className="pile"><div className="duo">{['Present','Late'].map(decision=>
          <button key={decision} className={'act '+decision} onClick={()=>save(path+r.id+'/',{decision})}>{decision==='Present'?'Approve':'Approve as late'}</button>)}</div>
          <button className="act Absent" onClick={()=>save(path+r.id+'/',{decision:'Rejected'})}>Reject</button></div>}
      </article>)}
  </div>
}
