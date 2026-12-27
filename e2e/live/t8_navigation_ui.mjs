import {
  open,
  reporter,
  sleep,
  signUp,
  go,
  APP,
  SHOTS,
  ACCOUNT_NAME,
} from "./lib.mjs";

const r = reporter("t8_navigation_ui");
const { browser, page, problems } = await open();

// Authenticate user to access the app and render the navigation header
await signUp(page, ACCOUNT_NAME);

// --------------------------------------------------------------------------
// Test 1: Verify the header renders and the logo is visible
// --------------------------------------------------------------------------
await r.step(
  "Test 1: header renders with flex layout and logo is visible with baseline-aligned teal dot",
  async () => {
    // 1. Explicit wait for header element
    await page.waitForSelector("header", { visible: true, timeout: 15000 });

    // 2. Assert header layout styles and structure
    const headerLayout = await page.evaluate(() => {
      const header = document.querySelector("header");
      if (!header) return null;
      const rect = header.getBoundingClientRect();
      const style = window.getComputedStyle(header);
      return {
        exists: true,
        visible: rect.width > 0 && rect.height > 0,
        width: rect.width,
        height: rect.height,
        display: style.display,
        justifyContent: style.justifyContent,
        alignItems: style.alignItems,
        classList: [...header.classList],
      };
    });

    if (!headerLayout || !headerLayout.visible) {
      throw new Error("Header element is not visible or has zero dimensions");
    }
    if (headerLayout.display !== "flex") {
      throw new Error(`Expected header display to be flex, got: ${headerLayout.display}`);
    }
    if (
      !headerLayout.justifyContent.includes("space-between") &&
      !headerLayout.classList.includes("justify-between")
    ) {
      throw new Error(`Expected header justify-between, got justifyContent: ${headerLayout.justifyContent}`);
    }
    if (
      headerLayout.alignItems !== "center" &&
      !headerLayout.classList.includes("items-center")
    ) {
      throw new Error(`Expected header items-center, got alignItems: ${headerLayout.alignItems}`);
    }

    // 3. Explicit wait for logo element
    const logoSelector = 'header a[href*="/app"], header a[aria-label="SkillDNA.AI"]';
    await page.waitForSelector(logoSelector, { visible: true, timeout: 10000 });

    // 4. Evaluate and assert logo elements and baseline alignment
    const logoDetails = await page.evaluate(() => {
      const logo =
        document.querySelector('header a[aria-label="SkillDNA.AI"]') ||
        document.querySelector('header a[href*="/app"]');
      if (!logo) return null;

      const rect = logo.getBoundingClientRect();
      const style = window.getComputedStyle(logo);
      const textContent = logo.textContent || "";
      const dot = logo.querySelector('span[aria-hidden="true"]');
      const dotRect = dot ? dot.getBoundingClientRect() : null;
      const dotStyle = dot ? window.getComputedStyle(dot) : null;

      return {
        visible: rect.width > 0 && rect.height > 0,
        text: textContent.trim(),
        alignItems: style.alignItems,
        logoClasses: [...logo.classList],
        hasDot: !!dot,
        dotVisible: dotRect ? dotRect.width > 0 && dotRect.height > 0 : false,
        dotClasses: dot ? [...dot.classList] : [],
        dotVerticalAlign: dotStyle ? dotStyle.verticalAlign : null,
      };
    });

    if (!logoDetails || !logoDetails.visible) {
      throw new Error("Logo link element is not visible in header");
    }
    if (!logoDetails.text.includes("SkillDNA") || !logoDetails.text.includes(".AI")) {
      throw new Error(`Logo text does not contain 'SkillDNA' and '.AI', found: "${logoDetails.text}"`);
    }
    if (!logoDetails.hasDot || !logoDetails.dotVisible) {
      throw new Error("Teal dot indicator is not visible inside logo");
    }
    const isBaselineAligned =
      logoDetails.alignItems === "baseline" ||
      logoDetails.logoClasses.includes("items-baseline") ||
      logoDetails.dotVerticalAlign === "baseline" ||
      logoDetails.dotClasses.includes("align-baseline");

    if (!isBaselineAligned) {
      throw new Error(
        `Teal dot / logo is not aligned to baseline: alignItems=${logoDetails.alignItems}, dotVerticalAlign=${logoDetails.dotVerticalAlign}`
      );
    }

    await page.screenshot({ path: `${SHOTS}/t8-01-header-logo.png` });
    return `Header visible (${Math.round(headerLayout.width)}x${Math.round(headerLayout.height)}), logo: "${logoDetails.text}"`;
  },
  page
);

