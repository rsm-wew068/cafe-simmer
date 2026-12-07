import http from 'node:http';

const PORT = Number(process.env.PORT || 3001);
const GEMINI_API_KEY = process.env.GEMINI_API_KEY || '';
const GEMINI_MODEL = process.env.GEMINI_MODEL || 'gemini-4-hydrogen';

function sendJson(res, status, data) {
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type',
  });
  res.end(JSON.stringify(data));
}

async function readBody(req) {
  if (req.body !== undefined && req.body !== null) {
    if (typeof req.body === 'string') {
      return req.body ? JSON.parse(req.body) : {};
    }
    return req.body;
  }
  const chunks = [];
  for await (const chunk of req) chunks.push(chunk);
  const raw = Buffer.concat(chunks).toString('utf8');
  return raw ? JSON.parse(raw) : {};
}

function parseJsonObject(text) {
  const cleaned = String(text || '')
    .replace(/```json\s*/gi, '')
    .replace(/```\s*/g, '')
    .trim();
  const match = cleaned.match(/\{[\s\S]*\}/);
  if (!match) return null;
  try {
    return JSON.parse(match[0]);
  } catch {
    return null;
  }
}

async function fetchWithTimeout(url, init = {}, ms = 5500) {
  const controller = new AbortController();
  const id = setTimeout(() => controller.abort(), ms);
  try {
    return await fetch(url, { ...init, signal: controller.signal });
  } finally {
    clearTimeout(id);
  }
}

const ZH_FOOD_DICT = [
  ['提拉米苏', 'tiramisu'],
  ['巴斯克', 'basque cheesecake'],
  ['芝士蛋糕', 'cheesecake'],
  ['柠檬酸奶蛋糕', 'lemon yogurt cake'],
  ['柠檬蛋糕', 'lemon cake'],
  ['蛋糕', 'cake'],
  ['布丁', 'pudding'],
  ['奶冻', 'panna cotta'],
  ['慕斯', 'mousse cake'],
  ['抹茶拿铁', 'matcha latte'],
  ['抹茶', 'matcha'],
  ['珍珠奶茶', 'bubble tea'],
  ['奶茶', 'milk tea'],
  ['拿铁', 'iced latte'],
  ['奶昔', 'smoothie'],
  ['草莓', 'strawberry'],
  ['芒果', 'mango'],
  ['椰香', 'coconut'],
  ['柠檬', 'lemon'],
  ['酸奶', 'yogurt'],
  ['三文鱼', 'pan seared salmon'],
  ['波奇饭', 'poke bowl'],
  ['泰式炒河粉', 'pad thai'],
  ['意面', 'pasta'],
  ['拉面', 'ramen'],
  ['乌冬', 'udon'],
  ['吐司', 'avocado toast'],
  ['沙拉', 'salad'],
  ['饺子', 'dumplings'],
];

function buildImageCandidates(query) {
  const q = String(query || '').trim();
  if (!q) return [];
  const out = [];
  if (/[\u4e00-\u9fff]/.test(q)) {
    const en = [];
    for (const [zh, word] of ZH_FOOD_DICT) {
      if (q.includes(zh) && !en.includes(word)) en.push(word);
      if (en.length >= 3) break;
    }
    if (en.length) {
      out.push(en.slice(0, 2).join(' '));
      out.push(en[0]);
    }
    out.push(q);
  } else {
    const cleaned = q
      .replace(/\b(copycat|starbucks|easy|quick|15-min|low-cal|healthy|beginner|simple|homemade|recipe)\b/gi, '')
      .replace(/\s+/g, ' ')
      .trim();
    if (cleaned) out.push(cleaned);
    if (cleaned !== q) out.push(q);
    const words = (cleaned || q).split(/\s+/).filter(Boolean);
    if (words.length > 3) {
      out.push(words.slice(-2).join(' '));
      out.push(words.slice(0, 2).join(' '));
    }
  }
  return Array.from(new Set(out.filter(Boolean)));
}

/**
 * Resolves a real, high-res food photograph (never an emoji placeholder!)
 * using Chinese->English mapping + Wikipedia EN/ZH -> Wikimedia Commons -> TheMealDB.
 */
