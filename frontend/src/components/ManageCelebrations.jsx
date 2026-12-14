import {Skeleton} from './Skeleton'
import React, {useEffect, useState} from 'react'
import API from '../services/api'
import {attendanceAuth} from '../services/attendanceClock'
import {portalConfirm} from './PortalDialog'
import {themes, ThemeCard} from './CelebrationTheme'
import './celebrations.css'

const path = 'manager/celebrations/'
const formatDay = date => date && new Date(date).toLocaleDateString('en-IN', {
  timeZone:'UTC', day:'numeric', month:'short', year:'numeric'
})
const personal = ['birthday','anniversary','achievement','gratitude','welcome']
const empty = day => ({theme:'general', title:'', message:'', day})

export default function ManageCelebrations(){
  const [data, setData] = useState(null)
  const [draft, setDraft] = useState(empty(''))
  const [busy, setBusy] = useState(false)
  const [error, fail] = useState('')
  const [notice, announce] = useState('')
  const field = (key,value)=>setDraft(prev=>({...prev,[key]:value}))
  async function load(){
    fail('')
    try {
      const response = await API.get(path, attendanceAuth())
      setData(response.data)
      setDraft(empty(response.data.today))
    } catch { fail('Unable to load celebrations.') }
  }
  useEffect(()=>{load()}, [])
  function edit(item){
    setDraft(item)
    announce('')
    fail('')
    document.getElementById('celebration-title')?.focus()
  }
  async function save(e){
    e.preventDefault()
    if(busy || !draft.title.trim()) return
    setBusy(true)
    fail('')
    announce('')
    try {
      const response = draft.id
        ? await API.put(path + draft.id + '/',draft,attendanceAuth())
        : await API.post(path,draft,attendanceAuth())
      const events = data.events.filter(item=>item.id !== draft.id).concat(response.data)
      events.sort((a,b)=>a.day.localeCompare(b.day) || a.id-b.id)
      setData({...data, events})
      announce(draft.day === data.today ? 'Published on both dashboards.' : 'Scheduled for ' + formatDay(draft.day) + '.')
      setDraft(empty(data.today))
    } catch (err) {
      const details = err.response?.data
      fail(details?.day?.[0] || details?.title?.[0] || 'Unable to save. Refresh and check the schedule.')
    } finally { setBusy(false) }
  }
  async function cancel(item){
    if(busy || !await portalConfirm('Remove “' + item.title + '” from the schedule?',true)) return
    setBusy(true)
    fail('')
    announce('')
    try {
      await API.delete(path + item.id + '/',attendanceAuth())
      window.dispatchEvent(new Event("celebrationsChanged"))
      setData({...data,events:data.events.filter(row=>row.id!==item.id)})
      if(item.id===draft.id) setDraft(empty(data.today))
      announce('Celebration removed.')
    } catch { fail('Could not remove the celebration. Refresh and try again.') }
    finally { setBusy(false) }
  }
  if(!data) return error ? <button className="admin-button" onClick={load}>{error} Retry</button> : <Skeleton page="celebrations"/>
  return <div className="festivalPage">
    <header className="admin-page-heading"><h1>Celebrations</h1>
      <p>Plan a company greeting. Birthdays, anniversaries and welcome logos follow profile dates. Record achievements and appreciation in People.</p></header>
    {error && <p className="admin-error" role="alert">{error}</p>}
    {notice && <p role="status" className="admin-panel festivalNotice">{notice}</p>}
    <div className="festivalColumns">
      <form className="admin-panel panel festivalForm" onSubmit={save}>
        <h2>{draft.id ? 'Edit celebration' : 'New celebration'}</h2>
        <label>Title<input id="celebration-title" required maxLength={90} value={draft.title}
          placeholder="Wishing everyone a happy Diwali" onChange={e=>field('title',e.target.value)}/></label>
        <label>Date (IST)<input type="date" min={data.today} required value={draft.day}
          onChange={e=>field('day',e.target.value)}/></label>
        <fieldset><legend>Choose a theme</legend>
          <div className="themeOptions">{Object.entries(themes).filter(([key])=>!personal.includes(key)).map(([key,[name,icon,color]])=>
            <button type="button" key={key} style={{'--accent':color}} aria-pressed={draft.theme===key}
              onClick={()=>field('theme',key)}><img className="celebrationArt" src={icon} alt=""/>{name}</button>)}</div>
        </fieldset>
        <label>Message (optional)<textarea rows={3} maxLength={400} value={draft.message}
          placeholder="Write a short greeting for your team" onChange={e=>field('message',e.target.value)}/></label>
        <div><h3>Dashboard preview</h3><ThemeCard {...draft} day={formatDay(draft.day)}/></div>
        <small>Visible to everyone. Only include personal details with permission. The card appears on the selected day and is listed up to 30 days ahead. Events added after the 9 AM daily alert appear without another notification.</small>
        <div className="festivalActions">
          <button className="admin-button primary" disabled={busy || !draft.title.trim()}>
            {draft.id ? 'Save changes' : draft.day === data.today ? 'Publish today' : 'Schedule celebration'}</button>
          {draft.id && <button className="admin-button" type="button" onClick={()=>edit(empty(data.today))}>Discard edits</button>}
        </div>
      </form>
      <section className="admin-panel panel festivalSchedule">
        <h2>Today and upcoming</h2>
        {!data.events.length && <p>No company celebrations scheduled yet.</p>}
        {data.events.map(item=><div key={item.id}>
          {item.recipient_name && <small>Private · {item.recipient_name}</small>}
          <ThemeCard {...item} showLogo={!personal.includes(item.theme)} day={formatDay(item.day)}/>
          <div className="festivalActions">
            {!personal.includes(item.theme) && <button disabled={busy} className="admin-button" onClick={()=>edit(item)}>Edit</button>}
            <button disabled={busy} className="admin-button danger" onClick={()=>cancel(item)}>Remove</button>
          </div>
        </div>)}
      </section>
    </div>
  </div>
}
