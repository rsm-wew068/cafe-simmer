import {
  ChatMessage,
  CookCoachMessage,
  Difficulty,
  LearnedTasteProfile,
  MealType,
  Recipe,
  UserPreferences,
  WebSearchHit,
} from '../types/recipe';
import {
  categorizeIngredient,
  detectBeginnerTip,
  detectTimerFromText,
} from '../data/cookingGlossary';
import { resolveRealFoodImageUrl } from './foodImageService';

const OPENAI_RESPONSES_URL = 'https://api.openai.com/v1/responses';
export const DEFAULT_OPENAI_MODEL = 'gpt-6-luna';

export const OPENAI_MODEL_PRESETS = [
  { id: 'gpt-6-luna', label: 'GPT-6 Luna (~1,500 chats/$1)' },
  { id: 'gpt-6.1-terra', label: 'GPT-6.1 Terra (Mid-tier)' },
];

export interface LlmChatResponse {
  replyText: string;
  recipes: Recipe[];
  webHits: WebSearchHit[];
  suggestions: string[];
  memoryUpdate?: string; // New lasting preference automatically learned by the agent
}

export interface LlmEditResponse {
  replyText: string;
  updatedRecipe?: Recipe;
  wasEdited: boolean;
  webHits: WebSearchHit[];
  memoryUpdate?: string;
}

export interface OpenAiUsageMetadata {
  input_tokens?: number;
  output_tokens?: number;
}

interface OpenAiResponsesApiResult {
  output_text?: string;
  output?: Array<{
    type?: string;
    content?: Array<{
      type?: string;
      text?: string;
      annotations?: Array<{ type?: string; url?: string; title?: string }>;
    }>;
    action?: { query?: string };
  }>;
  web_search_sources?: Array<{ url?: string; title?: string }>;
  usage?: OpenAiUsageMetadata;
  error?: { message?: string } | string;
}

export const DEFAULT_SPENDING_LIMIT_USD = 1;

let spendListener: ((deltaUsd: number) => void) | null = null;

export function setSpendListener(fn: ((deltaUsd: number) => void) | null) {
  spendListener = fn;
}

export function estimateOpenAiCostUsd(
  usage?: OpenAiUsageMetadata,
  model = DEFAULT_OPENAI_MODEL
): number {
  if (!usage) return 0;
  const inputTokens = Number(usage.input_tokens || 0);
  const outputTokens = Number(usage.output_tokens || 0);
  const m = String(model || '').toLowerCase();
  const [inRate, outRate] = m.includes('luna') ? [0.1, 0.5] : [1.0, 5.0];
  return (inputTokens / 1_000_000) * inRate + (outputTokens / 1_000_000) * outRate;
}

function recordSpend(deltaUsd?: number) {
  if (typeof deltaUsd === 'number' && deltaUsd > 0 && spendListener) {
    spendListener(deltaUsd);
  }
}

export function assertWithinSpendingLimit(prefs: UserPreferences) {
  const limit =
    typeof prefs.spendingLimitUsd === 'number' && !Number.isNaN(prefs.spendingLimitUsd)
      ? prefs.spendingLimitUsd
      : DEFAULT_SPENDING_LIMIT_USD;
  const spent = Number(prefs.estimatedSpendUsd || 0);
  if (limit > 0 && spent >= limit) {
    const isZh = prefs.language === 'zh';
    throw new Error(
      isZh
        ? `已达到设定的 $${limit.toFixed(2)} 消费上限（当前约 $${spent.toFixed(3)}）。可在「口味日记 → OpenAI 设置」中调整或重置。`
        : `Reached your $${limit.toFixed(2)} billing limit (estimated $${spent.toFixed(3)} used). Adjust or reset it in Taste Diary → OpenAI settings.`
    );
  }
}

export function isLlmConfigured(prefs: UserPreferences): boolean {
  return Boolean(prefs.openaiApiKey?.trim());
}

