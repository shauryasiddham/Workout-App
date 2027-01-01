declare const __PAGE__: string;
declare const __SITE__: string;
declare const __SONNET__: string;
declare const __HAIKU__: string;
interface SampleTool {
  name: string;
  description: string;
  inputSchema?: object;
  execute(input: Record<string, unknown>): unknown;
}
interface Sample {
  (
    input: { role: 'user' | 'assistant'; content: string }[],
    o: { model?: string; effort?: 'low' | 'medium' | 'high'; cache?: false; signal?: AbortSignal; tools?: SampleTool[]; onText?(u: { text: string }): void },
  ): Promise<{ text: string; truncated: boolean; modelApplied?: string }>;
  limits(): Promise<{ tools?: { maxCount: number } }>;
}
interface DocRef {
  get(): Promise<{ exists: boolean; data(): Record<string, unknown> | undefined }>;
  set(d: Record<string, unknown>): Promise<void>;
  delete(): Promise<void>;
}
interface Window {
  claude?: { use(name: 'sample'): Promise<Sample | null>; use(name: 'db'): Promise<{ doc(path: string): DocRef } | null> };
}
