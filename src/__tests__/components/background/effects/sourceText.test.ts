// @vitest-environment node
// Node-only: one test checks the named files on disk, and none needs a DOM.
import { describe, it, expect } from 'vitest'
import { SOURCE_LINES, sourceLine, tokenize } from '@/components/background/effects/sourceText'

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

  it('marks control-flow words and literals as keywords', () => {
    expect(kindOf('if (frameId === null) return;', 'if')).toBe('keyword')
    expect(kindOf('if (frameId === null) return;', 'null')).toBe('keyword')
    expect(kindOf('for (const item of items) {', 'for')).toBe('keyword')
    expect(kindOf('for (const item of items) {', 'of')).toBe('keyword')
  })

  it('makes a whole-line comment one token after its indentation', () => {
    expect(tokenize('  // Wake up, or stay awake.')).toEqual([
      { text: '  ', kind: 'plain' },
      { text: '// Wake up, or stay awake.', kind: 'comment' },
    ])
    expect(tokenize('// src/lib/site.ts')).toEqual([{ text: '// src/lib/site.ts', kind: 'comment' }])
  })

  it('does not colour keywords or strings inside a comment', () => {
    expect(kindOf('// import "x" for later', 'import')).toBeUndefined()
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

describe('sourceLine', () => {
  it('starts the first column at the top of the code', () => {
    expect(sourceLine(0, 0, 45)).toBe(SOURCE_LINES[0])
    expect(sourceLine(7, 0, 45)).toBe(SOURCE_LINES[7])
  })

  it('continues each column where the one before it stopped', () => {
    expect(sourceLine(0, 1, 45)).toBe(SOURCE_LINES[45])
    expect(sourceLine(3, 2, 45)).toBe(SOURCE_LINES[93])
  })

  it('wraps back to the top when the code runs out', () => {
    const total = SOURCE_LINES.length
    expect(sourceLine(0, 1, total)).toBe(SOURCE_LINES[0])
    expect(sourceLine(2, 0, 1)).toBe(SOURCE_LINES[2])
    expect(sourceLine(total + 4, 0, total + 10)).toBe(SOURCE_LINES[4])
  })
})

describe('SOURCE_LINES', () => {
  it('is long enough to fill four columns of a laptop screen without repeating', () => {
    // 1440 x 900 shows 4 columns of 45 rows.
    expect(SOURCE_LINES.length).toBeGreaterThanOrEqual(180)
  })

  it('names the file each excerpt comes from, and every named file exists', async () => {
    const { existsSync } = await import('node:fs')
    const paths = SOURCE_LINES.filter((line) => line.startsWith('// src/')).map((line) => line.slice(3))
    expect(paths.length).toBeGreaterThanOrEqual(6)
    for (const path of paths) expect(existsSync(path), path).toBe(true)
  })

  it('fits the 54-character column the effect lays text out in', () => {
    for (const line of SOURCE_LINES) {
      expect(line.length).toBeLessThanOrEqual(51)
    }
  })
})
