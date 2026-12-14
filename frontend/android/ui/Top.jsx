import {Skeleton} from '/src/components/Skeleton'
import {ReminderCheckIn} from '/src/components/Checkout'
import AccountMenu from './AccountMenu';
import { personName } from '/src/utils/personName';
import React, { useState, useEffect } from 'react';
import API, { getProfile, getCalendarAnnouncements, getNotifications } from '/src/services/api';
import { attendanceAuth } from '/src/services/attendanceClock';
import { connectPush } from '/src/services/mobilePush';
import { Avatar, Icon } from '/src/components/AdminUI';

export default function Navbar({ user, page, go, logo, logout, setUser }) {

  const [notifications, setNotifications] = useState([]);
  const [notificationsOpen, setNotificationsOpen] = useState(false);
  const [notificationError, setNotificationError] = useState('');
  const [readKeys, setReadKeys] = useState([]);
  const [decisions, setDecisions] = useState([]);
  const [inboxOwner, setInboxOwner] = useState(null);
  const inboxLoading = user?.user_id !== inboxOwner;
  const [decisionCount, setDecisionCount] = useState(0);
  const [decisionError, setDecisionError] = useState('');

  const isEmployee = user && user.role !== 'manager';
  const storageKey = user?.user_id ? `employee-calendar-read:${user.user_id}` : '';
  const today = () => {
    const d = new Date();
    return [d.getFullYear(), String(d.getMonth() + 1).padStart(2, '0'), String(d.getDate()).padStart(2, '0')].join('-');
  };
  const readStorage = () => {
    if (!storageKey) return [];
    try {
      const parsed = JSON.parse(localStorage.getItem(storageKey) || '[]');
      return Array.isArray(parsed) ? parsed : [];
    } catch { return []; }
  };
  useEffect(() => {
    setNotifications([]);
    setNotificationsOpen(false);
    setReadKeys(readStorage());
    if (!isEmployee) return;
    let active = true;
    const refresh = async () => {
      try {
        const response = await getCalendarAnnouncements();
        if (!active) return;
        if (!Array.isArray(response.data)) throw new Error('Invalid calendar response');
        const latestByDate = new Map();
        for (const item of response.data) {
          if (item.date < today() || latestByDate.has(item.date)) continue;
          latestByDate.set(item.date, item);
        }
        const upcoming = [...latestByDate.values()]
          .map(item => ({ ...item, key: `calendar-event-${item.id}` }))
          .filter(item => !readStorage().includes(item.key))
          .sort((a, b) => a.date.localeCompare(b.date));
        setNotifications(upcoming);
        setReadKeys(readStorage());
        setNotificationError('');
      } catch {
        if (active) setNotificationError('Could not load calendar updates.');
      }
    };
    refresh();
    const interval = window.setInterval(refresh, 60000);
    const onFocus = () => refresh();
    window.addEventListener('focus', onFocus);
    window.addEventListener('calendarUpdated', onFocus);
    return () => {
      active = false;
      window.clearInterval(interval);
      window.removeEventListener('focus', onFocus);
      window.removeEventListener('calendarUpdated', onFocus);
    };
  }, [user?.user_id, user?.role]);
  useEffect(() => {
    let active = true;

    if (!isEmployee) return;
    let loading = false;
    const refresh = async () => {
      if (loading) return;
      loading = true;
      try {
        const { data } = await getNotifications();
        if (!active) return;
        setDecisions(data.results);
        setDecisionCount(data.unread_count);
        setDecisionError('');
        if (notificationsOpen && data.unread_count) {
          const read = await API.post('notifications/', {all:true}, attendanceAuth());
          if (!active) return;
          setDecisionCount(read.data.unread_count);
          setDecisions(data.results.map(n => ({...n, read_at:n.read_at || new Date().toISOString()})));
        }
      } catch (error) {
        if (active) setDecisionError(error.response?.status === 401 ? 'Please sign in again to load request notifications.' : 'Could not load request notifications. Calendar updates are still available.');
      } finally { loading = false; if (active) setInboxOwner(user.user_id); }
    };
    refresh();
    const interval = window.setInterval(refresh, notificationsOpen ? 5000 : 30000);
    window.addEventListener('focus', refresh);
    window.addEventListener('notificationsRead', refresh);
    return () => { active = false; window.clearInterval(interval); window.removeEventListener('focus', refresh); window.removeEventListener('notificationsRead', refresh); };
  }, [user?.user_id, user?.role, user?.letter_token, notificationsOpen]);
  useEffect(() => connectPush(user, () => setNotificationsOpen(true)), [user]);

  const unreadCount = decisionCount + notifications.filter(n => !readKeys.includes(n.key)).length;
  useEffect(() => {
    if (!notificationsOpen || !notifications.length) return;
    const keys = [...new Set([...readStorage(), ...notifications.map(n=>n.key)])].slice(-500);
    setReadKeys(keys);
    try { localStorage.setItem(storageKey, JSON.stringify(keys)); } catch {}
  }, [notificationsOpen, notifications, storageKey]);
  const openNotifications = () => setNotificationsOpen(value => !value);

  const [profile,setProfile] = useState(null);
  useEffect(()=>{let active=true;setProfile(null);if(user?.user_id)getProfile(user.user_id).then(r=>{if(active)setProfile(r.data);}).catch(()=>{});return()=>{active=false;};},[user?.user_id, user?.first_name, user?.last_name]);

  const hour = Number(new Date().toLocaleString('en-GB',{hour:'2-digit',timeZone:'Asia/Kolkata'}));
  const greeting = hour < 12 ? 'Good morning,' : hour < 17 ? 'Good afternoon,' : 'Good evening,';
  const title = {attendance:'Attendance log',calendar:'Calendar','pending-attendance':'Attendance approvals',more:'More',workforce:'Live workforce',versions:'App versions',settings:'Settings',corrections:'Corrections'}[page];
  useEffect(()=>{setNotificationsOpen(false)},[page]);
  return <header className="phoneTop"><div>
    <button aria-label="Home" className="portalHomeLogo" onClick={()=>go('dashboard')}><img src={logo} width="48" height="48" alt="OneSmarter"/></button>
    <button className="identity portalGreeting" onClick={()=>go('profile')}>
      <span><small>{isEmployee ? title ? 'My workspace' : greeting : 'Admin & manager'}</small>
      <b>{title || (personName(profile||user)==='Name not provided'? user.username : personName(profile||user))}</b></span>
    </button>
    {!isEmployee && <button aria-label="Notifications" className="tap" onClick={()=>go('notifications')}><Icon name="bell"/></button>}
    {isEmployee && <div className="relative">
            <button type="button" aria-label={`Notifications${unreadCount ? `, ${unreadCount} unread` : ''}`}
              aria-expanded={notificationsOpen} aria-haspopup="true" onClick={openNotifications}
              className="tap relative flex h-10 w-10 items-center justify-center rounded-xl border border-zinc-200 bg-white text-zinc-700 hover:border-red-200 hover:bg-red-50 focus-visible:outline focus-visible:outline-2 focus-visible:outline-red-500">
              <svg aria-hidden="true" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d="M18 8a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9M10 21h4"/></svg>
              {unreadCount > 0 && <span className="absolute -right-1 -top-1 min-w-5 rounded-full bg-red-600 px-1 text-center text-[10px] font-bold leading-5 text-white">{unreadCount > 99 ? '99+' : unreadCount}</span>}
            </button>
            {notificationsOpen && <div role="region" aria-label="Notifications"
              className="fixed left-3 right-3 top-[72px] z-[100] w-auto max-h-[min(70dvh,420px)] overflow-hidden rounded-xl border border-zinc-200 bg-white shadow-2xl ">
              <div className="flex items-center justify-between border-b border-zinc-100 px-4 py-3">
                <strong className="text-sm text-zinc-900">Notifications</strong>
                <button type="button" data-dismiss-inbox="" aria-label="Close notifications" onClick={() => setNotificationsOpen(false)} className="text-zinc-500 hover:text-red-600">✕</button>
              </div>
              <div className="max-h-[min(55dvh,340px)] overflow-y-auto p-2">
                {notificationError && <p role="alert" className="p-3 text-xs text-red-700">{notificationError}</p>}
                {decisionError && <p role="alert" className="p-3 text-xs text-red-700">{decisionError}</p>}
                {inboxLoading && <Skeleton page="inbox"/>}
                {!inboxLoading && !notificationError && !decisionError && notifications.length === 0 && decisions.length === 0 && <p className="p-4 text-center text-sm text-zinc-500">No notifications yet.</p>}
                {decisions.map(n => <div key={`decision-${n.id}`} className={`mb-2 rounded-lg border p-3 ${n.read_at ? 'border-zinc-100' : 'border-red-100 bg-red-50/40'}`}>
                  <p className="text-sm font-semibold text-zinc-900">{n.title}{!n.read_at && <span className="ml-2 text-xs text-red-700">New</span>}</p>
                  <p className="mt-1 text-xs text-zinc-600 whitespace-pre-wrap [overflow-wrap:anywhere]">{n.message}</p>
                  <p className="mt-1 text-xs text-zinc-500">{new Date(n.created_at).toLocaleString()}</p>
                  <div className="mt-2 flex flex-wrap gap-3">
                    {n.checkin_day ? <ReminderCheckIn day={n.checkin_day}/> : n.destination !== 'announcement' && <a className="text-xs font-semibold text-red-700 underline" href={`#/employee/${n.destination}`} onClick={() => { setNotificationsOpen(false); }}>View request</a>}

                  </div>
                </div>)}
                {notifications.map(n => <div key={n.key} className="mb-1 rounded-lg border border-zinc-100 p-3 last:mb-0">
                  <p className="text-sm font-semibold text-zinc-900">{n.day_type === 'Holiday' ? 'Company holiday' : n.day_type === 'Cancelled' ? 'Holiday / half-day cancelled' : 'Company half-day'}</p>
                  <p className="mt-1 text-xs font-medium text-red-700">{new Date(`${n.date}T12:00:00`).toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric', year: 'numeric' })}</p>
                  {n.description && <p className="mt-1 text-xs text-zinc-600">{n.description}</p>}

                   {n.day_type === 'Half-Day' && n.start_time && n.end_time && <p className="mt-1 text-xs text-zinc-600">{n.start_time.slice(0,5)} – {n.end_time.slice(0,5)}</p>}
                </div>)}
              </div>
            </div>}
          </div>}
    <AccountMenu user={user} setUser={setUser} logout={logout} go={go} closeInbox={()=>setNotificationsOpen(false)}>
      <Avatar person={profile||user}/>
    </AccountMenu>
  </div></header>
}
