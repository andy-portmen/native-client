# native-client

Native Client

This [NodeJS](https://nodejs.org/)-based small client helps the following extensions to communicate with your operating system.

1. Open in Firefox [open Firefox browser with provided URL]
1. Open in Google Chrome [open Google Chrome browser with provided URL]
2. Open in IE [open Internet Explorer browser with provided URL]
3. Open in Chrome [open Chrome browser with provided URL]
4. Open in Edge [open Microsoft Edge browser with provided URL]
5. Open in Safari [open Safari browser with provided URL]
6. Open in GIMP photo editor [open GIMP photo editor with provided URL or a temporary local image file (data-url's are being converted to a temporary local files and then GIMP is called to open this file)]
7. Open in VLC media Player [open VLC media Player with provided URL]
8. Media Converter and Muxer [Download FFmpeg media converter, Open FFmpeg, Export media files to a temporary directory then call FFmpeg]

You can find the complete list as well as official IDs in the [config.js](https://github.com/andy-portmen/native-client/blob/master/config.js) file.

## Installing

Download the archive for your OS from the [releases page](https://github.com/andy-portmen/native-client/releases), extract it, and run the installer:

* **Windows**: double-click `install.bat`
* **Linux**: `./install.sh`
* **macOS**: `./install.sh`

The installer opens with the **summary of the defaults** — both browser families, every browser, every product — so most users only confirm **Install now**. Advanced users pick an edit entry first: **browser families**, **products** (per family or per browser) or **advanced IDs**; every edit re-opens with the previous answers as defaults and returns to the updated summary.

| Mode | When | Notes |
|---|---|---|
| TUI | a terminal and Node 18+ | checkbox prompts ([@clack/prompts](https://www.npmjs.com/package/@clack/prompts)); `space` toggles, `a` selects/deselects all, `i` inverts |
| Plain | Node 7.6+ or `--plain` | line-based prompts; answers accept `all`, `none`, numbers/ranges (`1,3,5-8`) or names; works with piped input |
| Non-interactive | `--yes` or selection flags | no prompts; installs everything by default |

When Node.js is missing (or older than 7.6), the bootstrap downloads and verifies a portable Node.js runtime automatically, then reuses a cached copy on later runs.

### Command-line options

```
--tui                       force the interactive TUI (checkboxes)
--plain                     force the line-based plain mode (Node 7.6+)
-y, --yes                   non-interactive; install everything by default
--browsers=a,b              only these browsers (keys, names, or family names)
--products=a,b              only these products (extension IDs or name fragments)
--advanced                  show the custom extension ID prompts
--chromium-ids=...          extra Chromium IDs to allow (advanced)
--firefox-ids=...           extra Firefox IDs to allow (advanced)
--custom-dir=DIR            root directory for the host application
--dry-run                   show what would be written, touch nothing
--list                      list supported browsers and products, then exit
--log=FILE                  append a JSON report of the installation
--verbose / --quiet         more or less output
--no-color                  disable colors
-h, --help                  help
--version                   print the version

The bootstrap (install.sh / install.bat) also accepts `--no-cache` (ignore the
cached Node.js runtime) and `--no-pause` (do not wait for a keypress at the
end). On macOS and Linux the installer waits for a keypress after it finishes
when it was launched from a desktop UI, so the summary stays visible.
```

Examples:

```bash
./install.sh                          # summary first — Enter installs the defaults
./install.sh --plain                  # force the line-based mode
./install.sh --yes                    # install everything, no questions
./install.sh --browsers=chrome,firefox --products="Open in VLC"
./install.sh --chromium-ids=abcdefghijklmnopabcdefghijklmnop
printf '\n' | ./install.sh --plain                    # scripted: install the defaults
printf 'f\n1\np\ny\n1,2\n1\ni\n' | ./install.sh --plain   # scripted: chrome family only,
                                                    # per-browser products for Chrome/Chromium
```

### Custom extension IDs (advanced)

You can allow additional extension IDs that are not in `config.js`. The advanced prompts take two lists, one per manifest format: **Chromium IDs** (32 characters from `[a-p]`, appended to `allowed_origins`) and **Firefox IDs** (GUID or `name@domain`, appended to `allowed_extensions`). Separate multiple IDs with commas or spaces. Only add IDs you trust — every listed ID is allowed to run native commands.

## How to install using [`npm`](https://github.com/andy-portmen/native-client-npm)

```bash
npm install native-client
npm run install --prefix node_modules/native-client
```

## Uninstalling

* **With the installer**: run `./install.sh` (or `install.bat`) and pick **Uninstall** — it removes every manifest, the Flatpak wrappers, the Windows registry entries and the host application, then reports per browser what was removed. On a terminal, `./install.sh --uninstall` does the same without prompts.
* **Windows**: double-click `uninstall.bat`
* **Linux/macOS**: run `./uninstall.sh` (or delete `~/.config/com.add0n.node` and the `com.add0n.node.json` manifests printed during installation)

If you don't remember where the files are, simply run the installer again — it overwrites all files and prints every path. `--uninstall --dry-run` shows what would be removed without deleting anything.

## Notes

1. On Linux and macOS, the bootstrap only downloads a Node.js runtime when no suitable Node is in the PATH (7.6+). With Node 18+ you get the checkbox TUI; with 7.6–17 the line-based mode is used.
2. On Linux and macOS you can define a custom root directory with `--custom-dir=` (e.g. `./install.sh --custom-dir=~/Desktop/`). The installer also offers an alternative directory automatically when the default is not writable.
3. Downloads are retried and verified against the official `SHASUMS256.txt`. Set `NODE_MIRROR` to a Node.js distribution mirror if nodejs.org is not reachable, or `--no-cache` to ignore the cached runtime.
4. On Windows the registry entries (`HKCU\...\NativeMessagingHosts\com.add0n.node`) are written per browser by `install.js`; each browser points at its own manifest so per-browser product selections stay independent.

## OpenBSD

Node.js cannot be downloaded on OpenBSD (there are no official Node binaries for it), so install it with the package system first and then run the installer:

```sh
doas pkg_add node
./install.sh
```

Since Chromium is confined with `unveil(2)`, the native host paths must be added to `${SYSCONFDIR}/chromium/unveil.main` (in the style of other native messaging ports, such as web-eid):

```
# native-client (com.add0n.node) native messaging host
/usr/local/bin/node rx
~/.config/com.add0n.node rx
```

The installer prints the exactly matching rules at the end of the run, including any `--custom-dir=` overrides.

## Building from source

The release archives are built manually (no CI):

```sh
npm install          # dev tooling only: @clack/prompts + esbuild
npm run build:tui    # regenerates the committed installer/tui.bundle.js
./prepare.sh         # writes dist/linux.zip, dist/mac.zip, dist/windows.zip, dist/src_no_node.zip
```

`node_modules` is development-only; the packaged installer has zero runtime dependencies. The TUI bundle is committed so a release can be built without npm.

To run the test suite (Node 18+):

```sh
npm test
```
