import { useState } from "react";
import SourceCard from "../../ui/SourceCard";
import { SOURCE_ORDER, sourceMeta } from "../../lib/sources";

const ABOUT = {
  resume: {
    says: "What you claim about yourself.",
    reads: "Skill names in your PDF, and how you use them: in a list, in a project, over how many years.",
    ignores: "A resume alone stays a claim, however confidently it is written.",
  },
  github: {
    says: "What your public code shows.",
    reads: "The main language of each public repository you did not fork. Five or more repositories also count for Git.",
    ignores: "Private repositories and the code itself. We do not check that the username is yours.",
  },
  linkedin: {
    says: "What others can see on your profile.",
    reads: "The Skills section of a profile PDF or screenshot that also shows your name. Connections count slightly for communication.",
    ignores: "Everything outside those two places.",
  },
  certificate: {
    says: "What you have completed.",
    reads: "Skills named on certificates that carry your name. PDFs or images, up to ten at once.",
    ignores: "Certificates with another name, and images too unclear to read.",
  },
};

export default function SourcesSection() {
  const [open, setOpen] = useState(null);
  // level while closed; once one is open the others keep their own height
  return (
    <div className={`mt-10 grid gap-4 sm:grid-cols-2 lg:grid-cols-4 ${open ? "items-start" : ""}`}>
      {SOURCE_ORDER.map((source) => {
        const meta = sourceMeta(source);
        const about = ABOUT[source];
        const isOpen = open === source;
        return (
          <SourceCard key={source} source={source} description={about.says} badge={`Up to ${meta.max} points`}
                      expanded={isOpen} addLabel={`More about ${meta.label}`} onAdd={() => setOpen(isOpen ? null : source)}>
            {isOpen && (
              <dl className="reveal space-y-2 text-sm text-ink">
                <div><dt className="font-medium">We read</dt><dd className="text-ink-soft">{about.reads}</dd></div>
                <div><dt className="font-medium">Limits</dt><dd className="text-ink-soft">{about.ignores}</dd></div>
              </dl>
            )}
          </SourceCard>
        );
      })}
    </div>
  );
}
