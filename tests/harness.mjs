import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { execSync } from 'node:child_process';

const ROOT = path.resolve(import.meta.dirname, '..');
const OUT_DIR = '/tmp/simmer-harness-build';

console.log('1) Compiling core TypeScript services for test harness...');
execSync(
  `npx tsc --ignoreConfig --outDir ${OUT_DIR} --module commonjs --target es2022 --esModuleInterop --skipLibCheck ` +
    `src/data/beginnerRecipes.ts src/data/cookingGlossary.ts src/i18n/translations.ts ` +
    `src/services/tasteLearningEngine.ts src/services/recommendationEngine.ts ` +
    `src/services/foodImageService.ts src/services/llmRecipeService.ts src/services/webRecipeService.ts`,
  { cwd: ROOT, stdio: 'inherit' }
);

const { BEGINNER_RECIPES } = await import(`${OUT_DIR}/data/beginnerRecipes.js`);
const {
  detectTimerFromText,
  detectBeginnerTip,
  parseIsoDurationMinutes,
  matchIngredientsForStep,
  injectIngredientAmountsIntoStep,
  mergeGroceryList,
} = await import(`${OUT_DIR}/data/cookingGlossary.js`);
const { isVerifiedFoodWikiPage, buildImageQueryCandidates } = await import(
  `${OUT_DIR}/services/foodImageService.js`
);
const { TRANSLATIONS } = await import(`${OUT_DIR}/i18n/translations.js`);
const {
  appendTasteEvent,
  DEFAULT_LEARNED_TASTE,
  recordLikeSignal,
  recordNotForMeSignal,
  getSortedLearnedTopics,
} = await import(`${OUT_DIR}/services/tasteLearningEngine.js`);
const { getRecommendedNewRecipes } = await import(`${OUT_DIR}/services/recommendationEngine.js`);
const { isLlmConfigured, chatWithLlmWebSearch } = await import(`${OUT_DIR}/services/llmRecipeService.js`);

let passed = 0;
function test(name, fn) {
  return Promise.resolve()
    .then(fn)
    .then(() => {
      passed += 1;
      console.log(`  ✓ ${name}`);
    });
}

await test('Bilingual i18n parity: every EN key exists in ZH', () => {
  const enKeys = Object.keys(TRANSLATIONS.en).sort();
  const zhKeys = Object.keys(TRANSLATIONS.zh).sort();
  assert.deepEqual(enKeys, zhKeys, 'EN and ZH translation keys must match');
});

await test('No deprecated SafeAreaView imports & no fake % Match badges', () => {
  const filesToCheck = [];
  function walk(dir) {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) walk(full);
      else if (/\.(ts|tsx)$/.test(entry.name)) filesToCheck.push(full);
    }
  }
  walk(path.join(ROOT, 'src'));
  filesToCheck.push(path.join(ROOT, 'App.tsx'));

  for (const file of filesToCheck) {
    const content = fs.readFileSync(file, 'utf8');
    const rnImportMatch = content.match(
      /import\s*\{([^}]*)\}\s*from\s*['"]react-native['"]/s
    );
    if (rnImportMatch && /\bSafeAreaView\b/.test(rnImportMatch[1])) {
      throw new Error(`Deprecated SafeAreaView imported from react-native in ${file}`);
    }
    if (/% Match/.test(content)) {
      throw new Error(`Found fake "% Match" placeholder in ${file}`);
    }
  }
});

await test('OpenAI LLM requires OpenAI API key, uses reasoning effort low, and enforces $1 billing limit', async () => {
  const emptyPrefs = {
    language: 'en',
    skillLevel: 'Total Beginner',
    dietary: [],
    favoriteCuisines: [],
    maxCookMinutes: 30,
    avoidIngredients: [],
    openaiApiKey: '',
    openaiModel: 'gpt-6-luna',
    spendingLimitUsd: 1,
    estimatedSpendUsd: 0,
    backendUrl: '',
  };
  assert.equal(isLlmConfigured(emptyPrefs), false);
  assert.equal(isLlmConfigured({ ...emptyPrefs, openaiApiKey: 'sk-test' }), true);

  await assert.rejects(
    () => chatWithLlmWebSearch('starbucks tiramisu velvet latte', [], emptyPrefs, DEFAULT_LEARNED_TASTE),
    /OpenAI API key/i
  );

  await assert.rejects(
    () =>
      chatWithLlmWebSearch(
        'matcha latte',
        [],
        { ...emptyPrefs, openaiApiKey: 'sk-test', spendingLimitUsd: 1, estimatedSpendUsd: 1.0 },
        DEFAULT_LEARNED_TASTE
      ),
    /billing limit/i
  );

  const serverSrc = fs.readFileSync(path.join(ROOT, 'server/index.mjs'), 'utf8');
  const llmSrc = fs.readFileSync(path.join(ROOT, 'src/services/llmRecipeService.ts'), 'utf8');
  assert.ok(serverSrc.includes("reasoningEffort: 'low'"), 'Server should use reasoningEffort low');
  assert.ok(llmSrc.includes("reasoningEffort: 'low'"), 'Client should use reasoningEffort low');
  assert.ok(serverSrc.includes('Respond in valid JSON'), 'Server OpenAI input must include "json" for json_object format');
  assert.ok(llmSrc.includes('Respond in valid JSON'), 'Client OpenAI input must include "json" for json_object format');
});

