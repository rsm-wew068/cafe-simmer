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

async function searchWikipediaPageImage(
  lang: 'en' | 'zh',
  q: string
): Promise<string | undefined> {
  try {
    const res = await fetchWithTimeout(
      `https://${lang}.wikipedia.org/w/api.php?origin=*&action=query&generator=search&gsrsearch=${encodeURIComponent(
        q
      )}&gsrlimit=3&prop=pageimages&piprop=thumbnail&pithumbsize=700&format=json`
    );
    if (!res.ok) return undefined;
    const data = (await res.json()) as {
      query?: {
        pages?: Record<
          string,
          { index?: number; thumbnail?: { source?: string } }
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
        !/flag|map|logo|icon|symbol|diagram|coat_of_arms/i.test(src)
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
        `${q} food`
      )}&gsrlimit=4&prop=imageinfo&iiprop=url&iiurlwidth=700&format=json`
    );
    if (!res.ok) return undefined;
    const data = (await res.json()) as {
      query?: {
        pages?: Record<
          string,
          { imageinfo?: Array<{ thumburl?: string; url?: string }> }
        >;
      };
    };
    for (const page of Object.values(data.query?.pages || {})) {
      const info = page.imageinfo?.[0];
      const url = info?.thumburl || info?.url;
      if (
        url &&
        /\.(jpe?g|png|webp)(\?|$)/i.test(url) &&
        !/logo|icon|map|flag/i.test(url)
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