async function resolveRealFoodImageUrl(query) {
  const candidates = buildImageCandidates(query);
  for (const cand of candidates) {
    const isCjk = /[\u4e00-\u9fff]/.test(cand);
    // 1. Wikipedia EN/ZH PageImages
    try {
      const lang = isCjk ? 'zh' : 'en';
      const res = await fetchWithTimeout(
        `https://${lang}.wikipedia.org/w/api.php?action=query&generator=search&gsrsearch=${encodeURIComponent(
          cand
        )}&gsrlimit=3&prop=pageimages&piprop=thumbnail&pithumbsize=700&format=json`,
        {},
        4500
      );
      if (res.ok) {
        const data = await res.json();
        const pages = Object.values(data?.query?.pages || {}).sort(
          (a, b) => (a.index ?? 99) - (b.index ?? 99)
        );
        for (const p of pages) {
          const src = p?.thumbnail?.source;
          if (src && !/\.svg(\?|$)/i.test(src) && !/flag|map|logo|icon|diagram/i.test(src)) {
            return src;
          }
        }
      }
    } catch {
      // continue
    }

    if (!isCjk) {
      // 2. Wikimedia Commons File Search
      try {
        const res = await fetchWithTimeout(
          `https://commons.wikimedia.org/w/api.php?action=query&generator=search&gsrnamespace=6&gsrsearch=${encodeURIComponent(
            `${cand} food`
          )}&gsrlimit=4&prop=imageinfo&iiprop=url&iiurlwidth=700&format=json`,
          {},
          4500
        );
        if (res.ok) {
          const data = await res.json();
          for (const p of Object.values(data?.query?.pages || {})) {
            const info = p?.imageinfo?.[0];
            const url = info?.thumburl || info?.url;
            if (url && /\.(jpe?g|png|webp)(\?|$)/i.test(url) && !/logo|icon|map|flag/i.test(url)) {
              return url;
            }
          }
        }
      } catch {
        // continue
      }

      // 3. TheMealDB photo
      try {
        const res = await fetchWithTimeout(
          `https://www.themealdb.com/api/json/v1/1/search.php?s=${encodeURIComponent(cand)}`,
          {},
          4000
        );
        if (res.ok) {
          const data = await res.json();
          if (data?.meals?.[0]?.strMealThumb) return data.meals[0].strMealThumb;
        }
      } catch {
        // ignore
      }
    }
  }

  return undefined;
}

/**
 * Live web search combining DuckDuckGo HTML + Wikipedia for real culinary RAG context.
 */
async function searchLiveWeb(query) {
  const q = String(query || '').trim();
  if (!q) return [];
  const hits = [];
  const seen = new Set();

  const addHit = (hit) => {
    if (!hit.url || seen.has(hit.url)) return;
    seen.add(hit.url);
    hits.push(hit);
  };

  await Promise.all([
    (async () => {
      try {
        const res = await fetchWithTimeout(
          `https://html.duckduckgo.com/html/?q=${encodeURIComponent(`${q} recipe`)}`,
          {
            headers: {
              'User-Agent':
                'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/125.0.0.0 Safari/537.36',
            },
          },
          5000
        );
        if (!res.ok) return;
        const html = await res.text();
        const anchors = [
          ...html.matchAll(
            /<a[^>]*class="result__a"[^>]*href="([^"]+)"[^>]*>([\s\S]*?)<\/a>/gi
          ),
        ];
        const snippets = [
          ...html.matchAll(/<a[^>]*class="result__snippet"[^>]*>([\s\S]*?)<\/a>/gi),
        ];
        for (let i = 0; i < Math.min(anchors.length, 4); i++) {
          let href = anchors[i][1];
          const uddg = href.match(/uddg=([^&]+)/);
          if (uddg) {
            try {
              href = decodeURIComponent(uddg[1]);
            } catch {
              // ignore
            }
          }
          if (!href.startsWith('http')) continue;
          const title = anchors[i][2].replace(/<[^>]+>/g, '').replace(/\s+/g, ' ').trim();
          const snippet = (snippets[i]?.[1] || '')
            .replace(/<[^>]+>/g, '')
            .replace(/\s+/g, ' ')
            .trim();
          let domain = 'web';
          try {
            domain = new URL(href).hostname.replace(/^www\./, '');
          } catch {
            // ignore
          }
          addHit({ title, url: href, snippet, domain });
        }
      } catch {
        // ignore
      }
    })(),
    (async () => {
      try {
        const res = await fetchWithTimeout(
          `https://en.wikipedia.org/w/api.php?action=query&list=search&format=json&srlimit=2&srsearch=${encodeURIComponent(q)}`,
          {},
          4000
        );
        if (!res.ok) return;
        const data = await res.json();
        for (const item of data?.query?.search || []) {
          addHit({
            title: item.title,
            url: `https://en.wikipedia.org/wiki/${encodeURIComponent(item.title.replace(/\s+/g, '_'))}`,
            snippet: String(item.snippet || '').replace(/<[^>]+>/g, '').trim(),
            domain: 'wikipedia.org',
          });
        }
      } catch {
        // ignore
      }
    })(),
  ]);

  return hits.slice(0, 5);
}

