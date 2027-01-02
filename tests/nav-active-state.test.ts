import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { getNavigation, resolveNavItemState } from "../src/data/nav-state.ts";

const navSource = readFileSync(
  new URL("../src/components/Nav.astro", import.meta.url),
  "utf8",
);

test("resolveNavItemState marks exact page matches with aria-current='page' and child posts as section-active", () => {
  assert.deepEqual(resolveNavItemState("/", "blog"), {
    active: true,
    ariaCurrent: "page",
  });
  assert.deepEqual(
    resolveNavItemState("/blog/review-materiality-gate/", "blog"),
    {
      active: true,
      ariaCurrent: undefined,
    },
  );
  assert.deepEqual(resolveNavItemState("/workshops/", "workshops"), {
    active: true,
    ariaCurrent: "page",
  });
  assert.deepEqual(resolveNavItemState("/hackathon/", "hackathon"), {
    active: true,
    ariaCurrent: "page",
  });
  assert.deepEqual(resolveNavItemState("/hackathon/reserverail/", "hackathon"), {
    active: true,
    ariaCurrent: undefined,
  });
  assert.deepEqual(resolveNavItemState("/hackathon/reserverail/", "blog"), {
    active: false,
    ariaCurrent: undefined,
  });
  assert.deepEqual(resolveNavItemState("/tier/", "tier"), {
    active: true,
    ariaCurrent: "page",
  });
  assert.deepEqual(resolveNavItemState("/tier/", "blog"), {
    active: false,
    ariaCurrent: undefined,
  });
  assert.deepEqual(resolveNavItemState("/demo/", "demo"), {
    active: true,
    ariaCurrent: "page",
  });
  assert.deepEqual(resolveNavItemState("/daily/", "daily"), {
    active: true,
    ariaCurrent: "page",
  });
  assert.deepEqual(resolveNavItemState("/404", "blog"), {
    active: false,
    ariaCurrent: undefined,
  });
});

test("only Blog, Tier and Workshops stay on the main row", () => {
  const { primary, more } = getNavigation("/");
  assert.deepEqual(primary.map(({ label, href }) => [label, href]), [
    ["Blog", "/"], ["Tier", "/tier/"], ["Workshops", "/workshops/"],
  ]);
  assert.deepEqual(more.map(({ label, href }) => [label, href]), [
    ["Daily", "/daily/"], ["Hackathon", "/hackathon/"], ["Demo", "/demo/"],
  ]);
});

test("More reflects the active section while only exact links claim the current page", () => {
  for (const { label, href } of getNavigation("/").more) {
    const { primary, more, currentMore } = getNavigation(href);
    assert.equal(currentMore?.label, label);
    assert.deepEqual([...primary, ...more].filter((link) => link.ariaCurrent), [currentMore]);
    assert.equal(currentMore?.ariaCurrent, "page");
  }
  const entry = getNavigation("/hackathon/reserverail/");
  assert.equal(entry.currentMore?.label, "Hackathon");
  assert.equal(entry.currentMore?.ariaCurrent, undefined);
  for (const path of ["/", "/workshops/", "/tier/pr-review/", "/blog/post/", "/404", "/demo-other/"]) {
    assert.equal(getNavigation(path).currentMore, undefined);
  }
});

test("Nav renders a native disclosure and preserves profile destinations", () => {
  assert.match(navSource, /getNavigation\(Astro.url.pathname\)/);
  assert.match(navSource, /<details\b[^>]*>\s*<summary\b[^>]*data-active=\{currentMore/);
  assert.match(navSource, /aria-current=\{item.ariaCurrent\}/);
  assert.match(navSource, /data-active=\{item.active/);
  for (const href of [
    "/resume/lin-han-cheng-resume-zh.pdf", "mailto:qwe70301@gmail.com", "https://github.com/gggodlin",
  ]) {
    assert.ok(navSource.includes(`href="${href}"`));
  }
});
