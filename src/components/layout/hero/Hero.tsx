"use client";

import React from "react";
import { motion } from "motion/react";
import { CTAButton } from "@/components/ui";
import { itemVariants } from "../section/AnimatedSection";
import { TechOrbit } from "./TechOrbit";

// type Props = Record<string, never>;

const containerVariants = {
  hidden: { opacity: 0 },
  visible: {
    opacity: 1,
    transition: {
      duration: 1,
      staggerChildren: 0.1,
      delayChildren: 0.2,
    },
  },
};

export function Hero() {
  return (
    <motion.section
      variants={containerVariants}
      initial='hidden'
      animate='visible'
      className='relative h-auto w-full max-w-screen-xl flex flex-col px-4 sm:px-6 lg:px-8 mb-16 mx-auto mt-36 lg:my-32 lg:h-[32rem] lg:flex-row lg:items-center'
    >
      <div className='w-full'>
        <motion.p
          variants={itemVariants}
          className='mb-4 lg:mb-[22px] flex items-center gap-3 font-mono text-xs lg:text-[13px] font-medium leading-none uppercase tracking-[0.14em] text-foreground/75'
        >
          <span
            aria-hidden='true'
            className='h-0.5 w-8 rounded-full bg-primary'
          />
          Full-stack product engineer
        </motion.p>
        <motion.h1
          variants={itemVariants}
          className='font-display text-[clamp(2.25rem,11vw,2.5rem)] font-normal leading-[1.15] tracking-[-0.025em] text-gray-800 dark:text-white md:text-5xl md:leading-[1.15] lg:text-[4rem] lg:leading-[4.5rem]'
        >
          Every layer
          <br />
          {/* 3.7:1 on the light background; primary-500 is 2.95:1 there */}
          <span className='text-primary dark:text-primary-500'>
            is user-facing.
          </span>
        </motion.h1>
        <motion.p
          variants={itemVariants}
          className='my-8 max-w-xl text-base leading-[1.6875rem] lg:text-lg lg:leading-[1.875rem] text-pretty text-gray-600 dark:text-gray-300'
        >
          I build and modernize products from schema to viewport, because users
          feel all of it.
        </motion.p>

        <motion.div
          className='mb-6 lg:my-10 flex gap-4'
          variants={itemVariants}
        >
          <CTAButton href='#projects' fill>
            View projects
          </CTAButton>
          <CTAButton type='secondary' href='/contact' fill>
            Get in touch
          </CTAButton>
        </motion.div>
      </div>

      <motion.div
        variants={itemVariants}
        className='flex items-center justify-center w-full h-[19rem] sm:h-96 lg:w-2/3'
      >
        <TechOrbit />
      </motion.div>
    </motion.section>
  );
}
