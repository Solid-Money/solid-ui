import { type ReactNode, useEffect, useRef } from 'react';

import audio from './art/audio.svg?url';
import closeIcon from './art/close.svg?url';
import image from './art/image.svg?url';
import text from './art/text.svg?url';
import video from './art/video.svg?url';
import { type groupModels, type Kind, types } from './models';

const icons = { text, image, video, audio, decision: text };
const labels = {
  text: 'Text',
  image: 'Image',
  video: 'Video',
  audio: 'Audio',
  decision: 'Decisions',
};

export type TypeSelection = {
  groups: ReturnType<typeof groupModels>;
  value: Kind;
  onChange: (v: Kind) => void;
};

export function ModelTypes({ groups, value, onChange }: TypeSelection) {
  const available = types.filter(kind => groups[kind].length);
  if (!available.length) return null;
  return (
    <div className="model-types" role="group" aria-label="Model type">
      {available.map((kind, i) => (
        <button
          key={kind}
          type="button"
          aria-pressed={value === kind}
          onClick={() => onChange(kind)}
          onKeyDown={event => {
            const count = available.length;
            const next = {
              ArrowRight: (i + 1) % count,
              ArrowLeft: (i + count - 1) % count,
              Home: 0,
              End: count - 1,
            }[event.key];
            if (next == null) return;
            event.preventDefault();
            event.currentTarget.parentElement
              ?.querySelectorAll('button')
              [next]?.focus({ preventScroll: true });
            onChange(available[next]);
          }}
        >
          <span
            aria-hidden="true"
            className="type-icon"
            style={{ maskImage: 'url(' + icons[kind] + ')' }}
          />
          {labels[kind]} <span className="type-count">{groups[kind].length}</span>
        </button>
      ))}
    </div>
  );
}

export function Dialog({
  children,
  labelledBy,
  onClose,
  className,
}: {
  children: ReactNode;
  labelledBy: string;
  onClose: () => void;
  className: string;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const dialog = ref.current!;
    const root = document.documentElement;
    const previous = root.style.overflow;
    root.style.overflow = 'hidden';
    dialog.showModal();
    return () => {
      root.style.overflow = previous;
    };
  }, []);
  return (
    <dialog
      ref={ref}
      aria-labelledby={labelledBy}
      className={'catalog ' + className}
      onClose={onClose}
      onClick={e => {
        if (e.target === e.currentTarget) e.currentTarget.close();
      }}
    >
      <div className="dialog-body">
        <button
          className="dialog-close"
          aria-label="Close"
          type="button"
          onClick={() => ref.current?.close()}
        >
          <img alt="" src={closeIcon} />
        </button>
        {children}
      </div>
    </dialog>
  );
}
