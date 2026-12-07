---
name: MyOneSmarterPortal
description: A restrained corporate employee workspace with OneSmarter red accents and clear operational records.
colors:
  primary: "#C7192D"
  primary-hover: "#A71527"
  primary-soft: "#FDF2F3"
  primary-ink: "#9B1120"
  background: "#F8F9FB"
  surface: "#FFFFFF"
  text: "#1F2937"
  muted: "#4B5563"
  border: "#E5E7EB"
  surface-muted: "#F3F4F6"
typography:
  headline:
    fontFamily: 'Inter, "Segoe UI", ui-sans-serif, system-ui, sans-serif'
    fontSize: "24px"
    fontWeight: 500
    lineHeight: 1.35
    letterSpacing: "-0.2px"
  title:
    fontFamily: 'Inter, "Segoe UI", ui-sans-serif, system-ui, sans-serif'
    fontSize: "18px"
    fontWeight: 500
  body:
    fontFamily: 'Inter, "Segoe UI", ui-sans-serif, system-ui, sans-serif'
    fontSize: "14px"
    fontWeight: 400
  label:
    fontFamily: 'Inter, "Segoe UI", ui-sans-serif, system-ui, sans-serif'
    fontSize: "13px"
    fontWeight: 500
  metric:
    fontFamily: 'Inter, "Segoe UI", ui-sans-serif, system-ui, sans-serif'
    fontSize: "28px"
    fontWeight: 500
    lineHeight: "36px"
rounded:
  control: "6px"
  surface: "8px"
spacing:
  xs: "4px"
  sm: "8px"
  md: "12px"
  lg: "16px"
  xl: "20px"
  section: "24px"
  page: "32px"
components:
  button-primary:
    backgroundColor: "{colors.primary}"
    textColor: "{colors.surface}"
    rounded: "{rounded.control}"
    padding: "10px 16px"
  button-primary-hover:
    backgroundColor: "{colors.primary-hover}"
  button-secondary:
    backgroundColor: "{colors.surface}"
    textColor: "{colors.muted}"
    rounded: "{rounded.control}"
    padding: "10px 16px"
  input:
    backgroundColor: "{colors.surface}"
    rounded: "{rounded.control}"
    padding: "10px 12px"
    height: "44px"
  navigation-active:
    backgroundColor: "{colors.primary-soft}"
    textColor: "{colors.primary-ink}"
    rounded: "{rounded.control}"
    padding: "12px"
  card:
    backgroundColor: "{colors.surface}"
    rounded: "{rounded.surface}"
  badge:
    rounded: "{rounded.control}"
    padding: "4px 8px"
---

# Design System: MyOneSmarterPortal

## Overview

**Creative North Star: "Refined Corporate Minimalism"**

A calm operational workspace uses white surfaces, charcoal text, and restrained red accents to make employee records and decisions easy to scan. Borders and whitespace organize content without decorative weight.

The user-supplied Stitch export is the visual authority: `../stitch-export/stitch_myonesmarterportal_employee_management_system/myonesmarterportal_design_system.md`. This document captures its adaptation in `frontend/src/stitch.css`, `main.jsx`, `WorkspaceNavigation.jsx`, and `RecordTable.jsx`; existing components still provide behavior and semantic statuses. Static sample records are replaced by actual application data and existing API actions.

**Key Characteristics:**
- White workspace surfaces and a subtle gray canvas.
- Restrained red branding and active states.
- Medium-weight headings and readable operational records.
- Responsive navigation and expandable mobile records.

## Colors

OneSmarter red anchors primary actions, the brand mark, and active navigation. The soft red fill and dark red ink distinguish selected navigation without filling the sidebar with color. White surfaces sit against the background; charcoal and muted gray separate primary content from supporting labels. Borders and muted table headers create quiet structure.

Existing semantic badge variants retain explicit status text. Their legacy colors are not redefined as a new global palette here. The export also describes dark mode; this implementation captures the light workspace only.

## Typography

Inter is bundled locally at weights 400, 500, and 600 in `main.jsx`, with system fallbacks. Body text uses regular weight; headings and primary controls use medium weight. Page headings, panel titles, field labels, and summary metrics use the frontmatter roles. Supporting text commonly uses 12–13px. Mobile page headings reduce to 22px and panel titles to 17px.

Attendance values and summary metrics use tabular numerals. The export's IBM Plex Mono is not bundled; numeric alignment is provided by Inter's tabular figures. Keep sentence case and avoid excessive bold emphasis.

## Layout

The desktop shell has a compact 60px topbar and a white sticky sidebar, 240px expanded or 72px collapsed. Main content uses 32px padding with a 1280px maximum content width. Section spacing is 24–32px. Summary values share a bordered surface rather than becoming unrelated floating tiles.

Below 1024px, navigation becomes a 280px modal drawer and page padding becomes 24px. At widths of 640px or less, horizontal page padding becomes 16px while vertical padding remains 24px; summaries use two columns and record tables become labeled list rows with expandable details. The drawer closes on navigation, Escape, outside click, and return to desktop width. Dashboard main columns stack at 1200px or below.

Mobile records preserve search, sorting, pagination, statuses, and existing actions. Filters use the implemented disclosure controls, an adaptation of the export's filter-sheet concept. Existing table behavior remains data-driven; the export is not a behavioral specification.

## Elevation & Depth

Shared panels, summary strips, topbar, and navigation are flat, separated by subtle borders. The Stitch drawer explicitly removes its shadow. Existing dialog components can retain their overlay treatments; this is not a full replacement of every legacy surface. Avoid introducing heavy shadows or gradients into the shared shell.

## Shapes

Controls and navigation use gently rounded control corners; shared panels and grouped summaries use surface corners. Borders are typically 1px, with a 2px leading accent on active navigation. Status tags remain compact and text-labeled. Preserve the distinction between control and container radii defined above.

## Components

- **Buttons:** Red primary actions and bordered white secondary actions. Target 44px minimum height, readable medium-weight labels, and the padding above. Primary hover deepens the red; disabled controls remain visibly disabled. Existing danger actions retain semantic styling.
- **Inputs:** White fields with subtle borders, control corners, and visible labels. Login fields are 44px tall. Preserve visible keyboard focus; the existing global ring is 3px with a 2px offset, while workspace controls use their inherited focus treatment.
- **Cards:** White, bordered, flat containers with 20–24px content spacing; compact mobile headings use 16px padding.
- **Navigation:** Grouped labeled links, explicit current-page state, a soft red active fill, and a red leading rule. Desktop collapse retains accessible button names. Mobile navigation uses a native modal dialog.
- **Records:** Sentence-case table headers and aligned numbers. Narrow layouts show a record title, status, key values, and a View details disclosure containing the remaining fields and actions.
- **Summaries:** Four desktop columns and two mobile columns, medium-weight numeric values, and subtle internal dividers.
- **Status tags:** Short explicit text with restrained semantic fills; color supplements the label.

The sidecar contains portable previews of the shared primitives. They illustrate visual states; application components remain authoritative for interactions. CSS cascade checks are required when extending legacy components, whose more-specific selectors can override the shared layer.

## Do's and Don'ts

- **Do** preserve the shared page spacing and clear hierarchy.
- **Do** use red for primary actions, active navigation, and brand identity.
- **Do** retain keyboard focus, accessible control names, and reduced-motion support.
- **Do** preserve record actions and text status labels on mobile.
- **Don't** introduce gradients, heavy shadows, oversized icons, or uppercase section labels into the shared shell.
- **Don't** squeeze wide desktop tables into mobile layouts.
- **Don't** imply that static export data, dark mode, or IBM Plex Mono are implemented features.
