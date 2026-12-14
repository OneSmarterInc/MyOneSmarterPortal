import React, {useEffect, useRef} from 'react'
import './comfort.css'

export function Skeleton({compact=false}) {
  return <div role="status" aria-label="Loading" className="portalSkeleton">
    {!compact && <><i/><div><i/><i/><i/></div></>}
    <div>{[1,2,3,4].map(n=><i key={n}/>)}</div>
  </div>
}

// Refresh in place to preserve forms, selections and scrollable child controls.
let listeners=0
export function usePullRefresh(refresh, disabled=false) {
  const callback=useRef(null)
  callback.current=disabled ? null : refresh
  useEffect(()=>{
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
        document.body.append(indicator)
      }
      if (event.cancelable) event.preventDefault()
      indicator.ready=y>=84
      indicator.textContent=indicator.ready?'Release to refresh':'↓ Pull to refresh'
      indicator.style.transform='translate(-50%,'+Math.min(45,Math.max(0,y/2))+'px)'
    }
    async function end(event) {
      if (!start) return
      if (!indicator?.ready || !callback.current) return reset()
      if (event.cancelable) event.preventDefault()
      start=null
      waiting=true
      indicator.textContent='Refreshing…'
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
  },[])
}