// --------------------------------------------------------------------------
// Test 2: Iterate through navigation links and verify active pill styling and URL
// --------------------------------------------------------------------------
await r.step(
  "Test 2: navigation links update URL and apply active pill CSS class",
  async () => {
    const navItems = [
      { label: "Dashboard", hash: "#/app" },
      { label: "Report", hash: "#/app/report" },
      { label: "Improve plan", hash: "#/app/plan" },
      { label: "Daily challenge", hash: "#/app/daily" },
      { label: "Practice", hash: "#/app/mock" },
      { label: "Profile", hash: "#/app/profile" },
    ];

    // Verify navigation group exists and has links
    await page.waitForSelector("header nav[aria-label='Main']", { visible: true, timeout: 10000 });

    // Verify flexible gap styling
    const navClasses = await page.$eval("header nav[aria-label='Main']", (el) => [...el.classList]);
    const hasFlexibleGap = navClasses.some((c) => c.includes("gap-") || c.includes("gap-8"));
    if (!hasFlexibleGap) {
      throw new Error(`Navigation element does not have a flexible gap: ${navClasses.join(" ")}`);
    }

    // Iterate through all navigation links
    for (const item of navItems) {
      // 1. Locate link and click it
      const clicked = await page.evaluate((targetLabel) => {
        const links = [...document.querySelectorAll("header nav[aria-label='Main'] a")];
        const link = links.find((l) => l.textContent.trim() === targetLabel);
        if (!link) return false;
        link.click();
        return true;
      }, item.label);

      if (!clicked) {
        throw new Error(`Navigation link "${item.label}" could not be found to click`);
      }

      // 2. Explicit wait for URL hash to update
      await page.waitForFunction(
        (expectedHash) => {
          const cur = location.hash.replace(/\/$/, "");
          const exp = expectedHash.replace(/\/$/, "");
          return cur === exp;
        },
        { timeout: 15000 },
        item.hash
      );

      // 3. Explicit wait for active pill CSS class to be applied to the clicked link
      await page.waitForFunction(
        (targetLabel) => {
          const links = [...document.querySelectorAll("header nav[aria-label='Main'] a")];
          const activeLink = links.find((l) => l.textContent.trim() === targetLabel);
          if (!activeLink) return false;
          const classes = [...activeLink.classList];
          const isPill =
            classes.includes("rounded-pill") &&
            classes.includes("bg-ink") &&
            classes.includes("text-paper");
          const hasAriaCurrent = activeLink.getAttribute("aria-current") === "page";
          return isPill && hasAriaCurrent;
        },
        { timeout: 10000 },
        item.label
      );

      // 4. Strict assertions on active and inactive links
      const linkStates = await page.evaluate((activeLabel) => {
        const links = [...document.querySelectorAll("header nav[aria-label='Main'] a")];
        return links.map((l) => ({
          label: l.textContent.trim(),
          classes: [...l.classList],
          ariaCurrent: l.getAttribute("aria-current"),
          isActive: l.textContent.trim() === activeLabel,
        }));
      }, item.label);

      const activeState = linkStates.find((s) => s.isActive);
      if (!activeState) {
        throw new Error(`Active link "${item.label}" not found in header nav`);
      }
      if (!activeState.classes.includes("rounded-pill")) {
        throw new Error(
          `Active link "${item.label}" missing rounded-pill: ${activeState.classes.join(" ")}`
        );
      }
      if (!activeState.classes.includes("bg-ink")) {
        throw new Error(
          `Active link "${item.label}" missing bg-ink active background: ${activeState.classes.join(" ")}`
        );
      }
      if (!activeState.classes.includes("text-paper")) {
        throw new Error(
          `Active link "${item.label}" missing text-paper high-contrast text: ${activeState.classes.join(" ")}`
        );
      }
      if (activeState.ariaCurrent !== "page") {
        throw new Error(
          `Active link "${item.label}" expected aria-current="page", got "${activeState.ariaCurrent}"`
        );
      }

      // Verify all other links are inactive
      for (const inactive of linkStates.filter((s) => !s.isActive)) {
        if (inactive.classes.includes("bg-ink")) {
          throw new Error(`Inactive link "${inactive.label}" unexpectedly has active class bg-ink`);
        }
        if (inactive.ariaCurrent === "page") {
          throw new Error(`Inactive link "${inactive.label}" unexpectedly has aria-current="page"`);
        }
        if (!inactive.classes.includes("text-ink-soft")) {
          throw new Error(`Inactive link "${inactive.label}" missing muted text class text-ink-soft`);
        }
      }

      await sleep(200);
    }

    await page.screenshot({ path: `${SHOTS}/t8-02-nav-links.png` });
    return "All 6 navigation links verified with active pill styling and URL updates";
  },
  page
);

