import { type ReactNode, useState } from 'react';
import { Pressable, ScrollView, View } from 'react-native';
import { useQueryClient } from '@tanstack/react-query';
import { Pencil, Plus, Trash2 } from 'lucide-react-native';

import { formatAiApiLongDate, formatAiApiUsd } from '@/components/AiApi/aiApiFormat';
import {
  AI_API_BRAND,
  AI_API_DANGER,
  AiApiChip,
  AiApiCopyField,
} from '@/components/AiApi/AiApiPrimitives';
import { maskAiApiKey } from '@/components/AiApi/aiApiSnippets';
import {
  INPUT_STYLE,
  PLACEHOLDER,
  Problem,
  Sheet,
  Submit,
  useAction,
} from '@/components/AiApi/AiKeySheets';
import SheetTextInput from '@/components/Card/NewCardDetails/SpendMode/SheetTextInput';
import ReplayMask from '@/components/Support/ReplayMask';
import { Text } from '@/components/ui/text';
import { TRACKING_EVENTS } from '@/constants/tracking-events';
import { logAiFirebaseEvent } from '@/lib/aiFirebase';
import { track } from '@/lib/analytics';
import {
  type AiKeyInput,
  type AiKeyRow,
  createAiKey,
  deleteAiKey,
  updateAiKey,
} from '@/lib/api/ai-key';
import { cn } from '@/lib/utils';

import {
  MONO,
  WorkspaceButton,
  WorkspaceCopyButton,
  WorkspaceHeading,
  WorkspaceIconButton,
  WorkspaceLine,
  WorkspaceNote,
  WorkspaceRows,
} from './AiWorkspaceParts';
import { aiKeysQuery, useAiKeys } from './useAiKeyLists';

import type { AiWorkspaceContext } from './AiWorkspace';

const LIMITS = [10, 25, 50];
const NAME_LENGTH = 40;

type Step =
  | { kind: 'edit'; key: AiKeyRow | null }
  | { kind: 'made'; name: string; secret: string }
  | { kind: 'delete'; key: AiKeyRow };

const limitLabel = (limit: number | null) =>
  limit === null ? 'No limit' : formatAiApiUsd(limit).replace(/\.00$/, '');

/** Why a key wouldn't work right now, if it wouldn't. */
const keyChip = (key: AiKeyRow, funded: boolean) => {
  if (key.status === 'disabled') return 'Turned off by support';
  if (key.status === 'paused') return 'Paused';
  if (key.status === 'limit_reached') return 'Limit reached';
  return funded ? null : 'Needs balance';
};

const Choice = ({
  label,
  selected,
  onPress,
}: {
  label: string;
  selected: boolean;
  onPress: () => void;
}) => (
  <Pressable
    accessibilityRole="radio"
    accessibilityState={{ checked: selected }}
    aria-checked={selected}
    onPress={onPress}
    className="h-11 min-w-[60px] flex-grow items-center justify-center rounded-full px-3 active:opacity-80"
    style={{ backgroundColor: selected ? '#FFFFFF' : '#2B2B2B' }}
  >
    {/* Inline, not classes: see LIMIT_LABEL in AiApiPrimitives.tsx. */}
    <Text
      className="text-[14px]"
      style={{
        color: selected ? '#000000' : '#FFFFFF',
        fontFamily: selected ? 'MonaSans_600SemiBold' : 'MonaSans_500Medium',
      }}
    >
      {label}
    </Text>
  </Pressable>
);

