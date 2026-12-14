import React from 'react'
import './Skeleton.css'

const repeat = (count, draw) => Array.from({length:count}, (_,i)=>
  <React.Fragment key={i}>{draw(i)}</React.Fragment>)
const bar = (width='100%',height=12,radius=5) =>
  <i style={{width,height,borderRadius:radius}}/>
const circle = size => bar(size,size,'50%')
const pill = (width,height=25) => bar(width,height,40)
const group = (layout,...parts) => <div className={'sk-'+layout}>
  {parts.map((part,i)=><React.Fragment key={i}>{part}</React.Fragment>)}
</div>
const line = (...parts)=>group('line',...parts)
const box = (...parts)=>group('box',...parts)
const pair = (a,b)=>group('pair',a,b)
const stack = (a='76%',b='48%')=>group('stack',bar(a,14),bar(b,10))
const field = ()=>group('stack',bar('34%',11),bar('100%',39,8))
const form = (n=3)=>box(repeat(n,field),pill('100%',42))
const head = ()=>line(bar('43%',16),pill(72))
const search = ()=>group('search',bar('100%',40,11),bar(40,40,11))
const tabs = ()=>pair(pill('100%',34),pill('100%',34))
const avatar = ()=>line(circle(54),stack(),bar(30,30,9))
const stats = (n=2)=>group('stats',repeat(n,()=>box(bar('68%',10),bar('48%',23),bar('84%',9))))
function rows(count,kind='person'){
  return group('list',repeat(count,i=>group('row',
    kind==='person'?circle(38):kind==='file'?bar(31,39):kind==='date'?bar(39,39,9):null,
    stack(['76%','58%','68%','85%'][i%4],['46%','69%','44%'][i%3]),
    kind==='person' && group('wide',bar('38%'),bar('36%')),
    kind==='setting'?pill(40,23):kind==='file'?bar(19,20):pill(59,22))))
}
const calendar = ()=>box(line(bar('45%',17),line(circle(28),circle(28))),
  group('days',repeat(7,()=>bar(16,9)),repeat(35,i=>i<2||i>32?<div/>:bar(27,27,8))),
  line(...[1,2,3].map(()=>line(circle(10),bar(43,9)))))
const chart = ()=>box(head(),group('chart',...[40,66,52,93,76,110,87].map(x=>bar('9%',x))),
  line(...Array.from({length:7},()=>bar('8%',9))))
const approvals = ()=> <>
  {tabs()}{search()}
  <div className="sk-cards">{repeat(3,()=>box(line(circle(36),stack(),pill(63,21)),line(bar('34%'),bar('30%')),pair(bar('100%',35,8),bar('100%',35,8))))}</div>
  <div className="sk-table">{box(line(...[18,12,9,9,10,16].map(w=>bar(w+'%',11))),
    repeat(6,()=>line(circle(36),stack(),bar('12%'),bar('9%'),bar('9%'),pill('10%'),bar('20%',34,8))))}</div>
