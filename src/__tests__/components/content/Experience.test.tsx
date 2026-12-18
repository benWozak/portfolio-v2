import { describe, it, expect } from 'vitest'
import { render, screen, within } from '@testing-library/react'
import { Experience } from '@/components/content/Experience'

describe('Experience', () => {
  it('renders the roles as one list', () => {
    render(<Experience />)
    const lists = screen.getAllByRole('list')
    expect(lists).toHaveLength(1)
    expect(within(lists[0]).getAllByRole('listitem')).toHaveLength(4)
  })

  it('writes every date in one format, with a machine-readable month', () => {
    const { container } = render(<Experience />)
    const times = Array.from(container.querySelectorAll('time'))
    expect(times.length).toBeGreaterThan(0)
    for (const time of times) {
      expect(time.textContent).toMatch(/^[A-Z][a-z]{2} \d{4}$/)
      expect(time.getAttribute('dateTime')).toMatch(/^\d{4}-\d{2}$/)
    }
    // each range is one line: the start month's parent holds the whole range
    const ranges = screen.getAllByRole('listitem').map((item) => item.querySelector('time')!.parentElement!.textContent)
    expect(ranges).toEqual(['Jan 2025 – Present', 'Nov 2023 – Jul 2024', 'Sep 2019 – Nov 2023', 'Apr 2019 – Dec 2019'])
  })

  it('opens company sites in a new tab and says so', () => {
    render(<Experience />)
    const link = screen.getByRole('link', { name: /@Cognitive3D/ })
    expect(link).toHaveAttribute('href', 'https://cognitive3d.com')
    expect(link).toHaveAttribute('target', '_blank')
    expect(link).toHaveAttribute('rel', 'noopener noreferrer')
    expect(link).toHaveAccessibleName(/opens in a new tab/)
    expect(link).toHaveClass('focus-ring')
  })
})