const EditKey = ({
  original,
  maxUsd,
  onSave,
}: {
  original: AiKeyRow | null;
  maxUsd: number;
  onSave: (input: AiKeyInput) => Promise<unknown>;
}) => {
  const [name, setName] = useState(original?.name ?? '');
  const options = LIMITS.filter(limit => limit < maxUsd);
  const start = original?.monthlyLimitUsd ?? null;
  const [choice, setChoice] = useState<number | 'none' | 'custom'>(
    start === null ? 'none' : options.includes(start) ? start : 'custom',
  );
  const [typed, setTyped] = useState(start === null ? '' : String(start));
  const limited = choice !== 'none';
  // Whole dollars or nothing: 1.50 must not turn into 150.
  const customUsd = /^\d+$/.test(typed.trim()) ? Number(typed) : 0;
  const limitUsd = choice === 'custom' ? customUsd : choice === 'none' ? null : choice;
  const valid = limitUsd === null || (limitUsd >= 1 && limitUsd < maxUsd);
  const save = useAction(() => onSave({ name: name.trim(), monthlyLimitUsd: limitUsd }));
  return (
    <>
      <Text accessibilityRole="header" className="pr-10 text-[20px] font-semibold text-white">
        {original ? 'Edit key' : 'Create key'}
      </Text>
      <View className="gap-2">
        <Text className="text-[13px] text-white/55">Name</Text>
        <SheetTextInput
          value={name}
          onChangeText={setName}
          maxLength={NAME_LENGTH}
          placeholder="Side project"
          placeholderTextColor={PLACEHOLDER}
          autoCorrect={false}
          selectionColor={AI_API_BRAND}
          accessibilityLabel="Key name"
          style={INPUT_STYLE}
        />
      </View>
      <View className="gap-2">
        <Text className="text-[13px] text-white/55">Monthly limit</Text>
        <View accessibilityRole="radiogroup" className="flex-row flex-wrap gap-2">
          <Choice label="No limit" selected={!limited} onPress={() => setChoice('none')} />
          {options.map(option => (
            <Choice
              key={option}
              label={`$${option}`}
              selected={choice === option}
              onPress={() => setChoice(option)}
            />
          ))}
          <Choice
            label="Custom"
            selected={choice === 'custom'}
            onPress={() => setChoice('custom')}
          />
        </View>
        {choice === 'custom' ? (
          <SheetTextInput
            value={typed}
            onChangeText={setTyped}
            inputMode="numeric"
            placeholder="100"
            placeholderTextColor={PLACEHOLDER}
            selectionColor={AI_API_BRAND}
            accessibilityLabel="Monthly limit in dollars"
            style={INPUT_STYLE}
          />
        ) : null}
        <Text className="text-[13px] leading-[18px] text-white/50">
          {limited
            ? valid
              ? `This key stops at $${limitUsd} a month. Your other keys keep working.`
              : `Enter whole dollars, from $1 to $${maxUsd - 1}.`
            : 'This key can use your whole balance.'}
        </Text>
      </View>
      <Problem>{save.message}</Problem>
      <Submit
        label={original ? 'Save' : 'Create key'}
        busy={save.isPending}
        disabled={!name.trim() || !valid}
        onPress={() => save.mutate(undefined)}
      />
    </>
  );
};

const DeleteKey = ({
  name,
  onDelete,
  onKeep,
}: {
  name: string;
  onDelete: () => Promise<unknown>;
  onKeep: () => void;
}) => {
  const remove = useAction(onDelete);
  return (
    <>
      <View className="gap-3">
        <Text accessibilityRole="header" className="pr-10 text-[20px] font-semibold text-white">
          Delete “{name}”?
        </Text>
        <Text className="text-[14px] leading-5 text-white/60">
          Apps using this key stop working right away. This can’t be undone.
        </Text>
      </View>
      <Problem>{remove.message}</Problem>
      <View className="gap-3">
        <Submit
          label="Delete key"
          busy={remove.isPending}
          disabled={false}
          onPress={() => remove.mutate(undefined)}
        />
        <Submit secondary label="Keep it" busy={false} disabled={false} onPress={onKeep} />
      </View>
    </>
  );
};

const Cell = ({ label, value }: { label: string; value: string }) => (
  <View className="min-w-[120px] flex-1 gap-0.5 md:w-[140px] md:flex-none">
    <Text className="text-[12px] text-white/50 md:hidden">{label}</Text>
    <Text className="text-[14px] text-white">{value}</Text>
  </View>
);

