# Local verification

Verified on 2026-12-10 using Node 24.22.1 on Windows.

- `npm test`: model/schema and real HTTP integration tests. Starts its own loopback server with a temporary data directory, checks project persistence, token/origin restrictions, invalid data, media upload, and real FFmpeg encoding/decoding. Asserts H.264 video, AAC audio, moving frames and nonzero decoded audio samples. Test sine audio is an engineering fixture, not generated narration.
- `npm run build`: production React/Vite bundle.
- `postman collection lint "postman/collections/D-Video Studio"` from repository root: six requests, no schema issues.
- `postman collection run "postman/collections/D-Video Studio" --reporters cli`: 14 assertions against the real local server. No account or cloud publishing was used. The installed CLI 1.73.0 does not support `postman status`.
- Browser verification: changed a scene name and caption, saved to disk, opened code editor, confirmed invalid JSON rejection, played timeline preview, and exported the 18-second example through the UI.

These checks verify Studio Canvas and its local export path. They do not certify similarity to the original B1–B9 showcases, voice-provider integrations, or cloud deployment.
