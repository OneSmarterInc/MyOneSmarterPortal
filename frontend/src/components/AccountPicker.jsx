import {Skeleton} from './Skeleton'
import React, {useState} from 'react'
import {Capacitor, registerPlugin} from '@capacitor/core'
import API from '../services/api'
import './accountPicker.css'

const android = Capacitor.getPlatform() === 'android'
const device = registerPlugin('PortalDevice')
const config = {headers:{'X-Requested-With':'XMLHttpRequest'},withCredentials:!android,timeout:15000}
const key = 'portal.savedAccounts'
function read(){
  try {
    const list = JSON.parse(localStorage.getItem(key))
    return Array.isArray(list) ? list.filter(item=>Number.isInteger(item?.user_id) && typeof item.username==='string' && Date.now()-item.lastLogin<30*86400000) : []
  } catch { return [] }
}

export function useAccounts(setUser,setUsername,setPassword,beforeEnter){
  const [accounts, setAccounts] = useState(read)
  const [manual, chooseManual] = useState(!accounts.length)
  const [ask, prompt] = useState(false)
  const [error, fail] = useState('')
  const [loading, busy] = useState(false)
  function update(list){
    localStorage.setItem(key,JSON.stringify(list))
    setAccounts(list)
  }
  function rememberAccount(data){
    const {user_id,username,full_name,role}=data
    update([{user_id,username,full_name,role,lastLogin:Date.now()},...accounts.filter(a=>a.user_id!==user_id)])
  }
  function enter(data){
    beforeEnter?.()
    window.location.hash=''
    localStorage.setItem('user',JSON.stringify(data))
    setUser(data)
  }
  async function remove(user_id){
    if(android) await device.savedAccount({id:String(user_id),remove:true})
    else await API.delete('saved-login/',{...config,data:{user_id}})
    const next = accounts.filter(a=>a.user_id!==user_id)
    update(next)
    if(!next.length) chooseManual(true)
  }
  async function useSaved(account,forget=false){
    if(loading)return
    busy(true)
    fail('')
    const {user_id,username}=account
    try {
      if(forget){await remove(user_id);return}
      const request={user_id}
      if(android)request.saved_token=(await device.savedAccount({id:String(user_id)})).token || ''
      const response=await API.post('saved-login/',request,config)
      const {saved_token,remembered,...data}=response.data
      if(android && saved_token)await device.savedAccount({id:String(user_id),token:saved_token})
      if(remembered)rememberAccount(data)
      enter(data)
    } catch(err){
      if(err.response?.status===401){
        chooseManual(true)
        setUsername(username)
        setPassword('')
        fail('Saved login expired. Sign in with your password.')
      } else fail('Could not access this account. Check your connection and try again.')
    } finally {busy(false)}
  }
  async function login(username,password,remember){
    if(loading)return
    busy(true)
    fail('')
    try{
      const mode=android?'android':'web'
      const response=await API.post('login/',{username,password,remember:remember?mode:null},config)
      const {saved_token,remembered,...data}=response.data
      setPassword('')
      if(remember && remembered){
        try{
          if(android)await device.savedAccount({id:String(data.user_id),token:saved_token})
          rememberAccount(data)
        }catch{window.alert('Login succeeded but could not be saved on this device.')}
      } else if(accounts.some(a=>a.user_id===data.user_id)){
        await remove(data.user_id)
      }
      enter(data)
    }catch(err){
      fail(err.response?.data?.error || 'Sign-in unavailable. Check your connection and try again.')
    }finally{busy(false);prompt(false)}
  }
  const picker = !manual && accounts.length > 0
  const choices = picker && loading ? <Skeleton page="switch"/> : picker ? <div className="savedPicker">
    <h1>Choose an account</h1>
    {accounts.map(a=><div key={a.user_id} className="savedPerson">
      <button type="button" disabled={loading} onClick={()=>useSaved(a)}>
        <span aria-hidden="true">{(a.full_name || a.username).slice(0,1).toUpperCase()}</span>
        <div><b>{a.full_name || a.username}</b><small>@{a.username} · {a.role}</small></div>
      </button>
      <button type="button" disabled={loading} aria-label={'Remove '+a.username} onClick={()=>useSaved(a,true)}>Remove</button>
    </div>)}
    <button type="button" disabled={loading} onClick={()=>{chooseManual(true);fail('')}}>＋ Use another account</button>
    {error && <p role="alert">{error}</p>}
  </div> : null
  const back = accounts.length>0 && <button type="button" className="savedBack" disabled={loading}
    onClick={()=>{chooseManual(false);setPassword('');fail('');prompt(false)}}>Choose a saved account</button>
  return {login,choices,back,error,loading,ask,prompt,accounts:read(),useSaved}
}

export function SaveChoice({login,username,password,loading,prompt}){
  if (loading) return <Skeleton page="login"/>
  return <section className="savedPicker">
    <h2>Save login on this device?</h2>
    <p>Anyone using this unlocked device can sign in as <b>{username}</b> until you go 30 days without signing into this account. Choose “Not now” on shared devices.</p>
    <button className="admin-button primary" type="button" disabled={loading} onClick={()=>login(username,password,true)}>Yes, save login</button>
    <button type="button" disabled={loading} onClick={()=>login(username,password,false)}>Not now</button>
    <button type="button" disabled={loading} onClick={()=>prompt(false)}>Back</button>
  </section>
}
