import test from 'node:test';import assert from 'node:assert/strict';
import {scoreSpot,rankSpots,mergeSpots,hasCoordinates,normalizeSpot,openingForDate,forecastVerdict} from '../outing-model.js';
import {parseDaily,createForecastClient} from '../outing-forecast.js';
const outdoor={id:'park',name:'公園',type:'屋外',drive_minutes:18,petting:true},indoor={id:'museum',name:'博物館',type:'屋内',drive_minutes:18};
test('weather changes rankings without removing visited places; reasons stay at most three',()=>{
 const sunny={code:0,precipProb:0,windKmh:10},rain={code:61,precipProb:90,windKmh:10};
 assert.equal(rankSpots([outdoor,indoor],{park:sunny,museum:sunny})[0].id,'park');assert.equal(rankSpots([outdoor,indoor],{park:rain,museum:rain})[0].id,'museum');
 assert.equal(scoreSpot(outdoor,sunny).score,50);assert.equal(scoreSpot(indoor,rain).score,50);
 const windy=scoreSpot({...outdoor,rating:4.5,visited:true},{...sunny,windKmh:35});assert.equal(windy.score,54);assert.ok(windy.reasons[0].includes('強風'));assert.ok(windy.reasons.length<=3);
 assert.equal(rankSpots([{...outdoor,visited:true},indoor],{park:sunny,museum:sunny}).length,2);
 assert.equal(rankSpots([outdoor,indoor],{park:rain,museum:sunny},sunny)[0].id,'museum');
});
test('merges catalog with existing saved venues while preserving saved identity and marks',()=>{
 const all=mergeSpots([{...outdoor,name:'Ａ公園'}],[{...outdoor,id:'uuid',name:'A 公園',favorite:true}],{park:{visited:true}});
 assert.equal(all.length,1);assert.equal(all[0].id,'uuid');assert.equal(all[0].favorite,true);
 assert.equal(mergeSpots([outdoor],[],{park:{favorite:true}})[0].favorite,true);assert.equal(hasCoordinates({latitude:null,longitude:null}),false);
});
test('weather client caches valid data and treats failed or out of range forecasts as unknown',async()=>{
 const data={daily:{time:['2026-11-21'],weather_code:[0],temperature_2m_max:[18],temperature_2m_min:[8],precipitation_probability_max:[0],precipitation_sum:[0],wind_speed_10m_max:[10]}};let calls=0;
 const client=createForecastClient(async()=>{calls++;return {ok:true,json:async()=>data};});const points=[{id:'park',latitude:35,longitude:139}];
 const one=await client(points);assert.equal(parseDaily(one.park.data,'2026-11-21').precipProb,0);assert.equal(one.park.days['2026-11-21'].precipProb,0);await client(points);assert.equal(calls,1);await client(points,{refresh:true});assert.equal(calls,2);
 assert.equal(parseDaily(data,'2026-12-01'),null);assert.deepEqual(await createForecastClient(async()=>{throw Error('offline');})(points),{});
});
test('canonical Spot fields, date-specific opening times and weather verdicts',()=>{
 const p=normalizeSpot({id:'x',name:'施設',type:'mixed',lat:35,lng:139,driveMin:25,hoursSat:'9:00〜17:00',hoursSun:'10:00〜16:00'});
 assert.equal(p.type,'両方');assert.equal(p.latitude,35);assert.equal(p.drive_minutes,25);assert.equal(p.albumId,'outing:x');assert.ok(hasCoordinates({lat:35,lng:139}));assert.ok(!hasCoordinates({lat:200,lng:139}));
 assert.equal(openingForDate(p,'2026-11-28'),'9:00〜17:00');assert.equal(openingForDate(p,'2026-11-29'),'10:00〜16:00');assert.equal(openingForDate(p,'2026-11-30'),null);
 assert.equal(forecastVerdict({code:0,precipProb:0}).title,'外遊び日和です');assert.equal(forecastVerdict({code:61,precipProb:90}).title,'屋内がおすすめです');assert.equal(forecastVerdict(null).wet,false);
});
test('missing local weather is never replaced by origin weather; complete outage falls back to distance then rating',()=>{
 const close={id:'close',name:'近い',type:'indoor',driveMin:12,rating:1};const far={id:'far',name:'遠い',type:'outdoor',driveMin:19,rating:5};
 const result=rankSpots([far,close],{}, {code:0,precipProb:0});assert.equal(result[0].id,'close');assert.equal(result[0].weather,null);assert.ok(result[0].reasons[0].includes('天気未取得'));
 const same=rankSpots([{...close,id:'low',driveMin:12,rating:1},{...close,id:'high',rating:4}],{});assert.equal(same[0].id,'high');
 const mix=rankSpots([far,close],{far:{code:61,precipProb:90}});assert.equal(mix[0].id,'close');
});
test('rain showers are not labelled as snow',()=>{
 const weather=code=>parseDaily({daily:{time:['2026-11-28'],weather_code:[code]}},'2026-11-28');
 assert.equal(weather(80).kind,'rainy');assert.equal(weather(80).label,'雨');assert.equal(weather(85).kind,'snowy');assert.equal(weather(85).label,'雪');
});
test('the editable catalog has all 31 unique canonical Spot records and keeps unknown facts null',async()=>{
 const {readFile}=await import('node:fs/promises');const spots=JSON.parse(await readFile(new URL('../data/outing-spots.json',import.meta.url),'utf8'));
 const fields=['id','name','area','address','lat','lng','category','type','petting','distKm','driveMin','highlight','hoursSat','hoursSun','priceLevel','rating','ratingCount','website'];
 assert.equal(spots.length,31);assert.equal(new Set(spots.map(p=>p.id)).size,31);assert.equal(spots.filter(p=>p.petting).length,5);
 for(const p of spots){for(const field of fields)assert.ok(Object.hasOwn(p,field),`${p.id}.${field}`);assert.ok(['indoor','outdoor','mixed'].includes(p.type));assert.ok(p.driveMin>=0&&p.driveMin<=120);assert.equal(p.lat===null,p.lng===null);assert.ok(p.rating===null||Number.isFinite(p.rating));}
});
