import test from 'node:test'
import assert from 'node:assert/strict'
import {avatarGesture} from './avatarGesture.js'

for (const [actions,expected] of [
  ['dtw',['menu']], ['dtdtw',['switch']], ['dwtw',['choose']], ['dcw',[]], ['dtcw',[]]
]) {
  test('portrait gesture '+actions,()=>{
    const calls = [], queue = new Map()
    const gesture = avatarGesture({
      setTimeout(fn,ms){queue.set(ms,fn);return ms},
      clearTimeout(ms){queue.delete(ms)}
    })
    for (const action of actions) {
      if (action==='d') gesture.down(()=>calls.push('choose'))
      if (action==='t') gesture.tap(()=>calls.push('menu'),()=>calls.push('switch'))
      if (action==='c') gesture.cancel()
      if (action==='w') for(const [ms,fn] of queue){queue.delete(ms);fn()}
    }
    assert.deepEqual(calls,expected)
  })
}
