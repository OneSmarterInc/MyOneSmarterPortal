import {Skeleton} from '/src/components/Skeleton'
import {Checkout,PunchButton} from '/src/components/Checkout'
import EmployeeLeave from '/src/components/EmployeeLeave'
import {ActivePane,usePullRefresh} from '/src/components/Loading'
import RecordTable from '/src/components/RecordTable';
import Celebrations from '/src/components/Celebrations'
import UpcomingCalendar from '/src/components/UpcomingCalendar';
import '/src/components/UpcomingCalendar.css';
import { personName } from '/src/utils/personName';
import {useAttendanceTheme} from '/src/components/useAttendanceTheme'
import React, { useState, useEffect, useRef } from 'react';
import { getNotifications, getAttendance, getSchedules, getProfile, getLeaveRequests, getLeaveAllocations, getRecommendations } from '/src/services/api';
import { Avatar, Icon, Status, localDate } from '/src/components/AdminUI';
import { formatAttendanceTime } from '/src/utils/attendanceTime';
import '/src/components/EmployeeDashboard.css';
import { getAttendanceClock, punchAttendance, istCalendarDate } from '/src/services/attendanceClock';

const dateLabel = value => value ? new Date(`${value.slice(0, 10)}T12:00:00`).toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' }) : '—';
const own = (items, id, key) => items.filter(item => String(item[key]) === String(id));
const minutes = time => { const [h, m] = time.split(':').map(Number); return h * 60 + m; };

const StaffData=React.createContext(null)

// One clock, request generation and pending-punch poller per signed-in workspace.
export function StaffProvider({user,children}) {
  const [data, setData] = useState({});
  const [errors, setErrors] = useState([]);
  const [busy, setBusy] = useState(true);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState('');
  const [now, setNow] = useState(() => istCalendarDate(new Date()));
  const [dismissed, setDismissed] = useState(localStorage.getItem(`wfh-dismissed-${user.user_id}`));
  const saveLock = useRef(false);
  const requestVersion = useRef(0);
  const serverClock = useRef(null);
  function syncClock(timestamp) {
    serverClock.current = { epoch: Date.parse(timestamp), tick: performance.now() };
    setNow(istCalendarDate(new Date(serverClock.current.epoch)));
  }
  function tickClock() {
    const anchor = serverClock.current;
    if (anchor) setNow(istCalendarDate(new Date(anchor.epoch + performance.now() - anchor.tick)));
  }

  async function refresh(manual=false) {
    const version = ++requestVersion.current;
    if (manual) setBusy(true);
    const sources = { inbox:getNotifications, clock: getAttendanceClock, attendance: getAttendance, schedules: getSchedules, profile: () => getProfile(user.user_id), leaves: getLeaveRequests, allocations: getLeaveAllocations, documents: getRecommendations };
    const results = await Promise.allSettled(Object.values(sources).map(fetch => fetch()));
    if (version !== requestVersion.current) return;
    const next = {}, failed = [];
    Object.keys(sources).forEach((key, i) => {
      if (results[i].status === 'fulfilled') next[key] = results[i].value.data;
      else failed.push(key);
    });
    if (next.clock) syncClock(next.clock.now);
    // Publish the completed batch together. Failed requests keep their previous values.
    setData(previous=>({...previous,...next})); setErrors(failed); setBusy(false);
  }
  useEffect(() => {
    refresh();
    const timer = setInterval(tickClock, 1000);
    const focus = () => { tickClock(); if (!saveLock.current) refresh(); };
    window.addEventListener('focus', focus);
    return () => { requestVersion.current++; clearInterval(timer); window.removeEventListener('focus', focus); };
  }, [user.user_id]);

  const today = localDate(now);
  const [theme, onSchedule] = useAttendanceTheme(today, user.user_id);
  const history = own(data.attendance || [], user.user_id, 'user').sort((a, b) => b.date.localeCompare(a.date) || b.id - a.id);
  const leaves = own(data.leaves || [], user.user_id, 'user_id');
  const allocations = own(data.allocations || [], user.user_id, 'user_id');
  const profile = data.profile || {};
  const name = personName(profile);
  const record = history.find(item => item.date === today);
  useEffect(() => {
    if (record?.status !== 'Pending') return;
    const timer = setInterval(async () => {
      if (document.hidden || saveLock.current) return;
      const version = requestVersion.current;
      try {
        const result = await getAttendance();
        if (!saveLock.current && version === requestVersion.current)
          setData(old => ({...old, attendance: result.data}));
      } catch { /* Keep the last known attendance until the next refresh. */ }
    }, 30000);
    return () => clearInterval(timer);
  }, [record?.id, record?.status, today]);
  const waitingForCutoff = !!record?.check_in && !record.check_out && !['Absent','Rejected'].includes(record.status) && now.getHours()>=21
  useEffect(()=>{
    if(!waitingForCutoff)return
    const timer=setInterval(()=>{if(!saveLock.current) refresh()},30000)
    return ()=>clearInterval(timer)
  },[waitingForCutoff,today])
  return <StaffData.Provider value={{data,errors,busy,saving,setSaving,message,setMessage,now,
    dismissed,setDismissed,saveLock,syncClock,refresh,today,theme,onSchedule,history,leaves,
    allocations,profile,name,record,waitingForCutoff}}>{children}</StaffData.Provider>
}

