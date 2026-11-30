import { applyOrder, planMove, sortRows } from "./reorder";

/** Rows created in the order of their `n`, so ties sort by `n`. */
const row = (id: string, sort_order: number, n = 1) => ({
  id,
  sort_order,
  created_at: `2026-01-${String(n).padStart(2, "0")}`,
});

/** The ids in list order after a move. */
function moved(
  rows: ReturnType<typeof row>[],
  index: number,
  direction: "up" | "down",
) {
  return applyOrder(rows, planMove(rows, rows[index], direction)).map(
    (r) => r.id,
  );
}

describe("planMove", () => {
  const distinct = [row("a", 1, 1), row("b", 2, 2), row("c", 5, 3)];

  it("swaps the two sort_order values when every value is different", () => {
    expect(planMove(distinct, distinct[0], "down")).toEqual([
      { id: "a", sort_order: 2, was: 1 },
      { id: "b", sort_order: 1, was: 2 },
    ]);
    expect(planMove(distinct, distinct[2], "up")).toEqual([
      { id: "b", sort_order: 5, was: 2 },
      { id: "c", sort_order: 2, was: 5 },
    ]);
  });

  it("changes nothing at the ends of the list or for an unknown row", () => {
    expect(planMove(distinct, distinct[0], "up")).toEqual([]);
    expect(planMove(distinct, distinct[2], "down")).toEqual([]);
    expect(planMove(distinct, row("zz", 0), "up")).toEqual([]);
  });

  describe("three rows that share a sort_order", () => {
    const tied = [row("a", 0, 1), row("b", 0, 2), row("c", 0, 3)];

    it("renumbers to 10, 20, 30 and moves the first row down", () => {
      expect(planMove(tied, tied[0], "down")).toEqual([
        { id: "a", sort_order: 20, was: 0 },
        { id: "b", sort_order: 10, was: 0 },
        { id: "c", sort_order: 30, was: 0 },
      ]);
      expect(moved(tied, 0, "down")).toEqual(["b", "a", "c"]);
    });

    it("moves the last row up", () => {
      expect(moved(tied, 2, "up")).toEqual(["a", "c", "b"]);
    });

    it("moves the middle row either way", () => {
      expect(moved(tied, 1, "up")).toEqual(["b", "a", "c"]);
      expect(moved(tied, 1, "down")).toEqual(["a", "c", "b"]);
    });

    it("moves the first row up and the last row down: nothing to do", () => {
      expect(planMove(tied, tied[0], "up")).toEqual([]);
      expect(planMove(tied, tied[2], "down")).toEqual([]);
    });

    it("leaves every value distinct, so a second move works too", () => {
      const first = applyOrder(tied, planMove(tied, tied[0], "down"));
      expect(new Set(first.map((r) => r.sort_order)).size).toBe(3);
      expect(moved(first, 1, "down")).toEqual(["b", "c", "a"]);
    });
  });

  it("renumbers when a tie is further down the list", () => {
    const rows = [
      row("a", 1, 1),
      row("b", 2, 2),
      row("c", 2, 3),
      row("d", 2, 4),
    ];
    const changes = planMove(rows, rows[3], "up");
    expect(moved(rows, 3, "up")).toEqual(["a", "b", "d", "c"]);
    expect(changes.every((c) => c.sort_order % 10 === 0)).toBe(true);
  });

  it("costs one write per row on a first move among N tied rows, and none for rows already in place", () => {
    // Every row holds 0, so every row gets a new number: N writes.
    const tied = Array.from({ length: 6 }, (_, i) => row(`t${i}`, 0, i + 1));
    expect(planMove(tied, tied[0], "down")).toHaveLength(6);
    // The row that already holds its new number is left alone.
    const partly = [
      row("a", 10, 1),
      row("b", 20, 2),
      row("c", 20, 3),
      row("d", 40, 4),
    ];
    const changes = planMove(partly, partly[0], "down");
    expect(changes.map((c) => c.id)).toEqual(["a", "b", "c"]);
    expect(changes.find((c) => c.id === "d")).toBeUndefined();
  });

  it("never lists a row whose value does not change", () => {
    const rows = [row("a", 10, 1), row("b", 20, 2), row("c", 20, 3)];
    const changes = planMove(rows, rows[0], "down");
    expect(changes.length).toBeGreaterThan(0);
    for (const c of changes) expect(c.sort_order).not.toBe(c.was);
    expect(moved(rows, 0, "down")).toEqual(["b", "a", "c"]);
  });
});

