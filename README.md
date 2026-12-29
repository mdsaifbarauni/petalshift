# Petalshift

Turn a photo into a glowing rose, let it scatter into thousands of particles, then watch the next photo appear. Petalshift is a browser-based editor for short videos and stills. Photos stay on your device unless you choose to share a review.

![Petalshift demo showing a portrait dissolving into a rose](preview.jpg)

## Make a Reel

1. Select **Add photos** and choose up to eight JPG, PNG, WebP or AVIF images. The first selection replaces the sample. Tap a thumbnail and use the arrows to move it.
2. Pick **9:16** for a Reel, **4:5** for a feed post, **1:1** for a square or **16:9** for landscape.
3. Choose Rose, Lotus, Daisy, Sakura, Butterfly or Heart. Select **Photo** to match the colors of each picture, try five palettes or pick a custom color.
4. Adjust diffusion and glow, then open **Motion & timing** to set the movement, duration, framing, backdrop and particle count. Add a caption if you like.
5. Press play or drag the timeline. Use **Export video** to create a download, or save a single frame as PNG. Leave the tab open until the download button appears.

**Try this combination** · Lotus, Iris, Vortex, 75% diffusion, 60% glow, six seconds per photo. Add music in your social app after downloading.

## Deploy on Vercel

Import this GitHub repository as a new Vercel project. Select **Other** for the framework, keep the repository root, skip the build command and serve the root directory. No backend, API keys, installation or environment variables are needed. Connect a custom domain in the project's Domains settings after deploying.

To run locally, serve this folder over HTTP and open [localhost:8000](http://localhost:8000).

```sh
python3 -m http.server 8000 --bind 127.0.0.1
```

## How it works

The Canvas renderer samples image colors, applies a moving pixel mask and guides each particle toward a point on a curved surface. A seeded generator keeps the motion consistent when scrubbing or changing export resolution. Colors blend into those of the next image while the shape is formed. The last shape returns to the first photo. All shapes, paths and color ramps are procedural. There is no model inference or external image service.

- **Limits** · 25 MiB and 64 megapixels per input. Sources are scaled to a maximum long edge of 1920 pixels. Browser support for AVIF varies.
- **Video** · Silent 720p or 1080p. WebCodecs targets 30 fps H.264 MP4. Other devices use real-time MediaRecorder with MP4 or WebM when available. Use a recent browser over HTTPS or localhost. Some mobile browsers may only support PNG. If memory is tight, choose HD and 10k particles.
- **Privacy** · The app keeps pictures in tab memory. Reloading clears the project. After exporting, close the download dialog and choose **How to use → Share for Review** to send a private review. Downloading alone sends nothing. Only select photos you have permission to use.

## Development

The optional browser test checks the responsive layout, six shapes, photo controls, export cancellation, PNG size and unexpected network requests. With Node.js, Playwright and Chromium installed, run `node --test studio.test.cjs`. Set `CHROMIUM_PATH` to test with a specific Chromium executable.

The example portrait is AI-generated. The bundled [mp4-muxer 5.2.2](MP4-LICENSE.txt) handles MP4 packaging. [DM Sans](OFL.txt) is self-hosted.

Built by [Md Saif Alam](https://github.com/mdsaifbarauni).

## V2: optional private review

Petalshift's editor and exports still work locally, without an account or any
storage connection. Only after an export, the user can explicitly share a review
with the administrator. Source copies are resized (maximum edge 1280px) and
re-encoded; a video over the 20 MiB bundle limit is replaced with a preview still.
A separate button in **How to use** shares aggregate effect and export-outcome
counts, not filenames, identifiers, captions or media. Hosting infrastructure
may separately process request metadata to deliver requests.

The private admin dashboard is at `/admin.html`; users can delete shared reviews
using their private receipt at `/privacy.html`. Reviews become inaccessible
after 30 days, with daily cleanup and Blob expiry. Incomplete uploads are removed
after one day. Retention cleanup runs daily, so physical cleanup can lag expiry.
Review intake is bounded at 20 MiB and 30 submissions per UTC day.

Deployment requires a private Vercel Blob store connected using OIDC and a Neon
PostgreSQL database, plus production-only environment variables:
`DATABASE_URL`, `BLOB_STORE_ID`, `PETAL_ADMIN_HASH` (SHA-256 of a randomly
generated high-entropy admin key), `PETAL_SESSION_SECRET` and `CRON_SECRET`
(independent randomly generated secrets). Never commit any secret or receipt.
The admin session is signed, Secure, HttpOnly and expires after one hour.
Preview deployments intentionally disable the review API. Daily cleanup is
configured in vercel.json. Review storage is optional, and failures never
prevent local exports.