</>
const layouts = {
  home:()=> <>{line(bar('52%',11),bar('25%',11))}
    {box(head(),group('shift',line(stack('53%','78%'),stack('63%','47%')),
      pair(bar('100%',60,10),bar('100%',60,10)),pill('100%',42)),bar('86%',9))}
    {stats(2)}{bar('36%',16)}{pair(bar('100%',52,12),bar('100%',52,12))}{rows(2,'date')}</>,
  attendance:()=> <>{box(line(stack(),pill(70)))}{calendar()}{bar('39%',16)}{rows(4,'date')}</>,
  calendar:()=> <>{calendar()}{bar('63%',16)}{rows(4,'date')}</>,
  leave:()=> <>{stats()}{tabs()}{group('columns',form(),rows(4,'date'))}</>,
  more:()=> <>{rows(5,'file')}{rows(2,'setting')}</>,
  profile:()=> <>{box(avatar(),bar('94%'),bar('65%'))}{form(4)}</>,
  recommendations:()=> <>{tabs()}{search()}{rows(5,'file')}</>,
  corrections:()=> <>{tabs()}{group('columns',box(field(),pair(field(),field()),bar('100%',82),pill('100%',42)),rows(4,'date'))}</>,
  'review-corrections':()=> <>{stats()}{approvals()}</>,
  settings:()=> <>{rows(2,'setting')}{bar('56%',16)}{rows(5,'setting')}</>,
  preferences:()=>rows(4,'setting'),
  wfh:()=> <>{box(head(),bar('100%',8),bar('68%',10))}{group('columns',box(pair(field(),field()),bar('100%',86),pill('100%',42)),rows(4,'date'))}</>,
  policies:()=> <>{search()}{group('columns',rows(4,'file'),article())}</>,
  reader:()=>article(),
  inbox:()=>repeat(3,()=>box(line(circle(32),stack(),bar(45,9)),bar('100%'),bar('63%'))),
  overview:()=> <>{pair(stats(),stats())}{box(head(),bar('100%',9),line(bar('30%'),bar('34%')))}{group('columns',chart(),rows(4))}</>,
  'pending-attendance':approvals,
  employees:()=> <>{search()}{line(bar('37%'),pill(96,32))}{rows(7)}</>,
  notifications:()=>box(field(),line(circle(32),circle(32),circle(32),pill('42%',32)),field(),bar('100%',91),pill('100%',42)),
  workforce:()=> <>{stats(3)}{tabs()}{search()}{rows(6)}</>,
  'pending-leaves':()=> <>{tabs()}{repeat(3,()=>box(avatar(),bar('80%'),pair(pill('100%',34),pill('100%',34))))}</>,
  schedule:()=> <>{tabs()}{group('columns',calendar(),box(pair(field(),field()),field(),pill('100%',40)))}</>,
  leaves:()=> <>{search()}{line(bar('44%'),pill('29%',31))}{repeat(4,()=>box(line(circle(35),stack(),bar(38,26)),bar('100%',8),line(bar('24%'),bar('33%'))))}</>,
  'manage-wfh':()=> <>{tabs()}{stats()}{search()}{rows(5)}</>,
  report:()=> <>{pair(field(),field())}{stats(3)}{chart()}{rows(5,'date')}</>,
  celebrations:()=> <>{tabs()}{box(bar('100%',108,12),line(circle(43),stack(),pill(56,21)))}{rows(5)}</>,
  versions:()=> <>{box(line(bar(46,50,10),stack(),pill(60)),bar('100%',9))}{stats()}{rows(5)}</>,
  email:()=>box(head(),pair(field(),field()),field(),field(),line(bar('51%'),pill(42)),pill('100%',40)),
  history:()=>repeat(3,()=>box(line(bar('56%',15),pill(64)),bar('100%'),bar('74%'),line(bar('29%',10),pill(68)))),
  scheduled:()=>rows(5,'date'),
  upcoming:()=>rows(3,'date'),
  add:()=>box(avatar(),pair(field(),field()),field(),field(),pair(field(),field()),pill('100%',42)),
  login:()=>box(circle(62),bar('66%',21),bar('85%'),field(),field(),pill('100%',44)),
  switch:()=> <>{rows(3)}{pill('100%',43)}</>,
  password:()=>form(3)
}
function article(){return box(bar('78%',17),repeat(7,i=>bar(i===6?'62%':'100%')))}
export function WorkspaceSkeleton({user}){
  const manager=user.role==='manager'
  const route=window.location.hash.split('/')[2]?.split('?')[0]
  const overrides = manager ? {wfh:'manage-wfh',corrections:'review-corrections'} : {}
  const page=Object.hasOwn(overrides,route) ? overrides[route] : route
  return <Skeleton page={Object.hasOwn(layouts,page)?page:manager?'overview':'home'}/>
}
export function Skeleton({page}){
  return <div className="portalSkeleton" role="status" aria-label="Loading" data-page={page}>
    <div className="sk-body" aria-hidden="true">{layouts[page]()}</div>
  </div>
}
