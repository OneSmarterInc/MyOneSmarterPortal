import React, {createContext, useEffect, useRef, useState} from 'react'
import {attendanceAuth, punchAttendance} from '../services/attendanceClock'
import './comfort.css'

export const Checkout = createContext(null)
const today = () => new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Kolkata'}).format(new Date())

export function ReminderCheckIn({day}) {
  const [status,set] = useState('')
  async function submit() {
    if (day !== today()) return set('Reminder expired')
    set('Checking in…')
    try {
      await punchAttendance('check_in')
      set('Check-in sent')
      window.dispatchEvent(new Event('punchSaved'))
      window.dispatchEvent(new Event('focus'))
    } catch {
      set('Check attendance before retrying')
      window.dispatchEvent(new Event('focus'))
    }
  }
  return status ? <span role="status">{status}</span> :
    <button type="button" className="quickCheck" onClick={submit}>Check in</button>
}

// Keep the countdown outside individual tabs. Logout/unmount cancels an unsent punch.
export function CheckoutProvider({children}) {
  const [notice,set] = useState('')
  const [seconds,count] = useState(0)
  const [pending,lock] = useState(false)
  const active = useRef(null)
  const dismiss = useRef(null)
  useEffect(()=>()=>{
    clearTimeout(dismiss.current)
    clearInterval(active.current?.timer)
    active.current=null
  },[])
  function finish(text) {
    clearInterval(active.current?.timer)
    active.current=null
    lock(false)
    count(0)
    set(text)
    dismiss.current=setTimeout(()=>set(''),5000)
  }
  function begin(day) {
    if (active.current) return
    clearTimeout(dismiss.current)
    const action={deadline:Date.now()+10000,auth:attendanceAuth().headers.Authorization}
    active.current=action
    set('Checking out in')
    count(10)
    lock(true)
    action.timer=setInterval(async()=>{
      const left=Math.ceil((action.deadline-Date.now())/1000)
      if (left>0) return count(left)
      clearInterval(action.timer)
      if (active.current!==action) return
      if (day!==today() || action.auth!==attendanceAuth().headers.Authorization ||
          Date.now()-action.deadline>30000) return finish('Checkout expired. Check attendance.')
      action.sending=true
      count(0)
      set('Submitting checkout…')
      try {
        await punchAttendance('check_out')
        if (active.current!==action) return
        finish('Check-out sent for approval.')
        window.dispatchEvent(new Event('punchSaved'))
      } catch {
        if (active.current!==action) return
        finish('Checkout unconfirmed. Check attendance before retrying.')
      }
      window.dispatchEvent(new Event('focus'))
    },200)
  }
  return <Checkout.Provider value={{pending,begin}}>
    {children}
    {notice && <div className="checkoutToast">
      <span role="status">{notice}</span>
      {seconds>0 && <><b>{seconds}s</b><button onClick={()=>{
        if (active.current && !active.current.sending) finish('Checkout cancelled')
      }}>Undo</button></>}
    </div>}
  </Checkout.Provider>
}
