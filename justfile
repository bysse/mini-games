# List recipes
default:
    @just --list

# Install dependencies
install:
    npm install

# Start the dev server (reachable on the local network)
dev: _deps
    npx vite --host

# Typecheck without building
check: _deps
    npx tsc --noEmit

# Typecheck and build the static site into dist/
build: check
    npx vite build

# Serve the built site on the local network
preview: build
    npx vite preview --host

# Remove build output
clean:
    rm -rf dist

# Install dependencies if node_modules is missing
_deps:
    @[ -d node_modules ] || npm install
