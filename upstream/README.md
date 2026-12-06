# Letting pump-research start the dashboard's update

pump-research tells this repo about each of its commits by starting the `watch-upstream` workflow here. GitHub has no way to do that across
repos without a token, and this repo can't add files to pump-research, so the two steps below are done once, in pump-research, by its owner.
Until they are, the page only follows pump-research when GitHub gets round to `watch-upstream`'s schedule: every 6–9 hours so far.

**1. A token that can only start this repo's workflows.** GitHub → Settings → Developer settings → Personal access tokens → Fine-grained
tokens → Generate new token:
- Resource owner: limbo0. Expiration: your choice. When it expires, the notify runs fail (red under pump-research's Actions) and the
  page falls back to the slow schedule until you replace it.
- Repository access: Only select repositories → **PumpScannerDashboard**.
- Permissions → Repository permissions → **Actions: Read and write** (nothing else; Metadata: Read-only is added by GitHub).

Then in pump-research → Settings → Secrets and variables → Actions → New repository secret: name `DASHBOARD_TOKEN`, value the token.

**2. The workflow, on both of pump-research's branches.** Add [notify-dashboard.yml](notify-dashboard.yml) as
`.github/workflows/notify-dashboard.yml` on `main` **and** on `data`. A push runs the workflows in the pushed commit, so without the copy
on `data`, the collector server's pushes there start nothing. The data branch's scripts add files on top of what is there, so the copy stays.
On github.com: pump-research → branch menu → `main` → Add file → Create new file → name `.github/workflows/notify-dashboard.yml`, paste the
file, Commit changes; then the same with the branch menu on `data`.

**To check it works:** the next pump-research commit shows a `notify-dashboard` run in pump-research's Actions, and a `watch-upstream`
run (event: workflow_dispatch) in this repo's Actions a few seconds later.

What the token can do: work with GitHub Actions in PumpScannerDashboard only: start, re-run, cancel, enable or disable its workflows, and
delete their runs, logs, artifacts and caches. Changing code, workflow files, secrets or settings needs permissions it doesn't have. The
workflow uses it for one call, `gh workflow run watch-upstream.yml`.
