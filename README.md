# GitLab Viewed Files

Chrome extension that shows a green tick next to viewed files in the file tree of
a GitLab merge request's **Changes** tab. A folder gets a tick once every changed
file inside it is viewed.

It mirrors GitLab's own **Viewed** checkbox, so there is nothing extra to click.

## Install

1. Open `chrome://extensions` and turn on **Developer mode**.
2. Click **Load unpacked** and select this folder.
3. Reload any open merge request tabs.

## Self-hosted GitLab

Add your instance to `matches` in `manifest.json`, for example
`https://gitlab.example.com/*/-/merge_requests/*`, then reload the extension.

## How it works

GitLab stores viewed files in `localStorage` under `code-review-<merge request path>`.
The extension reads that list, matches it to tree rows using the merge request's
`diffs_metadata.json`, and never writes anything. Because GitLab keeps this state
in the browser, it does not sync between devices.
