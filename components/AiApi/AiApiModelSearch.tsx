import { useMemo, useState } from 'react';
import { Pressable, TextInput, View } from 'react-native';
import { Search, X } from 'lucide-react-native';

import { Text } from '@/components/ui/text';
import { cn } from '@/lib/utils';

import {
  AI_API_CAPABILITY_LABELS,
  type AiApiFilters,
  countAiApiLabs,
  EMPTY_AI_API_FILTERS,
  filterAiApiModels,
} from './aiApiFilters';

import type { AiApiModel } from '@/lib/types/ai-api';

const LAB_PREVIEW_LIMIT = 8;

function FilterChip({
  label,
  selected,
  count,
  onPress,
}: {
  label: string;
  selected: boolean;
  count?: number;
  onPress: () => void;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={
        count == null ? label : `${label}, ${count} ${count === 1 ? 'model' : 'models'}`
      }
      accessibilityState={{ selected }}
      onPress={onPress}
      className={cn(
        'min-h-9 flex-row items-center gap-1.5 rounded-xl border border-white/10 bg-card px-3 web:hover:bg-white/[0.07]',
        selected && 'border-brand/40 bg-brand/[0.10]',
      )}
    >
      <Text className={cn('text-[13px] font-medium text-white/80', selected && 'text-brand')}>
        {label}
      </Text>
      {count != null ? (
        <Text
          className={cn(
            'rounded-md bg-white/[0.07] px-1.5 py-0.5 text-[11px] font-semibold text-white/65',
            selected && 'bg-brand/[0.12] text-brand',
          )}
        >
          {count}
        </Text>
      ) : null}
    </Pressable>
  );
}

export default function AiApiModelSearch({
  models,
  labScope,
  filters,
  onFiltersChange,
  value,
  onChange,
  empty,
}: {
  models: AiApiModel[];
  labScope: AiApiModel[];
  filters: AiApiFilters;
  onFiltersChange: (filters: AiApiFilters) => void;
  value: string;
  onChange: (value: string) => void;
  empty: boolean;
}) {
  const [showAllLabs, setShowAllLabs] = useState(false);
  const offeredCapabilities = useMemo(
    () => new Set(models.flatMap(model => model.capabilities ?? [])),
    [models],
  );
  const labModels = filterAiApiModels(labScope, { ...filters, maker: '' });
  const labs = countAiApiLabs(labModels);
  const selectedLab = filters.maker
    ? (labs.find(option => option.lab === filters.maker) ?? { lab: filters.maker, count: 0 })
    : null;
  if (selectedLab?.count === 0) labs.push(selectedLab);
  let shownLabs = showAllLabs ? labs : labs.slice(0, LAB_PREVIEW_LIMIT);
  if (selectedLab && !shownLabs.includes(selectedLab)) {
    shownLabs = [...shownLabs.slice(0, LAB_PREVIEW_LIMIT - 1), selectedLab];
  }
  const hasMedia = models.some(model => model.serviceKind && model.serviceKind !== 'video');
  const capabilities = AI_API_CAPABILITY_LABELS.filter(
    ([key]) =>
      offeredCapabilities.has(key) ||
      filters.capabilities.includes(key) ||
      (hasMedia && (key === 'image' || key === 'audio' || key === 'decision')),
  );
  const hasFilters = Boolean(filters.maker || filters.capabilities.length);

  return (
    <View className="gap-3">
      <View className="flex-row items-center gap-3 rounded-2xl border border-white/10 bg-card px-4">
        <Search size={18} color="#aaa" />
        <TextInput
          accessibilityLabel="Search models"
          placeholder="Search by model, ID or lab"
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
      {capabilities.length ? (
        <View className="gap-2">
          <Text className="text-[13px] font-medium text-white/65">Capabilities</Text>
          <View className="flex-row flex-wrap items-center gap-2">
            {capabilities.map(([key, label]) => {
              const selected = filters.capabilities.includes(key);
              return (
                <FilterChip
                  key={key}
                  label={label}
                  selected={selected}
                  onPress={() =>
                    onFiltersChange({
                      ...filters,
                      capabilities: selected
                        ? filters.capabilities.filter(capability => capability !== key)
                        : [...filters.capabilities, key],
                    })
                  }
                />
              );
            })}
          </View>
        </View>
      ) : null}
      {shownLabs.length ? (
        <View className="gap-2">
          <Text className="text-[13px] font-medium text-white/65">Labs</Text>
          <View className="flex-row flex-wrap items-center gap-2">
            <FilterChip
              label="All labs"
              count={labModels.length}
              selected={!filters.maker}
              onPress={() => onFiltersChange({ ...filters, maker: '' })}
            />
            {shownLabs.map(({ lab, count }) => (
              <FilterChip
                key={lab}
                label={lab}
                count={count}
                selected={filters.maker === lab}
                onPress={() =>
                  onFiltersChange({ ...filters, maker: filters.maker === lab ? '' : lab })
                }
              />
            ))}
            {labs.length > LAB_PREVIEW_LIMIT ? (
              <Pressable
                accessibilityRole="button"
                accessibilityState={{ expanded: showAllLabs }}
                onPress={() => setShowAllLabs(!showAllLabs)}
                className="min-h-9 justify-center px-2"
              >
                <Text className="text-[13px] font-medium text-white/75">
                  {showAllLabs ? 'Fewer labs' : 'More labs'}
                </Text>
              </Pressable>
            ) : null}
          </View>
        </View>
      ) : null}
      {hasFilters ? (
        <Pressable
          accessibilityRole="button"
          onPress={() => onFiltersChange(EMPTY_AI_API_FILTERS)}
          className="min-h-9 justify-center self-start px-1"
        >
          <Text className="text-[13px] font-medium text-white/75">Clear filters</Text>
        </Pressable>
      ) : null}
      {empty ? (
        <Text accessibilityLiveRegion="polite" className="py-4 text-center text-white/70">
          {filters.capabilities.includes('decision') && !offeredCapabilities.has('decision')
            ? 'No decision models are currently available.'
            : 'No matching models. Try changing your search or filters.'}
        </Text>
      ) : null}
    </View>
  );
}
