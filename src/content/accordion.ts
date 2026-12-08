import { icon, type IconName } from "./icons";

export interface SectionOptions {
  id: string;
  /** Names the section; shown in the header unless a title is given */
  label: string;
  icon: IconName;
  /** Shown in the header in place of the label, e.g. a link */
  title?: HTMLElement;
  /** Buttons at the end of the header row */
  actions?: HTMLElement[];
  /** Becomes the section's scrolling body; it may already hold content */
  body?: HTMLElement;
  /** Called after the section opens */
  onOpen?: () => void;
  /** Open to start with */
  open?: boolean;
  /** Called when the person opens or closes the section */
  onToggle?: (open: boolean) => void;
  /** Place above the sections already added */
  first?: boolean;
}

export interface Section {
  readonly element: HTMLElement;
  readonly body: HTMLElement;
  /** A badge beside the label, empty unless filled in */
  readonly count: HTMLElement;
  /** Whether the section is showing open, which a disabled one never is */
  readonly isOpen: boolean;
  /** Opens or closes the section, or a disabled one once it's enabled */
  setOpen(open: boolean): void;
  /**
   * A disabled section stays in place, greyed out and closed, so the sidebar
   * keeps its shape on pages with nothing to show in it
   */
  setEnabled(enabled: boolean, reason?: string): void;
}

/**
 * Collapsible sidebar sections that share its height. Each opens and closes
 * on its own. Open sections fit their content when there's room; when there
 * isn't, they split the height, and a section that needs less than its share
 * gives the rest to the others.
 */
export class Accordion {
  readonly element: HTMLElement;
  private readonly sections: SectionImpl[] = [];

  constructor() {
    this.element = document.createElement("div");
    this.element.className = "mv-accordion";
  }

  addSection(options: SectionOptions): Section {
    const section = new SectionImpl(options);
    if (options.first) {
      this.sections.unshift(section);
      this.element.prepend(section.element);
    } else {
      this.sections.push(section);
      this.element.append(section.element);
    }
    return section;
  }
}

class SectionImpl implements Section {
  readonly element: HTMLElement;
  readonly body: HTMLElement;
  readonly count: HTMLElement;
  private readonly header: HTMLElement;
  private readonly button: HTMLButtonElement;
  private readonly onOpen?: () => void;
  // Open as chosen, which disabling the section hides but doesn't forget
  private wantsOpen = false;

  constructor(options: SectionOptions) {
    this.onOpen = options.onOpen;

    this.element = document.createElement("section");
    this.element.className = "mv-section";
    this.element.setAttribute("aria-label", options.label);

    this.body = options.body ?? document.createElement("div");
    this.body.classList.add("mv-section-body");
    this.body.id = `mv-section-${options.id}`;

    // The row can hold links and buttons of its own, so the toggle button is
    // just the chevron; clicks anywhere else on the row toggle too
    this.button = document.createElement("button");
    this.button.type = "button";
    this.button.className = "mv-section-toggle";
    this.button.setAttribute("aria-controls", this.body.id);
    this.button.setAttribute("aria-label", options.label);
    this.button.append(icon("chevron"));

    let title = options.title;
    if (!title) {
      title = document.createElement("span");
      title.textContent = options.label;
    }
    title.classList.add("mv-section-title");
    this.count = document.createElement("span");
    this.count.className = "mv-section-count";

    const header = document.createElement("div");
    this.header = header;
    header.className = "mv-section-header";
    header.append(
      this.button,
      icon(options.icon),
      title,
      this.count,
      ...(options.actions ?? []),
    );
    header.addEventListener("click", (event) => {
      if (this.button.disabled) return;
      const control = (event.target as Element).closest("a, button");
      if (control && control !== this.button) return;
      this.setOpen(!this.isOpen);
      options.onToggle?.(this.isOpen);
    });

    this.element.append(header, this.body);
    this.setOpen(options.open ?? false);
    this.trackContentHeight();
  }

  get isOpen(): boolean {
    return this.element.classList.contains("mv-section-open");
  }

  setOpen(open: boolean): void {
    this.wantsOpen = open;
    this.show(open && !this.button.disabled);
  }

  private show(open: boolean): void {
    const changed = open !== this.isOpen;
    this.element.classList.toggle("mv-section-open", open);
    this.button.setAttribute("aria-expanded", String(open));
    if (open && changed) this.afterGrowing(() => this.onOpen?.());
  }

  /** Runs once the section has grown to its open height */
  private afterGrowing(callback: () => void): void {
    const style = getComputedStyle(this.element);
    const animated =
      style.display !== "none" &&
      style.transitionDuration.split(",").some((d) => parseFloat(d) > 0);
    if (!animated) {
      callback();
      return;
    }
    const onEnd = (event: TransitionEvent): void => {
      if (event.target !== this.element || event.propertyName !== "flex-grow") {
        return;
      }
      this.element.removeEventListener("transitionend", onEnd);
      this.element.removeEventListener("transitioncancel", onEnd);
      if (event.type === "transitionend" && this.isOpen) callback();
    };
    this.element.addEventListener("transitionend", onEnd);
    // Closed again before it finished
    this.element.addEventListener("transitioncancel", onEnd);
  }

  setEnabled(enabled: boolean, reason = ""): void {
    this.element.classList.toggle("mv-section-disabled", !enabled);
    this.button.disabled = !enabled;
    this.header.title = enabled ? "" : reason;
    this.show(enabled && this.wantsOpen);
  }

  /**
   * Keeps --mv-section-content at the height of the body's content, which
   * caps how tall the section grows. The body itself can't be measured: it
   * stretches to fill the section.
   */
  private trackContentHeight(): void {
    const measure = (): void => {
      let height = 0;
      for (const child of this.body.children) {
        height += (child as HTMLElement).offsetHeight;
      }
      this.element.style.setProperty("--mv-section-content", `${height}px`);
    };
    const resizes = new ResizeObserver(measure);
    const observeChildren = (): void => {
      resizes.disconnect();
      for (const child of this.body.children) resizes.observe(child);
      measure();
    };
    // Sections replace their content wholesale when it changes
    new MutationObserver(observeChildren).observe(this.body, {
      childList: true,
    });
    observeChildren();
  }
}
