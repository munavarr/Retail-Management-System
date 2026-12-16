import { useRouter } from 'expo-router';
import type { LucideIcon } from 'lucide-react-native';
import Boxes from 'lucide-react-native/icons/boxes';
import Droplets from 'lucide-react-native/icons/droplets';
import IndianRupee from 'lucide-react-native/icons/indian-rupee';
import Package from 'lucide-react-native/icons/package';
import Percent from 'lucide-react-native/icons/percent';
import Plus from 'lucide-react-native/icons/plus';
import Ruler from 'lucide-react-native/icons/ruler';
import Save from 'lucide-react-native/icons/save';
import Scale from 'lucide-react-native/icons/scale';
import Square from 'lucide-react-native/icons/square';
import Tags from 'lucide-react-native/icons/tags';
import Trash2 from 'lucide-react-native/icons/trash-2';
import X from 'lucide-react-native/icons/x';
import {
  Children,
  useEffect,
  useRef,
  useState,
  type ComponentProps,
  type ComponentRef,
  type PropsWithChildren,
} from 'react';
import {
  AccessibilityInfo,
  Keyboard,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
} from 'react-native';
import {
  SafeAreaView,
  useSafeAreaInsets,
} from 'react-native-safe-area-context';

import { Button } from '@/components/ui/button';
import { Divider } from '@/components/ui/divider';
import { Input } from '@/components/ui/input';
import { MotionPressable } from '@/components/ui/motion-pressable';
import { ScreenHeader } from '@/components/ui/screen-header';
import {
  defaultCategories,
  findUnit,
  productFeatureFlags,
  units,
} from '@/products/catalog';
import {
  listLocalCategories,
  saveLocalProduct,
} from '@/products/local-products';
import {
  createProductDraft,
  prepareProduct,
  ProductValidationError,
  suggestTracking,
  type ProductDraft,
  type ProductErrors,
  type TrackingMode,
} from '@/products/product';
import {
  calculatePricing,
  resolveSecondaryPrice,
  type PriceSource,
} from '@/products/pricing';
import { controls, iconSizes, radius, spacing } from '@/theme/layout';
import { useLayoutTransition } from '@/theme/motion';
import { getTypography } from '@/theme/typography';
import { useTheme } from '@/theme/use-theme';

function Field({
  label,
  error,
  hint,
  compact = true,
  ...props
}: Omit<ComponentProps<typeof Input>, 'accessibilityLabel'> & {
  label: string;
  error?: string;
  hint?: string;
}) {
  const { colors } = useTheme();
  const typography = getTypography();
  return (
    <View style={styles.field}>
      <Text
        style={[
          compact ? typography.supportingText : typography.label,
          { color: colors.textPrimary },
        ]}
      >
        {label}
      </Text>
      <Input
        {...props}
        compact={compact}
        accessibilityLabel={label}
        accessibilityHint={error || hint}
      />
      {hint ? (
        <Text
          style={[typography.supportingText, { color: colors.textSecondary }]}
        >
          {hint}
        </Text>
      ) : null}
      {error ? (
        <Text
          accessibilityLiveRegion="polite"
          style={[typography.supportingText, { color: colors.accent }]}
        >
          {error}
        </Text>
      ) : null}
    </View>
  );
}

function FieldRow({ children }: PropsWithChildren) {
  const { width, fontScale } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const sideBySide =
    width - insets.left - insets.right - spacing.lg * 2 >=
    320 * Math.max(1, fontScale);
  return (
    <View style={[styles.fieldRow, !sideBySide && styles.stackedRow]}>
      {Children.map(children, (child) =>
        child ? (
          <View style={[styles.rowField, sideBySide && styles.halfField]}>
            {child}
          </View>
        ) : null,
      )}
    </View>
  );
}