describe("planMove within a filtered view", () => {
  // Waterfalls: a, c, e. Trails: b, d, f. All tied at 0, global order a-f.
  const all = ["a", "b", "c", "d", "e", "f"].map((id, i) => row(id, 0, i + 1));
  const waterfalls = all.filter((r) => ["a", "c", "e"].includes(r.id));

  it("renumbers the whole list, so rows outside the view keep their order", () => {
    const changes = planMove(waterfalls, waterfalls[2], "up", all);
    const after = applyOrder(all, changes).map((r) => r.id);
    // e and c traded places; b, d, f stay in the same order, f still last.
    expect(after).toEqual(["a", "b", "e", "d", "c", "f"]);
    expect(after.filter((id) => ["b", "d", "f"].includes(id))).toEqual([
      "b",
      "d",
      "f",
    ]);
    expect(changes.map((c) => c.id).sort()).toEqual([
      "a",
      "b",
      "c",
      "d",
      "e",
      "f",
    ]);
  });

  it("moves down within the view the same way", () => {
    const changes = planMove(waterfalls, waterfalls[0], "down", all);
    expect(applyOrder(all, changes).map((r) => r.id)).toEqual([
      "c",
      "b",
      "a",
      "d",
      "e",
      "f",
    ]);
  });

  it("swaps only the two rows when there are no ties anywhere", () => {
    const distinct = all.map((r, i) => ({ ...r, sort_order: i + 1 }));
    const view = distinct.filter((r) => ["a", "c", "e"].includes(r.id));
    expect(planMove(view, view[2], "up", distinct)).toEqual([
      { id: "c", sort_order: 5, was: 3 },
      { id: "e", sort_order: 3, was: 5 },
    ]);
  });

  it("finds a tie that only exists outside the view", () => {
    const mixed = [
      row("a", 1, 1),
      row("b", 2, 2),
      row("c", 3, 3),
      row("d", 3, 4),
    ];
    const view = [mixed[0], mixed[2]];
    const changes = planMove(view, view[1], "up", mixed);
    expect(applyOrder(mixed, changes).map((r) => r.id)).toEqual([
      "c",
      "b",
      "a",
      "d",
    ]);
  });

  it("does nothing at the ends of the view or for a row outside the list", () => {
    expect(planMove(waterfalls, waterfalls[0], "up", all)).toEqual([]);
    expect(planMove(waterfalls, row("zz", 0), "up", all)).toEqual([]);
  });
});

describe("applyOrder", () => {
  it("sets the new values and returns the rows in list order", () => {
    const rows = [row("a", 1, 1), row("b", 2, 2)];
    const out = applyOrder(rows, [
      { id: "a", sort_order: 2, was: 1 },
      { id: "b", sort_order: 1, was: 2 },
    ]);
    expect(out.map((r) => [r.id, r.sort_order])).toEqual([
      ["b", 1],
      ["a", 2],
    ]);
  });

  it("ignores changes for rows that are no longer in the list", () => {
    const rows = [row("a", 1)];
    expect(applyOrder(rows, [{ id: "gone", sort_order: 9, was: 1 }])).toEqual(
      rows,
    );
  });
});

describe("sortRows", () => {
  it("sorts by sort_order then created_at", () => {
    const rows = [row("b", 1, 2), row("a", 1, 1), row("c", 0, 3)];
    expect(sortRows(rows).map((r) => r.id)).toEqual(["c", "a", "b"]);
  });
});