function extractOpenAiWebHits(data: OpenAiResponsesApiResult): {
  webHits: WebSearchHit[];
  searchedQueries: string[];
} {
  const webHits: WebSearchHit[] = [];
  const seen = new Set<string>();
  const addUrl = (url?: string, title?: string) => {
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

  for (const src of data.web_search_sources || []) {
    addUrl(src.url, src.title);
    if (webHits.length >= 5) break;
  }
  for (const item of data.output || []) {
    if (item.type === 'message' && Array.isArray(item.content)) {
      for (const c of item.content) {
        for (const ann of c.annotations || []) {
          if (ann.type === 'url_citation') {
            addUrl(ann.url, ann.title);
            if (webHits.length >= 5) break;
          }
        }
      }
    }
  }
  const searchedQueries: string[] = [];
  for (const item of data.output || []) {
    if (item.type === 'web_search_call' && item.action?.query) {
      searchedQueries.push(String(item.action.query));
    }
  }
  return { webHits: webHits.slice(0, 5), searchedQueries };
}

function normalizeLlmRecipe(
  raw: Partial<Recipe>,
  prefix: string,
  topHit?: WebSearchHit,
  baseRecipe?: Recipe
): Recipe {
  const ingredients = (raw.ingredients || baseRecipe?.ingredients || []).map((ing) => ({
    name: String(ing.name || '').trim(),
    amount: String(ing.amount || '').trim(),
    category: categorizeIngredient(String(ing.name || '')),
  }));

  const rawSteps = Array.isArray(raw.steps) ? raw.steps : [];
  const steps =
    rawSteps.length > 0
      ? rawSteps.map((st) => {
          const text =
            typeof st === 'string'
              ? st
              : String((st as { instruction?: string }).instruction || '');
          const timer = detectTimerFromText(text);
          const tip = detectBeginnerTip(text);
          const stObj = typeof st === 'object' && st ? st : undefined;
          return {
            instruction: text.trim(),
            timerSeconds: stObj?.timerSeconds ?? timer?.timerSeconds,
            timerLabel: stObj?.timerLabel ?? timer?.timerLabel,
            beginnerTip: stObj?.beginnerTip ?? tip,
          };
        })
      : baseRecipe?.steps || [];

  return {
    id:
      baseRecipe?.id ||
      `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    title: String(raw.title || baseRecipe?.title || 'AI Recipe').trim(),
    subtitle: raw.subtitle || baseRecipe?.subtitle,
    recommendationReason:
      typeof raw.recommendationReason === 'string' && raw.recommendationReason.trim()
        ? raw.recommendationReason.trim()
        : baseRecipe?.recommendationReason,
    cuisine: raw.cuisine || baseRecipe?.cuisine || 'International',
    mealType: (raw.mealType as MealType) || baseRecipe?.mealType || 'Dinner',
    difficulty: (raw.difficulty as Difficulty) || baseRecipe?.difficulty || 'Beginner',
    prepMinutes: Number(raw.prepMinutes ?? baseRecipe?.prepMinutes ?? 10),
    cookMinutes: Number(raw.cookMinutes ?? baseRecipe?.cookMinutes ?? 15),
    servings: Number(raw.servings ?? baseRecipe?.servings ?? 2),
    imageUrl: raw.imageUrl || baseRecipe?.imageUrl,
    emoji: raw.emoji || baseRecipe?.emoji || '🍽️',
    dietaryTags: Array.isArray(raw.dietaryTags)
      ? raw.dietaryTags
      : baseRecipe?.dietaryTags || [],
    ingredients,
    steps,
    source: baseRecipe ? baseRecipe.source : 'ai-web',
    sourceName: raw.sourceName || topHit?.domain || baseRecipe?.sourceName || 'OpenAI',
    sourceUrl: raw.sourceUrl || topHit?.url || baseRecipe?.sourceUrl,
    editedByUser: Boolean(baseRecipe),
    createdAt: baseRecipe?.createdAt || Date.now(),
  };
}

function parseJsonObjectFromText(text: string): Record<string, unknown> | null {
  const cleaned = text.replace(/```json\s*/gi, '').replace(/```\s*/g, '').trim();
  const match = cleaned.match(/\{[\s\S]*\}/);
  if (!match) return null;
  try {
    return JSON.parse(match[0]) as Record<string, unknown>;
  } catch {
    return null;
  }
}

function toOpenAiInput(
  messages: Array<{ role: 'user' | 'assistant'; content: string }>
): Array<{ role: 'user' | 'assistant'; content: string }> {
  const mapped = messages
    .filter((m) => String(m.content || '').trim().length > 0)
    .map((m) => ({
      role: (m.role === 'assistant' ? 'assistant' : 'user') as 'user' | 'assistant',
      content: String(m.content).trim(),
    }));
  if (mapped.length === 0) {
    return [{ role: 'user', content: 'Hello (respond in JSON).' }];
  }
  if (!mapped.some((m) => /\bjson\b/i.test(m.content))) {
    const last = mapped[mapped.length - 1];
    mapped[mapped.length - 1] = {
      ...last,
      content: `${last.content}\n\n(Respond in valid JSON.)`,
    };
  }
  return mapped;
}

function extractOpenAiText(data: OpenAiResponsesApiResult): string {
  if (typeof data.output_text === 'string' && data.output_text.trim()) {
    return data.output_text.trim();
  }
  const chunks: string[] = [];
  for (const item of data.output || []) {
    if (item.type === 'message' && Array.isArray(item.content)) {
      for (const c of item.content) {
        if (typeof c.text === 'string') chunks.push(c.text);
      }
    }
  }
  return chunks.join('').trim();
}

async function callOpenAiDirect(
  openaiApiKey: string,
  openaiModel: string,
  systemInstruction: string,
  messages: Array<{ role: 'user' | 'assistant'; content: string }>,
  options: {
    useWebSearch?: boolean;
    reasoningEffort?: 'none' | 'low' | 'medium' | 'high';
  } = {}
): Promise<{ text: string; webHits: WebSearchHit[]; searchedQueries: string[] }> {
  const model = openaiModel.trim() || DEFAULT_OPENAI_MODEL;
  const useWebSearch = Boolean(options.useWebSearch);
  const reasoningEffort = options.reasoningEffort || 'low';

  const runRequest = async (withSearch: boolean, withReasoning: boolean) => {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 45000);
    try {
      const payload: Record<string, unknown> = {
        model,
        instructions: systemInstruction,
        input: toOpenAiInput(messages),
        max_output_tokens: 4096,
        text: { format: { type: 'json_object' } },
      };
      if (withReasoning) {
        payload.reasoning = { effort: reasoningEffort };
      }
      if (withSearch) {
        payload.tools = [{ type: 'web_search' }];
      }

      const res = await fetch(OPENAI_RESPONSES_URL, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${openaiApiKey}`,
        },
        signal: controller.signal,
        body: JSON.stringify(payload),
      });

      const data = (await res.json().catch(() => ({}))) as OpenAiResponsesApiResult;
      if (!res.ok) {
        const errMsg =
          typeof data.error === 'string'
            ? data.error
            : data.error?.message || `OpenAI API error (${res.status})`;
        const err = new Error(errMsg) as Error & { status?: number };
        err.status = res.status;
        throw err;
      }
      const text = extractOpenAiText(data);
      const { webHits, searchedQueries } = extractOpenAiWebHits(data);
      recordSpend(estimateOpenAiCostUsd(data.usage, model));
      return { text, webHits, searchedQueries };
    } finally {
      clearTimeout(timer);
    }
  };

  try {
    return await runRequest(useWebSearch, true);
  } catch (err) {
    const status = (err as { status?: number })?.status;
    const msg = err instanceof Error ? err.message : '';
    if (status === 400) {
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

export async function chatWithLlmWebSearch(
  userQuery: string,
  history: ChatMessage[],
  prefs: UserPreferences,
  learnedTaste: LearnedTasteProfile,
  favoriteRecipes: Recipe[] = []
): Promise<LlmChatResponse> {
  const isZh = prefs.language === 'zh';
  const openaiApiKey = prefs.openaiApiKey?.trim();

  if (!openaiApiKey) {
    throw new Error(
      isZh
        ? '请先在上方粘贴你的 OpenAI API Key (sk-...)。'
        : 'Paste your OpenAI API key (sk-...) above to start chatting!'
    );
  }
  assertWithinSpendingLimit(prefs);

  // Primary route: Simmer OpenAI Responses API + built-in web search proxy backend
  if (prefs.backendUrl?.trim()) {
    try {
      const base = prefs.backendUrl.trim().replace(/\/+$/, '');
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 45000);
      try {
        const res = await fetch(`${base}/api/chat`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          signal: controller.signal,
          body: JSON.stringify({
            query: userQuery,
            preferences: prefs,
            learnedTaste,
            favoriteRecipes: favoriteRecipes.slice(0, 12),
            likedRecipes: favoriteRecipes.slice(0, 12),
            history: history.slice(-10).map((m) => ({
              role: m.role,
              text: m.text,
              recipe: m.recipes?.[0],
            })),
          }),
        });
        if (res.ok) {
          const data = (await res.json()) as LlmChatResponse & { estimatedCostUsd?: number };
          recordSpend(data.estimatedCostUsd);
          return data;
        }
        const errBody = (await res.json().catch(() => ({}))) as { error?: string };
        if (res.status >= 400 && res.status < 500) {
          throw new Error(errBody.error || `OpenAI API error (${res.status})`);
        }
      } finally {
        clearTimeout(timeout);
      }
    } catch (err) {
      // If backend returned a 4xx auth or budget error, surface it; if unreachable, fall back to direct OpenAI
      if (
        err instanceof Error &&
        /401|402|403|api key|key|unauthorized|billing limit|消费上限/i.test(err.message)
      ) {
        throw err;
      }
    }
  }

  const lastRecipe = [...history]
    .reverse()
    .find((m) => m.role === 'assistant' && m.recipes && m.recipes.length > 0)?.recipes?.[0];

  const favoriteRecipesSummary =
    favoriteRecipes.length > 0
      ? JSON.stringify(
          favoriteRecipes.slice(0, 10).map((r) => ({
            id: r.id,
            title: r.title,
            cuisine: r.cuisine,
            servings: r.servings,
            ingredients: r.ingredients.map((i) => `${i.amount} ${i.name}`.trim()),
          }))
        )
      : 'None yet';

  const langRule = isZh
    ? 'CRITICAL: Output 100% Simplified Chinese (简体中文) in EVERY JSON string field (replyText, title, subtitle, cuisine, ingredients, steps, suggestions, memoryUpdate), even if the user wrote in English.'
    : 'CRITICAL: Output 100% English in EVERY JSON string field (replyText, title, subtitle, cuisine, ingredients, steps, suggestions, memoryUpdate), even if the user wrote in Chinese or liked Chinese recipes. NEVER mix Chinese characters into English output.';

  const systemInstruction = `You are Simmer, a personal cooking agent with persistent Taste Memory for a beginner cook.
${langRule}
FLEXIBLE RECIPE & LIKED/SAVED FAVORITES RULE:
- Below are the ONLY recipes the user has already Liked or Saved to their Cookbook (their kept recipes): ${favoriteRecipesSummary}
- ONLY when the user asks for a dish that matches one of their Liked or Saved recipes AND they are NOT asking for a tweak, change, or different style: set "matchedFavoriteRecipeId" to that exact recipe's "id" (and set "recipe": null) so the app shows their exact kept recipe without duplicating or altering it.
- For ANY dish the user has NOT Liked or Saved yet, DO NOT lock onto a previous suggestion. Be flexible and natural: if they ask for that food again, say they didn't like it, or want something else, offer a genuinely different style/recipe.
- If the user is asking to tweak/edit the current recipe in chat (e.g., less sugar, oat milk, half batch), keep unchanged parts of that recipe and apply their tweak cleanly.
Your Taste Memory about this user:
${prefs.tasteNotes?.trim() ? prefs.tasteNotes : '(Empty — no memories saved yet)'}
Recipes user made & Liked: ${learnedTaste.likedRecipeTitles.join(', ') || 'None yet'}.
Avoid ingredients: ${prefs.avoidIngredients.join(', ') || 'None'}.
${lastRecipe ? `Most recent recipe discussed in chat: ${JSON.stringify(lastRecipe)}` : ''}

If the user reveals a NEW lasting taste preference, dietary habit, favorite swap, or kitchen constraint (e.g. "prefers oat milk", "likes drinks less sweet", "no oven", "loves spicy garlic noodles") that is NOT already in Taste Memory, return a concise 1-line "memoryUpdate" string (under 10 words). Otherwise set "memoryUpdate": null.

Return ONLY valid JSON (no markdown fences, no ** asterisks in replyText):
{"replyText":"...","memoryUpdate":null or "Short concise memory to save","matchedFavoriteRecipeId":null or "exact id from user's Liked/Saved recipes ONLY if returning that exact kept recipe","recipe":null or {"title":"...","subtitle":"...","cuisine":"...","mealType":"Dinner|Drink|...","difficulty":"Beginner","prepMinutes":5,"cookMinutes":10,"servings":1,"emoji":"🍵","dietaryTags":[],"ingredients":[{"name":"...","amount":"..."}],"steps":[{"instruction":"...","timerSeconds":60,"timerLabel":"...","beginnerTip":"..."}]},"suggestions":["..."]}`;

  const messages: Array<{ role: 'user' | 'assistant'; content: string }> = [
    ...history.slice(-10).map((m) => {
      const rec = m.recipes?.[0];
      const recSummary = rec
        ? `\n[Recipe shared: ${rec.title} — Ingredients: ${rec.ingredients.map((i) => `${i.amount} ${i.name}`.trim()).join(', ')}]`
        : '';
      return {
        role: (m.role === 'user' ? 'user' : 'assistant') as 'user' | 'assistant',
        content: `${m.text}${recSummary}`,
      };
    }),
    { role: 'user', content: userQuery },
  ];

  const { text, webHits } = await callOpenAiDirect(
    openaiApiKey,
    prefs.openaiModel || DEFAULT_OPENAI_MODEL,
    systemInstruction,
    messages,
    { useWebSearch: true, reasoningEffort: 'low' }
  );
  const parsed = parseJsonObjectFromText(text);
  if (!parsed) {
    return {
      replyText: text.replace(/\*\*/g, '').trim() || 'No response received.',
      recipes: [],
      webHits,
      suggestions: [],
    };
  }

  const matchedFavIdRaw =
    typeof parsed.matchedFavoriteRecipeId === 'string'
      ? parsed.matchedFavoriteRecipeId
      : typeof parsed.matchedLikedRecipeId === 'string'
      ? parsed.matchedLikedRecipeId
      : '';
  const matchedFavorite = matchedFavIdRaw.trim()
    ? favoriteRecipes.find((r) => r.id === matchedFavIdRaw.trim())
    : undefined;

  const rawRecipe = parsed.recipe as Partial<Recipe> | null | undefined;
  const isEditingLast = Boolean(
    !matchedFavorite &&
      rawRecipe &&
      lastRecipe &&
      /(replace|swap|instead|honey|oat|milk|less|more|iced|double|half|remove|add|换|代替|少糖|冰|不要)/i.test(
        userQuery
      )
  );
  const memoryUpdate =
    typeof parsed.memoryUpdate === 'string' && parsed.memoryUpdate.trim().length > 2
      ? parsed.memoryUpdate.trim()
      : undefined;

  const recipes: Recipe[] = [];
  if (matchedFavorite) {
    recipes.push(matchedFavorite);
  } else if (rawRecipe) {
    const normalized = normalizeLlmRecipe(
      rawRecipe,
      'ai-web',
      webHits[0],
      isEditingLast ? lastRecipe : undefined
    );
    if (!normalized.imageUrl) {
      const imgQuery = String(
        (rawRecipe as { imageSearchQuery?: string }).imageSearchQuery || normalized.title
      );
      normalized.imageUrl = await resolveRealFoodImageUrl(imgQuery);
    }
    recipes.push(normalized);
  }

  return {
    replyText: String(parsed.replyText || '').replace(/\*\*/g, '').trim(),
    recipes,
    webHits: matchedFavorite ? [] : webHits,
    suggestions: Array.isArray(parsed.suggestions)
      ? parsed.suggestions.map((s) => String(s)).slice(0, 3)
      : [],
    memoryUpdate,
  };
}

