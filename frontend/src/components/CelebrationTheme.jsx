import React from 'react'

export const themes = {
  general: ['General','/celebrations/general.svg','#bc2646'],
  birthday: ['Birthday','/celebrations/birthday.svg','#c53e80'],
  christmas: ['Christmas','/celebrations/christmas.svg','#167452'],
  halloween: ['Halloween','/celebrations/halloween.svg','#c95110'],
  diwali: ['Diwali','/celebrations/diwali.svg','#c87508'],
  holi: ['Holi','/celebrations/holi.svg','#ba3c96'],
  'new-year': ['New Year','/celebrations/new-year.svg','#5947bc'],
  independence: ['Independence Day','/celebrations/independence.svg','#16854d'],
  republic: ['Republic Day','/celebrations/republic.svg','#2553a0'],
  onam: ['Onam','/celebrations/onam.svg','#b8830c'],
  navratri: ['Navratri','/celebrations/navratri.svg','#ac2762'],
  anniversary: ['Work anniversary','/celebrations/anniversary.svg','#2465a9'],
  achievement: ['Team achievement','/celebrations/achievement.svg','#aa6d14'],
  welcome: ['Welcome','/celebrations/welcome.svg','#28748b'],
  gratitude: ['Appreciation','/celebrations/gratitude.svg','#9846aa']
}

export function ThemeCard({theme,title,message,day,dismiss}){
  const [label,icon,color] = themes[theme] || themes.general
  return <article className="festivalCard" style={{'--accent':color}}>
    <img className="celebrationArt" src={icon} alt=""/>
    <div><small>{label}{day && ' · ' + day}</small>
      <b>{title || label}</b>
      {message && <p>{message}</p>}
    </div>
    {dismiss && <button type="button" aria-label={'Dismiss ' + title} onClick={dismiss}>×</button>}
  </article>
}
