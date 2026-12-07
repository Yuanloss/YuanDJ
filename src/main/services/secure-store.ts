import { safeStorage } from 'electron'
import { store } from './store'

/** 加密前缀：有它说明是 safeStorage 加密后的内容 */
const PREFIX = 'enc:v1:'

/**
 * 用系统级加密（Windows DPAPI / safeStorage）保存敏感值，
 * 例如 B站 / 网易云的 cookie。不可用时自动退回明文，保证功能不坏。
 */
export function setSecret(key: string, value: string): void {
  try {
    if (safeStorage.isEncryptionAvailable()) {
      const enc = safeStorage.encryptString(value).toString('base64')
      store.set(key, PREFIX + enc)
      return
    }
  } catch (e) {
    console.warn('[Secure] 加密失败，退回明文:', (e as Error).message)
  }
  store.set(key, value)
}

/** 读取敏感值（自动识别加密/明文） */
export function getSecret(key: string): string | undefined {
  const raw = store.get(key)
  if (raw === undefined || raw === null) return undefined
  if (typeof raw !== 'string') return String(raw)
  if (!raw.startsWith(PREFIX)) return raw
  try {
    return safeStorage.decryptString(Buffer.from(raw.slice(PREFIX.length), 'base64'))
  } catch (e) {
    console.warn('[Secure] 解密失败（可能换了系统账户），请重新登录:', (e as Error).message)
    return undefined
  }
}

/** 明文迁移：把已有的明文 cookie 加密保存 */
export function migrateSecretIfNeeded(key: string): void {
  const raw = store.get(key)
  if (typeof raw === 'string' && raw.length > 0 && !raw.startsWith(PREFIX)) {
    setSecret(key, raw)
    console.log('[Secure] 已加密迁移:', key)
  }
}

export function isEncryptedSecret(key: string): boolean {
  const raw = store.get(key)
  return typeof raw === 'string' && raw.startsWith(PREFIX)
}
