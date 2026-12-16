import { useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';
import Plus from 'lucide-react-native/icons/plus';
import ShoppingCart from 'lucide-react-native/icons/shopping-cart';
import { useCallback, useRef, useState } from 'react';
import { FlatList, StyleSheet, Text, View } from 'react-native';

import { Button } from '@/components/ui/button';
import { Divider } from '@/components/ui/divider';
import { EmptyState } from '@/components/ui/empty-state';
import {
  ScreenContainer,
  screenStyles,
} from '@/components/ui/screen-container';
import { ScreenHeader } from '@/components/ui/screen-header';
import { formatPrice } from '@/products/decimal';
import { listLocalSales } from '@/products/local-products';
import { paymentMethods } from '@/sales/sale';
import type { LocalSale } from '@/sales/sale-store';
import { spacing } from '@/theme/layout';
import { getTypography } from '@/theme/typography';
import { useTheme } from '@/theme/use-theme';

export default function SalesScreen() {
  const router = useRouter();
  const { savedSaleId } = useLocalSearchParams<{ savedSaleId?: string }>();
  const { colors } = useTheme();
  const typography = getTypography();
  const [sales, setSales] = useState<LocalSale[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(false);
  const requestId = useRef(0);
  const list = useRef<FlatList<LocalSale>>(null);
  const reload = useCallback(() => {
    const request = ++requestId.current;
    setLoading(true);
    setLoadError(false);
    void listLocalSales()
      .then((items) => {
        if (requestId.current === request) {
          setSales(items);
          if (savedSaleId)
            list.current?.scrollToOffset({ offset: 0, animated: false });
        }
      })
      .catch(() => {
        if (requestId.current === request) setLoadError(true);
      })
      .finally(() => {
        if (requestId.current === request) setLoading(false);
      });
  }, [savedSaleId]);

  useFocusEffect(
    useCallback(() => {
      reload();
      return () => {
        requestId.current += 1;
      };
    }, [reload]),
  );

  return (
    <ScreenContainer>
      <FlatList
        ref={list}
        data={sales}
        extraData={savedSaleId}
        keyExtractor={(sale) => sale.id}
        contentContainerStyle={screenStyles.listContent}
        ItemSeparatorComponent={Divider}
        ListHeaderComponent={
          <View style={screenStyles.listHeader}>
            <ScreenHeader
              title="Sales"
              description="Completed sales on this device."
            />
            <Button
              label="Add Sale"
              icon={Plus}
              onPress={() => {
                router.setParams({ savedSaleId: undefined });
                router.push('/add-sale');
              }}
            />
            {savedSaleId && sales.some((sale) => sale.id === savedSaleId) ? (
              <Text
                accessibilityLiveRegion="polite"
                style={[
                  typography.supportingText,
                  { color: colors.textPrimary },
                ]}
              >
                Sale saved. Stock updated on this device.
              </Text>
            ) : null}
            {loading ? (
              <Text
                accessibilityLiveRegion="polite"
                style={[
                  typography.supportingText,
                  { color: colors.textSecondary },
                ]}
              >
                Loading sales…
              </Text>
            ) : null}
            {loadError ? (
              <>
                <Text
                  accessibilityRole="alert"
                  style={[typography.supportingText, { color: colors.accent }]}
                >
                  Sales could not load.
                </Text>
                <Button
                  label="Retry loading sales"
                  variant="secondary"
                  onPress={reload}
                />
              </>
            ) : null}
          </View>
        }
        renderItem={({ item }) => (
          <View
            style={[
              styles.sale,
              item.id === savedSaleId && { backgroundColor: colors.surface },
            ]}
          >
            <Text
              style={[typography.productName, { color: colors.textPrimary }]}
            >
              Sale {item.id.slice(-8).toUpperCase()}
            </Text>
            <Text
              style={[
                typography.supportingText,
                { color: colors.textSecondary },
              ]}
            >
              {new Date(item.completedAt).toLocaleString()}
            </Text>
            {item.customerName ? (
              <Text style={[typography.body, { color: colors.textPrimary }]}>
                {item.customerName}
              </Text>
            ) : null}
            {item.paymentMethod ? (
              <Text
                style={[
                  typography.supportingText,
                  { color: colors.textSecondary },
                ]}
              >
                {paymentMethods.find(
                  (method) => method.value === item.paymentMethod,
                )?.label ?? item.paymentMethod}
              </Text>
            ) : null}
            <Text style={[typography.body, { color: colors.textPrimary }]}>
              {item.products}
            </Text>
            <Text
              style={[
                typography.supportingText,
                { color: colors.textSecondary },
              ]}
            >
              {item.lineCount} {item.lineCount === 1 ? 'item' : 'items'}
            </Text>
            <Text style={[typography.amount, { color: colors.textPrimary }]}>
              {formatPrice(item.totalMinor)}
            </Text>
          </View>
        )}
        ListEmptyComponent={
          !loading && !loadError ? (
            <EmptyState
              icon={ShoppingCart}
              title="No sales yet"
              description="Tap Add Sale to record your first sale."
            />
          ) : undefined
        }
      />
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  sale: { paddingVertical: spacing.md, gap: spacing.xs },
});
