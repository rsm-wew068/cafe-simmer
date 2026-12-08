import { Language } from '../types/recipe';

export const TRANSLATIONS = {
  en: {
    appTitle: 'Simmer',
    tasteBtn: 'Taste',
    langToggle: '中文',

    // 4 Tabs
    tabChat: 'Ask',
    tabForYou: 'For You',
    tabCookbook: 'Cookbook',
    tabGroceries: 'Groceries',

    // Save vs Like
    saveBtn: 'Save',
    savedBtn: 'Saved',
    likeBtn: 'Like',
    likedBtn: 'Liked',
    saveTooltip: 'Saved to your Wish List',
    likeTooltip: 'Liked — For You learned your taste',

    // Chat / Ask Screen
    chatKicker: 'TODAY’S KITCHEN MENU',
    chatHeading: 'What would you like to make?',
    chatPlaceholder: 'Ask for any drink, pastry, or dish...',
    chatWelcome:
      'Craving an iced matcha, low-cal tiramisu, or a 15-min dinner? Tell me anything you want to make — or ask for easy swaps like oat milk or honey instead of sugar.',
    chatSearching: 'Finding recipes & checking web sources…',
    chatTryAsking: 'Popular Cravings:',
    chatPrompts: [
      'Strawberry matcha cloud latte',
      'Low-cal silky tiramisu',
      '15-min creamy spicy vodka pasta',
      'Salmon avocado rice bowl',
    ],
    webSourcesFound: 'Web Sources',
    importLink: 'Import',
    openWeb: 'Open',

    // For You Screen
    forYouKicker: 'CURATED FOR YOU',
    forYouHeading: 'Picked For You',
    forYouNoLikesTitle: 'Tell me your taste',
    forYouNoLikesSub:
      'Like recipes you loved — or ask for any craving — and your feed will adapt to your taste.',
    forYouLearnedTitle: 'Curated from your Likes',
    forYouRefreshWeb: 'Discover Fresh Recipes Online',
    forYouRefreshing: 'Curating new recipes for your taste…',
    forYouShowLess: 'Not for me',
    importUrlTitle: 'Import a Recipe Link',
    importUrlPlaceholder: 'Paste any recipe URL...',
    importBtn: 'Import',

    // Cookbook Screen
    cookbookKicker: 'RECIPE ARCHIVE',
    cookbookHeading: 'Cookbook',
    newRecipeBtn: 'New Recipe',
    subTabSaved: 'Saved',
    subTabLiked: 'Liked',
    subTabMade: 'Journal',
    subTabMine: 'Mine',
    emptySavedTitle: 'No saved recipes yet',
    emptySavedSub: 'Tap Save on any recipe to keep it here.',
    emptyLikedTitle: 'No favorites yet',
    emptyLikedSub:
      'Tap Like on recipes you made and loved — that’s how For You learns your taste.',
    emptyMadeTitle: 'Your kitchen journal is empty',
    emptyMadeSub:
      'Finish a dish in Cook Mode or tap Journal on any recipe, then add your own dish photo.',
    emptyMineTitle: 'No custom or edited recipes yet',
    emptyMineSub:
      'Customize any recipe in Chef Chat or tap "+ New Recipe" to jot down your own.',

    // Groceries Screen
    groceriesKicker: 'MARKET LIST',
    groceriesHeading: 'Groceries',
    groceriesLeft: 'left',
    groceriesAddBtn: 'Add',
    groceriesPlaceholder: 'Add item (e.g. strawberries, oat milk, matcha)...',
    clearChecked: 'Clear Checked',
    groceriesEmptyTitle: 'Your market bag is empty',
    groceriesEmptySub:
      'Open any recipe and tap "Add ingredients to Groceries" to organize your shopping list by aisle.',

    // Preferences & Learned Taste Modal
    prefsTitle: 'My Taste Diary',
    cancel: 'Cancel',
    save: 'Save',
    learnedSectionTitle: 'Learned From Your Likes',
    learnedSectionHint:
      'Automatically built from recipes you made & liked. Reset anytime.',
    resetLearned: 'Reset',
    noLearnedYet:
      'Like any recipe after you make it and your learned preferences will appear here.',
    skillLabel: 'Cooking Experience',
    timeLabel: 'Ideal Cook Time',
    dietaryLabel: 'Dietary Preferences',
    cuisinesLabel: 'Favorite Cuisines & Styles',
    avoidLabel: 'Ingredients to Avoid',
    avoidHint: 'Comma-separated (e.g. mushrooms, cilantro, peanuts)',
    backendSectionTitle: 'AI & Backend Settings',
    backendSectionHint:
      'Uses your OpenAI API key (gpt-6-luna / gpt-6.1-terra) + built-in web search.',

    // Recipe Detail, Editor & Cook Mode
    startCookMode: 'Start Cook Mode',
    ingredients: 'Ingredients',
    stepsOverview: 'Steps',
    addToGroceries: 'Add ingredients to Groceries',
    addedToGroceries: 'Added to Groceries',
    editWithChatBtn: 'Chat to Edit Recipe',
    editManualBtn: 'Edit',
    chatEditPlaceholder: 'e.g. No sugar — use honey instead? How much?',
    chatEditTitle: 'Ask Chef to Edit This Recipe',
    applyChanges: 'Applied to recipe',
    cookModeHeader: 'COOK MODE · SCREEN ON',
    finishCook: 'Finish & Mark Cooked',
    nextStep: 'Next Step',
    backStep: 'Back',
    dishComplete: 'Dish Complete',
    didYouLikeIt: 'Did you like how it turned out?',
    yesLikeIt: 'Yes, I liked it',
    backToApp: 'Done',
    beginnerTipTitle: 'Cooking Tip',
  },
  zh: {
    appTitle: 'Simmer 小火',
    tasteBtn: '口味',
    langToggle: 'EN',

    // 4 Tabs
    tabChat: '问厨师',
    tabForYou: '推荐',
    tabCookbook: '菜谱本',
    tabGroceries: '购物单',

    // Save vs Like
    saveBtn: '收藏',
    savedBtn: '已收藏',
    likeBtn: '喜欢',
    likedBtn: '已喜欢',
    saveTooltip: '已收藏到菜谱本',
    likeTooltip: '已收藏喜欢，推荐页越来越懂你',

    // Chat / Ask Screen
    chatKicker: '今日厨房菜单',
    chatHeading: '今天想做什么好吃的？',
    chatPlaceholder: '输入想做的饮品、甜点或家常菜…',
    chatWelcome:
      '想做冰抹茶、低卡丝滑提拉米苏，还是15分钟一人食？直接告诉我，也可以随时让我帮你换燕麦奶、减糖或替换食材。',
    chatSearching: '正在为你定制食谱并检索全网灵感…',
    chatTryAsking: '热门灵感：',
    chatPrompts: [
      '草莓抹茶云朵拿铁',
      '低卡丝滑提拉米苏',
      '15分钟番茄奶油意面',
      '牛油果三文鱼波奇饭',
    ],
    webSourcesFound: '参考网页来源',
    importLink: '导入',
    openWeb: '打开',

    // For You Screen
    forYouKicker: '为你定制的美味灵感',
    forYouHeading: '猜你喜欢',
    forYouNoLikesTitle: '告诉我你的口味偏好',
    forYouNoLikesSub:
      '聊过想吃什么，或点一下喜欢，这里就会自动为你策展新食谱。',
    forYouLearnedTitle: '根据你点过的喜欢学习',
    forYouRefreshWeb: '联网发现更多食谱',
    forYouRefreshing: '正在按你的口味策展新食谱…',
    forYouShowLess: '不感兴趣',
    importUrlTitle: '粘贴网页链接导入',
    importUrlPlaceholder: '粘贴任意菜谱网址…',
    importBtn: '导入',

    // Cookbook Screen
    cookbookKicker: '我的美食手账',
    cookbookHeading: '菜谱本',
    newRecipeBtn: '写菜谱',
    subTabSaved: '已收藏',
    subTabLiked: '喜欢',
    subTabMade: '记录',
    subTabMine: '自建',
    emptySavedTitle: '还没有收藏的菜谱',
    emptySavedSub: '看到喜欢的食谱点一下收藏，就会保存在这里。',
    emptyLikedTitle: '还没有点过喜欢',
    emptyLikedSub: '做好且觉得好吃的点一下喜欢，推荐页就会越懂你。',
    emptyMadeTitle: '还没有烹饪记录',
    emptyMadeSub: '在烹饪模式完成一道菜，或点一下「记录」，即可上传你自己的成品照。',
    emptyMineTitle: '还没有修改或自建的菜谱',
    emptyMineSub: '在任意菜谱里通过对话调整甜度或食材，或点「写菜谱」记录独家配方。',

    // Groceries Screen
    groceriesKicker: '买菜小清单',
    groceriesHeading: '购物单',
    groceriesLeft: '项待买',
    groceriesAddBtn: '添加',
    groceriesPlaceholder: '添加待买食材（如：草莓、燕麦奶、抹茶粉）…',
    clearChecked: '清除已买',
    groceriesEmptyTitle: '买菜袋子还是空的',
    groceriesEmptySub: '在任意菜谱页点击「把食材加入购物单」，会自动按超市分区整理好。',

    // Preferences & Learned Taste Modal
    prefsTitle: '我的口味日记',
    cancel: '取消',
    save: '保存',
    learnedSectionTitle: '从你的喜欢中学到的口味',
    learnedSectionHint: '由你做过并点赞的菜谱自动学习，可随时重置。',
    resetLearned: '重置',
    noLearnedYet: '做过喜欢的菜并点喜欢后，这里就会显示学到的口味记忆。',
    skillLabel: '烹饪经验',
    timeLabel: '理想做菜时长',
    dietaryLabel: '饮食偏好',
    cuisinesLabel: '喜欢的菜系与风格',
    avoidLabel: '忌口 / 不想看到的食材',
    avoidHint: '用逗号分隔（如：香菜, 蘑菇, 花生）',
    backendSectionTitle: 'AI 与后端设置',
    backendSectionHint: '使用你的 OpenAI API Key (gpt-6-luna / gpt-6.1-terra) + 内置联网搜索。',

    // Recipe Detail, Editor & Cook Mode
    startCookMode: '开始烹饪模式',
    ingredients: '所需食材',
    stepsOverview: '制作步骤',
    addToGroceries: '将食材加入购物单',
    addedToGroceries: '已加入购物单',
    editWithChatBtn: '对话改菜谱',
    editManualBtn: '编辑',
    chatEditPlaceholder: '例如：没有白糖能换蜂蜜吗？要放多少？',
    chatEditTitle: '和厨师对话修改这道菜谱',
    applyChanges: '已自动更新到菜谱',
    cookModeHeader: '烹饪模式 · 屏幕常亮',
    finishCook: '完成并打卡',
    nextStep: '下一步',
    backStep: '上一步',
    dishComplete: '大功告成',
    didYouLikeIt: '这道菜做得好吃吗？',
    yesLikeIt: '好吃，点个喜欢',
    backToApp: '完成',
    beginnerTipTitle: '烹饪小贴士',
  },
} as const;

export function getT(lang: Language) {
  return TRANSLATIONS[lang] || TRANSLATIONS.en;
}
