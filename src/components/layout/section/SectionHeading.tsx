"use client";
import React from "react";
import { AnimatedSection, itemVariants } from "./AnimatedSection";
import { motion } from "motion/react";

interface SectionHeadingProps {
  title: string;
  /** `h2` inside page sections (default); `h1` when the heading titles the page. */
  as?: "h1" | "h2";
}

export function SectionHeading({ title, as = "h2" }: SectionHeadingProps) {
  const Tag = as;
  return (
    <AnimatedSection>
      <motion.div
        className="relative mb-8 flex gap-4 items-center"
        variants={itemVariants}
      >
        <div className="w-8 lg:w-16 h-0.5 lg:h-1 rounded-full bg-primary"></div>
        <Tag className="inline-block font-display text-sm font-normal leading-8 py-2 lg:px-4 lg:text-lg lg:leading-8 uppercase tracking-[0.08em]">
          {title}
        </Tag>
      </motion.div>
    </AnimatedSection>
  );
}
