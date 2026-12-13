# MyOneSmarterPortal

MyOneSmarterPortal is OneSmarter Inc.'s internal employee management workspace. Employees use it to record attendance, review attendance history, request leave and work from home, view schedules and policies, maintain their profile, and access documents. Managers administer people records, review requests, manage leave quotas, inspect schedules and reports, and configure email settings.

The frontend is a React application built with Vite. The application selects a manager or employee workspace from the a  uthen     ticated user's role, retains the existing first-login password and name-completion flows, and uses the existing backend services. This visual implementation does not redefine authentication, permissions, API contracts, or business rules.

The product should make daily operational tasks easy to find and keep records legible on desktop and mobile. Navigation identifies the current page; tables retain search, sorting, pagination, empty states, and actions when presented as mobile records. Clear text labels accompany status colors.

The user-supplied Stitch export is the visual authority for this implementation: `../stitch-export/stitch_myonesmarterportal_employee_management_system/myonesmarterportal_design_system.md` and its supplied screens. Its corporate red identity, white surfaces, restrained typography, and responsive shell guide the adaptation. Exported example data and static controls are illustrative; repository workflows and live data remain authoritative for behavior. See DESIGN.md for implemented visual guidance.
