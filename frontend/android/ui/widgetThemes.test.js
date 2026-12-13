import test from 'node:test'
import assert from 'node:assert/strict'
import {widgetThemes,sharedThemes} from './widgetThemes.js'

const today = '2026-12-04'
const christmas = {kind:'company',theme:'christmas',day:'2026-12-25'}
test('20 days before through festival day, then clear',()=>{
  const result = widgetThemes({today, events:[christmas]})
  assert.equal(Object.keys(result).length,21)
  assert.equal(result[today],undefined)
  assert.equal(result['2026-12-05'],'christmas')
  assert.equal(result['2026-12-25'],'christmas')
  assert.equal(result['2026-12-26'],undefined)
})
test('milestones override lead time for exactly one day',()=>{
  for(const theme of ['birthday','anniversary','achievement','gratitude','general']){
    const result = widgetThemes({today,events:[christmas,{kind:'company',own:true,theme,day:'2026-12-15'}]})
    assert.equal(result['2026-12-14'],'christmas')
    assert.equal(result['2026-12-15'],theme)
    assert.equal(result['2026-12-16'],'christmas')
  }
})
test('personal event takes priority and nearest festival wins across years',()=>{
  const birthday = {kind:'birthday',own:true,day:'2026-12-25',name:'Private'}
  const result = widgetThemes({today,events:[{...christmas,theme:'new-year',day:'2027-01-01'},christmas,birthday]})
  assert.equal(result['2026-12-24'],'christmas')
  assert.equal(result['2026-12-25'],'birthday')
  assert.equal(result['2026-12-26'],'new-year')
  assert.equal(result['2027-01-02'],undefined)
  assert.ok(!JSON.stringify(result).includes('Private'))
})
test('team celebrations respect the same-day limit and empty schedules reset',()=>{
  for(const kind of ['birthday','anniversary','achievement','gratitude','welcome']){
    assert.deepEqual(widgetThemes({today,events:[{kind,own:false,day:today}]}),{})
  }
  assert.deepEqual(widgetThemes({today,events:[]}),{})
})

test('welcome lasts exactly seven IST dates, personal birthday takes one day',()=>{
  const joined='2026-12-05'
  const result=widgetThemes({today,joined,events:[{kind:'birthday',own:true,day:'2026-12-08'}]})
  assert.equal(Object.keys(result).length,7)
  assert.equal(result[joined],'welcome')
  assert.equal(result['2026-12-08'],'birthday')
  assert.equal(result['2026-12-09'],'welcome')
  assert.equal(result['2026-12-11'],'welcome')
  assert.equal(result['2026-12-12'],undefined)
})

test('sign-out exposes only the shared festival schedule',()=>{
  const data={today,joined:today,events:[christmas,{kind:'birthday',own:true,day:'2026-12-25'},
    {kind:'company',theme:'achievement',own:true,day:today}]}
  assert.equal(widgetThemes(data)[today],'achievement')
  assert.equal(sharedThemes(data)[today],undefined)
  assert.equal(sharedThemes(data)['2026-12-25'],'christmas')
})
