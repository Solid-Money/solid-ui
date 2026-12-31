import { memo, type ReactNode, useMemo } from 'react';
import { Linking, ScrollView, type TextStyle, View } from 'react-native';
import { Renderer, useMarkdown } from 'react-native-marked';

import { AiApiCopyPill } from '@/components/AiApi/AiApiPrimitives';
import { Text } from '@/components/ui/text';
import { cn } from '@/lib/utils';

import { MONO } from './AiWorkspaceParts';

/**
 * A model's answer. What it writes is not ours: only web links open, and an
 * image is shown as a link, since loading one would tell its server about the
 * reader (and could carry the chat along in its address).
 */
class AnswerRenderer extends Renderer {
  link(children: string | ReactNode[], href: string, styles?: TextStyle): ReactNode {
    const safe = /^https?:\/\//i.test(href);
    return (
      <Text
        key={this.getKey()}
        accessibilityRole={safe ? 'link' : undefined}
        onPress={safe ? () => void Linking.openURL(href).catch(() => undefined) : undefined}
        style={safe ? styles : STYLES.text}
      >
        {children}
      </Text>
    );
  }

  codespan(text: string, styles?: TextStyle): ReactNode {
    return (
      <Text key={this.getKey()} className={MONO} style={styles}>
        {text}
      </Text>
    );
  }

  image(uri: string, alt?: string): ReactNode {
    return this.link(alt || uri, uri, STYLES.link);
  }

  linkImage(href: string, imageUrl: string, alt?: string): ReactNode {
    return this.link(alt || href, href, STYLES.link);
  }

  /** Columns share the answer's width, and scroll sideways once that is too little. */
  table(header: ReactNode[][], rows: ReactNode[][][]): ReactNode {
    return (
      <ScrollView
        key={this.getKey()}
        horizontal
        showsHorizontalScrollIndicator={false}
        className="mb-4 mt-2 rounded-xl border border-white/[0.12]"
        contentContainerStyle={{ flexGrow: 1 }}
      >
        <View className="flex-1">
          {[header, ...rows].map((row, index) => (
            <View
              key={index}
              className={index ? 'flex-row border-t border-white/[0.12]' : 'flex-row bg-white/5'}
            >
              {row.map((cell, column) => (
                <View key={column} className="min-w-[120px] flex-1 px-3.5 py-2.5">
                  {cell}
                </View>
              ))}
            </View>
          ))}
        </View>
      </ScrollView>
    );
  }

  code(text: string, language?: string): ReactNode {
    return (
      <View
        key={this.getKey()}
        className="mb-4 w-full gap-3 rounded-2xl border border-white/[0.08] bg-[#0A0A0A] px-[18px] pb-[18px] pt-3.5"
      >
        <View className="flex-row items-center justify-between">
          <Text className="text-[13px] text-white/50">{language || 'Code'}</Text>
          <AiApiCopyPill compact text={text} accessibilityLabel="Copy code" />
        </View>
        <ScrollView horizontal showsHorizontalScrollIndicator={false}>
          <Text
            className={cn('text-[13px] leading-[21px] text-[#E6E6E6]', MONO)}
            style={{ whiteSpace: 'pre' } as object}
            selectable
          >
            {text}
          </Text>
        </ScrollView>
      </View>
    );
  }
}

const HEADING = { color: '#FFFFFF', fontWeight: '600' as const, marginTop: 10, marginBottom: 8 };
const STYLES = {
  text: { color: '#F2F2F2', fontSize: 16, lineHeight: 26 },
  paragraph: { marginBottom: 14, paddingVertical: 0 },
  strong: { color: '#FFFFFF', fontWeight: '600' as const },
  em: { color: '#FFFFFF', fontStyle: 'italic' as const },
  link: {
    color: '#94F27F',
    fontSize: 16,
    lineHeight: 26,
    fontStyle: 'normal' as const,
    textDecorationLine: 'underline' as const,
  },
  h1: { ...HEADING, fontSize: 22, lineHeight: 29 },
  h2: { ...HEADING, fontSize: 19, lineHeight: 26 },
  h3: { ...HEADING, fontSize: 17, lineHeight: 24 },
  h4: { ...HEADING, fontSize: 16, lineHeight: 23 },
  li: { color: '#F2F2F2', fontSize: 16, lineHeight: 26 },
  list: { marginBottom: 14 },
  blockquote: {
    borderLeftColor: 'rgba(255,255,255,0.25)',
    borderLeftWidth: 3,
    paddingLeft: 14,
    marginBottom: 14,
  },
  codespan: {
    backgroundColor: '#262626',
    color: '#FFFFFF',
    fontSize: 14,
    fontStyle: 'normal' as const,
  },
  hr: { backgroundColor: 'rgba(255,255,255,0.1)', height: 1, marginVertical: 18 },
};

const AiChatMarkdown = memo(function AiChatMarkdown({ value }: { value: string }) {
  // One per text: it numbers what it draws, and going on counting would draw
  // the whole answer anew with every word that comes in.
  const renderer = useMemo(() => {
    void value;
    return new AnswerRenderer();
  }, [value]);
  const elements = useMarkdown(value, { renderer, styles: STYLES, colorScheme: 'dark' });
  return <View>{elements}</View>;
});

export default AiChatMarkdown;
