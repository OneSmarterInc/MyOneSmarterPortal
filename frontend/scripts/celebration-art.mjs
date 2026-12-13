// Run with node frontend/scripts/celebration-art.mjs. Both clients use the same paths.
import {writeFileSync, mkdirSync} from 'node:fs'
const web = new URL('../public/celebrations/', import.meta.url)
const native = new URL('../android/app/src/main/res/drawable/', import.meta.url)
mkdirSync(web,{recursive:true})
const ink='282044', gold='FFB52D', light='FFE995', red='EA3151', white='FFFCED', green='138577', blue='3255A5', pink='FF759C'
let paths=[]
const p=(fill,d)=>paths.push({fill,d})
function oval(c,x,y,r,h=r){p(c,`M${x-r} ${y}a${r} ${h} 0 1 0 ${2*r} 0a${r} ${h} 0 1 0 ${-2*r} 0`)}
function rays(n,fn){for(let i=0;i<n;i++)fn((r,delta=0)=>[Math.round(50+Math.sin(i*2*Math.PI/n+delta)*r),Math.round(50-Math.cos(i*2*Math.PI/n+delta)*r)].join(' '),i)}
function star(x,y,r){p(light,`M${x} ${y-r}l${r*.3} ${r*.7} ${r*.7} ${r*.3} -${r*.7} ${r*.3} -${r*.3} ${r*.7} -${r*.3} -${r*.7} -${r*.7} -${r*.3} ${r*.7} -${r*.3}Z`)}
function scene(color){
 paths=[]
 oval(color,50,50,45)
 star(17,30,6);star(82,21,7);star(89,59,4)
 oval(white,27,16,1.6);oval(gold,12,54,2)
}
function save(name){
 const svg=paths.map(({fill,d})=>`  <path fill="#${fill}" d="${d}"/>`).join('\n')
 const xml=paths.map(({fill,d})=>`  <path android:fillColor="#${fill}" android:pathData="${d}"/>`).join('\n')
 writeFileSync(new URL(name+'.svg',web),`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100">\n${svg}\n</svg>\n`)
 writeFileSync(new URL('art_'+name.replace('-','_')+'.xml',native),`<vector xmlns:android="http://schemas.android.com/apk/res/android" android:width="100dp" android:height="100dp" android:viewportWidth="100" android:viewportHeight="100">\n${xml}\n</vector>\n`)
}
scene('095549')
p(red,'M19 42Q33 -4 66 13L82 34L62 25L68 45Z')
oval(white,82,32,8)
oval(white,43,60,31,32)
oval('FFBF92',43,52,25,19)
p(white,'M15 40Q41 29 70 38L69 48Q43 41 16 50Z')
oval(ink,33,53,2.5);oval(ink,53,53,2.5)
oval('A6243B',43,69,6,7)
p(white,'M43 61Q31 55 20 68Q36 75 43 65Q52 75 66 67Q54 56 43 61')
oval('FA775E',43,60,6,4)
oval(red,74,61,7);oval(gold,78,83,5)
p(gold,'M62 82Q68 77 66 69Q73 53 85 67L95 76Z')
p(light,'M62 79L94 73L96 78L62 84Z')
save('christmas')

scene('352053')
oval(light,67,26,15)
p(ink,'M12 23Q22 16 30 25L33 20L38 24Q46 14 56 18Q43 23 37 36Q25 24 12 23')
p(green,'M44 47L40 30L51 28L55 48Z')
for(const x of [32,68,50])oval(x===50?'FFA522':'F47416',x,63,19,x===50?28:24)
p(ink,'M24 58L33 47L40 61Z M59 61L67 47L77 58Z M44 64L50 56L55 64Z M24 67L40 72L42 67L50 73L62 70L63 75L76 66Q52 98 24 67')
save('halloween')

scene('582050')
p(gold,'M50 7C20 47 43 54 50 54C75 46 54 26 50 7')
oval(light,50,42,7,12)
p(red,'M9 51Q49 67 91 51Q50 125 9 51')
p(gold,'M9 49Q50 63 91 49L88 56Q50 71 12 56Z')
for(const x of [30,40,50,60,70])oval(light,x,70-Math.abs(x-50)/4,3)
star(50,79,6);save('diwali')

scene('463673')
for(const [x,c,y] of [[27,red,44],[73,green,44],[50,gold,62]]){
 p(c,`M${x-21} ${y}l21 -24 21 24Z`)
 p(white,`M${x-22} ${y}h44q-22 39 -44 0`)
 p(c,`M${x-20} ${y+4}h40l-4 5h-32Z`)
 oval(c,x-10,y-25,3);oval(c,x+8,y-21,2)
}
save('holi')

