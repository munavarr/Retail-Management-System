import { router } from 'expo-router';
import ArrowRight from 'lucide-react-native/icons/arrow-right';
import Package from 'lucide-react-native/icons/package';
import Plus from 'lucide-react-native/icons/plus';
import { Fragment } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';

import { ProductRow } from '@/components/product-row';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Divider } from '@/components/ui/divider';
import { EmptyState } from '@/components/ui/empty-state';
import {
  ScreenContainer,
  screenStyles,
} from '@/components/ui/screen-container';
import { ScreenHeader } from '@/components/ui/screen-header';
import { compareDecimal } from '@/products/decimal';
import { useLocalProducts } from '@/products/use-local-products';
import { spacing } from '@/theme/layout';
import { getTypography } from '@/theme/typography';
import { useTheme } from '@/theme/use-theme';

export default function HomeScreen() {
  const { colors } = useTheme();
  const typography = getTypography();
  const { products, loading, loadError, reload } = useLocalProducts();
  const inStockCount = products.filter(
    (product) => compareDecimal(product.stock, '0') > 0,
  ).length;
  const previewProducts = products.slice(0, 4);

  return (
    <ScreenContainer>
      <ScrollView contentContainerStyle={screenStyles.content}>
        <ScreenHeader title="Home" description="Your shop, at a glance." />
        <View style={styles.actions}>
          <Button
            label="New Sale"
            icon={Plus}
            onPress={() => router.push('/add-sale')}
            accessibilityHint="Opens Add Sale to record a sale"
          />
          <Button
            label="View Inventory"
            icon={Package}
            variant="secondary"
            onPress={() => router.navigate('/inventory')}
          />
        </View>
        <Card>
          <Text
            accessibilityRole="header"
            style={[typography.sectionHeading, { color: colors.textPrimary }]}
          >
            Inventory overview
          </Text>
          {loadError ? (
            <>
              <Text
                accessibilityRole="alert"
                style={[typography.supportingText, { color: colors.accent }]}
              >
                Products could not load.
              </Text>
              <Button
                label="Retry loading products"
                variant="secondary"
                onPress={() => reload(true)}
              />
            </>
          ) : loading && products.length === 0 ? (
            <Text
              accessibilityLiveRegion="polite"
              style={[
                typography.supportingText,
                { color: colors.textSecondary },
              ]}
            >
              Loading products…
            </Text>
          ) : (
            <View style={styles.overview}>
              {[
                { label: 'Products', value: products.length },
                { label: 'In stock', value: inStockCount },
                {
                  label: 'Out of stock',
                  value: products.length - inStockCount,
                },
              ].map(({ label, value }) => (
                <View key={label} style={styles.statistic} accessible>
                  <Text
                    style={[
                      typography.dashboardStatistic,
                      { color: colors.textPrimary },
                    ]}
                  >
                    {value}
                  </Text>
                  <Text
                    style={[typography.label, { color: colors.textSecondary }]}
                  >
                    {label}
                  </Text>
                </View>
              ))}
            </View>
          )}
        </Card>
        {!loading && !loadError ? (
          previewProducts.length > 0 ? (
            <View style={styles.preview}>
              <Text
                accessibilityRole="header"
                style={[
                  typography.sectionHeading,
                  { color: colors.textPrimary },
                ]}
              >
                Products
              </Text>
              <View>
                {previewProducts.map((product) => (
                  <Fragment key={product.id}>
                    <Divider />
                    <ProductRow product={product} />
                  </Fragment>
                ))}
                <Divider />
              </View>
              <Button
                label="Browse all products"
                icon={ArrowRight}
                variant="secondary"
                onPress={() => router.navigate('/inventory')}
              />
            </View>
          ) : (
            <EmptyState
              icon={Package}
              title="No products yet"
              description="Add a product in Inventory to get started."
            />
          )
        ) : null}
      </ScrollView>
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  actions: { gap: spacing.sm },
  overview: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    columnGap: spacing.xl,
    rowGap: spacing.lg,
  },
  statistic: { flexGrow: 1, flexShrink: 1, gap: spacing.xs },
  preview: { gap: spacing.md },
});
