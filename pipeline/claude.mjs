// The one place that talks to the Claude API. Counts what each run costs and stops at the budget.
import Anthropic from '@anthropic-ai/sdk';

// Dollars per million tokens (input, output, cache read) and per web search. Estimates for the budget: the Console bill is the real figure.
const RATE = { 'claude-opus-5-6': [4, 20, 0.2], 'claude-sonnet-5-6': [2, 10, 0.1], 'claude-haiku-5-5': [0.1, 0.5, 0.01] };
const SEARCH = 0.01;
export class OverBudget extends Error {}
export class Unusable extends Error {}

export function makeClaude({ apiKey, model = process.env.CLAUDE_MODEL || 'claude-opus-5-6', budget = 1, client } = {}) {
  const api = client || new Anthropic(apiKey ? { apiKey } : {});
  const meter = { spent: 0, calls: 0, searches: 0, model, budget };
  const bill = u => {
    const [i, o, c] = RATE[model] || RATE['claude-opus-5-6'], s = u?.server_tool_use?.web_search_requests || 0;
    meter.calls++; meter.searches += s;
    meter.spent += ((u?.input_tokens || 0) * i + (u?.cache_creation_input_tokens || 0) * i * 1.25 + (u?.cache_read_input_tokens || 0) * c + (u?.output_tokens || 0) * o) / 1e6 + s * SEARCH;
  };

  /** Returns { value, urls }: the parsed answer, and every address its web searches returned. */
  async function ask({ prompt, schema, search = 0, pdf, effort = 'medium' }) {
    const file = pdf ? [{ type: 'document', source: { type: 'base64', media_type: 'application/pdf', data: pdf.toString('base64') } }] : [];
    const messages = [{ role: 'user', content: [...file, { type: 'text', text: prompt }] }], urls = [];
    const athens = { type: 'approximate', country: 'GR', city: 'Athens', timezone: 'Europe/Athens' };
    for (let turn = 0; turn < 6; turn++) {
      if (meter.spent >= meter.budget) throw new OverBudget(`budget of $${meter.budget} used up`);
      const r = await api.beta.messages.stream({
        model, max_tokens: 32000, messages,
        output_config: { effort, format: { type: 'json_schema', schema } },
        // If a safety check declines a harmless request, the API retries it on another model instead of failing.
        betas: ['server-side-fallback-2026-07-01'], fallbacks: 'default',
        ...(search ? { tools: [{ type: 'web_search_20260318', name: 'web_search', max_uses: search, user_location: athens }] } : {}),
      }).finalMessage();
      bill(r.usage);
      for (const b of r.content) if (b.type === 'web_search_tool_result' && Array.isArray(b.content)) for (const x of b.content) if (x.url) urls.push(x.url);
      if (r.stop_reason === 'pause_turn') { messages.push({ role: 'assistant', content: r.content }); continue; } // the API resumes where it stopped
      if (r.stop_reason !== 'end_turn') throw new Unusable(`Claude stopped early: ${r.stop_reason}`);
      const text = r.content.filter(b => b.type === 'text').at(-1)?.text;
      try { return { value: JSON.parse(text), urls }; } catch { throw new Unusable('Claude did not return valid JSON'); }
    }
    throw new Unusable('the search did not finish');
  }
  return { ask, meter };
}

/** A short code for the page, so that no request details leak to the browser. */
export function explain(e) {
  if (e instanceof OverBudget) return 'budget';
  if (e instanceof Anthropic.AuthenticationError) return 'key';
  if (e instanceof Anthropic.PermissionDeniedError) return 'permission';
  if (e instanceof Anthropic.RateLimitError) return 'rate';
  if (e instanceof Anthropic.APIConnectionError) return 'network';
  if (e instanceof Anthropic.BadRequestError && /credit/i.test(e.message)) return 'credit';
  return 'other';
}
