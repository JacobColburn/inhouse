import type { TermispoofApi } from './index'

declare global {
  interface Window {
    termispoof: TermispoofApi
  }
}

export {}
