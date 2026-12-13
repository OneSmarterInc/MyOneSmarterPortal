import React from 'react'

export const themes = {
  general: ['General','🎉','#bc2646'],
  birthday: ['Birthday','🎂','#c53e80'],
  christmas: ['Christmas','🎄','#167452'],
  halloween: ['Halloween','🎃','#c95110'],
  diwali: ['Diwali','🪔','#c87508'],
  holi: ['Holi','🎨','#ba3c96'],
  eid: ['Eid','🌙','#11786f'],
  'new-year': ['New Year','🎆','#5947bc'],
  independence: ['Independence Day','🇮🇳','#16854d'],
  republic: ['Republic Day','🇮🇳','#2553a0'],
  onam: ['Onam','🌼','#b8830c'],
  navratri: ['Navratri','💃','#ac2762'],
  anniversary: ['Work anniversary','🏅','#2465a9'],
  achievement: ['Team achievement','🏆','#aa6d14'],
  welcome: ['Welcome','👋','#28748b'],
  gratitude: ['Appreciation','💐','#9846aa']
}

export function ThemeCard({theme,title,message,day,dismiss}){
  const [label,icon,color] = themes[theme] || themes.general
  return <article className="festivalCard" style={{'--accent':color}}>
    <span aria-hidden="true">{icon}</span>
    <div><small>{label}{day && ' · ' + day}</small>
      <b>{title || label}</b>
      {message && <p>{message}</p>}
    </div>
    {dismiss && <button type="button" aria-label={'Dismiss ' + title} onClick={dismiss}>×</button>}
  </article>
}
