import Pencil from 'lucide-react-native/icons/pencil';
import Trash2 from 'lucide-react-native/icons/trash-2';
import { StyleSheet, Text, View } from 'react-native';

import { IconButton } from '@/components/ui/icon-button';
import { MotionPressable } from '@/components/ui/motion-pressable';
import { findUnit } from '@/products/catalog';
import { formatPrice } from '@/products/decimal';
import type { PreparedSaleLine, SaleProduct } from '@/sales/sale';
import { controls, iconSizes, radius, spacing } from '@/theme/layout';
import { getTypography } from '@/theme/typography';
import { useTheme } from '@/theme/use-theme';

export function SaleCartRow({
  line,
  product,
  saving,
  canEdit,
  onEdit,
  onRemove,
}: {
  line: PreparedSaleLine;
  product?: SaleProduct;
  saving: boolean;
  canEdit: boolean;
  onEdit: () => void;
  onRemove: () => void;
}) {
  const { colors } = useTheme();
  const typography = getTypography();
  const unit = findUnit(line.unit)?.symbol ?? line.unit;
  const pieceIndex =
    product?.pieces.findIndex((piece) => piece.id === line.pieceId) ?? -1;
  const source =
    line.source === 'full'
      ? `Full item · ${line.fullItemQuantity} ${unit}`
      : line.source === 'piece'
        ? pieceIndex >= 0
          ? `Cut piece ${pieceIndex + 1} · ${line.stockBefore} ${unit} source`
          : 'Selected cut piece is no longer available'
        : '';
  const description = `${line.productName}, ${line.quantity} ${unit}${source ? `, ${source.toLowerCase()}` : ''}`;
  return (
    <View style={[styles.row, { borderColor: colors.border }]}>
      <View style={styles.content}>
        <View style={styles.heading}>
          <Text
            style={[
              typography.productName,
              styles.name,
              { color: colors.textPrimary },
            ]}
          >
            {line.productName}
          </Text>
          <Text
            accessibilityLabel={`Line total ${formatPrice(line.totalMinor)}`}
            style={[
              typography.amount,
              styles.amount,
              { color: colors.textPrimary },
            ]}
          >
            {formatPrice(line.totalMinor)}
          </Text>
        </View>
        <View style={styles.body}>
          <View style={styles.details}>
            <View style={styles.metadata}>
              <Text
                style={[
                  typography.supportingText,
                  styles.metadataText,
                  { color: colors.textSecondary },
                ]}
              >
                {line.mode === 'complete' ? 'Stock' : 'Quantity'}:{' '}
                {line.quantity} {unit}
              </Text>
              <Text
                style={[
                  typography.supportingText,
                  styles.metadataText,
                  { color: colors.textSecondary },
                ]}
              >
                Unit price: {formatPrice(line.unitPriceMinor)} / {unit}
              </Text>
            </View>
            {source ? (
              <Text
                style={[
                  typography.supportingText,
                  { color: colors.textSecondary },
                ]}
              >
                {source}
              </Text>
            ) : null}
          </View>
        </View>
      </View>
      <View style={styles.actions}>
        <IconButton
          icon={Pencil}
          label={`Edit ${description}`}
          disabled={saving || !canEdit}
          onPress={onEdit}
        />
        <MotionPressable
          accessibilityRole="button"
          accessibilityLabel={`Remove ${description} from sale`}
          accessibilityHint="Asks for confirmation before removing this item"
          accessibilityState={{ disabled: saving }}
          disabled={saving}
          onPress={onRemove}
          style={({ pressed }) => [
            styles.removeButton,
            { backgroundColor: pressed ? colors.surface : 'transparent' },
          ]}
        >
          <Trash2
            size={iconSizes.inline}
            strokeWidth={controls.iconStroke}
            color={colors.accent}
            accessible={false}
          />
        </MotionPressable>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: spacing.sm,
    paddingVertical: spacing.sm,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  content: { flex: 1, minWidth: 0, gap: spacing.xs },
  heading: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'baseline',
    gap: spacing.sm,
  },
  name: { flexGrow: 1, flexBasis: 120, minWidth: 0 },
  amount: { flexShrink: 1 },
  body: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  metadata: { flexDirection: 'row', flexWrap: 'wrap', columnGap: spacing.md },
  metadataText: { maxWidth: '100%' },
  actions: { flexDirection: 'row', gap: spacing.sm },
  details: { flex: 1, minWidth: 0, gap: spacing.xs },
  removeButton: {
    minHeight: controls.minTouchTarget,
    minWidth: controls.minTouchTarget,
    borderRadius: radius.button,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
