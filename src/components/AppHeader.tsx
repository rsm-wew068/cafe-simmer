import React from 'react';
import { StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Language } from '../types/recipe';
import { getT } from '../i18n/translations';
import { OrnamentDivider } from './CafeOrnaments';
import { COLORS, FONTS, SPACING } from '../theme/theme';

interface AppHeaderProps {
  kicker: string;
  title: string;
  showPaw?: boolean;
  language: Language;
  onToggleLanguage: () => void;
  onOpenTaste: () => void;
  rightExtra?: React.ReactNode;
}

/**
 * Classic Parisian brasserie centered masthead:
 * compact utility top bar with sharp stationery controls,
 * centered Didone/serif title, and antique-brass diamond divider.
 */
export function AppHeader({
  kicker,
  title,
  showPaw = false,
  language,
  onToggleLanguage,
  onOpenTaste,
  rightExtra,
}: AppHeaderProps) {
  const t = getT(language);

  return (
    <View style={styles.wrapper}>
      <View style={styles.topUtilityRow}>
        <View style={styles.brandRow}>
          <Ionicons name="paw" size={12} color={COLORS.terracotta} />
          <Text style={styles.brandMark}>MEOW CAFÉ</Text>
        </View>
        <View style={styles.actionsRow}>
          {rightExtra}
          <View style={styles.langSegment}>
            <TouchableOpacity
              onPress={() => language !== 'en' && onToggleLanguage()}
              style={[
                styles.langOption,
                language === 'en' && styles.langOptionActive,
              ]}
              activeOpacity={0.8}
            >
              <Text
                style={[
                  styles.langText,
                  language === 'en' && styles.langTextActive,
                ]}
              >
                EN
              </Text>
            </TouchableOpacity>
            <TouchableOpacity
              onPress={() => language !== 'zh' && onToggleLanguage()}
              style={[
                styles.langOption,
                language === 'zh' && styles.langOptionActive,
              ]}
              activeOpacity={0.8}
            >
              <Text
                style={[
                  styles.langText,
                  language === 'zh' && styles.langTextActive,
                ]}
              >
                中文
              </Text>
            </TouchableOpacity>
          </View>

          <TouchableOpacity
            onPress={onOpenTaste}
            style={styles.tasteBtn}
            activeOpacity={0.8}
          >
            <Ionicons name="options-outline" size={13} color={COLORS.ink} />
            <Text style={styles.tasteText}>{t.tasteBtn}</Text>
          </TouchableOpacity>
        </View>
      </View>

      <View style={styles.headingRow}>
        <Text style={styles.heading} numberOfLines={2}>
          {title}
        </Text>
        {showPaw ? (
          <Ionicons
            name="paw-outline"
            size={20}
            color={COLORS.terracotta}
            style={{ marginLeft: 7, marginTop: 2 }}
          />
        ) : null}
      </View>

      <OrnamentDivider label={kicker} style={{ marginTop: 8, marginBottom: 0 }} />
    </View>
  );
}

const styles = StyleSheet.create({
  wrapper: {
    marginBottom: SPACING.md,
  },
  topUtilityRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
    marginBottom: 12,
  },
  brandRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
  },
  brandMark: {
    fontFamily: FONTS.serif,
    fontSize: 11,
    fontWeight: '700',
    letterSpacing: 2.6,
    color: COLORS.terracotta,
  },
  actionsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    flexShrink: 0,
  },
  langSegment: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.ink,
    borderRadius: 2,
  },
  langOption: {
    paddingHorizontal: 8,
    paddingVertical: 4,
  },
  langOptionActive: {
    backgroundColor: COLORS.ink,
  },
  langText: {
    fontSize: 11,
    fontWeight: '600',
    color: COLORS.inkSecondary,
  },
  langTextActive: {
    color: COLORS.surface,
    fontWeight: '700',
  },
  tasteBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.ink,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 2,
  },
  tasteText: {
    fontFamily: FONTS.serif,
    fontSize: 12,
    fontWeight: '600',
    color: COLORS.ink,
  },
  headingRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
  },
  heading: {
    fontFamily: FONTS.serif,
    fontSize: 26,
    fontWeight: '500',
    color: COLORS.ink,
    lineHeight: 32,
    textAlign: 'center',
    letterSpacing: 0.3,
  },
});
