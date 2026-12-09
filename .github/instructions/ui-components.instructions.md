---
applyTo: "app/src/components/**,app/.storybook/**,app/generators/**"
---

# Shared UI components (Radix, Tailwind, Storybook)

Practice: `ui-components` (skill `reference`).

- A shared component lives in `src/components/ui/<name>/`: `<name>.tsx`, `<name>.stories.tsx` and an `index.ts` that re-exports it; behaviour gets a test in `__tests__/` (`src/components/ui/dialog/`). `yarn generate` scaffolds the folder from `generators/component/`.
- Build on the Radix primitive when one exists, style with Tailwind classes merged by `cn` (`src/utils/cn.ts`), and express variants with `cva` (`src/components/ui/button/button.tsx`). Forward `ref` and the element's own props.
- Shared components know nothing of a feature: content comes through props and children, and they import nothing from `src/features` or `src/app` (ESLint zone).
- Screens and feature components use these components; a control that is missing is added here with its story first, never written inline in a feature.
