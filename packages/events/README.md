<!-- Author: RAUSHAN KUMAR CHAUDHARY -->
# @servix/events

What the API announces when something changed (`server.action`, `member.added`, `chat.command_ran`, …) with the
shape of each event, and the job contracts between the API and the worker (`email.send`). The handlers that turn
events into the activity feed, the audit log and notifications live in `apps/api/src/modules/*/handlers`.
