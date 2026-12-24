import { type ComponentProps, type ReactNode, useMemo, useState } from 'react';
import { Pressable, View } from 'react-native';

import { ExternalLink } from '@/components/ExternalLink';
import { Text } from '@/components/ui/text';
import { cn } from '@/lib/utils';

import { EMPTY_AI_API_FILTERS, filterAiApiModels } from './aiApiFilters';
import {
  aiApiModelIsFree,
  formatAiApiDiscount,
  formatAiApiRate,
  formatAiApiTokenPrice,
} from './aiApiFormat';
import AiApiIntroDisclosure from './AiApiIntroDisclosure';
import { getAntseedModelUrl } from './aiApiLinks';
import AiApiModelDetails, { PriceChevron } from './AiApiModelDetails';
import {
  AI_API_EMPTY_MODEL_LIST,
  type AiApiCompanyGroup,
  aiApiCompanyGroups,
  aiApiModelSaving,
  type AiApiModelTab,
  formatAiApiModelCount,
  formatAiApiSavingsBasis,
  formatAiApiSellers,
} from './aiApiModelList';
import AiApiModelLogo from './AiApiModelLogo';
import AiApiModelSearch from './AiApiModelSearch';
import { chargedPair, priceReference, savingsPercent, searchModels } from './aiApiPage';
import { AiApiCopyPill, AiApiIntroChevron } from './AiApiPrimitives';
import { videoComparison } from './aiApiVideoComparison';
import { useAntseedPopularModels } from './useAntseedPopularModels';

import type { AiApiModel, AiApiModelList, AiApiSavingsBasis } from '@/lib/types/ai-api';

/**
 * The intro's Models card (Figma "AI agents — model list v3", 32664:18904):
 * a Paid and a Free tab, a card per company with its best saving, and under
 * each the models with their prices and ID. Logos, colours, initials, which
 * companies come first and the request savings are priced on are set in the
 * admin dashboard (`modelList`).
 */

/** `$0` on a free model's rows, as Figma writes it; `$1.14` and the like otherwise. */
const priceText = (usdPerMTok: number | null | undefined) =>
  usdPerMTok == null ? '—' : usdPerMTok === 0 ? '$0' : formatAiApiTokenPrice(usdPerMTok);

const Pill = ({ label }: { label: string }) => (
  <View className="shrink-0 rounded-full bg-brand/[0.14] px-[9px] py-1">
    <Text className="text-[13px] font-semibold leading-4 text-brand">{label}</Text>
  </View>
);

/** One row of a price table: the label, then right-aligned cells of fixed width. */
const GridRow = ({ label, children }: { label: string; children: ReactNode }) => (
  <View className="flex-row items-center border-t border-white/[0.06] py-[9px]">
    <Text className="flex-1 text-[13px] leading-[18px] text-white/70">{label}</Text>
    {children}
  </View>
);

const ModelIdRow = ({ model }: { model: AiApiModel }) => (
  <View className="flex-row items-center gap-3 rounded-xl bg-white/5 py-2 pl-3 pr-2">
    <Text className="flex-1 !font-mono text-[13px] leading-[18px] text-white" selectable>
      {model.id}
    </Text>
    <AiApiCopyPill text={model.id} accessibilityLabel={`Copy ${model.name} model ID`} compact />
  </View>
);

const PaidModelDetails = ({
  model,
  cashbackRate,
  basis,
}: {
  model: AiApiModel;
  cashbackRate: number;
  basis: AiApiSavingsBasis;
}) => {
  const hasOfficial =
    model.officialInputUsdPerMTok != null && model.officialOutputUsdPerMTok != null;
  const hasCashback = cashbackRate > 0;
  const saving = aiApiModelSaving(model, cashbackRate, basis);
  const rows = [
    { label: 'Input', official: model.officialInputUsdPerMTok, solid: model.inputUsdPerMTok },
    { label: 'Output', official: model.officialOutputUsdPerMTok, solid: model.outputUsdPerMTok },
  ];

  return (
    <View className="gap-2 pb-3">
      <View className="rounded-[14px] bg-white/5 px-3 py-1">
        <View className="flex-row items-center py-2">
          <Text className="flex-1 text-[11px] leading-[14px] text-white/45">Per 1M tokens</Text>
          {hasOfficial ? (
            <Text className="w-[66px] text-right text-[11px] leading-[14px] text-white/45">
              Official
            </Text>
          ) : null}
          <Text className="w-[66px] text-right text-[11px] leading-[14px] text-white/45">
            Solid
          </Text>
          {hasCashback ? (
            <Text className="w-[84px] text-right text-[11px] leading-[14px] text-brand/80">
              With cashback
            </Text>
          ) : null}
        </View>
        {rows.map(row => (
          <GridRow key={row.label} label={row.label}>
            {hasOfficial ? (
              <Text className="w-[66px] text-right text-[13px] leading-[18px] text-white/40 line-through">
                {priceText(row.official)}
              </Text>
            ) : null}
            <Text className="w-[66px] text-right text-[13px] font-medium leading-[18px] text-white">
              {priceText(row.solid)}
            </Text>
            {hasCashback ? (
              <Text className="w-[84px] text-right text-[13px] font-semibold leading-[18px] text-brand">
                {priceText(row.solid * (1 - cashbackRate))}
              </Text>
            ) : null}
          </GridRow>
        ))}
      </View>
      {saving !== null ? (
        <View className="flex-row items-center justify-between gap-2 rounded-xl bg-brand/10 px-3 py-2.5">
          <Text className="shrink text-[13px] font-medium leading-[18px] text-brand">
            You save {saving}%{hasCashback ? ' with cashback' : ''}
          </Text>
          <Text className="text-[12px] leading-4 text-white/55">vs official</Text>
        </View>
      ) : null}
      <ModelIdRow model={model} />
    </View>
  );
};

