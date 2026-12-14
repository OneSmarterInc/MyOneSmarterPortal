import test from 'node:test'
import assert from 'node:assert/strict'
import {createNavigation} from './backNavigation.js'
import {swipeStep,swipeTarget} from './swipeNavigation.js'

test('ignore taps, vertical scroll, diagonal movement and holds',()=>{
  for(const [dx,dy,time] of [[15,0,50],[25,140,150],[120,100,200],[130,0,910]])
    assert.equal(swipeStep(dx,dy,390,time),0)
  assert.equal(swipeStep(-100,8,390,220),1)
  assert.equal(swipeStep(100,8,390,220),-1)
})
for(const tabs of [
  ['dashboard','attendance','calendar','leave','more'],
  ['dashboard','pending-attendance','employees','notifications','more']
]) test('two-way navigation for '+tabs[1],()=>{
  const history=createNavigation()
  let page='dashboard'
  function swipe(step){
    const next=swipeTarget(page,tabs,step,history)
    if(next){page=next;history.visit(page)}
    return next
  }
  assert.equal(swipe(-1),null)
  for(const tab of tabs.slice(1)) assert.equal(swipe(1),tab)
  assert.equal(swipe(1),null)
  for(const tab of tabs.slice(0,-1).reverse())assert.equal(swipe(-1),tab)
  assert.equal(history.back(),null)
  swipe(1);swipe(1);swipe(-1)
  assert.equal(history.back(),'dashboard')
  history.visit('more'); history.visit('profile'); page='profile'
  assert.equal(swipe(1),null)
  assert.equal(swipe(-1),'more')
})