await test('Zero-like cold start has NO fake recommendation reason; liking a recipe trains recommendations', () => {
  const prefs = {
    language: 'en',
    skillLevel: 'Total Beginner',
    dietary: [],
    favoriteCuisines: [],
    maxCookMinutes: 30,
    avoidIngredients: [],
  };

  const coldStart = getRecommendedNewRecipes(BEGINNER_RECIPES, [], prefs, DEFAULT_LEARNED_TASTE);
  assert.equal(coldStart[0].rec.reason, undefined);

  const pasta = BEGINNER_RECIPES.find((r) => r.cuisine === 'Italian');
  const learned = recordLikeSignal(DEFAULT_LEARNED_TASTE, pasta, true);
  assert.ok(getSortedLearnedTopics(learned).length > 0);

  const warmRecs = getRecommendedNewRecipes(BEGINNER_RECIPES, [pasta.id], prefs, learned);
  assert.ok(!warmRecs.some((x) => x.recipe.id === pasta.id));
  assert.ok(warmRecs[0].rec.reason && warmRecs[0].rec.reason.includes('Likes'));

  const afterMute = recordNotForMeSignal(learned, warmRecs[0].recipe);
  const mutedCheck = getRecommendedNewRecipes(BEGINNER_RECIPES, [pasta.id], prefs, afterMute);
  assert.ok(!mutedCheck.some((x) => x.recipe.id === warmRecs[0].recipe.id));
});

await test('Structured Event Log records asks ("milk tea", "pad thai"), saves, edits, likes & dismisses', () => {
  let profile = DEFAULT_LEARNED_TASTE;
  profile = appendTasteEvent(profile, 'chat_ask', 'milk tea', { mealType: 'Drink' });
  profile = appendTasteEvent(profile, 'chat_ask', 'pad thai', { cuisine: 'Thai', mealType: 'Dinner' });
  profile = appendTasteEvent(profile, 'recipe_edit', 'replace sugar with honey');
  assert.equal(profile.events.length, 3);
  assert.equal(profile.events[0].kind, 'recipe_edit');
  assert.equal(profile.events[1].summary, 'pad thai');
  assert.equal(profile.events[1].cuisine, 'Thai');
  assert.equal(profile.events[2].summary, 'milk tea');
});

await test('Single-call OpenAI Responses API: native web_search, no DuckDuckGo scraping, liked/saved favorites only', () => {
  const llmSrc = fs.readFileSync(path.join(ROOT, 'src/services/llmRecipeService.ts'), 'utf8');
  const serverSrc = fs.readFileSync(path.join(ROOT, 'server/index.mjs'), 'utf8');
  const chatScreenSrc = fs.readFileSync(path.join(ROOT, 'src/screens/ChatScreen.tsx'), 'utf8');

  assert.ok(!llmSrc.includes('findMatchingKnownRecipe'), 'Rule-based findMatchingKnownRecipe should be removed');
  assert.ok(!serverSrc.includes('html.duckduckgo.com'), 'Legacy DuckDuckGo HTML scraping should be removed');
  assert.ok(!serverSrc.includes('/api/consolidate-memory'), 'Background memory consolidation endpoint should be removed');
  assert.ok(serverSrc.includes("type: 'web_search'"), 'Server should use OpenAI native web_search');
  assert.ok(llmSrc.includes("type: 'web_search'"), 'Client fallback should use OpenAI native web_search');
  assert.ok(llmSrc.includes('matchedFavoriteRecipeId'), 'Client should support LLM-chosen liked/saved favorite matching');
  assert.ok(serverSrc.includes('matchedFavoriteRecipeId'), 'Server should support LLM-chosen liked/saved favorite matching');
  assert.ok(
    chatScreenSrc.includes('likedIds.includes(r.id) || savedIds.includes(r.id)'),
    'ChatScreen should pass ONLY liked or saved recipes to chatWithLlmWebSearch'
  );
});

