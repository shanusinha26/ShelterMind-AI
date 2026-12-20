const SOURCE = 'Open-Meteo';
const DOCS = 'https://open-meteo.com/en/docs';
export const weatherDisabled = () => ({status:'not-requested', detail:'Current weather lookup was not requested.'});

// Only fixed provider endpoints are used; the agent cannot supply arbitrary URLs.
async function jsonGet(url, fetchImpl, deadline) {
  const signal = AbortSignal.any([deadline, AbortSignal.timeout(7000)]);
  const res = await fetchImpl(url, {signal, redirect:'error', headers:{Accept:'application/json'}});
  if (!res.ok) throw new Error('Weather provider unavailable');
  return res.json();
}
const placeName = p => [p.name, p.admin1, p.country].filter(Boolean).join(', ');
const validCoord = p => Number.isFinite(p.latitude) && p.latitude >= -90 && p.latitude <= 90 && Number.isFinite(p.longitude) && p.longitude >= -180 && p.longitude <= 180;
const comparable = value => String(value??'').normalize('NFD').replace(/\p{M}/gu,'').trim().toLowerCase();

export function createWeatherLookup({fetchImpl=fetch, now=()=>new Date()} = {}) {
  return async ({query, countryCode}) => {
    const checkedAt = now().toISOString();
    const base = {source:SOURCE, sourceUrl:DOCS, checkedAt, query};
    const deadline = AbortSignal.timeout(14000);
    try {
      const geocode = new URL('https://geocoding-api.open-meteo.com/v1/search');
      const [city,...regions]=query.split(',').map(s=>s.trim()).filter(Boolean);
      if(!city||city.length<2)return {...base,status:'unavailable',detail:'Enter a city, optionally followed by its region.'};
      geocode.search = new URLSearchParams({name:city,count:'10',language:'en',format:'json',...(countryCode ? {countryCode} : {})});
      const data = await jsonGet(geocode,fetchImpl,deadline);
      const places = Array.isArray(data.results) ? data.results.filter(p=>validCoord(p)&&regions.every(region=>[p.admin1,p.admin2,p.admin3,p.admin4,p.country,p.country_code].map(comparable).includes(comparable(region)))) : [];
      if (!places.length) return {...base,status:'unavailable',detail:'No matching city was found. Check the city and country code.'};
      if (places.length !== 1) return {...base,status:'ambiguous',detail:'Multiple matching places. Refine the city name or region; no weather location was assumed.',candidates:places.map(placeName)};
      const place = places[0];
      const endpoint = new URL('https://api.open-meteo.com/v1/forecast');
      endpoint.search = new URLSearchParams({latitude:String(place.latitude),longitude:String(place.longitude),current:'temperature_2m,relative_humidity_2m,precipitation,wind_speed_10m',timezone:'GMT',temperature_unit:'celsius',wind_speed_unit:'kmh',precipitation_unit:'mm',forecast_days:'1'});
      const forecast = await jsonGet(endpoint,fetchImpl,deadline);
      const current = forecast.current;
      const metrics = ['temperature_2m','relative_humidity_2m','precipitation','wind_speed_10m'];
      if (!current || typeof current.time !== 'string' || metrics.some(k=>!Number.isFinite(current[k]))) throw new Error('Incomplete weather payload');
      return {...base,checkedAt:now().toISOString(),status:'available',place:placeName(place),coordinates:{latitude:place.latitude,longitude:place.longitude},
        modelTimeUtc:current.time.endsWith('Z') ? current.time : current.time+'Z', temperatureC:current.temperature_2m,
        relativeHumidityPct:current.relative_humidity_2m,precipitationMm:current.precipitation,windKmh:current.wind_speed_10m,
        detail:'Current modeled conditions only, not long-term climate, a hazard assessment, or a construction forecast.'};
    } catch {
      return {...base,status:'unavailable',detail:'Weather service did not return usable data. No weather values were invented.'};
    }
  };
}
