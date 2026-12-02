import type { StageId } from "../../types";

export type ProgressStatus = "start" | "progress" | "done" | "warn" | "error";

export interface ProgressEvent {
  stage: StageId;
  status: ProgressStatus;
  message: string;
  detail?: string;
}

export type ProgressFn = (event: ProgressEvent) => void;

export const noopProgress: ProgressFn = () => undefined;

export function stageReporter(onProgress: ProgressFn | undefined, stage: StageId) {
  const emit = onProgress || noopProgress;
  return {
    start(message: string, detail?: string) {
      emit({ stage, status: "start", message, detail });
    },
    progress(message: string, detail?: string) {
      emit({ stage, status: "progress", message, detail });
    },
    done(message: string, detail?: string) {
      emit({ stage, status: "done", message, detail });
    },
    warn(message: string, detail?: string) {
      emit({ stage, status: "warn", message, detail });
    },
    error(message: string, detail?: string) {
      emit({ stage, status: "error", message, detail });
    },
  };
}

export interface StageResult<T> {
  value: T;
  model?: string;
  ms: number;
}
