import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  AppState,
  Image,
  KeyboardAvoidingView,
  Modal,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useKeepAwake } from 'expo-keep-awake';
import * as Haptics from 'expo-haptics';
import * as ImagePicker from 'expo-image-picker';
import * as Notifications from 'expo-notifications';
import { Ionicons } from '@expo/vector-icons';
import { CookCoachMessage, Language, Recipe, UserPreferences } from '../types/recipe';
import { buildInlineStepSegments, detectAllTimersFromText } from '../data/cookingGlossary';
import { askCookCoachWithPhoto } from '../services/llmRecipeService';
import { getT } from '../i18n/translations';
import { COLORS, RADIUS, SPACING } from '../theme/theme';

if (Platform.OS !== 'web') {
  Notifications.setNotificationHandler({
    handleNotification: async () => ({
      shouldShowBanner: true,
      shouldShowList: true,
      shouldPlaySound: true,
      shouldSetBadge: false,
    }),
  });
}

interface CookModeModalProps {
  recipe: Recipe | null;
  preferences: UserPreferences;
  language: Language;
  isLiked: boolean;
  onClose: () => void;
  onMarkCooked: (recipe: Recipe) => void;
  onToggleLike: (recipe: Recipe) => void;
  onUpdateJournalPhoto?: (recipeId: string, photoUri: string) => void;
  onSaveKitchenMemory?: (note: string) => void;
  onPatchRecipeStep?: (recipe: Recipe, stepIndex: number, newInstruction: string) => void;
}