const FreeModelDetails = ({ model }: { model: AiApiModel }) => {
  const sellers = formatAiApiSellers(model.sellers);
  const servedBy: ComponentProps<typeof ExternalLink>['href'] = getAntseedModelUrl(model);

  return (
    <View className="gap-2 pb-3">
      <View className="rounded-[14px] bg-white/5 px-3 pb-1">
        {(['Input', 'Output'] as const).map((label, index) => (
          <View
            key={label}
            className={cn(
              'flex-row items-center py-[9px]',
              index > 0 && 'border-t border-white/[0.06]',
            )}
          >
            <Text className="flex-1 text-[13px] leading-[18px] text-white/70">{label}</Text>
            <Text className="w-[90px] text-right text-[13px] font-semibold leading-[18px] text-brand">
              $0
            </Text>
          </View>
        ))}
        <GridRow label="Served by">
          <ExternalLink
            href={servedBy}
            rel="noopener noreferrer"
            className="-my-2 w-[160px] py-2 text-right text-[13px] leading-[18px] text-white/85 active:opacity-70"
          >
            {sellers}
          </ExternalLink>
        </GridRow>
      </View>
      <ModelIdRow model={model} />
    </View>
  );
};

const ModelRow = ({
  model,
  tab,
  cashbackRate,
  basis,
  last,
  expanded,
  onToggle,
}: {
  model: AiApiModel;
  tab: AiApiModelTab;
  cashbackRate: number;
  basis: AiApiSavingsBasis;
  last: boolean;
  expanded: boolean;
  onToggle: () => void;
}) => {
  const saving = tab === 'paid' ? aiApiModelSaving(model, cashbackRate, basis) : null;
  // Details mount on first open: a tab can hold dozens of models.
  const [opened, setOpened] = useState(expanded);
  if (expanded && !opened) setOpened(true);

  return (
    <View className={cn(!last && 'border-b border-white/[0.07]')}>
      <Pressable
        accessibilityRole="button"
        aria-expanded={expanded}
        onPress={onToggle}
        className="flex-row items-center gap-2.5 py-3 active:opacity-70"
      >
        <View className="flex-1 gap-0.5">
          <Text className="text-[14px] font-medium leading-[18px] text-white" numberOfLines={1}>
            {model.name}
          </Text>
          <Text className="!font-mono text-[11px] leading-[14px] text-white/40" numberOfLines={1}>
            {model.id}
          </Text>
        </View>
        {tab === 'free' ? (
          <Pill label="Free" />
        ) : saving !== null ? (
          <Pill label={formatAiApiDiscount(saving)} />
        ) : null}
        <AiApiIntroChevron expanded={expanded} size={20} />
      </Pressable>
      <AiApiIntroDisclosure expanded={expanded}>
        {opened ? (
          tab === 'free' ? (
            <FreeModelDetails model={model} />
          ) : (
            <PaidModelDetails model={model} cashbackRate={cashbackRate} basis={basis} />
          )
        ) : null}
      </AiApiIntroDisclosure>
    </View>
  );
};

