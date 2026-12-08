/**
 * Resolves real food & drink photographs with zero API keys using
 * Chinese->English culinary mapping + Wikipedia EN/ZH PageImages +
 * Wikimedia Commons File Search + TheMealDB.
 */

const ZH_FOOD_DICT: Array<[string, string]> = [
  ['提拉米苏', 'tiramisu'],
  ['巴斯克', 'basque cheesecake'],
  ['芝士蛋糕', 'cheesecake'],
  ['柠檬酸奶蛋糕', 'lemon yogurt cake'],
  ['柠檬蛋糕', 'lemon cake'],
  ['蛋糕', 'cake'],
  ['布丁', 'pudding'],
  ['奶冻', 'panna cotta'],
  ['慕斯', 'mousse cake'],
  ['舒芙蕾', 'souffle pancake'],
  ['松饼', 'pancake'],
  ['可颂', 'croissant'],
  ['吐司', 'avocado toast'],
  ['曲奇', 'cookies'],
  ['布朗尼', 'brownie'],
  ['马卡龙', 'macaron'],
  ['抹茶拿铁', 'matcha latte'],
  ['抹茶', 'matcha'],
  ['珍珠奶茶', 'bubble tea'],
  ['黑糖奶茶', 'brown sugar milk tea'],
  ['奶茶', 'milk tea'],
  ['拿铁', 'iced latte'],
  ['美式', 'iced coffee'],
  ['咖啡', 'latte coffee'],
  ['奶昔', 'smoothie'],
  ['冰沙', 'smoothie'],
  ['果茶', 'fruit iced tea'],
  ['番石榴', 'guava'],
  ['草莓', 'strawberry'],
  ['芒果', 'mango'],
  ['椰香', 'coconut'],
  ['椰奶', 'coconut milk'],
  ['椰子', 'coconut'],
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
  ['蓝莓', 'blueberry'],
  ['莓果', 'berry'],
  ['桃子', 'peach'],
  ['牛油果', 'avocado'],
  ['香煎三文鱼', 'pan seared salmon'],
  ['三文鱼', 'salmon'],
  ['波奇饭', 'poke bowl'],
  ['泰式炒河粉', 'pad thai'],
  ['冬阴功', 'tom yum'],
  ['绿咖喱', 'green curry'],
  ['咖喱', 'curry'],
  ['意面', 'pasta'],
  ['意大利面', 'pasta'],
  ['番茄奶油', 'creamy tomato'],
  ['蒜香黄油', 'garlic butter'],
  ['乌冬', 'udon'],
  ['拉面', 'ramen'],
  ['炒面', 'noodles'],
  ['河粉', 'pad thai'],
  ['炒饭', 'fried rice'],
  ['盖饭', 'rice bowl'],
  ['拌饭', 'bibimbap'],
  ['饺子', 'dumplings'],
  ['米纸', 'spring rolls'],
  ['沙拉', 'salad'],
  ['烤鸡', 'roast chicken'],
  ['鸡胸', 'grilled chicken'],
  ['鸡肉', 'chicken'],
  ['牛肉', 'beef'],
  ['鲜虾', 'shrimp'],
  ['虾', 'shrimp'],
  ['豆腐', 'tofu'],
  ['味噌汤', 'miso soup'],
  ['浓汤', 'cream soup'],
  ['汤', 'soup'],
];

