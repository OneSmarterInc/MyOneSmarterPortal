import React, { useState } from 'react';
import {useAccounts, SaveChoice} from './AccountPicker';

export default function Login({ setUser }) {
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
  if(alternate)return <section className="stitch-login">{alternate}</section>
  return <section className="stitch-login" aria-labelledby="signin-title">
    <header><h1 id="signin-title">Sign in to your account</h1><p>Enter your OneSmarter credentials to access the workspace.</p></header>
    {error && <p role="alert" className="admin-error">{error}</p>}
    <form onSubmit={handleLogin}>
      <label htmlFor="portal-username">Username</label>
      <input id="portal-username" autoComplete="username" value={username} onChange={e => setUsername(e.target.value)} placeholder="Enter your username" required />
      <label htmlFor="portal-password">Password</label>
      <div className="stitch-password"><input id="portal-password" type={showPassword ? 'text' : 'password'} autoComplete="current-password" value={password} onChange={e => setPassword(e.target.value)} placeholder="Enter your password" required /><button type="button" aria-label={showPassword ? 'Hide password' : 'Show password'} onClick={() => setShowPassword(v => !v)}>{showPassword ? 'Hide' : 'Show'}</button></div>
      <button className="admin-button primary" disabled={loading}>{loading ? 'Signing in…' : 'Sign in'}</button>
    </form>{back}
    <p className="stitch-login-help">Need access? Contact your administrator.</p>
  </section>;
}