const CompanyCard = ({
  group,
  tab,
  cashbackRate,
  basis,
  expanded,
  onToggle,
  expandedModel,
  onToggleModel,
}: {
  group: AiApiCompanyGroup;
  tab: AiApiModelTab;
  cashbackRate: number;
  basis: AiApiSavingsBasis;
  expanded: boolean;
  onToggle: () => void;
  expandedModel: string | null;
  onToggleModel: (id: string) => void;
}) => {
  const [opened, setOpened] = useState(expanded);
  if (expanded && !opened) setOpened(true);
  const pill =
    tab === 'free'
      ? 'Free'
      : group.bestSaving !== null
        ? `${group.models.length > 1 ? 'up to ' : ''}${formatAiApiDiscount(group.bestSaving)}`
        : null;

  return (
    <View className="overflow-hidden rounded-2xl bg-white/[0.04] px-3.5">
      <Pressable
        accessibilityRole="button"
        aria-expanded={expanded}
        accessibilityLabel={`${group.name}, ${formatAiApiModelCount(group.models.length, tab)}${
          pill ? `, ${pill}` : ''
        }`}
        onPress={onToggle}
        className="flex-row items-center gap-3 py-3.5 active:opacity-70"
      >
        <AiApiModelLogo
          model={{ name: group.name, provider: group.name, logoUrl: group.logoUrl }}
          initials={group.initials}
          color={group.color}
        />
        <View className="flex-1 gap-0.5">
          <Text className="text-[15px] font-semibold leading-5 text-white" numberOfLines={1}>
            {group.name}
          </Text>
          <Text className="text-[12px] leading-4 text-white/50">
            {formatAiApiModelCount(group.models.length, tab)}
          </Text>
        </View>
        {pill ? <Pill label={pill} /> : null}
        <AiApiIntroChevron expanded={expanded} size={20} />
      </Pressable>
      <AiApiIntroDisclosure expanded={expanded}>
        {opened ? (
          <View className="border-t border-white/[0.07]">
            {group.models.map((model, index) => (
              <ModelRow
                key={model.id}
                model={model}
                tab={tab}
                cashbackRate={cashbackRate}
                basis={basis}
                last={index === group.models.length - 1}
                expanded={expandedModel === model.id}
                onToggle={() => onToggleModel(model.id)}
              />
            ))}
          </View>
        ) : null}
      </AiApiIntroDisclosure>
    </View>
  );
};

const TAB_LABELS: Record<AiApiModelTab, string> = { paid: 'Paid models', free: 'Free models' };

/**
 * The tabs' text colours. Set as styles, not classes: on web a Text's colour
 * class isn't replaced when it changes, so the newly chosen tab kept its
 * white label on the green pill.
 */
const TAB_INK = {
  label: 'rgba(255, 255, 255, 0.6)',
  activeLabel: '#111111',
  count: 'rgba(255, 255, 255, 0.7)',
  activeCount: '#FFFFFF',
};

export const AiApiModelTabs = ({
  showFreeDot = true,
  tab,
  counts,
  onSelect,
}: {
  showFreeDot?: boolean;
  tab: AiApiModelTab;
  counts: Record<AiApiModelTab, number>;
  onSelect: (tab: AiApiModelTab) => void;
}) => (
  <View className="flex-row gap-1 rounded-full bg-white/[0.06] p-1" accessibilityRole="tablist">
    {(['paid', 'free'] as const).map(key => {
      const active = key === tab;
      return (
        <Pressable
          key={key}
          accessibilityRole="tab"
          disabled={counts[key] === 0}
          accessibilityState={{ selected: active, disabled: counts[key] === 0 }}
          accessibilityLabel={`${TAB_LABELS[key]}, ${counts[key]}`}
          onPress={() => onSelect(key)}
          className={cn(
            'h-10 flex-1 flex-row items-center justify-center gap-2 rounded-full px-3',
            active && 'bg-brand',
          )}
        >
          {showFreeDot && key === 'free' ? (
            <View className={cn('h-1.5 w-1.5 rounded-full', active ? 'bg-[#111]' : 'bg-brand')} />
          ) : null}
          <Text
            className="text-[14px] font-semibold leading-[18px]"
            style={{ color: active ? TAB_INK.activeLabel : TAB_INK.label }}
          >
            {TAB_LABELS[key]}
          </Text>
          <View
            className={cn(
              'h-5 min-w-[24px] items-center justify-center rounded-full px-[7px]',
              active ? 'bg-[#111]' : 'bg-white/10',
            )}
          >
            <Text
              className="text-[11px] font-semibold leading-[14px]"
              style={{ color: active ? TAB_INK.activeCount : TAB_INK.count }}
            >
              {counts[key]}
            </Text>
          </View>
        </Pressable>
      );
    })}
  </View>
);