export function buildImageQueryCandidates(rawQuery: string): string[] {
  const q = rawQuery.trim();
  if (!q) return [];
  const candidates: string[] = [];

  const hasCjk = /[\u4e00-\u9fff]/.test(q);
  if (hasCjk) {
    const matchedEn: string[] = [];
    for (const [zh, en] of ZH_FOOD_DICT) {
      if (q.includes(zh) && !matchedEn.includes(en)) {
        matchedEn.push(en);
      }
      if (matchedEn.length >= 3) break;
    }
    if (matchedEn.length > 0) {
      candidates.push(matchedEn.slice(0, 2).join(' '));
      candidates.push(matchedEn[0]);
    }
    candidates.push(q);
  } else {
    // Strip filler words like "Copycat", "Low-Cal", "Easy", "15-Min" for cleaner photo search
    const cleaned = q
      .replace(
        /\b(copycat|starbucks|easy|quick|15-min|10-min|20-min|low-cal|low calorie|healthy|beginner|simple|homemade|cozy|girl dinner|for one|recipe)\b/gi,
        ''
      )
      .replace(/\s+/g, ' ')
      .trim();
    if (cleaned) candidates.push(cleaned);
    if (cleaned !== q) candidates.push(q);
    // Also add shorter 2-word core dish query if title is long
    const words = (cleaned || q).split(/\s+/).filter(Boolean);
    if (words.length > 3) {
      candidates.push(words.slice(-2).join(' '));
      candidates.push(words.slice(0, 2).join(' '));
    }
  }

  return Array.from(new Set(candidates.filter(Boolean)));
}

async function fetchWithTimeout(url: string, ms = 4500): Promise<Response> {
  const controller = new AbortController();
  const id = setTimeout(() => controller.abort(), ms);
  try {
    return await fetch(url, { signal: controller.signal });
  } finally {
    clearTimeout(id);
  }
}

const NON_FOOD_WIKI_RE =
  /\b(born\s+\d|actor|actress|singer|musician|rapper|politician|youtuber|influencer|activist|entrepreneur|director|author|writer|novelist|athlete|footballer|basketball|baseball|comedian|artist|painter|film|movie|album|song|band|television|tv series|episode|novel|comic|video game|company|corporation|municipality|province|district|village|river|mountain|airport|railway|station|university|school|church|cathedral|person|biography)\b|人物|演员|歌手|导演|电影|电视剧|专辑|歌曲|小说|运动员|政治家|主持人|网红|博主|企业|公司|车站|铁路|机场|学校|大学|教堂/i;

const FOOD_POSITIVE_RE =
  /\b(dish|food|salad|soup|noodle|rice|cake|dessert|pastry|drink|tea|coffee|beverage|cuisine|snack|bread|sauce|stew|curry|pasta|pizza|chicken|pork|beef|fish|tofu|egg|vegetable|fruit|cucumber|garlic|cooking|culinary|recipe|meal|appetizer|side dish|meat|seafood|stir[- ]?fry|braised|steamed|roasted|fried|baked|dumpling|taco|sandwich|burger|pie|tart|pudding|latte|matcha|smoothie|cocktail|cheesecake|tiramisu|ramen|udon|porridge|pancake|waffle|croissant|cookie|brownie|ice cream|gelato|sorbet|dip|condiment|pickled|fermented|broth|dumplings)\b|菜|料理|美食|甜点|甜品|饮品|小吃|主食|汤|面|饭|糕|茶|咖啡|食材|蔬菜|水果|黄瓜|调料|烹饪|风味|凉拌|炒|炖|烤|蒸|卤|滷|肉|鱼|虾|豆腐|蛋/i;

const BAD_COMMONS_IMAGE_RE =
  /logo|icon|map|flag|diagram|symbol|coat_of_arms|portrait|headshot|selfie|person|people|actor|actress|singer|musician|politician|conference|tedx?|stage|speech|interview|premiere|festival|jacket|man_|woman_|boy_|girl_|book_cover|album_cover|poster|screenshot/i;

export function isVerifiedFoodWikiPage(page: {
  title?: string;
  description?: string;
  extract?: string;
}): boolean {
  const combined = `${page.title || ''} ${page.description || ''} ${page.extract || ''}`;
  if (!combined.trim()) return false;
  if (
    NON_FOOD_WIKI_RE.test(page.description || '') ||
    NON_FOOD_WIKI_RE.test(page.extract || '')
  ) {
    return false;
  }
  return FOOD_POSITIVE_RE.test(combined);
}

