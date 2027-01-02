// src/components/content/projects/case-study/CaseStudyHero.tsx
// FINAL (design option A, 2026-10-31).
import Link from "next/link";
import { Info } from "lucide-react";
import { Badge } from "@/components/ui/Badge";
import { cn } from "@/lib/utils";
import type { Project } from "@/types";
import { PROJECT_GROUPS } from "../groups";
import { ProjectImage } from "../ProjectImage";

export function CaseStudyHero({ project }: { project: Project }) {
  const group = PROJECT_GROUPS[project.type];
  return (
    <header className="mb-12">
      <div className="mb-4 flex flex-wrap items-center gap-3">
        <Badge status={project.status} />
        <Link
          href={group.href}
          className={cn("focus-ring rounded-sm text-xs font-semibold uppercase tracking-widest", group.accentText)}
        >
          {group.label}
        </Link>
      </div>
      <h1 className="font-display text-[1.75rem] font-normal leading-9 tracking-[-0.02em] lg:text-[2.625rem] lg:leading-[3.25rem]">{project.name}</h1>
      <p className="mt-4 max-w-3xl text-base leading-[1.6875rem] text-gray-600 dark:text-gray-300 lg:text-lg lg:leading-[1.875rem]">{project.description}</p>
      <figure className="mt-8">
        <ProjectImage
          image={project.image}
          sizes="(max-width: 1023px) 100vw, (max-width: 1535px) calc(100vw - 2rem), 1504px"
          priority
          className="w-full rounded-xl shadow-md"
        />
        {project.image.note && (
          <figcaption className="mt-2.5 flex items-start gap-1.5 text-[0.6875rem] leading-[1.5] tracking-[-0.01em] text-gray-500 dark:text-gray-400">
            <Info aria-hidden="true" className="mt-[0.17em] h-[1.15em] w-[1.15em] flex-none" />
            <span>{project.image.note}</span>
          </figcaption>
        )}
      </figure>
    </header>
  );
}