const AiWorkspaceKeys = ({
  context: { secret, funded },
  notices,
}: {
  context: AiWorkspaceContext;
  notices: ReactNode;
}) => {
  const queries = useQueryClient();
  const { data, error, refetch } = useAiKeys(secret);
  const [step, setStep] = useState<Step | null>(null);
  const [isOpen, setOpen] = useState(false);
  const show = (next: Step) => {
    setStep(next);
    setOpen(true);
  };
  const reload = () => queries.invalidateQueries({ queryKey: aiKeysQuery(secret) });
  const full = !!data && data.keys.length >= data.maxKeys;

  const save = (original: AiKeyRow | null) => async (input: AiKeyInput) => {
    if (original) {
      await updateAiKey(secret, original.id, input);
      setOpen(false);
    } else {
      const made = await createAiKey(secret, input);
      track(TRACKING_EVENTS.AI_KEY_EXTRA_CREATED, { limited: input.monthlyLimitUsd !== null });
      void logAiFirebaseEvent('ai_key_created');
      setStep({ kind: 'made', name: made.key.name, secret: made.secret });
      // Shown even if the sheet was closed meanwhile: there is no other chance.
      setOpen(true);
    }
    void reload();
  };

  return (
    <ScrollView className="flex-1" contentContainerClassName="px-4 pb-14 pt-5 md:px-10 md:pt-11">
      <View className="mx-auto w-full max-w-[960px] gap-6">
        <WorkspaceHeading
          title="API keys"
          body="Make a key for each project and set how much it can spend."
          action={
            data && !full ? (
              <WorkspaceButton
                primary
                label="Create key"
                icon={<Plus size={16} color="#0F120F" />}
                onPress={() => show({ kind: 'edit', key: null })}
              />
            ) : null
          }
        />
        {notices}
        <WorkspaceRows>
          <View className="hidden flex-row items-center gap-4 bg-white/[0.03] px-6 py-3.5 md:flex">
            <Text className="flex-1 text-[13px] font-medium text-white/50">API key</Text>
            {['Spent / monthly limit', 'Total spent', 'Created'].map(label => (
              <Text key={label} className="w-[140px] text-[13px] font-medium text-white/50">
                {label}
              </Text>
            ))}
            <View className="w-[84px]" />
          </View>
          {data ? (
            data.keys.map((key, index) => {
              const chip = keyChip(key, funded);
              return (
                <View key={key.id}>
                  {index > 0 ? <WorkspaceLine /> : null}
                  <View className="gap-3 px-[18px] py-4 md:flex-row md:items-center md:gap-4 md:px-6">
                    <View className="flex-1 gap-1">
                      <View className="flex-row flex-wrap items-center gap-2">
                        <Text className="text-[15px] font-semibold text-white">{key.name}</Text>
                        <AiApiChip label={chip ?? 'On'} tone={chip ? 'warning' : 'brand'} />
                      </View>
                      <View className="flex-row items-center gap-1">
                        <Text className={cn('text-[13px] text-white/60', MONO)}>
                          {maskAiApiKey(key.last4)}
                        </Text>
                        {/* The others were shown once, when they were made. */}
                        {key.main ? (
                          <WorkspaceCopyButton
                            size="bare"
                            text={secret}
                            label={`Copy ${key.name}`}
                            onCopied={() => track(TRACKING_EVENTS.AI_API_KEY_COPIED)}
                          />
                        ) : null}
                      </View>
                    </View>
                    <View className="flex-row flex-wrap gap-4">
                      <Cell
                        label="Spent / monthly limit"
                        value={`${formatAiApiUsd(key.spentThisMonthUsd)} / ${limitLabel(key.monthlyLimitUsd)}`}
                      />
                      <Cell label="Total spent" value={formatAiApiUsd(key.totalSpentUsd)} />
                      <Cell label="Created" value={formatAiApiLongDate(key.createdAt)} />
                    </View>
                    <View className="w-[84px] flex-row justify-start gap-1 md:justify-end">
                      <WorkspaceIconButton
                        bare
                        label={`Edit ${key.name}`}
                        onPress={() => show({ kind: 'edit', key })}
                      >
                        <Pencil size={18} color="white" opacity={0.8} />
                      </WorkspaceIconButton>
                      {/* The key that opens this page can't be deleted from it. */}
                      {key.main ? null : (
                        <WorkspaceIconButton
                          bare
                          label={`Delete ${key.name}`}
                          onPress={() => show({ kind: 'delete', key })}
                        >
                          <Trash2 size={18} color={AI_API_DANGER} />
                        </WorkspaceIconButton>
                      )}
                    </View>
                  </View>
                </View>
              );
            })
          ) : (
            <WorkspaceNote onRetry={error ? () => void refetch() : undefined}>
              {error ? 'We couldn’t load your keys.' : 'Loading your keys…'}
            </WorkspaceNote>
          )}
        </WorkspaceRows>
        <Text className="text-[14px] leading-5 text-white/55">
          {full
            ? `You have the most keys allowed, ${data.maxKeys}. Delete one to make another. `
            : ''}
          All keys use the same balance. Keep them private: anyone with a key can spend it.
        </Text>
      </View>
      <Sheet
        title={
          step?.kind === 'made'
            ? 'Your new key'
            : step?.kind === 'delete'
              ? 'Delete key'
              : 'API key'
        }
        contentKey={`ai-workspace-key-${step?.kind}`}
        isOpen={isOpen}
        onOpenChange={setOpen}
      >
        {step?.kind === 'edit' && data ? (
          <EditKey
            key={step.key?.id ?? 'new'}
            original={step.key}
            maxUsd={data.maxMonthlyLimitUsd}
            onSave={save(step.key)}
          />
        ) : null}
        {step?.kind === 'made' ? (
          <>
            <View className="gap-3">
              <Text
                accessibilityRole="header"
                className="pr-10 text-[20px] font-semibold text-white"
              >
                “{step.name}” is ready
              </Text>
              <Text className="text-[14px] leading-5 text-white/60">
                Copy it now. We only show it once.
              </Text>
            </View>
            <ReplayMask>
              <View className="rounded-twice bg-[#262626] p-4">
                <AiApiCopyField
                  label="API key"
                  value={step.secret}
                  onCopied={() => track(TRACKING_EVENTS.AI_API_KEY_COPIED)}
                />
              </View>
            </ReplayMask>
            <Submit
              label="I’ve saved it"
              busy={false}
              disabled={false}
              onPress={() => setOpen(false)}
            />
          </>
        ) : null}
        {step?.kind === 'delete' ? (
          <DeleteKey
            key={step.key.id}
            name={step.key.name}
            onKeep={() => setOpen(false)}
            onDelete={async () => {
              await deleteAiKey(secret, step.key.id);
              track(TRACKING_EVENTS.AI_KEY_EXTRA_DELETED);
              setOpen(false);
              void reload();
            }}
          />
        ) : null}
      </Sheet>
    </ScrollView>
  );
};

export default AiWorkspaceKeys;
