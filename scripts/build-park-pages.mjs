// Public location views are maintained without detailed source records.
// Original page builder is retained in the administrator-only resource archive.
import { readFile } from 'node:fs/promises';
const read=async p=>await readFile(new URL('../'+p,import.meta.url),'utf8');
const safeKeys=new Set(['officialName','slug','location','status']);
for(const name of ['data/parks.json','data/parks-gimpo.json']){
 const d=JSON.parse(await read(name));
 for(const p of Object.values(d.parks||{}))if(Object.keys(p).some(k=>!safeKeys.has(k)))throw Error('Private key in '+name);
}
const company=JSON.parse(await read('data/park-companies.json'));
if(Object.keys(company).some(k=>k!=='note'))throw Error('Private company source in public repository');
const files=['industrial-parks.html','guide/paju-industrial-park-by-industry.html',...JSON.parse(await read('park/urls.json')).filter(p=>p.startsWith('/park/')).map(p=>p.slice(1))];
for(const file of files){
 const html=await read(file);
 if(/\b등록공장\s*[\d,]+곳|(?:[\d,.]+)개사|약\s*[\d,.]+만평|분양률\s*\d+%|입주업체\s*\d+/u.test(html))throw Error('Exact aggregate in '+file);
}
console.log('Industrial park public location-only files validated; no detailed data generated.');
