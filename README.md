# Approved video delivery

The editor prepares a local MP4 and caption for review. Keep drafts, original assets, and keys outside Git. After approval for that exact video, use Node 24 from the repository root with the local key in .env.publish.

    node --env-file=.env.publish approve.mjs --approved YYYY-MM-DD 1200 "Title" no yes

Use 1200 or 1800 WIB daily. Use educational comedy every day, with soft selling only on Wednesday, Friday, Saturday and Sunday. The last two arguments specify made for kids and AI disclosure. Place video.mp4 and caption.txt in drafts/YYYY-MM-DD/1200/ or the equivalent evening folder. Only approve content you have reviewed, with the right audience and disclosure settings.

The script commits one encrypted package and pushes it to main. GitHub Actions decrypts that package, claims its identifier using a Git tag and schedules YouTube Shorts and TikTok via Buffer. Instagram stays manual. Check both posts in Buffer. An existing claim blocks retries even if a network error occurred. Inspect both channels before manually recovering a failed delivery. Never delete a claim for a confirmed post.

Set VIDEO_KEY (64 random hex characters), BUFFER_API_KEY, YOUTUBE_CHANNEL_ID and TIKTOK_CHANNEL_ID as repository secrets. Keep VIDEO_KEY identical locally. Restrict write access to trusted maintainers. Git history retains encrypted packages, sizes and timestamps. Public workflow logs must never include plaintext or credentials.

Run node --test for offline tests. Legacy inbox mode bypasses Git and must remain stopped for this workflow.
