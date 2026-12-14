import {CheckoutProvider} from '/src/components/Checkout'
import {flushSync} from 'react-dom'
import {pulse} from './feedback'
import AlertSettings from '/src/components/AlertSettings'
import Workforce, {ReleaseInfo} from '/src/components/Workforce'
import ManagerNotifications from '/src/components/ManagerNotifications';
import AddEmployeeDialog from '/src/components/AddEmployeeDialog';
import EmployeeProfile from '/src/components/EmployeeProfile';
import Documents from '/src/components/Documents';
import ManageEmployees from '/src/components/ManageEmployees';
import EmailSettings from '/src/components/EmailSettings';
import ManagerSchedule from '/src/components/ManagerSchedule';
import ManagerReport from '/src/components/ManagerReport';
import ManageLeaves from '/src/components/ManageLeaves';
import PendingLeaves from '/src/components/PendingLeaves';
import ManageWFH from '/src/components/ManageWFH'; // <-- Import the new component

import EmployeeWFH from '/src/components/EmployeeWFH';
import EmployeePolicies from '/src/components/EmployeePolicies';
import React,{useState} from 'react'
import {Icon} from '/src/components/AdminUI'
import {listenForSwipes,swipeTarget} from './swipeNavigation'
import {createNavigation,handleBack} from './backNavigation'
import {useWorkspacePage} from '/src/utils/useWorkspacePage'
import {CelebrationSettings} from '/src/components/Celebrations'
import ManageCelebrations from '/src/components/ManageCelebrations'
import Top from './Top'
import Corrections from './Corrections'
import Staff,{StaffProvider,StaffLeave} from './Staff'
import {ActivePane} from '/src/components/Loading'
import Manager from './Manager'
import Approvals from './Approvals'

