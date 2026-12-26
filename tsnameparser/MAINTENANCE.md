# Maintenance

Commits follow [Conventional Commits](https://www.conventionalcommits.org/) so the
changelog and version bumps can be generated automatically.

- Preview the unreleased changelog: `npm run release:dry`
- Cut a release (bumps version, regenerates `CHANGELOG.md`, pushes tags, builds, publishes):
  - `npm run release:patch`
  - `npm run release:minor`
  - `npm run release:major`

The `version` npm hook regenerates `CHANGELOG.md` from the conventional-commits history
and stages it as part of the version commit.
