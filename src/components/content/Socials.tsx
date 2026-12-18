import React from "react";
import Link from "next/link";
// react-icons 5.7 dropped SiLinkedin (Simple Icons removed the LinkedIn mark); Font Awesome still ships it.
import { SiGithub } from "react-icons/si";
import { FaLinkedin } from "react-icons/fa";

type Props = {
  size: "sm" | "md" | "lg" | "xl";
};

const SIZE_VARIANTS = {
  sm: 16,
  md: 24,
  lg: 32,
  xl: 48,
};

// The padding widens the hit area to 40px; the negative margin keeps the icon where it was.
const LINK_CLASS =
  "focus-ring -m-2 block rounded-md p-2 text-foreground/70 transition-colors hover:text-primary-500";

export function Socials({ size }: Props) {
  const iconSize = size ? SIZE_VARIANTS[size] : 24;
  return (
    <div className="flex flex-wrap gap-4 justify-center max-w-2xl">
      <div className="w-6 h-6">
        <Link
          href="https://github.com/benWozak"
          target="_blank"
          rel="noopener noreferrer"
          aria-label="GitHub (opens in a new tab)"
          className={LINK_CLASS}
        >
          <SiGithub size={iconSize} aria-hidden="true" />
        </Link>
      </div>
      <div className="w-6 h-6">
        <Link
          href="https://linkedin.com/in/ben-wozak"
          target="_blank"
          rel="noopener noreferrer"
          aria-label="LinkedIn (opens in a new tab)"
          className={LINK_CLASS}
        >
          <FaLinkedin size={iconSize} aria-hidden="true" />
        </Link>
      </div>
    </div>
  );
}
