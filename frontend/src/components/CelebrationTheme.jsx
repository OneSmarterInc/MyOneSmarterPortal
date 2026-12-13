import React from 'react'

export const themes = {
  general: ['General','/celebrations/general.png','#bc2646'],
  birthday: ['Birthday','/celebrations/birthday.png','#c53e80'],
  christmas: ['Christmas','/celebrations/christmas.png','#167452'],
  halloween: ['Halloween','/celebrations/halloween.png','#c95110'],
  diwali: ['Diwali','/celebrations/diwali.png','#c87508'],
  holi: ['Holi','/celebrations/holi.png','#ba3c96'],
  'new-year': ['New Year','/celebrations/new-year.png','#5947bc'],
  independence: ['Independence Day','/celebrations/independence.png','#16854d'],
  republic: ['Republic Day','/celebrations/republic.png','#2553a0'],
  onam: ['Onam','/celebrations/onam.png','#b8830c'],
  navratri: ['Navratri','/celebrations/navratri.png','#ac2762'],
  anniversary: ['Work anniversary','/celebrations/anniversary.png','#2465a9'],
  achievement: ['Achievement','/celebrations/achievement.png','#aa6d14'],
  welcome: ['Welcome','/celebrations/welcome.png','#28748b'],
  gratitude: ['Appreciation','/celebrations/gratitude.png','#9846aa']
}

export function ThemeCard({theme,title,message,day,dismiss,showLogo=true}){
  const [label,icon,color] = themes[theme] || themes.general
  return <article className="festivalCard" style={{'--accent':color}}>
    <img className="celebrationArt" src={showLogo ? icon : '/logo.png'} alt=""/>
    <div><small>{label}{day && ' · ' + day}</small>
      <b>{title || label}</b>
      {message && <p>{message}</p>}
    </div>
    {dismiss && <button type="button" aria-label={'Dismiss ' + title} onClick={dismiss}>×</button>}
  </article>
}
