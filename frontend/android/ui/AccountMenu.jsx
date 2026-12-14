import {Skeleton} from '/src/components/Skeleton'
import React, {useEffect, useRef, useState} from 'react'
import {pulse} from './feedback'
import {avatarGesture} from './avatarGesture'
import {createPortal} from 'react-dom'
import {useAccounts} from '/src/components/AccountPicker'
import {disconnectPush} from '/src/services/mobilePush'

export default function AccountMenu({user, setUser, logout, go, closeInbox, children}) {
  const [page, show] = useState(null)
  const dialog = useRef(null)
  const [gesture] = useState(avatarGesture)
  const {accounts, useSaved, error, loading} = useAccounts(setUser, ()=>{}, ()=>{}, ()=>disconnectPush(user))
  const others = accounts.filter(a=>a.user_id !== user.user_id)

  useEffect(()=>gesture.cancel,[gesture])
  useEffect(()=>{
    if(page && !dialog.current.open) dialog.current.showModal()
  },[page])

  function open(mode) {
    closeInbox()
    show(mode)
  }
  function click() {
    gesture.tap(()=>open('menu'), ()=>{
      open('switch')
      if(others.length) useSaved(others[0])
    })
  }
  return <>
    <button className="identity portalPortrait" aria-label="Account options" aria-haspopup="dialog"
      onPointerDown={()=>gesture.down(()=>{pulse();open('switch')})} onPointerUp={gesture.up}
      onPointerCancel={gesture.cancel} onPointerLeave={gesture.up}
      onContextMenu={e=>e.preventDefault()} onClick={click}>{children}</button>
    {page && createPortal(<dialog ref={dialog} className="accountSheet" aria-labelledby="accountTitle"
      onCancel={e=>{e.preventDefault(); if(!loading)show(null)}} onClick={e=>{if(!loading && e.target===dialog.current)show(null)}}>
      <section className="panel menuList">
        <h2 id="accountTitle">{page==='menu' ? '@'+user.username : 'Switch account'}</h2>
        {loading ? <Skeleton page="switch"/> : page==='menu' ? <>
          <button onClick={()=>{show(null);go('profile')}}>View or edit profile</button>
          <button onClick={()=>show('switch')}>Switch account</button>
          <button className="red" onClick={()=>{show(null);logout()}}>Sign out</button>
          <small>Hold your photo to choose an account. Double tap to switch to the last one.</small>
        </> : <>
          {others.map(a=><button disabled={loading} key={a.user_id} onClick={()=>useSaved(a)}>
            {a.full_name || a.username} (@{a.username})</button>)}
          {!others.length && <p>No other saved accounts.</p>}
          {error && <p role="alert">{error}</p>}
          <button disabled={loading} onClick={()=>{show(null);logout()}}>Sign out to add another account</button>
        </>}
        <button disabled={loading} onClick={()=>show(null)}>Cancel</button>
      </section>
    </dialog>,document.body)}
  </>
}
