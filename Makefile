.PHONY: verify
verify:
	@for f in js/*.js tests/test-runner.js tests/run-node.js; do node --check $$f || exit 1; done
	node tests/run-node.js
