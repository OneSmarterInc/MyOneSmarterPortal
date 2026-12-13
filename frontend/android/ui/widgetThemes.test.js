import test from 'node:test'
import assert from 'node:assert/strict'
import {widgetThemes,logoTheme} from './widgetThemes.js'

const today='2026-12-14'
const date='2026-12-19'
const event={kind:'company',theme:'christmas',day:date,own:false}
test('calendar alone determines Christmas and the New Year transition',()=>{
  assert.equal(logoTheme('2026-08-26'),undefined)
  assert.equal(logoTheme('2026-12-04'),undefined)
  assert.equal(logoTheme('2026-12-05'),'christmas')
  assert.equal(logoTheme('2026-12-25'),'christmas')
  assert.equal(logoTheme('2026-12-26'),'new-year')
  assert.equal(logoTheme('2027-01-01'),'new-year')
  assert.equal(logoTheme('2027-01-02'),undefined)
  assert.equal(logoTheme('2038-12-19'),'christmas')
})
test('company greetings and old festival caches cannot change the logo',()=>{
  const events=[event,{...event,theme:'halloween'},{...event,theme:'general'}]
  assert.deepEqual(widgetThemes({today,events}),{})
  assert.equal(logoTheme(date,'halloween'),'christmas')
  assert.equal(logoTheme('2026-07-01','christmas'),undefined)
})
test('private milestones replace Christmas for one day and one account',()=>{
  for(const kind of ['birthday','anniversary','achievement','gratitude']){
    const personal={...event,kind,own:true}
    const schedule=widgetThemes({today,events:[event,personal,{...event,theme:kind,own:true}]})
    assert.deepEqual(schedule,{[date]:kind})
    assert.equal(logoTheme(date,schedule[date]),kind)
    assert.equal(logoTheme('2026-12-20',schedule['2026-12-20']),'christmas')
    assert.deepEqual(widgetThemes({today,events:[{...personal,own:false}]}),{})
  }
})
test('welcome lasts seven days and birthday wins on the actual date',()=>{
  const s=widgetThemes({today,joined:today,events:[{kind:'birthday',own:true,day:date}]})
  assert.equal(Object.keys(s).length,7)
  assert.equal(logoTheme(date,s[date]),'birthday')
  assert.equal(logoTheme('2026-12-20',s['2026-12-20']),'welcome')
  assert.equal(logoTheme('2026-12-21',s['2026-12-21']),'christmas')
})
test('all annual and moving festivals use their calendar date',()=>{
  for(const [day,key] of Object.entries({'01-26':'republic','08-15':'independence','10-31':'halloween',
    '03-23':'holi','09-30':'navratri','10-29':'diwali'})){
    assert.equal(logoTheme('2027-'+day),key)
  }
})
