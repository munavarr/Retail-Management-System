import { Stack, useFocusEffect, useRouter } from 'expo-router';
import {
  useCallback,
  useMemo,
  useRef,
  useState,
  type PropsWithChildren,
} from 'react';
import Check from 'lucide-react-native/icons/check';
import {
  AccessibilityInfo,
  Alert,
  BackHandler,
  FlatList,
  ScrollView,
  Keyboard,
  KeyboardAvoidingView,
  Platform,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
  type StyleProp,
  type ViewStyle,
} from 'react-native';
import {
  SafeAreaView,
  useSafeAreaInsets,
} from 'react-native-safe-area-context';

import { SaleCartRow } from '@/components/sale-cart-row';
import { SaleItemEditor } from '@/components/sale-item-editor';
import {
  saleProductCardHeight,
  SaleProductRow,
} from '@/components/sale-product-row';
import { Button } from '@/components/ui/button';
import { Divider } from '@/components/ui/divider';
import { Input } from '@/components/ui/input';
import { MotionPressable } from '@/components/ui/motion-pressable';
import { SearchBar } from '@/components/ui/search-bar';
import { formatPrice } from '@/products/decimal';
import { saveLocalSale } from '@/products/local-products';
import {
  paymentMethods,
  canAddSaleProduct,
  filterSaleProducts,
  type PaymentMethod,
  prepareSale,
  SaleValidationError,
  type PreparedSaleLine,
  type SaleLine,
  type SaleProduct,
} from '@/sales/sale';
import { useSaleProducts } from '@/sales/use-sale-products';
import { controls, iconSizes, radius, spacing } from '@/theme/layout';
import { useLayoutTransition } from '@/theme/motion';
import { getTypography } from '@/theme/typography';
import { useTheme } from '@/theme/use-theme';

const CONTENT_MAX_WIDTH = 960;
type EditingItem = { productId: string; lineId: string };

function SaleSection({
  title,
  compact = false,
  style,
  children,
}: PropsWithChildren<{
  title: string;
  compact?: boolean;
  style?: StyleProp<ViewStyle>;
}>) {
  const { colors } = useTheme();
  const typography = getTypography();
  return (
    <View style={[compact ? styles.field : styles.section, style]}>
      <Text
        accessibilityRole="header"
        style={[
          compact ? typography.label : typography.sectionHeading,
          { color: colors.textPrimary },
        ]}
      >
        {title}
      </Text>
      {children}
    </View>
  );
}
function DetailRow({ label, value }: { label: string; value: string }) {
  const { colors } = useTheme();
  const typography = getTypography();
  return (
    <View style={styles.detailRow}>
      <Text
        style={[
          typography.label,
          styles.detailLabel,
          { color: colors.textSecondary },
        ]}
      >
        {label}
      </Text>
      <Text
        style={[
          typography.body,
          styles.detailValue,
          { color: colors.textPrimary },
        ]}
      >
        {value}
      </Text>
    </View>
  );
}

