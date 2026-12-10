import { UserCopyError } from '@/lib/errors/UserCopyError';

/**
 * A send the caller's own checks stopped right before broadcast, from
 * `onBeforeBroadcast`: nothing reached the bundler, so nothing was attempted.
 * No Activity row is written for it (see trackTransaction), since the caller
 * says why it stopped and may simply try again.
 */
export class StoppedBeforeSendError extends UserCopyError {
  readonly stoppedBeforeSend = true;

  constructor(message: string) {
    super(message);
    this.name = 'StoppedBeforeSendError';
  }
}

/** Whether a send stopped before broadcast, by its own caller's checks. */
export const isStoppedBeforeSend = (error: unknown): boolean =>
  error instanceof Error && (error as { stoppedBeforeSend?: unknown }).stoppedBeforeSend === true;