export async function editRecipeWithLlm(
  recipe: Recipe,
  userMessage: string,
  prefs: UserPreferences
): Promise<LlmEditResponse> {
  const isZh = prefs.language === 'zh';
  assertWithinSpendingLimit(prefs);

  if (prefs.backendUrl?.trim()) {
    const base = prefs.backendUrl.trim().replace(/\/+$/, '');
    const res = await fetch(`${base}/api/edit-recipe`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ recipe, message: userMessage, preferences: prefs }),
    });
    if (!res.ok) {
      const errBody = (await res.json().catch(() => ({}))) as { error?: string };
      throw new Error(errBody.error || `Backend error (${res.status})`);
    }
    const data = (await res.json()) as LlmEditResponse & { estimatedCostUsd?: number };
    recordSpend(data.estimatedCostUsd);
    return data;
  }

  const openaiApiKey = prefs.openaiApiKey?.trim();
  if (!openaiApiKey) {
    throw new Error(
      isZh
        ? '请先在「问厨师」或「口味」中填入 OpenAI API Key (sk-...)。'
        : 'Add your OpenAI API key (sk-...) in Ask or Taste settings to edit via AI chat.'
    );
  }

  const systemInstruction = `You are a personal cooking agent editing a recipe in ${
    isZh ? 'Simplified Chinese' : 'English'
  }.
Your Taste Memory about this user:
${prefs.tasteNotes?.trim() ? prefs.tasteNotes : '(Empty)'}
Current recipe: ${JSON.stringify({
    title: recipe.title,
    servings: recipe.servings,
    ingredients: recipe.ingredients,
    steps: recipe.steps.map((s) => s.instruction),
  })}
Answer any substitution ratio clearly (e.g. honey for sugar = 3/4 ratio) and update the ingredients and steps accordingly.
If the user reveals a lasting taste preference or dietary swap (e.g. "prefers oat milk", "likes honey over sugar"), include a concise "memoryUpdate" string; otherwise null.
Return ONLY valid JSON (no ** asterisks):
{"replyText":"...","memoryUpdate":null,"shouldUpdate":true,"recipe":{"title":"...","servings":2,"ingredients":[{"name":"...","amount":"..."}],"steps":[{"instruction":"..."}]}}`;

  const { text, webHits } = await callOpenAiDirect(
    openaiApiKey,
    prefs.openaiModel || DEFAULT_OPENAI_MODEL,
    systemInstruction,
    [{ role: 'user', content: userMessage }],
    { useWebSearch: false, reasoningEffort: 'low' }
  );
  const parsed = parseJsonObjectFromText(text);
  const shouldUpdate = Boolean(parsed?.shouldUpdate && parsed?.recipe);
  const memoryUpdate =
    typeof parsed?.memoryUpdate === 'string' && parsed.memoryUpdate.trim().length > 2
      ? parsed.memoryUpdate.trim()
      : undefined;
  return {
    replyText: String(parsed?.replyText || text).replace(/\*\*/g, '').trim(),
    wasEdited: shouldUpdate,
    updatedRecipe: shouldUpdate
      ? normalizeLlmRecipe(parsed!.recipe as Partial<Recipe>, 'ai-edit', webHits[0], recipe)
      : undefined,
    webHits,
    memoryUpdate,
  };
}

