import { useRouter } from 'expo-router';
import Package from 'lucide-react-native/icons/package';
import Plus from 'lucide-react-native/icons/plus';
import SearchX from 'lucide-react-native/icons/search-x';
import { useState } from 'react';
import { FlatList, Text, View } from 'react-native';

import { ProductRow } from '@/components/product-row';
import { Button } from '@/components/ui/button';
import { Divider } from '@/components/ui/divider';
import { EmptyState } from '@/components/ui/empty-state';
import {
  ScreenContainer,
  screenStyles,
} from '@/components/ui/screen-container';
import { ScreenHeader } from '@/components/ui/screen-header';
import { SearchBar } from '@/components/ui/search-bar';
import { useLocalProducts } from '@/products/use-local-products';
import { getTypography } from '@/theme/typography';
import { useTheme } from '@/theme/use-theme';

export default function InventoryScreen() {
  const router = useRouter();
  const { colors } = useTheme();
  const typography = getTypography();
  const [query, setQuery] = useState('');
  const { products, loading, loadError, reload } = useLocalProducts();
  const search = query.trim().toLowerCase();
  const filtered = products.filter(
    (product) =>
      !search ||
      product.name.toLowerCase().includes(search) ||
      product.sku?.toLowerCase().includes(search),
  );

  return (
    <ScreenContainer>
      <FlatList
        data={filtered}
        keyExtractor={(product) => product.id}
        renderItem={({ item }) => <ProductRow product={item} />}
        ItemSeparatorComponent={Divider}
        contentContainerStyle={screenStyles.listContent}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="on-drag"
        automaticallyAdjustKeyboardInsets
        ListHeaderComponent={
          <View style={screenStyles.listHeader}>
            <ScreenHeader title="Inventory" />
            <Button
              label="Add product"
              icon={Plus}
              onPress={() => router.push('/add-product')}
            />
            <SearchBar value={query} onChangeText={setQuery} />
            {(!loading || products.length > 0) && !loadError ? (
              <Text
                accessibilityLiveRegion="polite"
                style={[
                  typography.supportingText,
                  { color: colors.textSecondary },
                ]}
              >
                {filtered.length}{' '}
                {filtered.length === 1 ? 'product' : 'products'}
                {search ? ' found' : ''}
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
                Loading products…
              </Text>
            ) : null}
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
            ) : null}
            <Divider />
          </View>
        }
        ListEmptyComponent={
          !loading && !loadError ? (
            <EmptyState
              icon={search ? SearchX : Package}
              title={search ? 'No products found' : 'No products yet'}
              description={
                search
                  ? 'Try a different name or SKU, or clear the search.'
                  : 'Add a product to start your inventory.'
              }
            />
          ) : undefined
        }
      />
    </ScreenContainer>
  );
}
