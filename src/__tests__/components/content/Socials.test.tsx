import { describe, it, expect } from 'vitest'
import { render, screen } from '@testing-library/react'
import { Socials } from '@/components/content/Socials'

describe('Socials', () => {
  it('names each profile and says it opens in a new tab', () => {
    render(<Socials size="md" />)
    const github = screen.getByRole('link', { name: 'GitHub (opens in a new tab)' })
    const linkedin = screen.getByRole('link', { name: 'LinkedIn (opens in a new tab)' })
    for (const link of [github, linkedin]) {
      expect(link).toHaveAttribute('target', '_blank')
      expect(link).toHaveAttribute('rel', 'noopener noreferrer')
      expect(link).toHaveClass('focus-ring')
    }
  })
})
