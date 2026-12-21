import { useMemo } from 'react';
import { Pressable, ScrollView, TextInput, View } from 'react-native';
import { ChevronDown, Search, X } from 'lucide-react-native';

import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { Text } from '@/components/ui/text';
import { cn } from '@/lib/utils';

import { aiApiFilterOptions, type AiApiFilters, EMPTY_AI_API_FILTERS } from './aiApiFilters';

import type { AiApiModel } from '@/lib/types/ai-api';

const FACETS = [
  { key: 'maker', label: 'Model maker', all: 'All makers' },
  { key: 'seller', label: 'Seller', all: 'All sellers' },
] as const;

export default function AiApiModelSearch({
  models,
  filters,
  onFiltersChange,
  value,
  onChange,
  empty,
}: {
  models: AiApiModel[];
  filters: AiApiFilters;
  onFiltersChange: (filters: AiApiFilters) => void;
  value: string;
  onChange: (value: string) => void;
  empty: boolean;
}) {
  const options = useMemo(() => aiApiFilterOptions(models), [models]);
  const hasFilters = Boolean(filters.maker || filters.seller);

  return (
    <View className="gap-3">
      <View className="flex-row items-center gap-3 rounded-2xl border border-white/10 bg-card px-4">
        <Search size={18} color="#aaa" />
        <TextInput
          accessibilityLabel="Search models"
          placeholder="Search by model, ID, maker or seller"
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
      {options.maker.length > 1 || options.seller.length > 1 || hasFilters ? (
        <View className="flex-row flex-wrap items-center gap-2">
          {FACETS.map(({ key, label, all }) => {
            const selected = filters[key];
            if (options[key].length < 2 && !selected) return null;

            return (
              <DropdownMenu key={key}>
                <DropdownMenuTrigger
                  accessibilityRole="button"
                  accessibilityLabel={`${label}, ${selected || all}`}
                  className={cn(
                    'min-h-10 max-w-[240px] flex-row items-center gap-2 rounded-xl border border-white/10 bg-card px-3 web:hover:bg-white/[0.07]',
                    selected && 'border-brand/35 bg-brand/[0.08]',
                  )}
                >
                  <Text
                    numberOfLines={1}
                    className={cn(
                      'shrink text-[14px] font-medium text-white/85',
                      selected && 'text-brand',
                    )}
                  >
                    {selected || all}
                  </Text>
                  <ChevronDown size={15} color={selected ? '#94F27F' : '#aaa'} />
                </DropdownMenuTrigger>
                <DropdownMenuContent
                  align="start"
                  sideOffset={6}
                  className="w-60 rounded-xl border-white/10 bg-card"
                >
                  <ScrollView style={{ maxHeight: 280 }} keyboardShouldPersistTaps="handled">
                    <DropdownMenuRadioGroup
                      value={selected}
                      onValueChange={next => onFiltersChange({ ...filters, [key]: next })}
                    >
                      {['', ...options[key]].map(option => (
                        <DropdownMenuRadioItem
                          key={option || all}
                          value={option}
                          className="min-h-10 rounded-lg"
                        >
                          <Text className="shrink text-[14px] text-white">{option || all}</Text>
                        </DropdownMenuRadioItem>
                      ))}
                    </DropdownMenuRadioGroup>
                  </ScrollView>
                </DropdownMenuContent>
              </DropdownMenu>
            );
          })}
          {hasFilters ? (
            <Pressable
              accessibilityRole="button"
              onPress={() => onFiltersChange(EMPTY_AI_API_FILTERS)}
              className="min-h-10 justify-center px-2"
            >
              <Text className="text-[14px] font-medium text-white/65">Clear filters</Text>
            </Pressable>
          ) : null}
        </View>
      ) : null}
      {empty ? (
        <Text accessibilityLiveRegion="polite" className="py-4 text-center text-white/70">
          No matching models. Try changing your search or filters.
        </Text>
      ) : null}
    </View>
  );
}
