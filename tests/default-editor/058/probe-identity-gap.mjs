import fs from 'node:fs'
import { launchCase, policyFor, grant, lookup } from './lib/service.mjs'
const h=await launchCase('probe-identity-gap')
try {
 const pn='wiki/子目录/嵌套页.ad', target=h.A+'/'+pn, v='quick-lookup.knowledge/1'
 h.writePolicy(policyFor(h.A,h.B,[grant('cred-gap','alice','app-gap','lib-A',[pn])]))
 const a=await lookup(h,'cred-gap','深度导航','r-a')
 const st=fs.statSync(target), bytes=fs.readFileSync(target)
 fs.rmSync(target)
 fs.writeFileSync(target, bytes)
 fs.utimesSync(target, st.atime, st.mtime)
 const b=await lookup(h,'cred-gap','深度导航','r-b')
 console.log('original resource_id',a.json.items[0].source.resource_id)
 console.log('rebuilt resource_id ',b.json.items[0].source.resource_id)
 console.log('same?',a.json.items[0].source.resource_id===b.json.items[0].source.resource_id, 'same locator?',a.json.items[0].source.locator===b.json.items[0].source.locator)
} finally { await h.stop() }
