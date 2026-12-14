import React, {useEffect, useRef} from 'react'
import './comfort.css'

export function Skeleton({compact=false}) {
  return <div role="status" aria-label="Loading" className="portalSkeleton">
    {!compact && <><i/><div><i/><i/><i/></div></>}
    <div>{[1,2,3,4].map(n=><i key={n}/>)}</div>
  </div>
}

// Refresh in place to preserve forms, selections and scrollable child controls.
export const ActivePane=React.createContext(true)
let listeners=0
export function usePullRefresh(refresh, disabled=false) {
  const active=React.useContext(ActivePane)
  const callback=useRef(null)
  callback.current=disabled ? null : refresh
  useEffect(()=>{
    if (!active) return
    let start, indicator, waiting=false, locked=false
    function reset() {
      start=null
      locked=false
      indicator?.remove()
      indicator=null
    }
    function down(event) {
      if (waiting) return
      reset()
      if (!callback.current || event.touches.length!==1 || window.scrollY>0 ||
          window.visualViewport?.scale>1 || !event.target.closest('.phoneBody,.stitch-content') ||
          event.target.closest('input,textarea,select,[contenteditable=true],[role=slider]') ||
          document.querySelector('dialog[open],[role=dialog],.fixed.inset-0,[data-dismiss-inbox],.screenPager.moving')) return
      for (let el=event.target; el && el!==document.body; el=el.parentElement)
        if (el.scrollTop>0) return
      start=event.touches[0]
    }
    function move(event) {
      if (!start) return
      if (event.touches.length!==1 || window.scrollY>0) return reset()
      const point=event.touches[0]
      const y=point.clientY-start.clientY, x=Math.abs(point.clientX-start.clientX)
      if (!locked) {
        if (Math.max(x,Math.abs(y))<7) return
        if (y<1.4*x) return reset()
        locked=true
        indicator=document.createElement('div')
        indicator.className='pullHint'
        indicator.setAttribute('role','status')
        indicator.innerHTML='<svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M20 10a8 8 0 1 0-1.3 6.8M20 4v6h-6"/></svg>'
        document.body.append(indicator)
      }
      if (event.cancelable) event.preventDefault()
      indicator.ready=y>=84
      indicator.setAttribute('aria-label',indicator.ready?'Release to refresh':'Pull to refresh')
      indicator.classList.toggle('ready',indicator.ready)
      indicator.firstChild.style.transform='rotate('+Math.min(1,Math.max(0,y/84))*270+'deg)'
      indicator.style.transform='translate(-50%,'+Math.min(45,Math.max(0,y/2))+'px)'
    }
    async function end(event) {
      if (!start) return
      if (!indicator?.ready || !callback.current) return reset()
      if (event.cancelable) event.preventDefault()
      start=null
      waiting=true
      indicator.setAttribute('aria-label','Refreshing')
      indicator.classList.add('spinning')
      try { await callback.current() }
      finally { waiting=false; reset() }
    }
    const handlers={touchstart:down,touchmove:move,touchend:end,touchcancel:reset}
    for(const [name,fn] of Object.entries(handlers))
      document.addEventListener(name,fn,{capture:true,passive:name==='touchstart'})
    listeners++
    document.documentElement.classList.add('pullEnabled')
    return ()=>{
      reset()
      for(const [name,fn] of Object.entries(handlers)) document.removeEventListener(name,fn,true)
      if (--listeners===0) document.documentElement.classList.remove('pullEnabled')
    }
  },[active])
}
