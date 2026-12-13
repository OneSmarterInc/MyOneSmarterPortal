import {registerPlugin} from '@capacitor/core'
import {useEffect,useState} from 'react'
import API from '/src/services/api'
import {attendanceAuth} from '/src/services/attendanceClock'

import {syncFeedback} from './feedback'
import {widgetThemes,logoTheme} from './widgetThemes'

const device=registerPlugin('PortalDevice')
const ist = new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Kolkata',year:'numeric',month:'2-digit',day:'2-digit'})
const cacheKey = 'portal.personalBrand.v2'
function cachedBrand(user){
  try {
    const cached = JSON.parse(localStorage.getItem(cacheKey))
    if(user?.user_id && user.user_id===cached?.id)return cached
  }catch{}
  return null
}
const show = data => device.widget(data).catch(()=>null)
export function useDevice(user){
  const [day,setDay]=useState(()=>ist.format(new Date()))
  useEffect(()=>{
    const refresh=()=>setDay(ist.format(new Date()))
    const timer=setInterval(refresh,30000)
    document.addEventListener('visibilitychange',refresh)
    return ()=>{clearInterval(timer);document.removeEventListener('visibilitychange',refresh)}
  },[])
  const [brand,setBrand]=useState(()=>cachedBrand(user))
  const [installed,setInstalled]=useState(null)
  useEffect(()=>{
    if(!user?.letter_token || user.is_first_login){
      setBrand(null)
      localStorage.removeItem(cacheKey)
      syncFeedback()
      show({})
      return
    }
    const manager=user.role==='manager'
    const configured=show({manager,token:user.letter_token,account:String(user.user_id)})
    const controller=new AbortController()
    const config={...attendanceAuth(),signal:controller.signal,timeout:12000}
    let options
    let generation=0
    function apply(data){
      options=data
      localStorage.setItem('portal.feedback',JSON.stringify({id:user.user_id,updates:data.updates,haptics:data.haptics}))
      syncFeedback(data)
    }
    function changed(event){
      if(event.detail.userId!==user.user_id)return
      generation++
      apply(event.detail.options)
    }
    async function refreshPreferences(){
      if(document.hidden)return
      const current=++generation
      try{
        const {data}=await API.get('notifications/preferences/',config)
        if(!controller.signal.aborted && current===generation)apply(data)
      } catch { /* Keep this account's last saved settings. */ }
    }
    try{
      const saved=JSON.parse(localStorage.getItem('portal.feedback'))
      syncFeedback(saved?.id===user.user_id ? saved : null)
    }catch{syncFeedback()}
    function themeChanged(){syncFeedback(options || JSON.parse(localStorage.getItem('portal.feedback')))}
    refreshPreferences()
    window.addEventListener('portalPreferences',changed)
    window.addEventListener('portalTheme',themeChanged)
    document.addEventListener('visibilitychange',refreshPreferences)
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
    let syncingThemes=false
    async function syncThemes(){
      if(document.hidden || syncingThemes)return
      syncingThemes=true
      try{
        const binding=await configured
        if(!binding || controller.signal.aborted)return
        const {data}=await API.get('celebrations/?company=1',config)
        if(controller.signal.aborted)return
        const schedule=widgetThemes(data)
        const updated={id:user.user_id,schedule}
        setBrand(updated)
        await show({session:binding.session,themes:JSON.stringify(schedule)})
        if(!controller.signal.aborted)localStorage.setItem(cacheKey,JSON.stringify(updated))
      }catch{/* Keep the last dated schedule offline. */}finally{syncingThemes=false}
    }
    async function sync(){
      if(document.hidden)return
      report()
      if(manager)return
      const request=++revision
      try{
        const {data}=await API.get('attendance/today/',config)
        if(request!==revision || controller.signal.aborted)return
        const binding=await configured
        if(!binding || request!==revision || controller.signal.aborted)return
        const {start,end,approval,now}=data
        await show({session:binding.session,now,start,end,approval})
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
    syncThemes()
    const themeTimer=setInterval(syncThemes,300000)
    document.addEventListener('visibilitychange',syncThemes)
    window.addEventListener('celebrationsChanged',syncThemes)
    const timer=setInterval(sync,60000)
    document.addEventListener('visibilitychange',sync)
    window.addEventListener('punchSaved',sync)
    window.addEventListener('portalShortcut',shortcut)
    return ()=>{
      controller.abort()
      window.removeEventListener('portalPreferences',changed)
      window.removeEventListener('portalTheme',themeChanged)
      document.removeEventListener('visibilitychange',refreshPreferences)
      clearInterval(themeTimer)
      document.removeEventListener('visibilitychange',syncThemes)
      window.removeEventListener('celebrationsChanged',syncThemes)
      clearInterval(timer)
      document.removeEventListener('visibilitychange',sync)
      window.removeEventListener('punchSaved',sync)
      window.removeEventListener('portalShortcut',shortcut)
    }
  },[user?.user_id,user?.letter_token,user?.is_first_login,user?.role])
  const theme=logoTheme(day,brand && brand.id===user?.user_id ? brand.schedule[day] : undefined)
  return {installed,logo:theme ? '/celebrations/'+theme+'.png' : '/logo.png'}
}
