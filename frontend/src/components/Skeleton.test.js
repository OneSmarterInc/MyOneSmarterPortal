import test from 'node:test'
import assert from 'node:assert/strict'
import React from 'react'
import {renderToStaticMarkup} from 'react-dom/server'
import {createServer} from 'vite'

test('page skeletons render without fetching portal data', async () => {
  const vite = await createServer({
    configFile:false, server:{middlewareMode:true,hmr:false}, optimizeDeps:{noDiscovery:true}
  })
  try {
    const {Skeleton} = await vite.ssrLoadModule('/src/components/Skeleton.jsx')
    const pages = [
      'home','attendance','calendar','leave','more','profile','recommendations','corrections',
      'review-corrections','settings','preferences','wfh','policies','reader','inbox','overview',
      'pending-attendance','employees','notifications','workforce','pending-leaves','schedule',
      'leaves','manage-wfh','report','celebrations','versions','email','history','scheduled',
      'upcoming','add','login','switch','password'
    ]
    for (const page of pages) {
      const html = renderToStaticMarkup(React.createElement(Skeleton,{page}))
      assert.ok(html.includes('data-page="'+page+'"'),page)
      assert.match(html,/role="status"/)
      assert.match(html,/aria-hidden="true"/)
      assert.doesNotMatch(html,/<(button|input|a|form)\b/)
      if (page==='calendar' || page==='attendance') assert.match(html,/sk-days/)
      if (page==='report') assert.match(html,/sk-chart/)
    }
  } finally {
    await vite.close()
  }
})