const CompanyModels = ({
  models,
  freeRequestsPerDay,
  modelList,
  cashbackRate,
  isCapped,
}: {
  /** Most used first: companies the dashboard doesn't order follow this. */
  models: AiApiModel[];
  /** The layout from the admin dashboard; missing on an older backend. */
  freeRequestsPerDay?: number;
  modelList?: AiApiModelList;
  cashbackRate: number;
  isCapped: boolean;
}) => {
  const layout = modelList ?? AI_API_EMPTY_MODEL_LIST;
  const groups = useMemo(
    () => ({
      paid: aiApiCompanyGroups(models, layout, 'paid', cashbackRate),
      free: aiApiCompanyGroups(models, layout, 'free', cashbackRate),
    }),
    [models, layout, cashbackRate],
  );
  const counts = {
    paid: groups.paid.reduce((sum, group) => sum + group.models.length, 0),
    free: groups.free.reduce((sum, group) => sum + group.models.length, 0),
  };
  const [chosenTab, setChosenTab] = useState<AiApiModelTab>('paid');
  // A tab with nothing on it is never shown, even if it was the one chosen.
  const tab: AiApiModelTab =
    counts[chosenTab] > 0 ? chosenTab : chosenTab === 'paid' ? 'free' : 'paid';
  const [expandedCompany, setExpandedCompany] = useState<string | null>(null);
  const [expandedModel, setExpandedModel] = useState<string | null>(null);

  if (models.length === 0) return null;
  const rate = formatAiApiRate(cashbackRate);
  const hasCashback = cashbackRate > 0;
  const basis = layout.savingsBasis;

  const selectTab = (next: AiApiModelTab) => {
    setChosenTab(next);
    setExpandedCompany(null);
    setExpandedModel(null);
  };

  return (
    <View className="gap-1 rounded-twice bg-card px-4 pb-4 pt-[18px]">
      <View className="gap-0.5 pb-2.5">
        <Text className="text-[16px] font-semibold leading-[22px] text-white">Models</Text>
        <Text className="text-[13px] leading-[18px] text-white/50">
          {models.length} {models.length === 1 ? 'model' : 'models'} on one API key · per 1M tokens
        </Text>
      </View>
      {counts.paid > 0 && counts.free > 0 ? (
        <AiApiModelTabs tab={tab} counts={counts} onSelect={selectTab} />
      ) : null}
      <Text className="text-[12px] leading-4 text-white/45">
        {tab === 'free'
          ? freeRequestsPerDay
            ? `Up to ${freeRequestsPerDay} free requests per account each day.`
            : 'Free for input and output, on the same key as the paid models.'
          : hasCashback
            ? `Savings include your ${rate} cashback, against official prices.`
            : 'Savings against official prices.'}
      </Text>
      <View className="gap-2 pt-1.5">
        {groups[tab].map(group => (
          <CompanyCard
            key={`${tab}:${group.key}`}
            group={group}
            tab={tab}
            cashbackRate={cashbackRate}
            basis={basis}
            expanded={expandedCompany === group.key}
            onToggle={() => {
              setExpandedCompany(current => (current === group.key ? null : group.key));
              setExpandedModel(null);
            }}
            expandedModel={expandedModel}
            onToggleModel={id => setExpandedModel(current => (current === id ? null : id))}
          />
        ))}
      </View>
      <Text className="pt-2.5 text-[12px] leading-[17px] text-white/40">
        {tab === 'free'
          ? 'Free models cost $0 for input and output, on the same API key as the paid ones.'
          : `${
              hasCashback
                ? `Saving with cashback compares your price after ${rate} back with the official price`
                : 'Saving compares your price with the official price'
            }, per ${formatAiApiSavingsBasis(basis)}.${
              hasCashback && isCapped ? ` ${rate} back applies up to your tier’s monthly cap.` : ''
            }`}
      </Text>
    </View>
  );
};

