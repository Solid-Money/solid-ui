import { Pressable, TextInput, View } from 'react-native';
import { Search, X } from 'lucide-react-native';

import { Text } from '@/components/ui/text';

export default function AiApiModelSearch({
  value,
  onChange,
  empty,
}: {
  value: string;
  onChange: (value: string) => void;
  empty: boolean;
}) {
  return (
    <View className="gap-3">
      <View className="flex-row items-center gap-3 rounded-2xl border border-white/10 bg-card px-4">
        <Search size={18} color="#aaa" />
        <TextInput
          accessibilityLabel="Search models"
          placeholder="Search by model, ID or provider"
          placeholderTextColor="#aaa"
          autoCapitalize="none"
          autoCorrect={false}
          returnKeyType="search"
          className="h-12 min-w-0 flex-1 text-[15px] text-white"
          value={value}
          onChangeText={onChange}
        />
        {value.length > 0 ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Clear search"
            hitSlop={10}
            onPress={() => onChange('')}
            className="p-1"
          >
            <X size={18} color="#ddd" />
          </Pressable>
        ) : null}
      </View>
      {empty ? (
        <Text accessibilityLiveRegion="polite" className="py-4 text-center text-white/70">
          No matching models. Try another name or ID.
        </Text>
      ) : null}
    </View>
  );
}
