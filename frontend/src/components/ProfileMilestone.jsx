import React, {useState} from 'react'
import API from '../services/api'
import {attendanceAuth} from '../services/attendanceClock'
import {personName} from '../utils/personName'

export default function ProfileMilestone({person}) {
  const today = new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Kolkata'}).format(new Date())
  const [day,setDay] = useState(today)
  const [title,setTitle] = useState('')
  const [theme,setTheme] = useState('achievement')
  const [status,report] = useState('')
  const [saving,busy] = useState(false)
  async function save(e) {
    e.preventDefault()
    if (saving || !title.trim()) return
    busy(true)
    try {
      await API.post('manager/celebrations/',{recipient:person.id,theme,day,title},attendanceAuth())
      report('Recorded for ' + personName(person) + ' on ' + day + '.')
      setTitle('')
    } catch {report('Unable to save. Check the date and account status.')}
    finally {busy(false)}
  }
  return <details className="mt-4">
    <summary className="cursor-pointer font-semibold">Record achievement or appreciation</summary>
    <form className="festivalForm mt-3" onSubmit={save}>
      <p>Only {personName(person)} will see this on their dashboard.</p>
      <label>Recognition<select value={theme} onChange={e=>setTheme(e.target.value)}>
        <option value="achievement">Achievement</option><option value="gratitude">Appreciation</option>
      </select></label>
      <label>Title<input required maxLength={90} value={title} onChange={e=>setTitle(e.target.value)}/></label>
      <label>Date (IST)<input type="date" min={today} value={day} required onChange={e=>setDay(e.target.value)}/></label>
      <button className="admin-button primary" disabled={saving || !title.trim()}>Save recognition</button>
      <p role="status">{status}</p>
    </form>
  </details>
}
