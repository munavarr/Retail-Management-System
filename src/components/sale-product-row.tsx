import Check from 'lucide-react-native/icons/check';
import { StyleSheet, Text, View } from 'react-native';

import { Button } from '@/components/ui/button';
import { findUnit } from '@/products/catalog';
import { formatPrice } from '@/products/decimal';
import { salePrice, type SaleProduct } from '@/sales/sale';
import { radius, spacing } from '@/theme/layout';
import { getTypography } from '@/theme/typography';
import { useTheme } from '@/theme/use-theme';

// Shared space for two name lines, both prices, and the Add button below.
// Update every card's budget together when adding content, never per product.
export const saleProductCardHeight = 172;

export function SaleProductRow({
  product,
  disabled,
  added,
  canAdd,
  height,
  width,
  onPress,
}: {
  product: SaleProduct;
  disabled: boolean;
  added: boolean;
  canAdd: boolean;
  height: number;
  width: number;
  onPress: () => void;
}) {
  const { colors } = useTheme();
  const typography = getTypography();
  const price = formatPrice(product.sellingPriceMinor);
  const primaryUnit =
    findUnit(product.primaryUnit)?.symbol ?? product.primaryUnit;
  const secondaryUnit = product.secondaryUnit
    ? (findUnit(product.secondaryUnit)?.symbol ?? product.secondaryUnit)
    : null;
  const unitPrice =
    secondaryUnit && product.secondarySellingPriceMinor !== null
      ? formatPrice(salePrice(product, 'quantity'))
      : null;
  const unavailable = disabled || added || !canAdd;

  return (
    <View
      style={[
        styles.card,
        {
          height,
          width,
          borderColor: colors.border,
          backgroundColor: colors.background,
        },
      ]}
    >
      <View style={styles.details}>
        <Text
          numberOfLines={2}
          ellipsizeMode="tail"
          style={[typography.productName, { color: colors.textPrimary }]}
        >
          {product.name}
        </Text>
        <Text
          numberOfLines={1}
          adjustsFontSizeToFit
          style={[typography.amount, { color: colors.textPrimary }]}
        >
          {price}
          {unitPrice ? (
            <Text
              style={[
                typography.supportingText,
                { color: colors.textSecondary },
              ]}
            >
              {' '}
              / {primaryUnit}
            </Text>
          ) : null}
        </Text>
        {unitPrice ? (
          <Text
            numberOfLines={1}
            adjustsFontSizeToFit
            accessibilityLabel={`Individual unit price ${unitPrice} per ${secondaryUnit}`}
            style={[typography.supportingText, { color: colors.textSecondary }]}
          >
            {unitPrice} / {secondaryUnit}
          </Text>
        ) : null}
      </View>
      <Button
        label={added ? 'Added' : 'Add'}
        icon={added ? Check : undefined}
        variant={added ? 'secondary' : 'primary'}
        accessibilityHint={
          added
            ? `Edit ${product.name} in Sale Items to change the amount`
            : !canAdd
              ? `${product.name} is unavailable to add`
              : `Choose an amount for ${product.name}, ${price}`
        }
        disabled={unavailable}
        onPress={onPress}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    padding: spacing.sm,
    borderWidth: 1,
    borderRadius: radius.card,
    gap: spacing.sm,
    overflow: 'hidden',
  },
  details: { flex: 1, minWidth: 0, gap: spacing.xs },
});
