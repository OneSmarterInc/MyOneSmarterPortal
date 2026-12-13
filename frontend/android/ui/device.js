import {registerPlugin} from '@capacitor/core'
import {useEffect,useState} from 'react'
import API from '/src/services/api'
import {attendanceAuth} from '/src/services/attendanceClock'

const device=registerPlugin('PortalDevice')
const show = data => device.widget(data).catch(()=>{})
export function useDevice(user){
  const [installed,setInstalled]=useState(null)
  useEffect(()=>{
    if(!user?.letter_token || user.is_first_login){
      show({})
      return
    }
    const manager=user.role==='manager'
    const controller=new AbortController()
    const config={...attendanceAuth(),signal:controller.signal,timeout:12000}
    let revision=0, reported=0, reporting=false
    async function report(){
      if(reporting || Date.now()-reported<3600000)return
      reporting=true
      try{
        const info=await device.info()
        if(controller.signal.aborted)return
        setInstalled(info)
        await API.post('android/installation/',info,config)
        reported=Date.now()
      }catch{/* retry at next sync */}finally{reporting=false}
    }
    async function sync(){
      if(document.hidden)return
      report()
      if(manager){show({manager:true});return}
      const request=++revision
      try{
        const {data}=await API.get('attendance/today/',config)
        if(request!==revision || controller.signal.aborted)return
        const {start,end,approval,now}=data
        const rejected=approval==='Absent'
        const title=rejected?'Attendance rejected':end?'Checked out':start?'Checked in':'Not checked in'
        const action=rejected||end?'Open':start?'Check out':'Check in'
        const hours=start?start.slice(0,5)+(end?' – '+end.slice(0,5):'')+' · ':''
        await show({day:now.slice(0,10),title,action,detail:hours+'As of '+now.slice(11,16)+' IST'})
      }catch{/* keep timestamped last successful snapshot */}
    }
    async function shortcut(){
      const result=await device.takeShortcut().catch(()=>null)
      if(!result?.open || controller.signal.aborted)return
      window.location.hash=manager?'#/manager/workforce':'#/employee/dashboard'
      window.scrollTo(0,0)
      window.dispatchEvent(new Event('focus'))
    }
    sync()
    shortcut()
    const timer=setInterval(sync,60000)
    document.addEventListener('visibilitychange',sync)
    window.addEventListener('punchSaved',sync)
    window.addEventListener('portalShortcut',shortcut)
    return ()=>{
      controller.abort()
      clearInterval(timer)
      document.removeEventListener('visibilitychange',sync)
      window.removeEventListener('punchSaved',sync)
      window.removeEventListener('portalShortcut',shortcut)
    }
  },[user?.user_id,user?.letter_token,user?.is_first_login,user?.role])
  return installed
}