function NetworkModels({
  models,
  freeRequestsPerDay,
  cashbackRate,
  isCapped,
}: ComponentProps<typeof CompanyModels>) {
  const [chosen, setChosen] = useState<AiApiModelTab>('paid');
  const [expanded, setExpanded] = useState<string | null>(null);
  const [all, setAll] = useState(false);
  const [query, setQuery] = useState('');
  const [filters, setFilters] = useState(EMPTY_AI_API_FILTERS);
  const rankedModels = useAntseedPopularModels(models);
  const searched = searchModels(rankedModels, query);
  const results = filterAiApiModels(searched, filters);
  const paid = results.filter(m => !aiApiModelIsFree(m)),
    free = results.filter(aiApiModelIsFree);
  const tab = free.length && (!paid.length || chosen === 'free') ? 'free' : 'paid';
  const list = tab === 'paid' ? paid : free;
  const rate = tab === 'paid' ? cashbackRate : 0;
  const shown = all ? list : list.slice(0, 9);
  return (
    <View className="gap-3">
      <View>
        <Text className="text-[26px] font-semibold text-white">Compare model prices</Text>
        <Text className="text-[13px] text-white/60">
          {models.some(model => model.unitPrices?.length)
            ? 'Token prices are per 1M tokens. Other prices show their billing unit.'
            : 'Input / output per 1M tokens'}
          {rate ? ' · ' + formatAiApiRate(rate) + ' cashback' : ''}
        </Text>
      </View>
      {query.length ||
      filters.maker ||
      filters.capabilities.length ||
      (paid.length && free.length) ? (
        <AiApiModelTabs
          showFreeDot={false}
          tab={tab}
          counts={{ paid: paid.length, free: free.length }}
          onSelect={t => {
            setChosen(t);
            setExpanded(null);
            setAll(false);
          }}
        />
      ) : null}
      <AiApiModelSearch
        models={models}
        labScope={searched.filter(model => aiApiModelIsFree(model) === (tab === 'free'))}
        filters={filters}
        onFiltersChange={next => {
          setFilters(next);
          setExpanded(null);
          setAll(false);
        }}
        value={query}
        empty={!paid.length && !free.length}
        onChange={text => {
          setQuery(text);
          setExpanded(null);
          setAll(false);
        }}
      />
      {list.length ? (
        <Text className="text-[12px] text-white/60">
          {tab === 'paid'
            ? list.some(model => videoComparison(model))
              ? 'Video savings compare seller quotes with fal before cashback.'
              : 'Input savings compare OpenRouter or Venice prices before cashback.'
            : freeRequestsPerDay
              ? 'Up to ' + freeRequestsPerDay + ' free requests per account each day.'
              : 'No charge for input or output.'}
        </Text>
      ) : null}
      {shown.map(model => {
        const open = expanded === model.id,
          saving = savingsPercent(model);
        const video = videoComparison(model);
        const source = priceReference(model)?.source;
        return (
          <View
            key={model.id}
            className={cn('rounded-[22px] px-[18px]', open ? 'bg-[#222222]' : 'bg-card')}
          >
            <Pressable
              accessibilityRole="button"
              aria-expanded={open}
              onPress={() => setExpanded(open ? null : model.id)}
              className="flex-row items-center gap-2 py-[18px]"
            >
              <AiApiModelLogo model={model} size={32} />
              <View className="flex-1">
                <Text className="text-[16px] font-semibold text-white">{model.name}</Text>
                {open ? (
                  <Text className="text-[13px] text-white/65">{model.provider || model.name}</Text>
                ) : tab === 'paid' ? (
                  <Text className="text-[13px] font-semibold text-brand">
                    {chargedPair(model, rate)}
                  </Text>
                ) : null}
              </View>
              {tab === 'free' ? (
                <Pill label="Free" />
              ) : (
                <View className="items-end gap-1">
                  {video?.savings ? (
                    <Pill label={video.savings + ' less'} />
                  ) : model.unitPrices?.length && rate > 0 ? (
                    <Pill label={formatAiApiRate(rate) + ' back'} />
                  ) : saving ? (
                    <Pill label={formatAiApiDiscount(saving)} />
                  ) : null}
                  {!open && video ? (
                    <Text className="text-right text-[12px] text-white/60">
                      fal · {video.price}
                    </Text>
                  ) : !open && source ? (
                    <Text className="text-[12px] text-white/60">{source}</Text>
                  ) : null}
                </View>
              )}
              <PriceChevron open={open} />
            </Pressable>
            {open ? <AiApiModelDetails model={model} rate={rate} /> : null}
          </View>
        );
      })}
      {list.length > 9 ? (
        <Pressable
          accessibilityRole="button"
          className="items-center py-2"
          onPress={() => setAll(!all)}
        >
          <Text className="font-medium text-white">
            {all ? 'Show fewer models' : 'Show all ' + list.length + ' models'}
          </Text>
        </Pressable>
      ) : null}
      {rate > 0 ? (
        <Text className="text-[12px] text-white/60">
          Your Wallet is charged first. Cashback arrives separately
          {isCapped ? ' up to your monthly cap' : ''}.
        </Text>
      ) : null}
    </View>
  );
}

// Keep the configured company list for older Accounts deployments.
export default function AiApiIntroModels(props: ComponentProps<typeof CompanyModels>) {
  return props.models.some(m => m.networkPricing || priceReference(m) != null) ? (
    <NetworkModels {...props} />
  ) : (
    <CompanyModels {...props} />
  );
}
