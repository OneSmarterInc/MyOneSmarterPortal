import AlertSettings from './AlertSettings'
import LogoutDialog from './LogoutDialog'
import { CelebrationSettings } from './Celebrations';
import { ReleaseInfo } from './Workforce';
import React, { useState } from 'react';

const preference = 'portal.web.dark';
try {
  document.documentElement.classList.toggle('portal-night', localStorage.getItem(preference) === 'yes');
} catch { /* Storage disabled, start in light mode. */ }

export default function PortalSettings({user}) {
  const [asking,ask]=useState(false)
  const [dark, setDark] = useState(() => document.documentElement.classList.contains('portal-night'));
  function toggle() {
    document.documentElement.classList.toggle('portal-night', !dark);
    setDark(!dark);
    try { localStorage.setItem(preference, dark ? 'no' : 'yes'); } catch { /* Session only. */ }
  }
  return <div className="space-y-5">
    <header className="admin-page-heading"><h1>Settings</h1></header>
    <section className="admin-panel portal-tools">
      <div><h2>Dark mode</h2><p>Use a dark background in this browser.</p></div>
      <button className="portal-switch" role="switch" aria-label="Dark mode" aria-checked={dark} onClick={toggle}/>
    </section>
    <AlertSettings user={user}/>
    <CelebrationSettings key={user.user_id} user={user}/>
    <section className="admin-panel portal-tools">
      <div><h2>Switch account</h2><p>Sign out and choose a saved account or use another login.</p></div>
      <button className="admin-button" onClick={()=>ask(true)}>Switch account</button>
      {asking && <LogoutDialog cancel={()=>ask(false)} confirm={()=>{
        localStorage.removeItem('user')
        window.location.hash=''
        window.dispatchEvent(new Event('userUpdated'))
      }}/>}
    </section>
    <ReleaseInfo />
  </div>;
}
