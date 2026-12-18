// Seeks the opener's timeline frame by frame (no wall clock) and encodes an MP4.
const {chromium}=require('playwright');const fs=require('fs'),os=require('os'),path=require('path');const {spawnSync}=require('child_process');
(async()=>{const [out='opener.mp4',fpsA='60']=process.argv.slice(2);const fps=+fpsA;
const dir=fs.mkdtempSync(path.join(os.tmpdir(),'op-'));const b=await chromium.launch();
const p=await b.newPage({viewport:{width:1920,height:1080}});p.on('pageerror',e=>console.log('ERR',e.message));
await p.goto('file://'+__dirname+'/index.html?clean=1');await p.waitForFunction('window.OPENER&&OPENER.ready');
const total=await p.evaluate(()=>OPENER.DURATION);const n=Math.round(total*fps),t0=Date.now();
for(let f=0;f<n;f++){await p.evaluate(t=>OPENER.seek(t),f/fps);
 await p.screenshot({path:`${dir}/f_${String(f).padStart(5,'0')}.jpg`,type:'jpeg',quality:93});
 if(f%300===0)console.log(f,'/',n,((Date.now()-t0)/1000|0)+'s');}
fs.writeFileSync('cues.json',JSON.stringify(await p.evaluate(()=>window.__cues)));await b.close();
const r=spawnSync('ffmpeg',['-v','error','-y','-framerate',String(fps),'-i',`${dir}/f_%05d.jpg`,'-c:v','libx264','-preset','slow','-crf','17','-pix_fmt','yuv420p','-movflags','+faststart',out],{stdio:'inherit'});
console.log(r.status===0?'wrote '+out:'ffmpeg failed');})();
