import React, {createContext, useContext, useEffect, useState} from 'react'
import {logoTheme, widgetThemes} from '../../android/ui/widgetThemes'
import API from '../services/api'
import {attendanceAuth} from '../services/attendanceClock'

const Brand = createContext(null)
const ist = new Intl.DateTimeFormat('sv-SE', {timeZone:'Asia/Kolkata'})
const source = theme => theme ? '/celebrations/'+theme+'.png' : '/logo.png'

// The website shares one feed across navigation and dashboard. Android
// mounts the dashboard alone and keeps its own native branding lifecycle.
function useFeed(user) {
  const [state, set] = useState(null)
  const id = user?.user_id
  useEffect(()=>{
    if (!id) { set(null); return }
    const controller = new AbortController()
    let pending = false
    async function refresh(){
      if(document.hidden || pending) return
      pending = true
      try {
        const {data} = await API.get('celebrations/?company=1', {
          ...attendanceAuth(), signal:controller.signal, timeout:15000
        })
        if(!controller.signal.aborted) set({id, data, dates:widgetThemes(data)})
      } catch {
        if(!controller.signal.aborted) set(null)
      } finally { pending = false }
    }
    refresh()
    const timer = setInterval(refresh,60000)
    document.addEventListener('visibilitychange',refresh)
    window.addEventListener('celebrationsChanged',refresh)
    return ()=>{
      controller.abort()
      clearInterval(timer)
      document.removeEventListener('visibilitychange',refresh)
      window.removeEventListener('celebrationsChanged',refresh)
    }
  },[id,user?.letter_token])
  return id && state?.id===id ? state : null
}

export function useCelebrationFeed(user,onSchedule){
  const shared = useContext(Brand)
  const local = useFeed(shared ? null : user)
  const data = (shared ? shared.feed : local)?.data
  useEffect(()=>{ if(data) onSchedule?.(data) },[data,onSchedule])
  return data
}

export function PortalBrand({user,children}){
  const feed = useFeed(user?.letter_token && !user.is_first_login ? user : null)
  const [day,setDay] = useState(()=>ist.format(new Date()))
  useEffect(()=>{
    const refresh=()=>setDay(ist.format(new Date()))
    const timer=setInterval(refresh,30000)
    document.addEventListener('visibilitychange',refresh)
    return ()=>{clearInterval(timer); document.removeEventListener('visibilitychange',refresh)}
  },[user?.user_id])
  // Browser chrome is visible outside the signed-in workspace.
  useEffect(()=>{
    const icon = document.querySelector('link[rel="icon"]')
    if(icon) icon.href=source(logoTheme(day))
  },[day])
  const logo = source(logoTheme(day,feed?.dates[day]))
  return <Brand.Provider value={{feed,logo}}>{children}</Brand.Provider>
}

export function PortalLogo(props){
  const logo = useContext(Brand)?.logo || '/logo.png'
  return <img {...props} key={logo} src={logo} alt="" onError={event=>{
    if(event.currentTarget.getAttribute('src')!=='/logo.png') event.currentTarget.src='/logo.png'
  }}/>
}
