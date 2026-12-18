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
            I&apos;m a Software Developer specializing in building modern,
            user-friendly web applications that solve real-world problems. With
            experience working both in-office and remotely across western North
            America, I create scalable solutions that enhance user experience
            and drive business success.
          </p>
          <p className='mb-8 text-[0.9375rem] leading-[1.5625rem] lg:text-base lg:leading-7'>
            Backed by years of industry experience building polished UIs for B2B
            SaaS platforms and high-traffic consumer websites, I help businesses
            turn complex ideas into intuitive, scalable software. Specializing
            in <span className='text-primary-700 dark:text-primary-400 font-bold'>TypeScript</span>{" "}
            and modern frontend technologies like{" "}
            <span className='text-primary-700 dark:text-primary-400 font-bold'>React</span>, I deliver
            clean, responsive interfaces that elevate user experience and drive
            results.
          </p>
        </motion.div>
      </AnimatedSection>
    </Section>
  );
}
