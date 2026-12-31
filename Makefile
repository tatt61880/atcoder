all: node_modules/.package-lock.json
	npm run lint
	npm test
	update_data.bat

.PHONY: all

node_modules/.package-lock.json: package.json package-lock.json
	npm ci
