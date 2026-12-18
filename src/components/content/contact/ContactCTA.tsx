import React from "react";
import { AnimatedSection } from "../../layout/section/AnimatedSection";
import { CTAButton } from "@/components/ui";

// type Props = Record<string, never>;

function ContactCTA() {
  return (
    <section className="w-full max-w-5xl px-4 xl:px-0">
      <AnimatedSection>
        <div className="flex flex-col items-center pt-12 pb-16 text-center lg:pt-16 lg:pb-24">
          <h2 className="max-w-[50rem] text-balance font-display text-2xl font-normal tracking-[-0.02em] text-gray-800 dark:text-white lg:text-[2.625rem] lg:leading-[3.25rem]">
            Bring your idea or business to the{" "}
            {/* 3.7:1 on the light background; primary-500 is 2.95:1 there */}
            <span className="text-primary dark:text-primary-500">next level.</span>
          </h2>

          <p className="mt-6 max-w-xl text-[0.9375rem] leading-[1.5625rem] text-gray-600 dark:text-gray-300 lg:text-base lg:leading-7">
            Your vision, expertly developed - from concept to completion.
            Transforming innovative ideas into impactful digital experiences.
          </p>

          <div className="mt-8 inline-flex">
            {/* min-h-11: a 44px touch target at every width */}
            <CTAButton href="/contact" className="min-h-11">
              Get in touch
            </CTAButton>
          </div>
        </div>
      </AnimatedSection>
    </section>
  );
}

export default ContactCTA;