scene('152957')
rays(16,(pt,i)=>p([gold,pink,'55DEDD',white][i%4],`M${pt(12)}L${pt(32,-.08)} ${pt(39)} ${pt(32,.08)}Z`))
star(50,50,15);save('new-year')

scene('233C67')
p(gold,'M20 15H25V88H20Z');oval(light,22,15,5)
for(const [i,c] of ['FF9027',white,'19975A'].entries()){
 p(c,`M25 ${20+i*15}c24 -13 38 10 61 -2v16c-23 12 -37 -11 -61 2Z`)
}
oval(blue,55,43,6);oval(white,55,43,3);save('independence')
scene(white)
rays(24,(pt)=>p(blue,`M50 50L${pt(33,-.035)} ${pt(33,.035)}Z`))
oval(blue,50,50,7)
p(blue,'M15 50A35 35 0 1 0 85 50A35 35 0 1 0 15 50M19 50A31 31 0 1 1 81 50A31 31 0 1 1 19 50')
p('FF9027','M3 47A47 47 0 0 1 97 47Q50 -28 3 47')
p(green,'M3 53A47 47 0 0 0 97 53Q50 128 3 53')
save('republic')

scene('0B6651')
for(const [r,c] of [[47,gold],[36,red],[25,light]])rays(12,pt=>p(c,`M50 50Q${pt(r,-.4)} ${pt(r)}Q${pt(r,.4)} 50 50`))
oval('AF3454',50,50,10);save('onam')
scene('752754')
p(gold,'M15 23L25 14L86 78L76 87Z M16 78L77 14L87 23L26 87Z')
for(const i of [0,12,46,58])p(red,`M${15+i} ${23+i}l10 -9 5 6 -10 9Z M${85-i} ${23+i}l-10 -9 -5 6 10 9Z`)
star(50,27,10);star(50,73,10);save('navratri')

scene('782B61')
for(const x of [32,50,68]){
 p(green,`M${x-3} 23h6v20h-6Z`)
 oval(gold,x,16,4,7)
}
p(pink,'M19 43H81V79H19Z')
p(white,'M19 40Q50 32 81 40V57Q75 66 69 54Q61 72 53 55Q45 78 37 54Q26 66 19 54Z')
p(gold,'M12 78H88V84H12Z')
for(const x of [30,50,70])oval(red,x,70,3)
save('birthday')
scene('253D7A')
p(red,'M31 54L18 91L35 84L44 98L54 61L65 96L73 84L88 89L69 49Z')
oval(light,50,40,32);oval(gold,50,40,26)
p(white,'M50 19L56 33L72 34L60 45L64 59L50 51L36 59L40 45L28 34L44 33Z')
save('anniversary')
scene('1B5363')
p(gold,'M27 28H10Q12 58 41 56V50Q22 48 19 35H27Z M73 28H90Q88 58 59 56V50Q78 48 81 35H73Z M45 53H55V74H45Z M31 72H69V80H31Z')
p(light,'M25 19H75Q74 61 50 63Q26 61 25 19')
p(gold,'M50 19H75Q74 61 50 63Z')
p(white,'M50 24L54 34H65L56 41L60 52L50 45L40 52L44 41L35 34H46Z')
p('AD5731','M26 80H74V87H26Z');save('achievement')
scene('503A87')
for(const [x,y,c] of [[25,41,pink],[75,41,green],[50,28,gold]]){
 p(white,`M${x} ${y}L51 87H49Z`)
 oval(c,x,y,17,21);oval(white,x-6,y-8,3,5)
}
p(red,'M31 73L50 80L70 73V92L50 84L31 92Z');save('general')
scene('115E77')
p('FFB340','M17 84V45Q16 8 50 8Q84 8 83 45V84Z')
p(ink,'M23 84V45Q23 14 50 14Q77 14 77 45V84Z')
p('28C6AF','M24 84L54 94V26L24 36Z')
oval(light,46,60,4);star(65,41,10)
p(green,'M75 73Q53 62 62 52Q73 55 75 73Q77 53 92 52Q90 72 75 73')
p(red,'M63 71H88L83 88H68Z');save('welcome')
scene('663474')
p(green,'M48 78L15 23L54 51L87 22L54 82Z')
for(const [x,y,c] of [[31,40,gold],[68,39,pink],[50,24,red],[50,49,white]]){
 for(let i=0;i<6;i++)oval(c,x+Math.round(10*Math.sin(i*1.047)),y+Math.round(10*Math.cos(i*1.047)),7)
 oval(c===gold?red:gold,x,y,6)
}
p(light,'M16 50L51 68L85 48L56 94H45Z')
p(red,'M30 68L50 75L70 68V84L50 79L30 84Z');save('gratitude')