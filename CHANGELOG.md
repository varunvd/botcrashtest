# Changelog

All notable changes are listed here. The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/).

## [Unreleased]

### Added

- Scanner library (`packages/scanner`), running in the browser and Node: Anthropic, OpenAI and Gemini adapters with bring-your-own-key, 40 attack personas and 10 genuine customers (YAML), per-scan variations, mock tools with canary data, rule checks, LLM judge with verified quotes, severity-weighted scoring, fixes, JSON and HTML reports, cost estimate.
- CLI (`npx botcrashtest scan --prompt`), with an offline `--provider mock` dry run.
- Secret scanning: gitleaks pre-commit hook and CI job.
