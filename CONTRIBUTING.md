# Contributing to SoCal

SoCal uses the same Conventional Commits workflow as Habit Garden. Write individual commits and pull request titles using this format:

```text
<type>(<optional scope>): <description>
```

Use a short, lowercase, present-tense description without a trailing period.

| Type | Use |
| --- | --- |
| `feat` | Add or change a feature |
| `fix` | Correct a bug |
| `refactor` | Restructure code while preserving behavior |
| `perf` | Improve performance |
| `style` | Formatting changes |
| `test` | Add or correct tests |
| `docs` | Documentation |
| `build` | Build tools, dependencies or versions |
| `ops` | Infrastructure, deployment or CI/CD |
| `chore` | Other project maintenance |

Optional scopes are `frontend`, `backend`, `database`, `auth`, `design` and `repo`.

Examples:

```text
feat(frontend): add a mini month calendar
fix(auth): retain independent device sessions
perf(backend): reduce Google Calendar requests
ops(repo): automate Edge Function deployments
feat(backend)!: change the sharing API contract
```

For a breaking change, add `!` before the colon and describe the change in a `BREAKING CHANGE:` footer. Reference issues with `Closes #123` in the PR description.

## Pull request checks

The `PR title` workflow validates every new or edited pull request title. The frontend and local Supabase integration workflows run on every pull request and push to `main`. They use dummy values and an isolated local database.

## Repository enforcement

After the workflows have run successfully, a repository administrator should configure `main` to require pull requests and the following status checks:

- `check` from `PR title`
- `frontend` from `CI`
- `local-integration` from `Supabase local integration`

In repository merge settings, enable only squash merging and select the pull request title as the default squash commit title. Use the PR description as the default squash commit message. This keeps the main-branch history conventional even when intermediate branch commits need revision. Apply checks to administrators as appropriate for the repository's rules.
