export const DEFAULT_MODEL='gemini-3.5-flash-lite';
const ENDPOINT='https://generativelanguage.googleapis.com/v1/interactions';
const pause=ms=>new Promise(resolve=>setTimeout(resolve,ms));
class ProviderError extends Error { constructor(code,retryable=false){super(code);this.code=code;this.retryable=retryable;} }

export function createGeminiClient({apiKey, model=DEFAULT_MODEL, fetchImpl=fetch, sleep=pause}={}) {
  if (!apiKey || !apiKey.trim()) return null;
  if (!/^gemini-[a-z0-9][a-z0-9.-]{0,80}$/.test(model)) throw new Error('Invalid GEMINI_MODEL');
  return {model, async interact({input,tools,systemInstruction,deadline,onRetry}) {
    for(let attempt=0;attempt<2;attempt++) {
      try {
        const signal=AbortSignal.any([deadline,AbortSignal.timeout(10000)]);
        const res=await fetchImpl(ENDPOINT,{method:'POST',redirect:'error',signal,headers:{'Content-Type':'application/json','x-goog-api-key':apiKey},body:JSON.stringify({model,store:false,input,tools,system_instruction:systemInstruction,generation_config:{max_output_tokens:1500,thinking_summaries:'none',tool_choice:'validated'}})});
        if(!res.ok) throw new ProviderError(`provider-http-${res.status}`,res.status===429||res.status>=500);
        const data=await res.json();
        if(!Array.isArray(data.steps)) throw new ProviderError('invalid-provider-response');
        return data.steps;
      } catch(err) {
        const fault=err instanceof ProviderError ? err:new ProviderError('provider-network-error',true);
        if(attempt===1||!fault.retryable||deadline.aborted) throw fault;
        onRetry?.(fault.code); await sleep(250);
      }
    }
  }};
}
