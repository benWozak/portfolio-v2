import Link from "next/link";
import { LuArrowRight } from "react-icons/lu";
import { Badge } from "@/components/ui/Badge";
import { CTAButton } from "@/components/ui/CTAButton";
import { cn } from "@/lib/utils";
import type { Project } from "@/types";
import { PROJECT_GROUPS } from "./groups";
import { ProjectImage } from "./ProjectImage";

interface Props {
  project: Project;
  /** Put the image on the right at `lg`. DOM order is unchanged so mobile always stacks image-then-text. */
  reverse?: boolean;
}

export function ProjectRow({ project, reverse = false }: Props) {
  const group = PROJECT_GROUPS[project.type];
  const href = `/projects/${project.slug}`;
  return (
    <article className="group/row grid grid-cols-1 items-center gap-6 lg:grid-cols-5 lg:gap-10">
      <div
        className={cn(
          "group/image relative overflow-hidden rounded-lg bg-secondary-bg shadow-sm lg:col-span-3",
          reverse && "lg:order-last",
        )}
      >
        <ProjectImage
          image={project.image}
          sizes="(max-width: 1023px) 100vw, 600px"
          className="h-full w-full object-cover transition-transform duration-500 ease-[cubic-bezier(0.25,0.1,0.25,1)] motion-safe:group-hover/image:scale-[1.03]"
        />
        {/* A second way in for pointer and touch. The keyboard and screen readers get the name and the button, not three links to one page. */}
        <Link
          href={href}
          tabIndex={-1}
          aria-hidden="true"
          data-image-link=""
          className="absolute inset-0"
        />
      </div>
      <div className="flex flex-col gap-4 lg:col-span-2">
        <p className={cn("font-mono text-xs font-medium uppercase tracking-[0.14em]", group.accentText)}>{group.label}</p>
        <div className="flex flex-wrap items-center gap-3">
          <h3 className="font-display text-xl font-normal tracking-[-0.015em] lg:text-[1.625rem] lg:leading-9">
            <Link
              href={href}
              className="focus-ring rounded-sm decoration-primary decoration-2 underline-offset-[6px] hover:underline group-has-[[data-image-link]:hover]/row:underline"
            >
              {project.name}
            </Link>
          </h3>
          <Badge status={project.status} />
        </div>
        <p className="text-[0.9375rem] leading-[1.5625rem] text-gray-700 dark:text-gray-200 lg:text-base lg:leading-7">{project.description}</p>
        <div className="mt-2 flex flex-wrap items-center gap-x-6 gap-y-3">
          <CTAButton href={href} compact>
            View project<span className="sr-only"> {project.name}</span>
          </CTAButton>
          <Link
            href={group.href}
            className="group/all focus-ring inline-flex items-center gap-1.5 rounded-sm py-2.5 text-[0.9375rem] font-semibold decoration-primary decoration-2 underline-offset-[5px] hover:underline"
          >
            {group.allLabel}
            <LuArrowRight
              aria-hidden="true"
              className="size-4 transition-transform group-hover/all:translate-x-[3px]"
            />
          </Link>
        </div>
      </div>
    </article>
  );
}
