export interface ObsStandIn {
  port: number
  obs: { scenes: { name: string; items: { id: number; source: string; enabled: boolean }[] }[]; program: string; preview: string; studioMode: boolean; streaming: boolean; recording: boolean; inputs: { inputName: string; inputKind: string }[]; created: Record<string, unknown>[] }
  seen: string[]
  event(eventType: string, eventData?: Record<string, unknown>): void
  subscriptions(): number[]
  reads(): number
  drop(): void
  close(): Promise<void>
}
export function startObsStandIn(o?: { password?: string; scenes?: string[]; studioMode?: boolean }): Promise<ObsStandIn>
