import { test, expect, type Page } from "@playwright/test";

// 狭い画面で、上部のタブ・プロジェクト名・ツールバーが重ならないこと (#110)。
// どれも絶対配置なので、幅が足りないと互いの上に乗って読めず、押せなくなる。

const ITEMS = [
  "#file-tabs",
  "#run-stop-btn",
  "#project-name",
  "#new-project-btn",
  "#import-btn",
  "#openprocessing-btn",
  "#share-btn",
  "#samples-btn",
  "#settings-btn",
  "#fullscreen-btn",
];

async function openAt(page: Page, width: number) {
  await page.setViewportSize({ width, height: 800 });
  await page.goto("/");
  await page.waitForSelector(".monaco-editor .view-lines", { timeout: 20000 });
}

/** 重なっている組と、画面からはみ出す・中央を押せない要素を並べて返す */
async function problems(page: Page, selectors: string[]): Promise<string[]> {
  return page.evaluate((list) => {
    const found: string[] = [];
    const rects = list.map((selector) => ({
      selector,
      element: document.querySelector(selector)!,
      rect: document.querySelector(selector)!.getBoundingClientRect(),
    }));
    rects.forEach((a, i) => {
      const { left, right, top, bottom } = a.rect;
      if (left < 0 || right > innerWidth) found.push(`${a.selector} はみ出し`);
      const hit = document.elementFromPoint(
        (left + right) / 2,
        (top + bottom) / 2
      );
      if (!a.element.contains(hit)) found.push(`${a.selector} 押せない`);
      for (const b of rects.slice(i + 1)) {
        if (
          left < b.rect.right &&
          b.rect.left < right &&
          top < b.rect.bottom &&
          b.rect.top < bottom
        )
          found.push(`${a.selector} × ${b.selector}`);
      }
    });
    return found;
  }, selectors);
}

test.describe("top bar", () => {
  for (const width of [320, 390, 600, 640, 720, 760]) {
    for (const layout of ["overlay", "split"]) {
      test(`幅 ${width}px の${layout === "split" ? "分割" : "重ね"}表示で上部の要素が重ならない`, async ({
        page,
      }) => {
        await openAt(page, width);
        if (layout === "split") {
          await page.keyboard.press("Control+Backslash");
          await expect(page.locator("html")).toHaveAttribute(
            "data-layout",
            "split"
          );
        }
        const visible = ITEMS.filter((s) => s !== "#openprocessing-btn");
        // 2 段になる幅では、下の本体とも重ならないことを見る。
        const body =
          layout === "split" ? "#preview-frame" : "#editor-container";
        const main = width <= 720 ? [body] : [];
        await expect
          .poll(() => problems(page, [...visible, ...main]))
          .toEqual([]);

        // OpenProcessing のボタンは既定で隠れている。出すと 1 つ分増える。
        await page.evaluate(() =>
          document.querySelector("#app")!.classList.remove("op-deploy-hidden")
        );
        await expect
          .poll(() => problems(page, [...ITEMS, ...main]))
          .toEqual([]);
      });
    }
  }

  test("余白の設定を最大にしても、狭い画面の上部の要素は重ならない", async ({
    page,
  }) => {
    await openAt(page, 390);
    await page.evaluate(() =>
      document.documentElement.style.setProperty("--editor-padding", "64px")
    );
    await expect.poll(() => problems(page, ITEMS.slice(0, 5))).toEqual([]);
  });
});
