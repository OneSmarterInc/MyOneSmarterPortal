import React, {useEffect, useState} from 'react'
import API from '/src/services/api'
import {attendanceAuth} from '/src/services/attendanceClock'
import {ThemeCard, themes} from './CelebrationTheme'
import './celebrations.css'

const path = 'celebrations/'
const shortDate = new Intl.DateTimeFormat('en-IN', {day:'numeric', month:'short', timeZone:'UTC'})

function Portrait({event}) {
  const [failed, setFailed] = useState(false)
  const initials = event.name.split(/\s+/).slice(0,2).map(part => part[0]).join('')
  return <span className="occasionPhoto" aria-hidden="true">
    {event.photo && !failed ? <img src={event.photo} alt="" onError={()=>setFailed(true)}/> : initials}
  </span>
}

function Occasion({event, today, dismiss, joined, currentDay}) {
  const personal = ['birthday','anniversary','welcome','achievement','gratitude'].includes(event.theme)
  const since = (Date.parse(currentDay)-Date.parse(joined))/86400000
  const allowed = event.own && today && (event.theme !== 'welcome' || (since >= 0 && since < 7))
  if(event.kind === 'company') return <ThemeCard theme={event.theme} title={event.name} showLogo={!personal || allowed}
    message={today ? event.message : ''} day={!today && shortDate.format(new Date(event.day))}
    dismiss={today ? dismiss : undefined}/>
  const birthday = event.kind === 'birthday'
  const label = birthday ? 'Birthday' : 'Work anniversary'
  const detail = birthday ? 'Wishing you a wonderful year ahead.' :
    event.years + (event.years === 1 ? ' year' : ' years') + ' at OneSmarter'
  return <div className="occasionRow">
    {today && event.own ? <div className="milestoneArt">
      <img src={themes[event.kind][1]} alt=""/>
      <Portrait event={event}/>
    </div> : <Portrait event={event}/>}
    <div>
      <b>{today ? 'Happy ' + label.toLowerCase() + ', ' + event.name + '!' : event.name}</b>
      <small>{today ? detail : birthday ? label : label + ' · ' + detail}</small>
    </div>
    {today ? <button type="button" aria-label={'Dismiss ' + label + ' for ' + event.name}
      onClick={dismiss}>×</button> : <time dateTime={event.day}>{shortDate.format(new Date(event.day))}</time>}
  </div>
}

export default function Celebrations({user, onSchedule}) {
  const key = 'celebrations.dismissed.' + user.user_id
  const [hidden, hide] = useState(()=>{
    try { const ids = JSON.parse(localStorage.getItem(key)); return Array.isArray(ids) ? ids : [] }
    catch { return [] }
  })
  const [data, setData] = useState(null)
  useEffect(()=>{
    let active = true, pending = false
    async function refresh(){
      if(document.hidden || pending) return
      pending = true
      try {
        const {data} = await API.get(path + '?company=1', attendanceAuth())
        if(active) {
          setData(data)
          onSchedule?.(data)
        }
      } catch { if(active) setData(null) }
      finally { pending = false }
    }
    refresh()
    const timer = setInterval(refresh, 60000)
    document.addEventListener('visibilitychange', refresh)
    return ()=>{active=false; clearInterval(timer); document.removeEventListener('visibilitychange', refresh)}
  }, [onSchedule])
  if(!data) return null
  const today = data.events.filter(e=>e.day === data.today && !hidden.includes(e.id))
  const sinceJoining = (Date.parse(data.today)-Date.parse(data.joined))/86400000
  if(sinceJoining>=0 && sinceJoining<7 && !hidden.includes(data.today+'-welcome')){
    today.push({id:data.today+'-welcome',day:data.today,kind:'company',theme:'welcome',own:true,
      name:'Welcome to OneSmarter!',message:'We’re glad you’re here.'})
  }
  const upcoming = data.events.filter(e=>e.day > data.today)
  function dismiss(id){
    const next = [...hidden.filter(x=>x.startsWith(data.today)), id]
    hide(next)
    try { localStorage.setItem(key, JSON.stringify(next)) } catch { /* Session only */ }
  }
  return <>
    {today.length > 0 && <section className="panel admin-panel occasionToday">
      <div aria-hidden="true" className="occasionFlakes">{Array.from({length:14},(_,i)=>
        <i key={i} style={{left:(i*7+3)+'%', animationDelay:(i%4)*110+'ms'}}/>)}</div>
      <h2>Celebrating today</h2>
      {today.map(e=><Occasion joined={data.joined} currentDay={data.today} key={e.id} event={e} today dismiss={()=>dismiss(e.id)}/>)}
    </section>}
    <details className="panel admin-panel occasionList">
      <summary>Upcoming celebrations · {upcoming.length}</summary>
      <small>{upcoming.length ? 'Next 30 days' : 'No upcoming celebrations in the next 30 days.'}</small>
      {upcoming.map(e=><Occasion joined={data.joined} currentDay={data.today} key={e.id} event={e}/>)}
    </details>
  </>
}

export function CelebrationSettings({user}){
  const [values, set] = useState(null)
  const [busy, saving] = useState(false)
  const [error, fail] = useState(false)
  async function update(change){
    saving(true)
    fail(false)
    try {
      const result = change ? await API.post(path, change, attendanceAuth()) : await API.get(path, attendanceAuth())
      set(change ? result.data : result.data.settings)
    } catch { fail(true) }
    finally { saving(false) }
  }
  useEffect(()=>{update()}, [])
  const choices = [
    ['share_birthday','Share my birthday','Show my name, photo, day and month to colleagues. My age and birth year stay private.'],
    ['share_anniversary','Share my work anniversary','Show my name, photo, anniversary and years of service to colleagues.'],
    ['alerts','Celebration alerts','A portal alert and Android push at 9 AM IST on celebration days, including your own private occasions.']
  ]
  return <section className="panel admin-panel occasionList">
    <h2>Celebrations</h2>
    {values && choices.filter(([field])=>field==='alerts'||user.role!=='manager').map(([field,title,detail])=>
      <label className="line occasionChoice" key={field}><div><b>{title}</b><small>{detail}</small></div>
        <button type="button" className="occasionSwitch" role="switch" aria-label={title} aria-checked={values[field]} disabled={busy}
          onClick={()=>update({[field]:!values[field]})}/>
      </label>)}
    {busy && <small role="status">{values?'Saving…':'Loading…'}</small>}
    {error && <p role="alert">Could not {values?'save':'load'} preferences. <button className="red" onClick={()=>update()}>Reload</button></p>}
  </section>
}
