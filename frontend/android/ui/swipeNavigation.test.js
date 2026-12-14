import test from 'node:test'
import assert from 'node:assert/strict'
import {createNavigation} from './backNavigation.js'
import {swipeStep,swipeTarget} from './swipeNavigation.js'

test('short drags, vertical and diagonal gestures stay on the page',()=>{
  for(const [dx,dy] of [[15,0],[25,140],[120,100],[90,0]])
    assert.equal(swipeStep(dx,dy,390),0)
})
test('release after a hold uses distance, flicks and reversals use velocity',()=>{
  assert.equal(swipeStep(-130,8,390),1)
  assert.equal(swipeStep(130,8,390),-1)
  assert.equal(swipeStep(-45,0,390,-0.8),1)
  assert.equal(swipeStep(-155,0,390,0.8),0)
})
test('preview never consumes back history',()=>{
  const history=createNavigation()
  history.visit('attendance')
  history.visit('profile')
  assert.equal(swipeTarget('profile',['dashboard','attendance'],-1,history,false),'attendance')
  assert.equal(history.previous(),'attendance')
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
