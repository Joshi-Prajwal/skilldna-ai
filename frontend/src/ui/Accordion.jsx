import { useId, useState } from "react";
import Icon from "./Icon";

/*
 * Questions that open to show their answer (FAQ, plan details). Each header is a real
 * button with aria-expanded. `single` closes the others when one opens.
 * items: [{ id, title, content }]
 */
export default function Accordion({ items, single = false, defaultOpen = [], headingLevel = 3, className = "" }) {
  const base = useId();
  const [open, setOpen] = useState(() => new Set(defaultOpen));
  const Heading = `h${headingLevel}`;

  function toggle(id) {
    setOpen((current) => {
      const next = new Set(single ? [] : current);
      if (current.has(id)) next.delete(id); else next.add(id);
      return next;
    });
  }

  return (
    <div className={`divide-y divide-line rounded-card border border-line bg-surface ${className}`}>
      {items.map((item) => {
        const isOpen = open.has(item.id);
        return (
          <div key={item.id} className="[&:first-child>*>button]:rounded-t-card [&:last-child>*>button]:rounded-b-card">
            <Heading className="m-0">
              <button
                type="button" id={`${base}-h-${item.id}`} aria-expanded={isOpen} aria-controls={`${base}-p-${item.id}`}
                onClick={() => toggle(item.id)}
                className="flex w-full items-center justify-between gap-4 px-5 py-4 text-left font-display text-base font-medium text-ink transition-colors duration-150 hover:bg-paper-dim"
              >
                <span>{item.title}</span>
                <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full border border-line text-ink-soft">
                  <Icon name={isOpen ? "minus" : "plus"} className="h-4 w-4" />
                </span>
              </button>
            </Heading>
            <div id={`${base}-p-${item.id}`} role="region" aria-labelledby={`${base}-h-${item.id}`} hidden={!isOpen}
                 className="reveal px-5 pb-5 text-sm leading-relaxed text-ink-soft">
              {item.content}
            </div>
          </div>
        );
      })}
    </div>
  );
}
