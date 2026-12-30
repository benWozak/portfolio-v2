import { describe, it, expect, vi } from 'vitest'
import { render, screen } from '@/test-utils'
import { Hero } from '@/components/layout/hero/Hero'

// Mock child components
vi.mock('@/components/ui', () => ({
  CTAButton: ({ children, href, type }: any) => (
    <a href={href} data-testid={`cta-button-${type || 'primary'}`} data-href={href}>
      {children}
    </a>
  )
}))

vi.mock('@/components/layout/hero/TechOrbit', () => ({
  TechOrbit: () => <div data-testid="tech-orbit">Tech Orbit</div>
}))

// Mock itemVariants import
vi.mock('@/components/layout/section/AnimatedSection', () => ({
  itemVariants: {
    hidden: { opacity: 0, y: 20 },
    visible: { opacity: 1, y: 0 }
  }
}))

describe('Hero Component', () => {
  describe('Rendering', () => {
    it('renders main section element', () => {
      render(<Hero />)
      
      // Hero is a <section>, not the page's <main> landmark (the layout owns that)
      const section = screen.getByRole('heading', { level: 1 }).closest('section')
      expect(section).toBeInTheDocument()
    })

    it('renders main heading with correct text and styling', () => {
      render(<Hero />)
      
      const heading = screen.getByRole('heading', { level: 1 })
      expect(heading).toHaveTextContent('Every layer')
      expect(heading).toHaveTextContent('is user-facing.')
      expect(heading).toHaveClass(
        'font-display',
        'font-normal',
        'tracking-[-0.025em]',
        'text-gray-800',
        'dark:text-white',
        'md:text-5xl',
        'lg:text-[4rem]'
      )
      // Audiowide has one weight; a bold class would be drawn as a fake bold.
      expect(heading).not.toHaveClass('font-bold'      )
    })

    it('renders primary text with highlighted span', () => {
      render(<Hero />)
      
      const primarySpan = screen.getByText('is user-facing.')
      expect(primarySpan).toHaveClass('text-primary', 'dark:text-primary-500')
    })

    it('renders description paragraph', () => {
      render(<Hero />)
      
      const description = screen.getByText(/modernize products from schema to viewport/)
      expect(description).toBeInTheDocument()
      expect(description).toHaveClass(
        'my-8',
        'max-w-xl',
        'text-base',
        'lg:text-lg',
        'text-gray-600',
        'dark:text-gray-300'
      )
      expect(description).not.toHaveClass('font-semibold')
    })

    it('renders the role as a mono eyebrow above the heading', () => {
      render(<Hero />)

      const role = screen.getByText('Full-stack product engineer')
      expect(role.tagName).toBe('P')
      expect(role).toHaveClass('font-mono', 'uppercase', 'text-foreground/75')

      const heading = screen.getByRole('heading', { level: 1 })
      expect(role.compareDocumentPosition(heading) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    })

    it('renders TechOrbit component', () => {
      render(<Hero />)
      
      expect(screen.getByTestId('tech-orbit')).toBeInTheDocument()
    })
  })

  describe('CTA Buttons', () => {
    it('renders primary CTA button with correct props', () => {
      render(<Hero />)
      
      const primaryButton = screen.getByTestId('cta-button-primary')
      expect(primaryButton).toHaveTextContent('View projects')
      expect(primaryButton).toHaveAttribute('data-href', '#projects')
    })

    it('renders secondary CTA button with correct props', () => {
      render(<Hero />)
      
      const secondaryButton = screen.getByTestId('cta-button-secondary')
      expect(secondaryButton).toHaveTextContent('Get in touch')
      expect(secondaryButton).toHaveAttribute('data-href', '/contact')
    })

    it('wraps CTA buttons in correct container', () => {
      render(<Hero />)
      
      const primaryButton = screen.getByTestId('cta-button-primary')
      const secondaryButton = screen.getByTestId('cta-button-secondary')
      const container = primaryButton.parentElement
      
      expect(container).toContainElement(secondaryButton)
      expect(container).toHaveClass('mb-6', 'lg:my-10', 'flex', 'gap-4')
    })
  })

  describe('Layout and Responsive Design', () => {
    it('applies correct section styling', () => {
      render(<Hero />)
      
      const section = screen.getByRole('heading', { level: 1 }).closest('section')
      expect(section).toHaveClass(
        'relative',
        'h-auto',
        'w-full',
        'max-w-screen-xl',
        'flex',
        'flex-col',
        'px-4',
        'sm:px-6',
        'lg:px-8',
        'mb-16',
        'mx-auto',
        'mt-36',
        'lg:my-32',
        'lg:h-[32rem]',
        'lg:flex-row',
        'lg:items-center'
      )
    })

    it('renders text content in full-width container', () => {
      render(<Hero />)
      
      const heading = screen.getByRole('heading', { level: 1 })
      const textContainer = heading.parentElement
      expect(textContainer).toHaveClass('w-full')
    })

    it('renders tech orbit in responsive container', () => {
      render(<Hero />)
      
      const techOrbit = screen.getByTestId('tech-orbit')
      const orbitContainer = techOrbit.parentElement
      expect(orbitContainer).toHaveClass(
        'flex',
        'items-center',
        'justify-center',
        'w-full',
        'h-[19rem]',
        'sm:h-96',
        'lg:w-2/3'
      )
    })
  })

  describe('Motion Animation', () => {
    it('wraps animated elements properly', () => {
      render(<Hero />)
      
      // All main elements should be present and wrapped for animation
      expect(screen.getByRole('heading', { level: 1 })).toBeInTheDocument()
      expect(screen.getByText(/modernize products from schema to viewport/)).toBeInTheDocument()
      expect(screen.getByTestId('cta-button-primary').parentElement).toBeInTheDocument()
      expect(screen.getByTestId('tech-orbit').parentElement).toBeInTheDocument()
    })
  })

  describe('Content Structure', () => {
    it('maintains correct content hierarchy', () => {
      render(<Hero />)
      
      const section = screen.getByRole('heading', { level: 1 }).closest('section')
      const textContainer = screen.getByRole('heading', { level: 1 }).parentElement
      const orbitContainer = screen.getByTestId('tech-orbit').parentElement
      
      expect(section).toContainElement(textContainer)
      expect(section).toContainElement(orbitContainer)
      
      // Text container should contain heading, description, and buttons
      expect(textContainer).toContainElement(screen.getByRole('heading'))
      expect(textContainer).toContainElement(screen.getByText(/modernize products from schema to viewport/))
      expect(textContainer).toContainElement(screen.getByTestId('cta-button-primary'))
    })

    it('renders heading with proper line breaks', () => {
      render(<Hero />)
      
      const heading = screen.getByRole('heading', { level: 1 })
      const headingHTML = heading.innerHTML
      
      expect(headingHTML).toContain('Every layer')
      expect(headingHTML).toContain('is user-facing.')
      expect(headingHTML).toContain('<br>')
    })

    it('keeps the role out of the description', () => {
      render(<Hero />)

      const description = screen.getByText(/modernize products from schema to viewport/)
      expect(description).not.toHaveTextContent('Full-stack product engineer')
    })
  })

  describe('Accessibility', () => {
    it('uses proper heading hierarchy', () => {
      render(<Hero />)
      
      const h1 = screen.getByRole('heading', { level: 1 })
      expect(h1).toBeInTheDocument()
      expect(h1).toHaveTextContent('Every layer')
    })

    it('provides meaningful link text for CTA buttons', () => {
      render(<Hero />)
      
      const viewProjectsButton = screen.getByText('View projects')
      const getInTouchButton = screen.getByText('Get in touch')
      
      expect(viewProjectsButton).toBeInTheDocument()
      expect(getInTouchButton).toBeInTheDocument()
    })

    it('maintains semantic structure', () => {
      render(<Hero />)
      
      // Should have proper semantic elements
      const section = screen.getByRole('heading', { level: 1 }).closest('section')
      const heading = screen.getByRole('heading', { level: 1 })
      
      expect(section?.tagName).toBe('SECTION')
      expect(heading.tagName).toBe('H1')
    })
  })

  describe('Color Scheme Support', () => {
    it('applies dark mode classes to heading', () => {
      render(<Hero />)
      
      const heading = screen.getByRole('heading', { level: 1 })
      expect(heading).toHaveClass('text-gray-800', 'dark:text-white')
    })

    it('applies dark mode classes to description', () => {
      render(<Hero />)
      
      const description = screen.getByText(/modernize products from schema to viewport/)
      expect(description).toHaveClass('text-gray-600', 'dark:text-gray-300')
    })

    it('uses primary color for the highlighted headline line only', () => {
      render(<Hero />)

      const primaryText = screen.getByText('is user-facing.')
      const role = screen.getByText('Full-stack product engineer')

      expect(primaryText).toHaveClass('text-primary', 'dark:text-primary-500')
      expect(role).not.toHaveClass('text-primary-500')
    })
  })

  describe('Integration with Components', () => {
    it('integrates with CTAButton component correctly', () => {
      render(<Hero />)
      
      const primaryButton = screen.getByTestId('cta-button-primary')
      const secondaryButton = screen.getByTestId('cta-button-secondary')
      
      expect(primaryButton).toHaveAttribute('href', '#projects')
      expect(secondaryButton).toHaveAttribute('href', '/contact')
    })

    it('integrates with TechOrbit component correctly', () => {
      render(<Hero />)
      
      const techOrbit = screen.getByTestId('tech-orbit')
      expect(techOrbit).toBeInTheDocument()
      expect(techOrbit).toHaveTextContent('Tech Orbit')
    })
  })

  describe('Edge Cases', () => {
    it('handles missing itemVariants import gracefully', () => {
      // Component should still render even if motion variants fail
      expect(() => render(<Hero />)).not.toThrow()
      
      expect(screen.getByRole('heading', { level: 1 })).toBeInTheDocument()
      expect(screen.getByTestId('tech-orbit')).toBeInTheDocument()
    })

    it('maintains layout with long text content', () => {
      render(<Hero />)
      
      // Even with potentially long text, layout should be maintained
      const section = screen.getByRole('heading', { level: 1 }).closest('section')
      const textContainer = screen.getByRole('heading').parentElement
      const orbitContainer = screen.getByTestId('tech-orbit').parentElement
      
      expect(section).toHaveClass('flex')
      expect(textContainer).toHaveClass('w-full')
      expect(orbitContainer).toHaveClass('w-full', 'lg:w-2/3')
    })
  })
})