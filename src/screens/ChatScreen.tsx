import React, { useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import * as WebBrowser from 'expo-web-browser';
import * as Haptics from 'expo-haptics';
import { Ionicons } from '@expo/vector-icons';
import {
  ChatMessage,
  LearnedTasteProfile,
  Recipe,
  UserPreferences,
} from '../types/recipe';
import { getT } from '../i18n/translations';
import {
  chatWithLlmWebSearch,
  DEFAULT_OPENAI_MODEL,
  isLlmConfigured,
} from '../services/llmRecipeService';
import { importRecipeFromUrl } from '../services/webRecipeService';
import { AppHeader } from '../components/AppHeader';
import { MenuCardFrame, OrnamentDivider } from '../components/CafeOrnaments';
import { RecipeCard } from '../components/RecipeCard';
import { COLORS, FONTS, SHADOW, SPACING } from '../theme/theme';

interface ChatScreenProps {
  messages: ChatMessage[];
  onSetMessages: (updater: (prev: ChatMessage[]) => ChatMessage[]) => void;
  preferences: UserPreferences;
  learnedTaste: LearnedTasteProfile;
  knownRecipes: Recipe[];
  savedIds: string[];
  likedIds: string[];
  onToggleLanguage: () => void;
  onOpenPreferences: () => void;
  onQuickSaveOpenAiKey: (apiKey: string) => void;
  onRecordChatAsk: (query: string, generated?: Recipe, memoryUpdate?: string) => void;
  onSelectRecipe: (recipe: Recipe) => void;
  onToggleSave: (recipe: Recipe) => void;
  onToggleLike: (recipe: Recipe) => void;
  onAddDiscoveredRecipes: (recipes: Recipe[]) => void;
  onSaveImportedRecipe: (recipe: Recipe) => void;
}

type MoodId = 'cafe' | 'cozy' | 'glow' | 'dinner';

interface MenuDish {
  titleEn: string;
  titleZh: string;
  noteEn: string;
  noteZh: string;
  timeEn: string;
  timeZh: string;
}

interface MenuSection {
  id: MoodId;
  tabEn: string;
  tabZh: string;
  headingEn: string;
  headingZh: string;
  subEn: string;
  subZh: string;
  items: MenuDish[];
}

const MENU_SECTIONS: MenuSection[] = [
  {
    id: 'cafe',
    tabEn: 'Café',
    tabZh: '饮品甜点',
    headingEn: 'CAFÉ & SWEETS',
    headingZh: '咖啡饮品与甜点',
    subEn: 'Handcrafted iced lattes, milk teas & light patisserie',
    subZh: '冰抹茶、手工奶茶与轻盈甜品',
    items: [
      {
        titleEn: 'Strawberry Matcha Cloud Latte',
        titleZh: '草莓抹茶云朵拿铁',
        noteEn: 'Fresh strawberry purée, chilled oat milk & whisked matcha',
        noteZh: '鲜打草莓果泥、冰燕麦奶与手打宇治抹茶',
        timeEn: '5 min',
        timeZh: '5分',
      },
      {
        titleEn: 'Brown Sugar Oat Milk Tea',
        titleZh: '黑糖燕麦鲜奶茶',
        noteEn: 'Slow-caramelized brown sugar syrup with Assam black tea',
        noteZh: '慢熬焦香黑糖浆搭配阿萨姆红茶与燕麦奶',
        timeEn: '8 min',
        timeZh: '8分',
      },
      {
        titleEn: 'Low-Cal Silky Tiramisu',
        titleZh: '低卡丝滑提拉米苏',
        noteEn: 'Espresso-dipped sponge with light whipped Greek yogurt cream',
        noteZh: '意式浓缩咖啡液、轻盈希腊酸奶乳酪与可可粉',
        timeEn: '15 min',
        timeZh: '15分',
      },
      {
        titleEn: 'Guava Iced Matcha',
        titleZh: '番石榴冰抹茶',
        noteEn: 'Bright pink guava nectar layered under ceremonial matcha',
        noteZh: '清甜粉红番石榴汁与清香冰抹茶分层特调',
        timeEn: '5 min',
        timeZh: '5分',
      },
    ],
  },
  {
    id: 'cozy',
    tabEn: 'Warm',
    tabZh: '暖胃治愈',
    headingEn: 'WARM COMFORT',
    headingZh: '暖胃治愈料理',
    subEn: 'Velvety pastas, soothing broths & warming drinks',
    subZh: '浓郁奶油意面、暖汤与经期暖饮',
    items: [
      {
        titleEn: 'Creamy Tomato Vodka Pasta',
        titleZh: '奶油番茄意面',
        noteEn: 'Caramelized tomato paste, garlic, light cream & parmesan',
        noteZh: '慢炒番茄膏、蒜香淡奶油与帕玛森芝士',
        timeEn: '15 min',
        timeZh: '15分',
      },
      {
        titleEn: 'Warm Ginger Brown Sugar Milk Tea',
        titleZh: '暖胃姜汁黑糖鲜奶茶',
        noteEn: 'Simmered fresh ginger slices, black tea & warm milk',
        noteZh: '现煮鲜姜片、醇厚红茶与温热鲜奶',
        timeEn: '10 min',
        timeZh: '10分',
      },
      {
        titleEn: 'Soft-Egg Miso Udon Soup',
        titleZh: '温泉蛋味噌乌冬面',
        noteEn: 'Chewy udon in savory white miso broth with jammy egg',
        noteZh: '弹滑乌冬面、鲜美滑口白味噌汤与溏心蛋',
        timeEn: '12 min',
        timeZh: '12分',
      },
      {
        titleEn: 'Honey Chamomile Oat Latte',
        titleZh: '蜂蜜洋甘菊燕麦拿铁',
        noteEn: 'Steeped chamomile blossoms, raw honey & steamed oat foam',
        noteZh: '现泡洋甘菊花茶、天然蜂蜜与绵密燕麦奶泡',
        timeEn: '6 min',
        timeZh: '6分',
      },
    ],
  },
  {
    id: 'glow',
    tabEn: 'Fresh',
    tabZh: '清爽轻食',
    headingEn: 'LIGHT & FRESH',
    headingZh: '清爽轻食碗',
    subEn: 'Bright market bowls, berries & guilt-free treats',
    subZh: '鲜嫩波奇饭、莓果杯与清爽茶饮',
    items: [
      {
        titleEn: 'Salmon Avocado Rice Bowl',
        titleZh: '牛油果三文鱼波奇饭',
        noteEn: 'Seared salmon, ripe avocado, cucumber & sesame soy glaze',
        noteZh: '嫩煎三文鱼、熟牛油果、脆黄瓜与芝麻酱汁',
        timeEn: '15 min',
        timeZh: '15分',
      },
      {
        titleEn: 'Greek Yogurt Berry Parfait Cup',
        titleZh: '希腊酸奶莓果杯',
        noteEn: 'Thick vanilla yogurt layered with berries & toasted oats',
        noteZh: '浓稠香草酸奶、新鲜莓果与烤脆燕麦',
        timeEn: '5 min',
        timeZh: '5分',
      },
      {
        titleEn: 'Matcha Yogurt Strawberry Bark',
        titleZh: '抹茶酸奶草莓脆片',
        noteEn: 'Chilled matcha yogurt bark studded with sliced strawberries',
        noteZh: '冷冻抹茶希腊酸奶脆片配新鲜草莓片',
        timeEn: '10 min',
        timeZh: '10分',
      },
      {
        titleEn: 'Honey Lemon Chia Iced Tea',
        titleZh: '蜂蜜柠檬奇亚籽冰茶',
        noteEn: 'Cold-brew green tea, fresh lemon juice & soaked chia',
        noteZh: '冷萃绿茶、鲜榨柠檬汁与饱腹奇亚籽',
        timeEn: '5 min',
        timeZh: '5分',
      },
    ],
  },
  {
    id: 'dinner',
    tabEn: 'Solo',
    tabZh: '快手一人食',
    headingEn: 'QUICK SOLO PLATES',
    headingZh: '十五分钟一人食',
    subEn: 'Effortless weeknight dishes crafted for one',
    subZh: '零压力、高颜值的日常快手正餐',
    items: [
      {
        titleEn: 'Easy 15-Min Pad Thai',
        titleZh: '15分钟泰式炒河粉',
        noteEn: 'Rice noodles tossed in tamarind lime glaze with crushed peanuts',
        noteZh: '酸甜罗望子青柠酱炒河粉配花生碎',
        timeEn: '15 min',
        timeZh: '15分',
      },
      {
        titleEn: 'Garlic Butter Parmesan Noodles',
        titleZh: '蒜香黄油帕玛森意面',
        noteEn: 'Golden toasted garlic butter, black pepper & aged cheese',
        noteZh: '焦香蒜片黄油、现磨黑胡椒与帕玛森芝士',
        timeEn: '12 min',
        timeZh: '12分',
      },
      {
        titleEn: 'Crispy Rice Paper Dumplings',
        titleZh: '脆皮米纸饺子',
        noteEn: 'Pan-crisped rice paper parcels with savory ginger dipping sauce',
        noteZh: '香煎酥脆米纸包馅配姜醋蘸料',
        timeEn: '15 min',
        timeZh: '15分',
      },
      {
        titleEn: 'Soft-Boiled Egg Avocado Toast',
        titleZh: '溏心蛋牛油果吐司',
        noteEn: 'Toasted sourdough, smashed lemon avocado & chili flakes',
        noteZh: '烤香欧包、青柠牛油果泥与流心蛋',
        timeEn: '8 min',
        timeZh: '8分',
      },
    ],
  },
];

function getTimeGreeting(isZh: boolean): string {
  return isZh ? '喵呜咖啡馆' : 'Meow Café';
}

export function ChatScreen({
  messages,
  onSetMessages,
  preferences,
  learnedTaste,
  knownRecipes,
  savedIds,
  likedIds,
  onToggleLanguage,
  onOpenPreferences,
  onQuickSaveOpenAiKey,
  onRecordChatAsk,
  onSelectRecipe,
  onToggleSave,
  onToggleLike,
  onAddDiscoveredRecipes,
  onSaveImportedRecipe,
}: ChatScreenProps) {
  const t = getT(preferences.language);
  const isZh = preferences.language === 'zh';
  const connected = isLlmConfigured(preferences);

  const [selectedMood, setSelectedMood] = useState<MoodId>('cafe');
  const [showConnectDrawer, setShowConnectDrawer] = useState(false);
  const [input, setInput] = useState('');
  const [tokenDraft, setTokenDraft] = useState('');
  const [loading, setLoading] = useState(false);
  const [importingUrl, setImportingUrl] = useState<string | null>(null);

  const scrollRef = useRef<React.ComponentRef<typeof ScrollView>>(null);

  const activeSection = useMemo(
    () => MENU_SECTIONS.find((m) => m.id === selectedMood) || MENU_SECTIONS[0],
    [selectedMood]
  );

  const handleConnect = () => {
    const trimmed = tokenDraft.trim();
    if (!trimmed) return;
    onQuickSaveOpenAiKey(trimmed);
    setTokenDraft('');
    setShowConnectDrawer(false);
  };

  const modelShort = (preferences.openaiModel || DEFAULT_OPENAI_MODEL)
    .split('/')
    .pop()
    ?.split(':')[0];

  const sendMessage = async (overrideText?: string) => {
    const text = (overrideText ?? input).trim();
    if (!text || loading) return;

    if (!connected) {
      setShowConnectDrawer(true);
      return;
    }

    if (Platform.OS !== 'web') {
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
    }

    const userMsg: ChatMessage = {
      id: `user-${Date.now()}`,
      role: 'user',
      text,
      timestamp: Date.now(),
    };

    const priorHistory = messages;
    const nextHistory = [...priorHistory, userMsg];
    onSetMessages(() => nextHistory);
    setInput('');
    setLoading(true);

    setTimeout(() => scrollRef.current?.scrollToEnd({ animated: true }), 80);

    try {
      const favoriteRecipes = knownRecipes.filter(
        (r) => likedIds.includes(r.id) || savedIds.includes(r.id)
      );
      const response = await chatWithLlmWebSearch(
        text,
        priorHistory,
        preferences,
        learnedTaste,
        favoriteRecipes
      );

      if (response.recipes.length > 0) {
        onAddDiscoveredRecipes(response.recipes);
      }
      onRecordChatAsk(text, response.recipes[0], response.memoryUpdate);

      const assistantMsg: ChatMessage = {
        id: `bot-${Date.now()}`,
        role: 'assistant',
        text: response.replyText,
        timestamp: Date.now(),
        recipes: response.recipes,
        webHits: response.webHits,
        suggestions: response.suggestions,
      };
      onSetMessages((prev) => [...prev, assistantMsg]);
    } catch (err) {
      onSetMessages((prev) => [
        ...prev,
        {
          id: `err-${Date.now()}`,
          role: 'assistant',
          text:
            err instanceof Error
              ? err.message
              : isZh
              ? 'OpenAI 请求失败，请检查 API Key 或网络后重试。'
              : 'OpenAI request failed. Check your API key or network and try again.',
          timestamp: Date.now(),
        },
      ]);
    } finally {
      setLoading(false);
      setTimeout(() => scrollRef.current?.scrollToEnd({ animated: true }), 120);
    }
  };

  const handleImportWebHit = async (url: string) => {
    setImportingUrl(url);
    try {
      const recipe = await importRecipeFromUrl(url);
      onSaveImportedRecipe(recipe);
      onSelectRecipe(recipe);
    } catch {
      await WebBrowser.openBrowserAsync(url);
    } finally {
      setImportingUrl(null);
    }
  };

  const hasConversation = messages.length > 0;

  return (
    <KeyboardAvoidingView
      style={styles.container}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      keyboardVerticalOffset={Platform.OS === 'ios' ? 60 : 0}
    >
      <ScrollView
        ref={scrollRef}
        style={styles.scroll}
        contentContainerStyle={styles.content}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
      >
        <AppHeader
          kicker={t.chatKicker}
          title={getTimeGreeting(isZh)}
          showPaw
          language={preferences.language}
          onToggleLanguage={onToggleLanguage}
          onOpenTaste={onOpenPreferences}
        />

        {/* Quiet Stationery AI Status Line */}
        <View style={styles.statusRow}>
          <TouchableOpacity
            style={styles.aiStatusBtn}
            onPress={() =>
              connected ? onOpenPreferences() : setShowConnectDrawer((v) => !v)
            }
            activeOpacity={0.8}
          >
            <View
              style={[
                styles.statusDot,
                { backgroundColor: connected ? COLORS.basil : COLORS.terracotta },
              ]}
            />
            <Text style={styles.aiStatusText}>
              {connected
                ? isZh
                  ? `AI 厨师就绪 · ${modelShort}`
                  : `Chef AI Ready · ${modelShort}`
                : isZh
                ? '连接 OpenAI API Key 开始'
                : 'Connect OpenAI API Key to Start'}
            </Text>
            <Ionicons
              name={
                connected
                  ? 'chevron-forward'
                  : showConnectDrawer
                  ? 'chevron-up'
                  : 'chevron-down'
              }
              size={12}
              color={COLORS.inkSecondary}
            />
          </TouchableOpacity>
        </View>

        {/* Collapsible Stationery Token Drawer */}
        {!connected && showConnectDrawer ? (
          <MenuCardFrame style={{ marginBottom: SPACING.md }}>
            <Text style={styles.setupTitle}>
              {isZh ? '连接 OpenAI API Key' : 'Connect OpenAI API Key'}
            </Text>
            <Text style={styles.setupSub}>
              {isZh
                ? '使用 GPT-6 Luna / Terra + 内置联网搜索生成和修改任意食谱。'
                : 'Uses GPT-6 Luna / Terra + built-in web search to generate and customize any recipe.'}
            </Text>
            <View style={styles.keyRow}>
              <TextInput
                style={styles.keyInput}
                placeholder="sk-proj-xxxxxxxxxxxxxxxx..."
                placeholderTextColor={COLORS.inkMuted}
                value={tokenDraft}
                onChangeText={setTokenDraft}
                autoCapitalize="none"
                autoCorrect={false}
                secureTextEntry
              />
              <TouchableOpacity
                style={[styles.connectBtn, !tokenDraft.trim() && { opacity: 0.45 }]}
                onPress={handleConnect}
                disabled={!tokenDraft.trim()}
              >
                <Text style={styles.connectBtnText}>{isZh ? '保存' : 'SAVE'}</Text>
              </TouchableOpacity>
            </View>
            <View style={styles.setupActions}>
              <TouchableOpacity
                style={styles.getKeyBtn}
                onPress={() =>
                  WebBrowser.openBrowserAsync('https://platform.openai.com/api-keys')
                }
              >
                <Ionicons name="key-outline" size={12} color={COLORS.terracotta} />
                <Text style={styles.getKeyText}>
                  {isZh ? '获取 OpenAI Key' : 'Get OpenAI Key'}
                </Text>
              </TouchableOpacity>
              <TouchableOpacity onPress={onOpenPreferences}>
                <Text style={styles.backendLink}>
                  {isZh ? '模型设置 →' : 'Model settings →'}
                </Text>
              </TouchableOpacity>
            </View>
          </MenuCardFrame>
        ) : null}

        {/* Authentic Parisian Brasserie Course Strip (all 4 fit cleanly with ◆ active diamonds) */}
        <View style={styles.courseRow}>
          {MENU_SECTIONS.map((sec) => {
            const active = sec.id === selectedMood;
            return (
              <TouchableOpacity
                key={sec.id}
                style={[styles.courseTab, active && styles.courseTabActive]}
                onPress={() => {
                  if (Platform.OS !== 'web') {
                    Haptics.selectionAsync().catch(() => {});
                  }
                  setSelectedMood(sec.id);
                  if (hasConversation) {
                    const first = sec.items[0];
                    sendMessage(isZh ? first.titleZh : first.titleEn);
                  }
                }}
                activeOpacity={0.75}
              >
                <Text
                  style={[
                    styles.courseTabText,
                    active && styles.courseTabTextActive,
                  ]}
                  numberOfLines={1}
                >
                  {active ? `◆ ${isZh ? sec.tabZh : sec.tabEn} ◆` : isZh ? sec.tabZh : sec.tabEn}
                </Text>
              </TouchableOpacity>
            );
          })}
        </View>

        {/* Double-Bordered Printed Brasserie Menu with Real Dot Leaders */}
        {!hasConversation ? (
          <MenuCardFrame style={styles.menuCard}>
            <Text style={styles.menuHeading}>
              {isZh ? activeSection.headingZh : activeSection.headingEn}
            </Text>
            <Text style={styles.menuSub}>
              {isZh ? activeSection.subZh : activeSection.subEn}
            </Text>
            <OrnamentDivider style={{ marginTop: 10, marginBottom: 10 }} />

            {activeSection.items.map((dish, idx) => {
              const title = isZh ? dish.titleZh : dish.titleEn;
              const note = isZh ? dish.noteZh : dish.noteEn;
              const time = isZh ? dish.timeZh : dish.timeEn;
              return (
                <TouchableOpacity
                  key={title}
                  style={[
                    styles.menuRow,
                    idx === activeSection.items.length - 1 && { marginBottom: 2 },
                  ]}
                  onPress={() => sendMessage(title)}
                  activeOpacity={0.72}
                >
                  <View style={styles.menuRowTop}>
                    <Text style={styles.menuDishTitle}>{title}</Text>
                    <View style={styles.dotLeader} />
                    <Text style={styles.menuDishTime}>{time}</Text>
                  </View>
                  <Text style={styles.menuDishNote}>{note}</Text>
                </TouchableOpacity>
              );
            })}
          </MenuCardFrame>
        ) : null}

        {/* Chat Thread */}
        {messages.map((msg) => (
          <View key={msg.id} style={styles.msgBlock}>
            <View
              style={
                msg.role === 'user' ? styles.userBubble : styles.botBubble
              }
            >
              <Text
                style={
                  msg.role === 'user'
                    ? styles.userBubbleText
                    : styles.botBubbleText
                }
              >
                {msg.text}
              </Text>
            </View>

            {msg.recipes && msg.recipes.length > 0 ? (
              <View style={styles.msgCards}>
                {msg.recipes.map((recipe) => (
                  <RecipeCard
                    key={recipe.id}
                    recipe={recipe}
                    language={preferences.language}
                    isSaved={savedIds.includes(recipe.id)}
                    isLiked={likedIds.includes(recipe.id)}
                    onPress={() => onSelectRecipe(recipe)}
                    onToggleSave={() => onToggleSave(recipe)}
                    onToggleLike={() => onToggleLike(recipe)}
                  />
                ))}
              </View>
            ) : null}

            {msg.webHits && msg.webHits.length > 0 ? (
              <View style={styles.webHitsCard}>
                <View style={styles.webHitsHeader}>
                  <Ionicons name="globe-outline" size={13} color={COLORS.inkSecondary} />
                  <Text style={styles.webHitsTitle}>{t.webSourcesFound}</Text>
                </View>
                {msg.webHits.map((hit, idx) => (
                  <View
                    key={`${hit.url}-${idx}`}
                    style={[
                      styles.webHitRow,
                      idx === msg.webHits!.length - 1 && { borderBottomWidth: 0 },
                    ]}
                  >
                    <View style={{ flex: 1 }}>
                      <Text style={styles.webHitTitle} numberOfLines={1}>
                        {hit.title}
                      </Text>
                      <Text style={styles.webHitDomain} numberOfLines={1}>
                        {hit.domain}
                      </Text>
                    </View>
                    <TouchableOpacity
                      style={styles.hitImportBtn}
                      onPress={() => handleImportWebHit(hit.url)}
                      disabled={importingUrl === hit.url}
                    >
                      {importingUrl === hit.url ? (
                        <ActivityIndicator size="small" color={COLORS.white} />
                      ) : (
                        <Text style={styles.hitImportText}>{t.importLink}</Text>
                      )}
                    </TouchableOpacity>
                    <TouchableOpacity
                      style={styles.hitOpenBtn}
                      onPress={() => WebBrowser.openBrowserAsync(hit.url)}
                    >
                      <Text style={styles.hitOpenText}>{t.openWeb}</Text>
                    </TouchableOpacity>
                  </View>
                ))}
              </View>
            ) : null}

            {msg.suggestions && msg.suggestions.length > 0 ? (
              <View style={styles.suggestionsRow}>
                {msg.suggestions.map((sug) => (
                  <TouchableOpacity
                    key={sug}
                    style={styles.sugChip}
                    onPress={() => sendMessage(sug)}
                  >
                    <Text style={styles.sugChipText}>{sug}</Text>
                  </TouchableOpacity>
                ))}
              </View>
            ) : null}
          </View>
        ))}

        {loading ? (
          <View style={styles.loadingBubble}>
            <ActivityIndicator size="small" color={COLORS.terracotta} />
            <Text style={styles.loadingText}>{t.chatSearching}</Text>
          </View>
        ) : null}
      </ScrollView>

      {/* Sharp Parisian Stationery Order Bar */}
      <View style={styles.composerOuter}>
        <View style={styles.composerBar}>
          {messages.length > 0 ? (
            <TouchableOpacity
              style={styles.clearChatBtn}
              onPress={() => onSetMessages(() => [])}
              hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
            >
              <Ionicons name="refresh-outline" size={16} color={COLORS.inkSecondary} />
            </TouchableOpacity>
          ) : null}
          <TextInput
            style={styles.composerInput}
            placeholder={t.chatPlaceholder}
            placeholderTextColor={COLORS.inkMuted}
            value={input}
            onChangeText={setInput}
            onSubmitEditing={() => sendMessage()}
            returnKeyType="send"
            editable={!loading}
          />
          <TouchableOpacity
            style={[
              styles.sendBtn,
              (!input.trim() || loading) && styles.sendBtnDisabled,
            ]}
            onPress={() => sendMessage()}
            disabled={!input.trim() || loading}
          >
            <Ionicons name="arrow-up" size={16} color={COLORS.surface} />
          </TouchableOpacity>
        </View>
      </View>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: COLORS.bg },
  scroll: { flex: 1 },
  content: { paddingHorizontal: SPACING.lg, paddingTop: SPACING.md, paddingBottom: 24 },
  statusRow: {
    alignItems: 'center',
    marginBottom: SPACING.md,
  },
  aiStatusBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.border,
  },
  statusDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
  },
  aiStatusText: {
    fontFamily: FONTS.serif,
    fontStyle: 'italic',
    fontSize: 12,
    color: COLORS.inkSecondary,
  },
  setupTitle: {
    fontFamily: FONTS.serif,
    fontSize: 16,
    fontWeight: '600',
    color: COLORS.ink,
    marginBottom: 4,
    textAlign: 'center',
  },
  setupSub: {
    fontSize: 12,
    color: COLORS.inkSecondary,
    lineHeight: 18,
    marginBottom: 10,
    textAlign: 'center',
  },
  keyRow: { flexDirection: 'row', gap: 8, marginBottom: 10 },
  keyInput: {
    flex: 1,
    backgroundColor: COLORS.bg,
    borderWidth: 1,
    borderColor: COLORS.ink,
    borderRadius: 2,
    paddingHorizontal: 11,
    paddingVertical: 8,
    fontSize: 13,
    color: COLORS.ink,
  },
  connectBtn: {
    backgroundColor: COLORS.terracotta,
    paddingHorizontal: 14,
    borderRadius: 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  connectBtnText: {
    color: COLORS.surface,
    fontSize: 11,
    fontWeight: '700',
    letterSpacing: 1.2,
  },
  setupActions: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  getKeyBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
  },
  getKeyText: { fontSize: 12, fontWeight: '700', color: COLORS.terracotta },
  backendLink: { fontSize: 12, fontWeight: '600', color: COLORS.inkSecondary },
  courseRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: SPACING.md,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.border,
  },
  courseTab: {
    flex: 1,
    alignItems: 'center',
    paddingBottom: 9,
    borderBottomWidth: 2,
    borderBottomColor: 'transparent',
  },
  courseTabActive: {
    borderBottomColor: COLORS.terracotta,
  },
  courseTabText: {
    fontFamily: FONTS.serif,
    fontSize: 13,
    fontWeight: '500',
    color: COLORS.inkMuted,
    letterSpacing: 0.4,
  },
  courseTabTextActive: {
    color: COLORS.terracotta,
    fontWeight: '700',
  },
  menuCard: {
    marginBottom: SPACING.md,
    ...SHADOW.card,
  },
  menuHeading: {
    fontFamily: FONTS.serif,
    fontSize: 17,
    fontWeight: '700',
    letterSpacing: 2.4,
    color: COLORS.ink,
    textAlign: 'center',
  },
  menuSub: {
    fontFamily: FONTS.serif,
    fontStyle: 'italic',
    fontSize: 12,
    color: COLORS.inkSecondary,
    textAlign: 'center',
    marginTop: 4,
  },
  menuRow: {
    paddingVertical: 9,
    marginBottom: 4,
  },
  menuRowTop: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    gap: 6,
  },
  menuDishTitle: {
    fontFamily: FONTS.serif,
    fontSize: 15,
    fontWeight: '700',
    color: COLORS.ink,
  },
  dotLeader: {
    flex: 1,
    height: 1,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.borderStrong,
    borderStyle: 'dotted',
    marginBottom: 4,
    opacity: 0.45,
  },
  menuDishTime: {
    fontFamily: FONTS.serif,
    fontStyle: 'italic',
    fontSize: 12,
    color: COLORS.terracotta,
  },
  menuDishNote: {
    fontFamily: FONTS.serif,
    fontStyle: 'italic',
    fontSize: 12,
    color: COLORS.inkMuted,
    marginTop: 3,
    lineHeight: 16,
  },
  msgBlock: { marginBottom: SPACING.md },
  botBubble: {
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderLeftWidth: 2.5,
    borderLeftColor: COLORS.roseGold,
    borderRadius: 2,
    padding: SPACING.md,
    marginBottom: SPACING.sm,
  },
  botBubbleText: { fontSize: 14, color: COLORS.ink, lineHeight: 21 },
  userBubble: {
    alignSelf: 'flex-end',
    maxWidth: '85%',
    backgroundColor: COLORS.terracotta,
    borderRadius: 2,
    paddingHorizontal: 14,
    paddingVertical: 10,
    marginBottom: SPACING.sm,
  },
  userBubbleText: { fontSize: 14, fontWeight: '600', color: COLORS.surface, lineHeight: 20 },
  msgCards: { marginTop: 4 },
  webHitsCard: {
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: 2,
    padding: SPACING.md,
    marginBottom: 8,
  },
  webHitsHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginBottom: 8,
  },
  webHitsTitle: {
    fontSize: 11,
    fontWeight: '700',
    letterSpacing: 1.0,
    textTransform: 'uppercase',
    color: COLORS.inkSecondary,
  },
  webHitRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingVertical: 8,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.border,
  },
  webHitTitle: { fontSize: 13, fontWeight: '600', color: COLORS.ink },
  webHitDomain: { fontSize: 11, color: COLORS.inkMuted, marginTop: 1 },
  hitImportBtn: {
    backgroundColor: COLORS.terracotta,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 2,
  },
  hitImportText: { color: COLORS.surface, fontSize: 11, fontWeight: '700' },
  hitOpenBtn: {
    backgroundColor: COLORS.bgWarm,
    borderWidth: 1,
    borderColor: COLORS.border,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 2,
  },
  hitOpenText: { color: COLORS.ink, fontSize: 11, fontWeight: '600' },
  suggestionsRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 4 },
  sugChip: {
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.terracotta,
    paddingHorizontal: 11,
    paddingVertical: 6,
    borderRadius: 2,
  },
  sugChipText: {
    fontFamily: FONTS.serif,
    fontSize: 12,
    fontWeight: '600',
    color: COLORS.terracotta,
  },
  loadingBubble: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: 2,
    padding: 12,
    alignSelf: 'flex-start',
  },
  loadingText: {
    fontFamily: FONTS.serif,
    fontStyle: 'italic',
    fontSize: 13,
    color: COLORS.inkSecondary,
  },
  composerOuter: {
    paddingHorizontal: SPACING.lg,
    paddingTop: 6,
    paddingBottom: 10,
    backgroundColor: COLORS.bg,
  },
  composerBar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 8,
    paddingVertical: 6,
    backgroundColor: COLORS.surface,
    borderWidth: 1.5,
    borderColor: COLORS.ink,
    borderRadius: 2,
  },
  clearChatBtn: {
    width: 32,
    height: 32,
    borderRadius: 2,
    backgroundColor: COLORS.bgWarm,
    alignItems: 'center',
    justifyContent: 'center',
  },
  composerInput: {
    flex: 1,
    paddingHorizontal: 8,
    paddingVertical: 7,
    fontFamily: FONTS.serif,
    fontSize: 14,
    color: COLORS.ink,
  },
  sendBtn: {
    width: 34,
    height: 34,
    borderRadius: 2,
    backgroundColor: COLORS.terracotta,
    borderWidth: 1,
    borderColor: COLORS.roseGold,
    alignItems: 'center',
    justifyContent: 'center',
  },
  sendBtnDisabled: { opacity: 0.4 },
});