function SelectTrigger({
  label,
  value,
  icon: Icon,
  expanded,
  disabled,
  onPress,
}: {
  label: string;
  value: string;
  icon: LucideIcon;
  expanded: boolean;
  disabled: boolean;
  onPress: () => void;
}) {
  const { colors } = useTheme();
  const typography = getTypography();
  const text = value ? `${label}: ${value}` : label;
  return (
    <MotionPressable
      accessibilityRole="button"
      accessibilityLabel={text}
      accessibilityState={{ expanded, disabled }}
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => [
        styles.select,
        {
          backgroundColor: colors.background,
          borderColor: expanded ? colors.accent : colors.controlBorder,
          opacity: disabled
            ? controls.disabledOpacity
            : pressed
              ? controls.pressedOpacity
              : 1,
        },
      ]}
    >
      <Icon
        size={iconSizes.inline}
        strokeWidth={controls.iconStroke}
        color={colors.textSecondary}
        accessible={false}
      />
      <Text
        style={[
          typography.input,
          styles.selectValue,
          { color: colors.textPrimary },
        ]}
      >
        {text}
      </Text>
    </MotionPressable>
  );
}

function Choices({
  label,
  value,
  options,
  onChange,
  disabled = false,
  stacked = false,
  grid = false,
}: {
  label: string;
  value: string;
  options: readonly { value: string; label: string }[];
  onChange: (value: string) => void;
  disabled?: boolean;
  stacked?: boolean;
  grid?: boolean;
}) {
  const { colors } = useTheme();
  const typography = getTypography();
  return (
    <View
      accessibilityRole="radiogroup"
      accessibilityLabel={label}
      style={[
        styles.choices,
        grid
          ? styles.gridChoices
          : stacked
            ? styles.dropdownChoices
            : styles.inlineChoices,
      ]}
    >
      {options.map((option) => {
        const choice = (
          <MotionPressable
            key={option.value}
            accessibilityRole="radio"
            accessibilityLabel={option.label}
            accessibilityState={{ checked: option.value === value, disabled }}
            disabled={disabled}
            onPress={() => onChange(option.value)}
            style={({ pressed }) => [
              styles.choice,
              !stacked && !grid && styles.inlineChoice,
              grid && styles.gridChoice,
              {
                borderColor:
                  option.value === value ? colors.accent : colors.border,
                backgroundColor:
                  option.value === value ? colors.surface : colors.background,
                opacity: disabled
                  ? controls.disabledOpacity
                  : pressed
                    ? controls.pressedOpacity
                    : 1,
              },
            ]}
          >
            <Text
              style={[
                typography.label,
                !stacked && !grid && styles.inlineChoiceLabel,
                {
                  color:
                    option.value === value ? colors.accent : colors.textPrimary,
                },
              ]}
            >
              {option.label}
            </Text>
          </MotionPressable>
        );
        return grid ? (
          <View key={option.value} style={styles.gridCell}>
            {choice}
          </View>
        ) : (
          choice
        );
      })}
    </View>
  );
}

function CategoryChoice({
  value,
  categories,
  onChange,
  error,
  notice,
  disabled,
  onTransition,
}: {
  value: string;
  categories: readonly string[];
  onChange: (value: string) => void;
  error?: string;
  notice?: string;
  disabled: boolean;
  onTransition: () => void;
}) {
  const { colors } = useTheme();
  const typography = getTypography();
  const [expanded, setExpanded] = useState(false);
  const [custom, setCustom] = useState(false);
  return (
    <View style={styles.field}>
      <SelectTrigger
        label="Category *"
        value={value}
        icon={Tags}
        disabled={disabled}
        expanded={expanded}
        onPress={() => {
          onTransition();
          setExpanded(!expanded);
        }}
      />
      {expanded ? (
        <View style={[styles.dropdown, { borderColor: colors.border }]}>
          <ScrollView
            style={styles.dropdownList}
            keyboardShouldPersistTaps="handled"
            nestedScrollEnabled
          >
            <Choices
              label="Categories"
              value={value}
              options={categories.map((category) => ({
                value: category,
                label: category,
              }))}
              stacked
              disabled={disabled}
              onChange={(category) => {
                onTransition();
                onChange(category);
                setCustom(false);
                setExpanded(false);
              }}
            />
          </ScrollView>
          <Button
            label="Custom category"
            icon={Plus}
            variant="secondary"
            disabled={disabled}
            onPress={() => {
              onTransition();
              setCustom(true);
              setExpanded(false);
              onChange('');
            }}
          />
        </View>
      ) : null}
      {custom ? (
        <Field
          label="Custom category *"
          value={value}
          onChangeText={onChange}
          error={error}
          editable={!disabled}
          maxLength={80}
          autoCapitalize="words"
          autoFocus
        />
      ) : error ? (
        <Text
          accessibilityLiveRegion="polite"
          style={[typography.supportingText, { color: colors.accent }]}
        >
          {error}
        </Text>
      ) : null}
      {notice ? (
        <Text
          style={[typography.supportingText, { color: colors.textSecondary }]}
        >
          {notice}
        </Text>
      ) : null}
    </View>
  );
}

