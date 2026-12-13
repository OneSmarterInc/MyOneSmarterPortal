import React, { useState } from 'react';
import { loginUser } from '/src/services/api';

export default function Login({ setUser }) {
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  async function handleLogin(event) {
    event.preventDefault();
    if (loading) return;
    setLoading(true); setError('');
    try {
      const response = await loginUser({ username, password });
      localStorage.setItem('user', JSON.stringify(response.data));
      setUser(response.data);
    } catch (err) {
      setError(err.response?.data?.error || (err.response ? 'Sign-in is temporarily unavailable. Please try again.' : 'Unable to reach the server. Check your connection and try again.'));
    } finally { setLoading(false); }
  }
  return <section className="signin">
  <div className="brand"><img src="/logo.png" alt=""/><div><strong>MyOneSmarter</strong><small>OneSmarter Inc.</small></div></div>
  <h1>Welcome back</h1><p>Sign in with your corporate credentials to manage attendance and leave.</p>
  <form className="panel" onSubmit={handleLogin}>
    <label htmlFor="name">Username</label>
    <div className="entry"><Icon name="people"/><input id="name" autoComplete="username" required value={username} onChange={e=>setUsername(e.target.value)} placeholder="Enter your username"/></div>
    <label htmlFor="pass">Password</label>
    <div className="entry"><Icon name="lock"/><input id="pass" type={showPassword?'text':'password'} autoComplete="current-password" placeholder="Enter your password" required value={password} onChange={e=>setPassword(e.target.value)}/><button type="button" aria-label={showPassword?'Hide password':'Show password'} aria-pressed={showPassword} onClick={()=>setShowPassword(!showPassword)}><Icon name="eye"/></button></div>
    {error&&<p className="admin-error" role="alert">{error}</p>}
    <button className="cta" disabled={loading}>{loading?'Signing in…':'Sign in'} <span>→</span></button>
  </form><p className="help">Need help? Contact your administrator.</p></section>
}
import {Icon} from '/src/components/AdminUI'
