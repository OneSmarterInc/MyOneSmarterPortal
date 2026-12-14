import {Skeleton} from '/src/components/Skeleton'
import {usePullRefresh} from '/src/components/Loading'
import React,{useState,useEffect} from 'react'
import {getAttendance,getLeaveRequests,getUsers} from '/src/services/api'
import {istCalendarDate} from '/src/services/attendanceClock'
import {localDate,Avatar,Icon,Status} from '/src/components/AdminUI'
import {personName} from '/src/utils/personName'
import {formatAttendanceTime} from '/src/utils/attendanceTime'
import Celebrations from '/src/components/Celebrations'
import UpcomingCalendar from '/src/components/UpcomingCalendar'
export default function Manager({go,add,user}){
 const [data,set]=useState(null),[error,fail]=useState(false),[revision,reload]=useState(0)
 const [refreshing,setRefreshing]=useState(false)
 const refresh=React.useRef(null)
 usePullRefresh(async()=>{
   setRefreshing(true)
   try { await refresh.current() } finally { setRefreshing(false) }
 },refreshing || !data)
 useEffect(()=>{
   let active=true, generation=0
   function load(){
     const request=++generation
     return Promise.all([getUsers(),getAttendance(),getLeaveRequests()]).then(([u,a,l])=>{
       if(active && request===generation){ set({users:u.data,records:a.data,leaves:l.data}); fail(false) }
     }).catch(()=>{if(active && request===generation)fail(true)})
   }
   refresh.current=load
   load()
   window.addEventListener('peopleUpdated',load)
   window.addEventListener('focus',load)
   window.addEventListener('attendanceReviewed',load)
   return ()=>{active=false;window.removeEventListener('attendanceReviewed',load);window.removeEventListener('peopleUpdated',load);window.removeEventListener('focus',load)}
 },[revision])
 if(error && !data)return <button className="panel red" onClick={()=>reload(revision+1)}>Unable to load dashboard. Retry</button>
 if(!data || refreshing)return <Skeleton page="overview"/>
 const {users,records,leaves}=data
 const now=istCalendarDate(new Date()),today=localDate(now)
 const team=users.filter(u=>['employee','intern'].includes(u.role)),interns=team.filter(u=>u.role==='intern').length
 const daily=records.filter(r=>r.date===today)
 const count=states=>new Set(daily.filter(r=>states.includes(r.status)).map(r=>r.user)).size
 const present=count(['Present','Late']),pending=records.filter(r=>r.status==='Pending').length
 const requests=leaves.filter(r=>r.status==='Pending'),wfh=requests.filter(r=>r.request_type==='Work From Home').length
 const cards=[
 ['Total workforce',team.length,(team.length-interns)+' staff · '+interns+' interns','employees'],
 ['Present today',present,team.length?Math.round(present*100/team.length)+'% attendance':'No staff','pending-attendance'],
 ['Late check-ins',count(['Late']),'Today','pending-attendance'],
 ['Pending attendance',pending,'Needs verification','pending-attendance'],
 ['Leave requests',requests.length-wfh,'Awaiting decision','pending-leaves'],
 ['WFH requests',wfh,'Awaiting decision','pending-leaves']]
 return <div className="pile">
 {error&&<button className="panel red" onClick={()=>reload(revision+1)}>Showing previous data. Retry refresh</button>}
 <div className="line date"><span>{now.toLocaleDateString('en-GB',{weekday:'long',day:'numeric',month:'short',year:'numeric'})} · IST</span><span className="pill">{pending+requests.length} pending</span></div>
 <div className="duo metrics">{cards.map(([label,n,sub,id])=><button className="panel" key={label} onClick={()=>go(id)}><small>{label}</small><strong>{n}</strong><small>{sub}</small></button>)}</div>
 <div className="duo"><button className="panel quick" onClick={()=>go('workforce')}><Icon name="people"/>Live workforce</button><button className="panel quick" onClick={()=>go('versions')}><Icon name="report"/>App versions</button></div>
 <h2>Quick actions</h2>
 <button className="cta review" onClick={()=>go('pending-attendance')}><Icon name="check"/><div>Review attendance approvals<small>{pending} waiting for action</small></div><span>›</span></button>
 <div className="duo"><button className="panel quick" onClick={()=>go('notifications')}><Icon name="bell"/>Send notice</button><button className="panel quick" onClick={add}><Icon name="people"/>Add staff</button></div>
 <Celebrations user={user}/>
 <h2>Recent activity</h2>
 <section className="panel feed">{[...records].sort((a,b)=>b.date.localeCompare(a.date)||b.id-a.id).slice(0,4).map(r=>{
 const u=users.find(p=>p.id===r.user)||{}
 return <div className="line" key={r.id}><div className="identity"><Avatar person={u}/><div><b>{personName(u)}</b><small>{r.check_out?'Checked out':'Checked in'} · {formatAttendanceTime(r.check_out||r.check_in)} · {r.date}</small></div></div><Status value={r.status}/></div>})}
 {!records.length&&<p>No attendance recorded.</p>}</section>
 <UpcomingCalendar/>
 </div>
}
