import type { ReactNode } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { findUnit } from '@/products/catalog';
import { formatPrice } from '@/products/decimal';
import type { LocalProduct } from '@/products/product-store';
import { spacing } from '@/theme/layout';
import { getTypography } from '@/theme/typography';
import { useTheme } from '@/theme/use-theme';

type ProductRowProps = {
  product: LocalProduct;
  action?: ReactNode;
};

export function ProductRow({ product, action }: ProductRowProps) {
  const { colors } = useTheme();
  const typography = getTypography();
  const unit = findUnit(product.unit)?.symbol ?? product.unit;

  return (
    <View style={styles.row}>
      <View style={styles.details}>
        <Text style={[typography.productName, { color: colors.textPrimary }]}>
          {product.name}
        </Text>
        <Text style={[typography.label, { color: colors.textSecondary }]}>
          {product.category}
        </Text>
        {product.sku ? (
          <Text
            style={[typography.skuBarcode, { color: colors.textSecondary }]}
          >
            {product.sku}
          </Text>
        ) : null}
        <View style={styles.stockAndPrice}>
          <Text
            style={[
              typography.label,
              styles.metadata,
              { color: colors.textSecondary },
            ]}
          >
            {product.stock} {unit} available
          </Text>
          <Text
            style={[
              typography.amount,
              styles.metadata,
              { color: colors.textPrimary },
            ]}
          >
            {formatPrice(product.sellingPriceMinor)} / {unit}
          </Text>
        </View>
        {product.cutPieceCount > 0 ? (
          <Text
            style={[typography.supportingText, { color: colors.textSecondary }]}
          >
            {product.cutPieceCount} separate cut{' '}
            {product.cutPieceCount === 1 ? 'piece' : 'pieces'} included
          </Text>
        ) : null}
      </View>
      {action}
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    paddingVertical: spacing.md,
  },
  details: { flex: 1, minWidth: 0, gap: spacing.xs },
  metadata: { maxWidth: '100%' },
  stockAndPrice: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'baseline',
    justifyContent: 'space-between',
    columnGap: spacing.lg,
    rowGap: spacing.xs,
  },
});