function toGeminiContents(messages) {
  const mapped = [];
  for (const m of messages || []) {
    const text = String(m?.content || '').trim();
    if (!text) continue;
    const role = m.role === 'assistant' || m.role === 'model' ? 'model' : 'user';
    if (mapped.length === 0 && role === 'model') continue;
    const prev = mapped[mapped.length - 1];
    if (prev && prev.role === role) {
      prev.parts[0].text += `\n\n${text}`;
    } else {
      mapped.push({ role, parts: [{ text }] });
    }
  }
  return mapped.length > 0 ? mapped : [{ role: 'user', parts: [{ text: 'Hello' }] }];
}

function extractGeminiText(data) {
  const parts = data?.candidates?.[0]?.content?.parts;
  if (!Array.isArray(parts)) return '';
  return parts
    .filter((p) => !p?.thought && typeof p?.text === 'string')
    .map((p) => p.text)
    .join('')
    .trim();
}

async function callGemini(
  systemInstruction,
  messages,
  overrideApiKey,
  overrideModel,
  maxTokens = 4096,
  temperature = 0.45
) {
  const apiKey = String(overrideApiKey || GEMINI_API_KEY || '').trim();
  if (!apiKey) {
    throw new Error(
      'Missing Gemini API key (GEMINI_API_KEY). Paste your AIza... key in the app or set GEMINI_API_KEY on the server.'
    );
  }
  const model = String(overrideModel || GEMINI_MODEL || 'gemini-4-hydrogen').trim();
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 45000);
  try {
    const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(
      model
    )}:generateContent`;
    const res = await fetch(url, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-goog-api-key': apiKey,
      },
      signal: controller.signal,
      body: JSON.stringify({
        systemInstruction: { parts: [{ text: String(systemInstruction || '') }] },
        contents: toGeminiContents(messages),
        generationConfig: {
          responseMimeType: 'application/json',
          temperature,
          maxOutputTokens: Math.max(Number(maxTokens) || 2048, 2048),
          thinkingConfig: { thinkingLevel: 'low' },
        },
      }),
    });

    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      throw new Error(
        data?.error?.message || data?.error || `Gemini API error (${res.status})`
      );
    }
    return extractGeminiText(data);
  } finally {
    clearTimeout(timeout);
  }
}

async function normalizeRecipeWithPhoto(raw, prefix, topHit, baseRecipe) {
  const ingredients = (raw?.ingredients || baseRecipe?.ingredients || []).map((i) => ({
    name: String(i.name || '').trim(),
    amount: String(i.amount || '').trim(),
    category: i.category || 'Other',
  }));
  const steps = Array.isArray(raw?.steps)
    ? raw.steps.map((s) =>
        typeof s === 'string'
          ? { instruction: s }
          : {
              instruction: String(s.instruction || '').trim(),
              timerSeconds: Number(s.timerSeconds) || undefined,
              timerLabel: s.timerLabel || undefined,
              beginnerTip: s.beginnerTip || undefined,
            }
      )
    : baseRecipe?.steps || [];

  const title = String(raw?.title || baseRecipe?.title || 'AI Recipe').trim();
  const imgQuery = String(raw?.imageSearchQuery || title).trim();
  let imageUrl = raw?.imageUrl || baseRecipe?.imageUrl;
  if (!imageUrl) {
    imageUrl = await resolveRealFoodImageUrl(imgQuery);
  }

  return {
    id: baseRecipe?.id || `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    title,
    subtitle: raw?.subtitle || baseRecipe?.subtitle,
    cuisine: raw?.cuisine || baseRecipe?.cuisine || 'International',
    mealType: raw?.mealType || baseRecipe?.mealType || 'Dinner',
    difficulty: raw?.difficulty || baseRecipe?.difficulty || 'Beginner',
    prepMinutes: Number(raw?.prepMinutes ?? baseRecipe?.prepMinutes ?? 10),
    cookMinutes: Number(raw?.cookMinutes ?? baseRecipe?.cookMinutes ?? 15),
    servings: Number(raw?.servings ?? baseRecipe?.servings ?? 2),
    imageUrl,
    emoji: raw?.emoji || baseRecipe?.emoji || '🍽️',
    dietaryTags: Array.isArray(raw?.dietaryTags)
      ? raw.dietaryTags
      : baseRecipe?.dietaryTags || [],
    ingredients,
    steps,
    source: baseRecipe ? baseRecipe.source : 'ai-web',
    sourceName: raw?.sourceName || topHit?.domain || baseRecipe?.sourceName || 'Web Search',
    sourceUrl: raw?.sourceUrl || topHit?.url || baseRecipe?.sourceUrl,
    editedByUser: Boolean(baseRecipe),
    createdAt: baseRecipe?.createdAt || Date.now(),
  };
}