// --------------------------------------------------------------------------
// Test 3: Verify the right-aligned Avatar is visible and contains the initial
// --------------------------------------------------------------------------
await r.step(
  "Test 3: the round account button on the far right shows the user's initial and opens the menu",
  async () => {
    const avatarSelector = 'header [data-testid="user-avatar"]';

    // 1. Explicit wait for the avatar element
    await page.waitForSelector(avatarSelector, { visible: true, timeout: 10000 });

    // 2. Evaluate avatar layout, dimensions, circularity and positioning
    const avatarDetails = await page.evaluate((sel) => {
      const avatar = document.querySelector(sel);
      if (!avatar) return null;

      const rect = avatar.getBoundingClientRect();
      const style = window.getComputedStyle(avatar);
      const nav = document.querySelector("header nav[aria-label='Main']");
      const navRect = nav ? nav.getBoundingClientRect() : null;
      const logo =
        document.querySelector('header a[aria-label="SkillDNA.AI"]') ||
        document.querySelector('header a[href*="/app"]');
      const logoRect = logo ? logo.getBoundingClientRect() : null;
      const header = document.querySelector("header");
      const headerRect = header ? header.getBoundingClientRect() : null;

      return {
        visible: rect.width > 0 && rect.height > 0,
        width: rect.width,
        height: rect.height,
        text: avatar.textContent.trim(),
        classes: [...avatar.classList],
        borderRadius: style.borderRadius,
        display: style.display,
        alignItems: style.alignItems,
        justifyContent: style.justifyContent,
        avatarLeft: rect.left,
        avatarRight: rect.right,
        navRight: navRect ? navRect.right : 0,
        logoRight: logoRect ? logoRect.right : 0,
        headerRight: headerRect ? headerRect.right : 0,
      };
    }, avatarSelector);

    if (!avatarDetails || !avatarDetails.visible) {
      throw new Error("Avatar element is not visible or has zero dimensions");
    }

    // Verify initial
    const initial = ACCOUNT_NAME.trim().charAt(0).toUpperCase();
    if (avatarDetails.text !== initial) {
      throw new Error(`Expected avatar to display initial "${initial}", found: "${avatarDetails.text}"`);
    }

    // Verify perfectly round (equal width and height within subpixel tolerance)
    const isSquare = Math.abs(avatarDetails.width - avatarDetails.height) <= 1.5;
    if (!isSquare) {
      throw new Error(
        `Avatar does not have equal width and height: ${avatarDetails.width}px x ${avatarDetails.height}px`
      );
    }
    const isCircular =
      avatarDetails.classes.includes("rounded-full") ||
      avatarDetails.borderRadius.includes("9999px") ||
      avatarDetails.borderRadius.includes("50%");
    if (!isCircular) {
      throw new Error(
        `Avatar is not circular: borderRadius=${avatarDetails.borderRadius}, classes=${avatarDetails.classes.join(" ")}`
      );
    }

    // Verify centered text alignment
    if (
      avatarDetails.display !== "flex" ||
      avatarDetails.alignItems !== "center" ||
      avatarDetails.justifyContent !== "center"
    ) {
      throw new Error(
        `Avatar text is not centered: display=${avatarDetails.display}, alignItems=${avatarDetails.alignItems}, justifyContent=${avatarDetails.justifyContent}`
      );
    }

    // Verify positioned on the far right (to the right of both logo and nav)
    if (avatarDetails.avatarLeft < avatarDetails.logoRight) {
      throw new Error(
        `Avatar (left: ${avatarDetails.avatarLeft}) is not to the right of the logo (right: ${avatarDetails.logoRight})`
      );
    }
    if (avatarDetails.navRight > 0 && avatarDetails.avatarLeft < avatarDetails.navRight - 5) {
      throw new Error(
        `Avatar (left: ${avatarDetails.avatarLeft}) is not to the right of the navigation (right: ${avatarDetails.navRight})`
      );
    }

    // The button opens the account menu; Profile is inside it
    await page.click(avatarSelector);
    await page.click('[role="menu"] a[href="#/app/profile"]');
    await page.waitForFunction(
      () => location.hash.replace(/\/$/, "") === "#/app/profile",
      { timeout: 10000 }
    );

    await page.screenshot({ path: `${SHOTS}/t8-03-avatar.png` });
    return `Avatar verified: initial "${avatarDetails.text}", circular (${Math.round(avatarDetails.width)}x${Math.round(avatarDetails.height)}), right-aligned`;
  },
  page
);

const ok = r.summary(problems);
if (process.env.HEADLESS === "false") {
  await sleep(4000);
}
await browser.close();
process.exit(ok ? 0 : 1);

