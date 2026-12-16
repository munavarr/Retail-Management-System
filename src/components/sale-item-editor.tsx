import X from 'lucide-react-native/icons/x';
import { useRef, useState, type ComponentRef } from 'react';
import {
  Animated,
  KeyboardAvoidingView,
  Modal,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
  type StyleProp,
  type ViewStyle,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Button } from '@/components/ui/button';
import { IconButton } from '@/components/ui/icon-button';
import { Input } from '@/components/ui/input';
import { MotionPressable } from '@/components/ui/motion-pressable';
import { findUnit } from '@/products/catalog';
import { compareDecimal, formatPrice, parseDecimal } from '@/products/decimal';
import { calculateLineTotal } from '@/products/pricing';
import {
  resolveSaleEntry,
  saleEntryFields,
  saleSelectionKey,
  searchCutPieces,
  salePrice,
  saleSources,
  saleUnit,
  type SaleLine,
  type SaleProduct,
  type SaleSource,
} from '@/sales/sale';
import { controls, radius, spacing } from '@/theme/layout';
import { motionDuration, useMotionValue } from '@/theme/motion';
import { getTypography } from '@/theme/typography';
import { useTheme } from '@/theme/use-theme';

type SaleItemEditorProps = {
  product: SaleProduct;
  available: SaleProduct;
  lineId: string;
  existing?: SaleLine;
  otherLines: readonly SaleLine[];
  canAddAnother: boolean;
  disabled: boolean;
  error: string;
  onApply: (line: SaleLine, addAnother?: boolean) => void;
  onCancel: () => void;
};
type Field = 'stock' | 'quantity' | 'search';
function EntryField({
  name,
  label,
  productName,
  unit,
  value,
  onChange,
  editable,
  style,
  onLayout,
  onFocus,
  onBlur,
}: {
  name: Field;
  label: string;
  productName: string;
  unit: string;
  value: string;
  onChange: (value: string) => void;
  editable: boolean;
  style?: StyleProp<ViewStyle>;
  onLayout: (name: Field, y: number) => void;
  onFocus: (name: Field) => void;
  onBlur: () => void;
}) {
  const { colors } = useTheme();
  const typography = getTypography();
  return (
    <View
      style={[styles.group, style]}
      onLayout={(event) => onLayout(name, event.nativeEvent.layout.y)}
    >
      <Text style={[typography.label, { color: colors.textPrimary }]}>
        {label}
      </Text>
      <Input
        accessibilityLabel={`${productName}, ${label}`}
        value={value}
        onChangeText={onChange}
        keyboardType={
          name === 'search' || findUnit(unit)?.kind !== 'countable'
            ? 'decimal-pad'
            : 'number-pad'
        }
        editable={editable}
        maxLength={24}
        selectTextOnFocus
        onFocus={() => onFocus(name)}
        onBlur={onBlur}
      />
    </View>
  );
}

function positive(value: string) {
  if (!value.trim()) return false;
  try {
    return compareDecimal(parseDecimal(value, 6), '0') > 0;
  } catch {
    return false;
  }
}

export function SaleItemEditor(props: SaleItemEditorProps) {
  const [shown, setShown] = useState(false);
  return (
    <Modal
      visible
      transparent
      animationType="none"
      onShow={() => setShown(true)}
      onRequestClose={props.onCancel}
    >
      <SaleItemForm key={props.lineId} {...props} shown={shown} />
    </Modal>
  );
}

