set -eu
export GOMAXPROCS=2 NODE_OPTIONS="--max-old-space-size=1450"
bunx vitest run --project demo --maxWorkers=1 src/demo/my-dashboards/{version-diff,launch}.test.ts src/demo/handlers/ai-agents-routines-search/ai/dashboard.test.ts src/demo/handlers/documents-editors/dss/{artifacts,dashboard-artifacts,module-metrics}.test.ts src/demo/handlers/documents-editors/generate/artifacts/{dashboard,artifacts}.test.ts
