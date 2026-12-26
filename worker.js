// Study Bro's AI helper. Runs free on Cloudflare Workers AI, with no API key.
const SITE = 'https://zymeeeeeeee.github.io';

const MODELS = ['@cf/google/gemma-4-26b-a4b-it', '@cf/meta/llama-4-scout-17b-16e-instruct', '@cf/mistralai/mistral-small-3.1-24b-instruct'];

export default {
  async fetch(req, env) {
    const site = SITE.trim().toLowerCase().replace(/\/+$/, '');
    // A browser sends "null" (some apps send "file://") when index.html is opened as a file instead of from the site
    const origin = req.headers.get('Origin'), asFile = origin === 'null' || origin === 'file://';
    const cors = { 'Access-Control-Allow-Origin': asFile ? '*' : site, 'Access-Control-Allow-Headers': 'content-type', 'Access-Control-Allow-Methods': 'POST' };
    const no = (status, code) => Response.json({ error: { code } }, { status, headers: cors });
    if (req.method === 'GET') return new Response('Study Bro AI helper is running.');
    const anyone = { ...cors, 'Access-Control-Allow-Origin': '*' };
    if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: anyone });
    if (origin !== site && !asFile) return Response.json({ error: { code: 'wrong_site' } }, { status: 403, headers: anyone });
    // Slows down anyone trying to use up the free daily allowance
    if (env.LIMIT && !(await env.LIMIT.limit({ key: req.headers.get('CF-Connecting-IP') || 'unknown' })).success) return no(429, 'rate_limited');
    const text = await req.text();
    if (text.length > 8e6) return no(413, 'too_large');
    let messages;
    try { ({ messages } = JSON.parse(text)); } catch { return no(400, 'bad_request'); }
    if (!Array.isArray(messages) || !messages.length || messages.length > 40) return no(400, 'bad_request');
    let busy = false;
    for (const model of MODELS) {
      try {
        const extra = model.includes('gemma-4') ? { max_completion_tokens: 8000, chat_template_kwargs: { enable_thinking: false } } : { max_tokens: 8000 };
        const answer = await env.AI.run(model, { messages, stream: true, temperature: 0.2, ...extra });
        return new Response(answer, { headers: { ...cors, 'Content-Type': 'text/event-stream' } });
      } catch (e) {
        if (/3036|daily free allocation/.test(String(e))) return no(429, 'daily_limit');
        if (/3040|capacity/i.test(String(e))) busy = true;
      }
    }
    return no(busy ? 429 : 502, busy ? 'rate_limited' : 'ai_error');
  },
};
