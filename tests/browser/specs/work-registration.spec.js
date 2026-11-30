import {test, expect} from "@playwright/test";

for (const reducedMotion of ["no-preference", "reduce"]) {
  test("备案号在列表底部显示并随离开隐藏 " + reducedMotion, async ({page}, info) => {
    await page.emulateMedia({reducedMotion});
    await page.goto("/work/", {waitUntil: "domcontentloaded"});
    await expect(page.getByRole("button", {name: "ENTER WITHOUT AUDIO"})).toBeEnabled({timeout: 90000});
    await page.getByRole("button", {name: "ENTER WITHOUT AUDIO"}).click();
    await expect(page.locator(".intro")).toHaveCount(0);
    const filing = page.locator(".work-registration");
    await expect(filing).toHaveCSS("opacity", "0");
    const stage = page.locator("main .work-stage");
    if (reducedMotion === "reduce") {
      await stage.evaluate(el => {el.scrollTop = el.scrollHeight;});
    } else {
      await expect(stage).toHaveClass(/sheet-ready/);
      await page.mouse.click(8, 180);
      await page.keyboard.press("End");
    }
    await expect(filing).toHaveCSS("opacity", "1");
    await expect(filing).toHaveText("晋ICP备2026020098号");
    await expect(filing).toHaveAttribute("href", "https://beian.miit.gov.cn/");
    await expect(filing).toHaveAttribute("target", "_blank");
    await expect(filing).toHaveAttribute("aria-hidden", "false");
    const bounds = await filing.boundingBox();
    const viewport = page.viewportSize();
    expect(Math.abs(bounds.x + bounds.width / 2 - viewport.width / 2)).toBeLessThan(2);
    expect(bounds.y + bounds.height).toBeLessThanOrEqual(viewport.height);
    await info.attach("work-bottom", {body: await page.screenshot(), contentType: "image/png"});
    if (reducedMotion === "reduce") await stage.evaluate(el => {el.scrollTop = 0;});
    else await page.keyboard.press("Home");
    await expect(filing).toHaveCSS("opacity", "0");
    await page.getByRole("link", {name: "McLary home"}).click();
    await expect(page.getByRole("link", {name: /Explore my work/})).toBeVisible();
    await expect(filing).toHaveCSS("opacity", "0");
  });
}
