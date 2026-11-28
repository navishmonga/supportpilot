# Known Issues & System Status

Check known product limitations, temporary workarounds, and service status resources.

## System Status Page
- Real-time uptime status, planned maintenance windows, and incident logs are broadcasted live at https://status.brightly.demo.
- You can subscribe to email or SMS alerts directly on the status page to receive immediate notifications during system events.

## Current Known Issues & Workarounds

### 1. Gantt View PDF Export Truncation
- Description: In projects with task titles exceeding 60 characters, exporting the Gantt timeline to PDF in portrait mode may clip the rightmost task labels.
- Workaround: In the export dialog, switch orientation to "Landscape" and select "A3 Paper Format". A comprehensive fix is slated for release in the upcoming v3.4 update.

### 2. Safari Browser Drag-and-Drop Lag
- Description: On macOS Safari versions older than 16.4, dragging task cards across board columns may occasionally stutter if more than 500 tasks are visible.
- Workaround: Enable column pagination or use modern Chrome / Firefox while our engineering team optimizes webkit animations.

### 3. Webhook Retry Backoff
- Description: If your receiving endpoint returns 500 server errors, Brightly will retry delivery up to 5 times with exponential backoff before disabling the webhook.
- Resolution: Check your endpoint health and re-enable the webhook under Settings > API & Webhooks.
