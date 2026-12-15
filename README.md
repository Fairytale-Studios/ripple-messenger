# Ripple Messenger

Responsive public rooms, direct chats and attachments. Built with React, Vinext, D1 and R2 for Sites. The web client refreshes active conversations every four seconds.

## Running locally

Use Node 24 and npm. Run npm ci and npm run build. Apply the database migration from the project root.

    node --import ./scripts/sites-env.mjs ./node_modules/wrangler/bin/wrangler.js d1 execute DB --local --config dist/server/wrangler.json --persist-to .wrangler/state --file drizzle/0000_cute_nico_minoru.sql

Run npm start for a local guest preview. Guests can send messages without signing in. A random HttpOnly cookie grants access in that browser. Clearing it loses guest access. Share a personal link to let others start separate private chats. Existing signed-in identities still use Sites. Never expose the local development server publicly. It trusts the identity headers supplied by the Sites gateway.

## Hosting

GitHub can store this source. GitHub Pages alone cannot run the Worker. Keep the Sites project configuration for the original deployment. For a new deployment use a new project ID, DB and BUCKET bindings and Sites authentication. Any alternative host must authenticate visitors and replace untrusted identity headers before forwarding requests.

## Limits

Direct messages use server access controls and are not end-to-end encrypted. Public rooms and their files are readable by anyone. Files are unscanned. Unrecognized formats are downloaded as attachments. Multipart transfers retry individual parts twice. Provider limits apply. Refreshing interrupts an upload. There is no automated moderation, retention policy or load test for major traffic. Add moderation, file scanning, quotas and abuse monitoring before promoting widely.
