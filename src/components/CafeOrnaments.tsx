import React from 'react';
import { StyleSheet, Text, View, ViewStyle } from 'react-native';
import { COLORS } from '../theme/theme';

const AWNING_STRIPES = Array.from({ length: 17 }, (_, i) => i);

/**
 * Classic Parisian sidewalk café awning stripe trim along the top edge:
 * alternating Bistro Bordeaux & Warm Cream with a gilded aged-brass rule below.
 */
export function CafeAwningStripe() {
  return (
    <View style={styles.awningWrap}>
      <View style={styles.stripesRow}>
        {AWNING_STRIPES.map((i) => (
          <View
            key={i}
            style={[
              styles.stripe,
              { backgroundColor: i % 2 === 0 ? COLORS.terracotta : COLORS.surface },
            ]}
          />
        ))}
      </View>
      <View style={styles.brassTrim} />
    </View>
  );
}

/**
 * Ornamental French print divider: ──────── ◆ ────────
 */
export function OrnamentDivider({
  label,
  style,
}: {
  label?: string;
  style?: ViewStyle;
}) {
  return (
    <View style={[styles.divRow, style]}>
      <View style={styles.divLine} />
      <Text style={styles.divDiamond}>{label ? `◆  ${label}  ◆` : '◆'}</Text>
      <View style={styles.divLine} />
    </View>
  );
}

/**
 * Authentic letterpress Parisian menu frame:
 * crisp outer border + 4px parchment margin + fine inner brass-tinted hairline.
 */
export function MenuCardFrame({
  children,
  style,
  innerStyle,
}: {
  children: React.ReactNode;
  style?: ViewStyle;
  innerStyle?: ViewStyle;
}) {
  return (
    <View style={[styles.outerFrame, style]}>
      <View style={[styles.innerFrame, innerStyle]}>{children}</View>
    </View>
  );
}

const styles = StyleSheet.create({
  awningWrap: {
    width: '100%',
  },
  stripesRow: {
    flexDirection: 'row',
    height: 11,
    width: '100%',
    overflow: 'hidden',
  },
  stripe: {
    flex: 1,
    height: '100%',
  },
  brassTrim: {
    height: 2,
    backgroundColor: COLORS.roseGold,
    width: '100%',
  },
  divRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    marginVertical: 8,
  },
  divLine: {
    flex: 1,
    height: 1,
    backgroundColor: COLORS.border,
  },
  divDiamond: {
    fontSize: 9,
    fontWeight: '700',
    letterSpacing: 1.8,
    color: COLORS.roseGold,
    textTransform: 'uppercase',
  },
  outerFrame: {
    backgroundColor: COLORS.surface,
    borderWidth: 1.5,
    borderColor: COLORS.ink,
    borderRadius: 2,
    padding: 4,
  },
  innerFrame: {
    borderWidth: 1,
    borderColor: COLORS.roseGold,
    borderRadius: 1,
    paddingHorizontal: 14,
    paddingVertical: 14,
  },
});
