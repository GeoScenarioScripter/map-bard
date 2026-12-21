# Changesets

For a user-visible change, run `corepack pnpm changeset` and commit the generated
file. Run `corepack pnpm version-packages` when preparing a release. The private
workspace root is never published.

## Preparing 0.4.0 while 0.3.0 is pending

The active V2 Changeset targets 0.3.0 for all five packages. The
[V3 Changeset](v3-techniques.md.pending) has a temporary `.pending` suffix
because Changesets combines concurrent minor bumps into one. Leave that
suffix in place until the 0.3.0 version changes have landed.

When a release is requested, work on a clean release branch. If all five
packages are already at 0.3.0, go straight to step 2.

1. If 0.3.0 is to be published separately, prepare it from the verified V2
   source at `898aaf3` and bring its version commit into the V3 branch.
   For a direct release of 0.4.0, run `corepack pnpm version-packages` once
   on the V3 branch for the intermediate version and changelogs. Keep this
   intermediate state local. Publishing it would ship V3 code as 0.3.0.
2. Check that all five public manifests are at 0.3.0 and the V2 Changeset
   has been consumed.
3. Run `git mv .changeset/v3-techniques.md.pending .changeset/v3-techniques.md`.
   Check `corepack pnpm exec changeset status --verbose` for five releases
   at 0.4.0, then run `corepack pnpm version-packages`.
4. Review the manifests and changelogs. Run the frozen install, build,
   tests, lint and `corepack pnpm test:pack` on the final versions. Remove
   this temporary section when consuming the V3 Changeset.

Versioning is local. Push, tag and publication are separate owner decisions.
