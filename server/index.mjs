import http from 'node:http';

const PORT = Number(process.env.PORT || 3001);
const OPENAI_API_KEY = process.env.OPENAI_API_KEY || '';
const OPENAI_MODEL = process.env.OPENAI_MODEL || 'gpt-6-luna';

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
  ['拍黄瓜', 'smashed cucumber salad'],
  ['黄瓜', 'cucumber salad'],
  ['卤肉饭', 'braised pork rice'],
  ['滷肉飯', 'braised pork rice'],
  ['红烧肉', 'red braised pork belly'],
  ['番茄炒蛋', 'tomato egg stir fry'],
  ['麻婆豆腐', 'mapo tofu'],
  ['宫保鸡丁', 'kung pao chicken'],
  ['糖醋排骨', 'sweet and sour pork ribs'],
  ['可乐鸡翅', 'braised chicken wings'],
  ['鸡蛋羹', 'chinese steamed eggs'],
  ['蛋炒饭', 'egg fried rice'],
  ['鱼香茄子', 'chinese eggplant stir fry'],
  ['土豆丝', 'stir fried shredded potato'],
  ['青椒肉丝', 'pork pepper stir fry'],
  ['口水鸡', 'mouthwatering chicken'],
  ['水煮鱼', 'sichuan boiled fish'],
  ['酸菜鱼', 'suancai fish'],
  ['蒜蓉', 'garlic'],
  ['排骨', 'pork ribs'],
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

const NON_FOOD_WIKI_RE =
  /\b(born\s+\d|actor|actress|singer|musician|rapper|politician|youtuber|influencer|activist|entrepreneur|director|author|writer|novelist|athlete|footballer|basketball|baseball|comedian|artist|painter|film|movie|album|song|band|television|tv series|episode|novel|comic|video game|company|corporation|municipality|province|district|village|river|mountain|airport|railway|station|university|school|church|cathedral|person|biography)\b|人物|演员|歌手|导演|电影|电视剧|专辑|歌曲|小说|运动员|政治家|主持人|网红|博主|企业|公司|车站|铁路|机场|学校|大学|教堂/i;

const FOOD_POSITIVE_RE =
  /\b(dish|food|salad|soup|noodle|rice|cake|dessert|pastry|drink|tea|coffee|beverage|cuisine|snack|bread|sauce|stew|curry|pasta|pizza|chicken|pork|beef|fish|tofu|egg|vegetable|fruit|cucumber|garlic|cooking|culinary|recipe|meal|appetizer|side dish|meat|seafood|stir[- ]?fry|braised|steamed|roasted|fried|baked|dumpling|taco|sandwich|burger|pie|tart|pudding|latte|matcha|smoothie|cocktail|cheesecake|tiramisu|ramen|udon|porridge|pancake|waffle|croissant|cookie|brownie|ice cream|gelato|sorbet|dip|condiment|pickled|fermented|broth|dumplings)\b|菜|料理|美食|甜点|甜品|饮品|小吃|主食|汤|面|饭|糕|茶|咖啡|食材|蔬菜|水果|黄瓜|调料|烹饪|风味|凉拌|炒|炖|烤|蒸|卤|滷|肉|鱼|虾|豆腐|蛋/i;

const BAD_COMMONS_IMAGE_RE =
  /logo|icon|map|flag|diagram|symbol|coat_of_arms|portrait|headshot|selfie|person|people|actor|actress|singer|musician|politician|conference|tedx?|stage|speech|interview|premiere|festival|jacket|man_|woman_|boy_|girl_|book_cover|album_cover|poster|screenshot/i;

function isVerifiedFoodWikiPage(page) {
  const title = String(page?.title || '');
  const desc = String(page?.description || '');
  const extract = String(page?.extract || '');
  const combined = `${title} ${desc} ${extract}`;
  if (!combined.trim()) return false;
  if (NON_FOOD_WIKI_RE.test(desc) || NON_FOOD_WIKI_RE.test(extract)) return false;
  return FOOD_POSITIVE_RE.test(combined);
}

/**
 * Resolves a real, verified food photograph (never a random person/portrait!)
 * using Chinese->English mapping + verified Wikipedia PageImages -> Wikimedia Commons -> TheMealDB.
 */
