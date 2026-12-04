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

- Floor-plan door controls delegate state changes to dashboard callbacks; keep a single state owner so room tiles and the floor plan remain synchronized.
- Presence assignments use a shared pure transition planner and home-scoped database writes; this keeps movement testable and existing 3D presence subscriptions synchronized.
