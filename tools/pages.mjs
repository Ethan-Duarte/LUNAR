// Assemble only reviewed static assets. Prevent accidental publication of raw
// rasters, development files, or a second copy of the compact dataset.
import {createHash} from 'node:crypto'
import {fileURLToPath} from 'node:url'
import {join, dirname} from 'node:path'
import {readFileSync,writeFileSync,statSync,lstatSync,mkdirSync,readdirSync,copyFileSync,existsSync} from 'node:fs'

const root = fileURLToPath(new URL('../', import.meta.url))
const dist = join(root, 'frontend/dist')
const data = join(root, 'pages-data')
const sha = file => createHash('sha256').update(readFileSync(file)).digest('hex')
function list(dir) {
  return readdirSync(dir, {recursive:true}).map(key=>key.replaceAll('\\','/')).filter(key=>{
    const st = lstatSync(join(dir,key))
    if (st.isSymbolicLink() || (!st.isFile() && !st.isDirectory())) throw Error('Unexpected entry '+key)
    return st.isFile()
  }).sort()
}
function copy(from,to,key){
  const file = join(to,key)
  mkdirSync(dirname(file),{recursive:true})
  copyFileSync(join(from,key),file)
}
function report(dir){
  let bytes=0,largest=0
  const files=list(dir)
  for(const name of files){
    const n=statSync(join(dir,name)).size
    bytes+=n
    largest=Math.max(largest,n)
  }
  if(bytes>=1_000_000_000)throw Error('Pages site exceeds size budget')
  console.log(JSON.stringify({files:files.length,bytes,largest}))
}
if(process.argv.includes('--preview')){
  // Keep the stable root intact. Browser paths follow the parent base.
  // Share only identical assets. Avoid two ~900 MB copies on one site.
  const site = join(root,'site')
  const preview = join(site,'preview')
  mkdirSync(preview)
  for(const key of list(dist)){
    if(key==='index.html')continue
    const target=join(site,key)
    if(existsSync(target)){
      if(sha(target)!==sha(join(dist,key)))throw Error('Stable asset differs. Use a local preview for '+key)
    }else copy(dist,site,key)
  }
  const html=readFileSync(join(dist,'index.html'),'utf8')
  if(!html.includes('<head>'))throw Error('Missing Pages document head')
  writeFileSync(join(preview,'index.html'),html.replace('<head>', '<head><base href="../">'))
  report(site)
}else{
  const hashes=JSON.parse(readFileSync(join(root,'tools/pages-files.json'),'utf8'))
  const files=list(data)
  if(JSON.stringify(Object.keys(hashes).sort())!==JSON.stringify(files))throw Error('Incomplete or unrecognized Pages data')
  for(const key of files){
    if(sha(join(data,key))!==hashes[key])throw Error('Wrong Pages file '+key)
    copy(data,dist,key)
  }
  for(const name of ['LICENSE','NOTICE','THIRD_PARTY_LICENSES.txt'])copy(root,join(dist,'credits'),name)
  copy(root,join(dist,'credits'),'development/pages57/receipt.json')
  // The legacy Atlas copy links to a Windows launcher. Publish the actual edition.
  const metadata={product:'LUNAR',run:57,edition:'GitHub Pages',native:'LDEM_64 V3.1',
    pixelsPerDegree:64,globalIndexSha256:hashes['ldem64-v1/index.bin'],receipt:'credits/development/pages57/receipt.json'}
  writeFileSync(join(dist,'lunar-build.json'),JSON.stringify(metadata,null,2)+'\n')
  report(dist)
}
