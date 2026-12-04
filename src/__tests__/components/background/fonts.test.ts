import { describe, it, expect, vi, afterEach } from 'vitest'
import { loadMonoFont, monoFontStack } from '@/components/background/fonts'

const SYSTEM = 'ui-monospace, Menlo, Consolas, monospace'

function setFontVariable(value: string) {
  vi.spyOn(window, 'getComputedStyle').mockReturnValue({
    getPropertyValue: (name: string) => (name === '--font-geist-mono' ? value : ''),
  } as unknown as CSSStyleDeclaration)
}

function setFontApi(api: unknown) {
  Object.defineProperty(document, 'fonts', { configurable: true, value: api })
}

describe('monoFontStack', () => {
  afterEach(() => vi.restoreAllMocks())

  it('puts Geist Mono first when the layout defines it', () => {
    setFontVariable(" '__geistMono_abc123', '__geistMono_Fallback_abc123' ")
    expect(monoFontStack()).toBe(`'__geistMono_abc123', '__geistMono_Fallback_abc123', ${SYSTEM}`)
  })

  it('falls back to the system monospace fonts when the variable is missing', () => {
    setFontVariable('')
    expect(monoFontStack()).toBe(SYSTEM)
  })
})

describe('loadMonoFont', () => {
  afterEach(() => {
    vi.restoreAllMocks()
    setFontApi(undefined)
  })

  it('asks the browser to load the stack at the given weight', async () => {
    setFontVariable("'__geistMono_abc123'")
    const load = vi.fn().mockResolvedValue([])
    setFontApi({ load })
    await loadMonoFont(600)
    expect(load).toHaveBeenCalledWith(`600 16px '__geistMono_abc123', ${SYSTEM}`)
  })

  it('resolves even when loading fails', async () => {
    setFontVariable("'__geistMono_abc123'")
    setFontApi({ load: vi.fn().mockRejectedValue(new Error('network')) })
    await expect(loadMonoFont(400)).resolves.toBeUndefined()
  })

  it('resolves when the browser has no font loading API', async () => {
    setFontApi(undefined)
    await expect(loadMonoFont(400)).resolves.toBeUndefined()
  })
})
