/** A run of a prompt's text, and whether it is an address to set apart. */
export interface PromptPart {
  text: string;
  url: boolean;
}

const URL_PATTERN = /https?:\/\/[^\s<>"'`]+/g;
/** Ends a sentence, not an address: "…paste this URL: https://x.y/mcp." */
const TRAILING = /[.,;:!?)\]}'"]+$/;

/** `text` cut where its addresses start and end, so the card can set them apart. */
export function promptParts(text: string): PromptPart[] {
  const parts: PromptPart[] = [];
  const add = (part: string, url: boolean) => {
    if (!part) return;
    const last = parts[parts.length - 1];
    if (last && !last.url && !url) last.text += part;
    else parts.push({ text: part, url });
  };
  let from = 0;
  for (const match of text.matchAll(URL_PATTERN)) {
    const start = match.index ?? 0;
    const url = match[0].replace(TRAILING, '');
    add(text.slice(from, start), false);
    add(url, true);
    from = start + url.length;
  }
  add(text.slice(from), false);
  return parts;
}

/**
 * What the card shows for a row: a prompt as it is, with its address set
 * apart; a connector's sentence, then the address that Copy gives.
 */
export function cardParts(agent: { kind: 'prompt' | 'connector'; text: string; copy: string }) {
  if (agent.kind === 'prompt') return promptParts(agent.text);
  const sentence = agent.text.trim();
  return [...(sentence ? [{ text: sentence, url: false }] : []), { text: agent.copy, url: true }];
}
