import { beforeEach, describe, expect, test } from "vitest";
import { fakeNative, type FakeNative } from "@test/native";
import { answerCard, dueCards } from "@/data/guides";
import { fillSample } from "@/sample/fill";
import { nextReview } from "./review";

describe("a review question", () => {
  test("moves up a box when right, and waits twice as long each time", () => {
    const due = [0, 1, 2, 3, 4].map((box) => nextReview(box, true, "2026-12-09"));
    expect(due).toEqual([
      { box: 1, due: "2026-12-11" },
      { box: 2, due: "2026-12-13" },
      { box: 3, due: "2026-12-17" },
      { box: 4, due: "2026-12-25" },
      { box: 5, due: "2027-01-10" },
    ]);
  });

  test("stays in the last box when right again", () => {
    expect(nextReview(5, true, "2026-12-09")).toEqual({ box: 5, due: "2027-01-10" });
  });

  test("goes back to the first box when wrong, due the next day", () => {
    expect(nextReview(4, false, "2026-12-31")).toEqual({ box: 0, due: "2027-01-01" });
  });
});

describe("a guide’s questions", () => {
  let app: FakeNative;
  beforeEach(async () => {
    app = await fakeNative();
    await fillSample(app.db);
  });

  const due = async (today: string) => (await dueCards(app.db, "Terraform", today)).map((c) => c.id);

  test("are asked from the day they are due", async () => {
    expect(await due("2026-12-08")).toEqual([]);
    expect(await due("2026-12-09")).toEqual(["Terraform-card-0", "Terraform-card-1", "Terraform-card-2"]);
  });

  test("wait longer after a right answer and come back the next day after a wrong one", async () => {
    await answerCard(app, "Terraform-card-0", true);
    await answerCard(app, "Terraform-card-1", false);
    expect(await due("2026-12-10")).toEqual(["Terraform-card-2", "Terraform-card-1"]);
    expect(await due("2026-12-11")).toContain("Terraform-card-0");
  });

  test("that is gone says so", async () => {
    await expect(answerCard(app, "nothing", true)).rejects.toThrow(/isn’t here/);
  });
});
