import React from "react";
import Link from "next/link";

interface CTAButtonProps {
  href: string;
  children: React.ReactNode;
  className?: string;
  type?: "primary" | "secondary";
  /** Open in a new tab with rel="noopener noreferrer" and an sr-only hint. */
  external?: boolean;
  /**
   * For a row of buttons: below `sm` each takes an equal share of the row, with
   * less side padding and a 44px height. Below 360px the padding and the label
   * shrink once more, so a 13-character monospace label stays on one line on a
   * 320px screen.
   */
  fill?: boolean;
  /**
   * For a button that shares a narrow column with a link: the side padding stays
   * at 2rem on large screens, and below `sm` the button is 44px tall.
   */
  compact?: boolean;
}

export function CTAButton({
  href,
  children,
  className = "",
  type = "primary",
  external = false,
  fill = false,
  compact = false,
}: CTAButtonProps) {
  const buttonStyles =
    type === "primary"
      ? `
      bg-primary-700 text-primary-foreground
      border border-transparent
      after:bg-secondary-900
      transition-colors duration-300
      hover:border-secondary-900
    `
      : `
      bg-transparent border border-neutral-800 text-neutral-800
      dark:border-neutral-200 dark:text-neutral-200
      after:bg-secondary-900
      transition-colors duration-300
      hover:border-transparent
    `;

  // The transparent border on the primary type matches the secondary's 1px
  // border, so the two are the same height side by side or stacked. The hover
  // sweep stops at the padding edge, so the border takes its colour on hover.
  const spanPadding = compact
    ? "px-6 py-2.5 sm:px-8 sm:py-2"
    : fill
      ? "px-2 py-2.5 min-[360px]:px-3 sm:px-8 sm:py-2 lg:px-16"
      : "px-8 py-2 lg:px-16";

  return (
    <Link
      href={href}
      {...(external ? { target: "_blank", rel: "noopener noreferrer" } : {})}
      className={`
        group font-semibold focus-ring
        relative flex justify-center items-center rounded-md
        overflow-hidden cursor-pointer
        after:content-["_"] after:absolute after:h-full
        after:w-0 after:right-0
        after:transition-all after:duration-300 after:ease-in-out
        after:z-10
        hover:after:right-auto hover:after:left-0 hover:after:w-full
        ${buttonStyles}
        ${fill ? "flex-1 sm:flex-none" : ""}
        ${className}
      `}
    >
      <span
        className={`
        relative w-full text-center transition-all duration-300
        hover:text-primary-foreground z-20
        text-sm leading-6 min-[360px]:text-[0.9375rem] lg:text-base lg:leading-7
        ${spanPadding}
        `}
      >
        {children}
        {external && <span className="sr-only"> (opens in a new tab)</span>}
      </span>
    </Link>
  );
}
