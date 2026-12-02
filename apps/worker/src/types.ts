export interface JobContext {
  workerId: string;
  now: Date;
}

export interface JobHandler {
  kind: string;
  run: (payload: Record<string, unknown>, context: JobContext) => Promise<void>;
}