function UnitChoice({
  label,
  value,
  onChange,
  exclude,
  allowNone = false,
  disabled,
  onTransition,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  exclude?: string;
  allowNone?: boolean;
  disabled: boolean;
  onTransition: () => void;
}) {
  const [expanded, setExpanded] = useState(false);
  const { colors } = useTheme();
  const unit = findUnit(value);
  const unitIcon =
    unit?.kind === 'countable'
      ? Package
      : unit?.dimension === 'mass'
        ? Scale
        : unit?.dimension === 'volume'
          ? Droplets
          : unit?.dimension === 'area'
            ? Square
            : Ruler;
  return (
    <View style={styles.field}>
      <SelectTrigger
        label={label}
        value={unit ? `${unit.name} (${unit.symbol})` : ''}
        icon={unitIcon}
        disabled={disabled}
        expanded={expanded}
        onPress={() => {
          onTransition();
          setExpanded(!expanded);
        }}
      />
      {expanded ? (
        <View style={[styles.dropdown, { borderColor: colors.border }]}>
          <ScrollView
            style={styles.dropdownList}
            keyboardShouldPersistTaps="handled"
            nestedScrollEnabled
          >
            <Choices
              label={label}
              value={value}
              options={[
                ...(allowNone ? [{ value: '', label: 'None' }] : []),
                ...units
                  .filter((item) => item.code !== exclude)
                  .map((item) => ({
                    value: item.code,
                    label: `${item.name} (${item.symbol})`,
                  })),
              ]}
              disabled={disabled}
              grid
              onChange={(next) => {
                onTransition();
                onChange(next);
                setExpanded(false);
              }}
            />
          </ScrollView>
        </View>
      ) : null}
    </View>
  );
}

