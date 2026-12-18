const {chromium}=require('playwright');
(async()=>{const [out,...ts]=process.argv.slice(2);require('fs').mkdirSync(out,{recursive:true});
const b=await chromium.launch();const p=await b.newPage({viewport:{width:1920,height:1080}});
p.on('pageerror',e=>console.log('ERR',e.message));p.on('console',m=>console.log('LOG',m.text()));
await p.goto('file://'+__dirname+'/index.html?clean=1');await p.waitForFunction('window.OPENER&&OPENER.ready');
for(const t of ts){await p.evaluate(t=>OPENER.seek(+t),t);await p.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))));
await p.evaluate(t=>OPENER.seek(+t),t);await p.screenshot({path:`${out}/t${(+t).toFixed(2)}.png`});}
await b.close();})();
