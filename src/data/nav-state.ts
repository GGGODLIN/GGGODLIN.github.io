const primaryPages = [
  { section: "blog", label: "Blog" },
  { section: "tier", label: "Tier" },
  { section: "workshops", label: "Workshops" },
] as const;

const morePages = [
  { section: "daily", label: "Daily" },
  { section: "hackathon", label: "Hackathon" },
  { section: "demo", label: "Demo" },
] as const;

type NavPage = (typeof primaryPages | typeof morePages)[number];

interface NavItemState {
  readonly active: boolean;
  readonly ariaCurrent: "page" | undefined;
}

export function resolveNavItemState(
  pathname: string,
  section: NavPage["section"],
): NavItemState {
  const normalized =
    pathname !== "/" && pathname.endsWith("/")
      ? pathname.slice(0, -1)
      : pathname;

  if (section === "blog") {
    if (normalized === "/") {
      return { active: true, ariaCurrent: "page" };
    }
    if (normalized.startsWith("/blog/")) {
      return { active: true, ariaCurrent: undefined };
    }
    return { active: false, ariaCurrent: undefined };
  }

  const target = `/${section}`;
  if (normalized === target) {
    return { active: true, ariaCurrent: "page" };
  }
  if (normalized.startsWith(`${target}/`)) {
    return { active: true, ariaCurrent: undefined };
  }
  return { active: false, ariaCurrent: undefined };
}

export function getNavigation(pathname: string) {
  const link = ({ section, label }: NavPage) => ({
    label,
    href: section === "blog" ? "/" : `/${section}/`,
    ...resolveNavItemState(pathname, section),
  });
  const more = morePages.map(link);
  return {
    primary: primaryPages.map(link),
    more,
    currentMore: more.find((item) => item.active),
  };
}