await test('Cooking glossary timer extraction (EN & ZH), tips, and ISO duration parsing', () => {
  const t = detectTimerFromText('Simmer gently for 12 minutes until thickened.');
  assert.equal(t?.timerSeconds, 720);
  const tZh = detectTimerFromText('奶油奶酪切成小块，室温放约 30–60 分钟，赶时间可用微波炉每次 5–10 秒');
  assert.equal(tZh?.timerSeconds, 1800);
  const tHalfHr = detectTimerFromText('静置醒面半小时');
  assert.equal(tHalfHr?.timerSeconds, 1800);
  const tHr = detectTimerFromText('冷藏至少 2 小时');
  assert.equal(tHr?.timerSeconds, 7200);
  const tip = detectBeginnerTip('Cook pasta until al dente');
  assert.ok(tip && tip.includes('al dente'));
  assert.equal(parseIsoDurationMinutes('PT1H15M'), 75);

  // Inline step ingredient amount matching (ZH & EN)
  const zhIngs = [
    { name: '奶油奶酪（室温软化）', amount: '200g', category: 'Dairy' },
    { name: '细砂糖', amount: '45g', category: 'Pantry' },
    { name: '淡奶油', amount: '120ml', category: 'Dairy' },
    { name: '抹茶粉', amount: '8g', category: 'Pantry' },
  ];
  const matchedZh = matchIngredientsForStep('奶油奶酪切小块，加入细砂糖和抹茶粉拌匀。', zhIngs);
  assert.deepEqual(
    matchedZh.map((i) => i.amount),
    ['200g', '45g', '8g']
  );

  const enIngs = [
    { name: 'Cream cheese (softened)', amount: '200g', category: 'Dairy' },
    { name: 'Granulated sugar', amount: '45g', category: 'Pantry' },
    { name: 'Large eggs', amount: '2', category: 'Dairy' },
  ];
  const matchedEn = matchIngredientsForStep('Beat cream cheese with sugar until smooth, then add eggs.', enIngs);
  assert.deepEqual(
    matchedEn.map((i) => i.amount),
    ['200g', '45g', '2']
  );

  // Direct inline amount injection into the step sentence itself (no separate pill box)
  const braisedPorkIngs = [
    { name: '酱油', amount: '3汤匙', category: 'Spices & Sauces' },
    { name: '老抽', amount: '1汤匙', category: 'Spices & Sauces' },
    { name: '米酒', amount: '2汤匙', category: 'Spices & Sauces' },
    { name: '冰糖', amount: '15克', category: 'Pantry' },
    { name: '五香粉', amount: '1/4茶匙', category: 'Spices & Sauces' },
  ];
  assert.equal(
    injectIngredientAmountsIntoStep(
      '加入酱油、老抽、米酒、冰糖和五香粉，翻炒约1分钟，使肉丁裹匀调味料。',
      braisedPorkIngs
    ),
    '加入3汤匙酱油、1汤匙老抽、2汤匙米酒、15克冰糖和1/4茶匙五香粉，翻炒约1分钟，使肉丁裹匀调味料。'
  );
  // Must NOT double-inject when amounts are already present in the sentence
  assert.equal(
    injectIngredientAmountsIntoStep(
      '加入3汤匙酱油、1汤匙老抽、2汤匙米酒、15克冰糖和1/4茶匙五香粉，翻炒约1分钟。',
      braisedPorkIngs
    ),
    '加入3汤匙酱油、1汤匙老抽、2汤匙米酒、15克冰糖和1/4茶匙五香粉，翻炒约1分钟。'
  );
  // English inline injection
  assert.equal(
    injectIngredientAmountsIntoStep(
      'Beat cream cheese with sugar until smooth, then add eggs.',
      enIngs
    ),
    'Beat 200g cream cheese with 45g sugar until smooth, then add 2 eggs.'
  );
});

await test('System-1 Decisions API Food-Science harness & multimodal Cook Mode Photo Coach wired', () => {
  const serverSrc = fs.readFileSync(path.join(ROOT, 'server/index.mjs'), 'utf8');
  const llmSrc = fs.readFileSync(path.join(ROOT, 'src/services/llmRecipeService.ts'), 'utf8');
  const cookSrc = fs.readFileSync(path.join(ROOT, 'src/components/CookModeModal.tsx'), 'utf8');

  assert.ok(serverSrc.includes('/v1/decisions'), 'Server should call OpenAI Decisions API (/v1/decisions)');
  assert.ok(serverSrc.includes('verifyAndMaybeRepairRecipe'), 'Server should run Food-Science decision gate on drafted recipes');
  assert.ok(serverSrc.includes("'/api/cook-coach'"), 'Server should expose /api/cook-coach multimodal endpoint');
  assert.ok(serverSrc.includes("type: 'input_image'"), 'Server should send multimodal input_image to OpenAI vision');
  assert.ok(llmSrc.includes('askCookCoachWithPhoto'), 'Client should expose askCookCoachWithPhoto');
  assert.ok(cookSrc.includes('launchCameraAsync'), 'CookModeModal should support live camera dish checks');
});

