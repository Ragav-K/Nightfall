import {chromium} from 'playwright'
import {existsSync,mkdirSync} from 'node:fs'
export const base=process.env.BASE_URL||'http://127.0.0.1:5173'
export const output='.test-output'
mkdirSync(output,{recursive:true})
export function launch(){
  const executablePath=process.env.CHROME_BIN||['C:/Program Files/Google/Chrome/Application/chrome.exe','C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe','/usr/bin/chromium'].find(p=>existsSync(p))
  return chromium.launch({headless:true,executablePath,args:['--enable-unsafe-swiftshader','--disable-background-timer-throttling','--disable-renderer-backgrounding','--disable-backgrounding-occluded-windows','--no-first-run']})
}
export const button=(page,name)=>page.getByRole('button',{name,exact:true})
export async function capture(page,name){
  await page.screenshot({path:output+'/'+name+'.jpg',quality:86,animations:'disabled',timeout:22000})
}

