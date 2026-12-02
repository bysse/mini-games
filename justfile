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

# Browser smoke tests on the dev server, with the system Chrome (or $CHROME_PATH)
test: _deps
    node tests/smoke.mjs

# Serve the built site on the local network
preview: build
    npx vite preview --host

# Remove build output
clean:
    rm -rf dist

# Install dependencies if node_modules is missing
_deps:
    @[ -d node_modules ] || npm install

# Render the home-screen icons from the favicon (pixel heart on cream)
icons:
    magick -background none -density 3840 public/favicon.svg -gravity center -background '#fff4e6' -extent 512x512 public/icons/icon-512.png
    magick public/icons/icon-512.png -filter point -resize 192x192 public/icons/icon-192.png
    magick public/icons/icon-512.png -filter point -resize 180x180 public/icons/apple-touch-icon.png