function SaleItemForm({
  product,
  available,
  lineId,
  existing,
  otherLines,
  canAddAnother,
  disabled,
  error,
  onApply,
  onCancel,
  shown,
}: SaleItemEditorProps & { shown: boolean }) {
  const { colors } = useTheme();
  const typography = getTypography();
  const { fontScale } = useWindowDimensions();
  const fieldBasis = 220 * Math.max(1, fontScale);
  const entrance = useMotionValue(shown ? 1 : 0, motionDuration.screen);
  const scroll = useRef<ComponentRef<typeof ScrollView>>(null);
  const focused = useRef<Field | null>(null);
  const amountFieldsY = useRef(0);
  const positions = useRef<Record<Field, number>>({
    stock: 0,
    quantity: 0,
    search: 0,
  });
  const dual = !!product.secondaryUnit;
  const fields = saleEntryFields(product, available);
  const showStock = fields.stock || existing?.mode === 'complete';
  const used = new Set(otherLines.map(saleSelectionKey));
  function alreadyAdded(
    mode: SaleLine['mode'],
    source: SaleSource,
    pieceId: string | null,
  ) {
    return used.has(
      saleSelectionKey({ productId: product.id, mode, source, pieceId }),
    );
  }
  const stockAdded = alreadyAdded('complete', 'stock', null);
  const quantityAdded =
    fields.quantity &&
    saleSources(available, 'quantity').every((item) =>
      alreadyAdded('quantity', item.source, item.pieceId),
    );
  const [stock, setStock] = useState(
    existing?.mode === 'complete' ? existing.quantity : '',
  );
  const [quantity, setQuantity] = useState(
    existing?.mode === 'quantity' ? existing.quantity : '',
  );
  const [source, setSource] = useState<SaleSource | null>(
    existing?.source ?? null,
  );
  const [pieceId, setPieceId] = useState<string | null>(
    existing?.pieceId ?? null,
  );
  const [search, setSearch] = useState('');
  let entry: ReturnType<typeof resolveSaleEntry> | null = null;
  let inputError = '';
  try {
    entry = resolveSaleEntry(product, { stock, quantity });
  } catch (error) {
    if (stock.trim() || quantity.trim())
      inputError = error instanceof Error ? error.message : 'Check the amount.';
  }
  const mode =
    entry?.mode ??
    (positive(quantity) || ((!showStock || stockAdded) && fields.quantity)
      ? 'quantity'
      : 'complete');
  const unit = saleUnit(product, mode);
  const symbol = findUnit(unit)?.symbol ?? unit;
  const price = salePrice(product, mode);
  const sources = saleSources(available, mode);
  const chooseSource =
    mode === 'quantity' &&
    product.trackingMode === 'separate' &&
    (dual || product.pieces.length > 0);
  const chosenSource = chooseSource ? source : 'stock';
  const chosenPiece = chosenSource === 'piece' ? pieceId : null;
  const selected = sources.find(
    (item) => item.source === chosenSource && item.pieceId === chosenPiece,
  );
  const hasStock = sources.some(
    (item) => compareDecimal(item.available, '0') > 0,
  );
  if (
    entry &&
    selected &&
    compareDecimal(entry.quantity, selected.available) > 0
  )
    inputError = `Only ${selected.available} ${symbol} is available from this source after other cart items.`;
  const stockError = !hasStock
    ? 'No stock is available after other cart items.'
    : chosenSource && !selected
      ? 'Choose an available stock source.'
      : '';
  const duplicate =
    entry && chosenSource && alreadyAdded(entry.mode, chosenSource, chosenPiece)
      ? 'Already in Sale Items. Edit the existing line to change its amount.'
      : '';
  const amount = entry ? calculateLineTotal(entry.quantity, price) : null;
  let matches: SaleProduct['pieces'] = [];
  let searchError = '';
  try {
    matches = searchCutPieces(available.pieces, search);
  } catch (error) {
    searchError =
      error instanceof Error ? error.message : 'Check the piece size.';
  }
  const matchedIds = new Set(matches.map((piece) => piece.id));
  const sourcesByPiece = new Map(
    sources
      .filter((item) => item.source === 'piece')
      .map((item) => [item.pieceId, item]),
  );
  const pieceNumbers = new Map(
    product.pieces.map((piece, index) => [piece.id, index + 1]),
  );
  const pieceSources = matches.flatMap((piece) => {
    const item = sourcesByPiece.get(piece.id);
    return item ? [item] : [];
  });
  const standardSources = sources.filter(
    (item) =>
      item.source !== 'piece' &&
      (item.source !== 'full' ||
        item.available !== '0' ||
        chosenSource === 'full'),
  );

  function keepInputVisible() {
    if (focused.current)
      scroll.current?.scrollTo({
        y:
          positions.current[focused.current] +
          (focused.current === 'search' ? 0 : amountFieldsY.current),
        animated: false,
      });
  }
  function recordFieldLayout(name: Field, y: number) {
    positions.current[name] = y;
    if (focused.current === name) keepInputVisible();
  }
  function focusField(name: Field) {
    focused.current = name;
    keepInputVisible();
  }
  function blurField() {
    focused.current = null;
  }
  function sourceChoice(item: (typeof sources)[number]) {
    const label =
      item.source === 'full'
        ? `Full item · ${product.secondaryQuantity} ${symbol} each\n${available.primaryStock} ${findUnit(product.primaryUnit)?.symbol ?? product.primaryUnit} available`
        : item.source === 'piece'
          ? `Cut piece ${pieceNumbers.get(item.pieceId ?? '')} · ${item.available} ${symbol} available`
          : `Loose stock · ${item.available} ${symbol} available`;
    const checked =
      item.source === chosenSource && item.pieceId === chosenPiece;
    const added = alreadyAdded(mode, item.source, item.pieceId);
    const unavailable = disabled || item.available === '0' || added;
    return (
      <MotionPressable
        key={item.pieceId ?? item.source}
        accessibilityRole="radio"
        accessibilityLabel={`${label}${added ? ', already in Sale Items' : ''}`}
        accessibilityState={{ checked, disabled: unavailable }}
        disabled={unavailable}
        onPress={() => {
          setSource(item.source);
          setPieceId(item.pieceId);
        }}
        style={[
          styles.choice,
          {
            flexBasis: fieldBasis,
            borderColor: checked ? colors.accent : colors.controlBorder,
            backgroundColor: checked ? colors.surface : colors.background,
          },
        ]}
      >
        <Text
          style={[
            typography.label,
            { color: checked ? colors.accent : colors.textPrimary },
          ]}
        >
          {label}
          {added ? ' · Added' : ''}
        </Text>
      </MotionPressable>
    );
  }
  const primarySymbol =
    findUnit(product.primaryUnit)?.symbol ?? product.primaryUnit;
  const quantityUnit = saleUnit(product, 'quantity');
  const quantitySymbol = findUnit(quantityUnit)?.symbol ?? quantityUnit;
  const cannotApply =
    disabled ||
    !entry ||
    !selected ||
    !!inputError ||
    !!stockError ||
    !!duplicate;
  function apply(addAnother = false) {
    if (!cannotApply && entry && chosenSource)
      onApply(
        {
          id: lineId,
          productId: product.id,
          ...entry,
          source: chosenSource,
          pieceId: chosenPiece,
        },
        addAnother,
      );
  }
  return (
    <SafeAreaView
      edges={['top', 'bottom', 'left', 'right']}
      style={styles.overlay}
    >
      <Animated.View
        pointerEvents="none"
        style={[
          StyleSheet.absoluteFill,
          styles.backdrop,
          { opacity: entrance },
        ]}
      />
      <KeyboardAvoidingView
        style={styles.modalPosition}
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
      >
        <Animated.View
          accessibilityViewIsModal
          style={[
            styles.sheet,
            {
              opacity: entrance,
              transform: [
                {
                  scale: entrance.interpolate({
                    inputRange: [0, 1],
                    outputRange: [0.98, 1],
                  }),
                },
              ],
              backgroundColor: colors.background,
              borderColor: colors.border,
            },
          ]}
        >
          <View style={styles.header}>
            <Text
              accessibilityRole="header"
              style={[
                typography.sectionHeading,
                styles.grow,
                { color: colors.textPrimary },
              ]}
            >
              {existing ? 'Edit item' : 'Add item'}
            </Text>
            <IconButton icon={X} label="Close item" onPress={onCancel} />
          </View>
          <ScrollView
            ref={scroll}
            style={styles.body}
            contentContainerStyle={styles.content}
            keyboardShouldPersistTaps="handled"
            keyboardDismissMode="on-drag"
            onLayout={keepInputVisible}
          >
            <Text
              style={[typography.productName, { color: colors.textPrimary }]}
            >
              {product.name}
            </Text>
            {!showStock && fields.quantity ? (
              <Text
                style={[
                  typography.supportingText,
                  { color: colors.textSecondary },
                ]}
              >
                Enter the quantity to sell in{' '}
                {findUnit(saleUnit(product, 'quantity'))?.symbol ??
                  saleUnit(product, 'quantity')}
                .
              </Text>
            ) : null}
            {stockAdded && showStock ? (
              <Text
                style={[
                  typography.supportingText,
                  { color: colors.textSecondary },
                ]}
              >
                Stock is already in Sale Items. Use Edit to change that line.
              </Text>
            ) : null}
            {quantityAdded && fields.quantity ? (
              <Text
                style={[
                  typography.supportingText,
                  { color: colors.textSecondary },
                ]}
              >
                These quantity sources are already in Sale Items. Use Edit to
                change them.
              </Text>
            ) : null}
            {showStock && fields.quantity ? (
              <Text
                style={[
                  typography.supportingText,
                  { color: colors.textSecondary },
                ]}
              >
                Enter Stock or Quantity. Clear the amount to switch.
              </Text>
            ) : null}
            {showStock || fields.quantity ? (
              <View
                style={styles.amountFields}
                onLayout={({ nativeEvent }) => {
                  amountFieldsY.current = nativeEvent.layout.y;
                  keepInputVisible();
                }}
              >
                {showStock ? (
                  <EntryField
                    name="stock"
                    label={`Stock (${primarySymbol}) · ${formatPrice(product.sellingPriceMinor)} / ${primarySymbol}`}
                    productName={product.name}
                    unit={product.primaryUnit}
                    value={stock}
                    onChange={setStock}
                    editable={!disabled && !positive(quantity) && !stockAdded}
                    style={[styles.amountField, { flexBasis: fieldBasis }]}
                    onLayout={recordFieldLayout}
                    onFocus={focusField}
                    onBlur={blurField}
                  />
                ) : null}
                {fields.quantity ? (
                  <EntryField
                    name="quantity"
                    label={`Quantity (${quantitySymbol}) · ${formatPrice(salePrice(product, 'quantity'))} / ${quantitySymbol}`}
                    productName={product.name}
                    unit={quantityUnit}
                    value={quantity}
                    onChange={setQuantity}
                    editable={!disabled && !positive(stock) && !quantityAdded}
                    style={[styles.amountField, { flexBasis: fieldBasis }]}
                    onLayout={recordFieldLayout}
                    onFocus={focusField}
                    onBlur={blurField}
                  />
                ) : null}
              </View>
            ) : null}
            {!chooseSource ? (
              <Text
                style={[
                  typography.supportingText,
                  { color: colors.textSecondary },
                ]}
              >
                {selected?.available ?? '0'} {symbol} available after other cart
                items
              </Text>
            ) : null}
            {chooseSource ? (
              <>
                <Text
                  accessibilityRole="header"
                  style={[typography.label, { color: colors.textPrimary }]}
                >
                  Choose stock source
                </Text>
                {standardSources.length ? (
                  <View
                    accessibilityRole="radiogroup"
                    accessibilityLabel="Full item or loose stock"
                    style={styles.choices}
                  >
                    {standardSources.map(sourceChoice)}
                  </View>
                ) : null}
                <EntryField
                  name="search"
                  label={`Find cut piece by ${findUnit(quantityUnit)?.dimension === 'length' ? 'length' : 'quantity'} (${quantitySymbol})`}
                  productName={product.name}
                  unit={quantityUnit}
                  value={search}
                  onChange={setSearch}
                  editable={!disabled}
                  onLayout={recordFieldLayout}
                  onFocus={focusField}
                  onBlur={blurField}
                />
                <Text
                  style={[
                    typography.supportingText,
                    { color: colors.textSecondary },
                  ]}
                >
                  Search independently of the sale quantity. Exact matches
                  appear first, then shorter pieces.
                </Text>
                {searchError ? (
                  <Text
                    accessibilityRole="alert"
                    style={[
                      typography.supportingText,
                      { color: colors.accent },
                    ]}
                  >
                    {searchError}
                  </Text>
                ) : null}
                {pieceSources.length ? (
                  <View
                    accessibilityRole="radiogroup"
                    accessibilityLabel="Existing cut pieces"
                    style={styles.choices}
                  >
                    {pieceSources.map(sourceChoice)}
                  </View>
                ) : null}
                {!pieceSources.length && !searchError ? (
                  <Text
                    style={[
                      typography.supportingText,
                      { color: colors.textSecondary },
                    ]}
                  >
                    No matching cut pieces.
                  </Text>
                ) : null}
                {chosenPiece && selected && !matchedIds.has(chosenPiece) ? (
                  <Text
                    style={[
                      typography.supportingText,
                      { color: colors.textSecondary },
                    ]}
                  >
                    Selected cut piece{' '}
                    {product.pieces.findIndex(
                      (piece) => piece.id === chosenPiece,
                    ) + 1}
                    : {selected.available} {symbol}
                  </Text>
                ) : null}
                {chosenSource === 'full' ? (
                  <Text
                    style={[
                      typography.supportingText,
                      { color: colors.textSecondary },
                    ]}
                  >
                    Uses one full item. Any remaining quantity is saved as a new
                    piece.
                  </Text>
                ) : null}
              </>
            ) : null}
            {duplicate || inputError || stockError || error ? (
              <Text
                accessibilityRole="alert"
                accessibilityLiveRegion="polite"
                style={[typography.supportingText, { color: colors.accent }]}
              >
                {duplicate || inputError || stockError || error}
              </Text>
            ) : null}
            {existing && canAddAnother ? (
              <Button
                label="Update & add another option"
                variant="secondary"
                accessibilityHint="Save this item, then add a different stock type or source for this product"
                disabled={cannotApply}
                onPress={() => apply(true)}
              />
            ) : null}
          </ScrollView>
          <View style={[styles.footer, { borderColor: colors.border }]}>
            <View
              style={[
                styles.footerTotal,
                { flexBasis: 120 * Math.max(1, fontScale) },
              ]}
            >
              <Text style={[typography.label, { color: colors.textSecondary }]}>
                Item total
              </Text>
              <Text
                accessibilityLabel={`Item total ${amount === null ? '—' : formatPrice(amount)}`}
                accessibilityLiveRegion="polite"
                style={[typography.amount, { color: colors.textPrimary }]}
              >
                {amount === null ? '—' : formatPrice(amount)}
              </Text>
            </View>
            <View
              style={[
                styles.footerAction,
                { flexBasis: 140 * Math.max(1, fontScale) },
              ]}
            >
              <Button
                label={existing ? 'Update item' : 'Add to sale'}
                disabled={cannotApply}
                onPress={() => apply()}
              />
            </View>
          </View>
        </Animated.View>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}
const styles = StyleSheet.create({
  overlay: { flex: 1 },
  backdrop: { backgroundColor: 'rgba(0, 0, 0, 0.35)' },
  modalPosition: {
    flex: 1,
    justifyContent: 'center',
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.md,
  },
  sheet: {
    width: '100%',
    maxWidth: 720,
    alignSelf: 'center',
    maxHeight: '100%',
    flexShrink: 1,
    borderWidth: StyleSheet.hairlineWidth,
    borderRadius: radius.modal,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.xs,
  },
  grow: { flex: 1, minWidth: 0 },
  body: { flexGrow: 0, flexShrink: 1 },
  content: {
    paddingHorizontal: spacing.md,
    paddingTop: spacing.sm,
    paddingBottom: spacing.md,
    gap: spacing.sm,
  },
  amountFields: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.md },
  amountField: { flexGrow: 1, flexShrink: 1, minWidth: 0 },
  footer: {
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: spacing.md,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  footerTotal: { flexGrow: 1, flexShrink: 1, minWidth: 0 },
  footerAction: { flexGrow: 1, flexShrink: 1, minWidth: 0 },
  group: { gap: spacing.xs },
  choices: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  choice: {
    flexGrow: 1,
    flexShrink: 1,
    minWidth: 0,
    minHeight: controls.minTouchTarget,
    borderWidth: 1,
    borderRadius: radius.button,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    justifyContent: 'center',
  },
});
