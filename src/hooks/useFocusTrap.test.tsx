import { fireEvent, render, screen } from "@testing-library/react";
import { useRef, type ReactNode } from "react";
import { useFocusTrap } from "./useFocusTrap";

function Trap() {
  const ref = useRef<HTMLDivElement>(null);
  useFocusTrap(ref, true, () => {});
  return (
    <div ref={ref}>
      <input aria-label="Name" />
      <input type="hidden" name="token" />
      <textarea aria-label="Message" />
      <button type="button">Send</button>
      <button type="button" disabled>
        Skipped
      </button>
    </div>
  );
}

function MixedTrap({ children }: { children: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  useFocusTrap(ref, true, () => {});
  return (
    <div ref={ref}>
      <button type="button">First</button>
      <button type="button">Last</button>
      {/* After the last real control, so a wrongly accepted candidate would
          become the "last" item and break the wrap. */}
      {children}
    </div>
  );
}

const tab = (shiftKey = false) =>
  fireEvent.keyDown(document, { key: "Tab", shiftKey });

describe("useFocusTrap", () => {
  it("treats inputs and textareas as focusable, wrapping from first to last", () => {
    render(<Trap />);
    screen.getByLabelText("Name").focus();
    tab(true);
    expect(screen.getByRole("button", { name: "Send" })).toHaveFocus();
  });

  it("wraps from the last focusable back to the first input", () => {
    render(<Trap />);
    screen.getByRole("button", { name: "Send" }).focus();
    tab();
    expect(screen.getByLabelText("Name")).toHaveFocus();
  });

  it("skips an input with tabindex=-1", () => {
    render(
      <MixedTrap>
        <input aria-label="Skip me" tabIndex={-1} />
      </MixedTrap>,
    );
    screen.getByRole("button", { name: "First" }).focus();
    tab(true);
    expect(screen.getByRole("button", { name: "Last" })).toHaveFocus();
    tab();
    expect(screen.getByRole("button", { name: "First" })).toHaveFocus();
  });

  it("skips an input inside a [hidden] ancestor", () => {
    render(
      <MixedTrap>
        <div hidden>
          <input aria-label="Hidden input" />
        </div>
      </MixedTrap>,
    );
    const last = screen.getByRole("button", { name: "Last" });
    last.focus();
    tab();
    expect(screen.getByRole("button", { name: "First" })).toHaveFocus();
    screen.getByRole("button", { name: "First" }).focus();
    tab(true);
    expect(last).toHaveFocus();
  });

  it("skips an input inside an [inert] ancestor", () => {
    render(
      <MixedTrap>
        <div inert>
          <button type="button">Inert button</button>
        </div>
      </MixedTrap>,
    );
    screen.getByRole("button", { name: "Last" }).focus();
    tab();
    expect(screen.getByRole("button", { name: "First" })).toHaveFocus();
  });

  it("skips an element hidden with display:none when there is no layout (jsdom)", () => {
    render(
      <MixedTrap>
        <div style={{ display: "none" }}>
          <input aria-label="Display none" />
        </div>
      </MixedTrap>,
    );
    screen.getByRole("button", { name: "Last" }).focus();
    tab();
    expect(screen.getByRole("button", { name: "First" })).toHaveFocus();
  });

  describe("with layout", () => {
    afterEach(() => vi.restoreAllMocks());

    it("skips an element that checkVisibility reports as invisible", () => {
      vi.spyOn(HTMLElement.prototype, "getClientRects").mockImplementation(
        () => [{}] as unknown as DOMRectList,
      );
      const proto = HTMLElement.prototype as unknown as {
        checkVisibility?: (o?: unknown) => boolean;
      };
      proto.checkVisibility = function (this: HTMLElement) {
        return this.getAttribute("aria-label") !== "Invisible";
      };
      try {
        render(
          <MixedTrap>
            <input aria-label="Invisible" />
          </MixedTrap>,
        );
        screen.getByRole("button", { name: "Last" }).focus();
        tab();
        expect(screen.getByRole("button", { name: "First" })).toHaveFocus();
      } finally {
        delete proto.checkVisibility;
      }
    });

    it("skips an element that has no client rects, but keeps rendered ones", () => {
      // Pretend the browser has layout: everything is rendered except the
      // element labelled "No box".
      vi.spyOn(HTMLElement.prototype, "getClientRects").mockImplementation(
        function (this: HTMLElement) {
          return (this.getAttribute("aria-label") === "No box"
            ? []
            : [{}]) as unknown as DOMRectList;
        },
      );
      render(
        <MixedTrap>
          <input aria-label="No box" />
        </MixedTrap>,
      );
      screen.getByRole("button", { name: "Last" }).focus();
      tab();
      expect(screen.getByRole("button", { name: "First" })).toHaveFocus();
    });
  });
});

describe("useFocusTrap: background", () => {
  function Inner({
    containerRef,
    active,
  }: {
    containerRef: React.RefObject<HTMLElement | null>;
    active: boolean;
  }) {
    useFocusTrap(containerRef, active, () => {});
    return <button type="button">Close</button>;
  }

  function Page({ open }: { open: boolean }) {
    const ref = useRef<HTMLDivElement>(null);
    return (
      <div id="app">
        <div data-testid="was-inert" inert />
        <header data-testid="header">
          <button type="button">Opener</button>
          <div ref={ref} data-testid="dialog">
            <Inner containerRef={ref} active={open} />
          </div>
          <nav data-testid="header-nav">Nav</nav>
        </header>
        <main data-testid="main">Main</main>
      </div>
    );
  }

  it("makes everything outside the dialog inert while open, and restores it on close", () => {
    const { rerender } = render(<Page open={false} />);
    expect(screen.getByTestId("main")).not.toHaveAttribute("inert");

    rerender(<Page open />);
    expect(screen.getByTestId("main")).toHaveAttribute("inert");
    expect(screen.getByTestId("header-nav")).toHaveAttribute("inert");
    expect(screen.getByRole("button", { name: "Opener" })).toHaveAttribute(
      "inert",
    );
    // The dialog and its ancestors stay interactive.
    expect(screen.getByTestId("dialog")).not.toHaveAttribute("inert");
    expect(screen.getByTestId("header")).not.toHaveAttribute("inert");
    expect(
      screen.getByRole("button", { name: "Close" }).closest("[inert]"),
    ).toBeNull();

    rerender(<Page open={false} />);
    expect(screen.getByTestId("main")).not.toHaveAttribute("inert");
    expect(screen.getByRole("button", { name: "Opener" })).not.toHaveAttribute(
      "inert",
    );
  });

  it("leaves an element that was already inert inert after closing", () => {
    const { rerender } = render(<Page open />);
    rerender(<Page open={false} />);
    expect(screen.getByTestId("was-inert")).toHaveAttribute("inert");
  });

  it("releases the background when the dialog unmounts", () => {
    const { unmount } = render(<Page open />);
    expect(screen.getByTestId("main")).toHaveAttribute("inert");
    const main = screen.getByTestId("main");
    unmount();
    expect(main).not.toHaveAttribute("inert");
  });
});

describe("useFocusTrap: overlay wrapper", () => {
  function Overlay({ open }: { open: boolean }) {
    const overlayRef = useRef<HTMLDivElement>(null);
    const panelRef = useRef<HTMLDivElement>(null);
    useFocusTrap(panelRef, open, () => {}, { overlayRef });
    return (
      <div>
        <main data-testid="main">Main</main>
        <div ref={overlayRef} data-testid="overlay">
          <div data-testid="backdrop" aria-hidden="true" />
          <div ref={panelRef} role="dialog" data-testid="panel">
            <button type="button">Close</button>
          </div>
        </div>
      </div>
    );
  }

  it("keeps the backdrop beside the panel clickable while the rest of the page is inert", () => {
    render(<Overlay open />);
    expect(screen.getByTestId("main")).toHaveAttribute("inert");
    expect(screen.getByTestId("backdrop")).not.toHaveAttribute("inert");
    expect(screen.getByTestId("panel")).not.toHaveAttribute("inert");
    expect(screen.getByTestId("overlay")).not.toHaveAttribute("inert");
  });

  it("restores everything it changed on close", () => {
    const { rerender } = render(<Overlay open />);
    rerender(<Overlay open={false} />);
    expect(document.querySelector("[inert]")).toBeNull();
  });
});
