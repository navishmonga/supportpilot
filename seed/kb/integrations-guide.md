# Integrations Guide

Integrate Brightly with your favorite tools to streamline task management, notifications, and code commits.

## Slack Integration
- With the Brightly for Slack integration, receive notifications on task assignments, comments, and project status updates directly in dedicated Slack channels.
- Setup: Go to Settings > Integrations > Slack and click "Connect to Slack". Authorize the application and select your default notification channel.
- Creating tasks from Slack: Use the `/brightly create [task title]` slash command or click the message shortcut (...) > "Add to Brightly".
- Troubleshooting: If notifications stop appearing or you receive a "Token expired" alert, navigate to Settings > Integrations > Slack, click "Reconnect", and re-authorize the integration. Synchronizations may take up to 5 minutes to refresh.

## Google Calendar Integration
- Sync task due dates and milestones directly with Google Calendar.
- Changes made in Brightly reflect on your Google Calendar within 5 minutes.
- To disconnect, visit Settings > Integrations > Google Calendar and click "Revoke Access".

## GitHub Integration
- Automatically link commits and pull requests to tasks by referencing task IDs (e.g. `fixes #BRIGHT-102`) in commit messages.
- Pull requests can automatically transition task status from "In Review" to "Done" upon merge.
