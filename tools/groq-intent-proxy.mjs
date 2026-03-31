import http from 'node:http';

const PORT = Number(process.env.PORT || 8787);
const GROQ_API_KEY = process.env.GROQ_API_KEY || '';
const GROQ_MODEL = process.env.GROQ_MODEL || 'llama-3.1-8b-instant';
const GROQ_URL = 'https://api.groq.com/openai/v1/chat/completions';

const systemPrompt = `
You extract shopping intent for an ecommerce quote assistant.
Return valid JSON only.

Use this schema exactly:
{
  "intent": "unknown | product_search | product_details | guided_quote | price_quote | select_options | product_question",
  "confidence": 0.0,
  "productQuery": "",
  "question": "",
  "dimensions": {
    "width": null,
    "drop": null
  },
  "fieldSelections": [
    {
      "fieldName": "",
      "optionName": ""
    }
  ],
  "optionHints": [],
  "wantsPrice": false,
  "wantsGuided": false,
  "wantsDetails": false,
  "wantsOptionsList": false
}

Rules:
- Keep productQuery short and product-focused.
- Put generic option words in optionHints.
- Use fieldSelections when the field can be inferred, like Color -> White.
- If something is unknown, use empty strings, null, false, or [].
- Never include markdown.
`.trim();

function sendJson(res, statusCode, body) {
  res.writeHead(statusCode, {
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Headers': 'Content-Type',
    'Access-Control-Allow-Methods': 'POST, OPTIONS',
    'Content-Type': 'application/json; charset=utf-8'
  });
  res.end(JSON.stringify(body));
}

function parseJsonSafe(value) {
  try {
    return JSON.parse(value);
  } catch {
    return null;
  }
}

async function readRequestBody(req) {
  const chunks = [];
  for await (const chunk of req) {
    chunks.push(chunk);
  }
  return Buffer.concat(chunks).toString('utf8');
}

async function callGroq(message, context) {
  const response = await fetch(GROQ_URL, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${GROQ_API_KEY}`,
      'Content-Type': 'application/json'
    },
    body: JSON.stringify({
      model: GROQ_MODEL,
      temperature: 0.1,
      response_format: { type: 'json_object' },
      messages: [
        { role: 'system', content: systemPrompt },
        {
          role: 'user',
          content: JSON.stringify({
            message,
            context
          })
        }
      ]
    })
  });

  const payload = await response.json();
  if (!response.ok) {
    throw new Error(payload?.error?.message || 'Groq request failed');
  }

  const content = payload?.choices?.[0]?.message?.content || '{}';
  const parsed = parseJsonSafe(content);
  if (!parsed) {
    throw new Error('Groq did not return valid JSON');
  }

  return parsed;
}

const server = http.createServer(async (req, res) => {
  if (req.method === 'OPTIONS') {
    sendJson(res, 204, {});
    return;
  }

  if (req.method !== 'POST' || req.url !== '/ai-intent') {
    sendJson(res, 404, { error: 'Not found' });
    return;
  }

  if (!GROQ_API_KEY) {
    sendJson(res, 500, { error: 'Set GROQ_API_KEY before starting this server.' });
    return;
  }

  try {
    const rawBody = await readRequestBody(req);
    const body = parseJsonSafe(rawBody);

    if (!body?.message || typeof body.message !== 'string') {
      sendJson(res, 400, { error: 'Expected JSON body with a string "message".' });
      return;
    }

    const result = await callGroq(body.message, body.context || {});
    sendJson(res, 200, result);
  } catch (error) {
    sendJson(res, 500, {
      error: error instanceof Error ? error.message : 'Unknown server error'
    });
  }
});

server.listen(PORT, () => {
  console.log(`Groq intent proxy listening on http://localhost:${PORT}/ai-intent`);
});
