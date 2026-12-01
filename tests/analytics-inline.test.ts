import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

const analyticsSource = readFileSync(
  new URL("../src/components/Analytics.astro", import.meta.url),
  "utf8",
);

test("every Analytics script explicitly declares is:inline to avoid astro(4000) diagnostic hint", () => {
  const scriptTags = analyticsSource.match(/<script\b[^>]*>/g) ?? [];
  assert.ok(scriptTags.length > 0);
  for (const tag of scriptTags) {
    assert.match(tag, /^<script\s+is:inline\b/, tag);
  }
});

test("Analytics loads both GoatCounter and Cloudflare Web Analytics", () => {
  assert.match(analyticsSource, /data-goatcounter="https:\/\/gggodlin\.goatcounter\.com\/count"/);
  assert.match(analyticsSource, /src="https:\/\/static\.cloudflareinsights\.com\/beacon\.min\.js"/);
  assert.match(analyticsSource, /data-cf-beacon='\{"token": "45841c8a1bd846c8840f23ed3ce9a649"\}'/);
});
