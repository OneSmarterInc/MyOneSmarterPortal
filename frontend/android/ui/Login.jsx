import React, { useState } from 'react';
import {useAccounts, SaveChoice} from '/src/components/AccountPicker';

export default function Login({ setUser, logo }) {
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const accounts = useAccounts(setUser,setUsername,setPassword)
  const {error,loading,choices,ask,back,prompt} = accounts
  function handleLogin(event){
    event.preventDefault()
    if(!loading)prompt(true)
  }
  const alternate = choices || (ask && <SaveChoice {...accounts} username={username} password={password}/>)
  if(alternate)return <section className="signin"><div className="brand"><img src={logo} alt="OneSmarter"/></div>{alternate}</section>
  return <section className="signin">
  <div className="brand"><img src={logo} alt=""/><div><strong>MyOneSmarter</strong><small>OneSmarter Inc.</small></div></div>
  <h1>Welcome back</h1><p>Sign in with your corporate credentials to manage attendance and leave.</p>
  <form className="panel" onSubmit={handleLogin}>
    <label htmlFor="name">Username</label>
    <div className="entry"><Icon name="people"/><input id="name" autoComplete="username" required value={username} onChange={e=>setUsername(e.target.value)} placeholder="Enter your username"/></div>
    <label htmlFor="pass">Password</label>
    <div className="entry"><Icon name="lock"/><input id="pass" type={showPassword?'text':'password'} autoComplete="current-password" placeholder="Enter your password" required value={password} onChange={e=>setPassword(e.target.value)}/><button type="button" aria-label={showPassword?'Hide password':'Show password'} aria-pressed={showPassword} onClick={()=>setShowPassword(!showPassword)}><Icon name="eye"/></button></div>
    {error&&<p className="admin-error" role="alert">{error}</p>}
    <button className="cta" disabled={loading}>{loading?'Signing in…':'Sign in'} <span>→</span></button>
  </form>{back}<p className="help">Need help? Contact your administrator.</p></section>
}
import {Icon} from '/src/components/AdminUI'
