import type { Accordion, Section, SectionOptions } from "./accordion";
import { getIsRendered, toggle } from "./toggle";

const HEADINGS = "h1, h2, h3, h4, h5, h6";
// A heading this far from the top of the window or higher is the one being read
const ACTIVE_OFFSET = 80;
const NO_HEADINGS = "No headings on this page";

let section: Section | undefined;

let headings: HTMLElement[] = [];
let links: HTMLAnchorElement[] = [];
let activeIndex = -1;
// The heading last picked from the list, which may sit too near the end of
// the page to scroll up to the top
let clickedIndex = -1;
let frameRequested = false;

/** Scrolls the list, not the page, to bring the active entry into view */
function revealActive(): void {
  const link = links[activeIndex];
  if (!link || !section?.isOpen) return;
  const bodyEl = section.body;
  const top = link.offsetTop;
  const bottom = top + link.offsetHeight;
  const outOfView =
    top < bodyEl.scrollTop ||
    bottom > bodyEl.scrollTop + bodyEl.clientHeight;
  if (outOfView) {
    // Centre it, so scrolling on through the page doesn't hit the edge again
    bodyEl.scrollTop = top - (bodyEl.clientHeight - link.offsetHeight) / 2;
  }
}

function findActive(): number {
  let index = -1;
  for (let i = 0; i < headings.length; i++) {
    if (headings[i].getBoundingClientRect().top > ACTIVE_OFFSET) break;
    index = i;
  }
  if (clickedIndex > index) {
    const top = headings[clickedIndex]?.getBoundingClientRect().top ?? -1;
    if (top >= 0 && top < window.innerHeight) return clickedIndex;
  }
  clickedIndex = -1;
  return index;
}

function setActive(index: number): void {
  if (index === activeIndex) return;
  links[activeIndex]?.removeAttribute("aria-current");
  activeIndex = index;
  links[activeIndex]?.setAttribute("aria-current", "location");
  revealActive();
}

function trackActive(): void {
  // Headings have no position while the raw source is shown
  if (frameRequested || !getIsRendered() || headings.length === 0) return;
  frameRequested = true;
  requestAnimationFrame(() => {
    frameRequested = false;
    setActive(findActive());
  });
}

function headingLevel(heading: HTMLElement): number {
  return Number(heading.tagName.slice(1));
}

function createLink(
  heading: HTMLElement,
  index: number,
  depth: number,
): { li: HTMLLIElement; link: HTMLAnchorElement } {
  const li = document.createElement("li");
  const link = document.createElement("a");
  link.className = "mv-toc-link";
  link.href = `#${encodeURIComponent(heading.id)}`;
  link.style.setProperty("--depth", String(depth));
  link.textContent = heading.textContent?.trim() || heading.id;
  link.title = link.textContent;
  link.addEventListener("click", () => {
    // Show the rendered view so the browser has a heading to scroll to
    if (!getIsRendered()) toggle();
    clickedIndex = index;
    setActive(index);
  });
  li.append(link);
  return { li, link };
}

// --- Public -----------------------------------------------------------------

/**
 * Adds the collapsed "Contents" section above the sidebar's other sections.
 * It stays disabled until a page lists its headings with updateToc.
 */
export function addToc(
  accordion: Accordion,
  options: Pick<SectionOptions, "open" | "onToggle">,
): Section {
  section = accordion.addSection({
    ...options,
    id: "toc",
    label: "Contents",
    icon: "toc",
    first: true,
    onOpen: revealActive,
  });
  section.setEnabled(false, NO_HEADINGS);

  window.addEventListener("scroll", trackActive, { passive: true });
  window.addEventListener("resize", trackActive, { passive: true });
  return section;
}

/** Lists the headings in the rendered markdown, replacing any earlier list */
export function updateToc(container: HTMLElement): void {
  if (!section) return;
  headings = [...container.querySelectorAll<HTMLElement>(HEADINGS)].filter(
    (heading) => heading.id,
  );
  activeIndex = -1;
  clickedIndex = -1;

  section.setEnabled(headings.length > 0, NO_HEADINGS);
  section.count.textContent = headings.length ? String(headings.length) : "";

  const minLevel = Math.min(...headings.map(headingLevel));
  const list = document.createElement("ol");
  list.className = "mv-toc-list";
  links = headings.map((heading, index) => {
    const { li, link } = createLink(
      heading,
      index,
      headingLevel(heading) - minLevel,
    );
    list.append(li);
    return link;
  });

  const { body } = section;
  const scrollTop = body.scrollTop;
  body.replaceChildren(list);
  body.scrollTop = scrollTop;
  trackActive();
}
