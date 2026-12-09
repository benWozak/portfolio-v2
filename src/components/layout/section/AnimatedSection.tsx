"use client";

import { motion, useInView, Variants } from "motion/react";
import { createContext, useContext, useRef, ReactNode } from "react";

const SectionInViewContext = createContext(true);

/**
 * True once the enclosing AnimatedSection has scrolled into view, and from then
 * on. Lets a child start its own animation together with the section's fade-in.
 * True outside a section.
 */
export function useSectionInView(): boolean {
  return useContext(SectionInViewContext);
}

const containerVariants: Variants = {
  hidden: { opacity: 0 },
  visible: {
    opacity: 1,
    transition: {
      duration: 1,
      staggerChildren: 0.2,
      delayChildren: 0.3,
    },
  },
};

const itemVariants: Variants = {
  hidden: { opacity: 0, y: 20 },
  visible: {
    opacity: 1,
    y: 0,
    transition: {
      duration: 1,
      ease: [0.25, 0.1, 0.25, 1],
    },
  },
};

interface AnimatedSectionProps {
  children: ReactNode;
  className?: string;
}

export function AnimatedSection({
  children,
  className = "",
}: AnimatedSectionProps) {
  const ref = useRef(null);
  const isInView = useInView(ref, { once: true, amount: 0.3 });

  return (
    <motion.div
      ref={ref}
      variants={containerVariants}
      initial="hidden"
      animate={isInView ? "visible" : "hidden"}
      className={className}
    >
      <SectionInViewContext value={isInView}>{children}</SectionInViewContext>
    </motion.div>
  );
}

export { itemVariants };
