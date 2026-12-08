export interface SigningPlan { mode: 'azure' | 'certificate' | 'none'; args: string[]; missing: string[]; problems: string[] }
export function signingPlan(env?: Record<string, string | undefined>): SigningPlan
export function explain(plan: SigningPlan): string