export interface LlmRecommendResponse {
  tasteInsight?: string;
  recipes: Recipe[];
  searchedQueries?: string[];
}

export async function recommendRecipesWithLlm(
  prefs: UserPreferences,
  learnedTaste: LearnedTasteProfile,
  excludeTitles: string[],
  likedRecipes: Recipe[] = []
): Promise<LlmRecommendResponse> {
  const isZh = prefs.language === 'zh';
  const openaiApiKey = prefs.openaiApiKey?.trim();
  if (!openaiApiKey) {
    throw new Error(
      isZh
        ? '请先在「问厨师」或「口味」中填入你的 OpenAI API Key。'
        : 'Add your OpenAI API key in Ask or Taste settings to generate AI recommendations.'
    );
  }
  assertWithinSpendingLimit(prefs);

  const compactLiked = likedRecipes.slice(0, 8).map((r) => ({
    title: r.title,
    cuisine: r.cuisine,
    mealType: r.mealType,
    ingredients: r.ingredients.slice(0, 6).map((i) => i.name),
  }));

  if (prefs.backendUrl?.trim()) {
    try {
      const base = prefs.backendUrl.trim().replace(/\/+$/, '');
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 35000);
      try {
        const res = await fetch(`${base}/api/recommend`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          signal: controller.signal,
          body: JSON.stringify({
            preferences: prefs,
            learnedTaste,
            likedRecipes: compactLiked,
            excludeTitles,
          }),
        });
        if (res.ok) {
          const data = (await res.json()) as LlmRecommendResponse & { estimatedCostUsd?: number };
          recordSpend(data.estimatedCostUsd);
          if (data.recipes?.length) return data;
        }
        if (res.status === 402) {
          const errBody = (await res.json().catch(() => ({}))) as { error?: string };
          throw new Error(errBody.error || 'Billing limit reached.');
        }
      } finally {
        clearTimeout(timeout);
      }
    } catch (err) {
      if (err instanceof Error && /billing limit|消费上限/i.test(err.message)) {
        throw err;
      }
      // Fall back to direct Gemini below if backend unreachable
    }
  }

  const langRule = isZh
    ? 'CRITICAL: Write EVERY field (tasteInsight, title, subtitle, recommendationReason, cuisine, ingredients, steps) 100% in natural Simplified Chinese (简体中文).'
    : 'CRITICAL: Write EVERY field (tasteInsight, title, subtitle, recommendationReason, cuisine, ingredients, steps) 100% in natural English — even if Liked recipe titles are in Chinese! NEVER include Chinese characters.';

  const likedDetails =
    compactLiked.length > 0
      ? compactLiked
          .map(
            (r) =>
              `- ${r.title} (${r.mealType}, ${r.cuisine}, ingredients: ${r.ingredients.join(', ')})`
          )
          .join('\n')
      : learnedTaste.likedRecipeTitles.map((t) => `- ${t}`).join('\n') || 'None yet';

  const recentAskedItems = (learnedTaste.events || [])
    .filter((e) => e.kind === 'chat_ask')
    .map((e) => e.summary)
    .filter(Boolean);
  const allForbidden = Array.from(
    new Set([...excludeTitles, ...recentAskedItems, ...learnedTaste.likedRecipeTitles].filter(Boolean))
  );

  const systemInstruction = `You are a food-loving friend recommending 3 BRAND-NEW recipes someone has NOT asked for yet.
${langRule}
HARD NOVELTY RULE:
- NEVER recommend any dish in this FORBIDDEN list OR any minor variation/rewording of it (e.g., if they asked for Basque cheesecake, do NOT recommend any Basque cheesecake; if they asked for Pad Thai, do NOT recommend any Pad Thai):
  FORBIDDEN: ${allForbidden.slice(0, 40).join(' | ') || 'None'}
- Recommend 3 genuinely DIFFERENT adjacent dishes that match the underlying flavor/texture/effort vibe they like.

User's ❤️ Liked recipes:
${likedDetails}
Recent asks (use for flavor inspiration ONLY — do NOT recommend the same dish): ${recentAskedItems.slice(0, 8).join(', ') || 'None'}
User's Agent Taste Memory: ${prefs.tasteNotes || 'None'}
Avoid ingredients: ${prefs.avoidIngredients.join(', ') || 'None'}

For each recipe include:
- "subtitle": crisp 4–8 word dish description.
- "recommendationReason": REQUIRED 1 specific sentence explaining WHY you picked this NEW dish based on their likes/asks/taste memory.

Return ONLY valid JSON:
{"tasteInsight":"1 warm human sentence about their palate","recipes":[{"title":"...","subtitle":"Short dish blurb","recommendationReason":"Specific 1-sentence reason connecting this NEW dish to their tastes","cuisine":"...","mealType":"Dinner|Drink|Lunch|Breakfast|Dessert|Snack","difficulty":"Beginner","prepMinutes":10,"cookMinutes":10,"servings":2,"emoji":"🍮","dietaryTags":[],"ingredients":[{"name":"...","amount":"..."}],"steps":[{"instruction":"..."}]}]}`;

  const { text, webHits, searchedQueries } = await callOpenAiDirect(
    openaiApiKey,
    prefs.openaiModel || DEFAULT_OPENAI_MODEL,
    systemInstruction,
    [
      {
        role: 'user',
        content: isZh
          ? '请像懂美食的朋友一样，用纯中文分析我的口味，推荐 3 道我还没问过的新食谱，并为每道菜写清楚 recommendationReason（推荐理由）。'
          : 'Think like a foodie friend, summarize my palate, and recommend 3 brand-new adjacent recipes I have NOT asked for yet, each with a clear recommendationReason, in 100% English.',
      },
    ],
    { useWebSearch: true, reasoningEffort: 'low' }
  );
  const parsed = parseJsonObjectFromText(text);
  const list = Array.isArray(parsed?.recipes) ? (parsed.recipes as Array<Partial<Recipe>>) : [];
  const enriched = await Promise.all(
    list.slice(0, 3).map(async (r, idx) => {
      const norm = normalizeLlmRecipe(
        {
          ...r,
          recommendationReason:
            (typeof r.recommendationReason === 'string' && r.recommendationReason.trim()) ||
            r.subtitle,
        },
        'ai-rec',
        webHits[idx] || webHits[0]
      );
      if (!norm.imageUrl) {
        const imgQ = String((r as { imageSearchQuery?: string }).imageSearchQuery || norm.title);
        norm.imageUrl = await resolveRealFoodImageUrl(imgQ);
      }
      return norm;
    })
  );
  return {
    tasteInsight: typeof parsed?.tasteInsight === 'string' ? parsed.tasteInsight.trim() : undefined,
    recipes: enriched,
    searchedQueries,
  };
}