export function StaffLeave({user}) {
  const shared=React.useContext(StaffData)
  if (shared.busy && !shared.data.leaves) return <Skeleton page="leave"/>
  if (!shared.data.leaves || !shared.data.allocations)
    return <button className="panel red" onClick={()=>shared.refresh(true)}>Could not load leave. Retry</button>
  return <EmployeeLeave user={user} shared={shared}/>
}

export default function EmployeeDashboard({user,onNavigate,page,correct}) {
  const active=React.useContext(ActivePane)
  const {data,errors,busy,saving,setSaving,message,setMessage,now,
    dismissed,setDismissed,saveLock,syncClock,refresh,today,theme,onSchedule,history,leaves,
    allocations,profile,name,record,waitingForCutoff}=React.useContext(StaffData)
  const configFor = date => (data.schedules || []).find(item => item.date === localDate(date)) || (date.getDay() === 0 ? { day_type: 'Holiday', description: 'Sunday' } : { day_type: 'Working', start_time: '13:00', end_time: '21:00' });
  const config = configFor(now);
  const approvedLeave = date => leaves.find(item => item.status === 'Approved' && item.request_type !== 'Work From Home' && item.start_date <= date && item.end_date >= date);
  let holiday = null;
  if (data.schedules) for (let i = 1; i <= 366; i++) {
    const day = new Date(now); day.setDate(day.getDate() + i);
    if (configFor(day).day_type === 'Holiday') { holiday = day; break; }
  }
  const balances = {};
  allocations.filter(a => a.leave_type !== 'Work From Home').forEach(a => { balances[a.leave_type] = (balances[a.leave_type] || 0) + Number(a.total_days); });
  leaves.filter(l => l.status !== 'Rejected' && Object.hasOwn(balances, l.request_type)).forEach(l => {
    const days = l.request_type.toLowerCase().includes('half-day') ? 0.5 : Math.ceil(Math.abs(new Date(l.end_date) - new Date(l.start_date)) / 86400000) + 1;
    balances[l.request_type] -= days;
  });
  const balance = Object.values(balances).reduce((sum, value) => sum + Math.max(0, value), 0);
  const elapsed = record?.check_in ? Math.max(0, minutes(record.check_out || (waitingForCutoff?'21:00':now.toTimeString().slice(0, 8))) - minutes(record.check_in)) : 0;
  const attendanceStatus = !record ? 'Not checked in' : record.status === 'Pending' ? `${record.check_out ? 'Check-out' : 'Check-in'} pending` : record.status === 'Rejected' ? (record.check_in ? 'Check-out rejected' : 'Check-in rejected') : record.status === 'Absent' ? 'Absent' : record.check_out ? 'Shift completed' : 'Checked in';
  const assigned = leaves.filter(l => l.request_type === 'Work From Home' && l.status === 'Approved' && l.end_date >= today && (l.reason || '').toLowerCase().includes('assigned by management')).sort((a, b) => b.id - a.id)[0];
  const greeting = now.getHours() < 12 ? 'Good morning' : now.getHours() < 17 ? 'Good afternoon' : 'Good evening';
  const checkout = React.useContext(Checkout)
  usePullRefresh(()=>refresh(true), busy || saving || checkout.pending)
  async function submitAttendance() {
    if (checkout.pending) return;
    if (saveLock.current || busy || errors.includes("attendance") || errors.includes("clock") || !data.clock || !data.attendance || record?.check_out) return;
    if (record?.check_in) {
      setMessage('')
      checkout.begin(today)
      return
    }
    saveLock.current = true; setSaving(true); setMessage('');
    try {
      const response = await punchAttendance('check_in');
      syncClock(response.data.now);
      window.dispatchEvent(new Event('punchSaved'));
      setMessage('Check-in request sent for approval.');
      await refresh();
    } catch { setMessage('Your attendance request could not be confirmed. Refresh before trying again.'); }
    finally { saveLock.current = false; setSaving(false); }
  }
  const valueOrDash = (ready, value) => !busy && ready ? value : '—';

  const [offset,setOffset]=useState(0)
  const [status,filter]=useState('')
  const [detail,select]=useState(null)
  useEffect(()=>{if(!active) select(null)},[active])
  const first=new Date(now.getFullYear(),now.getMonth()+offset,1)
  const month=localDate(first).slice(0,7)
  const rows=history.filter(r=>r.date.startsWith(month))
  const present=rows.filter(r=>['Present','Late'].includes(r.status))
  const total=new Set(present.map(r=>r.date)).size
  const duration=m=>Math.floor(m/60)+'h '+String(m%60).padStart(2,'0')+'m'
  const shift=config.start_time&&config.end_time?duration(Math.max(0,minutes(config.end_time)-minutes(config.start_time))):config.day_type
  const times=r=><div className="duo">{[['Check in',r?.check_in],['Check out',r?.check_out]].map(([key,t])=><div key={key} className="inset"><small>{key}</small><b>{t?formatAttendanceTime(t):'--:--'} <small>IST</small></b></div>)}</div>
  const notice=data.inbox?.results?.find(n=>n.destination==='announcement')
  const errorsBox=errors.length>0&&<p className="admin-error">Could not load {errors.join(', ')}. <button onClick={()=>refresh(true)}>Retry</button></p>
  if (busy && (active || !Object.keys(data).length)) return <Skeleton page={page==='dashboard'?'home':page}/>
  if(page!=='dashboard')return <div className="pile">
    {errorsBox}
    {page==='attendance'&&<button className="red panel" onClick={()=>correct()}>Request an attendance correction →</button>}
    {page==='attendance'&&<div className="panel line"><div><small>Today · {dateLabel(today)}</small><b>{record?.check_in?'In '+formatAttendanceTime(record.check_in)+' · '+duration(elapsed):'No check-in yet'}</b></div>{record&&<Status value={record.status}/>}</div>}
    <section className="panel pile">
      <div className="line"><h2>{first.toLocaleDateString('en-GB',{month:'long',year:'numeric'})}</h2><div><button className="tap" aria-label="Previous month" onClick={()=>setOffset(offset-1)}>‹</button><button className="tap" aria-label="Next month" onClick={()=>setOffset(offset+1)}>›</button></div></div>
      <div className="days">{[...'MTWTFSS'].map((c,i)=><small key={i}>{c}</small>)}
      {Array.from({length:(first.getDay()+6)%7},(_,i)=><i key={'pad'+i}/>)}
      {Array.from({length:new Date(first.getFullYear(),first.getMonth()+1,0).getDate()},(_,i)=>{
        const d=new Date(first);d.setDate(i+1);const day=localDate(d),r=rows.find(x=>x.date===day),cfg=configFor(d)
        const tone=page==='attendance'?r?.status:approvedLeave(day)?'Leave':cfg.day_type
        return <button key={day} className={(tone||'')+(day===today?' today':'')} onClick={()=>select({day,r,cfg,leave:approvedLeave(day)})}>{i+1}</button>
      })}</div>
      <div className="legend">{(page==='attendance'?['Present','Late','Rejected','Absent','Pending']:['Holiday','Half-Day','Leave']).map(s=><span key={s}><i className={s}/>{s}</span>)}</div>
    </section>
    {page==='calendar'?<UpcomingCalendar refreshKey={data.leaves}/>:<>
      <div className="line"><h2>Recent history</h2><select aria-label="Filter by status" value={status} onChange={e=>filter(e.target.value)}><option value="">All statuses</option>{['Present','Pending','Late','Rejected','Absent'].map(s=><option key={s}>{s}</option>)}</select></div>
      {rows.filter(r=>!status||r.status===status).map(r=><button className="panel line" key={r.id} onClick={()=>select({day:r.date,r})}><div><b>{dateLabel(r.date)}</b><small>{formatAttendanceTime(r.check_in)} – {formatAttendanceTime(r.check_out)} IST</small></div><Status value={r.status}/></button>)}
      {!rows.some(r=>!status||r.status===status)&&<p>{busy?'Loading…':'No matching records this month.'}</p>}
    </>}
    {detail&&<dialog className="sheet" ref={d=>{if(d&&!d.open)d.showModal()}} onCancel={()=>select(null)}>
      <div className="pile"><div className="line"><h2>{dateLabel(detail.day)}</h2><button className="tap" aria-label="Close" onClick={()=>select(null)}>×</button></div>
      {detail.cfg&&<p>{detail.leave?.request_type||detail.cfg.description||detail.cfg.day_type}</p>}
      {detail.r?<><Status value={detail.r.status}/>{times(detail.r)}<p>Working duration · {detail.r.check_in&&detail.r.check_out?duration(Math.max(0,minutes(detail.r.check_out)-minutes(detail.r.check_in))):detail.day===today?duration(elapsed):'—'}</p></>:<p>No attendance recorded.</p>}
      {detail.day<=today&&<button className="act" onClick={()=>{select(null);correct(detail.day)}}>Request correction</button>}
      <button className="cta" onClick={()=>select(null)}>Done</button></div></dialog>}
  </div>
  return <div className="pile">
    <div className="line date"><span>{now.toLocaleDateString('en-GB',{weekday:'long',day:'numeric',month:'short',year:'numeric'})}</span><b>{data.clock?now.toLocaleTimeString('en-US')+' IST':'Syncing…'}</b></div>
    {errorsBox}
        {(checkout.notice || message) && <p className="employee-notice" role="status">{checkout.notice || message}</p>}
    {assigned && dismissed !== String(assigned.id) && <div className="employee-notice employee-assignment"><span>Work from home assigned: {dateLabel(assigned.start_date)} – {dateLabel(assigned.end_date)}.</span><button className="admin-link" onClick={() => { localStorage.setItem(`wfh-dismissed-${user.user_id}`, String(assigned.id)); setDismissed(String(assigned.id)); }}>Dismiss</button></div>}
    <section className="panel pile">
      <div className="line"><b>{busy?'Loading…':attendanceStatus}</b><button className="red" disabled={busy||saving} onClick={()=>refresh(true)}>Refresh</button></div>
      <div className="inset line"><div><small>Working duration</small><strong>{duration(elapsed)}</strong></div><div className="right"><small>Shift target</small><b>{shift}</b></div></div>
      {times(record)}
      <PunchButton data-occasion={theme} className="cta punch" disabled={errors.includes("attendance") || errors.includes("clock") || busy||saving||!data.attendance||!data.clock||!!record?.check_out||now.getHours()>=21} onClick={submitAttendance}>{!theme && <Icon name="clock"/>}{saving?'Submitting…':record?.check_out?'Checked out':waitingForCutoff?'Syncing 9 PM checkout':now.getHours()>=21?'Closed':record?.check_in?'Check out':'Check in'}</PunchButton>
      <small>Automatic check-out is scheduled at 9:00 PM IST if you haven’t checked out manually.</small>
    </section>
    <Celebrations onSchedule={onSchedule} user={user}/>
    <div className="duo"><button className="panel" onClick={()=>onNavigate('attendance')}><small>{now.toLocaleString('en',{month:'short'})} attendance</small><strong>{valueOrDash(data.attendance,total)} days</strong><small>{present.filter(r=>r.status==='Late').length} late</small></button>
    <button className="panel" onClick={()=>onNavigate('leave')}><small>Leave balance</small><strong>{valueOrDash(data.leaves&&data.allocations,balance)} days</strong><small>View leave details</small></button></div>
    <h2>Quick actions</h2><div className="duo">{[['leave','Apply leave','calendar'],['wfh','Work from home','home'],['attendance','Attendance log','clock'],['recommendations','Documents','mail']].map(([id,label,icon])=><button className="panel quick" key={id} onClick={()=>onNavigate(id)}><Icon name={icon}/>{label}</button>)}</div>
    <div className="line"><h2>Upcoming holidays</h2><button className="red" onClick={()=>onNavigate('calendar')}>View calendar</button></div>
    {holiday&&<div className="panel line"><b>{configFor(holiday).description||'Holiday'}</b><small>{dateLabel(localDate(holiday))}</small></div>}
    {notice&&<><h2>Recent announcements</h2><div className="panel"><small>{dateLabel(notice.created_at)}</small><p>{notice.message}</p></div></>}
  </div>
}
