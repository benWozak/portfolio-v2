// The code that Source reveal uncovers: a curated snippet of this site's own
// Hero and Home components. It is decoration, not read from the real files,
// so it does not change when they do.

export const SOURCE_LINES: readonly string[] = [
  '"use client";',
  "",
  'import { motion } from "motion/react";',
  'import { CTAButton } from "../../ui";',
  'import { TechOrbit } from "./TechOrbit";',
  "",
  "const containerVariants = {",
  "  hidden: { opacity: 0 },",
  "  visible: {",
  "    opacity: 1,",
  "    transition: { staggerChildren: 0.1 },",
  "  },",
  "};",
  "",
  "export function Hero() {",
  "  return (",
  "    <motion.section",
  "      variants={containerVariants}",
  '      initial="hidden"',
  '      animate="visible"',
  "    >",
  "      <motion.h1 variants={itemVariants}>",
  "        <span>Your Vision</span>",
  "        Expertly Developed",
  "      </motion.h1>",
  '      <CTAButton href="/contact">',
  "        Get in Touch",
  "      </CTAButton>",
  "      <TechOrbit />",
  "    </motion.section>",
  "  );",
  "}",
  "",
  "export default async function Home() {",
  '  const pro = getFeaturedProject("professional");',
  '  const personal = getFeaturedProject("personal");',
  "  return (",
  "    <article>",
  "      <Hero />",
  "      <About />",
  "      <Experience />",
  "      <ContactCTA />",
  "    </article>",
  "  );",
  "}",
  "",
];

export type TokenKind = "keyword" | "string" | "plain";

export interface Token {
  text: string;
  kind: TokenKind;
}

const KEYWORD = /^(import|from|export|function|const|return|default|async|await)$/;
// Splits on runs of whitespace, double-quoted strings and runs of punctuation,
// keeping each of them as its own token.
const BOUNDARY = /(\s+|"[^"]*"|[{}()<>=;,./]+)/;

/** Splits a line into coloured pieces. Joining the pieces gives the line back. */
export function tokenize(line: string): Token[] {
  return line
    .split(BOUNDARY)
    .filter((text) => text !== "")
    .map(
      (text): Token => ({
        text,
        kind: KEYWORD.test(text) ? "keyword" : text.startsWith('"') ? "string" : "plain",
      })
    );
}