export default function AddSaleScreen() {
  const router = useRouter();
  const { colors } = useTheme();
  const typography = getTypography();
  const animateLayout = useLayoutTransition();
  const { products, loading, loadError, reload } = useSaleProducts();
  const { width, fontScale } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const textScale = Math.max(1, fontScale);
  const fieldBasis = 280 * textScale;
  const contentWidth =
    Math.min(width - insets.left - insets.right, CONTENT_MAX_WIDTH) -
    spacing.lg * 2;
  const productCardWidth = Math.min(216 * textScale, contentWidth);
  const productCardHeight = Math.ceil(
    saleProductCardHeight +
      (textScale - 1) *
        (typography.productName.lineHeight * 2 +
          typography.amount.lineHeight +
          typography.supportingText.lineHeight +
          typography.button.lineHeight),
  );
  const [customerName, setCustomerName] = useState('');
  const [productQuery, setProductQuery] = useState('');
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('cash');
  const [cart, setCart] = useState<PreparedSaleLine[]>([]);
  const [editing, setEditing] = useState<EditingItem | null>(null);
  const [message, setMessage] = useState('');
  const [itemError, setItemError] = useState('');
  const [saving, setSaving] = useState(false);
  const savingNow = useRef(false);
  // Event guards update synchronously, before React renders queued taps.
  const cartNow = useRef<PreparedSaleLine[]>([]);
  const editingNow = useRef<EditingItem | null>(null);
  const removalPending = useRef(false);
  const nextLine = useRef(0);
  const productList = useRef<FlatList<SaleProduct>>(null);

  useFocusEffect(
    useCallback(() => {
      const subscription = BackHandler.addEventListener(
        'hardwareBackPress',
        () => savingNow.current,
      );
      return () => subscription.remove();
    }, []),
  );

  const calculation = useMemo(() => {
    try {
      return { sale: prepareSale(products, cart), error: '' };
    } catch (error) {
      return {
        sale: null,
        error: error instanceof Error ? error.message : 'Check the cart.',
      };
    }
  }, [products, cart]);
  const reservation = useMemo(() => {
    try {
      return prepareSale(
        products,
        cart.filter((line) => line.id !== editing?.lineId),
      );
    } catch {
      return null;
    }
  }, [products, cart, editing?.lineId]);
  const current = products.find((product) => product.id === editing?.productId);
  const available = reservation?.remaining.find(
    (product) => product.id === editing?.productId,
  );
  const existing = cart.find((line) => line.id === editing?.lineId);
  const displayedCart = calculation.sale?.lines ?? cart;
  const addedProductIds = useMemo(
    () => new Set(cart.map((line) => line.productId)),
    [cart],
  );
  const availableProducts = (calculation.sale?.remaining ?? products).filter(
    (product) =>
      addedProductIds.has(product.id) || canAddSaleProduct(product, cart),
  );
  const listedProducts = filterSaleProducts(availableProducts, productQuery);
  const total =
    calculation.sale?.totalMinor ??
    cart.reduce((sum, line) => sum + BigInt(line.totalMinor), 0n).toString();
  const error = message || (!loading ? calculation.error : '');
  const remainingProduct = calculation.sale?.remaining.find(
    (product) => product.id === editing?.productId,
  );

  function changeEditing(item: EditingItem | null) {
    editingNow.current = item;
    setEditing(item);
  }

  function changeCart(items: PreparedSaleLine[]) {
    cartNow.current = items;
    setCart(items);
  }

  function openItem(product: SaleProduct, line?: SaleLine) {
    if (savingNow.current || editingNow.current || removalPending.current)
      return;
    if (
      !line &&
      (cartNow.current.some((item) => item.productId === product.id) ||
        !canAddSaleProduct(product, cartNow.current))
    )
      return;
    if (line && !cartNow.current.some((item) => item.id === line.id)) return;
    Keyboard.dismiss();
    changeEditing({
      productId: product.id,
      lineId: line?.id ?? `line-${++nextLine.current}`,
    });
    setItemError('');
    setMessage('');
  }

  function applyItem(line: SaleLine, addAnother = false) {
    if (
      savingNow.current ||
      loading ||
      loadError ||
      editingNow.current?.lineId !== line.id ||
      editingNow.current.productId !== line.productId
    )
      return;
    const previous = cartNow.current.find((item) => item.id === line.id);
    const candidate = previous
      ? cartNow.current.map((item) => (item.id === line.id ? line : item))
      : [...cartNow.current, line];
    try {
      const checked = prepareSale(products, candidate);
      const remaining = checked.remaining.find(
        (product) => product.id === line.productId,
      );
      const continueAdding =
        previous &&
        addAnother &&
        remaining &&
        canAddSaleProduct(remaining, checked.lines);
      animateLayout();
      changeCart(checked.lines);
      changeEditing(
        continueAdding
          ? { productId: line.productId, lineId: `line-${++nextLine.current}` }
          : null,
      );
      setItemError('');
      setMessage('');
      Keyboard.dismiss();
      AccessibilityInfo.announceForAccessibility(
        `${previous ? 'Item updated' : 'Item added'}. Sale total ${formatPrice(checked.totalMinor)}.${addAnother && !continueAdding ? ' No other sale options are available.' : ''}`,
      );
    } catch (error) {
      setItemError(error instanceof Error ? error.message : 'Check the item.');
    }
  }

  function removeItem(line: PreparedSaleLine) {
    if (savingNow.current || editingNow.current || removalPending.current)
      return;
    removalPending.current = true;
    const cancel = () => {
      removalPending.current = false;
    };
    Alert.alert(
      'Remove from sale?',
      `Remove “${line.productName}” from this sale?`,
      [
        { text: 'Cancel', style: 'cancel', isPreferred: true, onPress: cancel },
        {
          text: 'Remove',
          style: 'destructive',
          onPress: () => {
            cancel();
            if (
              savingNow.current ||
              !cartNow.current.some((item) => item.id === line.id)
            )
              return;
            animateLayout();
            changeCart(cartNow.current.filter((item) => item.id !== line.id));
            setMessage('');
            AccessibilityInfo.announceForAccessibility(
              `${line.productName} removed from the sale.`,
            );
          },
        },
      ],
      { cancelable: true, onDismiss: cancel },
    );
  }

  async function save() {
    if (
      savingNow.current ||
      editingNow.current ||
      removalPending.current ||
      !cartNow.current.length ||
      loading ||
      loadError ||
      calculation.error
    )
      return;
    savingNow.current = true;
    setSaving(true);
    setMessage('');
    Keyboard.dismiss();
    let saleId: string;
    try {
      saleId = await saveLocalSale(cartNow.current, {
        customerName,
        paymentMethod,
      });
    } catch (error) {
      setMessage(
        error instanceof SaleValidationError
          ? error.message
          : 'Could not save on this device. Your cart is kept; please try again.',
      );
      reload();
      savingNow.current = false;
      setSaving(false);
      return;
    }
    // Keep the guard closed after commit, including queued presses during navigation.
    AccessibilityInfo.announceForAccessibility(
      'Sale saved and stock updated on this device.',
    );
    router.dismissTo({ pathname: '/sales', params: { savedSaleId: saleId } });
  }

  return (
    <SafeAreaView
      edges={['top', 'bottom', 'left', 'right']}
      style={[styles.screen, { backgroundColor: colors.background }]}
    >
      <Stack.Screen options={{ gestureEnabled: !saving }} />
      <KeyboardAvoidingView
        style={styles.screen}
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
        accessibilityElementsHidden={!!editing}
        importantForAccessibility={editing ? 'no-hide-descendants' : 'auto'}
      >
        <ScrollView
          contentContainerStyle={styles.content}
          keyboardShouldPersistTaps="handled"
          keyboardDismissMode="on-drag"
          automaticallyAdjustKeyboardInsets={false}
        >
          <View style={styles.customerPayment}>
            <SaleSection
              title="Customer Name (optional)"
              compact
              style={[styles.formField, { flexBasis: fieldBasis }]}
            >
              <Input
                accessibilityLabel="Customer Name (optional)"
                placeholder="Enter customer name"
                value={customerName}
                onChangeText={setCustomerName}
                editable={!saving}
                maxLength={160}
                autoCapitalize="words"
              />
            </SaleSection>
            <SaleSection
              title="Payment Method"
              compact
              style={[styles.formField, { flexBasis: fieldBasis }]}
            >
              <View
                accessibilityRole="radiogroup"
                accessibilityLabel="Payment Method"
                style={styles.methods}
              >
                {paymentMethods.map((method) => (
                  <MotionPressable
                    key={method.value}
                    accessibilityRole="radio"
                    accessibilityLabel={method.label}
                    accessibilityState={{
                      checked: paymentMethod === method.value,
                      disabled: saving,
                    }}
                    disabled={saving}
                    onPress={() => setPaymentMethod(method.value)}
                    style={[
                      styles.method,
                      {
                        minWidth: Math.min(80 * textScale, contentWidth),
                        borderColor:
                          paymentMethod === method.value
                            ? colors.accent
                            : colors.controlBorder,
                        backgroundColor:
                          paymentMethod === method.value
                            ? colors.surface
                            : colors.background,
                      },
                    ]}
                  >
                    <Text
                      style={[
                        typography.button,
                        {
                          color:
                            paymentMethod === method.value
                              ? colors.accent
                              : colors.textPrimary,
                        },
                      ]}
                    >
                      {method.label}
                    </Text>
                    <Check
                      size={iconSizes.inline}
                      color={
                        paymentMethod === method.value
                          ? colors.accent
                          : 'transparent'
                      }
                      accessible={false}
                    />
                  </MotionPressable>
                ))}
              </View>
            </SaleSection>
          </View>
          <SaleSection title="Products">
            <SearchBar
              value={productQuery}
              onChangeText={(value) => {
                setProductQuery(value);
                productList.current?.scrollToOffset({
                  offset: 0,
                  animated: false,
                });
              }}
              includeBarcode
              editable={!saving}
            />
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
                  Products could not load. Your form is kept.
                </Text>
                <Button
                  label="Retry loading products"
                  variant="secondary"
                  disabled={saving}
                  onPress={reload}
                />
              </>
            ) : null}
            {listedProducts.length ? (
              <FlatList
                ref={productList}
                horizontal
                style={[styles.productList, { height: productCardHeight }]}
                showsHorizontalScrollIndicator={false}
                extraData={cart}
                directionalLockEnabled
                nestedScrollEnabled
                data={listedProducts}
                keyExtractor={(product) => product.id}
                contentContainerStyle={styles.products}
                keyboardShouldPersistTaps="handled"
                renderItem={({ item }) => (
                  <SaleProductRow
                    product={item}
                    disabled={saving || loading || loadError}
                    added={addedProductIds.has(item.id)}
                    canAdd={canAddSaleProduct(item, cart)}
                    height={productCardHeight}
                    width={productCardWidth}
                    onPress={() => openItem(item)}
                  />
                )}
              />
            ) : !loading && !loadError ? (
              <Text style={[typography.body, { color: colors.textSecondary }]}>
                {availableProducts.length && productQuery.trim()
                  ? 'No matching products.'
                  : products.length
                    ? 'No products available for sale.'
                    : 'No products yet. Add products in Inventory.'}
              </Text>
            ) : null}
          </SaleSection>
          <SaleSection
            title={`Sale Items${cart.length ? ` (${cart.length})` : ''}`}
          >
            {!displayedCart.length ? (
              <Text style={[typography.body, { color: colors.textSecondary }]}>
                No items yet. Tap Add on a product.
              </Text>
            ) : (
              displayedCart.map((item) => {
                const product = products.find(
                  (product) => product.id === item.productId,
                );
                return (
                  <SaleCartRow
                    key={item.id}
                    line={item}
                    product={product}
                    saving={saving}
                    canEdit={!loading && !loadError && !!product}
                    onEdit={() => {
                      if (product) openItem(product, item);
                    }}
                    onRemove={() => removeItem(item)}
                  />
                );
              })
            )}
          </SaleSection>

          <SaleSection title="Summary">
            <DetailRow label="Sale items" value={String(cart.length)} />
            <Divider />
            <View style={styles.totalRow}>
              <Text
                style={[
                  typography.sectionHeading,
                  { color: colors.textPrimary },
                ]}
              >
                Total
              </Text>
              <Text
                accessibilityLabel={`Sale total ${formatPrice(total)}`}
                accessibilityLiveRegion="polite"
                style={[
                  typography.amount,
                  styles.totalAmount,
                  { color: colors.textPrimary },
                ]}
              >
                {formatPrice(total)}
              </Text>
            </View>
          </SaleSection>
          <View style={styles.section}>
            {error ? (
              <Text
                accessibilityRole="alert"
                accessibilityLiveRegion="assertive"
                style={[typography.supportingText, { color: colors.accent }]}
              >
                {error}
              </Text>
            ) : null}
            <Button
              label={saving ? 'Saving…' : 'Save Sale'}
              loading={saving}
              disabled={
                !cart.length ||
                !!editing ||
                loading ||
                loadError ||
                !!calculation.error
              }
              onPress={() => {
                void save();
              }}
            />
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
      {editing && current ? (
        <SaleItemEditor
          product={current}
          available={available ?? current}
          lineId={editing.lineId}
          existing={existing}
          otherLines={cart.filter((line) => line.id !== editing.lineId)}
          canAddAnother={
            !!remainingProduct && canAddSaleProduct(remainingProduct, cart)
          }
          disabled={saving || loading || loadError || !reservation}
          error={
            itemError ||
            (!reservation
              ? 'Edit or remove the other unavailable cart items first.'
              : '')
          }
          onApply={applyItem}
          onCancel={() => {
            Keyboard.dismiss();
            changeEditing(null);
            setItemError('');
          }}
        />
      ) : null}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  content: {
    width: '100%',
    maxWidth: CONTENT_MAX_WIDTH,
    alignSelf: 'center',
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.md,
    gap: spacing.lg,
  },
  section: { gap: spacing.sm },
  field: { gap: spacing.xs },
  customerPayment: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'flex-start',
    gap: spacing.md,
  },
  formField: { flexGrow: 1, flexShrink: 1, minWidth: 0 },
  detailRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'baseline',
    justifyContent: 'space-between',
    gap: spacing.sm,
  },
  detailLabel: { maxWidth: '100%' },
  detailValue: { flexShrink: 1, textAlign: 'right' },
  totalRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'baseline',
    justifyContent: 'space-between',
    gap: spacing.sm,
  },
  totalAmount: { flexShrink: 1 },
  productList: { flexGrow: 0, flexShrink: 0 },
  products: { gap: spacing.sm, alignItems: 'flex-start' },
  methods: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  method: {
    minHeight: controls.minTouchTarget,
    flexBasis: 0,
    flexGrow: 1,
    flexDirection: 'row',
    gap: spacing.xs,
    borderWidth: 1,
    borderRadius: radius.button,
    paddingVertical: spacing.sm,
    paddingHorizontal: spacing.sm,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