async function searchWikipediaPageImage(
  lang: 'en' | 'zh',
  q: string
): Promise<string | undefined> {
  try {
    const res = await fetchWithTimeout(
      `https://${lang}.wikipedia.org/w/api.php?origin=*&action=query&generator=search&gsrsearch=${encodeURIComponent(
        q
      )}&gsrlimit=5&prop=pageimages|description|extracts&exintro=1&exsentences=2&explaintext=1&piprop=thumbnail&pithumbsize=700&format=json`
    );
    if (!res.ok) return undefined;
    const data = (await res.json()) as {
      query?: {
        pages?: Record<
          string,
          {
            index?: number;
            title?: string;
            description?: string;
            extract?: string;
            thumbnail?: { source?: string };
          }
        >;
      };
    };
    const pages = Object.values(data.query?.pages || {}).sort(
      (a, b) => (a.index ?? 99) - (b.index ?? 99)
    );
    for (const page of pages) {
      const src = page.thumbnail?.source;
      if (
        src &&
        !/\.svg(\?|$)/i.test(src) &&
        !BAD_COMMONS_IMAGE_RE.test(src) &&
        isVerifiedFoodWikiPage(page)
      ) {
        return src;
      }
    }
  } catch {
    // ignore
  }
  return undefined;
}

async function searchWikimediaCommons(q: string): Promise<string | undefined> {
  try {
    const res = await fetchWithTimeout(
      `https://commons.wikimedia.org/w/api.php?origin=*&action=query&generator=search&gsrnamespace=6&gsrsearch=${encodeURIComponent(
        `${q} food dish filetype:bitmap`
      )}&gsrlimit=5&prop=imageinfo&iiprop=url|extmetadata&iiurlwidth=700&format=json`
    );
    if (!res.ok) return undefined;
    const data = (await res.json()) as {
      query?: {
        pages?: Record<
          string,
          {
            index?: number;
            title?: string;
            imageinfo?: Array<{
              thumburl?: string;
              url?: string;
              extmetadata?: {
                Categories?: { value?: string };
                ImageDescription?: { value?: string };
              };
            }>;
          }
        >;
      };
    };
    const pages = Object.values(data.query?.pages || {}).sort(
      (a, b) => (a.index ?? 99) - (b.index ?? 99)
    );
    for (const page of pages) {
      const info = page.imageinfo?.[0];
      const url = info?.thumburl || info?.url;
      const metaText = `${page.title || ''} ${info?.extmetadata?.Categories?.value || ''} ${
        info?.extmetadata?.ImageDescription?.value || ''
      }`;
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
  } catch {
    // ignore
  }
  return undefined;
}

async function searchTheMealDb(q: string): Promise<string | undefined> {
  try {
    const res = await fetchWithTimeout(
      `https://www.themealdb.com/api/json/v1/1/search.php?s=${encodeURIComponent(q)}`
    );
    if (!res.ok) return undefined;
    const data = (await res.json()) as {
      meals?: Array<{ strMealThumb?: string }> | null;
    };
    if (data.meals?.[0]?.strMealThumb) {
      return data.meals[0].strMealThumb;
    }
  } catch {
    // ignore
  }
  return undefined;
}

export async function resolveRealFoodImageUrl(
  searchQuery: string
): Promise<string | undefined> {
  const candidates = buildImageQueryCandidates(searchQuery);
  if (candidates.length === 0) return undefined;

  for (const candidate of candidates) {
    const isCjk = /[\u4e00-\u9fff]/.test(candidate);
    const wikiImg = await searchWikipediaPageImage(isCjk ? 'zh' : 'en', candidate);
    if (wikiImg) return wikiImg;

    if (!isCjk) {
      const commonsImg = await searchWikimediaCommons(candidate);
      if (commonsImg) return commonsImg;

      const mealDbImg = await searchTheMealDb(candidate);
      if (mealDbImg) return mealDbImg;
    }
  }

  return undefined;
}
