import React, {useEffect,useRef} from 'react'
import {createPortal} from 'react-dom'
import './logout.css'
import {PortalLogo} from './PortalBrand'

export default function LogoutDialog({cancel,confirm}){
  const ref=useRef(null)
  useEffect(()=>{ref.current.showModal()},[])
  return createPortal(<dialog ref={ref} className="portalLogout" aria-labelledby="logoutTitle"
    onCancel={event=>{event.preventDefault();cancel()}}>
    <PortalLogo width="42" height="42"/>
    <h2 id="logoutTitle">Sign out of MyOneSmarter?</h2>
    <p>You’ll need to sign in again to access your workspace. Saved accounts will stay on this device.</p>
    <div><button onClick={cancel}>Stay</button><button onClick={confirm}>Sign out</button></div>
  </dialog>,document.body)
}
