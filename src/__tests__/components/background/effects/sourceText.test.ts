import { describe, it, expect } from 'vitest'
import { SOURCE_LINES, tokenize } from '@/components/background/effects/sourceText'

const kindOf = (line: string, text: string) => tokenize(line).find((token) => token.text === text)?.kind

describe('tokenize', () => {
  it('marks language keywords', () => {
    const line = 'import { motion } from "motion/react";'
    expect(kindOf(line, 'import')).toBe('keyword')
    expect(kindOf(line, 'from')).toBe('keyword')
  })

  it('marks double-quoted strings, quotes included', () => {
    expect(kindOf('import { motion } from "motion/react";', '"motion/react"')).toBe('string')
  })

  it('leaves identifiers and punctuation plain', () => {
    const line = 'import { motion } from "motion/react";'
    expect(kindOf(line, 'motion')).toBe('plain')
    expect(kindOf(line, '{')).toBe('plain')
    expect(kindOf(line, ';')).toBe('plain')
  })

  it('only matches whole words as keywords', () => {
    expect(kindOf('const important = 1', 'const')).toBe('keyword')
    expect(kindOf('const important = 1', 'important')).toBe('plain')
  })

  it('returns no tokens for an empty line', () => {
    expect(tokenize('')).toEqual([])
  })

  it('keeps every character of every line, in order', () => {
    for (const line of SOURCE_LINES) {
      expect(tokenize(line).map((token) => token.text).join('')).toBe(line)
    }
  })
})

describe('SOURCE_LINES', () => {
  it('fits the 54-character column the effect lays text out in', () => {
    for (const line of SOURCE_LINES) {
      expect(line.length).toBeLessThanOrEqual(51)
    }
  })
})
