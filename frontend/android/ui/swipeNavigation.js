// Keep Android's system back gesture and native scrolling independent of tab swipes.
export function swipeStep(dx, dy, width, duration) {
  const threshold = Math.min(96, Math.max(52, width * 0.16))
  if (duration > 800 || Math.abs(dx) < threshold || Math.abs(dx) < 1.8 * Math.abs(dy)) return 0
  return dx < 0 ? 1 : -1
}

export function swipeTarget(page, tabs, step, history) {
  if (!step) return null
  const index = tabs.indexOf(page)
  if (index < 0) return step < 0 ? history.back() : null
  const next = tabs[index + step]
  if (!next) return null
  // Undo the previous swipe without creating a forward/back loop.
  if (step < 0 && history.previous() === next) history.back()
  return next
}

function protectedArea(target) {
  if (document.querySelector('dialog[open], [role="dialog"], .fixed.inset-0, [data-dismiss-inbox]')) return true
  if (target.closest('input,textarea,select,[contenteditable=true],[role=slider],.portalPortrait,video')) return true
  for (let el = target; el && el !== document.body; el = el.parentElement) {
    if (el.scrollWidth > el.clientWidth + 2 && /auto|scroll/.test(getComputedStyle(el).overflowX)) return true
  }
  return false
}

export function listenForSwipes(onSwipe) {
  let start
  function cancel() { start = null }
  function down(event) {
    cancel()
    if (event.touches.length !== 1 || protectedArea(event.target) ||
        window.visualViewport?.scale > 1 || window.getSelection()?.toString()) return
    const point = event.touches[0]
    start = {x:point.clientX, y:point.clientY, time:event.timeStamp}
  }
  function move(event) {
    if (!start || event.touches.length !== 1) return cancel()
    const point = event.touches[0]
    const dx = Math.abs(point.clientX - start.x)
    const dy = Math.abs(point.clientY - start.y)
    if (dy > 10 && dy > dx) cancel()
  }
  function end(event) {
    const origin = start
    cancel()
    if (!origin || event.touches.length || protectedArea(event.target)) return
    const point = event.changedTouches[0]
    const step = swipeStep(point.clientX-origin.x, point.clientY-origin.y,
      window.innerWidth, event.timeStamp-origin.time)
    if (!step) return
    if (event.cancelable) event.preventDefault()
    onSwipe(step)
  }
  const events = {touchstart:down,touchmove:move,touchend:end,touchcancel:cancel}
  for (const [name, handler] of Object.entries(events))
    document.addEventListener(name,handler,{capture:true,passive:name!=='touchend'})
  return ()=>{
    for (const [name, handler] of Object.entries(events))
      document.removeEventListener(name,handler,true)
  }
}
