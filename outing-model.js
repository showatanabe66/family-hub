import {outingConfig} from './outing-config.js';
export function normalizeSpot(p){const type={outdoor:'屋外',indoor:'屋内',mixed:'両方'}[p.type]||p.type;return {...p,type,latitude:p.latitude??p.lat??null,longitude:p.longitude??p.lng??null,drive_minutes:p.drive_minutes??p.driveMin??null,albumId:`outing:${p.id}`};}
export function openingForDate(place,date){const day=new Date(`${date}T12:00:00Z`).getUTCDay();return day===6?place.hoursSat??null:day===0?place.hoursSun??null:null;}
export function forecastVerdict(weather){if(!weather)return {title:'天気を確認して出かけよう',note:'天気予報を取得できません。距離・評価順で候補を表示しています。',wet:false};const wet=weather.code>=45||weather.precipProb>=outingConfig.rainyProbability;return {title:wet?'屋内がおすすめです':weather.code<=1?'外遊び日和です':'空模様を見ながらお出かけ',note:wet?'雨・雪などの予報です。現地の天気と屋内で過ごせる場所を確認してください。':weather.code<=1?'晴れの予報。公園・動物園など屋外スポットを中心におすすめしています。':'曇りや不安定な空模様に備えて、屋内外の過ごし方を選んでください。',wet};}
export const hasCoordinates=p=>{const lat=p.latitude??p.lat,lng=p.longitude??p.lng;return lat!=null&&lng!=null&&Number.isFinite(Number(lat))&&Number.isFinite(Number(lng))&&Math.abs(Number(lat))<=90&&Math.abs(Number(lng))<=180;};
export function scoreSpot(place,weather){
  place=normalizeSpot(place);
  const reasons=[];let score=0;
  if(weather){
    const wet=weather.code>=45||weather.precipProb>=outingConfig.rainyProbability;const cloudy=weather.code>=2&&!wet;
    score=(wet?{'屋内':40,'両方':20,'屋外':-10}:cloudy?{'屋内':15,'両方':25,'屋外':25}:{'屋内':10,'両方':25,'屋外':40})[place.type]||0;
    if(wet&&place.type==='屋外')score-=(weather.precipProb||0)/outingConfig.rainProbabilityDivisor;
    reasons.push(wet?(place.type==='屋内'?'雨でも天気を気にせず楽しめる屋内施設':place.type==='両方'?'雨の場合は屋内エリアを中心に':'雨予報のため屋外での遊びは慎重に'):cloudy?'曇り予報。屋内外の過ごし方を選んで':place.type==='屋外'?'晴れ予報で外遊びにぴったり':place.type==='両方'?'屋外も屋内も楽しめる':'天気を気にせず楽しめる屋内施設');
    if(weather.windKmh>=outingConfig.strongWindKmh&&place.type==='屋外'){score-=5;reasons.unshift('強風の予報。小さい子連れは風対策を');}
  }
  const drive=place.drive_minutes;
  if(drive!=null){score+=drive<=20?10:drive<=30?5:0;if(drive<=30)reasons.push(`東戸塚から車で約${Math.round(drive/5)*5}分と近場`);}
  if(Number.isFinite(place.rating)){score+=place.rating*2;reasons.push(`口コミ評価 ${place.rating.toFixed(1)}`);}
  if(!weather)reasons.unshift('天気未取得のため、近さを参考に表示');
  return {score,reasons:reasons.slice(0,3)};
}
export function compareRankedSpots(a,b){
 if((a.rankingMode==='distance'&&b.rankingMode==='distance')||(!a.rankingMode&&!b.rankingMode&&!a.weather&&!b.weather))return (a.drive_minutes??Infinity)-(b.drive_minutes??Infinity)||(b.rating??0)-(a.rating??0)||a.name.localeCompare(b.name,'ja');
 return (b.score??0)-(a.score??0)||(a.drive_minutes??Infinity)-(b.drive_minutes??Infinity)||a.name.localeCompare(b.name,'ja');
}
export function rankSpots(items,forecasts={}){const mode=items.some(p=>forecasts[p.id])?'weather':'distance';return items.map(normalizeSpot).map(p=>{const weather=forecasts[p.id]||null;return {...p,...scoreSpot(p,weather),weather,rankingMode:mode};}).sort(compareRankedSpots);}
export function mergeSpots(catalog,saved,marks={}){
  catalog=catalog.map(normalizeSpot);saved=saved.map(normalizeSpot);
  const key=s=>s.normalize('NFKC').replace(/\s/g,'');const used=new Set();
  const all=catalog.map(p=>{const match=saved.find(s=>key(s.name)===key(p.name));if(match){used.add(match.id);return {...p,...Object.fromEntries(Object.entries(match).filter(([,v])=>v!=null&&v!=='')),catalogId:p.id};}return {...p,...marks[p.id],catalogOnly:true};});
  return [...all,...saved.filter(p=>!used.has(p.id))];
}
