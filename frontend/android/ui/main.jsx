import React,{useEffect,useState} from 'react'
import {createRoot} from 'react-dom/client'
import '@fontsource/inter/400.css'
import '@fontsource/inter/500.css'
import '@fontsource/inter/600.css'
import '/src/index.css'
import '/src/components/AdminUI.css'
import '/src/stitch.css'
import Login from './Login'
import Workspace from './Workspace'
import ChangePassword from '/src/components/ChangePassword'
import NameGate from '/src/components/NameGate'
import BirthdayCelebration from '/src/components/BirthdayCelebration'
import {disconnectPush} from '/src/services/mobilePush'
import {useDevice} from './device'
import './phone.css'
import './theme.css'
document.documentElement.classList.toggle('night',localStorage.getItem('portal.dark')==='yes')

function saved(){try{return JSON.parse(localStorage.getItem('user'))}catch{return null}}
function MobileApp(){
  const [user,setUser]=useState(saved)
  const installed=useDevice(user)
  const [starting,start]=useState(true)
  useEffect(()=>{
    const timer=setTimeout(()=>start(false),950)
    const sync=()=>setUser(saved())
    window.addEventListener('userUpdated',sync)
    return ()=>{clearTimeout(timer);window.removeEventListener('userUpdated',sync)}
  },[])
  function logout(){disconnectPush(user);localStorage.removeItem('user');window.location.hash='';setUser(null)}
  function changed(token){const next={...user,letter_token:token,is_first_login:false};localStorage.setItem('user',JSON.stringify(next));setUser(next)}
  if(starting)return <div className="splash"><img src="/logo.png" alt=""/><h1>MyOneSmarter</h1><p>Enterprise Workforce &amp; Attendance</p><progress aria-label="Loading workspace"/><small>Syncing workspace…</small><footer>OneSmarter Inc. · v1.7</footer></div>
  if(!user)return <Login setUser={setUser}/>
  if(user.is_first_login)return <div className="signin"><ChangePassword user={user} onComplete={changed}/><button onClick={logout}>Sign out</button></div>
  return <NameGate user={user}><Workspace installed={installed} key={user.user_id} user={user} logout={logout}/><BirthdayCelebration user={user}/></NameGate>
}
createRoot(document.getElementById('root')).render(<MobileApp/>)