const common=[['more','More','menu'],['profile','My profile','people'],['recommendations','Documents','mail'],['corrections','Attendance regularization','clock'],['settings','Settings','menu']]
const employee=[['dashboard','Home','home'],['attendance','Attendance','check'],['calendar','Calendar','calendar'],['leave','Leave','calendar'],...common,['wfh','Work from home','home'],['policies','Policies & procedures','report']]
const manager=[['dashboard','Home','home'],['pending-attendance','Approvals','check'],['employees','People','people'],['notifications','Notices','bell'],...common,['celebrations','Celebrations','calendar'],['workforce','Live workforce','people'],['versions','App versions','report'],['pending-leaves','Leave requests','check'],['schedule','Company calendar','calendar'],['leaves','Leave quotas','calendar'],['wfh','Work from home','home'],['report','Reports','report'],['email','Email settings','mail']]
export default function Workspace({user,logout,installed,logo,setUser}){
 const admin=user.role==='manager', items=admin?manager:employee
 const [page,go]=useWorkspacePage(admin?'manager':'employee',items.map(x=>x[0]))
 const [navigation]=useState(createNavigation)
 const [preview,setPreview]=useState(null)
 const pager=React.useRef(null)
 const navigate=React.useRef(go)
 React.useLayoutEffect(()=>{navigate.current=go})
 React.useLayoutEffect(()=>{
   setPreview(null)
   window.scrollTo({top:0,behavior:'instant'})
   const tabs=items.slice(0,5).map(item=>item[0])
   return listenForSwipes(pager.current,{
     target:step=>swipeTarget(page,tabs,step,navigation,false),
     show:next=>flushSync(()=>setPreview(next)),
     commit:step=>{
       const next=swipeTarget(page,tabs,step,navigation)
       if(next) flushSync(()=>navigate.current(next))
     }
   })
 },[page,items,navigation])
 React.useLayoutEffect(()=>{
   navigation.visit(page)
   const back=event=>handleBack(event,document,navigation,go)
   window.addEventListener('portalBack',back)
   return ()=>window.removeEventListener('portalBack',back)
 },[page,navigation,go])
 const [dark,setDark]=useState(()=>document.documentElement.classList.contains('night'))
 const [selectedDay,chooseDay]=useState('')
 function correct(day=''){chooseDay(day);go('corrections')}
 const [add,setAdd]=useState(false)

 const main=items.slice(0,5), selected=main.some(x=>x[0]===page)?page:'more'
 const Provider=admin ? React.Fragment : StaffProvider
 const panes=[...new Set([page,preview,...main.map(([id])=>id)].filter(Boolean))]
 function screen(route){
 const active=route===page
 const visible=active || route===preview
 return <main key={route} hidden={!visible} data-preview={visible&&!active?'yes':undefined} className="phoneBody admin-workspace">
 <ActivePane.Provider value={active}>{content(route,active)}</ActivePane.Provider>
 </main>
 }
 function content(page,active){
 return <>
 {page==='settings'&&<section className="pile"><h2>Settings</h2>
   <label className="panel line"><div><b>Dark mode</b><small>Use a dark appearance on this device</small></div>
   <input className="modeSwitch" type="checkbox" role="switch" checked={dark} onChange={e=>{
     const enabled=e.target.checked
     pulse()
     setDark(enabled)
     document.documentElement.classList.toggle('night',enabled)
     localStorage.setItem('portal.dark',enabled?'yes':'no')
     window.dispatchEvent(new Event('portalTheme'))
   }}/></label><AlertSettings user={user}/><CelebrationSettings user={user}/><section className="panel"><b>Home screen &amp; Quick Settings</b>
   <p>Use the arrows on the OneSmarter widget to see attendance, leave, holidays and birthdays. Shared names may appear on your home screen.</p>
   {!admin && <p>Swipe down twice, tap Edit and add the OneSmarter tile to check in or out.</p>}</section><ReleaseInfo installed={installed}/></section>}
 {page==='corrections'&&<Corrections user={user} admin={admin} selectedDay={selectedDay}/>}
 {page==='more'&&<section className="panel menuList">{items.slice(5).map(([id,title,icon])=><button key={id} onClick={()=>id==="corrections"?correct():go(id)}><Icon name={icon}/>{title}<span>›</span></button>)}<button onClick={logout}><Icon name="people"/>Switch account<span>›</span></button><button className="red" onClick={logout}><Icon name="lock"/>Sign out</button></section>}
 {page==='profile'&&<EmployeeProfile user={user}/>}
 {page==='recommendations'&&<Documents admin={admin}/>}
 {admin ? <>
 {page==='workforce'&&<Workforce key="live"/>}
 {page==='versions'&&<Workforce key="versions" versions/>}
 {page==='dashboard'&&<Manager user={user} go={go} add={()=>setAdd(true)}/>}
 {page==='pending-attendance'&&<Approvals corrections={()=>correct()}/>}
 {page==='employees'&&<ManageEmployees onAddEmployee={()=>setAdd(true)}/>}
 {page==='celebrations'&&<ManageCelebrations/>}
 {page==='notifications'&&<ManagerNotifications/>}
 {page==='pending-leaves'&&<PendingLeaves/>}
 {page==='schedule'&&<ManagerSchedule/>}
 {page==='leaves'&&<ManageLeaves/>}
 {page==='report'&&<ManagerReport/>}
 {page==='email'&&<EmailSettings/>}
 {page==='wfh'&&<ManageWFH/>}
 {active&&add&&<AddEmployeeDialog onClose={()=>setAdd(false)} onCreated={()=>window.dispatchEvent(new Event('peopleUpdated'))}/>}
 </>:<>
 {['dashboard','attendance','calendar'].includes(page)&&<Staff correct={correct} key={page} user={user} page={page} onNavigate={go}/>}
 {page==='leave'&&<StaffLeave user={user}/>}
 {page==='wfh'&&<EmployeeWFH user={user}/>}
 {page==='policies'&&<EmployeePolicies/>}
 </>}
 </>
 }
 return <CheckoutProvider>
 <Top setUser={setUser} logout={logout} logo={logo} user={user} page={page} go={go}/>
 <Provider {...(admin ? {} : {user})}>
   <div className="screenPager" ref={pager}>{panes.map(screen)}</div>
 </Provider>
 <nav className="phoneNav" aria-label="Main navigation"><div>{main.map(([id,title,icon])=><button key={id} aria-current={selected===id?'page':undefined} onClick={()=>go(id)}><span>{icon==='menu'?<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8"><path d="M3 6h18M3 12h18M3 18h18"/></svg>:<Icon name={icon}/>}</span>{title}</button>)}</div></nav>
 </CheckoutProvider>
}
