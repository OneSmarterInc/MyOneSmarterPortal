import calendar from '../app/src/main/res/raw/festivals.json' with {type:'json'}

const dayMs = 86400000
const personal = ['birthday','anniversary','achievement','gratitude','welcome']

// Month/day keys recur every year. Verify moving dates before extending past 2031.
// India dates: timeanddate.com/holidays/india/{holi,onam,navratri,diwali}
// 2027 follows the Survey of India holiday circular of 9 December 2026.
export function logoTheme(day, override) {
  if (personal.includes(override)) return override
  const start = Date.parse(day)
  for (let i=0;i<=20;i++) {
    const key = new Date(start+i*dayMs).toISOString().slice(0,10)
    const festival = calendar[key] || calendar[key.slice(5)]
    if (festival) return festival
  }
}

// Only personal dates are cached. Company greetings never control branding.
export function widgetThemes({today,events,joined}) {
  const schedule = {}
  const start = Date.parse(today)
  for(let offset=0;offset<=30;offset++){
    const date=start+offset*dayMs
    const since=(date-Date.parse(joined))/dayMs
    if(since>=0 && since<7) schedule[new Date(date).toISOString().slice(0,10)]='welcome'
  }
  for(const event of events){
    if(!event.own)continue
    const kind=event.kind==='company' ? event.theme : event.kind
    const rank=personal.indexOf(kind)
    if(rank<0 || kind==='welcome')continue
    const current=schedule[event.day]
    if(!current || rank<personal.indexOf(current))schedule[event.day]=kind
  }
  return schedule
}
