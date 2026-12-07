import {
  ChatMessage,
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

const GEMINI_API_BASE = 'https://generativelanguage.googleapis.com/v1beta/models';
export const DEFAULT_GEMINI_MODEL = 'gemini-4-hydrogen';

export const GEMINI_MODEL_PRESETS = [
  { id: 'gemini-4-hydrogen', label: 'Gemini 4 Hydrogen (EN + 中文)' },
  { id: 'gemini-2.5-flash', label: 'Gemini 2.5 Flash' },
  { id: 'gemini-2.5-pro', label: 'Gemini 2.5 Pro' },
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

interface GeminiGenerateResponse {
  candidates?: Array<{
    content?: {
      parts?: Array<{ text?: string; thought?: boolean }>;
    };
  }>;
  error?: { message?: string } | string;
}

export function isLlmConfigured(prefs: UserPreferences): boolean {
  return Boolean(prefs.geminiApiKey?.trim());
}

async function fetchWebContextForHf(
  query: string
): Promise<{ contextText: string; webHits: WebSearchHit[] }> {
  const q = query.trim();
  if (!q) return { contextText: '', webHits: [] };
  const hits: WebSearchHit[] = [];
  const snippets: string[] = [];

  try {
    const controller = new AbortController();
    const t = setTimeout(() => controller.abort(), 3500);
    const res = await fetch(
      `https://en.wikipedia.org/w/api.php?origin=*&action=query&list=search&format=json&srlimit=3&srsearch=${encodeURIComponent(q)}`,
      { signal: controller.signal }
    );
    clearTimeout(t);
    if (res.ok) {
      const data = (await res.json()) as {
        query?: { search?: Array<{ title: string; snippet: string }> };
      };
      for (const item of data.query?.search || []) {
        const cleanSnippet = item.snippet.replace(/<[^>]+>/g, '').trim();
        hits.push({
          title: item.title,
          url: `https://en.wikipedia.org/wiki/${encodeURIComponent(item.title.replace(/\s+/g, '_'))}`,
          snippet: cleanSnippet,
          domain: 'wikipedia.org',
        });
        snippets.push(`- ${item.title}: ${cleanSnippet}`);
      }
    }
  } catch {
    // ignore
  }

  return {
    contextText: snippets.length ? `\nLive web context:\n${snippets.join('\n')}` : '',
    webHits: hits.slice(0, 4),
  };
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
    sourceName: raw.sourceName || topHit?.domain || baseRecipe?.sourceName || 'Gemini AI',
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

function toGeminiContents(
  messages: Array<{ role: 'user' | 'assistant'; content: string }>
): Array<{ role: 'user' | 'model'; parts: Array<{ text: string }> }> {
  const mapped: Array<{ role: 'user' | 'model'; parts: Array<{ text: string }> }> = [];
  for (const m of messages) {
    const text = String(m.content || '').trim();
    if (!text) continue;
    const role: 'user' | 'model' = m.role === 'assistant' ? 'model' : 'user';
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

async function callGeminiDirect(
  geminiApiKey: string,
  geminiModel: string,
  systemInstruction: string,
  messages: Array<{ role: 'user' | 'assistant'; content: string }>,
  searchQuery?: string
): Promise<{ text: string; webHits: WebSearchHit[] }> {
  const { contextText, webHits } = searchQuery
    ? await fetchWebContextForHf(searchQuery)
    : { contextText: '', webHits: [] };

  const model = geminiModel.trim() || DEFAULT_GEMINI_MODEL;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 45000);
  try {
    const url = `${GEMINI_API_BASE}/${encodeURIComponent(model)}:generateContent`;
    const res = await fetch(url, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-goog-api-key': geminiApiKey,
      },
      signal: controller.signal,
      body: JSON.stringify({
        systemInstruction: { parts: [{ text: `${systemInstruction}${contextText}` }] },
        contents: toGeminiContents(messages),
        generationConfig: {
          responseMimeType: 'application/json',
          temperature: 0.45,
          maxOutputTokens: 4096,
          thinkingConfig: { thinkingLevel: 'low' },
        },
      }),
    });

    const data = (await res.json().catch(() => ({}))) as GeminiGenerateResponse;
    if (!res.ok) {
      const errMsg =
        typeof data.error === 'string'
          ? data.error
          : data.error?.message || `Gemini API error (${res.status})`;
      throw new Error(errMsg);
    }
    const parts = data.candidates?.[0]?.content?.parts || [];
    const text = parts
      .filter((p) => !p.thought && typeof p.text === 'string')
      .map((p) => p.text || '')
      .join('')
      .trim();
    return { text, webHits };
  } finally {
    clearTimeout(timer);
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
  const geminiApiKey = prefs.geminiApiKey?.trim();

  if (!geminiApiKey) {
    throw new Error(
      isZh
        ? '请先在上方粘贴你的 Gemini API Key (AIza...)。'
        : 'Paste your Gemini API key (AIza...) above to start chatting!'
    );
  }

  // Primary route: Simmer DuckDuckGo + Gemini proxy backend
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
          return (await res.json()) as LlmChatResponse;
        }
        const errBody = (await res.json().catch(() => ({}))) as { error?: string };
        if (res.status >= 400 && res.status < 500) {
          throw new Error(errBody.error || `Gemini API error (${res.status})`);
        }
      } finally {
        clearTimeout(timeout);
      }
    } catch (err) {
      // If backend returned a 4xx auth error, surface it; if unreachable, fall back to direct Gemini
      if (err instanceof Error && /401|403|api key|key|unauthorized/i.test(err.message)) {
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

  const { text, webHits } = await callGeminiDirect(
    geminiApiKey,
    prefs.geminiModel || DEFAULT_GEMINI_MODEL,
    systemInstruction,
    messages,
    userQuery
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
    return (await res.json()) as LlmEditResponse;
  }

  const geminiApiKey = prefs.geminiApiKey?.trim();
  if (!geminiApiKey) {
    throw new Error(
      isZh
        ? '请先在「问厨师」或「口味」中填入 Gemini API Key (AIza...)。'
        : 'Add your Gemini API key (AIza...) in Ask or Taste settings to edit via AI chat.'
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

  const { text, webHits } = await callGeminiDirect(
    geminiApiKey,
    prefs.geminiModel || DEFAULT_GEMINI_MODEL,
    systemInstruction,
    [{ role: 'user', content: userMessage }]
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

export async function consolidateTasteMemoryWithLlm(
  learnedTaste: LearnedTasteProfile,
  likedRecipes: Recipe[],
  prefs: UserPreferences
): Promise<string | null> {
  const geminiApiKey = prefs.geminiApiKey?.trim();
  if (!geminiApiKey) return null;

  const events = learnedTaste.events || [];
  if (events.length === 0 && likedRecipes.length === 0) return null;

  const compactLiked = likedRecipes.slice(0, 6).map((r) => ({
    title: r.title,
    cuisine: r.cuisine,
    mealType: r.mealType,
    ingredients: r.ingredients.slice(0, 6).map((i) => i.name),
  }));

  if (prefs.backendUrl?.trim()) {
    try {
      const base = prefs.backendUrl.trim().replace(/\/+$/, '');
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 18000);
      try {
        const res = await fetch(`${base}/api/consolidate-memory`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          signal: controller.signal,
          body: JSON.stringify({
            events,
            likedRecipes: compactLiked,
            currentMemory: prefs.tasteNotes || '',
            preferences: prefs,
          }),
        });
        if (res.ok) {
          const data = (await res.json()) as { memoryText?: string };
          if (data.memoryText?.trim()) return data.memoryText.trim();
        }
      } finally {
        clearTimeout(timeout);
      }
    } catch {
      // fall through to direct HF
    }
  }

  const isZh = prefs.language === 'zh';
  const systemInstruction = `You are a Memory Consolidation Agent for a cooking app.
Turn the user's recent interaction events (asked queries like "pad thai" or "milk tea", saved/liked dishes, edits) into 3 to 6 concise taste memory bullets in ${
    isZh ? 'Simplified Chinese (简体中文)' : 'English'
  }.
Return ONLY valid JSON: {"memoryLines": ["...", "..."]}`;

  const summaryLines = [
    ...events.slice(0, 12).map((e) => `[${e.kind}] ${e.summary}`),
    ...compactLiked.map((r) => `[liked] ${r.title} (${r.cuisine})`),
  ].join('\n');

  try {
    const { text } = await callGeminiDirect(
      geminiApiKey,
      prefs.geminiModel || DEFAULT_GEMINI_MODEL,
      systemInstruction,
      [
        {
          role: 'user',
          content: `Existing memory:\n${prefs.tasteNotes || '(Empty)'}\n\nRecent events:\n${summaryLines}`,
        },
      ]
    );
    const parsed = parseJsonObjectFromText(text);
    const lines = Array.isArray(parsed?.memoryLines)
      ? (parsed.memoryLines as string[])
          .map((s) => String(s).replace(/^[•\-*]\s*/, '').trim())
          .filter(Boolean)
      : [];
    return lines.length > 0 ? lines.map((l) => `• ${l}`).join('\n') : null;
  } catch {
    return null;
  }
}

export async function recommendRecipesWithLlm(
  prefs: UserPreferences,
  learnedTaste: LearnedTasteProfile,
  excludeTitles: string[],
  likedRecipes: Recipe[] = []
): Promise<LlmRecommendResponse> {
  const isZh = prefs.language === 'zh';
  const geminiApiKey = prefs.geminiApiKey?.trim();
  if (!geminiApiKey) {
    throw new Error(
      isZh
        ? '请先在「问厨师」或「口味」中填入你的 Gemini API Key。'
        : 'Add your Gemini API key in Ask or Taste settings to generate AI recommendations.'
    );
  }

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
          const data = (await res.json()) as LlmRecommendResponse;
          if (data.recipes?.length) return data;
        }
      } finally {
        clearTimeout(timeout);
      }
    } catch {
      // Fall back to direct HF below if backend unreachable
    }
  }

  const langRule = isZh
    ? 'CRITICAL: Write EVERY field (tasteInsight, title, subtitle, cuisine, ingredients, steps) 100% in natural Simplified Chinese (简体中文).'
    : 'CRITICAL: Write EVERY field (tasteInsight, title, subtitle, cuisine, ingredients, steps) 100% in natural English — even if Liked recipe titles are in Chinese! NEVER include Chinese characters.';

  const likedDetails =
    compactLiked.length > 0
      ? compactLiked
          .map(
            (r) =>
              `- ${r.title} (${r.mealType}, ${r.cuisine}, ingredients: ${r.ingredients.join(', ')})`
          )
          .join('\n')
      : learnedTaste.likedRecipeTitles.map((t) => `- ${t}`).join('\n') || 'None yet';

  const systemInstruction = `You are a food-loving friend recommending 3 recipes someone will genuinely crave next.
${langRule}
First analyze WHY they liked these dishes (flavor balance: bittersweet/earthy vs sugary, texture: silky/chilled/crispy, effort: no-bake vs baked, light/low-calorie vibe).
For example, if someone liked low-calorie tiramisu, they love lightly sweet, silky chilled café treats with bittersweet coffee/tea/cocoa depth — recommend cohesive ideas like Light Matcha Yogurt Tiramisu, Espresso Milk Pudding, or Yogurt Basque Cheesecake, NOT random baked citrus cakes or unrelated cocktails.

User's ❤️ Liked recipes:
${likedDetails}
User's Agent Taste Memory: ${prefs.tasteNotes || 'None'}
Avoid ingredients: ${prefs.avoidIngredients.join(', ') || 'None'}
Do NOT repeat: ${excludeTitles.slice(0, 25).join(', ')}

Return ONLY valid JSON:
{"tasteInsight":"1 warm human sentence about their palate","recipes":[{"title":"...","subtitle":"Natural human reason...","cuisine":"...","mealType":"Dinner|Drink|Lunch|Breakfast|Dessert|Snack","difficulty":"Beginner","prepMinutes":10,"cookMinutes":10,"servings":2,"emoji":"🍮","dietaryTags":[],"ingredients":[{"name":"...","amount":"..."}],"steps":[{"instruction":"..."}]}]}`;

  const searchSeed = learnedTaste.likedRecipeTitles[0] || prefs.tasteNotes || 'easy recipe';
  const { text, webHits } = await callGeminiDirect(
    geminiApiKey,
    prefs.geminiModel || DEFAULT_GEMINI_MODEL,
    systemInstruction,
    [
      {
        role: 'user',
        content: isZh
          ? '请像懂美食的朋友一样，用纯中文分析我的口味并推荐 3 道我真的会想做的新食谱。'
          : 'Think like a foodie friend, summarize my palate, and recommend 3 cohesive recipes in 100% English.',
      },
    ],
    searchSeed
  );
  const parsed = parseJsonObjectFromText(text);
  const list = Array.isArray(parsed?.recipes) ? (parsed.recipes as Array<Partial<Recipe>>) : [];
  const enriched = await Promise.all(
    list.slice(0, 3).map(async (r, idx) => {
      const norm = normalizeLlmRecipe(r, 'ai-rec', webHits[idx]);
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
 * seamlessly into the selected language via Gemini when the user toggles EN <-> 中文!
 */
export async function translateAppContentWithLlm(
  content: TranslatableAppContent,
  targetLanguage: 'en' | 'zh',
  prefs: UserPreferences
): Promise<TranslatableAppContent | null> {
  const geminiApiKey = prefs.geminiApiKey?.trim();
  if (!geminiApiKey) return null;

  // Compact payload (only translate human-facing text fields so responses stay fast & reliable)
  const compactRecipes = (list?: Recipe[]) =>
    (list || []).slice(0, 12).map((r) => ({
      id: r.id,
      title: r.title,
      subtitle: r.subtitle || '',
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

    const { text } = await callGeminiDirect(
      geminiApiKey,
      prefs.geminiModel || DEFAULT_GEMINI_MODEL,
      systemInstruction,
      [{ role: 'user', content: JSON.stringify(payload) }]
    );
    rawResult = parseJsonObjectFromText(text);
  }

  if (!rawResult) return null;

  type CompactRecipe = {
    id: string;
    title?: string;
    subtitle?: string;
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