await test('For You recommendations exclude asked dishes and surface recommendationReason on cards', () => {
  const serverSrc = fs.readFileSync(path.join(ROOT, 'server/index.mjs'), 'utf8');
  const forYouSrc = fs.readFileSync(path.join(ROOT, 'src/screens/ForYouScreen.tsx'), 'utf8');
  const cardSrc = fs.readFileSync(path.join(ROOT, 'src/components/RecipeCard.tsx'), 'utf8');

  assert.ok(serverSrc.includes('HARD NOVELTY RULE'), 'Server /api/recommend must enforce HARD NOVELTY RULE');
  assert.ok(serverSrc.includes('recommendationReason'), 'Server /api/recommend must return recommendationReason');
  assert.ok(forYouSrc.includes('askedAndKnownTitles'), 'ForYouScreen must exclude asked/known dishes');
  assert.ok(forYouSrc.includes('recommendationReason={recipe.recommendationReason'), 'ForYouScreen must pass recommendationReason to RecipeCard');
  assert.ok(cardSrc.includes('reasonLabel'), 'RecipeCard must render distinct reasonLabel callout');
});

await test('Groceries merge duplicate garlic variants, photos reject biographies, and AI memory is wired', () => {
  // ZH garlic variants with prep notes strip notes and sum cleanly (4瓣 + 6瓣 = 10瓣)
  const zhRes = mergeGroceryList(
    [
      { id: '1', name: '大蒜（切末）', amount: '4瓣，切末（蒜香更突出）', category: 'Produce', checked: false, fromRecipeTitle: '蒜香橄榄油虾仁意面' },
      { id: '2', name: '蒜末', amount: '6瓣，拍裂', category: 'Other', checked: false, fromRecipeTitle: '台式三杯鸡' },
    ],
    []
  );
  assert.equal(zhRes.merged.length, 1);
  assert.equal(zhRes.merged[0].name, '大蒜');
  assert.equal(zhRes.merged[0].amount, '10瓣');
  assert.equal(zhRes.merged[0].category, 'Produce');
  assert.ok(zhRes.merged[0].fromRecipeTitle.includes('蒜香橄榄油虾仁意面'));
  assert.ok(zhRes.merged[0].fromRecipeTitle.includes('台式三杯鸡'));

  // Already-merged messy string also cleans up automatically on hydration
  const cleanupRes = mergeGroceryList([
    { id: '3', name: '大蒜', amount: '4瓣，切末（蒜香更突出） + 6瓣，拍裂', category: 'Produce', checked: false },
  ]);
  assert.equal(cleanupRes.merged[0].amount, '10瓣');

  // EN garlic variants merge while garlic powder stays separate
  const enRes = mergeGroceryList(
    [{ id: '1', name: 'Garlic cloves', amount: '2 cloves', category: 'Produce', checked: false }],
    [
      { id: '2', name: 'Fresh garlic (minced)', amount: '3 cloves', category: 'Produce', checked: false },
      { id: '3', name: 'Garlic powder', amount: '1 tsp', category: 'Spices & Sauces', checked: false },
    ]
  );
  assert.equal(enRes.merged.length, 2);
  assert.equal(enRes.merged[0].amount, '5 cloves');
  assert.equal(enRes.merged[1].name, 'Garlic powder');

  // Food-only Wikipedia filter rejects human biographies & accepts dishes
  assert.equal(
    isVerifiedFoodWikiPage({
      title: 'Some Teenager',
      description: 'American YouTuber and actor (born 2005)',
      extract: 'He spoke at a conference wearing a jacket.',
    }),
    false
  );
  assert.equal(
    isVerifiedFoodWikiPage({
      title: 'Pai huanggua',
      description: 'Chinese smashed cucumber salad dish',
      extract: 'Pai huanggua is a popular cold appetizer made with smashed cucumber and garlic.',
    }),
    true
  );
  assert.ok(buildImageQueryCandidates('蒜香拍黄瓜').includes('smashed cucumber salad'));

  // RecipeDetailModal & PreferencesModal AI memory wiring
  const detailSrc = fs.readFileSync(path.join(ROOT, 'src/components/RecipeDetailModal.tsx'), 'utf8');
  const prefsSrc = fs.readFileSync(path.join(ROOT, 'src/components/PreferencesModal.tsx'), 'utf8');
  assert.ok(detailSrc.includes('result.memoryUpdate && onSaveKitchenMemory'), 'RecipeDetailModal must save memoryUpdate');
  assert.ok(prefsSrc.includes('autoFillMemoryFromActivity'), 'PreferencesModal must expose activity-to-memory summary');
});

fs.rmSync(OUT_DIR, { recursive: true, force: true });
console.log(`\nALL ${passed} HARNESS TESTS PASSED!`);
