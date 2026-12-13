import {registerPlugin} from '@capacitor/core'
import API from '/src/services/api'

const device=registerPlugin('PortalDevice')
export function pulse(kind='tick'){
  device.feedback({kind}).catch(()=>{})
}
export function syncFeedback(options){
  device.feedback({dark:localStorage.getItem('portal.dark')==='yes',
    updates:options?.updates ?? true, haptics:options?.haptics ?? true}).catch(()=>{})
}

function pattern(config){
  if(!config || !['post','put','patch','delete'].includes(config.method))return
  const path=config.url || ''
  if(!/^(attendance\/|leaves\/|corrections\/|recommendations\/|notifications\/(compose|scheduled)|saved-login\/)/.test(path))return
  if(path==='saved-login/')return 'tick'
  const text=typeof config.data==='string' ? config.data : ''
  if(path.includes('reject') || /"status":"(Rejected|Absent)"/.test(text))return 'firm'
  if(path.includes('bulk-approve') || text.includes('"check_out"'))return 'double'
  return 'success'
}
API.interceptors.response.use(response=>{
  const kind=pattern(response.config)
  if(kind)pulse(kind)
  return response
},error=>{
  if(pattern(error.config) && error.code!=='ERR_CANCELED')pulse('error')
  return Promise.reject(error)
})
