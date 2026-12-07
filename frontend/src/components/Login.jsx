import React, { useState } from 'react';
import { loginUser } from '../services/api';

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
  return <section className="stitch-login" aria-labelledby="signin-title">
    <header><h1 id="signin-title">Sign in to your account</h1><p>Enter your OneSmarter credentials to access the workspace.</p></header>
    {error && <p role="alert" className="admin-error">{error}</p>}
    <form onSubmit={handleLogin}>
      <label htmlFor="portal-username">Username</label>
      <input id="portal-username" autoComplete="username" value={username} onChange={e => setUsername(e.target.value)} placeholder="Enter your username" required />
      <label htmlFor="portal-password">Password</label>
      <div className="stitch-password"><input id="portal-password" type={showPassword ? 'text' : 'password'} autoComplete="current-password" value={password} onChange={e => setPassword(e.target.value)} placeholder="Enter your password" required /><button type="button" aria-label={showPassword ? 'Hide password' : 'Show password'} onClick={() => setShowPassword(v => !v)}>{showPassword ? 'Hide' : 'Show'}</button></div>
      <button className="admin-button primary" disabled={loading}>{loading ? 'Signing in…' : 'Sign in'}</button>
    </form>
    <p className="stitch-login-help">Need access? Contact your administrator.</p>
  </section>;
}
