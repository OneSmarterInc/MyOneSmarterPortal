// Velocity is signed CSS pixels per millisecond. A pause removes flick momentum.
export function swipeStep(dx, dy, width, velocity=0) {
  if (!dx || Math.abs(dx) < 1.4*Math.abs(dy)) return 0
  const speed = Math.sign(dx)*velocity
  if (speed < -0.45) return 0
  if (Math.abs(dx) < width*0.28 && !(Math.abs(dx)>=28 && speed>=0.5)) return 0
  return dx < 0 ? 1 : -1
}

export function swipeTarget(page, tabs, step, history, commit=true) {
  if (!step) return null
  const index = tabs.indexOf(page)
  if (index < 0) return step < 0 ? (commit ? history.back() : history.previous()) : null
  const next = tabs[index + step]
  if (!next) return null
  // Undo the previous swipe without creating a forward/back loop.
  if (commit && step < 0 && history.previous() === next) history.back()
  return next
}

function protectedArea(target) {
  if (document.querySelector('dialog[open], [role="dialog"], .fixed.inset-0, [data-dismiss-inbox]')) return true
  if (target.closest('input,textarea,select,[contenteditable=true],[role=slider],.portalPortrait,.checkoutToast,video')) return true
  for (let el = target; el && el !== document.body; el = el.parentElement) {
    if (el.scrollWidth > el.clientWidth + 2 && /auto|scroll/.test(getComputedStyle(el).overflowX)) return true
  }
  return false
}

export function listenForSwipes(root, {target, show, commit}) {
  let start, step=0, width, timer, panes=[], offset=0
  function paint(x) {
    offset=x
    panes.forEach((pane,i)=>{
      pane.style.transform='translate3d('+(x+i*step*width)+'px,0,0)'
    })
  }
  function reset() {
    clearTimeout(timer)
    timer=null
    start=null
    step=0
    panes.forEach(pane=>{
      pane.style.transition=''
      pane.style.transform=''
      pane.inert=false
    })
    panes=[]
    root.classList.remove('moving')
  }
  function settle(accept) {
    start=null
    if (!step) return
    const end=accept ? -step*width : 0
    const distance=Math.abs(end-offset)
    const duration=matchMedia('(prefers-reduced-motion: reduce)').matches ?
      0 : Math.round(100+165*distance/width)
    const finish=()=>{
      const direction=step
      reset()
      if (accept) commit(direction)
      else show(null)
    }
    if (!duration || distance<1) return finish()
    // Flush the last drag position before starting the release animation.
    void root.offsetWidth
    for (const pane of panes)
      pane.style.transition='transform '+duration+'ms cubic-bezier(.2,.75,.25,1)'
    paint(end)
    timer=setTimeout(finish,duration+16)
  }
  function cancel() { if (!timer) settle(false) }
  function down(event) {
    if (timer) return
    if (event.touches.length!==1) return cancel()
    if (protectedArea(event.target) || window.visualViewport?.scale>1 ||
        window.getSelection()?.toString()) return
    const {clientX:x,clientY:y}=event.touches[0]
    width=window.innerWidth
    start={x,y,lastX:x,time:event.timeStamp,velocity:0,locked:false}
  }
  function move(event) {
    if (!start) return
    if (event.touches.length!==1) return cancel()
    const {clientX:x,clientY:y}=event.touches[0]
    const dx=x-start.x, dy=y-start.y
    if (!start.locked) {
      if (Math.max(Math.abs(dx),Math.abs(dy))<7) return
      if (Math.abs(dx)<1.4*Math.abs(dy)) return cancel()
      start.locked=true
    }
    if (event.cancelable) event.preventDefault()
    const dt=event.timeStamp-start.time
    if (dt>0) {
      start.velocity=dt>100 ? 0 : (x-start.lastX)/dt
      start.time=event.timeStamp
      start.lastX=x
    }
    const direction=dx<0 ? 1 : -1
    if (direction!==step && dx) {
      const next=target(direction)
      if (!next) {
        if (step) paint(0)
        return
      }
      step=direction
      root.style.setProperty('--preview-top',document.querySelector('.phoneTop').getBoundingClientRect().bottom+'px')
      if (panes[1]) panes[1].inert=false
      show(next)
      panes=Array.from(root.children).filter(pane=>!pane.hidden)
      panes[1].inert=true
      root.classList.add('moving')
    }
    paint(Math.max(-width,Math.min(width,dx)))
  }
  function end(event) {
    if (!start) return
    if (!start.locked || event.touches.length) return cancel()
    if (event.cancelable) event.preventDefault()
    const speed=event.timeStamp-start.time>90 ? 0 : start.velocity
    settle(step!==0 && swipeStep(offset,0,width,speed)===step)
  }
  const events={touchstart:down,touchmove:move,touchend:end,touchcancel:cancel}
  for (const [name, handler] of Object.entries(events))
    document.addEventListener(name,handler,{capture:true,passive:name==='touchstart'})
  window.addEventListener('resize',cancel)
  return ()=>{
    reset()
    window.removeEventListener('resize',cancel)
    for (const [name, handler] of Object.entries(events))
      document.removeEventListener(name,handler,true)
  }
}
