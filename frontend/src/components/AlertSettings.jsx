import {Skeleton} from './Skeleton'
import React, {useEffect, useState} from 'react'
import API from '../services/api'
import {attendanceAuth} from '../services/attendanceClock'
import './alerts.css'

const groups = [
  ['Attendance', {checkin:'Check-in reminders',checkout:'Checkout reminders',auto:'Automatic checkout',
    attendance:'Attendance decisions and time edits',corrections:'Attendance corrections'}],
  ['Requests and news', {leave:'Leave decisions and allowances',wfh:'Work from home',
    documents:'Document requests',announcements:'Manager announcements',holidays:'Holiday and half-day updates'}],
  ['Celebrations', {birthday:'Birthdays',anniversary:'Work anniversaries',festivals:'Festivals and company celebrations'}],
  ['Android', {updates:'App update prompts',sound:'Notification sound',vibration:'Notification vibration',
    haptics:'Touch feedback',quiet:'Quiet hours'}]
]
const path='notifications/preferences/'
export default function AlertSettings({user}){
  const [data,set]=useState(null)
  const [busy,wait]=useState(false)
  const [error,fail]=useState('')
  const [saved,done]=useState(false)
  const [attempt,reload]=useState(0)
  useEffect(()=>{
    let live=true
    fail('')
    API.get(path,attendanceAuth()).then(r=>{if(live)set(r.data)})
      .catch(()=>{if(live)fail('Could not load notification preferences.')})
    return ()=>{live=false}
  },[user.user_id,attempt])
  function change(key,value){
    set({...data,[key]:value});done(false);fail('')
  }
  async function save(){
    wait(true);fail('')
    try{
      const r=await API.put(path,data,attendanceAuth())
      set(r.data); done(true)
      window.dispatchEvent(new CustomEvent('portalPreferences',{detail:{userId:user.user_id,options:r.data}}))
      window.dispatchEvent(new Event('calendarUpdated'))
    }catch{fail('Could not save preferences. Try again.')}
    finally{wait(false)}
  }
  return <section className="admin-panel panel alertSettings">
    <h2>Notifications</h2>
    <p>Choose which new alerts reach your inbox and phone. Settings follow your account.</p>
    {!data && !error && <Skeleton page="preferences"/>}
    {data && groups.map(([title,items])=><fieldset disabled={busy} key={title}>
      <legend>{title}</legend>
      {Object.entries(items).map(([key,text])=><label key={key}>{text}
        <input type="checkbox" role="switch" checked={data[key]} onChange={e=>change(key,e.target.checked)}/>
      </label>)}
    </fieldset>)}
    {data?.quiet && <div className="quietRange">
      {['start','end'].map(k=><label key={k}>{k==='start'?'From':'Until'} (IST)
        <input type="time" disabled={busy} value={data[k]} onChange={e=>change(k,e.target.value)}/></label>)}
    </div>}
    {data?.quiet && <p>During quiet hours, alerts stay in the inbox without a mobile push.</p>}
    {data && <p>Android system settings can override sound and vibration. The Celebrations master switch also applies.</p>}
    {error && <p role="alert">{error} {!data && <button onClick={()=>reload(attempt+1)}>Retry</button>}</p>}
    {data ? <button className="admin-button primary" disabled={busy || (data.quiet && (!data.start || !data.end || data.start===data.end))} onClick={save}>
      {busy?'Saving…':saved?'Saved':'Save preferences'}</button> : !error && <p>Loading…</p>}
  </section>
}