export interface TranslatableAppContent {
  chatMessages?: ChatMessage[];
  recommendations?: Recipe[];
  userRecipes?: Recipe[];
  likedRecipeTitles?: string[];
  tasteNotes?: string;
}

export function needsTranslationForLanguage(
  content: TranslatableAppContent,
  targetLang: 'en' | 'zh'
): boolean {
  const sampleText = [
    ...(content.chatMessages || []).map(
      (m) => `${m.text} ${(m.recipes || []).map((r) => `${r.title} ${r.subtitle || ''}`).join(' ')}`
    ),
    ...(content.recommendations || []).map((r) => `${r.title} ${r.subtitle || ''}`),
    ...(content.userRecipes || []).map((r) => `${r.title} ${r.subtitle || ''}`),
    ...(content.likedRecipeTitles || []),
    content.tasteNotes || '',
  ]
    .join(' ')
    .trim();

  if (!sampleText) return false;
  const hasCjk = /[\u4e00-\u9fff]/.test(sampleText);
  const hasLatinWords = /[a-zA-Z]{4,}/.test(sampleText);
  return targetLang === 'en' ? hasCjk : hasLatinWords;
}

/**
 * Translates existing chat history, recommendations, saved/liked recipes, and taste memory
 * seamlessly into the selected language via OpenAI when the user toggles EN <-> 中文!
 */