export default function AddProductScreen() {
  const router = useRouter();
  const animateTransition = useLayoutTransition();
  const { colors } = useTheme();
  const typography = getTypography();
  const scroll = useRef<ComponentRef<typeof ScrollView>>(null);
  const savingNow = useRef(false);
  const nextPieceKey = useRef(0);
  const [draft, setDraft] = useState(() => ({
    ...createProductDraft(),
    primaryUnit: '',
  }));
  const [priceSource, setPriceSource] = useState<PriceSource>('sellingPrice');
  const [markupInput, setMarkupInput] = useState('');
  const [trackingOverride, setTrackingOverride] = useState<TrackingMode | null>(
    null,
  );
  const [pieces, setPieces] = useState<{ key: number; quantity: string }[]>([]);
  const [categories, setCategories] =
    useState<readonly string[]>(defaultCategories);
  const [categoryNotice, setCategoryNotice] = useState('');
  const [errors, setErrors] = useState<ProductErrors>({});
  const [message, setMessage] = useState('');
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const primary = findUnit(draft.primaryUnit);
  const primaryName = primary?.name.toLowerCase() ?? 'primary unit';
  const countablePrimary = primary?.kind === 'countable';
  const secondary = countablePrimary
    ? findUnit(draft.secondaryUnit)
    : undefined;
  const cutUnit = secondary ?? primary;
  const suggestedTracking = suggestTracking(
    draft.primaryUnit,
    secondary?.code ?? '',
  );
  const trackingMode = trackingOverride ?? suggestedTracking;
  const pricing = calculatePricing(
    draft.purchasePrice,
    priceSource,
    priceSource === 'markup' ? markupInput : draft.sellingPrice,
  );
  const secondarySellingPrice = resolveSecondaryPrice(
    draft.secondarySellingPrice,
    pricing.sellingPrice,
    draft.secondaryQuantity,
    secondary?.kind === 'countable',
  );

  useEffect(() => {
    let active = true;
    void listLocalCategories()
      .then((savedCategories) => {
        if (!active) return;
        const combined = new Map<string, string>(
          defaultCategories.map((name) => [name.toLowerCase(), name]),
        );
        savedCategories.forEach((name) =>
          combined.set(name.toLowerCase(), name),
        );
        setCategories([...combined.values()]);
      })
      .catch(() => {
        if (active)
          setCategoryNotice(
            'Saved categories could not load. You can still type a category.',
          );
      });
    return () => {
      active = false;
    };
  }, []);

  function change(
    field: Exclude<keyof ProductDraft, 'cutPieces' | 'trackingMode'>,
    value: string,
  ) {
    setDraft((current) => {
      const next = { ...current, [field]: value };
      if (
        (field === 'primaryUnit' &&
          (findUnit(value)?.kind !== 'countable' ||
            next.secondaryUnit === value)) ||
        (field === 'secondaryUnit' && !value)
      ) {
        next.secondaryUnit = '';
        next.secondaryQuantity = '';
        next.secondarySellingPrice = '';
      }
      return next;
    });
    setErrors((current) => ({
      ...current,
      [field]: undefined,
      ...(field === 'primaryUnit' || field === 'secondaryUnit'
        ? {
            secondaryUnit: undefined,
            secondaryQuantity: undefined,
            secondarySellingPrice: undefined,
            openingStock: undefined,
          }
        : {}),
      ...(field === 'purchasePrice' || field === 'sellingPrice'
        ? { sellingPrice: undefined, secondarySellingPrice: undefined }
        : {}),
      ...(field === 'secondaryQuantity'
        ? { secondarySellingPrice: undefined }
        : {}),
    }));
  }

  function showErrors(error: ProductValidationError) {
    animateTransition();
    setErrors(error.fields);
    setMessage('Check the highlighted fields before saving.');
    scroll.current?.scrollTo({ y: 0, animated: false });
    AccessibilityInfo.announceForAccessibility(
      `Check the product details. ${error.message}`,
    );
  }

  function returnToInventory() {
    if (router.canGoBack()) router.back();
    else router.replace('/inventory');
  }

  async function save() {
    if (savingNow.current || saved) return;
    if (pricing.markupError) {
      animateTransition();
      setMessage(pricing.markupError);
      scroll.current?.scrollTo({ y: 0, animated: false });
      return;
    }
    const input: ProductDraft = {
      ...draft,
      secondaryUnit: countablePrimary ? draft.secondaryUnit : '',
      sellingPrice: pricing.sellingPrice,
      secondarySellingPrice: secondary ? secondarySellingPrice : '',
      trackingMode,
      cutPieces: pieces.map((piece) => piece.quantity),
    };
    try {
      prepareProduct(input);
    } catch (error) {
      if (error instanceof ProductValidationError) showErrors(error);
      else setMessage('Could not check the product details. Please try again.');
      return;
    }
    savingNow.current = true;
    animateTransition();
    setSaving(true);
    setErrors({});
    setMessage('');
    Keyboard.dismiss();
    try {
      await saveLocalProduct(input);
      animateTransition();
      setSaved(true);
      scroll.current?.scrollTo({ y: 0, animated: false });
      AccessibilityInfo.announceForAccessibility(
        'Product saved on this device.',
      );
    } catch (error) {
      if (error instanceof ProductValidationError) showErrors(error);
      else {
        animateTransition();
        setMessage(
          'Could not save on this device. Your entries are kept; please try again.',
        );
        scroll.current?.scrollTo({ y: 0, animated: false });
      }
    } finally {
      savingNow.current = false;
      setSaving(false);
    }
  }

  function heading(label: string, Icon?: LucideIcon) {
    return (
      <View style={styles.sectionHeading}>
        {Icon ? (
          <Icon
            size={iconSizes.inline}
            strokeWidth={controls.iconStroke}
            color={colors.textSecondary}
            accessible={false}
          />
        ) : null}
        <Text
          accessibilityRole="header"
          style={[
            typography.body,
            styles.sectionTitle,
            { color: colors.textPrimary },
          ]}
        >
          {label}
        </Text>
      </View>
    );
  }

  const numeric = {
    keyboardType: 'decimal-pad',
    editable: !saving,
    maxLength: 24,
  } as const;
  return (
    <SafeAreaView
      style={[styles.screen, { backgroundColor: colors.background }]}
    >
      <KeyboardAvoidingView
        style={styles.screen}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <ScrollView
          ref={scroll}
          contentContainerStyle={styles.content}
          keyboardShouldPersistTaps="handled"
          keyboardDismissMode="on-drag"
        >
          {saved ? (
            <>
              <ScreenHeader
                title="Product saved"
                description={draft.name.trim()}
              />
              <Button
                label="Back to inventory"
                icon={Boxes}
                onPress={returnToInventory}
              />
            </>
          ) : (
            <>
              {message ? (
                <Text
                  accessibilityRole="alert"
                  accessibilityLiveRegion="assertive"
                  style={[typography.body, { color: colors.accent }]}
                >
                  {message}
                </Text>
              ) : null}
              <View>
                {heading('Product details')}
                <Field
                  label="Product name *"
                  value={draft.name}
                  onChangeText={(value) => change('name', value)}
                  error={errors.name}
                  editable={!saving}
                  maxLength={160}
                  autoCapitalize="words"
                />
              </View>
              <CategoryChoice
                value={draft.category}
                categories={categories}
                onChange={(value) => change('category', value)}
                error={errors.category}
                notice={categoryNotice}
                disabled={saving}
                onTransition={animateTransition}
              />
              <Field
                compact
                label="Brand (optional)"
                value={draft.brand}
                onChangeText={(value) => change('brand', value)}
                error={errors.brand}
                editable={!saving}
                maxLength={120}
              />
              <Field
                label="Description (optional)"
                value={draft.description}
                onChangeText={(value) => change('description', value)}
                error={errors.description}
                editable={!saving}
                maxLength={2000}
                multiline
              />
              {productFeatureFlags.skuInput ? (
                <Field
                  label="SKU (optional)"
                  value={draft.sku}
                  onChangeText={(value) => change('sku', value)}
                  error={errors.sku}
                  editable={!saving}
                  maxLength={64}
                  autoCapitalize="characters"
                  autoCorrect={false}
                />
              ) : null}
              {productFeatureFlags.barcodeInput ? (
                <Field
                  label="Barcode (optional)"
                  value={draft.barcode}
                  onChangeText={(value) => change('barcode', value)}
                  error={errors.barcode}
                  editable={!saving}
                  maxLength={128}
                  autoCapitalize="none"
                  autoCorrect={false}
                />
              ) : null}
              <Divider />
              {heading('Units', Ruler)}
              <View style={styles.section}>
                <View style={styles.field}>
                  <UnitChoice
                    label="Primary unit *"
                    value={draft.primaryUnit}
                    onChange={(value) => change('primaryUnit', value)}
                    disabled={saving}
                    onTransition={animateTransition}
                  />
                  {errors.primaryUnit ? (
                    <Text
                      style={[
                        typography.supportingText,
                        { color: colors.accent },
                      ]}
                    >
                      {errors.primaryUnit}
                    </Text>
                  ) : null}
                </View>
                {countablePrimary ? (
                  <View style={styles.field}>
                    <UnitChoice
                      label="Secondary unit"
                      value={draft.secondaryUnit}
                      exclude={draft.primaryUnit}
                      allowNone
                      onChange={(value) => change('secondaryUnit', value)}
                      disabled={saving}
                      onTransition={animateTransition}
                    />
                    {errors.secondaryUnit ? (
                      <Text
                        style={[
                          typography.supportingText,
                          { color: colors.accent },
                        ]}
                      >
                        {errors.secondaryUnit}
                      </Text>
                    ) : null}
                  </View>
                ) : null}
              </View>
              <FieldRow>
                {secondary ? (
                  <Field
                    compact
                    label={`Quantity per ${primaryName} (${secondary.symbol}) *`}
                    value={draft.secondaryQuantity}
                    onChangeText={(value) => change('secondaryQuantity', value)}
                    error={errors.secondaryQuantity}
                    {...numeric}
                  />
                ) : null}
                <Field
                  compact
                  label={`${secondary ? 'Stock' : 'Quantity'}${primary ? ` (${primary.symbol})` : ''}`}
                  value={draft.openingStock}
                  onChangeText={(value) => change('openingStock', value)}
                  error={errors.openingStock}
                  hint={secondary ? 'Complete items only.' : undefined}
                  {...numeric}
                  keyboardType={countablePrimary ? 'number-pad' : 'decimal-pad'}
                />
              </FieldRow>
              <Choices
                label="Stock tracking method"
                value={trackingMode}
                options={[
                  {
                    value: 'combined',
                    label: 'Combined',
                  },
                  {
                    value: 'separate',
                    label: 'Separate',
                  },
                ]}
                onChange={(value) => {
                  animateTransition();
                  setTrackingOverride(
                    value === 'separate' ? 'separate' : 'combined',
                  );
                }}
                disabled={saving}
              />
              {errors.cutPieces ? (
                <Text
                  accessibilityLiveRegion="polite"
                  style={[typography.supportingText, { color: colors.accent }]}
                >
                  {errors.cutPieces}
                </Text>
              ) : null}
              {pieces.map((piece, index) => (
                <View key={piece.key} style={styles.field}>
                  <Field
                    compact
                    label={`${cutUnit?.dimension === 'length' ? 'Length' : 'Quantity'} of cut piece ${index + 1} (${cutUnit?.symbol})`}
                    value={piece.quantity}
                    onChangeText={(quantity) =>
                      setPieces((current) =>
                        current.map((item) =>
                          item.key === piece.key ? { ...item, quantity } : item,
                        ),
                      )
                    }
                    error={errors[`cutPiece.${index}`]}
                    hint="Additional to the quantity above."
                    {...numeric}
                  />
                  <Button
                    label={`Remove cut piece ${index + 1}`}
                    icon={Trash2}
                    variant="secondary"
                    disabled={saving}
                    onPress={() => {
                      animateTransition();
                      setPieces((current) =>
                        current.filter((item) => item.key !== piece.key),
                      );
                      setErrors({});
                    }}
                  />
                </View>
              ))}
              {trackingMode === 'separate' && cutUnit?.kind === 'measurable' ? (
                <Button
                  label="Add opening cut piece"
                  icon={Plus}
                  variant="secondary"
                  disabled={saving}
                  onPress={() => {
                    animateTransition();
                    const key = nextPieceKey.current++;
                    setPieces((current) => [...current, { key, quantity: '' }]);
                  }}
                />
              ) : null}
              <Divider />
              {heading(
                primary ? `Pricing · per ${primaryName}` : 'Pricing',
                IndianRupee,
              )}
              <View style={styles.section}>
                <Field
                  compact
                  label="Purchase price (₹) *"
                  value={draft.purchasePrice}
                  onChangeText={(value) => change('purchasePrice', value)}
                  error={errors.purchasePrice}
                  {...numeric}
                />
                <Field
                  compact
                  label="Markup (%)"
                  value={pricing.markup}
                  onChangeText={(value) => {
                    setPriceSource('markup');
                    setMarkupInput(value);
                    setErrors((current) => ({
                      ...current,
                      sellingPrice: undefined,
                      secondarySellingPrice: undefined,
                    }));
                  }}
                  leading={
                    <Percent
                      size={iconSizes.inline}
                      strokeWidth={controls.iconStroke}
                      color={colors.textSecondary}
                      accessible={false}
                    />
                  }
                  error={pricing.markupError}
                  hint={
                    priceSource === 'sellingPrice' && pricing.zeroPurchase
                      ? 'Not available at zero purchase price.'
                      : undefined
                  }
                  {...numeric}
                  keyboardType="numbers-and-punctuation"
                />
              </View>
              <View style={styles.section}>
                <Field
                  compact
                  label="Selling price (₹) *"
                  value={pricing.sellingPrice}
                  onChangeText={(value) => {
                    setPriceSource('sellingPrice');
                    change('sellingPrice', value);
                  }}
                  error={errors.sellingPrice}
                  {...numeric}
                />
                <View style={styles.field}>
                  <Text
                    style={[
                      typography.supportingText,
                      { color: colors.textPrimary },
                    ]}
                  >
                    Profit (₹)
                  </Text>
                  <View
                    style={[
                      styles.calculatedValue,
                      {
                        borderColor: colors.border,
                        backgroundColor: colors.surface,
                      },
                    ]}
                  >
                    <Text
                      accessibilityLiveRegion="polite"
                      style={[
                        typography.input,
                        styles.calculatedText,
                        { color: colors.textPrimary },
                      ]}
                    >
                      {pricing.profit ?? '—'}
                    </Text>
                  </View>
                </View>
              </View>
              {secondary ? (
                <Field
                  compact
                  label={`Selling price per ${secondary.name.toLowerCase()} (₹) *`}
                  value={secondarySellingPrice}
                  onChangeText={(value) =>
                    change('secondarySellingPrice', value)
                  }
                  error={errors.secondarySellingPrice}
                  hint={
                    draft.secondarySellingPrice.trim()
                      ? 'Manual price. Clear to reset.'
                      : undefined
                  }
                  selectTextOnFocus
                  {...numeric}
                />
              ) : null}
              <View style={styles.actions}>
                <Button
                  label="Save product"
                  icon={Save}
                  loading={saving}
                  onPress={() => {
                    void save();
                  }}
                />
                <Button
                  label="Cancel"
                  icon={X}
                  variant="secondary"
                  disabled={saving}
                  onPress={returnToInventory}
                />
              </View>
            </>
          )}
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  content: {
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.sm,
    paddingBottom: spacing.lg,
    gap: spacing.sm,
  },
  section: { gap: spacing.sm },
  fieldRow: {
    flexDirection: 'row',
    gap: spacing.md,
  },
  stackedRow: { flexDirection: 'column', gap: spacing.sm },
  rowField: { minWidth: 0 },
  halfField: { flex: 1 },
  actions: { gap: spacing.sm },
  select: {
    minHeight: controls.minTouchTarget,
    borderWidth: 1,
    borderRadius: radius.input,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.md,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  selectValue: { flex: 1, minWidth: 0, fontSize: 15, lineHeight: 22 },
  sectionHeading: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  sectionTitle: { fontWeight: '600', flexShrink: 1 },
  calculatedValue: {
    minHeight: controls.minTouchTarget,
    borderWidth: 1,
    borderRadius: radius.input,
    padding: spacing.md,
    justifyContent: 'center',
  },
  calculatedText: { fontSize: 15, lineHeight: 22 },
  field: { gap: spacing.xs / 2 },
  choices: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    columnGap: spacing.xs,
    rowGap: spacing.xs,
  },
  dropdownChoices: { flexDirection: 'column', flexWrap: 'nowrap' },
  gridChoices: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    columnGap: 0,
    rowGap: 0,
  },
  gridCell: { width: '50%', padding: spacing.xs / 2 },
  gridChoice: { flex: 1 },
  inlineChoices: { flexWrap: 'nowrap', columnGap: spacing.sm },
  inlineChoice: { flex: 1 },
  inlineChoiceLabel: { textAlign: 'center', alignSelf: 'stretch' },
  dropdownList: { maxHeight: 240 },
  dropdown: {
    gap: spacing.xs,
    padding: spacing.xs,
    borderWidth: 1,
    borderRadius: radius.input,
  },
  choice: {
    maxWidth: '100%',
    minHeight: controls.minTouchTarget,
    minWidth: controls.minTouchTarget,
    borderWidth: 1,
    borderRadius: radius.button,
    justifyContent: 'center',
    padding: spacing.md,
  },
});
