import Search from 'lucide-react-native/icons/search';
import X from 'lucide-react-native/icons/x';
import { useRef, type ComponentRef } from 'react';
import { Keyboard, TextInput } from 'react-native';

import { IconButton } from '@/components/ui/icon-button';
import { Input } from '@/components/ui/input';
import { controls, iconSizes } from '@/theme/layout';
import { useLayoutTransition } from '@/theme/motion';
import { useTheme } from '@/theme/use-theme';

type SearchBarProps = {
  value: string;
  onChangeText: (value: string) => void;
  includeBarcode?: boolean;
  editable?: boolean;
};

export function SearchBar({
  value,
  onChangeText,
  includeBarcode = false,
  editable = true,
}: SearchBarProps) {
  const animateLayout = useLayoutTransition();
  const { colors } = useTheme();
  const input = useRef<ComponentRef<typeof TextInput>>(null);

  return (
    <Input
      ref={input}
      accessibilityLabel={
        includeBarcode
          ? 'Search products by name, SKU or barcode'
          : 'Search products by name or SKU'
      }
      accessibilityRole="search"
      placeholder={
        includeBarcode ? 'Search name, SKU or barcode' : 'Search name or SKU'
      }
      value={value}
      onChangeText={onChangeText}
      editable={editable}
      autoCapitalize="none"
      autoCorrect={false}
      spellCheck={false}
      returnKeyType="search"
      onSubmitEditing={Keyboard.dismiss}
      leading={
        <Search
          size={iconSizes.inline}
          strokeWidth={controls.iconStroke}
          color={colors.textSecondary}
          accessible={false}
        />
      }
      trailing={
        value.length > 0 ? (
          <IconButton
            icon={X}
            label="Clear search"
            disabled={!editable}
            onPress={() => {
              animateLayout();
              onChangeText('');
              input.current?.focus();
            }}
          />
        ) : undefined
      }
    />
  );
}
