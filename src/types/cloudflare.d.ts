interface D1Database {
  prepare: (query: string) => any
  dump: () => Promise<ArrayBuffer>
  batch: <T = unknown>(statements: any[]) => Promise<any[]>
  exec: (query: string) => Promise<any>
}

interface D1Result<T = unknown> {
  results?: T[]
  success: boolean
  error?: string
  meta: Record<string, any>
}

interface RateLimit {
  limit: (options: { key: string }) => Promise<{ success: boolean }>
}

interface CloudflareBindings {
  DB: D1Database
  SIGNUP_LIMITER: RateLimit
}

declare module 'cloudflare:workers' {
  export const env: CloudflareBindings
}