export async function translateAppContentWithLlm(
  content: TranslatableAppContent,
  targetLanguage: 'en' | 'zh',
  prefs: UserPreferences
): Promise<TranslatableAppContent | null> {
  const openaiApiKey = prefs.openaiApiKey?.trim();
  if (!openaiApiKey) return null;
  try {
    assertWithinSpendingLimit(prefs);
  } catch {
    return null;
  }

  // Compact payload (only translate human-facing text fields so responses stay fast & reliable)
  const compactRecipes = (list?: Recipe[]) =>
    (list || []).slice(0, 12).map((r) => ({
      id: r.id,
      title: r.title,
      subtitle: r.subtitle || '',
      recommendationReason: r.recommendationReason || '',
      cuisine: r.cuisine,
      ingredients: r.ingredients.map((i) => ({ name: i.name, amount: i.amount })),
      steps: r.steps.map((s) => ({
        instruction: s.instruction,
        timerLabel: s.timerLabel || '',
        beginnerTip: s.beginnerTip || '',
      })),
    }));

  const payload = {
    chatMessages: (content.chatMessages || []).slice(-12).map((m) => ({
      id: m.id,
      text: m.text,
      suggestions: m.suggestions || [],
      recipes: compactRecipes(m.recipes),
    })),
    recommendations: compactRecipes(content.recommendations),
    userRecipes: compactRecipes(content.userRecipes),
    likedRecipeTitles: content.likedRecipeTitles || [],
    tasteNotes: content.tasteNotes || '',
  };

  let rawResult: Record<string, unknown> | null = null;

  // Try backend /api/translate first
  if (prefs.backendUrl?.trim()) {
    try {
      const base = prefs.backendUrl.trim().replace(/\/+$/, '');
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 35000);
      try {
        const res = await fetch(`${base}/api/translate`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          signal: controller.signal,
          body: JSON.stringify({ targetLanguage, payload, preferences: prefs }),
        });
        if (res.ok) {
          rawResult = (await res.json()) as Record<string, unknown>;
          recordSpend(Number(rawResult._estimatedCostUsd || 0));
        }
      } finally {
        clearTimeout(timeout);
      }
    } catch {
      // fall through to direct HF
    }
  }

  if (!rawResult) {
    const isZh = targetLanguage === 'zh';
    const systemInstruction = `You are a precise culinary translator.
Translate ALL human-readable text values in the provided JSON into ${
      isZh ? 'natural Simplified Chinese (简体中文)' : 'natural English'
    }.
Keep all IDs and JSON structure identical. Return ONLY valid JSON.`;

    const { text } = await callOpenAiDirect(
      openaiApiKey,
      prefs.openaiModel || DEFAULT_OPENAI_MODEL,
      systemInstruction,
      [{ role: 'user', content: JSON.stringify(payload) }],
      { useWebSearch: false, reasoningEffort: 'low' }
    );
    rawResult = parseJsonObjectFromText(text);
  }

  if (!rawResult) return null;

  type CompactRecipe = {
    id: string;
    title?: string;
    subtitle?: string;
    recommendationReason?: string;
    cuisine?: string;
    ingredients?: Array<{ name?: string; amount?: string }>;
    steps?: Array<{ instruction?: string; timerLabel?: string; beginnerTip?: string }>;
  };

  const mergeRecipes = (orig: Recipe[] = [], translatedList: unknown): Recipe[] => {
    if (!Array.isArray(translatedList)) return orig;
    const byId = new Map<string, CompactRecipe>();
    for (const item of translatedList as CompactRecipe[]) {
      if (item?.id) byId.set(item.id, item);
    }
    return orig.map((r) => {
      const tr = byId.get(r.id);
      if (!tr) return r;
      return {
        ...r,
        title: tr.title || r.title,
        subtitle: tr.subtitle !== undefined ? tr.subtitle : r.subtitle,
        recommendationReason:
          tr.recommendationReason !== undefined
            ? tr.recommendationReason || r.recommendationReason
            : r.recommendationReason,
        cuisine: tr.cuisine || r.cuisine,
        ingredients: r.ingredients.map((ing, idx) => ({
          ...ing,
          name: tr.ingredients?.[idx]?.name || ing.name,
          amount: tr.ingredients?.[idx]?.amount ?? ing.amount,
        })),
        steps: r.steps.map((st, idx) => ({
          ...st,
          instruction: tr.steps?.[idx]?.instruction || st.instruction,
          timerLabel: tr.steps?.[idx]?.timerLabel || st.timerLabel,
          beginnerTip: tr.steps?.[idx]?.beginnerTip || st.beginnerTip,
        })),
      };
    });
  };

  const trChatMap = new Map<
    string,
    { text?: string; suggestions?: string[]; recipes?: CompactRecipe[] }
  >();
  if (Array.isArray(rawResult.chatMessages)) {
    for (const m of rawResult.chatMessages as Array<{
      id?: string;
      text?: string;
      suggestions?: string[];
      recipes?: CompactRecipe[];
    }>) {
      if (m?.id) trChatMap.set(m.id, m);
    }
  }

  const mergedChat = (content.chatMessages || []).map((m) => {
    const tr = trChatMap.get(m.id);
    if (!tr) return m;
    return {
      ...m,
      text: tr.text || m.text,
      suggestions: Array.isArray(tr.suggestions) ? tr.suggestions : m.suggestions,
      recipes: m.recipes ? mergeRecipes(m.recipes, tr.recipes) : undefined,
    };
  });

  return {
    chatMessages: mergedChat,
    recommendations: mergeRecipes(content.recommendations, rawResult.recommendations),
    userRecipes: mergeRecipes(content.userRecipes, rawResult.userRecipes),
    likedRecipeTitles: Array.isArray(rawResult.likedRecipeTitles)
      ? (rawResult.likedRecipeTitles as string[])
      : content.likedRecipeTitles,
    tasteNotes:
      typeof rawResult.tasteNotes === 'string'
        ? rawResult.tasteNotes
        : content.tasteNotes,
  };
}

