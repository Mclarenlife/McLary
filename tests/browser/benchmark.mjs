// From the repository root: node tests/browser/benchmark.mjs <label> [source-snapshot]
// The instrumentation is confined to a separate production build, never the deployed app.
import {build, preview} from 'vite';
import {chromium} from '@playwright/test';
import {readFile, writeFile, mkdir} from 'node:fs/promises';
import path from 'node:path';
import assert from 'node:assert/strict';

const [, , label, snapshot] = process.argv;
assert.match(label ?? '', /^[\w-]+$/);
const outDir = 'artifacts/performance/' + label;
const srcRoot = path.resolve('src').replaceAll('\\', '/') + '/';
const inject = () => {
  const records = {};
  let phase;
  const bucket = () => {
    if (!phase) return;
    const frames = records[phase] ??= new Map();
    const id = document.timeline.currentTime;
    if (!frames.has(id)) frames.set(id, {time: id, cpu: 0, draws: 0, clears: 0});
    return frames.get(id);
  };
  const render = PortfolioScene.prototype.render;
  PortfolioScene.prototype.render = function (...args) {
    const row = bucket();
    const start = performance.now();
    const result = render.apply(this, args);
    if (row) row.cpu += performance.now() - start;
    return result;
  };
  const draw = WaterMotion.prototype.render;
  WaterMotion.prototype.render = function (...args) {
    const row = bucket();
    if (row) row.draws++;
    return draw.apply(this, args);
  };
  const clear = CanvasRenderingContext2D.prototype.clearRect;
  CanvasRenderingContext2D.prototype.clearRect = function (...args) {
    const row = bucket();
    if (row && this.canvas.classList.contains('sea-bubbles')) row.clears++;
    return clear.apply(this, args);
  };
  window.sample = name => { phase = name; };
  window.collect = () => Object.fromEntries(Object.entries(records).map(([name, rows]) =>
    [name, [...rows.values()]]));
  window.inspectScene = () => ({scene, galleryMotion, gsap, waterVeil, orbital});
};
await build({
  logLevel: 'error',
  build: {outDir: outDir + '/site'},
  plugins: [{
    name: 'local-performance-sample', enforce: 'pre',
    async load(id) {
      if (snapshot && id.startsWith(srcRoot) && id.endsWith('.js'))
        return readFile(path.join(snapshot, id.slice(srcRoot.length)), 'utf8');
    },
    transform(code, id) {
      if (id !== srcRoot + 'main.js') return;
      return 'import {WaterMotion} from "./water-motion.js";\n(' + inject.toString() + ')();\n' + code;
    },
  }],
});
const server = await preview({build:{outDir:outDir + '/site'},preview:{host:'127.0.0.1',port:5291,strictPort:true},logLevel:'error'});
const browser = await chromium.launch({args:process.platform==='win32'?['--use-angle=d3d11']:['--enable-unsafe-swiftshader']});
try {
  for (const [device, width, height, scale] of [['desktop',1280,720,1],['mobile',390,844,3]]) {
    const page = await browser.newPage({viewport:{width,height},deviceScaleFactor:scale,isMobile:scale>1,hasTouch:scale>1});
    const errors = [];
    page.on('pageerror',e=>errors.push(e.message));
    await page.addInitScript(()=>{localStorage.setItem('mclary-time','noon');});
    await page.goto(server.resolvedUrls.local[0]);
    await page.locator('.muted-entry:enabled').waitFor({timeout:90000});
    const startup = await page.evaluate(()=>JSON.parse(document.documentElement.dataset.startupProfile).totalMs);
    const sample = name => page.evaluate(n=>window.sample(n), name);
    const pause = ms => page.waitForTimeout(ms);
    await sample('intro'); await pause(1500); await sample(null);
    await page.locator('.muted-entry').click();
    await page.locator('.intro').waitFor({state:'detached'});
    await pause(500);await sample('home');await pause(2000);await sample(null);
    await page.locator('.play-link').click();
    await page.waitForFunction(()=>window.inspectScene().orbital.state?.progress>.02);
    await sample('flight');
    await page.waitForFunction(()=>!document.documentElement.classList.contains('orbital-active'));
    await sample('gallery');await pause(2000);await sample(null);
    if (scale>1) {
      await page.locator('.menu-toggle').tap();
      await page.locator('.menu a[href="/work/"]').tap();
    } else await page.locator('.nav a[href="/work/"]').click();
    await page.waitForFunction(()=>document.querySelector('main .work-stage[aria-busy="false"]')&&!document.documentElement.classList.contains('orbital-active'));
    await pause(600);await sample('work');await pause(2000);await sample(null);
    const rows = await page.evaluate(()=>window.collect());
    const result = {startup};
    for (const [phase, frames] of Object.entries(rows)) {
      const intervals=frames.slice(1).map((f,i)=>f.time-frames[i].time).sort((a,b)=>a-b);
      const sum=key=>frames.reduce((s,f)=>s+f[key],0);
      const round=n=>+n.toFixed(3);
      result[phase]={frames:frames.length, draws:sum('draws'),clears:sum('clears'),
        cpuMsPerFrame:round(sum('cpu')/frames.length), p95Ms:round(intervals[Math.floor(intervals.length*.95)]),
        fps:round(1000*intervals.length/(frames.at(-1).time-frames[0].time))};
    }
    console.log(device,JSON.stringify(result));
    await writeFile(outDir+'/'+device+'.json',JSON.stringify({result,rows},null,2));
    assert.deepEqual(errors,[]);
    // Freeze time only after the live benchmark and compare the same poses and lighting.
    const captures = await page.evaluate(()=>{
      const {scene:s,galleryMotion:g,gsap,waterVeil,orbital}=window.inspectScene();
      s.clock.getDelta=()=>0;
      s.pointer.set(.12,-.06);s.smoothPointer.copy(s.pointer);
      s.dragOffset=0;s.photoGallery.orbitAngle=1.1;s.photoGallery.clearPointer();
      s.underwater.visitors.time=12;
      s.waterMotion.time=12;waterVeil.stopBubbles();waterVeil.uniforms.waterTime.value=12;
      s.waterMotion.screenPass.uniforms.ripples.value.forEach(v=>v.w=0);
      const shots={};
      function pose(name) {
        s.setPage(name,true);
        for(const target of [s.view,s.contactMix,s.ocean.reveal,s.scene.background]) {
          for(const tween of gsap.getTweensOf(target))tween.progress(1);
        }
        s.render();
        shots[name]=s.renderer.domElement.toDataURL();
      }
      pose('work');
      g.pointerTarget.set(0,0);g.pointer.set(0,0);g.hoverPoint=null;
      g.current=g.target=230;g.speed=0;g.time=11;g.lastTime=performance.now()+100;g.renderFrame(true);
      shots.paper=g.canvas.toDataURL();
      pose('index');pose('contact');
      s.day.setMode('night',true);pose('index');shots.night=shots.index;
      s.day.setMode('noon',true);pose('index');
      const tl=orbital.start(()=>{},()=>{},{scene:s,entering:true,destination:'gallery'}).pause();
      for(const t of [.12,.32,.72]) {
        tl.time(t*5.2,false);s.render();shots['flight-'+t]=s.renderer.domElement.toDataURL();
      }
      orbital.cancel();pose('gallery');
      return shots;
    });
    await mkdir(outDir+'/'+device,{recursive:true});
    for(const [name,data] of Object.entries(captures))await writeFile(outDir+'/'+device+'/'+name+'.png',Buffer.from(data.split(',')[1],'base64'));
    await page.close();
  }
} finally {await browser.close();await server.close();}
