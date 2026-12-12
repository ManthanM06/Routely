// With the local backend, Vite and Chrome running, install playwright-core in
// a tools folder and set NODE_PATH to that folder's node_modules.
const {chromium}=require('playwright-core');
const assert=require('node:assert/strict');
const Ajv=require('node:module').createRequire(require.resolve('../Backend/package.json'))('ajv');
const validate=new Ajv().compile(require('../Backend/api/v2.schema.json').planResponse);
const u=[19.227797,73.082439],g=[19.120171,72.998203];
const d=[19.2188,73.0901],a=[19.119,72.843];
const cases=[];
for(const time of ['08:30','14:00','18:30','01:00','00:05']) {
  cases.push(['out',u,g,time],['return',g,u,time]);
}
for(const persona of ['daily_commuter','student_budget','elderly_mobility']) cases.push(['west',d,a,'08:30',persona]);
cases.push(['flood',d,a,'08:30'],['block',u,g,'08:30'],['south',[18.94,72.835],[18.9256,72.8242],'08:30'],
  ['south',[19.0173,72.8433],[18.9322,72.8272],'08:30'],['short',u,[19.2253,73.0832],'08:30']);
(async()=>{
  const browser=await chromium.launch({channel:'chrome'});
  try {
    const page=await browser.newPage({viewport:{width:1440,height:900}});
    const errors=[];
    page.setDefaultTimeout(12000);
    page.on('pageerror',e=>errors.push(e.message));
    page.on('console',e=>{if(e.type()==='error')errors.push(e.text())});
    page.on('response',r=>{if(r.status()>=400)errors.push(r.status()+' '+r.url().slice(0,100))});
    await page.goto('http://127.0.0.1:5173/explore',{waitUntil:'domcontentloaded'});
    await page.locator('input[type=number]').fill('500');
    for(const [kind,start,end,time,persona='daily_commuter'] of cases){
      for(const [i,n] of [...start,...end].entries()) await page.locator('.coord-input-row input').nth(i).fill(String(n));
      await page.locator('input[type=time]').fill(time);
      await page.getByLabel('Persona',{exact:true}).selectOption(persona);
      await page.getByLabel(/Monsoon/).setChecked(kind==='flood');
      await page.getByLabel(/Sunday Mega/).setChecked(kind==='block');
      const response=page.waitForResponse(r=>r.url().endsWith('/api/v2/plan') && r.request().method()==='POST');
      await page.locator('.route-btn').click();
      const res=await response;
      assert.equal(res.status(),200);
      const payload=await res.json();
      assert.ok(validate(payload),JSON.stringify(validate.errors));
      const {itineraries:routes,pricing,persona:actual}=payload;
      assert.equal(persona,actual);
      assert.ok(routes.length>=2);
      const choices=page.locator('.route-choice');
      await choices.first().waitFor();
      assert.equal(await choices.count(),routes.length);
      const has=(predicate)=>routes.some(i=>i.legs.some(predicate));
      if(kind==='south')assert.ok(!has(l=>l.mode.startsWith('auto')));
      if(kind==='short')assert.ok(routes[0].legs.length===1);
      if(kind==='west')assert.ok(has(l=>l.to==='DR'));
      if(kind==='flood')assert.ok(!has(l=>l.to==='DR') && has(l=>l.mode==='metro'));
      if(kind==='block')assert.ok(!has(l=>l.line==='Trans-Harbour'));
      if(time==='00:05'){
        assert.equal(res.request().postDataJSON().departureTime,86700);
      } else if(time==='01:00'){
        const auto=routes.find(r=>r.legs.length===1&&r.legs[0].mode==='auto');
        assert.equal(auto.monetaryFare,Math.round(Math.round(auto.legs[0].distanceKm*18.22)*1.25));
      } else if(['out','return'].includes(kind))assert.ok(routes.some(r=>r.monetaryFare===10&&r.transfers===1));
      assert.equal(pricing.passPerRide,10);
      assert.ok(pricing.surgeModel.fare<=pricing.base*1.5);
      await page.locator('.comparison summary').click();
      assert.match(await page.locator('.comparison').innerText(),/₹10.00/);
      await choices.last().click();
      assert.equal(await choices.last().getAttribute('aria-pressed'),'true');
      assert.equal(await page.locator('.leg-card').count(),routes.at(-1).legs.length);
      assert.equal(await page.locator(".pulsing-path").count(),routes.at(-1).legs.filter(l=>l.trip).length);
      await choices.first().click();
      assert.doesNotMatch(await page.locator('.floating-results-panel').innerText(),/undefined|NaN|No transit steps/);
      const transit=routes[0].legs.filter(l=>l.trip && l.mode!=='bus');
      assert.equal(await page.locator('.platform-badge').count(),2*transit.length);
      for(const [i,l] of transit.entries()){
        const row=await page.locator('.platform-row').nth(i).innerText();
        assert.ok(row.includes('Board '+l.boardingPlatform.label));
        assert.ok(row.includes('Alight '+l.alightingPlatform.label));
        if(l.alightingPlatform.exitSide!=='unknown')assert.ok(row.includes('Doors '+l.alightingPlatform.exitSide));
      }
      if(kind==='out' && time==='08:30'){
        const walk=routes.findIndex(r=>r.monetaryFare===10 && r.legs.some(l=>l.to==='GNSL'));
        assert.ok(walk>=0);
        await choices.nth(walk).click();
        assert.match(await page.locator('.transfer-hint').first().innerText(),/PF 5 .*PF 9 \/ 10.*Kopri/);
        assert.doesNotMatch(await page.locator('.floating-results-panel').innerText(),/undefined|NaN/);
        await choices.first().click();
      }
      if(has(l=>l.trip) && routes[0].legs.some(l=>l.trip))await page.locator('.pulsing-path').first().waitFor({state:'attached'});
      console.log(kind,time,persona,routes.length,routes[0].routeCard);
    }
    assert.deepEqual(errors,[]);
    console.log('Passed',cases.length,'journeys, no console or HTTP errors');
  }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
