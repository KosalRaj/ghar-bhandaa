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

interface CloudflareBindings {
  DB: D1Database
}

declare module 'cloudflare:workers' {
  export const env: CloudflareBindings
}
