import React, { useState } from 'react';
import {
  Image,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { Language, Recipe } from '../types/recipe';
import { COLORS, FONTS, GRADIENTS, SHADOW, SPACING } from '../theme/theme';

interface RecipeCardProps {
  recipe: Recipe;
  language: Language;
  isSaved: boolean;
  isLiked: boolean;
  recommendationReason?: string;
  reasonLabel?: string;
  variant?: 'editorial' | 'masonry';
  tall?: boolean;
  onPress: () => void;
  onToggleSave: () => void;
  onToggleLike: () => void;
  onNotForMe?: () => void;
}

/**
 * Parisian Print Editorial Recipe Plate:
 * - Sharp 2px stationery corners + passe-partout ivory border mat around photography
 * - Crisp square corner Save & Like stamps (sibling to card body so taps never conflict)
 * - Centered/editorial serif dish title + classic tracked metadata rule
 */
export function RecipeCard({
  recipe,
  language,
  isSaved,
  isLiked,
  recommendationReason,
  reasonLabel,
  variant = 'editorial',
  tall = false,
  onPress,
  onToggleSave,
  onToggleLike,
  onNotForMe,
}: RecipeCardProps) {
  const [imgError, setImgError] = useState(false);
  const isZh = language === 'zh';
  const isMasonry = variant === 'masonry';
  const totalTime = recipe.prepMinutes + recipe.cookMinutes;

  const mealLabel = isZh
    ? ({
        Breakfast: '早餐',
        Lunch: '午餐',
        Dinner: '晚餐',
        Snack: '小吃',
        Dessert: '甜点',
        Drink: '饮品',
      }[recipe.mealType] || recipe.mealType)
    : recipe.mealType;

  const photoHeight = isMasonry ? (tall ? 196 : 152) : 196;

  return (
    <View style={[styles.card, isMasonry && styles.cardMasonry]}>
      <View style={styles.mediaMat}>
        <View style={styles.mediaOuter}>
          <TouchableOpacity
            activeOpacity={0.9}
            onPress={onPress}
            style={[styles.mediaWrap, { height: photoHeight }]}
          >
            {recipe.imageUrl && !imgError ? (
              <Image
                source={{ uri: recipe.imageUrl }}
                style={styles.image}
                resizeMode="cover"
                onError={() => setImgError(true)}
              />
            ) : (
              <LinearGradient
                colors={GRADIENTS.fallbackPhoto}
                start={{ x: 0, y: 0 }}
                end={{ x: 1, y: 1 }}
                style={styles.fallbackMedia}
              >
                <View style={styles.fallbackIconBox}>
                  <Ionicons
                    name={recipe.mealType === 'Drink' ? 'cafe-outline' : 'restaurant-outline'}
                    size={isMasonry ? 22 : 26}
                    color={COLORS.inkMuted}
                  />
                </View>
              </LinearGradient>
            )}

            {recipe.imageUrl && !imgError ? (
              <LinearGradient
                colors={GRADIENTS.photoScrim}
                style={styles.scrim}
                pointerEvents="none"
              />
            ) : null}

            <View style={styles.bottomOverlay}>
              <View style={styles.timeStamp}>
                <Text style={styles.timeText}>
                  {totalTime} {isZh ? '分' : 'MIN'}
                </Text>
              </View>
              {recipe.editedByUser ? (
                <View style={styles.editedStamp}>
                  <Text style={styles.editedText}>{isZh ? '已改' : 'EDITED'}</Text>
                </View>
              ) : null}
            </View>
          </TouchableOpacity>

          {onNotForMe ? (
            <TouchableOpacity
              style={styles.dismissStamp}
              onPress={onNotForMe}
              activeOpacity={0.8}
              hitSlop={{ top: 6, bottom: 6, left: 6, right: 6 }}
            >
              <Ionicons name="close" size={12} color={COLORS.ink} />
            </TouchableOpacity>
          ) : null}

          <View style={styles.floatingActions}>
            <TouchableOpacity
              style={[styles.cornerStamp, isSaved && styles.cornerStampSaved]}
              onPress={onToggleSave}
              activeOpacity={0.82}
              hitSlop={{ top: 4, bottom: 4, left: 4, right: 4 }}
            >
              <Ionicons
                name={isSaved ? 'bookmark' : 'bookmark-outline'}
                size={13}
                color={isSaved ? COLORS.surface : COLORS.ink}
              />
            </TouchableOpacity>

            <TouchableOpacity
              style={[styles.cornerStamp, isLiked && styles.cornerStampLiked]}
              onPress={onToggleLike}
              activeOpacity={0.82}
              hitSlop={{ top: 4, bottom: 4, left: 4, right: 4 }}
            >
              <Ionicons
                name={isLiked ? 'heart' : 'heart-outline'}
                size={14}
                color={isLiked ? COLORS.surface : COLORS.terracotta}
              />
            </TouchableOpacity>
          </View>
        </View>
      </View>

      <TouchableOpacity
        activeOpacity={0.88}
        onPress={onPress}
        style={[styles.body, isMasonry && styles.bodyMasonry]}
      >
        <Text style={styles.metaLine} numberOfLines={1}>
          — {mealLabel.toUpperCase()}
          {!isMasonry && recipe.cuisine ? ` · ${recipe.cuisine.toUpperCase()}` : ''} —
        </Text>

        <Text
          style={[styles.title, isMasonry && styles.titleMasonry]}
          numberOfLines={2}
        >
          {recipe.title}
        </Text>

        {recipe.subtitle && recipe.subtitle.trim() !== recommendationReason?.trim() ? (
          <Text
            style={[styles.subtitle, isMasonry && styles.masonrySub]}
            numberOfLines={2}
          >
            {recipe.subtitle}
          </Text>
        ) : null}

        {recommendationReason ? (
          reasonLabel ? (
            <View style={styles.reasonBox}>
              <Text style={styles.reasonLabel}>◆ {reasonLabel}</Text>
              <Text style={styles.reasonBody} numberOfLines={3}>
                {recommendationReason}
              </Text>
            </View>
          ) : (
            <Text style={styles.reasonText} numberOfLines={1}>
              ◆ {recommendationReason}
            </Text>
          )
        ) : null}
      </TouchableOpacity>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: COLORS.surface,
    borderRadius: 2,
    borderWidth: 1,
    borderColor: COLORS.ink,
    marginBottom: SPACING.md,
    ...SHADOW.card,
  },
  cardMasonry: {
    marginBottom: 12,
  },
  mediaMat: {
    padding: 5,
    paddingBottom: 0,
  },
  mediaOuter: {
    position: 'relative',
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  mediaWrap: {
    width: '100%',
    backgroundColor: COLORS.bgWarm,
    position: 'relative',
    overflow: 'hidden',
  },
  image: { width: '100%', height: '100%' },
  fallbackMedia: {
    width: '100%',
    height: '100%',
    alignItems: 'center',
    justifyContent: 'center',
  },
  fallbackIconBox: {
    width: 48,
    height: 48,
    borderRadius: 2,
    borderWidth: 1,
    borderColor: COLORS.roseGold,
    backgroundColor: 'rgba(252,251,247,0.85)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  scrim: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    height: 54,
  },
  bottomOverlay: {
    position: 'absolute',
    bottom: 7,
    left: 7,
    flexDirection: 'row',
    gap: 5,
  },
  timeStamp: {
    backgroundColor: 'rgba(252,251,247,0.95)',
    borderWidth: 1,
    borderColor: COLORS.ink,
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 1,
  },
  timeText: {
    fontSize: 9,
    fontWeight: '700',
    letterSpacing: 1.0,
    color: COLORS.ink,
  },
  editedStamp: {
    backgroundColor: COLORS.plum,
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 1,
  },
  editedText: {
    fontSize: 9,
    fontWeight: '700',
    letterSpacing: 0.8,
    color: COLORS.surface,
  },
  dismissStamp: {
    position: 'absolute',
    top: 7,
    left: 7,
    width: 24,
    height: 24,
    borderRadius: 1,
    backgroundColor: 'rgba(252,251,247,0.94)',
    borderWidth: 1,
    borderColor: COLORS.ink,
    alignItems: 'center',
    justifyContent: 'center',
  },
  floatingActions: {
    position: 'absolute',
    top: 7,
    right: 7,
    flexDirection: 'row',
    gap: 5,
  },
  cornerStamp: {
    width: 28,
    height: 28,
    borderRadius: 1,
    backgroundColor: 'rgba(252,251,247,0.95)',
    borderWidth: 1,
    borderColor: COLORS.ink,
    alignItems: 'center',
    justifyContent: 'center',
  },
  cornerStampSaved: {
    backgroundColor: COLORS.ink,
    borderColor: COLORS.ink,
  },
  cornerStampLiked: {
    backgroundColor: COLORS.terracotta,
    borderColor: COLORS.terracotta,
  },
  body: {
    paddingHorizontal: 12,
    paddingTop: 10,
    paddingBottom: 13,
    alignItems: 'center',
  },
  bodyMasonry: {
    paddingHorizontal: 9,
    paddingTop: 9,
    paddingBottom: 11,
  },
  metaLine: {
    fontSize: 9,
    fontWeight: '700',
    letterSpacing: 1.4,
    color: COLORS.saffron,
    marginBottom: 4,
  },
  title: {
    fontFamily: FONTS.serif,
    fontSize: 17,
    fontWeight: '700',
    color: COLORS.ink,
    lineHeight: 22,
    textAlign: 'center',
  },
  titleMasonry: {
    fontSize: 14,
    lineHeight: 18,
  },
  subtitle: {
    fontFamily: FONTS.serif,
    fontStyle: 'italic',
    fontSize: 12,
    color: COLORS.inkSecondary,
    marginTop: 4,
    lineHeight: 17,
    textAlign: 'center',
  },
  masonrySub: {
    fontSize: 11,
    lineHeight: 15,
  },
  reasonText: {
    fontSize: 10,
    fontWeight: '600',
    color: COLORS.terracotta,
    marginTop: 6,
    letterSpacing: 0.4,
  },
  reasonBox: {
    width: '100%',
    marginTop: 8,
    paddingTop: 7,
    paddingHorizontal: 7,
    paddingBottom: 6,
    borderTopWidth: 1,
    borderTopColor: COLORS.border,
    backgroundColor: COLORS.terracottaSoft,
    borderRadius: 2,
  },
  reasonLabel: {
    fontSize: 9,
    fontWeight: '800',
    letterSpacing: 1.0,
    color: COLORS.terracottaDark,
    marginBottom: 2,
    textAlign: 'center',
  },
  reasonBody: {
    fontFamily: FONTS.serif,
    fontSize: 11,
    lineHeight: 15,
    color: COLORS.ink,
    textAlign: 'center',
  },
});