export interface CookCoachResponse {
  replyText: string;
  status: 'needs_more_time' | 'adjust_now' | 'looks_ready';
  suggestedTimer?: { seconds: number; label: string };
  memoryUpdate?: string;
  recipeStepPatch?: string;
}

/**
 * Live Multimodal Cook Mode Photo Coach:
 * Sends dish photo(s) + exact recipe + current step + Kitchen Memory to /api/cook-coach
 * (System 1 visual Decisions API + System 2 vision rescue), with direct OpenAI fallback.
 */
export async function askCookCoachWithPhoto(
  recipe: Recipe,
  stepIndex: number,
  message: string,
  imageDataUrl: string | undefined,
  history: CookCoachMessage[],
  prefs: UserPreferences
): Promise<CookCoachResponse> {
  const isZh = prefs.language === 'zh';
  const openaiApiKey = prefs.openaiApiKey?.trim();
  if (!openaiApiKey) {
    throw new Error(
      isZh
        ? '请先在「问厨师」连接你的 OpenAI API Key (sk-...)。'
        : 'Connect your OpenAI API key (sk-...) in Ask first to use Photo Coach.'
    );
  }
  assertWithinSpendingLimit(prefs);

  if (prefs.backendUrl?.trim()) {
    try {
      const base = prefs.backendUrl.trim().replace(/\/+$/, '');
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 50000);
      try {
        const res = await fetch(`${base}/api/cook-coach`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          signal: controller.signal,
          body: JSON.stringify({
            recipe,
            stepIndex,
            message,
            imageDataUrl: imageDataUrl || '',
            history: history.slice(-6).map((m) => ({
              role: m.role,
              text: m.text,
              imageDataUrl: m.imageDataUrl,
            })),
            preferences: prefs,
          }),
        });
        if (res.ok) {
          const data = (await res.json()) as CookCoachResponse & { estimatedCostUsd?: number };
          recordSpend(data.estimatedCostUsd);
          return data;
        }
        const errBody = (await res.json().catch(() => ({}))) as { error?: string };
        if (res.status >= 400 && res.status < 500) {
          throw new Error(errBody.error || `OpenAI API error (${res.status})`);
        }
      } finally {
        clearTimeout(timeout);
      }
    } catch (err) {
      if (
        err instanceof Error &&
        /401|402|403|api key|key|unauthorized|billing limit|消费上限/i.test(err.message)
      ) {
        throw err;
      }
    }
  }

  // Direct OpenAI Responses API multimodal fallback
  const currentStep = recipe.steps[stepIndex]?.instruction || '';
  const model = prefs.openaiModel || DEFAULT_OPENAI_MODEL;
  const inputPayload: Array<Record<string, unknown>> = history.slice(-6).map((m) =>
    m.role === 'user' && m.imageDataUrl
      ? {
          role: 'user',
          content: [
            { type: 'input_text', text: m.text || 'Dish photo' },
            { type: 'input_image', image_url: m.imageDataUrl },
          ],
        }
      : { role: m.role === 'assistant' ? 'assistant' : 'user', content: m.text }
  );
  const userText =
    message.trim() ||
    (isZh ? '帮我看看这道菜现在的状态怎么样？' : 'Check how my dish looks right now.');
  inputPayload.push(
    imageDataUrl
      ? {
          role: 'user',
          content: [
            { type: 'input_text', text: `${userText}\n\n(Respond in valid JSON.)` },
            { type: 'input_image', image_url: imageDataUrl },
          ],
        }
      : { role: 'user', content: `${userText}\n\n(Respond in valid JSON.)` }
  );

  const res = await fetch(OPENAI_RESPONSES_URL, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${openaiApiKey}`,
    },
    body: JSON.stringify({
      model,
      instructions: `You are Meow Café's live multimodal Cook Mode Coach in ${
        isZh ? 'Simplified Chinese (简体中文)' : 'English'
      }. Recipe: ${recipe.title}. Current step (${stepIndex + 1}/${
        recipe.steps.length
      }): ${currentStep}. Kitchen Memory: ${
        prefs.tasteNotes || '(Empty)'
      }. Compare against earlier photos if present, respect equipment limits, and return STRICT JSON: {"replyText":"...","status":"needs_more_time"|"adjust_now"|"looks_ready","suggestedTimer":null or {"seconds":300,"label":"..."},"memoryUpdate":null,"recipeStepPatch":null}`,
      input: inputPayload,
      reasoning: { effort: 'low' },
      text: { format: { type: 'json_object' } },
      max_output_tokens: 2048,
    }),
  });
  const data = (await res.json().catch(() => ({}))) as OpenAiResponsesApiResult;
  if (!res.ok) {
    const errMsg =
      typeof data.error === 'string'
        ? data.error
        : data.error?.message || `OpenAI API error (${res.status})`;
    throw new Error(errMsg);
  }
  recordSpend(estimateOpenAiCostUsd(data.usage, model));
  const rawText = extractOpenAiText(data);
  const parsed = parseJsonObjectFromText(rawText) || {};
  const replyText = String(parsed.replyText || rawText || '').replace(/\*\*/g, '').trim();
  const rawTimer = parsed.suggestedTimer as { seconds?: number; label?: string } | undefined;
  let suggestedTimer =
    rawTimer && Number(rawTimer.seconds) >= 5
      ? {
          seconds: Math.round(Number(rawTimer.seconds)),
          label: String(rawTimer.label || (isZh ? '补救计时' : 'Rescue Timer')),
        }
      : undefined;
  if (!suggestedTimer && replyText) {
    const autoT = detectTimerFromText(replyText);
    if (autoT) suggestedTimer = { seconds: autoT.timerSeconds, label: autoT.timerLabel };
  }
  const status =
    parsed.status === 'looks_ready' ||
    parsed.status === 'adjust_now' ||
    parsed.status === 'needs_more_time'
      ? (parsed.status as CookCoachResponse['status'])
      : 'adjust_now';
  return {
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
  };
}
