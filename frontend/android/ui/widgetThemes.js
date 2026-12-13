const festivals = new Set(['christmas','halloween','diwali','holi','new-year',
  'independence','republic','onam','navratri'])
export function sharedThemes({today,events}){
  return widgetThemes({today,events:events.filter(e=>e.kind==='company' && !e.own && festivals.has(e.theme))})
}
const dayMs = 86400000

// ISO calendar dates come from the portal in IST. UTC arithmetic avoids device time zone shifts.
export function widgetThemes({today, events, joined}) {
  const schedule = {}
  const start = Date.parse(today)
  for (let offset=0; offset<=30; offset++) {
    const date = start + offset*dayMs
    const since = (date-Date.parse(joined))/dayMs
    const key = new Date(date).toISOString().slice(0,10)
    if(since >= 0 && since < 7) schedule[key]='welcome'
    let best = schedule[key] ? 2 : Infinity
    for (const event of events) {
      const kind = event.kind === 'company' ? event.theme : event.kind
      if (!event.own && !festivals.has(kind) && kind !== 'general') continue
      if (kind === 'welcome' && !(since >= 0 && since < 7)) continue
      const days = (Date.parse(event.day)-date)/dayMs
      if (days < 0 || days > 20 || (days > 0 && !festivals.has(kind))) continue
      // Birthday, personal recognition, same-day festival, welcome, then nearest festival.
      const priority = days ? days+3 : kind === 'birthday' ? -1 : event.own ? 0 : 1
      if (priority < best) {
        best = priority
        schedule[key] = kind
      }
    }
  }
  return schedule
}
