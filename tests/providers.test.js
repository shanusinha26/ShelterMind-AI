import test from 'node:test';
import assert from 'node:assert/strict';
import {createGeminiClient,DEFAULT_MODEL} from '../src/gemini.js';
import {createWeatherLookup} from '../src/weather.js';

const json=(body,status=200)=>new Response(JSON.stringify(body),{status,headers:{'Content-Type':'application/json'}});
const city={name:'Ahmedabad',admin1:'Gujarat',country:'India',latitude:23.02,longitude:72.57};
const when=()=>new Date('2026-12-20T12:00:00Z');

test('Gemini adapter sends stateless, bounded request with header key and retries transient failures',async()=>{
  let requests=0,retries=0;
  const gemini=createGeminiClient({apiKey:'test-key',sleep:async()=>{},fetchImpl:async(url,options)=>{
    requests++;assert.equal(url,'https://generativelanguage.googleapis.com/v1/interactions');assert.equal(options.redirect,'error');assert.equal(options.headers['x-goog-api-key'],'test-key');
    const body=JSON.parse(options.body);assert.equal(body.store,false);assert.equal(body.generation_config.max_output_tokens,1500);assert.equal(body.model,DEFAULT_MODEL);assert.equal(body.system_instruction,'test');assert.ok(!options.body.includes('test-key'));
    return requests===1?json({},429):json({steps:[{type:'model_output',content:[]}]});
  }});
  const steps=await gemini.interact({input:[],tools:[],systemInstruction:'test',deadline:AbortSignal.timeout(5000),onRetry:()=>retries++});
  assert.equal(requests,2);assert.equal(retries,1);assert.equal(steps[0].type,'model_output');
});

test('Gemini adapter does not retry authorization errors, and no key disables client',async()=>{
  assert.equal(createGeminiClient(),null);let n=0;
  const g=createGeminiClient({apiKey:'bad-key',fetchImpl:async()=>{n++;return json({error:'secret raw error'},401);}});
  await assert.rejects(()=>g.interact({input:[],tools:[],systemInstruction:'',deadline:AbortSignal.timeout(5000)}),/provider-http-401/);assert.equal(n,1);
});

test('weather lookup attaches location, model time, retrieval time, units and source',async()=>{
  let calls=0;
  const lookup=createWeatherLookup({now:when,fetchImpl:async(url,opts)=>{
    assert.equal(opts.redirect,'error');calls++;
    if(calls===1){assert.equal(url.hostname,'geocoding-api.open-meteo.com');assert.equal(url.searchParams.get('countryCode'),'IN');return json({results:[city]});}
    assert.equal(url.hostname,'api.open-meteo.com');assert.equal(url.searchParams.get('timezone'),'GMT');assert.equal(url.searchParams.get('latitude'),'23.02');return json({current:{time:'2026-12-20T11:45',temperature_2m:24,relative_humidity_2m:51,precipitation:0,wind_speed_10m:10}});
  }});
  const w=await lookup({query:'Ahmedabad',countryCode:'IN'});assert.equal(calls,2);assert.equal(w.status,'available');assert.equal(w.source,'Open-Meteo');assert.equal(w.temperatureC,24);assert.equal(w.modelTimeUtc,'2026-12-20T11:45Z');assert.equal(w.checkedAt,when().toISOString());
});

test('ambiguous weather city is not silently resolved and replaces no missing values',async()=>{
  let requests=0;
  const lookup=createWeatherLookup({fetchImpl:async()=>{requests++;return json({results:[city,{...city,admin1:'Other region',latitude:25}]});}});
  const w=await lookup({query:'Ambiguous city'});assert.equal(requests,1);assert.equal(w.status,'ambiguous');assert.equal(w.candidates.length,2);assert.equal(w.temperatureC,undefined);
  const unavailable=await createWeatherLookup({fetchImpl:async()=>{throw new Error('network failed');}})({query:'City'});assert.equal(unavailable.status,'unavailable');
});

test('explicit region disambiguates a city but an unmatched region never guesses',async()=>{
  let calls=0;
  const lookup=createWeatherLookup({now:when,fetchImpl:async(url)=>{
    calls++;
    if(url.hostname==='geocoding-api.open-meteo.com'){
      assert.equal(url.searchParams.get('name'),'Ahmedabad');
      return json({results:[city,{...city,admin1:'Uttar Pradesh',latitude:25}]});
    }
    assert.equal(url.searchParams.get('latitude'),'23.02');
    return json({current:{time:'2026-12-20T11:45',temperature_2m:24,relative_humidity_2m:51,precipitation:0,wind_speed_10m:10}});
  }});
  const resolved=await lookup({query:'Ahmedabad, Gujarat, India',countryCode:'IN'});
  assert.equal(resolved.status,'available');assert.equal(resolved.place,'Ahmedabad, Gujarat, India');assert.equal(calls,2);
  const unmatched=await lookup({query:'Ahmedabad, Rajasthan',countryCode:'IN'});
  assert.equal(unmatched.status,'unavailable');assert.equal(calls,3);assert.equal(unmatched.temperatureC,undefined);
});
