// Draw the same overhanging button edges for CSS and Android RemoteViews.
// Run with node scripts/button-art.mjs from frontend. Coordinates are 40 x 44.
import {writeFileSync as write} from 'node:fs'

const gold='FFCE43', amber='FA8912', cream='FFF2D6', red='D80934', navy='142764'
const path=(color,d)=>({color,d})
const dot=(color,x,y,r)=>path(color,`M${x-r} ${y}a${r} ${r} 0 1 0 ${r*2} 0a${r} ${r} 0 1 0 -${r*2} 0`)
const star=(x,y)=>path(gold,`M${x} ${y-4}l1 3 3 1-3 1-1 3-1-3-3-1 3-1Z`)
const bow=[
  path('D98602','M10 12Q-4 16 2 4Q5 -3 14 9Q27 -6 31 5Q33 14 17 12L27 23L18 20L12 39L6 37L10 17L0 24Z'),
  path(gold,'M13 10Q3 -4 1 8Q4 5 13 10M15 10Q30 -7 30 8Q27 5 15 10M14 12L12 38L8 38Z M14 12L28 21L22 15Z'),
  dot('FFDF68',14,11,4)
]
const sash=[
  path('109053','M0 26Q0 4 23 5L40 6Q18 10 7 36Z'),
  path('FFFFFF','M0 26Q0 4 23 5L38 6Q14 10 4 33Z'),
  path('FF8315','M0 28Q-1 0 35 5Q16 6 0 28')
]
const themes={
  christmas:['005632',[
    path(red,'M1 27Q-1 8 15 1Q26 -3 32 10L7 23L5 31Z'),
    path('980E2B','M6 22Q8 10 18 6Q10 13 10 20Z'),
    ...[[9,20],[13,16],[17,13],[22,11],[27,9],[32,8],[4,29]].map(([x,y])=>dot('FFFAED',x,y,4.3))
  ],[
    path('AB0A2E','M14 6Q35 -4 40 16L35 39L21 36Q33 12 14 6'),
    path(red,'M15 6Q35 -2 40 16L35 38L21 35Q38 10 15 6'),
    path(cream,'M20 4L27 3L32 10L25 12ZM29 16L38 11L40 17L29 22ZM26 26L38 30L36 34L24 30Z'),
    path(red,'M22 34l2 1-2 6-2-1ZM26 35l2 1-2 6-2-1ZM30 36l2 1-2 6-2-1ZM34 37l2 1-2 6-2-1Z')
  ]],
  halloween:['511044',[
    path('230E2D','M0 22Q3 6 20 1L18 8L22 6L25 9Q28 3 39 4Q32 7 32 13Q26 11 21 18Q13 10 10 22Q6 15 0 22'),
    path('693257','M3 17L17 4L10 16Q8 13 3 17M13 14L19 6L19 13ZM26 10L35 6L31 11Z')
  ],[
    path('57771D','M24 19Q29 2 15 6Q7 10 0 3Q9 7 15 4Q33 0 29 18Z'),
    ...[17,30,24].map(x=>path(x===24?'FF8C00':'E85506',`M${x} 12a9 13 0 1 0 0 26a9 13 0 1 0 0 -26`)),
    path('FFEA41','M13 21L21 24L16 18ZM27 24L35 21L32 18ZM14 27L20 30L22 28L27 31L32 27Q25 41 14 27')
  ]],
  diwali:['092661',[
    path('46921D','M6 25Q13 33 6 42L4 30L0 36L1 23ZM24 6L36 1L31 6L40 8L23 10Z'),
    ...[[5,28],[7,18],[15,10],[25,6]].flatMap(([x,y],i)=>[
      ...Array.from({length:8},(_,k)=>dot(i%2?gold:amber,Math.round(x+4*Math.cos(k*.785)),Math.round(y+4*Math.sin(k*.785)),3)),
      dot(i%2?amber:'D95500',x,y,3)])
  ],[
    path(amber,'M6 10Q21 6 36 10Q24 32 6 10'),
    path('952E11','M7 10Q21 5 35 10Q21 15 7 10'),
    path(gold,'M21 0Q11 10 21 11Q29 10 21 0'),dot(cream,21,8,2),
    ...[15,21,27].map(x=>dot(cream,x,14,1))
  ]],
  holi:['006D70',...['FF2081','FFD126'].map((c,i)=>[
    path(c,i?'M10 37L40 18Q41 42 10 37':'M0 29Q-1 2 36 6L12 16Z'),
    ...Array.from({length:45},(_,n)=>{
      const x=n*13%37,y=Math.round(25-x*.55+6*Math.sin(n*5))
      return dot(c,i?40-x:x,i?44-y:y,n%3+0.5)
    })])],
  'new-year':['10295C',[
    path('D18103','M0 26Q1 9 17 13Q28 18 33 2Q26 22 16 18Q6 13 0 26'),
    path(gold,'M1 29Q10 -8 18 3Q25 12 39 6Q29 15 17 7Q11 3 8 24Z'),star(23,27)
  ],[star(21,15),star(31,23),path(gold,'M1 37Q7 29 17 36Q29 44 39 26Q36 46 17 39Q9 34 1 37')]],
  independence:[navy,sash,[]],
  republic:['123B9A',sash,[
    path(amber,'M0 38L34 22L28 38Z'),path('FFFFFF','M3 38L34 26L28 38Z'),path('068044','M12 38L36 30L28 38Z'),
    dot('FFFFFF',25,22,14),dot(navy,25,22,12),dot('FFFFFF',25,22,11),dot(navy,25,22,2),
    ...Array.from({length:24},(_,i)=>path(navy,`M25 22l${(11*Math.cos(i*Math.PI/12)).toFixed(2)} ${(11*Math.sin(i*Math.PI/12)).toFixed(2)} .8 .8Z`))
  ]],
  navratri:['A30B56',[
    path(gold,'M0 30Q1 1 37 4Z'),path('DC0B52','M0 25Q1 1 31 4Z'),
    path('028A96','M2 19L19 4L25 5L6 20Z'),
    ...[4,11,18,25].flatMap((x,i)=>[dot(cream,x,20-i*4,1.8),dot(gold,x,30-i*5,2),
      path('FF7435',`M${x} ${31-i*5}l-3 8h6Z`)])
  ],[]],
  birthday:['B4195B',[
    path('FFEDD0','M2 20L10 2L30 11Z'),path('FF397D','M1 20L29 9L31 13L1 24Z'),
    dot('FF207D',10,4,4),dot('00BDAF',11,13,2),dot(amber,18,10,2)
  ],[
    path(cream,'M0 6H27Q40 9 39 21Q36 21 34 14Q32 10 29 15Q25 19 22 12Q17 9 14 13Q10 16 7 11L0 9Z'),
    ...['2786ED','F52371','FAB113'].flatMap((c,i)=>[path(c,`M${6+10*i} 5h4v8h-4Z`),dot(amber,8+10*i,2,2)])
  ]],
  achievement:['87480B',[
    path(gold,'M2 7L12 11L15 1L22 8L29 2L27 15L7 20Z'),dot(red,16,12,2.5),
    path(gold,'M32 39Q4 40 5 22Q12 24 11 31L12 23Q19 26 17 34L21 29Z')
  ],[path(gold,'M5 39Q36 39 37 12Q29 15 31 25L24 18Q21 27 25 31L15 26L16 34Z')]],
  anniversary:['1B388A',[],[
    path('D00B38','M1 6Q15 2 30 6L27 27L17 29Q17 10 1 6'),
    path(gold,'M7 5L12 5L24 25L20 26Z'),dot(amber,23,29,12),dot(gold,23,29,10),
    path('B36500','M23 21L25 26L31 27L27 31L28 36L23 33L18 36L19 31L15 27L21 26Z')
  ]],
  welcome:['007579',bow,[]],
  gratitude:['880C30',[
    path('376A32','M0 9L14 15L38 2L22 22L4 42L10 24Z'),
    ...[[7,17],[15,8],[25,13]].flatMap(([x,y])=>[dot('B50632',x,y,7),dot('F62C47',x,y,5),dot('AA042C',x+1,y+1,3)]),
    path(cream,'M12 25Q-1 14 0 31L10 28L5 38L11 36L14 41L15 28Q29 33 24 21Z')
  ],[]],
  general:['035A72',[
    path('19B8F0','M0 20Q1 1 15 8Q24 13 33 4Q28 19 13 13Q4 9 0 20'),
    path('FF48AD','M0 27Q8 28 11 10Q14 -5 25 6Q16 3 15 14Q10 32 0 27'),star(24,30)
  ],[path(gold,'M1 40Q8 24 21 32Q33 39 39 22Q38 44 21 37Q8 29 1 40'),star(26,14),star(10,23)]]
}

