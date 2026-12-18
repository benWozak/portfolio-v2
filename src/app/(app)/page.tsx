import { Hero } from "@/components/layout";
import {
  Projects,
  About,
  Experience,
} from "@/components/content";
import ContactCTA from "@/components/content/contact/ContactCTA";
import { getFeaturedProject } from "@/lib/projects";

export default async function Home() {
  const professional = getFeaturedProject("professional");
  const personal = getFeaturedProject("personal");

  return (
    <article className="flex min-h-screen w-full flex-col items-center justify-center">
      <Hero />
      <About />
      {professional && personal && <Projects professional={professional} personal={personal} />}
      <Experience />
      <ContactCTA />
    </article>
  );
}
