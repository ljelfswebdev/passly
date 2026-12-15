<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

## Politest form controls

Use React Select for every select menu, including public filters, account forms, admin screens, imports and new components. Import the shared `SelectField` from `@/components/ui/SelectField`. Only this component should import `react-select`. Never add native select, option, optgroup or datalist elements, or build a custom dropdown to replace a form select.

Pass `choices` as a map of string values to visible labels. Use `name` and `defaultValue` for submitted forms and URL filters. Use `value` and `onChange` for controlled fields. Keep the Spanish labels, keyboard controls, consistent IDs and shared styling in `src/styles/forms.css`. Verify submitted values, empty filters and keyboard operation on mobile and desktop. Run `npm run lint` and `npm run test:routes` against a current build.

## Editorial content

Publish site copy, navigation labels, learning material and posts through the Politest admin and MongoDB. Reuse existing fields across public pages, metadata, account screens and the exercise player. Keep the visitor and member homepage banners independently editable. When adding public content, include its English and Spanish editor labels, validation and an export and restore test. Keep account, billing and answer data scoped to their intended audience.

Keep editorial exports outside the project. Do not add a bundled content directory, automatic seeding, embedded lesson or article text, or a filesystem fallback when MongoDB is unavailable. Use synthetic test records in isolated tests. For a full review, point `POLITEST_TEST_SNAPSHOT` at a private export outside the source tree.
