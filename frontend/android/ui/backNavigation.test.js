import test from 'node:test'
import assert from 'node:assert/strict'
import {createNavigation, handleBack} from './backNavigation.js'

function workspace(...pages) {
  const navigation = createNavigation()
  pages.forEach(page => navigation.visit(page))
  const root = {querySelector:()=>null, querySelectorAll:()=>[]}
  return {
    navigation, root,
    back() {
      const event = new Event('portalBack', {cancelable:true})
      let next = 'dismissed'
      handleBack(event, root, navigation, page=>{
        next = page
        navigation.visit(page)
      })
      return event.defaultPrevented ? next : 'confirm exit'
    }
  }
}

test('employee returns through screens and Stay keeps Home', ()=>{
  const app = workspace('dashboard','attendance','corrections','more','settings')
  assert.deepEqual(Array.from({length:6},()=>app.back()),
    ['more','corrections','attendance','dashboard','confirm exit','confirm exit'])
})
test('manager deep links and duplicate renders return to Home', ()=>{
  const app = workspace('workforce','workforce','employees','employees')
  assert.equal(app.back(),'workforce')
  assert.equal(app.back(),'dashboard')
  assert.equal(app.back(),'confirm exit')
})
test('explicit Home resets the trail and sign-in has a new stack', ()=>{
  const app = workspace('more','profile','dashboard')
  assert.equal(app.back(),'confirm exit')
  app.navigation.visit('settings')
  assert.equal(workspace().back(),'confirm exit')
})
test('Back closes notifications before leaving a page', ()=>{
  const app = workspace('leave')
  let open = true
  app.root.querySelector = selector=>selector==='[data-dismiss-inbox]' && open ? {click(){open=false}} : null
  assert.equal(app.back(),'dismissed')
  assert.equal(open,false)
  assert.equal(app.back(),'dashboard')
})
test('cancelable dialogs consume Back, including when a busy dialog prevents closing', ()=>{
  const app = workspace('pending-attendance')
  let closed = false
  const dialog = new EventTarget()
  dialog.close = ()=>{closed=true}
  dialog.addEventListener('cancel',e=>e.preventDefault(),{once:true})
  app.root.querySelectorAll = key=>key==='dialog[open]'&&!closed?[dialog]:[]
  assert.equal(app.back(),'dismissed')
  assert.equal(closed,false)
  assert.equal(app.back(),'dismissed')
  assert.equal(closed,true)
  assert.equal(app.back(),'dashboard')
})
