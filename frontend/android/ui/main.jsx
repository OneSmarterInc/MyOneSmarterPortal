import React,{useEffect,useState} from 'react'
import {createRoot} from 'react-dom/client'
import '@fontsource/inter/400.css'
import '@fontsource/inter/500.css'
import '@fontsource/inter/600.css'
import '/src/index.css'
import '/src/components/AdminUI.css'
import '/src/stitch.css'
import LogoutDialog from '/src/components/LogoutDialog'
import Login from './Login'
import Workspace from './Workspace'
import ChangePassword from '/src/components/ChangePassword'
import NameGate from '/src/components/NameGate'
import {disconnectPush} from '/src/services/mobilePush'
import {useDevice} from './device'
import './phone.css'
import './theme.css'
document.documentElement.classList.toggle('night',localStorage.getItem('portal.dark')==='yes')

function saved(){try{return JSON.parse(localStorage.getItem('user'))}catch{return null}}
function MobileApp(){
  const [user,setUser]=useState(saved)
  const {installed,logo}=useDevice(user)
  const [starting,start]=useState(true)
  useEffect(()=>{
    const timer=setTimeout(()=>start(false),950)
    const sync=()=>setUser(saved())
    window.addEventListener('userUpdated',sync)
    return ()=>{clearTimeout(timer);window.removeEventListener('userUpdated',sync)}
  },[])
  const [asking,ask]=useState(false)
  function logout(){ask(true)}
  function confirm(){ask(false);disconnectPush(user);localStorage.removeItem('user');window.location.hash='';setUser(null)}
  function changed(token){const next={...user,letter_token:token,is_first_login:false};localStorage.setItem('user',JSON.stringify(next));setUser(next)}
  if(starting)return <div className="splash"><img src={logo} alt=""/><h1>MyOneSmarter</h1><p>Enterprise Workforce &amp; Attendance</p><progress aria-label="Loading workspace"/><small>Syncing workspace…</small><footer>OneSmarter Inc. · v2.11</footer></div>
  if(!user)return <Login logo={logo} setUser={setUser}/>
  const warning=asking && <LogoutDialog cancel={()=>ask(false)} confirm={confirm}/>
  if(user.is_first_login)return <div className="signin">{warning}<ChangePassword user={user} onComplete={changed}/><button onClick={logout}>Sign out</button></div>
  return <>{warning}<NameGate key={user.user_id} user={user}><Workspace setUser={setUser} logo={logo} installed={installed} key={user.user_id} user={user} logout={logout}/></NameGate></>
}
createRoot(document.getElementById('root')).render(<MobileApp/>)
