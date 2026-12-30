"use client";

import React from "react";
import { LuArrowUpRight } from "react-icons/lu";
import Section from "../layout/section";
import {
  AnimatedSection,
  itemVariants,
} from "../layout/section/AnimatedSection";
import { motion } from "motion/react";

interface TimeBlockProps {
  /** First month, as `YYYY-MM`. */
  start: string;
  /** Last month, as `YYYY-MM`. Leave out for a current role. */
  end?: string;
  company: string;
  role: string;
  url: string;
  description: string;
}

const experiences: TimeBlockProps[] = [
  {
    start: "2025-01",
    company: "Cognitive3D",
    role: "Senior Product Engineer",
    url: "https://cognitive3d.com",
    description:
      "A SaaS startup that provides spatial analytics for VR/AR/XR and Robotics through SDK integrations, enabling businesses to visualize user behavior in immersive environments and make data-driven design decisions.",
  },
  {
    start: "2023-11",
    end: "2024-07",
    company: "Flipp Advertising",
    role: "Senior Web Developer",
    url: "https://flippadvertising.com/",
    description:
      "A digital design agency that offers marketing strategies, brand identity and digital solutions.",
  },
  {
    start: "2019-09",
    end: "2023-11",
    company: "chata.ai",
    role: "Team Lead/Frontend Software Engineer",
    url: "https://chata.ai",
    description:
      "A SaaS startup that leverages natural language processing to translate conversational language into precise, executable database queries, trivializing powerful data retrieval for non-technical users.",
  },
  {
    start: "2019-04",
    end: "2019-12",
    company: "KRD Consulting",
    role: "Frontend Developer",
    url: "https://hellokrd.net/",
    description:
      "A specialized consulting firm that provides strategic guidance, operational support, and fundraising expertise to help non-profit organizations optimize their impact, efficiency, and mission-driven goals.",
  },
];

const MONTHS = [
  "Jan",
  "Feb",
  "Mar",
  "Apr",
  "May",
  "Jun",
  "Jul",
  "Aug",
  "Sep",
  "Oct",
  "Nov",
  "Dec",
];

/** `2025-01` → `Jan 2025`. A fixed table, so server and client render the same text. */
function formatMonth(month: string): string {
  const [year, index] = month.split("-");
  return `${MONTHS[Number(index) - 1]} ${year}`;
}

// Variant for the timeline dot with delayed fade-in
const dotVariants = {
  hidden: { opacity: 0 },
  visible: {
    opacity: 1,
    transition: {
      duration: 0.8,
      delay: 1.8,
    },
  },
};

function TimeBlock({
  start,
  end,
  company,
  role,
  url,
  description,
}: TimeBlockProps) {
  return (
    <motion.li
      className='mb-10 ms-6 last:mb-0 lg:mb-14 lg:ms-12'
      variants={itemVariants}
    >
      <motion.div
        className='absolute w-3 h-3 bg-secondary-700 rounded-full mt-1.5 -start-1.5 border border-white dark:border-gray-900 dark:bg-secondary-500'
        variants={dotVariants}
      />
      {/* leading-6 keeps the first line 24px tall, which the dot is centred on */}
      <p className='mb-1 font-mono text-xs leading-6 uppercase tracking-[0.08em] text-secondary-900 dark:text-secondary-500 lg:text-[13px]'>
        <time dateTime={start}>{formatMonth(start)}</time>
        {" – "}
        {end ? <time dateTime={end}>{formatMonth(end)}</time> : "Present"}
      </p>
      <h3 className='text-[1.0625rem] lg:text-lg font-semibold text-gray-900 dark:text-white'>
        <span className='text-primary-700 dark:text-primary-400'>{role}</span>{" "}
        <a
          href={url}
          target='_blank'
          rel='noopener noreferrer'
          className='group/company focus-ring whitespace-nowrap rounded-sm decoration-primary decoration-2 underline-offset-[5px] hover:underline'
        >
          {"@"}
          {company}
          <LuArrowUpRight
            aria-hidden='true'
            className='ml-1 inline-block size-[15px] align-[-1px] opacity-60 transition group-hover/company:-translate-y-0.5 group-hover/company:translate-x-0.5 group-hover/company:opacity-100'
          />
          <span className='sr-only'> (opens in a new tab)</span>
        </a>
      </h3>

      <p className='mt-1.5 max-w-prose text-[0.9375rem] font-normal leading-[1.5625rem] text-gray-600 dark:text-gray-200 lg:mt-2'>
        {description}
      </p>
    </motion.li>
  );
}

export function Experience() {
  return (
    <Section id='experience' title='Professional Experience'>
      <AnimatedSection className='relative border-s border-primary-500 pt-2'>
        <ol>
          {experiences.map((exp) => (
            <TimeBlock key={exp.company} {...exp} />
          ))}
        </ol>
      </AnimatedSection>
    </Section>
  );
}
