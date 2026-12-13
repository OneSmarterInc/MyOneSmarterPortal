const festivals = new Set(['christmas','halloween','diwali','holi','new-year',
  'independence','republic','onam','navratri'])
const dayMs = 86400000

// ISO calendar dates come from the portal in IST. UTC arithmetic avoids device time zone shifts.
export function widgetThemes({today, events}) {
  const schedule = {}
  const start = Date.parse(today)
  for (let offset=0; offset<=30; offset++) {
    const date = start + offset*dayMs
    let best = Infinity
    for (const event of events) {
      const kind = event.kind === 'company' ? event.theme : event.kind
      const days = (Date.parse(event.day)-date)/dayMs
      if (days < 0 || days > 20 || (days > 0 && !festivals.has(kind))) continue
      // Personal milestones, manager events, team milestones, then nearest festival.
      const priority = days ? days+3 : event.own ? 0 : event.kind === 'company' ? 1 : 2
      if (priority < best) {
        best = priority
        schedule[new Date(date).toISOString().slice(0,10)] = kind
      }
    }
  }
  return schedule
}
