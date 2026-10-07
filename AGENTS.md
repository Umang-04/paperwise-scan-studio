<!-- LOVABLE:BEGIN -->
> [!IMPORTANT]
> This project is connected to [Lovable](https://lovable.dev). Avoid rewriting
> published git history — force pushing, or rebasing/amending/squashing commits
> that are already pushed — as it rewrites history on Lovable's side and the
> user will likely lose their project history.
>
> Commits you push to the connected branch sync back to Lovable and show up in
> the editor, so keep the branch in a working state.
<!-- LOVABLE:END -->

## Application rules
- Keep `/app` as a direct scanner redirect; preserve the home page and the existing tools, OCR, files, and editing routes.
- Keep imported scan pages in one editable collection and save their ordered output as one on-device document.
- Use PDF.js's compatibility build and matching worker for browser PDF rendering so older phone browsers retain compression, previews, and conversion.