function formatWeightedSignals(events = [], likedRecipes = []) {
  const lines = [];
  if (likedRecipes.length > 0) {
    lines.push('STRONGEST SIGNALS (User made & ❤️ Liked):');
    for (const r of likedRecipes.slice(0, 6)) {
      lines.push(
        `  + [LIKED] ${r.title} (${r.cuisine || ''}, ${r.mealType || ''}, key ingredients: ${(r.ingredients || []).slice(0, 6).join(', ')})`
      );
    }
  }
  const byKind = {
    recipe_save: 'Saved (Want to make)',
    recipe_edit: 'Recipe customization / swap',
    chat_ask: 'User searched/asked about',
    recipe_dismiss: 'User dismissed (AVOID similar)',
  };
  for (const kind of ['recipe_save', 'recipe_edit', 'chat_ask', 'recipe_dismiss']) {
    const matching = events.filter((e) => e.kind === kind).slice(0, 6);
    if (matching.length > 0) {
      lines.push(`${byKind[kind]}:`);
      for (const ev of matching) {
        lines.push(`  - ${ev.summary}${ev.cuisine ? ` (${ev.cuisine})` : ''}`);
      }
    }
  }
  return lines.length > 0 ? lines.join('\n') : '(No interaction history yet)';
}

export async function handleApiRequest(req, res) {
  if (req.method === 'OPTIONS') return sendJson(res, 204, {});
  const host = req.headers?.host || `localhost:${PORT}`;
  const parsedUrl = new URL(req.url || '/', `http://${host}`);

  try {
    if (req.method === 'GET' && parsedUrl.pathname === '/api/health') {
      return sendJson(res, 200, {
        ok: true,
        service: 'simmer-agentic-rag-backend',
        activeProvider: 'gemini',
        model: GEMINI_MODEL,
        hasServerKey: Boolean(GEMINI_API_KEY),
        timestamp: Date.now(),
      });
    }

    // 1. Live Recipe Chat + Real Photo + Web RAG
    if (req.method === 'POST' && parsedUrl.pathname === '/api/chat') {
      const body = await readBody(req);
      const query = String(body.query || '').trim();
      const prefs = body.preferences || {};
      const learned = body.learnedTaste || {};
      const history = Array.isArray(body.history) ? body.history : [];
      const favoriteRecipes = Array.isArray(body.favoriteRecipes)
        ? body.favoriteRecipes
        : Array.isArray(body.likedRecipes)
        ? body.likedRecipes
        : [];
      const isZh = prefs.language === 'zh';
      if (!query) return sendJson(res, 400, { error: 'Missing query' });

      const webHits = await searchLiveWeb(query);
      const webContext =
        webHits.length > 0
          ? `\nLive web search results:\n${webHits.map((h) => `- ${h.title} (${h.domain}): ${h.snippet}`).join('\n')}`
          : '';

      const lastRecipe = [...history].reverse().find((m) => m.recipe)?.recipe;
      const favoriteRecipesSummary =
        favoriteRecipes.length > 0
          ? JSON.stringify(
              favoriteRecipes.slice(0, 10).map((r) => ({
                id: r.id,
                title: r.title,
                cuisine: r.cuisine,
                servings: r.servings,
                ingredients: (r.ingredients || []).map((i) => `${i.amount || ''} ${i.name || ''}`.trim()),
              }))
            )
          : 'None yet';

      const langRule = isZh
        ? 'CRITICAL: Output 100% Simplified Chinese (简体中文) in replyText, title, subtitle, cuisine, ingredients, steps, suggestions — EXCEPT "imageSearchQuery" which MUST be a short 2-4 word English food photo search term (e.g. "pad thai", "tiramisu cake", "bubble milk tea").'
        : 'CRITICAL: Output 100% English in EVERY field (NEVER mix Chinese characters). Include a short 2-4 word English "imageSearchQuery" (e.g. "pad thai", "tiramisu cake", "bubble milk tea").';

      const systemInstruction = `You are Simmer, a personal cooking agent with persistent Taste Memory for a beginner cook.
${langRule}
FLEXIBLE RECIPE & LIKED/SAVED FAVORITES RULE:
- Below are the ONLY recipes the user has already Liked or Saved to their Cookbook (their kept recipes): ${favoriteRecipesSummary}
- ONLY when the user asks for a dish that matches one of their Liked or Saved recipes AND they are NOT asking for a tweak, change, or different style: set "matchedFavoriteRecipeId" to that exact recipe's "id" (and set "recipe": null) so the app shows their exact kept recipe without duplicating or altering it.
- For ANY dish the user has NOT Liked or Saved yet, DO NOT lock onto a previous suggestion. Be flexible and natural: if they ask for that food again, say they didn't like it, or want something else, offer a genuinely different style/recipe (e.g., Basque cheesecake vs. no-bake yogurt cheesecake vs. classic NY cheesecake).
- If the user is asking to tweak/edit the current recipe in chat (e.g., less sugar, oat milk, half batch), keep unchanged parts of that recipe and apply their tweak cleanly.
${webContext}

User's Agent Taste Memory:
${prefs.tasteNotes?.trim() ? prefs.tasteNotes : '(Empty)'}
Recent user signals:
${formatWeightedSignals(learned.events || [], favoriteRecipes)}
Avoid ingredients: ${(prefs.avoidIngredients || []).join(', ') || 'None'}.
${lastRecipe ? `\nMost recent recipe discussed in chat:\n${JSON.stringify({ title: lastRecipe.title, servings: lastRecipe.servings, ingredients: lastRecipe.ingredients, steps: lastRecipe.steps.map((s) => s.instruction) })}` : ''}

Return STRICT valid JSON only (no markdown fences, no ** asterisks in replyText):
{
  "replyText": "Helpful concise response",
  "matchedFavoriteRecipeId": null or "exact id from user's Liked/Saved recipes list ONLY if returning that exact kept recipe",
  "recipe": null or {
    "title": "Recipe Name",
    "imageSearchQuery": "2-4 word English dish photo query",
    "subtitle": "Short 1-line summary",
    "cuisine": "Thai | Italian | Café | etc.",
    "mealType": "Breakfast | Lunch | Dinner | Snack | Dessert | Drink",
    "difficulty": "Beginner",
    "prepMinutes": 5,
    "cookMinutes": 10,
    "servings": 1,
    "emoji": "🍵",
    "dietaryTags": [],
    "ingredients": [{"name": "Ingredient", "amount": "exact amount"}],
    "steps": [{"instruction": "Clear beginner step", "timerSeconds": 60, "timerLabel": "Whisk", "beginnerTip": "Optional tip"}]
  },
  "suggestions": ["Short follow-up 1", "Short follow-up 2"]
}`;

      const messages = [
        ...history.slice(-10).map((m) => {
          const rec = m.recipe;
          const recSummary = rec
            ? `\n[Recipe shared: ${rec.title} — Ingredients: ${(rec.ingredients || [])
                .map((i) => `${i.amount || ''} ${i.name || ''}`.trim())
                .join(', ')}]`
            : '';
          return {
            role: m.role === 'user' ? 'user' : 'assistant',
            content: `${String(m.text || '')}${recSummary}`,
          };
        }),
        { role: 'user', content: query },
      ];

      const text = await callGemini(
        systemInstruction,
        messages,
        prefs.geminiApiKey,
        prefs.geminiModel,
        4096,
        0.45
      );
      const parsed = parseJsonObject(text);
      if (!parsed) {
        return sendJson(res, 200, {
          replyText: text.replace(/\*\*/g, '').trim(),
          recipes: [],
          webHits,
          suggestions: [],
        });
      }

      const matchedFavIdRaw =
        typeof parsed.matchedFavoriteRecipeId === 'string'
          ? parsed.matchedFavoriteRecipeId
          : typeof parsed.matchedLikedRecipeId === 'string'
          ? parsed.matchedLikedRecipeId
          : '';
      const matchedFavorite = matchedFavIdRaw.trim()
        ? favoriteRecipes.find((r) => r && r.id === matchedFavIdRaw.trim())
        : undefined;

      const isEditingLast = Boolean(
        !matchedFavorite &&
          parsed.recipe &&
          lastRecipe &&
          /(replace|swap|instead|honey|oat|milk|less|more|iced|double|half|remove|add|换|代替|少糖|冰|不要)/i.test(
            query
          )
      );
      const recipes = matchedFavorite
        ? [matchedFavorite]
        : parsed.recipe
        ? [
            await normalizeRecipeWithPhoto(
              parsed.recipe,
              'ai-web',
              webHits[0],
              isEditingLast ? lastRecipe : undefined
            ),
          ]
        : [];

      return sendJson(res, 200, {
        replyText: String(parsed.replyText || '').replace(/\*\*/g, '').trim(),
        recipes,
        webHits: matchedFavorite ? [] : webHits,
        suggestions: Array.isArray(parsed.suggestions) ? parsed.suggestions.slice(0, 3) : [],
      });
    }

    // 2. Automatic Memory Consolidator Agent (turns interaction events into crisp Agent Taste Memory!)
    if (req.method === 'POST' && parsedUrl.pathname === '/api/consolidate-memory') {
      const body = await readBody(req);
      const { events = [], likedRecipes = [], currentMemory = '', preferences = {} } = body;
      const isZh = preferences.language === 'zh';

      const systemInstruction = `You are a Memory Consolidation Agent for a cooking app.
Analyze the user's real interaction log (what they asked for like "pad thai" or "milk tea", what they saved, liked, edited, or dismissed) plus their existing Taste Memory.
Synthesize 3 to 6 concise, accurate bullet points capturing their real tastes, cuisines they're exploring, drink/dessert preferences, and substitutions.
- If they asked "pad thai", explicitly note interest in Thai cuisine / stir-fried noodles.
- If they asked "milk tea", explicitly note interest in milk tea & café drinks.
- Preserve any manual user preferences from existing memory unless contradicted.
Write 100% in ${isZh ? 'Simplified Chinese (简体中文)' : 'English'}.
Return ONLY valid JSON: {"memoryLines": ["bullet 1", "bullet 2", ...]}`;

      const userPrompt = `Existing Taste Memory:\n${currentMemory || '(Empty)'}\n\nRecent Interaction Log:\n${formatWeightedSignals(
        events,
        likedRecipes
      )}`;

      const text = await callGemini(
        systemInstruction,
        [{ role: 'user', content: userPrompt }],
        preferences.geminiApiKey,
        preferences.geminiModel,
        2048,
        0.2
      );
      const parsed = parseJsonObject(text);
      const lines = Array.isArray(parsed?.memoryLines)
        ? parsed.memoryLines.map((s) => String(s).replace(/^[•\-*]\s*/, '').trim()).filter(Boolean)
        : [];
      return sendJson(res, 200, {
        memoryText: lines.map((l) => `• ${l}`).join('\n'),
        memoryLines: lines,
      });
    }

    // 3. True 3-Stage Agentic Recommendation Loop + Web RAG + Real Food Photos!
    if (req.method === 'POST' && parsedUrl.pathname === '/api/recommend') {
      const body = await readBody(req);
      const { preferences = {}, learnedTaste = {}, likedRecipes = [], excludeTitles = [] } = body;
      const events = Array.isArray(learnedTaste.events) ? learnedTaste.events : [];
      const isZh = preferences.language === 'zh';
      const signalsText = formatWeightedSignals(events, likedRecipes);

      // --- STAGE 1: Taste Planner Agent (Reasons over Event Log + Memory -> Plans 3 Web RAG Queries) ---
      const plannerPrompt = `You are Stage 1 (Taste Planner Agent) of a food recommendation system.
Read the user's real interaction history and Agent Taste Memory:
${signalsText}
Agent Taste Memory:
${preferences.tasteNotes || '(None yet)'}
Avoid: ${(preferences.avoidIngredients || []).join(', ') || 'None'}
Already shown/liked (DO NOT repeat): ${excludeTitles.slice(0, 25).join(', ')}

Think like a perceptive foodie friend:
- If the user asked for "pad thai", they are interested in Thai food -> plan authentic Thai dishes like Pad See Ew, Thai Basil Chicken (Pad Krapow), or Green Curry!
- If the user asked for "milk tea", they love café tea drinks -> plan Brown Sugar Boba Milk Tea, Roasted Oolong Milk Tea, or Matcha Latte!
- If the user liked "low-calorie tiramisu", they love light, silky, bittersweet chilled café desserts -> plan Matcha Greek Yogurt Tiramisu, Espresso Milk Pudding, or Yogurt Basque Cheesecake (NEVER random baked lemon cakes or cocktails!).
- Blend their recent searches + saves + likes coherently.

Return STRICT valid JSON only:
{
  "tasteInsight": "1 warm, specific human sentence in ${isZh ? 'Simplified Chinese' : 'English'} summarizing what they're into right now",
  "plannedDishes": [
    {"dishIdea": "Specific dish name in English", "searchQuery": "3-5 word English DuckDuckGo recipe query", "imageSearchQuery": "2-4 word English food photo query", "whyItFits": "Short reason"}
  ]
}
Include exactly 3 items in "plannedDishes".`;

      const planRaw = await callGemini(
        plannerPrompt,
        [{ role: 'user', content: 'Analyze my taste signals and plan 3 cohesive recipe discoveries.' }],
        preferences.geminiApiKey,
        preferences.geminiModel,
        2048,
        0.5
      );
      const plan = parseJsonObject(planRaw) || {};
      const plannedDishes = Array.isArray(plan.plannedDishes) ? plan.plannedDishes.slice(0, 3) : [];
      const tasteInsight = typeof plan.tasteInsight === 'string' ? plan.tasteInsight.trim() : '';

      // --- STAGE 2: Parallel Live DuckDuckGo Web RAG Retrieval ---
      const ragResults = await Promise.all(
        plannedDishes.map(async (item) => {
          const hits = await searchLiveWeb(item.searchQuery || item.dishIdea);
          return { item, hits };
        })
      );

      const ragContext = ragResults
        .map(
          ({ item, hits }, idx) =>
            `Dish ${idx + 1} Plan: ${item.dishIdea} (Why: ${item.whyItFits})\n` +
            `Image Query: ${item.imageSearchQuery || item.dishIdea}\n` +
            `Live Web RAG Snippets:\n` +
            (hits.length > 0
              ? hits.slice(0, 2).map((h) => `  - ${h.title} (${h.domain}): ${h.snippet}`).join('\n')
              : '  - Use authentic standard recipe proportions')
        )
        .join('\n\n');

      // --- STAGE 3: Recipe Generator + Language & Quality Verifier + Real Food Photo Lookup ---
      const langRule = isZh
        ? 'CRITICAL: Write title, subtitle, cuisine, ingredients, and steps 100% in natural Simplified Chinese (简体中文). Keep ONLY "imageSearchQuery" in English (2-4 words).'
        : 'CRITICAL: Write EVERY field 100% in natural English — ZERO Chinese characters anywhere.';

      const generatorPrompt = `You are Stage 3 (Recipe Synthesizer & Verifier) of Simmer.
${langRule}
Using the Stage 1 plan and Stage 2 live web RAG snippets below, generate 3 complete, beginner-friendly recipes.
Each recipe's "subtitle" MUST be a natural human 1-sentence reason connecting back to what the user asked/liked.
Do NOT repeat any of: ${excludeTitles.slice(0, 25).join(', ')}.

${ragContext}

Return STRICT valid JSON only:
{
  "recipes": [
    {
      "title": "...",
      "imageSearchQuery": "2-4 word English food photo query",
      "subtitle": "Natural human reason...",
      "cuisine": "...",
      "mealType": "Dinner|Drink|Lunch|Breakfast|Dessert|Snack",
      "difficulty": "Beginner",
      "prepMinutes": 10,
      "cookMinutes": 15,
      "servings": 2,
      "emoji": "🍜",
      "dietaryTags": [],
      "ingredients": [{"name": "...", "amount": "..."}],
      "steps": [{"instruction": "...", "timerSeconds": 60, "timerLabel": "..."}]
    }
  ]
}`;

      const genRaw = await callGemini(
        generatorPrompt,
        [{ role: 'user', content: 'Generate the 3 verified recipes now.' }],
        preferences.geminiApiKey,
        preferences.geminiModel,
        4096,
        0.4
      );
      const genParsed = parseJsonObject(genRaw);
      const rawList = Array.isArray(genParsed?.recipes) ? genParsed.recipes.slice(0, 3) : [];

      // Fetch real food photos for all 3 recipes in parallel!
      const enriched = await Promise.all(
        rawList.map((r, i) =>
          normalizeRecipeWithPhoto(
            {
              ...r,
              imageSearchQuery:
                r.imageSearchQuery || plannedDishes[i]?.imageSearchQuery || plannedDishes[i]?.dishIdea || r.title,
            },
            'ai-rec',
            ragResults[i]?.hits?.[0]
          )
        )
      );

      return sendJson(res, 200, {
        tasteInsight,
        recipes: enriched,
        searchedQueries: plannedDishes.map((d) => d.searchQuery).filter(Boolean),
      });
    }

    // 4. Edit Recipe via Chat
    if (req.method === 'POST' && parsedUrl.pathname === '/api/edit-recipe') {
      const body = await readBody(req);
      const { recipe, message, preferences = {} } = body;
      const isZh = preferences.language === 'zh';
      if (!recipe || !message) return sendJson(res, 400, { error: 'Missing recipe or message' });

      const systemInstruction = `You are a personal cooking agent editing a recipe in ${
        isZh ? 'Simplified Chinese' : 'English'
      }.
Your Taste Memory about this user:
${preferences.tasteNotes?.trim() ? preferences.tasteNotes : '(Empty)'}
Current recipe: ${JSON.stringify({
        title: recipe.title,
        servings: recipe.servings,
        ingredients: recipe.ingredients,
        steps: recipe.steps.map((s) => s.instruction),
      })}
Answer any substitution ratio clearly (e.g. honey for sugar = 3/4 ratio) and update the ingredients and steps accordingly.
Return STRICT valid JSON only (no ** asterisks):
{"replyText":"...","shouldUpdate":true,"recipe":{"title":"...","servings":2,"ingredients":[{"name":"...","amount":"..."}],"steps":[{"instruction":"..."}]}}`;

      const text = await callGemini(
        systemInstruction,
        [{ role: 'user', content: String(message) }],
        preferences.geminiApiKey,
        preferences.geminiModel,
        4096,
        0.3
      );
      const parsed = parseJsonObject(text);
      const shouldUpdate = Boolean(parsed?.shouldUpdate && parsed?.recipe);
      return sendJson(res, 200, {
        replyText: String(parsed?.replyText || text).replace(/\*\*/g, '').trim(),
        wasEdited: shouldUpdate,
        updatedRecipe: shouldUpdate
          ? await normalizeRecipeWithPhoto(parsed.recipe, 'ai-edit', undefined, recipe)
          : undefined,
        webHits: [],
      });
    }

    // 5. Food Image Resolver Endpoint (handles EN & Chinese titles cleanly)
    if (req.method === 'GET' && parsedUrl.pathname === '/api/food-image') {
      const q = parsedUrl.searchParams.get('q') || '';
      const imageUrl = await resolveRealFoodImageUrl(q);
      return sendJson(res, 200, { query: q, imageUrl: imageUrl || null });
    }

    // 6. Translate App Content (EN <-> 中文)
    if (req.method === 'POST' && parsedUrl.pathname === '/api/translate') {
      const body = await readBody(req);
      const { targetLanguage = 'en', payload = {}, preferences = {} } = body;
      const isZh = targetLanguage === 'zh';

      const systemInstruction = `You are a precise culinary translator.
Translate ALL human-readable text values in the provided JSON object into ${
        isZh ? 'natural Simplified Chinese (简体中文)' : 'natural English'
      }.
Preserve the EXACT JSON structure, all keys, all IDs, numbers, emojis, URLs, and enum values.
Return ONLY valid JSON matching the exact input shape.`;

      const text = await callGemini(
        systemInstruction,
        [{ role: 'user', content: JSON.stringify(payload) }],
        preferences.geminiApiKey,
        preferences.geminiModel,
        4096,
        0.1
      );
      const parsed = parseJsonObject(text);
      if (!parsed) return sendJson(res, 500, { error: 'Translation returned invalid JSON' });
      return sendJson(res, 200, parsed);
    }

    return sendJson(res, 404, { error: 'Not found' });
  } catch (err) {
    return sendJson(res, 500, {
      error: err instanceof Error ? err.message : 'Internal server error',
    });
  }
}

const isDirectRun =
  process.argv[1] && new URL(`file://${process.argv[1]}`).href === import.meta.url;

if (isDirectRun) {
  const server = http.createServer(handleApiRequest);
  server.listen(PORT, '0.0.0.0', () => {
    console.log(`Simmer Agentic RAG backend running on http://0.0.0.0:${PORT} (model: ${GEMINI_MODEL})`);
  });
}