async function resolveRealFoodImageUrl(query) {
  const candidates = buildImageCandidates(query);
  for (const cand of candidates) {
    const isCjk = /[\u4e00-\u9fff]/.test(cand);
    // 1. Wikipedia EN/ZH PageImages (strictly verified as food/dish — rejects biographies & non-food!)
    try {
      const lang = isCjk ? 'zh' : 'en';
      const res = await fetchWithTimeout(
        `https://${lang}.wikipedia.org/w/api.php?action=query&generator=search&gsrsearch=${encodeURIComponent(
          cand
        )}&gsrlimit=5&prop=pageimages|description|extracts&exintro=1&exsentences=2&explaintext=1&piprop=thumbnail&pithumbsize=700&format=json`,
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
          if (
            src &&
            !/\.svg(\?|$)/i.test(src) &&
            !BAD_COMMONS_IMAGE_RE.test(src) &&
            isVerifiedFoodWikiPage(p)
          ) {
            return src;
          }
        }
      }
    } catch {
      // continue
    }

    if (!isCjk) {
      // 2. Wikimedia Commons File Search (strictly bitmap + food-verified metadata)
      try {
        const res = await fetchWithTimeout(
          `https://commons.wikimedia.org/w/api.php?action=query&generator=search&gsrnamespace=6&gsrsearch=${encodeURIComponent(
            `${cand} food dish filetype:bitmap`
          )}&gsrlimit=5&prop=imageinfo&iiprop=url|extmetadata&iiurlwidth=700&format=json`,
          {},
          4500
        );
        if (res.ok) {
          const data = await res.json();
          const pages = Object.values(data?.query?.pages || {}).sort(
            (a, b) => (a.index ?? 99) - (b.index ?? 99)
          );
          for (const p of pages) {
            const info = p?.imageinfo?.[0];
            const url = info?.thumburl || info?.url;
            const title = String(p?.title || '');
            const cats = String(info?.extmetadata?.Categories?.value || '');
            const imgDesc = String(info?.extmetadata?.ImageDescription?.value || '');
            const metaText = `${title} ${cats} ${imgDesc}`;
            if (
              url &&
              /\.(jpe?g|png|webp)(\?|$)/i.test(url) &&
              !BAD_COMMONS_IMAGE_RE.test(url) &&
              !BAD_COMMONS_IMAGE_RE.test(metaText) &&
              FOOD_POSITIVE_RE.test(metaText)
            ) {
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

function toOpenAiInput(messages) {
  const mapped = [];
  for (const m of messages || []) {
    const role = m.role === 'assistant' || m.role === 'model' ? 'assistant' : 'user';
    if (Array.isArray(m?.content)) {
      const parts = m.content.filter(Boolean);
      if (parts.length > 0) mapped.push({ role, content: parts });
      continue;
    }
    const text = String(m?.content || '').trim();
    if (!text) continue;
    mapped.push({ role, content: text });
  }
  if (mapped.length === 0) {
    return [{ role: 'user', content: 'Hello (respond in JSON).' }];
  }
  const hasJsonWord = mapped.some((m) => {
    if (typeof m.content === 'string') return /\bjson\b/i.test(m.content);
    if (Array.isArray(m.content)) {
      return m.content.some((p) => typeof p?.text === 'string' && /\bjson\b/i.test(p.text));
    }
    return false;
  });
  if (!hasJsonWord) {
    const last = mapped[mapped.length - 1];
    if (typeof last.content === 'string') {
      mapped[mapped.length - 1] = {
        ...last,
        content: `${last.content}\n\n(Respond in valid JSON.)`,
      };
    } else if (Array.isArray(last.content)) {
      mapped[mapped.length - 1] = {
        ...last,
        content: [...last.content, { type: 'input_text', text: '(Respond in valid JSON.)' }],
      };
    }
  }
  return mapped;
}

function extractOpenAiText(data) {
  if (typeof data?.output_text === 'string' && data.output_text.trim()) {
    return data.output_text.trim();
  }
  const chunks = [];
  for (const item of data?.output || []) {
    if (item?.type === 'message' && Array.isArray(item.content)) {
      for (const c of item.content) {
        if (typeof c?.text === 'string') chunks.push(c.text);
      }
    }
  }
  return chunks.join('').trim();
}

function extractOpenAiWebHits(data) {
  const webHits = [];
  const seen = new Set();
  const addUrl = (url, title) => {
    if (!url || seen.has(url)) return;
    seen.add(url);
    let domain = 'web';
    try {
      domain = new URL(url).hostname.replace(/^www\./, '');
    } catch {
      // ignore
    }
    webHits.push({
      title: String(title || domain).trim(),
      url,
      snippet: '',
      domain,
    });
  };

  for (const src of data?.web_search_sources || []) {
    if (src?.url) addUrl(src.url, src.title);
    if (webHits.length >= 5) break;
  }

  for (const item of data?.output || []) {
    if (item?.type === 'message' && Array.isArray(item.content)) {
      for (const c of item.content) {
        for (const ann of c?.annotations || []) {
          if (ann?.type === 'url_citation' && ann.url) {
            addUrl(ann.url, ann.title);
            if (webHits.length >= 5) break;
          }
        }
      }
    }
  }

  const searchedQueries = [];
  for (const item of data?.output || []) {
    if (item?.type === 'web_search_call' && item?.action?.query) {
      searchedQueries.push(String(item.action.query));
    }
  }
  return { webHits: webHits.slice(0, 5), searchedQueries };
}

function estimateOpenAiCostUsd(usage, model = 'gpt-6-luna') {
  if (!usage || typeof usage !== 'object') return 0;
  const inputTokens = Number(usage.input_tokens || 0);
  const outputTokens = Number(usage.output_tokens || 0);
  const m = String(model || '').toLowerCase();
  // OpenAI published rates:
  // gpt-6-luna: $0.10 / 1M input, $0.50 / 1M output
  // gpt-6.1-terra: $1.00 / 1M input, $5.00 / 1M output
  const [inRate, outRate] = m.includes('luna') ? [0.1, 0.5] : [1.0, 5.0];
  return (inputTokens / 1_000_000) * inRate + (outputTokens / 1_000_000) * outRate;
}

function assertServerWithinBudget(prefs = {}) {
  const limit =
    typeof prefs.spendingLimitUsd === 'number' && !Number.isNaN(prefs.spendingLimitUsd)
      ? prefs.spendingLimitUsd
      : 1;
  const spent = Number(prefs.estimatedSpendUsd || 0);
  if (limit > 0 && spent >= limit) {
    const isZh = prefs.language === 'zh';
    const err = new Error(
      isZh
        ? `已达到设定的 $${limit.toFixed(2)} 消费上限（当前约 $${spent.toFixed(3)}）。可在「口味日记 → OpenAI 设置」中调整或重置。`
        : `Reached your $${limit.toFixed(2)} billing limit (estimated $${spent.toFixed(3)} used). Adjust or reset it in Taste Diary → OpenAI settings.`
    );
    err.status = 402;
    throw err;
  }
}

async function callOpenAi(
  systemInstruction,
  messages,
  overrideApiKey,
  overrideModel,
  options = {}
) {
  const apiKey = String(overrideApiKey || OPENAI_API_KEY || '').trim();
  if (!apiKey) {
    throw new Error(
      'Missing OpenAI API key (OPENAI_API_KEY). Paste your sk-... key in the app or set OPENAI_API_KEY on the server.'
    );
  }
  const model = String(overrideModel || OPENAI_MODEL || 'gpt-6-luna').trim();
  const maxTokens = Math.max(Number(options.maxTokens) || 4096, 2048);
  const reasoningEffort = options.reasoningEffort || 'low';
  const useWebSearch = Boolean(options.useWebSearch);

  const runRequest = async (withSearch, withReasoning) => {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 45000);
    try {
      const payload = {
        model,
        instructions: String(systemInstruction || ''),
        input: toOpenAiInput(messages),
        max_output_tokens: maxTokens,
        text: { format: { type: 'json_object' } },
      };
      if (withReasoning) {
        payload.reasoning = { effort: reasoningEffort };
      }
      if (withSearch) {
        payload.tools = [{ type: 'web_search' }];
      }

      const res = await fetch('https://api.openai.com/v1/responses', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${apiKey}`,
        },
        signal: controller.signal,
        body: JSON.stringify(payload),
      });

      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        const msg = data?.error?.message || data?.error || `OpenAI API error (${res.status})`;
        const err = new Error(String(msg));
        err.status = res.status;
        throw err;
      }
      const text = extractOpenAiText(data);
      const { webHits, searchedQueries } = extractOpenAiWebHits(data);
      const estimatedCostUsd = estimateOpenAiCostUsd(data?.usage, model);
      return { text, webHits, searchedQueries, estimatedCostUsd };
    } finally {
      clearTimeout(timeout);
    }
  };

  try {
    return await runRequest(useWebSearch, true);
  } catch (err) {
    if (err && err.status === 400) {
      const msg = String(err.message || '');
      if (useWebSearch && /tool|web_search|json|unsupported/i.test(msg)) {
        return await runRequest(false, true);
      }
      if (/reasoning|effort/i.test(msg)) {
        return await runRequest(useWebSearch, false);
      }
    }
    throw err;
  }
}

/**
 * System 1 Bounded Decision Model via OpenAI Decisions API (POST /v1/decisions on gpt-6-luna).
 * Zero output tokens, ~150ms single forward pass, calibrated probabilities.
 * Returns null gracefully if Decisions API is unavailable on the caller's key/tier.
 */
async function callOpenAiDecisions(input, questions, overrideApiKey) {
  const apiKey = String(overrideApiKey || OPENAI_API_KEY || '').trim();
  if (!apiKey) return null;
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 12000);
  try {
    const res = await fetch('https://api.openai.com/v1/decisions', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${apiKey}`,
      },
      signal: controller.signal,
      body: JSON.stringify({
        model: 'gpt-6-luna',
        input,
        questions,
      }),
    });
    if (!res.ok) return null;
    const data = await res.json().catch(() => null);
    if (!data || !Array.isArray(data.answers)) return null;
    const answersByName = {};
    for (const ans of data.answers) {
      if (!ans?.name) continue;
      answersByName[ans.name] = {
        probability: typeof ans.probability === 'number' ? ans.probability : undefined,
        choice: ans.choice || ans.selected_choice || undefined,
        confidence: ans.confidence,
      };
    }
    const inputTokens = Number(data?.usage?.input_tokens || data?.usage?.prompt_tokens || 0);
    const estimatedCostUsd = (inputTokens / 1_000_000) * 0.1;
    return { answers: answersByName, estimatedCostUsd };
  } catch {
    return null;
  } finally {
    clearTimeout(timeout);
  }
}

/**
 * Food-Science Decision Harness:
 * Evaluates a drafted recipe or edit with System 1 (POST /v1/decisions on gpt-6-luna).
 * Only triggers a targeted System 2 repair/pushback when probabilities cross risk thresholds.
 */
async function verifyAndMaybeRepairRecipe(userQuery, replyText, recipe, prefs = {}) {
  if (!recipe) {
    return { replyText, recipe: null, extraCostUsd: 0 };
  }
  const isZh = prefs.language === 'zh';
  const evidence = JSON.stringify({
    userRequest: userQuery,
    kitchenAndTasteMemory: prefs.tasteNotes || '',
    avoidIngredients: prefs.avoidIngredients || [],
    assistantReply: replyText,
    draftRecipe: {
      title: recipe.title,
      mealType: recipe.mealType,
      ingredients: recipe.ingredients,
      steps: (recipe.steps || []).map((s) => s.instruction),
    },
  });

  const decision = await callOpenAiDecisions(
    evidence,
    [
      {
        type: 'predicate',
        name: 'chemistry_valid',
        instructions:
          'Are all ingredient substitutions, fat/water ratios, binders, and leaveners chemically sound so this recipe will actually turn out properly in real life?',
      },
      {
        type: 'predicate',
        name: 'equipment_safe',
        instructions:
          'Are the temperatures, timings, and techniques safe and realistic for the user appliance and constraints (e.g., preventing air fryer top-scorching with raw center, respecting minimum temperature limits)?',
      },
      {
        type: 'predicate',
        name: 'sycophantic_swap',
        instructions:
          'Did the assistant blindly agree to an impossible or poorly compensated swap (e.g., 1:1 milk replacing heavy cream in cheesecake/whipped cream, or removing eggs/leaveners without real functional compensation)?',
      },
      {
        type: 'predicate',
        name: 'missing_doneness_cue',
        instructions:
          'For a baked or cooked dish, is the recipe missing a clear physical doneness test (chopstick/toothpick probe, jiggle, texture, or color cue)?',
      },
      {
        type: 'choice',
        name: 'verdict',
        instructions: 'Select the overall culinary verification action for this draft recipe.',
        choices: [
          { value: 'pass', description: 'Chemically sound, equipment-safe, and ready to cook.' },
          {
            value: 'revise',
            description: 'Fixable issues in ratios, swap compensation, temperature/foil staging, or doneness cues.',
          },
          {
            value: 'reject_swap',
            description: 'Requested swap is physically impossible (e.g., whipping plain milk); must push back honestly.',
          },
        ],
      },
    ],
    prefs.openaiApiKey
  );

  if (!decision) {
    return { replyText, recipe, extraCostUsd: 0 };
  }

  let extraCostUsd = decision.estimatedCostUsd || 0;
  const chemProb = decision.answers.chemistry_valid?.probability ?? 1;
  const equipProb = decision.answers.equipment_safe?.probability ?? 1;
  const sycoProb = decision.answers.sycophantic_swap?.probability ?? 0;
  const noCueProb = decision.answers.missing_doneness_cue?.probability ?? 0;
  const choice = decision.answers.verdict?.choice || 'pass';

  const shouldReject =
    choice === 'reject_swap' || (sycoProb >= 0.78 && chemProb <= 0.38);
  const shouldRevise =
    !shouldReject &&
    (choice === 'revise' ||
      chemProb < 0.72 ||
      equipProb < 0.72 ||
      sycoProb >= 0.5 ||
      noCueProb >= 0.7);

  if (!shouldReject && !shouldRevise) {
    return {
      replyText,
      recipe: {
        ...recipe,
        verification: {
          verdict: 'pass',
          chemistryProb: Number(chemProb.toFixed(2)),
          equipmentProb: Number(equipProb.toFixed(2)),
        },
      },
      extraCostUsd,
    };
  }

  // Targeted System 2 repair / honest pushback (only runs when System 1 flags a real risk!)
  const flags = [];
  if (chemProb < 0.72) flags.push(`chemistry_valid=${chemProb.toFixed(2)} (ingredient ratios/swap chemistry risky)`);
  if (equipProb < 0.72) flags.push(`equipment_safe=${equipProb.toFixed(2)} (appliance temp/time/scorching risk)`);
  if (sycoProb >= 0.5) flags.push(`sycophantic_swap=${sycoProb.toFixed(2)} (do not blindly say yes to bad swaps)`);
  if (noCueProb >= 0.7) flags.push(`missing_doneness_cue=${noCueProb.toFixed(2)} (add clear physical doneness check)`);

  const repairInstruction = `You are a strict, honest Food-Science Verifier fixing a draft recipe in ${
    isZh ? 'Simplified Chinese (简体中文)' : 'English'
  }.
A System-1 Food-Science Decision Harness flagged this draft:
Verdict: ${shouldReject ? 'reject_swap' : 'revise'}
Flags: ${flags.join('; ') || 'Needs culinary verification'}

User's original request: ${userQuery}
Kitchen / Taste Memory: ${prefs.tasteNotes || '(Empty)'}
Draft reply: ${replyText}
Draft recipe: ${JSON.stringify({
    title: recipe.title,
    cuisine: recipe.cuisine,
    mealType: recipe.mealType,
    prepMinutes: recipe.prepMinutes,
    cookMinutes: recipe.cookMinutes,
    servings: recipe.servings,
    ingredients: recipe.ingredients,
    steps: recipe.steps,
  })}

Rules:
- NEVER be sycophantic. If a swap is physically impossible (e.g., whipping plain milk into stiff peaks), set "shouldReject": true, "recipe": null, explain clearly why in "replyText", and suggest 2 dishes that actually work with what the user has.
- If fixable, set "shouldReject": false, fix the exact ingredient ratios/compensations (e.g., reducing liquid + adding starch/butter/yogurt when milk replaces cream), fix appliance staging (e.g., air fryer lower temp or foil tenting halfway + respecting any saved appliance min temp), and include a clear physical doneness test.
- Include a concise 1-sentence "verificationNote" summarizing what was adjusted or why it works.

Return STRICT valid JSON only (no ** asterisks):
{"shouldReject":false,"replyText":"...","verificationNote":"1 concise sentence","recipe":null or {"title":"...","subtitle":"...","cuisine":"...","mealType":"...","difficulty":"Beginner","prepMinutes":10,"cookMinutes":15,"servings":2,"ingredients":[{"name":"...","amount":"..."}],"steps":[{"instruction":"...","timerSeconds":60,"timerLabel":"..."}]}}`;

  try {
    const repairRes = await callOpenAi(
      repairInstruction,
      [{ role: 'user', content: 'Verify and repair this recipe honestly in valid JSON.' }],
      prefs.openaiApiKey,
      prefs.openaiModel,
      { maxTokens: 4096, reasoningEffort: 'low', useWebSearch: false }
    );
    extraCostUsd += repairRes.estimatedCostUsd || 0;
    const repaired = parseJsonObject(repairRes.text);
    if (!repaired) {
      return { replyText, recipe, extraCostUsd };
    }
    if (repaired.shouldReject) {
      return {
        replyText: String(repaired.replyText || replyText).replace(/\*\*/g, '').trim(),
        recipe: null,
        extraCostUsd,
      };
    }
    if (repaired.recipe) {
      const normalized = await normalizeRecipeWithPhoto(
        repaired.recipe,
        'ai-web',
        undefined,
        recipe
      );
      normalized.verification = {
        verdict: 'revised',
        note:
          typeof repaired.verificationNote === 'string' && repaired.verificationNote.trim()
            ? repaired.verificationNote.trim()
            : undefined,
        chemistryProb: Number(chemProb.toFixed(2)),
        equipmentProb: Number(equipProb.toFixed(2)),
      };
      return {
        replyText: String(repaired.replyText || replyText).replace(/\*\*/g, '').trim(),
        recipe: normalized,
        extraCostUsd,
      };
    }
  } catch {
    // keep original draft if repair fails
  }
  return { replyText, recipe, extraCostUsd };
}

function detectStepTimer(instruction) {
  const text = String(instruction || '');
  if (!text.trim()) return undefined;
  const isZh = /[\u4e00-\u9fff]/.test(text);
  const found = [];

  for (const m of text.matchAll(/半个?小时/g)) {
    found.push({ index: m.index ?? 0, timerSeconds: 1800, timerLabel: '30 分钟' });
  }
  for (const m of text.matchAll(
    /(\d+(?:\.\d+)?)\s*(?:(?:to|[-–—~～到至])\s*(\d+(?:\.\d+)?))?\s*(?:(?:hours?|hrs?)\b|个?小时)/gi
  )) {
    const val = parseFloat(m[1]);
    if (val > 0 && val <= 12) {
      found.push({
        index: m.index ?? 0,
        timerSeconds: Math.round(val * 3600),
        timerLabel: isZh ? `${val} 小时` : `${val} hr timer`,
      });
    }
  }
  for (const m of text.matchAll(
    /(\d+(?:\.\d+)?)\s*(?:(?:to|[-–—~～到至])\s*(\d+(?:\.\d+)?))?\s*(?:(?:minutes?|mins?)\b|分钟)/gi
  )) {
    const val = parseFloat(m[1]);
    if (val > 0 && val <= 240) {
      found.push({
        index: m.index ?? 0,
        timerSeconds: Math.round(val * 60),
        timerLabel: isZh ? `${val} 分钟` : `${val} min timer`,
      });
    }
  }
  for (const m of text.matchAll(
    /(\d+)\s*(?:(?:to|[-–—~～到至])\s*(\d+))?\s*(?:(?:seconds?|secs?)\b|秒钟?)/gi
  )) {
    const first = parseInt(m[1], 10);
    const second = m[2] ? parseInt(m[2], 10) : 0;
    const val = first >= 5 ? first : second;
    if (val >= 5 && val <= 600) {
      found.push({
        index: m.index ?? 0,
        timerSeconds: val,
        timerLabel: isZh ? `${val} 秒` : `${val} sec timer`,
      });
    }
  }
  found.sort((a, b) => a.index - b.index);
  return found[0]
    ? { timerSeconds: found[0].timerSeconds, timerLabel: found[0].timerLabel }
    : undefined;
}

async function normalizeRecipeWithPhoto(raw, prefix, topHit, baseRecipe) {
  const ingredients = (raw?.ingredients || baseRecipe?.ingredients || []).map((i) => ({
    name: String(i.name || '').trim(),
    amount: String(i.amount || '').trim(),
    category: i.category || 'Other',
  }));
  const steps = Array.isArray(raw?.steps)
    ? raw.steps.map((s) => {
        const instruction = typeof s === 'string' ? s.trim() : String(s.instruction || '').trim();
        const detected = detectStepTimer(instruction);
        if (typeof s === 'string') {
          return {
            instruction,
            timerSeconds: detected?.timerSeconds,
            timerLabel: detected?.timerLabel,
          };
        }
        return {
          instruction,
          timerSeconds: Number(s.timerSeconds) || detected?.timerSeconds || undefined,
          timerLabel: s.timerLabel || detected?.timerLabel || undefined,
          beginnerTip: s.beginnerTip || undefined,
        };
      })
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
    recommendationReason:
      typeof raw?.recommendationReason === 'string' && raw.recommendationReason.trim()
        ? raw.recommendationReason.trim()
        : baseRecipe?.recommendationReason,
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
        activeProvider: 'openai',
        model: OPENAI_MODEL,
        hasServerKey: Boolean(OPENAI_API_KEY),
        timestamp: Date.now(),
      });
    }

    // 1. Live Recipe Chat (Single-Call OpenAI Responses API + Native Web Search)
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
      assertServerWithinBudget(prefs);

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
        ? 'CRITICAL: Output 100% Simplified Chinese (简体中文) in replyText, title, subtitle, cuisine, ingredients, steps, suggestions, memoryUpdate — EXCEPT "imageSearchQuery" which MUST be a short 2-4 word English food photo search term (e.g. "pad thai", "tiramisu cake", "bubble milk tea").'
        : 'CRITICAL: Output 100% English in EVERY field (NEVER mix Chinese characters). Include a short 2-4 word English "imageSearchQuery" (e.g. "pad thai", "tiramisu cake", "bubble milk tea").';

      const systemInstruction = `You are Meow Café's personal cooking agent with persistent Taste Memory for a beginner cook.
${langRule}
Use web search whenever helpful to verify authentic proportions, baking temperatures, or trending café drinks.
FOOD-SCIENCE HONESTY RULE: Never blindly say "yes" to an ingredient swap or equipment change unless it actually works chemically and thermally (e.g., milk vs. heavy cream fat/water ratio, air fryer top-heat scorching, minimum appliance temp). Push back honestly if impossible, or include real compensations + a physical doneness cue.
INLINE AMOUNTS RULE: Always write the exact ingredient measurement inline inside every step instruction (e.g., "Whisk 200g cream cheese with 45g sugar" / "加入200g奶油奶酪和45g细砂糖拌匀") so the cook never has to scroll back up to check amounts.
FLEXIBLE RECIPE & LIKED/SAVED FAVORITES RULE:
- Below are the ONLY recipes the user has already Liked or Saved to their Cookbook (their kept recipes): ${favoriteRecipesSummary}
- ONLY when the user asks for a dish that matches one of their Liked or Saved recipes AND they are NOT asking for a tweak, change, or different style: set "matchedFavoriteRecipeId" to that exact recipe's "id" (and set "recipe": null) so the app shows their exact kept recipe without duplicating or altering it.
- For ANY dish the user has NOT Liked or Saved yet, DO NOT lock onto a previous suggestion. Be flexible and natural: if they ask for that food again, say they didn't like it, or want something else, offer a genuinely different style/recipe (e.g., Basque cheesecake vs. no-bake yogurt cheesecake vs. classic NY cheesecake).
- If the user is asking to tweak/edit the current recipe in chat (e.g., less sugar, oat milk, half batch), keep unchanged parts of that recipe and apply their tweak cleanly.

User's Taste Memory:
${prefs.tasteNotes?.trim() ? prefs.tasteNotes : '(Empty)'}
Recent user signals:
${formatWeightedSignals(learned.events || [], favoriteRecipes)}
Avoid ingredients: ${(prefs.avoidIngredients || []).join(', ') || 'None'}.
${lastRecipe ? `\nMost recent recipe discussed in chat:\n${JSON.stringify({ title: lastRecipe.title, servings: lastRecipe.servings, ingredients: lastRecipe.ingredients, steps: lastRecipe.steps.map((s) => s.instruction) })}` : ''}

MEMORY LEARNING RULE: Proactively capture a concise 1-line "memoryUpdate" (under 12 words, written in ${
        isZh ? 'Simplified Chinese' : 'English'
      }) whenever the user reveals ANY preference, dietary habit, dislike/avoidance, favorite cuisine/flavor, sweetness/salt/spice level, portion size, swap, or kitchen appliance (e.g. "不吃牛肉", "常用空气炸锅", "喜欢蒜香凉拌菜", "饮品偏爱微糖燕麦奶") that is NOT already in User's Taste Memory above. Only return null if the message has zero new preference or habit signal.

Return STRICT valid JSON only (no markdown fences, no ** asterisks in replyText):
{
  "replyText": "Helpful concise response",
  "memoryUpdate": null or "Short concise lasting preference to save",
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

      const { text, webHits, estimatedCostUsd } = await callOpenAi(
        systemInstruction,
        messages,
        prefs.openaiApiKey,
        prefs.openaiModel,
        { maxTokens: 4096, reasoningEffort: 'low', useWebSearch: true }
      );
      const parsed = parseJsonObject(text);
      if (!parsed) {
        return sendJson(res, 200, {
          replyText: text.replace(/\*\*/g, '').trim(),
          recipes: [],
          webHits,
          suggestions: [],
          estimatedCostUsd,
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
      let finalReplyText = String(parsed.replyText || '').replace(/\*\*/g, '').trim();
      let totalCostUsd = estimatedCostUsd || 0;
      let recipes = [];

      if (matchedFavorite) {
        recipes = [matchedFavorite];
      } else if (parsed.recipe) {
        const draftRecipe = await normalizeRecipeWithPhoto(
          parsed.recipe,
          'ai-web',
          webHits[0],
          isEditingLast ? lastRecipe : undefined
        );
        const verified = await verifyAndMaybeRepairRecipe(
          query,
          finalReplyText,
          draftRecipe,
          prefs
        );
        finalReplyText = verified.replyText;
        totalCostUsd += verified.extraCostUsd || 0;
        if (verified.recipe) {
          recipes = [verified.recipe];
        }
      }

      const memoryUpdate =
        typeof parsed.memoryUpdate === 'string' && parsed.memoryUpdate.trim().length > 2
          ? parsed.memoryUpdate.trim()
          : undefined;

      return sendJson(res, 200, {
        replyText: finalReplyText,
        recipes,
        webHits: matchedFavorite ? [] : webHits,
        suggestions: Array.isArray(parsed.suggestions) ? parsed.suggestions.slice(0, 3) : [],
        memoryUpdate,
        estimatedCostUsd: totalCostUsd,
      });
    }

    // 2. Single-Call OpenAI Recommendations + Native Web Search + Real Food Photos
    if (req.method === 'POST' && parsedUrl.pathname === '/api/recommend') {
      const body = await readBody(req);
      const { preferences = {}, learnedTaste = {}, likedRecipes = [], excludeTitles = [] } = body;
      assertServerWithinBudget(preferences);
      const events = Array.isArray(learnedTaste.events) ? learnedTaste.events : [];
      const isZh = preferences.language === 'zh';
      const signalsText = formatWeightedSignals(events, likedRecipes);

      // Combine EVERY asked query, liked/saved/cooked/shown dish so we NEVER repeat what the user already asked for
      const askedSummaries = events
        .filter((e) => e && (e.kind === 'chat_ask' || e.kind === 'recipe_save' || e.kind === 'recipe_like'))
        .map((e) => String(e.summary || '').trim())
        .filter(Boolean);
      const forbiddenSet = new Set();
      const forbiddenList = [];
      for (const rawItem of [
        ...(Array.isArray(excludeTitles) ? excludeTitles : []),
        ...askedSummaries,
        ...(Array.isArray(likedRecipes) ? likedRecipes.map((r) => r?.title) : []),
      ]) {
        const cleaned = String(rawItem || '').trim();
        const key = cleaned.toLowerCase();
        if (cleaned && !forbiddenSet.has(key)) {
          forbiddenSet.add(key);
          forbiddenList.push(cleaned);
        }
      }

      const langRule = isZh
        ? 'CRITICAL: Write tasteInsight, title, subtitle, recommendationReason, cuisine, ingredients, and steps 100% in natural Simplified Chinese (简体中文). Keep ONLY "imageSearchQuery" in English (2-4 words).'
        : 'CRITICAL: Write EVERY field 100% in natural English — ZERO Chinese characters anywhere.';

      const recommendPrompt = `You are Meow Café's personal food curator.
${langRule}
Read the user's real interaction signals and Taste Memory, understand the underlying flavor/texture/effort DNA they enjoy, use web search to verify authentic recipes when helpful, and curate 3 BRAND-NEW, DIFFERENT dishes they have NOT asked for yet.

HARD NOVELTY RULE (HIGHEST PRIORITY):
- Below is the list of dishes/cravings the user has ALREADY asked for, cooked, saved, liked, or seen:
  FORBIDDEN (NEVER recommend these dishes OR any minor variation/rewording of them): ${forbiddenList.slice(0, 40).join(' | ') || 'None'}
- NEVER recommend the exact same dish they asked for! For example:
  • If they asked for "Basque cheesecake" or "巴斯克芝士蛋糕", do NOT recommend any Basque cheesecake (not Air Fryer Basque Cheesecake, not Matcha Basque Cheesecake). Instead recommend a DIFFERENT adjacent dessert with similar creamy/caramelized café appeal (e.g., Hojicha Crème Caramel, Japanese Soufflé Pudding, or Black Sesame Panna Cotta).
  • If they asked for "Pad Thai", do NOT recommend any Pad Thai. Recommend a DIFFERENT complementary dish (e.g., Pad See Ew, Thai Basil Chicken, or Mango Sticky Rice).
  • If they asked for "matcha latte", do NOT recommend any matcha latte. Recommend a DIFFERENT café drink/treat (e.g., Hojicha Oat Cream Latte, Black Sesame Espresso Tonic, or Kinako Milk Pudding).
- Every one of the 3 recipes MUST be a genuinely distinct dish name and concept from every item in the FORBIDDEN list AND from each other.

User taste signals (use as inspiration for flavor/texture/cuisine direction ONLY — do NOT echo the same dish):
${signalsText}
User's Taste Memory:
${preferences.tasteNotes || '(None yet)'}
Avoid ingredients: ${(preferences.avoidIngredients || []).join(', ') || 'None'}

Guidelines:
- Blend their likes, saves, and recent asks coherently into 3 fresh, beginner-friendly discoveries.
- "subtitle": a crisp, appetizing 4–8 word dish description (e.g. "Silky roasted-tea custard with amber caramel").
- "recommendationReason": REQUIRED 1 clear, specific sentence explaining WHY this new dish fits them — explicitly naming which dish/craving or taste note inspired it and how this offers a fresh twist (e.g., "Because you explored Basque cheesecake and like silky café desserts, this brings the same caramelized custard richness in a lighter chilled cup.").
- Include exact beginner-friendly measurements and clear steps (always include exact ingredient amounts inline inside each step so the cook never has to scroll back up).

Return STRICT valid JSON only:
{
  "tasteInsight": "1 warm, specific human sentence in ${isZh ? 'Simplified Chinese' : 'English'} summarizing what they're into right now",
  "recipes": [
    {
      "title": "...",
      "imageSearchQuery": "2-4 word English food photo query",
      "subtitle": "Crisp 4-8 word dish description",
      "recommendationReason": "Specific 1-sentence reason connecting this NEW dish to their past asks/likes/taste memory",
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

      const { text: genRaw, webHits, searchedQueries, estimatedCostUsd } = await callOpenAi(
        recommendPrompt,
        [
          {
            role: 'user',
            content:
              'Analyze my taste history and curate 3 brand-new, adjacent dishes I have NOT asked for yet, with a clear recommendationReason for each.',
          },
        ],
        preferences.openaiApiKey,
        preferences.openaiModel,
        { maxTokens: 4096, reasoningEffort: 'low', useWebSearch: true }
      );
      const genParsed = parseJsonObject(genRaw) || {};
      const tasteInsight =
        typeof genParsed.tasteInsight === 'string' ? genParsed.tasteInsight.trim() : '';
      const rawList = Array.isArray(genParsed.recipes) ? genParsed.recipes.slice(0, 3) : [];

      // Safety filter: drop any accidental echo of an already-asked/forbidden dish if other novel dishes exist
      const normKey = (s) =>
        String(s || '')
          .toLowerCase()
          .replace(/[^a-z0-9\u4e00-\u9fff]+/g, ' ')
          .trim();
      const forbiddenNorms = forbiddenList.map(normKey).filter((s) => s.length >= 2);
      const isEchoOfForbidden = (title) => {
        const t = normKey(title);
        if (!t) return false;
        return forbiddenNorms.some((f) => {
          if (t === f) return true;
          const isCjk = /[\u4e00-\u9fff]/.test(f);
          const strongDish = isCjk ? f.length >= 3 : f.includes(' ') && f.length >= 6;
          return strongDish && (t.includes(f) || f.includes(t));
        });
      };
      const novelList = rawList.filter((r) => !isEchoOfForbidden(r?.title));
      const finalRawList = novelList.length > 0 ? novelList : rawList;

      const enriched = await Promise.all(
        finalRawList.map((r, i) =>
          normalizeRecipeWithPhoto(
            {
              ...r,
              recommendationReason:
                (typeof r.recommendationReason === 'string' && r.recommendationReason.trim()) ||
                r.subtitle ||
                undefined,
              imageSearchQuery: r.imageSearchQuery || r.title,
            },
            'ai-rec',
            webHits[i] || webHits[0]
          )
        )
      );

      return sendJson(res, 200, {
        tasteInsight,
        recipes: enriched,
        searchedQueries,
        estimatedCostUsd,
      });
    }

    // 3. Edit Recipe via Chat
    if (req.method === 'POST' && parsedUrl.pathname === '/api/edit-recipe') {
      const body = await readBody(req);
      const { recipe, message, preferences = {} } = body;
      const isZh = preferences.language === 'zh';
      if (!recipe || !message) return sendJson(res, 400, { error: 'Missing recipe or message' });
      assertServerWithinBudget(preferences);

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
Answer any substitution ratio honestly based on real food chemistry (never blindly say yes if a swap won't work — explain why or add real compensations like starch/butter/foil tenting) and update the ingredients and steps accordingly (always include exact ingredient amounts inline inside each step so the cook never has to scroll back up).
MEMORY LEARNING RULE: Whenever this edit or feedback reveals ANY preference, dietary limit, seasoning/sweetness preference, swap, or appliance detail (e.g. "偏爱少盐少油", "空气炸锅15分钟需盖锡纸") not already in Taste Memory, include a concise 1-line "memoryUpdate" in ${
        isZh ? 'Simplified Chinese' : 'English'
      }; otherwise null.
Return STRICT valid JSON only (no ** asterisks):
{"replyText":"...","memoryUpdate":null,"shouldUpdate":true,"recipe":{"title":"...","servings":2,"ingredients":[{"name":"...","amount":"..."}],"steps":[{"instruction":"..."}]}}`;

      const { text, webHits, estimatedCostUsd } = await callOpenAi(
        systemInstruction,
        [{ role: 'user', content: String(message) }],
        preferences.openaiApiKey,
        preferences.openaiModel,
        { maxTokens: 4096, reasoningEffort: 'low', useWebSearch: false }
      );
      const parsed = parseJsonObject(text);
      const shouldUpdate = Boolean(parsed?.shouldUpdate && parsed?.recipe);
      let finalReply = String(parsed?.replyText || text).replace(/\*\*/g, '').trim();
      let totalCostUsd = estimatedCostUsd || 0;
      let updatedRecipe = shouldUpdate
        ? await normalizeRecipeWithPhoto(parsed.recipe, 'ai-edit', webHits[0], recipe)
        : undefined;

      if (updatedRecipe) {
        const verified = await verifyAndMaybeRepairRecipe(
          `${message} (editing ${recipe.title})`,
          finalReply,
          updatedRecipe,
          preferences
        );
        finalReply = verified.replyText;
        updatedRecipe = verified.recipe || undefined;
        totalCostUsd += verified.extraCostUsd || 0;
      }

      const memoryUpdate =
        typeof parsed?.memoryUpdate === 'string' && parsed.memoryUpdate.trim().length > 2
          ? parsed.memoryUpdate.trim()
          : undefined;
      return sendJson(res, 200, {
        replyText: finalReply,
        wasEdited: Boolean(updatedRecipe),
        updatedRecipe,
        webHits: webHits || [],
        memoryUpdate,
        estimatedCostUsd: totalCostUsd,
      });
    }

    // 3b. Live Multimodal Cook Mode Photo Coach (System 1 Visual Decisions + System 2 Vision Rescue)
    if (req.method === 'POST' && parsedUrl.pathname === '/api/cook-coach') {
      const body = await readBody(req);
      const {
        recipe,
        stepIndex = 0,
        message = '',
        imageDataUrl = '',
        history = [],
        preferences = {},
      } = body;
      const isZh = preferences.language === 'zh';
      if (!recipe) return sendJson(res, 400, { error: 'Missing recipe' });
      assertServerWithinBudget(preferences);

      const currentStep = recipe.steps?.[stepIndex]?.instruction || '';
      const hasAnyPhoto = Boolean(
        imageDataUrl || history.some((m) => m && typeof m.imageDataUrl === 'string' && m.imageDataUrl)
      );

      let totalCostUsd = 0;
      let visualDecisionSummary = '';

      // System 1 Visual Decision Check via Decisions API (gpt-6-luna, ~150ms, zero output tokens)
      if (imageDataUrl) {
        const visualInput = [
          {
            role: 'user',
            content: [
              {
                type: 'input_text',
                text: `Recipe: ${recipe.title}. Current step: ${currentStep}. User says: ${message || 'Check my dish photo'}.`,
              },
              { type: 'input_image', image_url: imageDataUrl },
            ],
          },
        ];
        const visDec = await callOpenAiDecisions(
          visualInput,
          [
            {
              type: 'predicate',
              name: 'is_undercooked',
              instructions: 'Does the food or probe (chopstick/toothpick/center) look undercooked or raw?',
            },
            {
              type: 'predicate',
              name: 'surface_overbrowned',
              instructions: 'Is the top or outer surface already very dark brown or at risk of scorching if cooked uncovered?',
            },
            {
              type: 'choice',
              name: 'stage_verdict',
              instructions: 'What is the immediate cooking status?',
              choices: [
                { value: 'needs_more_time', description: 'Needs additional cooking time' },
                { value: 'adjust_now', description: 'Needs immediate technique adjustment (foil, lower temp, stir, etc.)' },
                { value: 'looks_ready', description: 'Looks properly cooked/ready for next step' },
              ],
            },
          ],
          preferences.openaiApiKey
        );
        if (visDec) {
          totalCostUsd += visDec.estimatedCostUsd || 0;
          const under = visDec.answers.is_undercooked?.probability;
          const brown = visDec.answers.surface_overbrowned?.probability;
          const stage = visDec.answers.stage_verdict?.choice;
          visualDecisionSummary = `\nSystem-1 Visual Decision Signals: stage=${stage || 'unknown'}, is_undercooked=${
            under !== undefined ? under.toFixed(2) : 'n/a'
          }, surface_overbrowned=${brown !== undefined ? brown.toFixed(2) : 'n/a'}.`;
        }
      }

      const coachInstruction = `You are Meow Café's live multimodal Cook Mode Coach helping a home cook mid-recipe in ${
        isZh ? 'Simplified Chinese (简体中文)' : 'English'
      }.
Exact recipe being cooked:
- Title: ${recipe.title}
- Ingredients: ${(recipe.ingredients || []).map((i) => `${i.amount || ''} ${i.name || ''}`.trim()).join(', ')}
- Current Step (${stepIndex + 1}/${(recipe.steps || []).length}): ${currentStep}
- User Kitchen & Taste Memory: ${preferences.tasteNotes || '(Empty)'}${visualDecisionSummary}

Instructions:
1. If multiple photos were shared in this session, explicitly compare the latest photo against the earlier photo (e.g., batter viscosity change, crust browning preservation).
2. Respect every real-world equipment constraint the user states (e.g., "300°F is my air fryer's lowest temp") and adapt with practical staged steps (like foil tenting + short 5-8 min intervals).
3. Give clear, recipe-specific stopping criteria (e.g., Basque cheesecake sets in fridge so thick non-runny paste is done, unlike sponge cake).
4. If the next action needs a timed interval (e.g., 8 min or 5 min), set "suggestedTimer": {"seconds": 300, "label": "short label"}.
5. If the user revealed a lasting kitchen/appliance fact (e.g., "Air fryer min temp is 300°F"), set "memoryUpdate" to a short 1-line note; otherwise null.
6. If a clear calibration should be saved to this step for next time, set "recipeStepPatch" to the improved step text; otherwise null.

Return STRICT valid JSON only (no ** asterisks):
{"replyText":"Concise, practical visual diagnosis and next step","status":"needs_more_time"|"adjust_now"|"looks_ready","suggestedTimer":null or {"seconds":300,"label":"5 min · foil tent"},"memoryUpdate":null or "Short kitchen constraint to remember","recipeStepPatch":null or "Updated step instruction"}`;

      // Build multimodal conversation history (keep up to 3 most recent photos for before/after visual diff!)
      const recentHist = Array.isArray(history) ? history.slice(-8) : [];
      const coachMessages = recentHist.map((m) => {
        if (m.role === 'user' && m.imageDataUrl) {
          return {
            role: 'user',
            content: [
              { type: 'input_text', text: String(m.text || 'Here is a photo of my dish.') },
              { type: 'input_image', image_url: m.imageDataUrl },
            ],
          };
        }
        return { role: m.role === 'assistant' ? 'assistant' : 'user', content: String(m.text || '') };
      });

      const currentTurnText =
        String(message || '').trim() ||
        (isZh ? '帮我看看这道菜现在的状态怎么样？' : 'Check how my dish looks right now.');
      if (imageDataUrl) {
        coachMessages.push({
          role: 'user',
          content: [
            { type: 'input_text', text: `${currentTurnText}\n\n(Respond in valid JSON.)` },
            { type: 'input_image', image_url: imageDataUrl },
          ],
        });
      } else {
        coachMessages.push({ role: 'user', content: currentTurnText });
      }

      // Use the user's selected model (default gpt-6-luna, natively multimodal & 10x cheaper than terra)
      const visionModel = preferences.openaiModel || OPENAI_MODEL;
      const coachRes = await callOpenAi(
        coachInstruction,
        coachMessages,
        preferences.openaiApiKey,
        visionModel,
        { maxTokens: 2048, reasoningEffort: 'low', useWebSearch: false }
      );
      totalCostUsd += coachRes.estimatedCostUsd || 0;
      const parsed = parseJsonObject(coachRes.text) || {};
      const replyText = String(parsed.replyText || coachRes.text || '')
        .replace(/\*\*/g, '')
        .trim();

      let suggestedTimer =
        parsed.suggestedTimer && Number(parsed.suggestedTimer.seconds) >= 5
          ? {
              seconds: Math.round(Number(parsed.suggestedTimer.seconds)),
              label: String(parsed.suggestedTimer.label || (isZh ? '补救计时' : 'Rescue Timer')),
            }
          : undefined;
      if (!suggestedTimer && replyText) {
        const autoT = detectStepTimer(replyText);
        if (autoT) {
          suggestedTimer = { seconds: autoT.timerSeconds, label: autoT.timerLabel };
        }
      }

      const status =
        parsed.status === 'looks_ready' ||
        parsed.status === 'adjust_now' ||
        parsed.status === 'needs_more_time'
          ? parsed.status
          : 'adjust_now';

      return sendJson(res, 200, {
        replyText,
        status,
        suggestedTimer,
        memoryUpdate:
          typeof parsed.memoryUpdate === 'string' && parsed.memoryUpdate.trim().length > 2
            ? parsed.memoryUpdate.trim()
            : undefined,
        recipeStepPatch:
          typeof parsed.recipeStepPatch === 'string' && parsed.recipeStepPatch.trim().length > 8
            ? parsed.recipeStepPatch.trim()
            : undefined,
        estimatedCostUsd: totalCostUsd,
      });
    }

    // 4. Food Image Resolver Endpoint (handles EN & Chinese titles cleanly)
    if (req.method === 'GET' && parsedUrl.pathname === '/api/food-image') {
      const q = parsedUrl.searchParams.get('q') || '';
      const imageUrl = await resolveRealFoodImageUrl(q);
      return sendJson(res, 200, { query: q, imageUrl: imageUrl || null });
    }

    // 5. Translate App Content (EN <-> 中文)
    if (req.method === 'POST' && parsedUrl.pathname === '/api/translate') {
      const body = await readBody(req);
      const { targetLanguage = 'en', payload = {}, preferences = {} } = body;
      const isZh = targetLanguage === 'zh';
      assertServerWithinBudget(preferences);

      const systemInstruction = `You are a precise culinary translator.
Translate ALL human-readable text values in the provided JSON object into ${
        isZh ? 'natural Simplified Chinese (简体中文)' : 'natural English'
      }.
Preserve the EXACT JSON structure, all keys, all IDs, numbers, emojis, URLs, and enum values.
Return ONLY valid JSON matching the exact input shape.`;

      const { text, estimatedCostUsd } = await callOpenAi(
        systemInstruction,
        [{ role: 'user', content: JSON.stringify(payload) }],
        preferences.openaiApiKey,
        preferences.openaiModel,
        { maxTokens: 4096, reasoningEffort: 'low', useWebSearch: false }
      );
      const parsed = parseJsonObject(text);
      if (!parsed) return sendJson(res, 500, { error: 'Translation returned invalid JSON' });
      return sendJson(res, 200, { ...parsed, _estimatedCostUsd: estimatedCostUsd });
    }

    return sendJson(res, 404, { error: 'Not found' });
  } catch (err) {
    const status = err && typeof err.status === 'number' ? err.status : 500;
    return sendJson(res, status, {
      error: err instanceof Error ? err.message : 'Internal server error',
    });
  }
}

const isDirectRun =
  process.argv[1] && new URL(`file://${process.argv[1]}`).href === import.meta.url;

if (isDirectRun) {
  const server = http.createServer(handleApiRequest);
  server.listen(PORT, '0.0.0.0', () => {
    console.log(`Simmer Agentic RAG backend running on http://0.0.0.0:${PORT} (model: ${OPENAI_MODEL})`);
  });
}