function formatTime(totalSeconds: number): string {
  const hrs = Math.floor(totalSeconds / 3600);
  const mins = Math.floor((totalSeconds % 3600) / 60);
  const secs = totalSeconds % 60;
  if (hrs > 0) {
    return `${hrs}:${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
  }
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

function KeepAwakeHelper() {
  useKeepAwake();
  return null;
}

export function CookModeModal({
  recipe,
  preferences,
  language,
  isLiked,
  onClose,
  onMarkCooked,
  onToggleLike,
  onUpdateJournalPhoto,
  onSaveKitchenMemory,
  onPatchRecipeStep,
}: CookModeModalProps) {
  const t = getT(language);
  const isZh = language === 'zh';
  const [stepIdx, setStepIdx] = useState(0);
  const [showIngredients, setShowIngredients] = useState(false);
  const [finished, setFinished] = useState(false);
  const [finishedPhotoUri, setFinishedPhotoUri] = useState<string | null>(null);

  // Live Multimodal Photo Coach state
  const [showCoach, setShowCoach] = useState(false);
  const [coachMessages, setCoachMessages] = useState<CookCoachMessage[]>([]);
  const [coachInput, setCoachInput] = useState('');
  const [pendingPhoto, setPendingPhoto] = useState<string | null>(null);
  const [coachLoading, setCoachLoading] = useState(false);
  const coachScrollRef = useRef<React.ComponentRef<typeof ScrollView>>(null);

  const [timerRemaining, setTimerRemaining] = useState<number>(0);
  const [timerInitial, setTimerInitial] = useState<number>(0);
  const [timerLabelActive, setTimerLabelActive] = useState<string>('');
  const [timerRunning, setTimerRunning] = useState(false);
  const [timerDone, setTimerDone] = useState(false);

  const endTimeMsRef = useRef<number | null>(null);
  const scheduledNotifIdRef = useRef<string | null>(null);
  const alertedFinishRef = useRef<boolean>(false);

  const currentStep = recipe?.steps[stepIdx];
  const detectedTimers = currentStep
    ? detectAllTimersFromText(currentStep.instruction)
    : [];
  const stepSegments =
    currentStep && recipe
      ? buildInlineStepSegments(currentStep.instruction, recipe.ingredients)
      : [];

  const cancelScheduledTimerNotification = useCallback(async () => {
    const id = scheduledNotifIdRef.current;
    scheduledNotifIdRef.current = null;
    if (id && Platform.OS !== 'web') {
      try {
        await Notifications.cancelScheduledNotificationAsync(id);
      } catch {
        // ignore if already fired or cancelled
      }
    }
  }, []);

  const scheduleTimerNotification = useCallback(
    async (seconds: number, label: string) => {
      if (Platform.OS === 'web' || seconds < 1) return;
      await cancelScheduledTimerNotification();
      try {
        const existing = await Notifications.getPermissionsAsync();
        let status = existing.status;
        if (status !== 'granted') {
          const asked = await Notifications.requestPermissionsAsync();
          status = asked.status;
        }
        if (status !== 'granted') return;

        const notifId = await Notifications.scheduleNotificationAsync({
          content: {
            title: isZh ? 'Meow Café · 计时结束！' : 'Meow Café · Timer Done!',
            body: isZh
              ? `${recipe?.title || ''}（${label || '厨房计时器'}）时间到了！`
              : `${recipe?.title || ''} (${label || 'Kitchen Timer'}) is ready!`,
            sound: 'default',
          },
          trigger: {
            type: Notifications.SchedulableTriggerInputTypes.TIME_INTERVAL,
            seconds: Math.max(1, Math.round(seconds)),
            repeats: false,
          },
        });
        scheduledNotifIdRef.current = notifId;
      } catch {
        // graceful no-op if notifications unavailable
      }
    },
    [cancelScheduledTimerNotification, isZh, recipe?.title]
  );

  const triggerTimerFinishedFeedback = useCallback(() => {
    if (alertedFinishRef.current) return;
    alertedFinishRef.current = true;
    scheduledNotifIdRef.current = null;
    if (Platform.OS !== 'web') {
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
      setTimeout(() => {
        Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
      }, 240);
      setTimeout(() => {
        Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
      }, 480);
    }
    Alert.alert(
      isZh ? '计时结束！' : 'Timer Done!',
      isZh
        ? `${recipe?.title || ''} · ${timerLabelActive || '当前步骤'}时间到了。`
        : `${recipe?.title || ''} · ${timerLabelActive || 'Step timer'} is finished.`
    );
  }, [isZh, recipe?.title, timerLabelActive]);

  useEffect(() => {
    if (recipe) {
      setStepIdx(0);
      setFinished(false);
      setFinishedPhotoUri(null);
      setShowIngredients(false);
      setShowCoach(false);
      setCoachMessages([]);
      setPendingPhoto(null);
      setCoachInput('');
    } else {
      endTimeMsRef.current = null;
      cancelScheduledTimerNotification();
    }
  }, [recipe?.id, cancelScheduledTimerNotification]);

  useEffect(() => {
    return () => {
      endTimeMsRef.current = null;
      cancelScheduledTimerNotification();
    };
  }, [cancelScheduledTimerNotification]);

  useEffect(() => {
    endTimeMsRef.current = null;
    alertedFinishRef.current = false;
    cancelScheduledTimerNotification();
    const primaryDetected = currentStep
      ? detectAllTimersFromText(currentStep.instruction)[0]
      : undefined;
    const secs =
      currentStep?.timerSeconds && currentStep.timerSeconds > 0
        ? currentStep.timerSeconds
        : primaryDetected?.timerSeconds ?? 0;
    const lbl =
      currentStep?.timerLabel ||
      primaryDetected?.timerLabel ||
      (isZh ? '厨房计时器' : 'Kitchen Timer');
    setTimerInitial(secs);
    setTimerRemaining(secs);
    setTimerLabelActive(lbl);
    setTimerRunning(false);
    setTimerDone(false);
  }, [stepIdx, recipe?.id, isZh, cancelScheduledTimerNotification]);

  // Wall-clock accurate countdown (survives app backgrounding & screen lock)
  useEffect(() => {
    if (!timerRunning) return;

    const syncRemaining = () => {
      if (!endTimeMsRef.current) return;
      const left = Math.max(0, Math.ceil((endTimeMsRef.current - Date.now()) / 1000));
      setTimerRemaining(left);
      if (left <= 0) {
        endTimeMsRef.current = null;
        setTimerRunning(false);
        setTimerDone(true);
        triggerTimerFinishedFeedback();
      }
    };

    syncRemaining();
    const id = setInterval(syncRemaining, 500);
    const appSub = AppState.addEventListener('change', (state) => {
      if (state === 'active') syncRemaining();
    });

    return () => {
      clearInterval(id);
      appSub.remove();
    };
  }, [timerRunning, triggerTimerFinishedFeedback]);

  if (!recipe) return null;

  const totalSteps = recipe.steps.length;
  const progressPct = ((stepIdx + 1) / totalSteps) * 100;

  const beginCountdown = (seconds: number, label: string) => {
    if (seconds <= 0) return;
    alertedFinishRef.current = false;
    endTimeMsRef.current = Date.now() + seconds * 1000;
    setTimerRemaining(seconds);
    setTimerDone(false);
    setTimerRunning(true);
    scheduleTimerNotification(seconds, label);
  };

  const pauseCountdown = () => {
    if (endTimeMsRef.current) {
      const left = Math.max(0, Math.ceil((endTimeMsRef.current - Date.now()) / 1000));
      setTimerRemaining(left);
    }
    endTimeMsRef.current = null;
    setTimerRunning(false);
    cancelScheduledTimerNotification();
  };

  const resetCountdown = () => {
    endTimeMsRef.current = null;
    alertedFinishRef.current = false;
    setTimerRunning(false);
    setTimerDone(false);
    setTimerRemaining(timerInitial);
    cancelScheduledTimerNotification();
  };

  const startQuickTimer = (seconds: number, label?: string, autoStart = true) => {
    const nextLabel = label || timerLabelActive || (isZh ? '厨房计时器' : 'Kitchen Timer');
    setTimerInitial(seconds);
    setTimerLabelActive(nextLabel);
    if (autoStart) {
      beginCountdown(seconds, nextLabel);
    } else {
      endTimeMsRef.current = null;
      alertedFinishRef.current = false;
      setTimerRemaining(seconds);
      setTimerDone(false);
      setTimerRunning(false);
      cancelScheduledTimerNotification();
    }
  };

  const handleCloseModal = () => {
    endTimeMsRef.current = null;
    setTimerRunning(false);
    cancelScheduledTimerNotification();
    onClose();
  };

  const pickCoachPhoto = async (source: 'camera' | 'library') => {
    try {
      if (source === 'camera') {
        const perm = await ImagePicker.requestCameraPermissionsAsync();
        if (!perm.granted) {
          Alert.alert(
            isZh ? '需要相机权限' : 'Camera Permission Needed',
            isZh
              ? '请在 iPhone 设置中允许 Meow Café 使用相机拍照。'
              : 'Enable Camera access for Meow Café in iPhone Settings to snap dish photos.'
          );
          return;
        }
        const res = await ImagePicker.launchCameraAsync({
          mediaTypes: ['images'],
          quality: 0.45,
          base64: true,
        });
        if (!res.canceled && res.assets?.[0]?.base64) {
          setPendingPhoto(`data:image/jpeg;base64,${res.assets[0].base64}`);
        }
      } else {
        const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
        if (!perm.granted) {
          Alert.alert(
            isZh ? '需要相册权限' : 'Photos Permission Needed',
            isZh
              ? '请在 iPhone 设置中允许 Meow Café 访问照片。'
              : 'Enable Photos access for Meow Café in iPhone Settings.'
          );
          return;
        }
        const res = await ImagePicker.launchImageLibraryAsync({
          mediaTypes: ['images'],
          quality: 0.45,
          base64: true,
        });
        if (!res.canceled && res.assets?.[0]?.base64) {
          setPendingPhoto(`data:image/jpeg;base64,${res.assets[0].base64}`);
        }
      }
    } catch {
      // ignore cancelled picker errors
    }
  };

  const sendCoachMessage = async (overrideText?: string) => {
    if (!recipe || coachLoading) return;
    const text = (overrideText ?? coachInput).trim();
    const photo = pendingPhoto || undefined;
    if (!text && !photo) return;

    const userMsg: CookCoachMessage = {
      id: `cc-u-${Date.now()}`,
      role: 'user',
      text: text || (isZh ? '帮我看看现在的状态' : 'How does this look right now?'),
      imageDataUrl: photo,
      timestamp: Date.now(),
    };
    const priorHistory = coachMessages;
    setCoachMessages((prev) => [...prev, userMsg]);
    setCoachInput('');
    setPendingPhoto(null);
    setCoachLoading(true);
    setTimeout(() => coachScrollRef.current?.scrollToEnd({ animated: true }), 80);

    try {
      const res = await askCookCoachWithPhoto(
        recipe,
        stepIdx,
        text,
        photo,
        priorHistory,
        preferences
      );
      if (res.memoryUpdate && onSaveKitchenMemory) {
        onSaveKitchenMemory(res.memoryUpdate);
      }
      const botMsg: CookCoachMessage = {
        id: `cc-a-${Date.now()}`,
        role: 'assistant',
        text: res.replyText,
        status: res.status,
        suggestedTimer: res.suggestedTimer,
        recipeStepPatch: res.recipeStepPatch,
        timestamp: Date.now(),
      };
      setCoachMessages((prev) => [...prev, botMsg]);
    } catch (err) {
      setCoachMessages((prev) => [
        ...prev,
        {
          id: `cc-e-${Date.now()}`,
          role: 'assistant',
          text:
            err instanceof Error
              ? err.message
              : isZh
              ? '检查失败，请确认 OpenAI API Key 或网络后重试。'
              : 'Could not check photo right now. Check your OpenAI API key or network.',
          timestamp: Date.now(),
        },
      ]);
    } finally {
      setCoachLoading(false);
      setTimeout(() => coachScrollRef.current?.scrollToEnd({ animated: true }), 120);
    }
  };

  const handleNext = () => {
    if (Platform.OS !== 'web') {
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
    }
    if (stepIdx < totalSteps - 1) {
      setStepIdx((i) => i + 1);
    } else {
      endTimeMsRef.current = null;
      setTimerRunning(false);
      cancelScheduledTimerNotification();
      setFinished(true);
      onMarkCooked(recipe);
      if (Platform.OS !== 'web') {
        Haptics.notificationAsync(
          Haptics.NotificationFeedbackType.Success
        ).catch(() => {});
      }
    }
  };

  return (
    <Modal visible={Boolean(recipe)} animationType="slide">
      <KeepAwakeHelper />
      <SafeAreaView style={styles.safe} edges={['top', 'bottom']}>
        <View style={styles.header}>
          <TouchableOpacity onPress={handleCloseModal} style={styles.closeBtn}>
            <Ionicons name="close" size={22} color={COLORS.white} />
          </TouchableOpacity>
          <View style={styles.headerCenter}>
            <Text style={styles.headerLabel}>{t.cookModeHeader}</Text>
            <Text style={styles.headerTitle} numberOfLines={1}>
              {recipe.title}
            </Text>
          </View>
          <TouchableOpacity
            onPress={() => setShowIngredients((v) => !v)}
            style={[styles.ingToggle, showIngredients && styles.ingToggleActive]}
          >
            <Ionicons
              name="list"
              size={18}
              color={showIngredients ? COLORS.ink : COLORS.white}
            />
          </TouchableOpacity>
        </View>

        <View style={styles.progressTrack}>
          <View style={[styles.progressFill, { width: `${progressPct}%` }]} />
        </View>

        {showIngredients ? (
          <View style={styles.ingDrawer}>
            <Text style={styles.ingDrawerTitle}>{t.ingredients}</Text>
            <ScrollView style={{ maxHeight: 170 }}>
              {recipe.ingredients.map((ing, i) => (
                <Text key={i} style={styles.ingDrawerItem}>
                  •{' '}
                  {ing.amount ? (
                    <Text style={styles.ingDrawerAmt}>{ing.amount} </Text>
                  ) : null}
                  <Text style={{ fontWeight: '700' }}>{ing.name}</Text>
                </Text>
              ))}
            </ScrollView>
          </View>
        ) : null}

        {finished ? (
          <View style={styles.celebrateWrap}>
            {finishedPhotoUri ? (
              <Image
                source={{ uri: finishedPhotoUri }}
                style={{
                  width: 170,
                  height: 170,
                  borderRadius: RADIUS.lg,
                  borderWidth: 2,
                  borderColor: COLORS.roseGold,
                  marginBottom: SPACING.md,
                }}
                resizeMode="cover"
              />
            ) : (
              <View style={{ marginBottom: SPACING.md }}>
                <Ionicons name="checkmark-circle-outline" size={64} color={COLORS.roseGold} />
              </View>
            )}
            <Text style={styles.celebrateTitle}>{t.dishComplete}</Text>
            <Text style={styles.celebrateSub}>
              {recipe.title} — {t.didYouLikeIt}
            </Text>
            {onUpdateJournalPhoto ? (
              <TouchableOpacity
                style={[
                  styles.doneBtn,
                  {
                    flexDirection: 'row',
                    alignItems: 'center',
                    gap: 8,
                    backgroundColor: 'rgba(197, 160, 89, 0.25)',
                    borderWidth: 1,
                    borderColor: COLORS.roseGold,
                    marginBottom: 12,
                  },
                ]}
                onPress={() => {
                  const pickFinish = async (src: 'camera' | 'library') => {
                    try {
                      const perm =
                        src === 'camera'
                          ? await ImagePicker.requestCameraPermissionsAsync()
                          : await ImagePicker.requestMediaLibraryPermissionsAsync();
                      if (!perm.granted) return;
                      const res =
                        src === 'camera'
                          ? await ImagePicker.launchCameraAsync({
                              mediaTypes: ['images'],
                              quality: 0.45,
                              base64: true,
                            })
                          : await ImagePicker.launchImageLibraryAsync({
                              mediaTypes: ['images'],
                              quality: 0.45,
                              base64: true,
                            });
                      if (!res.canceled && res.assets?.[0]?.base64) {
                        const uri = `data:image/jpeg;base64,${res.assets[0].base64}`;
                        setFinishedPhotoUri(uri);
                        onUpdateJournalPhoto(recipe.id, uri);
                      }
                    } catch {
                      // ignore
                    }
                  };
                  if (Platform.OS === 'web') {
                    pickFinish('library');
                  } else {
                    Alert.alert(
                      isZh ? '上传成品照到记录' : 'Add Dish Photo to Journal',
                      isZh
                        ? '这张照片会显示在你的菜谱本「记录」卡片上'
                        : 'This photo will appear on your Cookbook Journal card',
                      [
                        { text: isZh ? '拍照' : 'Take Photo', onPress: () => pickFinish('camera') },
                        { text: isZh ? '从相册选择' : 'Choose from Library', onPress: () => pickFinish('library') },
                        { text: isZh ? '取消' : 'Cancel', style: 'cancel' },
                      ]
                    );
                  }
                }}
              >
                <Ionicons name="camera-outline" size={18} color={COLORS.roseGold} />
                <Text style={[styles.doneBtnText, { color: COLORS.roseGold }]}>
                  {finishedPhotoUri
                    ? isZh
                      ? '更换成品照'
                      : 'Change Dish Photo'
                    : isZh
                    ? '上传成品照存入记录'
                    : 'Add Dish Photo to Journal'}
                </Text>
              </TouchableOpacity>
            ) : null}
            <TouchableOpacity
              style={[
                styles.doneBtn,
                {
                  flexDirection: 'row',
                  alignItems: 'center',
                  gap: 8,
                  backgroundColor: isLiked ? COLORS.danger : 'rgba(255,255,255,0.14)',
                  marginBottom: 12,
                },
              ]}
              onPress={() => onToggleLike(recipe)}
            >
              <Ionicons
                name={isLiked ? 'heart' : 'heart-outline'}
                size={18}
                color={COLORS.white}
              />
              <Text style={styles.doneBtnText}>
                {isLiked ? t.likedBtn : t.yesLikeIt}
              </Text>
            </TouchableOpacity>
            <TouchableOpacity style={styles.doneBtn} onPress={handleCloseModal}>
              <Text style={styles.doneBtnText}>{t.backToApp}</Text>
            </TouchableOpacity>
          </View>
        ) : (
          <ScrollView
            style={styles.body}
            contentContainerStyle={styles.bodyContent}
            showsVerticalScrollIndicator={false}
          >
            <Text style={styles.stepCounter}>
              {isZh ? `第 ${stepIdx + 1} / ${totalSteps} 步` : `STEP ${stepIdx + 1} / ${totalSteps}`}
            </Text>

            <View style={styles.stepCard}>
              <Text style={styles.stepInstruction}>
                {stepSegments.length > 0
                  ? stepSegments.map((seg, i) =>
                      seg.isAmount ? (
                        <Text key={i} style={styles.inlineAmtText}>
                          {seg.text}
                        </Text>
                      ) : (
                        <Text key={i}>{seg.text}</Text>
                      )
                    )
                  : currentStep?.instruction}
              </Text>
            </View>

            <View style={styles.timerCard}>
              <View style={styles.timerTopRow}>
                <View style={styles.timerTitleRow}>
                  <Ionicons
                    name="timer-outline"
                    size={20}
                    color={timerDone ? COLORS.basil : COLORS.saffron}
                  />
                  <Text style={styles.timerTitle}>
                    {timerLabelActive || (isZh ? '厨房计时器' : 'Kitchen Timer')}
                  </Text>
                </View>
                {timerDone ? (
                  <View style={styles.doneBadge}>
                    <Text style={styles.doneBadgeText}>{isZh ? '完成!' : 'DONE!'}</Text>
                  </View>
                ) : null}
              </View>

              {timerInitial > 0 ? (
                <>
                  <View style={styles.timerMainRow}>
                    <Text
                      style={[
                        styles.timerDigits,
                        timerDone && { color: COLORS.basil },
                      ]}
                    >
                      {formatTime(timerRemaining)}
                    </Text>
                    <View style={styles.timerBtns}>
                      <TouchableOpacity
                        style={[
                          styles.timerPrimaryBtn,
                          timerRunning && { backgroundColor: COLORS.saffron },
                        ]}
                        onPress={() => {
                          if (timerRunning) {
                            pauseCountdown();
                          } else {
                            const secsToRun = timerRemaining === 0 ? timerInitial : timerRemaining;
                            beginCountdown(secsToRun, timerLabelActive);
                          }
                        }}
                      >
                        <Ionicons
                          name={timerRunning ? 'pause' : 'play'}
                          size={18}
                          color={COLORS.white}
                        />
                        <Text style={styles.timerPrimaryText}>
                          {timerRunning
                            ? isZh
                              ? '暂停'
                              : 'Pause'
                            : isZh
                            ? '开始'
                            : 'Start'}
                        </Text>
                      </TouchableOpacity>

                      <TouchableOpacity
                        style={styles.timerResetBtn}
                        onPress={resetCountdown}
                      >
                        <Ionicons name="refresh" size={18} color="#E6DDD3" />
                      </TouchableOpacity>
                    </View>
                  </View>

                  {detectedTimers.length > 1 ? (
                    <View style={[styles.quickTimersRow, { marginTop: SPACING.sm }]}>
                      <Text style={styles.quickTimerHint}>
                        {isZh ? '本步其他时长:' : 'Other times:'}
                      </Text>
                      <View style={styles.quickTimerBtns}>
                        {detectedTimers.slice(0, 3).map((dt) => {
                          const selected = timerInitial === dt.timerSeconds;
                          return (
                            <TouchableOpacity
                              key={dt.timerSeconds}
                              style={[
                                styles.quickTimerPill,
                                selected && { backgroundColor: COLORS.terracotta },
                              ]}
                              onPress={() =>
                                startQuickTimer(dt.timerSeconds, dt.timerLabel, false)
                              }
                            >
                              <Text style={styles.quickTimerPillText}>
                                {dt.timerLabel}
                              </Text>
                            </TouchableOpacity>
                          );
                        })}
                      </View>
                    </View>
                  ) : null}
                </>
              ) : (
                <View style={styles.quickTimersRow}>
                  <Text style={styles.quickTimerHint}>
                    {isZh ? '快捷计时:' : 'Quick timer:'}
                  </Text>
                  <View style={styles.quickTimerBtns}>
                    {[
                      { lbl: '+1m', s: 60 },
                      { lbl: '+3m', s: 180 },
                      { lbl: '+5m', s: 300 },
                    ].map((opt) => (
                      <TouchableOpacity
                        key={opt.lbl}
                        style={styles.quickTimerPill}
                        onPress={() => startQuickTimer(opt.s, opt.lbl, true)}
                      >
                        <Text style={styles.quickTimerPillText}>{opt.lbl}</Text>
                      </TouchableOpacity>
                    ))}
                  </View>
                </View>
              )}
            </View>

            {/* Live Multimodal Photo Coach Entry Button */}
            <TouchableOpacity
              style={styles.coachLaunchBtn}
              onPress={() => setShowCoach(true)}
              activeOpacity={0.85}
            >
              <View style={styles.coachLaunchLeft}>
                <Ionicons name="camera-outline" size={20} color={COLORS.roseGold} />
                <View style={{ flex: 1 }}>
                  <Text style={styles.coachLaunchTitle}>
                    {isZh ? '拍照检查 / 实时救场' : 'Check My Dish · Photo Coach'}
                  </Text>
                  <Text style={styles.coachLaunchSub}>
                    {isZh
                      ? '拍张照片问问熟没熟、快烤焦怎么办，支持前后对比并一键设补救计时'
                      : 'Snap a photo to check doneness, compare progress & auto-set rescue timers'}
                  </Text>
                </View>
              </View>
              <Ionicons name="chevron-forward" size={18} color={COLORS.roseGold} />
            </TouchableOpacity>

            {currentStep?.beginnerTip ? (
              <View style={styles.tipCard}>
                <View style={styles.tipHeader}>
                  <Ionicons name="bulb" size={18} color={COLORS.saffron} />
                  <Text style={styles.tipTitle}>{t.beginnerTipTitle}</Text>
                </View>
                <Text style={styles.tipText}>{currentStep.beginnerTip}</Text>
              </View>
            ) : null}
          </ScrollView>
        )}

        {/* Slide-up Live Multimodal Photo Coach Drawer */}
        <Modal
          visible={showCoach}
          animationType="slide"
          presentationStyle="pageSheet"
          onRequestClose={() => setShowCoach(false)}
        >
          <SafeAreaView style={styles.coachSafe} edges={['top', 'bottom']}>
            <KeyboardAvoidingView
              style={{ flex: 1 }}
              behavior={Platform.OS === 'ios' ? 'padding' : undefined}
            >
              <View style={styles.coachTopBar}>
                <View style={{ flex: 1 }}>
                  <Text style={styles.coachTopKicker}>
                    {isZh
                      ? `第 ${stepIdx + 1} / ${totalSteps} 步 · 实时拍照救场`
                      : `STEP ${stepIdx + 1} / ${totalSteps} · LIVE PHOTO COACH`}
                  </Text>
                  <Text style={styles.coachTopTitle} numberOfLines={1}>
                    {recipe.title}
                  </Text>
                </View>
                <TouchableOpacity
                  onPress={() => setShowCoach(false)}
                  style={styles.closeBtn}
                >
                  <Ionicons name="close" size={20} color={COLORS.white} />
                </TouchableOpacity>
              </View>

              <ScrollView
                ref={coachScrollRef}
                style={{ flex: 1 }}
                contentContainerStyle={{ padding: SPACING.md, gap: 12 }}
                keyboardShouldPersistTaps="handled"
              >
                {coachMessages.length === 0 ? (
                  <View style={styles.coachWelcomeBox}>
                    <Ionicons name="camera" size={26} color={COLORS.roseGold} />
                    <Text style={styles.coachWelcomeTitle}>
                      {isZh
                        ? '拍张菜品照片或说说遇到的问题'
                        : 'Snap your dish or describe what looks off'}
                    </Text>
                    <Text style={styles.coachWelcomeSub}>
                      {isZh
                        ? 'AI 厨师知道你正在做这道菜的哪一步，可连续发前后两张图对比，并记住你的厨具温度限制。'
                        : 'Meow Café already knows this exact recipe & step. Send before/after photos to compare progress and set instant rescue timers.'}
                    </Text>
                    <View style={styles.coachQuickRow}>
                      {(isZh
                        ? ['这没熟对吧？', '表面快烤焦了怎么办', '300°F 是最低温了']
                        : ['Is this cooked through?', 'Top is browning too fast', '300°F is my lowest temp']
                      ).map((chip) => (
                        <TouchableOpacity
                          key={chip}
                          style={styles.coachQuickChip}
                          onPress={() => sendCoachMessage(chip)}
                        >
                          <Text style={styles.coachQuickChipText}>{chip}</Text>
                        </TouchableOpacity>
                      ))}
                    </View>
                  </View>
                ) : null}

                {coachMessages.map((msg) => {
                  const isUser = msg.role === 'user';
                  const statusLabel =
                    msg.status === 'looks_ready'
                      ? isZh
                        ? '状态良好 · 可以进入下一步'
                        : 'LOOKS READY'
                      : msg.status === 'needs_more_time'
                      ? isZh
                        ? '需要继续加热'
                        : 'NEEDS MORE TIME'
                      : msg.status === 'adjust_now'
                      ? isZh
                        ? '建议立即调整'
                        : 'ADJUST NOW'
                      : null;

                  return (
                    <View
                      key={msg.id}
                      style={[
                        styles.coachBubble,
                        isUser ? styles.coachBubbleUser : styles.coachBubbleBot,
                      ]}
                    >
                      {msg.imageDataUrl ? (
                        <Image
                          source={{ uri: msg.imageDataUrl }}
                          style={styles.coachThumb}
                          resizeMode="cover"
                        />
                      ) : null}
                      {!isUser && statusLabel ? (
                        <View
                          style={[
                            styles.coachStatusPill,
                            msg.status === 'looks_ready' && {
                              backgroundColor: 'rgba(92, 138, 102, 0.28)',
                            },
                          ]}
                        >
                          <Text style={styles.coachStatusText}>{statusLabel}</Text>
                        </View>
                      ) : null}
                      <Text style={styles.coachBubbleText}>{msg.text}</Text>

                      {!isUser && msg.suggestedTimer ? (
                        <TouchableOpacity
                          style={styles.rescueTimerBtn}
                          onPress={() => {
                            startQuickTimer(
                              msg.suggestedTimer!.seconds,
                              msg.suggestedTimer!.label,
                              true
                            );
                            setShowCoach(false);
                          }}
                        >
                          <Ionicons name="timer-outline" size={16} color={COLORS.white} />
                          <Text style={styles.rescueTimerBtnText}>
                            {isZh
                              ? `一键开始 ${formatTime(msg.suggestedTimer.seconds)} · ${msg.suggestedTimer.label}`
                              : `Start ${formatTime(msg.suggestedTimer.seconds)} · ${msg.suggestedTimer.label}`}
                          </Text>
                        </TouchableOpacity>
                      ) : null}

                      {!isUser && msg.recipeStepPatch && onPatchRecipeStep ? (
                        <TouchableOpacity
                          style={styles.patchStepBtn}
                          onPress={() =>
                            onPatchRecipeStep(recipe, stepIdx, msg.recipeStepPatch!)
                          }
                        >
                          <Ionicons name="bookmark-outline" size={14} color={COLORS.roseGold} />
                          <Text style={styles.patchStepBtnText}>
                            {isZh ? '将这个补救方法保存到本步' : 'Save calibration fix to this step'}
                          </Text>
                        </TouchableOpacity>
                      ) : null}
                    </View>
                  );
                })}

                {coachLoading ? (
                  <View style={[styles.coachBubble, styles.coachBubbleBot, { flexDirection: 'row', alignItems: 'center', gap: 10 }]}>
                    <ActivityIndicator size="small" color={COLORS.roseGold} />
                    <Text style={styles.coachBubbleText}>
                      {isZh ? '正在分析照片与食谱状态…' : 'Inspecting your dish & recipe…'}
                    </Text>
                  </View>
                ) : null}
              </ScrollView>

              {pendingPhoto ? (
                <View style={styles.pendingPhotoRow}>
                  <Image
                    source={{ uri: pendingPhoto }}
                    style={styles.pendingPhotoThumb}
                    resizeMode="cover"
                  />
                  <Text style={styles.pendingPhotoLabel}>
                    {isZh ? '已附照片，可直接发送或补充说明' : 'Photo attached — add a note or tap Send'}
                  </Text>
                  <TouchableOpacity onPress={() => setPendingPhoto(null)}>
                    <Ionicons name="close-circle" size={20} color="#D2C2B0" />
                  </TouchableOpacity>
                </View>
              ) : null}

              <View style={styles.coachComposer}>
                <TouchableOpacity
                  style={styles.mediaIconBtn}
                  onPress={() => pickCoachPhoto('camera')}
                >
                  <Ionicons name="camera-outline" size={20} color={COLORS.white} />
                </TouchableOpacity>
                <TouchableOpacity
                  style={styles.mediaIconBtn}
                  onPress={() => pickCoachPhoto('library')}
                >
                  <Ionicons name="images-outline" size={20} color={COLORS.white} />
                </TouchableOpacity>
                <TextInput
                  style={styles.coachInput}
                  placeholder={
                    isZh ? '问问熟没熟，或说明厨具限制…' : 'Ask if done, or note an oven/air-fryer limit…'
                  }
                  placeholderTextColor="#9E8F84"
                  value={coachInput}
                  onChangeText={setCoachInput}
                  onSubmitEditing={() => sendCoachMessage()}
                  returnKeyType="send"
                />
                <TouchableOpacity
                  style={[
                    styles.coachSendBtn,
                    (!coachInput.trim() && !pendingPhoto) && { opacity: 0.4 },
                  ]}
                  onPress={() => sendCoachMessage()}
                  disabled={coachLoading || (!coachInput.trim() && !pendingPhoto)}
                >
                  <Ionicons name="arrow-up" size={18} color={COLORS.white} />
                </TouchableOpacity>
              </View>
            </KeyboardAvoidingView>
          </SafeAreaView>
        </Modal>

        {!finished ? (
          <View style={styles.navFooter}>
            <TouchableOpacity
              style={[styles.prevBtn, stepIdx === 0 && styles.disabledBtn]}
              onPress={() => stepIdx > 0 && setStepIdx((i) => i - 1)}
              disabled={stepIdx === 0}
            >
              <Ionicons name="arrow-back" size={20} color={COLORS.white} />
              <Text style={styles.prevBtnText}>{t.backStep}</Text>
            </TouchableOpacity>

            <TouchableOpacity style={styles.nextBtn} onPress={handleNext}>
              <Text style={styles.nextBtnText}>
                {stepIdx === totalSteps - 1 ? t.finishCook : t.nextStep}
              </Text>
              <Ionicons name="arrow-forward" size={20} color={COLORS.white} />
            </TouchableOpacity>
          </View>
        ) : null}
      </SafeAreaView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: '#1E1714' },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: SPACING.md,
    paddingVertical: 12,
    gap: 10,
  },
  closeBtn: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: 'rgba(239,235,228,0.14)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerCenter: { flex: 1, alignItems: 'center' },
  headerLabel: { fontSize: 10, fontWeight: '800', letterSpacing: 1.1, color: COLORS.roseGold },
  headerTitle: { fontSize: 15, fontWeight: '800', color: COLORS.white, marginTop: 2 },
  ingToggle: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: 'rgba(239,235,228,0.14)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  ingToggleActive: { backgroundColor: COLORS.bg },
  progressTrack: { height: 5, backgroundColor: 'rgba(239,235,228,0.16)', width: '100%' },
  progressFill: { height: '100%', backgroundColor: COLORS.roseGold },
  ingDrawer: {
    backgroundColor: '#2B221D',
    padding: SPACING.md,
    borderBottomWidth: 1,
    borderBottomColor: 'rgba(246,239,230,0.16)',
  },
  ingDrawerTitle: {
    fontSize: 12,
    fontWeight: '800',
    color: COLORS.roseGold,
    marginBottom: 6,
    textTransform: 'uppercase',
  },
  ingDrawerItem: { fontSize: 15, color: '#F7F1E8', marginBottom: 6, lineHeight: 21 },
  ingDrawerAmt: {
    fontSize: 16,
    fontWeight: '900',
    color: COLORS.roseGold,
    fontVariant: ['tabular-nums'],
  },
  body: { flex: 1 },
  bodyContent: { padding: SPACING.lg },
  stepCounter: { fontSize: 13, fontWeight: '800', letterSpacing: 1.4, color: '#D2C2B0', marginBottom: 12 },
  stepCard: { backgroundColor: COLORS.surface, borderRadius: RADIUS.xl, padding: SPACING.xl, marginBottom: SPACING.lg },
  stepInstruction: { fontSize: 21, fontWeight: '700', color: COLORS.ink, lineHeight: 31 },
  cookStepIngWrap: {
    marginTop: 14,
    paddingTop: 12,
    borderTopWidth: 1,
    borderTopColor: COLORS.border,
  },
  cookStepIngLabel: {
    fontSize: 10,
    fontWeight: '800',
    letterSpacing: 1,
    color: COLORS.inkMuted,
    marginBottom: 8,
  },
  cookStepIngRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 7 },
  cookStepIngPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: COLORS.bgWarm,
    borderWidth: 1,
    borderColor: COLORS.borderStrong,
    borderRadius: RADIUS.sm,
    paddingHorizontal: 9,
    paddingVertical: 5,
  },
  cookStepIngName: { fontSize: 13, fontWeight: '600', color: COLORS.ink },
  cookStepIngAmt: { fontSize: 13, fontWeight: '800', color: COLORS.terracotta },
  inlineAmtText: {
    fontSize: 21,
    color: COLORS.terracotta,
    fontWeight: '800',
    fontVariant: ['tabular-nums'],
  },
  timerCard: {
    backgroundColor: '#2B221D',
    borderRadius: RADIUS.lg,
    padding: SPACING.md,
    borderWidth: 1,
    borderColor: '#473930',
    marginBottom: SPACING.md,
  },
  timerTopRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 },
  timerTitleRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  timerTitle: { fontSize: 14, fontWeight: '800', color: '#F6F3EC' },
  doneBadge: { backgroundColor: COLORS.terracotta, paddingHorizontal: 10, paddingVertical: 3, borderRadius: RADIUS.pill },
  doneBadgeText: { color: COLORS.white, fontSize: 11, fontWeight: '900' },
  timerMainRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  timerDigits: { fontSize: 38, fontWeight: '900', color: COLORS.white, fontVariant: ['tabular-nums'] },
  timerBtns: { flexDirection: 'row', gap: 8 },
  timerPrimaryBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: COLORS.terracotta,
    paddingHorizontal: 16,
    paddingVertical: 11,
    borderRadius: RADIUS.pill,
  },
  timerPrimaryText: { color: COLORS.white, fontSize: 14, fontWeight: '800' },
  timerResetBtn: {
    width: 42,
    height: 42,
    borderRadius: RADIUS.pill,
    backgroundColor: 'rgba(250,247,242,0.12)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  quickTimersRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  quickTimerHint: { fontSize: 13, color: '#C2CEC6' },
  quickTimerBtns: { flexDirection: 'row', gap: 8 },
  quickTimerPill: { backgroundColor: 'rgba(250,247,242,0.14)', paddingHorizontal: 12, paddingVertical: 7, borderRadius: RADIUS.pill },
  quickTimerPillText: { color: COLORS.white, fontSize: 13, fontWeight: '700' },
  tipCard: {
    backgroundColor: 'rgba(223, 182, 106, 0.14)',
    borderWidth: 1,
    borderColor: 'rgba(223, 182, 106, 0.36)',
    borderRadius: RADIUS.lg,
    padding: SPACING.md,
  },
  tipHeader: { flexDirection: 'row', alignItems: 'center', gap: 6, marginBottom: 6 },
  tipTitle: { fontSize: 14, fontWeight: '800', color: '#EED08E' },
  tipText: { fontSize: 14, color: '#F6F3EC', lineHeight: 21 },
  navFooter: {
    flexDirection: 'row',
    gap: 10,
    padding: SPACING.md,
    borderTopWidth: 1,
    borderTopColor: 'rgba(250,247,242,0.14)',
  },
  prevBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    backgroundColor: 'rgba(250,247,242,0.12)',
    paddingHorizontal: 18,
    paddingVertical: 15,
    borderRadius: RADIUS.pill,
  },
  disabledBtn: { opacity: 0.35 },
  prevBtnText: { color: COLORS.white, fontSize: 15, fontWeight: '700' },
  nextBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: COLORS.terracotta,
    paddingVertical: 15,
    borderRadius: RADIUS.pill,
  },
  nextBtnText: { color: COLORS.white, fontSize: 16, fontWeight: '900' },
  celebrateWrap: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: SPACING.xxl },
  celebrateEmoji: { fontSize: 64, marginBottom: SPACING.md },
  celebrateTitle: { fontSize: 28, fontWeight: '900', color: COLORS.white, marginBottom: 10 },
  celebrateSub: { fontSize: 16, color: '#C8D3CB', textAlign: 'center', lineHeight: 23, marginBottom: SPACING.xl },
  doneBtn: { backgroundColor: COLORS.basil, paddingHorizontal: 28, paddingVertical: 15, borderRadius: RADIUS.pill },
  doneBtnText: { color: COLORS.white, fontSize: 16, fontWeight: '800' },
  coachLaunchBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: '#2B221D',
    borderWidth: 1,
    borderColor: 'rgba(197, 160, 89, 0.45)',
    borderRadius: RADIUS.lg,
    padding: SPACING.md,
    marginBottom: SPACING.md,
    gap: 10,
  },
  coachLaunchLeft: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 12 },
  coachLaunchTitle: { fontSize: 14, fontWeight: '800', color: '#F6F3EC', marginBottom: 2 },
  coachLaunchSub: { fontSize: 12, color: '#C8BBAE', lineHeight: 17 },
  coachSafe: { flex: 1, backgroundColor: '#1E1714' },
  coachTopBar: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: SPACING.md,
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderBottomColor: 'rgba(246,239,230,0.14)',
    gap: 10,
  },
  coachTopKicker: { fontSize: 10, fontWeight: '800', letterSpacing: 1, color: COLORS.roseGold },
  coachTopTitle: { fontSize: 16, fontWeight: '800', color: COLORS.white, marginTop: 2 },
  coachWelcomeBox: {
    backgroundColor: '#2B221D',
    borderRadius: RADIUS.lg,
    borderWidth: 1,
    borderColor: '#473930',
    padding: SPACING.lg,
    alignItems: 'center',
    gap: 8,
  },
  coachWelcomeTitle: { fontSize: 15, fontWeight: '800', color: COLORS.white, textAlign: 'center' },
  coachWelcomeSub: { fontSize: 13, color: '#C8BBAE', textAlign: 'center', lineHeight: 19 },
  coachQuickRow: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', gap: 8, marginTop: 6 },
  coachQuickChip: {
    backgroundColor: 'rgba(250,247,242,0.12)',
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: RADIUS.pill,
  },
  coachQuickChipText: { fontSize: 12, fontWeight: '700', color: '#F6F3EC' },
  coachBubble: { borderRadius: RADIUS.lg, padding: 13, maxWidth: '90%', gap: 8 },
  coachBubbleUser: { alignSelf: 'flex-end', backgroundColor: COLORS.terracotta },
  coachBubbleBot: {
    alignSelf: 'flex-start',
    backgroundColor: '#2B221D',
    borderWidth: 1,
    borderColor: '#473930',
  },
  coachBubbleText: { fontSize: 14, color: '#F8F4EC', lineHeight: 21 },
  coachThumb: { width: 210, height: 155, borderRadius: RADIUS.md, backgroundColor: '#120D0B' },
  coachStatusPill: {
    alignSelf: 'flex-start',
    backgroundColor: 'rgba(197, 160, 89, 0.24)',
    paddingHorizontal: 9,
    paddingVertical: 3,
    borderRadius: RADIUS.pill,
  },
  coachStatusText: { fontSize: 10, fontWeight: '800', letterSpacing: 0.7, color: COLORS.roseGold },
  rescueTimerBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
    backgroundColor: COLORS.terracotta,
    paddingHorizontal: 13,
    paddingVertical: 10,
    borderRadius: RADIUS.pill,
    alignSelf: 'flex-start',
  },
  rescueTimerBtnText: { fontSize: 13, fontWeight: '800', color: COLORS.white },
  patchStepBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    borderWidth: 1,
    borderColor: 'rgba(197, 160, 89, 0.5)',
    paddingHorizontal: 11,
    paddingVertical: 7,
    borderRadius: RADIUS.pill,
    alignSelf: 'flex-start',
  },
  patchStepBtnText: { fontSize: 12, fontWeight: '700', color: COLORS.roseGold },
  pendingPhotoRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingHorizontal: SPACING.md,
    paddingVertical: 8,
    backgroundColor: '#2B221D',
    borderTopWidth: 1,
    borderTopColor: 'rgba(246,239,230,0.12)',
  },
  pendingPhotoThumb: { width: 42, height: 42, borderRadius: RADIUS.sm },
  pendingPhotoLabel: { flex: 1, fontSize: 12, color: '#D2C2B0' },
  coachComposer: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    padding: SPACING.sm,
    paddingHorizontal: SPACING.md,
    borderTopWidth: 1,
    borderTopColor: 'rgba(246,239,230,0.14)',
    backgroundColor: '#1E1714',
  },
  mediaIconBtn: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: 'rgba(250,247,242,0.12)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  coachInput: {
    flex: 1,
    backgroundColor: '#2B221D',
    borderRadius: RADIUS.pill,
    paddingHorizontal: 14,
    paddingVertical: 10,
    fontSize: 14,
    color: COLORS.white,
    borderWidth: 1,
    borderColor: '#473930',
  },
  coachSendBtn: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: COLORS.terracotta,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
