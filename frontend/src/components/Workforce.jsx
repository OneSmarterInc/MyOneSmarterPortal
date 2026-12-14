import {Skeleton} from './Skeleton'
import React, { useEffect, useState } from 'react';
import API from '../services/api';
import { attendanceAuth } from '../services/attendanceClock';
import { formatAttendanceTime } from '../utils/attendanceTime';
import './Workforce.css';

const stamp = (iso, date=false) => new Date(iso).toLocaleString('en-IN', {
  timeZone:'Asia/Kolkata', ...(date ? {day:'numeric',month:'short',year:'numeric'} : {}),
  hour:'numeric', minute:'2-digit', ...(date ? {} : {second:'2-digit'})
});

function versionState(row, latest) {
  if (!row.code) return 'Not reported';
  if (!latest) return 'Unknown';
  if (row.code > latest.code) return 'Ahead';
  return row.code === latest.code ? 'Current' : 'Update available';
}

export default function Workforce({versions=false}) {
  const [data,setData] = useState(null);
  const [query,search] = useState('');
  const [filter,choose] = useState('All');
  const [revision,retry] = useState(0);
  const [error,setError] = useState('');
  const [loading,setLoading] = useState(false);
  useEffect(() => {
    const controller = new AbortController();
    let running = false;
    async function refresh() {
      if (document.hidden || running) return;
      running = true;
      setLoading(true);
      try {
        const result = await API.get(versions?'manager/app-versions/':'manager/workforce/',
          {...attendanceAuth(), signal:controller.signal, timeout:15000});
        if (!controller.signal.aborted) {
          setData(result.data);
          setError('');
        }
      } catch (e) {
        if (controller.signal.aborted) return;
        if ([401,403].includes(e.response?.status)) setData(null);
        setError('Unable to refresh. Any displayed records are from the last successful sync.');
      } finally {
        running = false;
        if (!controller.signal.aborted) setLoading(false);
      }
    }
    refresh();
    const timer = setInterval(refresh, 30000);
    document.addEventListener('visibilitychange',refresh);
    window.addEventListener('focus',refresh);
    return () => {
      controller.abort();
      clearInterval(timer);
      document.removeEventListener('visibilitychange',refresh);
      window.removeEventListener('focus',refresh);
    };
  }, [versions,revision]);

  if (!data && !error) return <Skeleton page={versions?'versions':'workforce'}/>
  const latest = data?.latest;
  const rows = (data?.rows || []).map(r => versions ? {...r,state:versionState(r,latest)} : r);
  const options = versions ? ['All','Current','Update available','Not reported'] :
    ['All','Checked in','Checked out','On leave','No check-in','Absent','WFH','Pending'];
  const matches = (r,key) => key==='All' || r.state===key || (key==='WFH' && r.remote) ||
    (key==='Pending' && r.approval==='Pending');
  const shown = rows.filter(r=>matches(r,filter) &&
    [r.name,r.employee,r.role,r.version,r.state].join(' ').toLowerCase().includes(query.trim().toLowerCase()));

  return <section className="workforce">
    <header>
      <div><h1>{versions?'App versions':'Live workforce'}</h1>
        <p>{versions ? (latest?'Latest Android release · v'+latest.version:'Latest Android release unavailable') :
          'Today’s attendance · '+(data?.now?.slice(0,10)||'IST')}</p></div>
      <button disabled={loading} onClick={()=>retry(x=>x+1)}>{loading?'Refreshing…':'Refresh'}</button>
    </header>
    {error&&<p role="alert">{error}</p>}
    {data&&<>
      <div className="wf-filters">{options.map(key=>
        <button key={key} aria-pressed={filter===key} onClick={()=>choose(key)}>
          <span>{key}</span><strong>{rows.filter(r=>matches(r,key)).length}</strong>
        </button>)}</div>
      <div className="wf-directory">
        <div className="wf-toolbar">
          <input aria-label="Search team" type="search" placeholder={versions?'Name, ID or version':'Name, ID or role'} value={query} onChange={e=>search(e.target.value)}/>
          <small>Updated {stamp(data.now)} IST · Every 30 seconds</small>
        </div>
        {shown.map(r=><article key={r.id+'-'+(r.device||0)}>
          <div><strong>{r.name}</strong><small>{[r.employee,r.role].filter(Boolean).join(' · ')}</small></div>
          <div><b data-state={r.state}>{r.state}</b>
            {!versions&&r.remote&&<small>Approved WFH</small>}</div>
          {versions?<><div><small>Installed</small>{r.version?'v'+r.version+' · Device '+r.device:'—'}</div>
            <div><small>Last report (IST)</small>{r.seen?stamp(r.seen,true):'—'}</div></>:
            <><div><small>In / out (IST)</small>{formatAttendanceTime(r.start)} / {formatAttendanceTime(r.end)}</div>
            <div><small>Attendance review</small>{r.approval||'—'}</div></>}
        </article>)}
        {!shown.length&&<p className="wf-empty">No matching records.</p>}
      </div>
      <p>{versions?'One row per installation or unreported account. Versions are reported from v1.6 onward. Older builds and unused accounts may show as not reported.':
      'Based on attendance records, not device activity. WFH and pending review can overlap other statuses.'}</p>
    </>}
  </section>;
}

export function ReleaseInfo({installed}) {
  const [latest,setLatest] = useState(null);
  useEffect(()=>{
    const controller = new AbortController();
    API.get('android/release/',{...attendanceAuth(),signal:controller.signal})
      .then(r=>setLatest(r.data.latest)).catch(()=>{});
    return ()=>controller.abort();
  },[]);
  return <section className="workforce wf-release">
    <h2>Android app</h2>
    {installed&&<p>Installed · v{installed.version}</p>}
    {latest?<><p>Latest release · v{latest.version}</p>
      {(!installed||installed.code<latest.code)&&<a href={new URL('/media/android-updates/portal-'+latest.code+'.apk',API.defaults.baseURL).href}>Download v{latest.version} APK</a>}</>:<p>Release information unavailable</p>}
    <p>{installed?'Long-press your home screen and choose Widgets → MyOneSmarter.':'For quick access, choose Add to Home Screen from your mobile browser menu.'}</p>
  </section>;
}