const drawable='android/app/src/main/res/drawable/'
const ns='xmlns:android="http://schemas.android.com/apk/res/android"'
let css='/* Generated by scripts/button-art.mjs */\n'
for (const [key,[color,left,right]] of Object.entries(themes)) {
  const id=key.replace('-','_')
  write(drawable+'punch_'+id+'.xml',`<layer-list ${ns}><item android:top="6dp" android:bottom="6dp">
  <shape><solid android:color="#${color}"/><corners android:radius="16dp"/></shape>
</item></layer-list>
`)
  css+=`.punch[data-occasion="${key}"] {\n  --punch-bg: #${color};\n`
  for(const [side,paths] of Object.entries({left,right})){
    const file='trim_'+id+'_'+side
    if (!paths.length) continue
    write(drawable+file+'.xml',`<vector ${ns} android:width="40dp" android:height="44dp" android:viewportWidth="40" android:viewportHeight="44">
${paths.map(p=>'  <path android:fillColor="#'+p.color+'" android:pathData="'+p.d+'"/>').join('\n')}
</vector>
`)
    write('public/celebrations/'+file+'.svg',`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 40 44">
${paths.map(p=>'  <path fill="#'+p.color+'" d="'+p.d+'"/>').join('\n')}
</svg>
`)
    css+=`  --punch-${side}: url('/celebrations/${file}.svg');\n`
  }
  css+='}\n'
}
write('src/components/punchPalette.css',css)
