"use client";
import React from "react";
import Section from "../layout/section";
import {
  AnimatedSection,
  itemVariants,
  useSectionInView,
} from "../layout/section/AnimatedSection";
import { motion } from "motion/react";
import { Globe } from "../magicui/globe";

/** Rolls the globe to its pins as the section fades in, not before. */
function AboutGlobe() {
  const inView = useSectionInView();
  return <Globe className='top-0 md:top-4' reveal={inView} />;
}

export function About() {
  return (
    <Section id='about' title='About Me'>
      <AnimatedSection className='mb-4 flex flex-col gap-12 lg:flex-row lg:gap-16'>
        <motion.div className='lg:shrink-0' variants={itemVariants}>
          {/* Sized by width and aspect ratio, not padding, so it shrinks on a 320px screen. */}
          <div className='relative aspect-square w-full max-w-lg overflow-hidden md:aspect-auto md:h-[17rem] lg:h-[25rem] lg:w-96'>
            <AboutGlobe />
          </div>
        </motion.div>
        <motion.div className='max-w-xl' variants={itemVariants}>
          <p className='mb-8 text-[0.9375rem] leading-[1.5625rem] lg:text-base lg:leading-7'>
            In my past life as a chef, there was a universal understanding that
            people eat with their eyes before their mouth. The verdict lands in
            milliseconds, well before the first bite. Software works the same
            way: build the most capable product on the market, and if it looks
            like AI slop, assumptions are made, and nobody stays to find out.
          </p>
          <p className='mb-8 text-[0.9375rem] leading-[1.5625rem] lg:text-base lg:leading-7'>
            So as a{" "}
            <span className='text-primary-700 dark:text-primary-400 font-bold'>
              Product Engineer
            </span>
            , I don&apos;t stop at making it work. I build, modernize and
            optimize large, complex platforms for teams across western North
            America, and my job is to make them feel simple and fast. How it
            looks and feels is part of the dish, never the garnish.
          </p>
        </motion.div>
      </AnimatedSection>
    </Section>
  );
}
